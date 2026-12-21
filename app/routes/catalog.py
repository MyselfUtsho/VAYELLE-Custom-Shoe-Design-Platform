"""Catalog browsing, search, budget filter, shoe detail, and size guide blueprint."""

import json
from pathlib import Path

from bson import ObjectId
from flask import Blueprint, current_app, flash, jsonify, redirect, render_template, request, session, url_for

import app.db as app_db
from app.auth_utils import get_current_user
from app.catalog_utils import (
    category_label,
    gender_matches,
    normalize_category,
    product_shoe_type,
)
from app.services.catalog_service import (
    _find_db_shoe,
    _find_size,
    _merge_catalog_products,
    _prepare_catalog_product,
)
from app.size_chart import SIZE_CHART
from app.static_catalog import get_static_shoe

catalog_bp = Blueprint('catalog', __name__)


def _load_showroom_previews() -> dict[str, str]:
    """Load generated Three.js r128 showroom preview paths keyed by product/config ID."""
    manifest_path = Path(__file__).resolve().parent.parent / 'static' / 'images' / 'showroom_previews' / 'manifest.json'
    if not manifest_path.is_file():
        return {}
    try:
        data = json.loads(manifest_path.read_text(encoding='utf-8'))
        previews = data.get('previews') or {}
        return {str(k): str(v) for k, v in previews.items() if v}
    except Exception:
        return {}


@catalog_bp.route('/explore')
def explore():
    """Browse the live database catalog together with safe static fallback products."""
    user = get_current_user()
    selected_gender = request.args.get('gender', 'All').strip() or 'All'
    selected_category = (request.args.get('category') or request.args.get('type') or 'All').strip() or 'All'

    all_shoes = []
    db_ok, _ = app_db.check_db_connection()
    if db_ok:
        shoes_col = app_db.get_shoes_collection()
        if shoes_col is not None:
            try:
                all_shoes = list(shoes_col.find().sort('created_at', -1))
            except Exception:
                all_shoes = []

    all_shoes = _merge_catalog_products(all_shoes)

    selected_cat_slug = normalize_category(selected_category)
    shoes_list = []
    for shoe in all_shoes:
        if not gender_matches(shoe.get('gender'), selected_gender):
            continue
        if selected_category.lower() not in {'all', ''} and normalize_category(shoe.get('category') or shoe.get('type')) != selected_cat_slug:
            continue
        shoes_list.append(shoe)

    known_categories = ['Sneakers', 'Casual', 'Formal', 'Loafers', 'Keds', 'Heels', 'Sandals', 'Boots', 'Oxfords', 'Flats', 'Slides', 'Running', 'Hiking']
    existing_categories = {
        normalize_category(shoe.get('category')): category_label(shoe.get('category'))
        for shoe in all_shoes if shoe.get('category')
    }
    category_options = []
    for label in known_categories + list(existing_categories.values()):
        slug = normalize_category(label)
        if slug and slug not in {normalize_category(item) for item in category_options}:
            category_options.append(label)

    showroom_previews = _load_showroom_previews()
    return render_template(
        'explore.html', user=user, shoes=shoes_list,
        selected_gender=selected_gender, selected_category=selected_category,
        total_count=len(shoes_list), category_options=category_options,
        showroom_previews=showroom_previews,
    )


@catalog_bp.route('/api/products')
def api_products():
    """Return products filtered by normalized audience, category, and shoe type."""
    audience = (request.args.get('gender') or request.args.get('audience') or 'all').strip()
    category_filter = normalize_category(request.args.get('category') or '')
    type_filter = (request.args.get('shoe_type') or '').strip().lower()
    database_products = []
    try:
        shoes_col = app_db.get_shoes_collection()
        if shoes_col is not None:
            database_products = list(shoes_col.find().sort('created_at', -1))
    except Exception as exc:
        current_app.logger.warning('Product API database read failed: %s', exc)

    showroom_previews = _load_showroom_previews()
    products = _merge_catalog_products(database_products)
    result = []
    for item in products:
        if not gender_matches(item.get('gender'), audience):
            continue
        if category_filter and normalize_category(item.get('category') or item.get('type')) != category_filter:
            continue
        if type_filter and product_shoe_type(item) != type_filter:
            continue
        item['shoe_type'] = product_shoe_type(item)
        item['showroom_preview'] = showroom_previews.get(str(item.get('_id', '')), '')
        result.append(item)
    return jsonify({'success': True, 'count': len(result), 'products': result})


@catalog_bp.route('/api/products/<product_id>')
def api_product_detail(product_id):
    """Return one catalog product, including its model and preview references."""
    product = None
    try:
        shoes_col = app_db.get_shoes_collection()
        if shoes_col is not None:
            try:
                product = shoes_col.find_one({'_id': ObjectId(product_id)})
            except Exception:
                product = shoes_col.find_one({'_id': product_id})
    except Exception:
        product = None
    if not product:
        product = get_static_shoe(product_id)
    if not product:
        return jsonify({'success': False, 'error': 'Product not found.'}), 404
    item = _prepare_catalog_product(product)
    item['shoe_type'] = product_shoe_type(item)
    return jsonify({'success': True, 'product': item})


@catalog_bp.route('/category')
def category():
    """
    Legacy route handler: redirects category requests to the main explore view.
    Maps audience categories (men, women, kids, unisex) and shoe styles.
    """
    cat = request.args.get('cat', '').strip().lower()

    if cat == 'men':
        return redirect(url_for('catalog.explore', gender='Men'))
    elif cat == 'women':
        return redirect(url_for('catalog.explore', gender='Women'))
    elif cat == 'kids':
        return redirect(url_for('catalog.explore', gender='Kids'))
    elif cat == 'unisex':
        return redirect(url_for('catalog.explore', gender='Unisex'))
    elif cat == 'sneakers':
        return redirect(url_for('catalog.explore', category='Sneakers'))
    elif cat == 'casual':
        return redirect(url_for('catalog.explore', category='Casual'))
    elif cat == 'formal':
        return redirect(url_for('catalog.explore', category='Formal'))

    return redirect(url_for('catalog.explore'))


@catalog_bp.route('/budget')
def budget():
    """
    Module 1: Budget-Based Shoe Search (Diya Zerin — 22101062)
    Users can search for shoes within a minimum and maximum budget.
    The system retrieves matching shoe records from MongoDB based on their base prices.
    """
    user = get_current_user()

    min_price_raw = request.args.get('min_price', '').strip()
    max_price_raw = request.args.get('max_price', '').strip()

    min_price = None
    max_price = None
    error_message = None

    if min_price_raw:
        try:
            min_price = float(min_price_raw)
            if min_price < 0:
                error_message = "Minimum price cannot be negative."
                min_price = None
        except ValueError:
            error_message = "Minimum price must be a valid number."

    if max_price_raw:
        try:
            max_price = float(max_price_raw)
            if max_price < 0:
                error_message = "Maximum price cannot be negative."
                max_price = None
        except ValueError:
            error_message = "Maximum price must be a valid number."

    if min_price is not None and max_price is not None and min_price > max_price:
        error_message = "Minimum price cannot be greater than maximum price."

    query = {}
    has_search = False

    if error_message is None:
        if min_price is not None or max_price is not None:
            has_search = True
            price_filter = {}
            if min_price is not None:
                price_filter['$gte'] = min_price
            if max_price is not None:
                price_filter['$lte'] = max_price
            if price_filter:
                query['base_price'] = price_filter

    shoes_list = []
    db_ok, _db_msg = app_db.check_db_connection()

    if db_ok and error_message is None:
        shoes_col = app_db.get_shoes_collection()
        if shoes_col is not None:
            try:
                shoes_list = [_prepare_catalog_product(item) for item in shoes_col.find(query).sort('base_price', 1)]
            except Exception as e:
                print(f"Budget search query error: {e}")
                shoes_list = []

    return render_template(
        'budget.html',
        user=user,
        shoes=shoes_list,
        min_price=min_price,
        max_price=max_price,
        min_price_raw=min_price_raw,
        max_price_raw=max_price_raw,
        has_search=has_search,
        error_message=error_message,
        total_count=len(shoes_list)
    )


@catalog_bp.route('/size-guide')
def size_guide():
    """
    Module 2 — Khairul Islam Bhuiya
    Interactive Shoe Size Guide with foot-length estimation,
    EU/UK/US/CM size chart, width guide, and measurement instructions.
    """
    user = get_current_user()
    return render_template('size_guide.html', user=user, size_chart=SIZE_CHART)


@catalog_bp.route('/size-guide/find', methods=['POST'])
def size_guide_find():
    """AJAX: Find the matching size for a given foot length (cm)."""
    try:
        data = request.get_json(silent=True)
        cm = float(data.get('cm') if isinstance(data, dict) else None)
    except (TypeError, ValueError):
        return jsonify({'success': False, 'error': 'Invalid measurement.'}), 400

    if not (18.0 <= cm <= 34.0):
        return jsonify({'success': False, 'error': 'Please enter a foot length between 18 and 34 cm.'}), 400

    result = _find_size(cm)
    if not result:
        return jsonify({'success': False, 'error': 'No size found.'}), 404

    session['shoe_size_eu'] = result['eu']
    session['shoe_size_uk'] = result['uk']
    session['shoe_size_us_m'] = result['us_m']
    session['shoe_size_us_w'] = result['us_w']
    session['shoe_size_cm'] = result['cm']

    return jsonify({'success': True, 'size': result})


@catalog_bp.route('/shoe/<shoe_id>')
def shoe_detail(shoe_id):
    """
    Module 1: Shoe Details & Customization Entry Gateway
    Inspects selected shoe silhouette, technical specs, price, and checks if
    the shoe is customizable before routing directly to the customizer.
    """
    user = get_current_user()
    db_ok, _ = app_db.check_db_connection()
    shoe = None

    if db_ok:
        shoes_col = app_db.get_shoes_collection()
        shoe = _find_db_shoe(shoes_col, shoe_id)

    static_shoe = get_static_shoe(shoe_id)
    if shoe and not static_shoe:
        for field in ('shoe_id', 'slug', 'shoe_name', 'name', 'title'):
            static_shoe = get_static_shoe(shoe.get(field))
            if static_shoe:
                break
    if not shoe:
        shoe = static_shoe
    elif static_shoe:
        for field in ('editable_components', 'customization_mode'):
            if not shoe.get(field) and static_shoe.get(field):
                shoe[field] = static_shoe[field]

    if not shoe:
        flash("Shoe silhouette not found.", "warning")
        return redirect(url_for('catalog.explore'))

    shoe = _prepare_catalog_product(shoe)
    is_customizable = product_shoe_type(shoe) == 'customizable'

    return render_template('shoe_detail.html', user=user, shoe=shoe, is_customizable=is_customizable)
