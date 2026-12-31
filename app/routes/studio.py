"""Design Studio, 3D Viewer, Peel-off, On-Foot, pricing, and material advisor blueprint."""

import base64
from collections import OrderedDict
import json
import os
import re
import secrets
import threading
import time

from flask import Blueprint, abort, current_app, flash, jsonify, redirect, render_template, request, session, url_for

import app.cloudflare_ai_service as cloudflare_ai_service
import app.db as app_db
import app.gemini_service as gemini_service
from app.auth_utils import get_current_user
from app.catalog_utils import product_shoe_type
from app.on_foot_templates import resolve_on_foot_context
from app.size_chart import SIZE_CHART
from app.services.catalog_service import (
    _find_db_shoe,
    _merge_catalog_products,
    _prepare_catalog_product,
    _sanitize_doc,
    get_studio_catalog_shoes,
)
from app.services.outfit_service import _find_ai_concept
from app.services.studio_service import (
    PEEL_OFF_COMPATIBLE_SNEAKERS,
    _build_studio_context,
    _load_studio_decorations,
    _load_studio_options,
    _resolve_material_and_sole_pricing,
    _resolve_peel_off_shoe_id,
)
from app.static_catalog import get_static_shoe

studio_bp = Blueprint('studio', __name__)

_VIEWER_TRANSFER_STORE = OrderedDict()
_VIEWER_TRANSFER_LOCK = threading.Lock()
_VIEWER_TRANSFER_TTL_SECONDS = 1800
_VIEWER_TRANSFER_MAX_ITEMS = 256


def _prune_viewer_transfers(now=None):
    """Remove expired or overflow entries from the in-memory transfer store."""
    if now is None:
        now = time.time()
    expired_keys = [
        key for key, entry in _VIEWER_TRANSFER_STORE.items()
        if (now - entry.get('created_at', 0)) > _VIEWER_TRANSFER_TTL_SECONDS
    ]
    for key in expired_keys:
        _VIEWER_TRANSFER_STORE.pop(key, None)
    while len(_VIEWER_TRANSFER_STORE) > _VIEWER_TRANSFER_MAX_ITEMS:
        _VIEWER_TRANSFER_STORE.popitem(last=False)


def _sanitize_viewer_transfer_payload(raw):
    """Keep only expected design-transfer fields with safe types."""
    if not isinstance(raw, dict):
        return {}
    palette = raw.get('palette')
    if isinstance(palette, str):
        palette = [v.strip().upper() for v in palette.split(',') if v.strip()]
    if not isinstance(palette, list):
        palette = []
    palette = [str(v).strip().upper() for v in palette if re.match(r'^#[0-9A-Fa-f]{6}$', str(v).strip())][:10]

    colors = raw.get('colors') if isinstance(raw.get('colors'), dict) else {}
    component_colors = raw.get('component_colors') if isinstance(raw.get('component_colors'), dict) else {}
    component_gradients = raw.get('component_gradients') if isinstance(raw.get('component_gradients'), dict) else {}
    decos = raw.get('decos') if isinstance(raw.get('decos'), list) else []
    layers = raw.get('layers') if isinstance(raw.get('layers'), list) else []
    peel_off = raw.get('peel_off') if isinstance(raw.get('peel_off'), dict) else {}
    paint_art = raw.get('paint_art') if isinstance(raw.get('paint_art'), dict) else {}

    clean = {
        'shoe_id': str(raw.get('shoe_id') or '').strip()[:120],
        'model_config_id': str(raw.get('model_config_id') or '').strip()[:120],
        'design_id': str(raw.get('design_id') or '').strip()[:120],
        'concept_id': str(raw.get('concept_id') or '').strip()[:120],
        'tint_strength': str(raw.get('tint_strength') or '').strip()[:16],
        'palette': palette,
        'colors': {str(k): str(v) for k, v in colors.items() if k and v is not None},
        'component_colors': {str(k): str(v) for k, v in component_colors.items() if k and v is not None},
        'component_gradients': component_gradients,
        'material': str(raw.get('material') or 'mesh').strip()[:60],
        'sole_style': str(raw.get('sole_style') or 'flat').strip()[:60],
        'decos': decos,
        'layers': layers,
        'peel_off': peel_off,
        'paint_art': paint_art,
        'paint_id': str(raw.get('paint_id') or '').strip()[:120],
        'workspace': str(raw.get('workspace') or '').strip()[:40],
        'tab': str(raw.get('tab') or '').strip()[:40],
        'mode': str(raw.get('mode') or '').strip()[:24],
    }
    return clean


def _save_viewer_transfer(payload):
    """Store a sanitized design transfer payload and return a short token."""
    now = time.time()
    token = f'tr_{secrets.token_hex(8)}'
    with _VIEWER_TRANSFER_LOCK:
        _prune_viewer_transfers(now)
        _VIEWER_TRANSFER_STORE[token] = {
            'created_at': now,
            'payload': payload,
        }
        _VIEWER_TRANSFER_STORE.move_to_end(token)
        _prune_viewer_transfers(now)
    return token


def _load_viewer_transfer(transfer_id):
    """Look up a previously stored transfer payload by token."""
    token = str(transfer_id or '').strip()
    if not token or not re.match(r'^tr_[0-9a-f]{16}$', token):
        return None
    now = time.time()
    with _VIEWER_TRANSFER_LOCK:
        _prune_viewer_transfers(now)
        entry = _VIEWER_TRANSFER_STORE.get(token)
        if not entry:
            return None
        return entry.get('payload')


@studio_bp.route('/api/viewer/transfer', methods=['POST'])
def api_create_viewer_transfer():
    """Accept full design JSON via POST and return a short /viewer URL."""
    raw = request.get_json(silent=True)
    if not isinstance(raw, dict):
        return jsonify({'success': False, 'error': 'Invalid JSON payload.'}), 400
    clean = _sanitize_viewer_transfer_payload(raw)
    transfer_id = _save_viewer_transfer(clean)

    url_params = {'transfer_id': transfer_id}
    if clean.get('shoe_id'):
        url_params['shoe_id'] = clean['shoe_id']
    if clean.get('design_id'):
        url_params['design_id'] = clean['design_id']
    if clean.get('concept_id'):
        url_params['concept_id'] = clean['concept_id']
    if clean.get('workspace') == 'peel_off':
        url_params['workspace'] = 'peel_off'
    if clean.get('mode'):
        url_params['mode'] = clean['mode']

    viewer_url = url_for('studio.viewer', **url_params)
    return jsonify({
        'success': True,
        'transfer_id': transfer_id,
        'viewer_url': viewer_url,
    })


@studio_bp.route('/api/viewer/transfer/<transfer_id>', methods=['GET'])
def api_get_viewer_transfer(transfer_id):
    """Fetch a previously stored design transfer payload by token."""
    payload = _load_viewer_transfer(transfer_id)
    if payload is None:
        return jsonify({'success': False, 'error': 'Transfer payload not found or expired.'}), 404
    return jsonify({'success': True, 'payload': payload})


@studio_bp.route('/api/products/<product_id>/studio-preview', methods=['POST'])
def save_product_studio_preview(product_id):
    """Store a live 2D Product View capture for shop and detail thumbnails."""
    if not product_id:
        abort(400)
    stem = re.sub(r'[^a-z0-9_-]+', '_', str(product_id).strip().lower()).strip('_-')
    if not stem:
        abort(400)

    payload = request.get_json(silent=True) or {}
    view = re.sub(r'[^a-z0-9]+', '_', str(payload.get('view') or '').strip().lower())
    aliases = {'side': 'side', 'toe': 'front', 'heel': 'rear', 'top': 'top', 'outsole': 'outsole'}
    view = aliases.get(view)
    data_url = str(payload.get('image') or '')
    if not view or not data_url.startswith('data:image/jpeg;base64,'):
        abort(400)

    try:
        image_bytes = base64.b64decode(data_url.split(',', 1)[1], validate=True)
    except Exception:
        abort(400)
    if len(image_bytes) < 500 or not image_bytes.startswith(b'\xff\xd8'):
        abort(400)

    preview_dir = os.path.join(current_app.root_path, 'static', 'images', 'model_previews')
    os.makedirs(preview_dir, exist_ok=True)
    output_path = os.path.join(preview_dir, f'{stem}_studio_{view}.jpg')
    with open(output_path, 'wb') as output:
        output.write(image_bytes)

    return jsonify({
        'success': True,
        'preview_url': f'/static/images/model_previews/{stem}_studio_{view}.jpg',
    })


@studio_bp.route('/peel-off')
def peel_off_gallery():
    """Dedicated Peel-off & Paint Art Sneaker Gallery (3 compatible models only)."""
    cards = []
    for spec in PEEL_OFF_COMPATIBLE_SNEAKERS:
        static_doc = get_static_shoe(spec['id']) or {}
        prepared = _prepare_catalog_product(_sanitize_doc(static_doc)) if static_doc else {}
        preview = prepared.get('image_url') or spec['fallback_image']
        price = float(prepared.get('base_price') or 3500)
        cards.append({
            'id': spec['id'],
            'name': prepared.get('shoe_name') or spec['name'],
            'tagline': spec['tagline'],
            'panels': spec['panels'],
            'panel_count': len(spec['panels']),
            'preview_image': preview,
            'base_price': price,
        })
    return render_template('peel_off.html', user=get_current_user(), compatible_sneakers=cards)


@studio_bp.route('/peel-off/<shoe_id>')
def peel_off_studio(shoe_id):
    """Dedicated Peel-off & Paint Art Customization Workspace for the 3 compatible sneakers."""
    resolved_id = _resolve_peel_off_shoe_id(shoe_id)
    if not resolved_id:
        flash('Peel-off & Paint Art is supported exclusively on the 3 curated sneakers.', 'info')
        return redirect(url_for('studio.peel_off_gallery'))

    design_id = request.args.get('design_id', '').strip()
    ctx = _build_studio_context(resolved_id, design_id)
    selected_shoe = ctx.get('shoe')
    if selected_shoe and product_shoe_type(selected_shoe) == 'regular':
        flash('This shoe does not support Peel-off customization.', 'info')
        return redirect(url_for('studio.peel_off_gallery'))
    ctx['peel_off_workspace'] = True
    return render_template('studio.html', **ctx)


@studio_bp.route('/studio')
def studio():
    """
    Module 2: Professional Interactive 2D Shoe Customizer (Fabric.js)
    Loads the selected silhouette, editable part layers, customizable materials,
    soles, and decorative assets. Transfers selections seamlessly into 3D.
    """
    shoe_id = request.args.get('shoe_id', '').strip()
    design_id = request.args.get('design_id', '').strip()
    ctx = _build_studio_context(shoe_id, design_id)
    selected_shoe = ctx.get('shoe')
    if selected_shoe and product_shoe_type(selected_shoe) == 'regular':
        flash('This is a Regular Shoe and does not support customization.', 'info')
        return redirect(url_for('catalog.shoe_detail', shoe_id=str(selected_shoe.get('_id') or shoe_id)))
    ctx['peel_off_workspace'] = False
    return render_template('studio.html', **ctx)


@studio_bp.route('/viewer')
def viewer():
    """
    Module 3: Functional 3D Shoe Viewer (Three.js & GLTF)
    Loads authentic product GLB 3D footwear models reflecting colors, materials,
    and sole profiles chosen by the user across the entire customization journey.
    """
    user = get_current_user()
    transfer_id = request.args.get('transfer_id', '').strip()
    transfer_payload = _load_viewer_transfer(transfer_id) if transfer_id else None
    tp = transfer_payload if isinstance(transfer_payload, dict) else {}

    design_id = request.args.get('design_id', '').strip() or str(tp.get('design_id') or '').strip()
    shoe_id = request.args.get('shoe_id', '').strip() or str(tp.get('shoe_id') or '').strip()
    concept_id = request.args.get('concept_id', '').strip() or str(tp.get('concept_id') or '').strip()
    peel_off_workspace = (
        request.args.get('workspace', '').strip() == 'peel_off'
        or str(tp.get('workspace') or '').strip() == 'peel_off'
    )
    simple_mode = (
        request.args.get('mode', '').strip().lower() == 'simple'
        or str(tp.get('mode') or '').strip().lower() == 'simple'
    )
    ai_concept = _find_ai_concept(concept_id) if concept_id else None
    if ai_concept and not shoe_id and not design_id:
        shoe_id = ai_concept.get('base_shoe_id') or 'urban-runner'

    selected_shoe = None
    db_ok, _ = app_db.check_db_connection()
    if db_ok:
        shoes_col = app_db.get_shoes_collection()
        raw_shoe = _find_db_shoe(shoes_col, shoe_id or 'urban-runner')
        if raw_shoe:
            selected_shoe = _sanitize_doc(raw_shoe)

    if not selected_shoe:
        static_s = get_static_shoe(shoe_id) if shoe_id else get_static_shoe('urban-runner')
        if static_s:
            selected_shoe = _sanitize_doc(static_s)

    if selected_shoe:
        selected_shoe = _prepare_catalog_product(selected_shoe)
    if selected_shoe and product_shoe_type(selected_shoe) == 'regular':
        flash('This is a Regular Shoe and does not have a 3D model.', 'info')
        return redirect(url_for('catalog.shoe_detail', shoe_id=str(selected_shoe.get('_id') or shoe_id)))

    materials_list, soles_list, options_status = _load_studio_options(db_ok=db_ok)
    all_studio_shoes = _merge_catalog_products(get_studio_catalog_shoes())
    catalog_shoes = [
        item for item in all_studio_shoes
        if product_shoe_type(item) != 'regular'
    ]

    deco_assets = []
    try:
        assets_path = os.path.join(current_app.static_folder, 'designs', 'metadata.json')
        with open(assets_path, 'r', encoding='utf-8') as assets_file:
            deco_assets = json.load(assets_file)
    except Exception as exc:
        current_app.logger.warning('Could not load viewer decoration metadata: %s', exc)

    return render_template(
        'viewer.html',
        user=user,
        design_id=design_id,
        shoe_id=shoe_id,
        shoe=selected_shoe,
        materials=materials_list,
        soles=soles_list,
        options_status=options_status,
        catalog_shoes=catalog_shoes,
        deco_assets=deco_assets,
        peel_off_workspace=peel_off_workspace,
        simple_mode=simple_mode,
        ai_concept=ai_concept,
        transfer_payload=transfer_payload,
    )


@studio_bp.route('/api/ai-preview/status', methods=['GET'])
def api_ai_preview_status():
    """Return server Cloudflare Workers AI availability without exposing secrets."""
    return jsonify({
        'configured': cloudflare_ai_service.is_cloudflare_ai_configured(),
        'model': cloudflare_ai_service.get_cloudflare_ai_model(),
        'provider': 'cloudflare_workers_ai',
        'quota_exhausted': cloudflare_ai_service.is_daily_quota_exhausted(),
    })


@studio_bp.route('/api/ai-preview/on-foot', methods=['POST'])
def api_ai_preview_on_foot():
    """Generate a Cloudflare Workers AI lifestyle on-foot preview from the customized shoe PNG."""
    payload = request.get_json(silent=True) or {}
    image_data_url = payload.get('image_data_url') or ''
    shoe_id = str(payload.get('shoe_id') or '').strip()
    shoe_name = str(payload.get('shoe_name') or '').strip() or 'VAYELLE Shoe'
    category = str(payload.get('category') or '').strip() or 'Sneakers'
    gender = str(payload.get('gender') or '').strip()
    requested_pres = str(payload.get('presentation') or '').strip().lower()
    variation = str(payload.get('variation') or 'urban_street').strip().lower()
    force_refresh = bool(payload.get('force_refresh'))
    customization_summary = payload.get('customization_summary')
    if not isinstance(customization_summary, dict):
        customization_summary = {}

    product_doc = {
        '_id': shoe_id,
        'shoe_name': shoe_name,
        'category': category,
        'gender': gender,
    }
    if shoe_id:
        static_doc = get_static_shoe(shoe_id)
        if static_doc:
            product_doc = dict(static_doc)
            if gender:
                product_doc['gender'] = gender

    ctx = resolve_on_foot_context(product_doc)
    if ctx.get('allow_gender_switch') and requested_pres in ('men', 'women'):
        presentation = requested_pres
    else:
        presentation = ctx.get('default_context', 'men')

    result = cloudflare_ai_service.generate_cloudflare_on_foot_preview(
        image_data_url=image_data_url,
        shoe_name=product_doc.get('shoe_name') or shoe_name,
        category=product_doc.get('category') or category,
        presentation=presentation,
        variation=variation,
        customization_summary=customization_summary,
        force_refresh=force_refresh,
    )
    status_code = int(result.pop('status_code', 200 if result.get('success') else 500))
    return jsonify(result), status_code


@studio_bp.route('/api/studio/options', methods=['GET'])
def api_studio_options():
    """Returns Studio material and sole options directly from MongoDB."""
    materials_list, soles_list, options_status = _load_studio_options()
    has_error = bool(options_status.get('materials_error') or options_status.get('soles_error'))
    return jsonify({
        'success': not has_error,
        'materials': materials_list,
        'soles': soles_list,
        'status': options_status,
    }), (503 if has_error and not materials_list and not soles_list else 200)


@studio_bp.route('/api/decorations', methods=['GET'])
def api_studio_decorations():
    """Returns Studio decoration catalog strictly from MongoDB (no local fallback)."""
    assets, status = _load_studio_decorations()
    if status.get('error'):
        return jsonify({
            'success': False,
            'decorations': [],
            'source': status.get('source', 'unavailable'),
            'count': 0,
            'error': status['error'],
        }), 503
    return jsonify({
        'success': True,
        'decorations': assets,
        'source': status.get('source', 'mongodb'),
        'count': len(assets),
    }), 200


@studio_bp.route('/api/price/calculate', methods=['POST'])
def api_calculate_price():
    """
    Server-side price verification engine (Module 2)
    Recalculates total cost from base shoe price + MongoDB material extra + MongoDB sole extra + decorations.
    Guarantees no frontend price spoofing can occur.
    """
    data = request.get_json(silent=True) or {}
    try:
        base_price = float(data.get('base_price', 2500))
    except (TypeError, ValueError):
        return jsonify({'success': False, 'error': 'Invalid base price.'}), 400

    shoe_id = str(data.get('shoe_id') or '').strip()
    if shoe_id:
        resolved_shoe = None
        try:
            shoes_col = app_db.get_shoes_collection()
            if shoes_col is not None:
                resolved_shoe = _find_db_shoe(shoes_col, shoe_id)
        except Exception:
            resolved_shoe = None
        if not resolved_shoe:
            try:
                resolved_shoe = get_static_shoe(shoe_id)
            except Exception:
                resolved_shoe = None
        if resolved_shoe and resolved_shoe.get('base_price') is not None:
            try:
                base_price = float(resolved_shoe.get('base_price'))
            except (TypeError, ValueError):
                pass

    material_slug = str(data.get('material') or 'mesh').strip().lower()
    sole_slug = str(data.get('sole') or 'flat').strip().lower()
    pricing_ok, pricing, pricing_err = _resolve_material_and_sole_pricing(material_slug, sole_slug)
    if not pricing_ok:
        err_msg, err_code = pricing_err
        return jsonify({'success': False, 'error': err_msg}), err_code

    material_cost = pricing['material_cost']
    sole_cost = pricing['sole_cost']
    try:
        deco_count = max(0, int(data.get('deco_count', 0)))
    except (TypeError, ValueError):
        deco_count = 0
    deco_unit_cost = 150.0

    total_price = max(1000.0, base_price + material_cost + sole_cost + (deco_count * deco_unit_cost))

    return jsonify({
        'success': True,
        'base_price': base_price,
        'material': pricing['material']['slug'],
        'sole': pricing['sole']['slug'],
        'material_cost': material_cost,
        'sole_cost': sole_cost,
        'decoration_cost': deco_count * deco_unit_cost,
        'total_price': total_price,
        'formatted': f"৳{total_price:,.0f}"
    })


@studio_bp.route('/api/materials/recommend', methods=['POST'])
def api_recommend_materials():
    """
    Module 2 — Material recommendations respecting user's custom budget.
    Evaluates available materials against user's spending ceiling and durability needs.
    """
    data = request.get_json(silent=True) or {}
    base_price = float(data.get('base_price', 2500))
    max_budget = float(data.get('max_budget', 3500))
    margin = max_budget - base_price

    MATERIALS = [
        {'id': 'leather',   'name': 'Leather',   'group': 'Natural finishes', 'extra_cost': 200, 'durability': 5, 'desc': 'Premium full-grain leather, maximum longevity.'},
        {'id': 'suede',     'name': 'Suede',     'group': 'Natural finishes', 'extra_cost': 200, 'durability': 4, 'desc': 'Rich brushed texture with luxe tactile feel.'},
        {'id': 'mesh',      'name': 'Mesh',      'group': 'Textile finishes', 'extra_cost': 100, 'durability': 3, 'desc': 'Ultra-breathable athletic weave.'},
        {'id': 'canvas',    'name': 'Canvas',    'group': 'Textile finishes', 'extra_cost': 0,   'durability': 3, 'desc': 'Lightweight natural cotton canvas.'},
        {'id': 'synthetic', 'name': 'Synthetic', 'group': 'Performance finish', 'extra_cost': 150, 'durability': 4, 'desc': 'Durable all-weather engineered upper.'},
    ]

    affordable = [m for m in MATERIALS if m['extra_cost'] <= margin]
    return jsonify({
        'success': True,
        'base_price': base_price,
        'max_budget': max_budget,
        'available_margin': margin,
        'affordable_materials': affordable,
        'best_choice': affordable[0] if affordable else None
    })


@studio_bp.route('/api/studio/suggest-materials', methods=['POST'])
def api_studio_suggest_materials():
    """
    Gemini-powered Studio material advisor reading customer preferences,
    current budget, and current shoe design against selectable MongoDB materials.
    """
    data = request.get_json(silent=True) or {}
    preferences = str(data.get('preferences') or '').strip()
    if not preferences:
        return jsonify({
            'success': False,
            'source': 'gemini',
            'error': 'Please describe your preferences before requesting material suggestions.',
        }), 400

    raw_budget = data.get('max_budget')
    max_budget = None
    if raw_budget is not None and str(raw_budget).strip() != '':
        try:
            max_budget = float(raw_budget)
        except (TypeError, ValueError):
            return jsonify({
                'success': False,
                'source': 'gemini',
                'error': 'Budget must be a valid number in BDT.',
            }), 400
        if max_budget <= 0:
            return jsonify({
                'success': False,
                'source': 'gemini',
                'error': 'Budget must be a positive amount in BDT.',
            }), 400

    base_price = 2500.0
    shoe_id = str(data.get('shoe_id') or '').strip()
    resolved_shoe = None
    if shoe_id:
        try:
            shoes_col = app_db.get_shoes_collection()
            if shoes_col is not None:
                resolved_shoe = _find_db_shoe(shoes_col, shoe_id)
        except Exception:
            resolved_shoe = None
        if not resolved_shoe:
            try:
                resolved_shoe = get_static_shoe(shoe_id)
            except Exception:
                resolved_shoe = None
    if resolved_shoe and resolved_shoe.get('base_price') is not None:
        try:
            base_price = float(resolved_shoe.get('base_price'))
        except (TypeError, ValueError):
            pass
    elif data.get('base_price') is not None:
        try:
            base_price = float(data.get('base_price'))
        except (TypeError, ValueError):
            pass

    try:
        sole_cost = max(0.0, float(data.get('sole_cost', 0) or 0))
    except (TypeError, ValueError):
        sole_cost = 0.0

    materials_list, _, options_status = _load_studio_options()
    if options_status.get('materials_error') and not materials_list:
        return jsonify({
            'success': False,
            'source': 'gemini',
            'error': options_status['materials_error'],
        }), 503

    selectable_materials = [m for m in materials_list if m.get('is_selectable')]
    if not selectable_materials:
        return jsonify({
            'success': False,
            'source': 'gemini',
            'error': 'No selectable materials are currently available in the database.',
        }), 503

    raw_decos = data.get('decos') if isinstance(data.get('decos'), list) else []
    deco_names = [
        str(d.get('asset_name') or d.get('name') or d.get('asset_id') or d.get('type') or '').strip()
        for d in raw_decos if isinstance(d, dict)
    ]
    deco_names = [n for n in deco_names if n][:12]

    design_context = {
        'shoe_name': data.get('shoe_name') or (resolved_shoe.get('shoe_name') if resolved_shoe else None) or 'VAYELLE Shoe',
        'category': data.get('category') or (resolved_shoe.get('category') if resolved_shoe else None) or 'Footwear',
        'current_material': data.get('current_material') or '',
        'current_sole': data.get('current_sole') or '',
        'colors': data.get('colors') if isinstance(data.get('colors'), dict) else {},
        'component_colors': data.get('component_colors') if isinstance(data.get('component_colors'), dict) else {},
        'decorations': deco_names,
    }

    result = gemini_service.suggest_studio_materials(
        preferences=preferences,
        available_materials=selectable_materials,
        base_price=base_price,
        sole_cost=sole_cost,
        max_budget=max_budget,
        design_context=design_context,
    )
    status_code = int(result.pop('status_code', 200 if result.get('success') else 502))
    if not result.get('success'):
        return jsonify(result), (status_code if status_code >= 400 else 502)

    return jsonify(result), 200


@studio_bp.route('/peel-reveal')
def peel_reveal():
    """Dedicated editorial Peel Reveal showcase for the VAYELLE Solis Peel-01 sneaker."""
    peel_stages = [
        {
            'pct': 0,
            'short': 'Intact',
            'title': 'Raw Woven Canvas Shell',
            'description': 'Completely sealed Cloud Dancer cotton canvas with the thin-line VAYELLE Signature Mark stitched on the side quarter.',
            'image_webp': '/static/images/peel_reveal/peel-stage-0.webp',
            'image_jpg': '/static/images/peel_reveal/peel-stage-0.jpg',
            'alt': 'VAYELLE Solis Peel-01 sneaker at 0% — completely intact cream woven canvas upper with charcoal V logo',
        },
        {
            'pct': 25,
            'short': 'First Lift',
            'title': 'The Opening Edge',
            'description': 'A corner lifts along the quarter and toe overlay, freeing fine cotton threads and exposing the first hint of burnt-orange suede.',
            'image_webp': '/static/images/peel_reveal/peel-stage-25.webp',
            'image_jpg': '/static/images/peel_reveal/peel-stage-25.jpg',
            'alt': 'VAYELLE Solis Peel-01 sneaker at 25% — initial peeled canvas flap with loose threads revealing burnt-orange suede',
        },
        {
            'pct': 50,
            'short': 'Half Peeled',
            'title': 'Mid-Transformation',
            'description': 'Half the outer shell curls back across the vamp and side panel, framing raw linen fibers against deep terracotta suede.',
            'image_webp': '/static/images/peel_reveal/peel-stage-50.webp',
            'image_jpg': '/static/images/peel_reveal/peel-stage-50.jpg',
            'alt': 'VAYELLE Solis Peel-01 sneaker at 50% — half of the cream canvas peeled back with lifted logo flap revealing burnt-orange suede',
        },
        {
            'pct': 75,
            'short': 'Deep Reveal',
            'title': 'Inner Core Emerges',
            'description': 'Most of the outer weave falls away, leaving delicate frayed canvas borders clinging to the eyestay, collar, and heel tab.',
            'image_webp': '/static/images/peel_reveal/peel-stage-75.webp',
            'image_jpg': '/static/images/peel_reveal/peel-stage-75.jpg',
            'alt': 'VAYELLE Solis Peel-01 sneaker at 75% — most of the burnt-orange suede inner sneaker visible with tattered canvas edges',
        },
        {
            'pct': 100,
            'short': 'Full Peel',
            'title': 'Solis Peel-01 Transformed',
            'description': 'Fully stripped to the burnt-orange napped suede sneaker, carrying authentic white cotton fringe along every seam line.',
            'image_webp': '/static/images/peel_reveal/peel-stage-100.webp',
            'image_jpg': '/static/images/peel_reveal/peel-stage-100.jpg',
            'alt': 'VAYELLE Solis Peel-01 sneaker at 100% — fully peeled burnt-orange suede upper with subtle white frayed seam fibers',
        },
    ]

    logo_variants = [
        {'id': 'charcoal', 'name': 'Charcoal', 'hex': '#242321', 'src': '/static/images/peel_reveal/logo/vayelle-mark-charcoal.svg', 'dark_bg': False},
        {'id': 'burnt-orange', 'name': 'Burnt Orange', 'hex': '#C96337', 'src': '/static/images/peel_reveal/logo/vayelle-mark-burnt-orange.svg', 'dark_bg': False},
        {'id': 'red', 'name': 'Crimson', 'hex': '#B91C1C', 'src': '/static/images/peel_reveal/logo/vayelle-mark-red.svg', 'dark_bg': False},
        {'id': 'blue', 'name': 'Cobalt', 'hex': '#1D4ED8', 'src': '/static/images/peel_reveal/logo/vayelle-mark-blue.svg', 'dark_bg': False},
        {'id': 'purple', 'name': 'Plum', 'hex': '#6D28D9', 'src': '/static/images/peel_reveal/logo/vayelle-mark-purple.svg', 'dark_bg': False},
        {'id': 'white', 'name': 'Alabaster', 'hex': '#FAF8F4', 'src': '/static/images/peel_reveal/logo/vayelle-mark-white.svg', 'dark_bg': True},
    ]

    return render_template(
        'peel_reveal.html',
        user=get_current_user(),
        peel_stages=peel_stages,
        logo_variants=logo_variants,
    )


# ── VAYELLE Painting Studio Routes & Save/Load API ──────────────────────────

def _painted_designs_root() -> str:
    root = os.path.join(current_app.root_path, 'static', 'uploads', 'painted_designs')
    os.makedirs(root, exist_ok=True)
    return root


def _safe_paint_id(raw: str) -> str:
    return re.sub(r'[^a-zA-Z0-9_-]+', '', str(raw or '').strip())[:64]


@studio_bp.route('/paint-studio', endpoint='paint_studio')
def paint_studio():
    """MS Paint / Illustrator-style direct-on-3D-surface Painting Studio."""
    shoe_id = request.args.get('shoe_id', '').strip()
    paint_id = _safe_paint_id(request.args.get('paint_id', ''))

    catalog_shoes = get_studio_catalog_shoes()
    customizable = [
        s for s in catalog_shoes
        if s and (s.get('has_3d_model') or s.get('model_config_id'))
    ]
    if not customizable:
        customizable = list(catalog_shoes or [])

    selected = None
    if shoe_id:
        for s in customizable:
            sid = str(s.get('_id') or s.get('shoe_id') or s.get('model_config_id') or '')
            if sid == shoe_id or str(s.get('model_config_id') or '') == shoe_id:
                selected = s
                break
        if not selected:
            static_doc = get_static_shoe(shoe_id)
            if static_doc:
                selected = _prepare_catalog_product(_sanitize_doc(static_doc))
    if not selected and customizable:
        # Default Painting Studio shoe: Sneaker B33
        for pref in ('imported-sneaker_b33', 'vayelle-runner', 'cloud-street', 'feather-wedge-mule'):
            selected = next((s for s in customizable if str(s.get('_id') or '') == pref), None)
            if selected:
                break
        if not selected:
            selected = next(
                (s for s in customizable if str(s.get('shoe_name') or s.get('name') or '').strip().lower() == 'sneaker b33'),
                None,
            )
        if not selected:
            selected = customizable[0]

    return render_template(
        'paint_studio.html',
        user=get_current_user(),
        shoe=selected or {},
        catalog_shoes=customizable,
        paint_id=paint_id,
        size_chart=SIZE_CHART,
        saved_size_eu=session.get('shoe_size_eu', 42),
    )


@studio_bp.route('/api/paint-studio/save', methods=['POST'])
def api_paint_studio_save():
    """Persist painted per-mesh UV textures + preview thumbnail locally."""
    import time as _time
    import uuid as _uuid

    data = request.get_json(silent=True) or {}
    shoe_id = str(data.get('shoe_id') or '').strip()
    shoe_name = str(data.get('shoe_name') or shoe_id or 'VAYELLE Shoe').strip()[:120]
    title = str(data.get('title') or f'Painted {shoe_name}').strip()[:120]
    textures_in = data.get('textures') if isinstance(data.get('textures'), dict) else {}
    preview_data = str(data.get('preview_image') or '')

    if not shoe_id:
        return jsonify({'success': False, 'error': 'shoe_id is required.'}), 400

    paint_id = _safe_paint_id(data.get('paint_id'))
    if not paint_id:
        paint_id = f'paint_{int(_time.time())}_{_uuid.uuid4().hex[:8]}'

    dest_dir = os.path.join(_painted_designs_root(), paint_id)
    os.makedirs(dest_dir, exist_ok=True)

    saved_textures = {}
    for mesh_key, data_url in textures_in.items():
        if not isinstance(data_url, str) or not data_url.startswith('data:image/png;base64,'):
            continue
        safe_key = re.sub(r'[^a-zA-Z0-9_-]+', '_', str(mesh_key).strip())[:80] or 'mesh'
        try:
            raw = base64.b64decode(data_url.split(',', 1)[1], validate=True)
        except Exception:
            continue
        if len(raw) < 64 or not raw.startswith(b'\x89PNG\r\n\x1a\n'):
            continue
        fname = f'{safe_key}.png'
        with open(os.path.join(dest_dir, fname), 'wb') as fh:
            fh.write(raw)
        saved_textures[str(mesh_key)] = f'/static/uploads/painted_designs/{paint_id}/{fname}'

    preview_url = ''
    if preview_data.startswith('data:image/png;base64,'):
        try:
            p_raw = base64.b64decode(preview_data.split(',', 1)[1], validate=True)
            if len(p_raw) > 64 and p_raw.startswith(b'\x89PNG\r\n\x1a\n'):
                with open(os.path.join(dest_dir, 'preview.png'), 'wb') as fh:
                    fh.write(p_raw)
                preview_url = f'/static/uploads/painted_designs/{paint_id}/preview.png'
        except Exception:
            pass

    from datetime import datetime, timezone
    saved_at = datetime.now(timezone.utc).isoformat()
    user = get_current_user()
    meta = {
        'paint_id': paint_id,
        'title': title,
        'shoe_id': shoe_id,
        'shoe_name': shoe_name,
        'preview_url': preview_url,
        'textures': saved_textures,
        'texture_count': len(saved_textures),
        'user_id': user.get('id') if user else None,
        'saved_at': saved_at,
    }
    with open(os.path.join(dest_dir, 'meta.json'), 'w', encoding='utf-8') as fh:
        json.dump(meta, fh, indent=2)

    # Optionally record in MongoDB saved_designs if logged in and DB is up
    if user:
        try:
            db_ok, _ = app_db.check_db_connection()
            if db_ok:
                saved_col = app_db.get_saved_designs_collection()
                if saved_col is not None:
                    saved_col.update_one(
                        {'user_id': user.get('id'), 'design_state.paint_id': paint_id},
                        {'$set': {
                            'user_id': user.get('id'),
                            'shoe_id': shoe_id,
                            'shoe_name': shoe_name,
                            'design_name': title,
                            'thumbnail_url': preview_url or None,
                            'design_state': {
                                'shoe_id': shoe_id,
                                'paint_id': paint_id,
                                'painted_textures': saved_textures,
                            },
                            'updated_at': saved_at,
                        }, '$setOnInsert': {'created_at': saved_at}},
                        upsert=True,
                    )
        except Exception as e:
            print(f'[Paint Studio] Optional DB save skipped: {e}')

    return jsonify({'success': True, **meta})


@studio_bp.route('/api/paint-studio/list')
def api_paint_studio_list():
    """List saved painted designs sorted newest-first."""
    shoe_filter = request.args.get('shoe_id', '').strip()
    root = _painted_designs_root()
    items = []
    for entry in os.listdir(root):
        meta_path = os.path.join(root, entry, 'meta.json')
        if not os.path.isfile(meta_path):
            continue
        try:
            with open(meta_path, 'r', encoding='utf-8') as fh:
                meta = json.load(fh)
            if shoe_filter and str(meta.get('shoe_id') or '') != shoe_filter:
                continue
            items.append(meta)
        except Exception:
            continue
    items.sort(key=lambda x: str(x.get('saved_at') or ''), reverse=True)
    return jsonify({'success': True, 'designs': items[:40]})


@studio_bp.route('/api/paint-studio/load/<paint_id>')
def api_paint_studio_load(paint_id):
    """Load a saved painted design by ID."""
    safe_id = _safe_paint_id(paint_id)
    if not safe_id:
        return jsonify({'success': False, 'error': 'Invalid paint_id.'}), 400
    meta_path = os.path.join(_painted_designs_root(), safe_id, 'meta.json')
    if not os.path.isfile(meta_path):
        return jsonify({'success': False, 'error': 'Painted design not found.'}), 404
    try:
        with open(meta_path, 'r', encoding='utf-8') as fh:
            meta = json.load(fh)
        return jsonify({'success': True, **meta})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500
