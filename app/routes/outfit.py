"""Outfit upload, Gemini vision analysis, and AI recommendation blueprint."""

import os
import uuid
from datetime import datetime, timezone

from PIL import Image
from flask import Blueprint, current_app, jsonify, make_response, render_template, request, session, url_for

import app.cloudflare_ai_service as cloudflare_ai_service
import app.db as app_db
import app.gemini_service as gemini_service
from app.auth_utils import get_current_user
from app.catalog_utils import product_shoe_type
from app.services.catalog_service import _merge_catalog_products, get_studio_catalog_shoes
from app.services.outfit_service import (
    _MAX_SIZE,
    _UPLOAD_FOLDER,
    _allowed_ext,
    _ensure_fresh_outfit_analysis,
    _filter_and_rank_recommendations,
    _find_ai_concept,
    _fmt_size,
    _get_valid_session_concepts,
    _is_complete_outfit_analysis,
    _magic_type,
    _normalize_outfit_occasion,
    _normalize_outfit_shoe_style,
)

outfit_bp = Blueprint('outfit', __name__)


@outfit_bp.route('/outfit-upload', methods=['GET', 'POST'])
def outfit_upload():
    """
    Module 1 — Khairul Islam Bhuiya
    Outfit Image Upload with full backend validation:
      • File-type check  (extension + magic-byte verification)
      • File-size check  (max 5 MB)
      • Saves to static/uploads/outfits/  with a UUID filename
      • Stores filename in session for downstream analysis routes
    """
    user = get_current_user()

    if request.method == 'POST':
        if 'outfit_image' not in request.files:
            return jsonify({'success': False, 'error': 'No file attached to the request.'}), 400

        file = request.files['outfit_image']

        if not file or file.filename == '':
            return jsonify({'success': False, 'error': 'No file was selected.'}), 400

        if not _allowed_ext(file.filename):
            return jsonify({
                'success': False,
                'error': 'Invalid file type. Only JPG and PNG images are accepted.'
            }), 415

        file.seek(0, 2)
        size_bytes = file.tell()
        file.seek(0)

        if size_bytes == 0:
            return jsonify({'success': False, 'error': 'The uploaded file is empty.'}), 400

        if size_bytes > _MAX_SIZE:
            return jsonify({
                'success': False,
                'error': f'File too large ({_fmt_size(size_bytes)}). Maximum allowed size is 5 MB.'
            }), 413

        header = file.read(12)
        file.seek(0)
        real_type = _magic_type(header)

        suffix = file.filename.rsplit('.', 1)[-1].lower()
        if real_type != ('jpg' if suffix == 'jpeg' else suffix):
            return jsonify({
                'success': False,
                'error': 'File content does not match a valid JPG or PNG image.'
            }), 415

        try:
            with Image.open(file.stream) as image:
                if image.width * image.height > 32_000_000:
                    raise ValueError
                image.verify()
            file.seek(0)
            with Image.open(file.stream) as image:
                image.load()
            file.seek(0)
        except (OSError, ValueError, SyntaxError, EOFError, RuntimeError, Image.DecompressionBombError):
            return jsonify(success=False, error='Invalid image or image exceeds 32 megapixels.'), 415

        os.makedirs(_UPLOAD_FOLDER, exist_ok=True)
        filename = f"outfit_{uuid.uuid4().hex}.{real_type}"
        save_path = os.path.join(_UPLOAD_FOLDER, filename)
        file.save(save_path)

        session['outfit_filename'] = filename
        session['outfit_size_bytes'] = size_bytes
        session['outfit_size_formatted'] = _fmt_size(size_bytes)
        session['outfit_type'] = real_type.upper()
        session['outfit_occasion'] = _normalize_outfit_occasion(request.form.get('occasion'))
        session['outfit_shoe_style'] = _normalize_outfit_shoe_style(request.form.get('shoe_style'))
        session.pop('outfit_analysis', None)
        session.pop('outfit_ai_concepts', None)
        session.modified = True

        image_url = url_for('static', filename=f'uploads/outfits/{filename}')

        return jsonify({
            'success': True,
            'message': 'Outfit uploaded successfully!',
            'filename': filename,
            'image_url': image_url,
            'size_bytes': size_bytes,
            'size_formatted': _fmt_size(size_bytes),
            'file_type': real_type.upper(),
        })

    resp = make_response(render_template(
        'outfit_upload.html',
        user=user,
        existing_url=None,
        existing_size='',
        existing_type='',
        selected_occasion='',
        selected_shoe_style='',
    ))
    resp.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
    resp.headers['Pragma'] = 'no-cache'
    resp.headers['Expires'] = '0'
    return resp


@outfit_bp.route('/outfit-upload/clear', methods=['POST'])
def outfit_upload_clear():
    """Remove the stored outfit from the session (and disk if present)."""
    filename = session.pop('outfit_filename', None)
    session.pop('outfit_size_bytes', None)
    session.pop('outfit_size_formatted', None)
    session.pop('outfit_type', None)
    session.pop('outfit_analysis', None)
    session.pop('outfit_ai_concepts', None)
    session.pop('outfit_occasion', None)
    session.pop('outfit_shoe_style', None)
    session.modified = True

    if filename:
        path = os.path.join(_UPLOAD_FOLDER, filename)
        try:
            if os.path.exists(path):
                os.remove(path)
        except OSError:
            pass

    return jsonify({'success': True})


@outfit_bp.route('/outfit-analysis')
def outfit_analysis():
    """
    Module 3: Outfit Image Analysis Page (Diya Zerin & Khairul Islam Bhuiya)
    Extracts style attributes and color harmonies using Gemini Vision.
    """
    user = get_current_user()
    raw_name = session.get('outfit_filename')
    outfit_filename = os.path.basename(raw_name) if raw_name else None
    existing_url = None
    if outfit_filename and os.path.isfile(os.path.join(_UPLOAD_FOLDER, outfit_filename)):
        existing_url = url_for('static', filename=f'uploads/outfits/{outfit_filename}')
    else:
        if raw_name:
            session.pop('outfit_filename', None)
            session.pop('outfit_size_bytes', None)
            session.pop('outfit_size_formatted', None)
            session.pop('outfit_type', None)
            session.pop('outfit_analysis', None)
            session.modified = True
        outfit_filename = None

    raw_cached = session.get('outfit_analysis')
    existing_analysis_var = None
    if (
        outfit_filename is not None
        and _is_complete_outfit_analysis(raw_cached, expected_filename=outfit_filename)
    ):
        existing_analysis_var = raw_cached
    elif isinstance(raw_cached, dict):
        session.pop('outfit_analysis', None)
        session.pop('outfit_ai_concepts', None)
        session.modified = True

    selected_occasion = _normalize_outfit_occasion(session.get('outfit_occasion'))
    selected_shoe_style = _normalize_outfit_shoe_style(session.get('outfit_shoe_style'))
    occ_key = selected_occasion or 'auto'
    detected_gender = (existing_analysis_var or {}).get('target_gender')
    style_key = 'auto' if detected_gender == 'Men' else (selected_shoe_style or 'auto')
    matching_concepts = [
        c for c in _get_valid_session_concepts()
        if c.get('occasion', 'auto') == occ_key and c.get('shoe_style', 'auto') == style_key
    ] if existing_analysis_var else []

    return render_template(
        'outfit_analysis.html',
        user=user,
        outfit_filename=outfit_filename,
        existing_url=existing_url,
        existing_analysis_var=existing_analysis_var,
        selected_occasion=selected_occasion,
        selected_shoe_style=selected_shoe_style,
        ai_concepts=matching_concepts,
    )


@outfit_bp.route('/recommendations')
def recommendations():
    """
    Module 3: Smart Shoe Recommendations
    Matches catalog footwear strictly by target gender, customer occasion choice, women's heel/shoe style, and outfit style.
    """
    user = get_current_user()
    analysis = _ensure_fresh_outfit_analysis()

    raw_occ_arg = request.args.get('occasion')
    valid_occ_args = ('wedding', 'formal', 'casual', 'regular', 'party', 'sport', 'auto', '')
    if raw_occ_arg is not None and raw_occ_arg.strip().lower() in valid_occ_args:
        occasion = _normalize_outfit_occasion(raw_occ_arg)
        if occasion != _normalize_outfit_occasion(session.get('outfit_occasion')):
            session['outfit_occasion'] = occasion
            session.pop('outfit_ai_concepts', None)
            session.modified = True
    else:
        occasion = _normalize_outfit_occasion(session.get('outfit_occasion'))

    raw_style_arg = request.args.get('shoe_style')
    if raw_style_arg is not None:
        shoe_style = _normalize_outfit_shoe_style(raw_style_arg)
        if shoe_style != _normalize_outfit_shoe_style(session.get('outfit_shoe_style')):
            session['outfit_shoe_style'] = shoe_style
            session.pop('outfit_ai_concepts', None)
            session.modified = True
    else:
        shoe_style = _normalize_outfit_shoe_style(session.get('outfit_shoe_style'))

    db_ok, _ = app_db.check_db_connection()
    db_shoes = []
    if db_ok:
        shoes_col = app_db.get_shoes_collection()
        if shoes_col is not None:
            try:
                db_shoes = list(shoes_col.find({}))
            except Exception:
                db_shoes = []

    catalog_shoes = _merge_catalog_products(db_shoes)
    matching_shoes, style, target_gender = _filter_and_rank_recommendations(
        catalog_shoes,
        analysis,
        style_override=request.args.get('style'),
        gender_override=request.args.get('gender'),
        occasion_override=occasion,
        shoe_style_override=shoe_style,
    )
    sort_by = request.args.get('sort', 'best_match').strip().lower()
    if sort_by not in ('best_match', 'price_asc', 'price_desc', 'name_asc'):
        sort_by = 'best_match'
    if sort_by == 'price_asc':
        matching_shoes.sort(key=lambda s: float(s.get('base_price') or s.get('price') or 2500))
    elif sort_by == 'price_desc':
        matching_shoes.sort(key=lambda s: -float(s.get('base_price') or s.get('price') or 2500))
    elif sort_by == 'name_asc':
        matching_shoes.sort(key=lambda s: str(s.get('shoe_name') or s.get('name') or '').lower())

    effective_shoe_style = '' if target_gender == 'Men' else shoe_style
    occ_key = occasion or 'auto'
    style_key = effective_shoe_style or 'auto'
    ai_concepts = [
        c for c in _get_valid_session_concepts()
        if c.get('occasion', 'auto') == occ_key and c.get('shoe_style', 'auto') == style_key
    ] if analysis else []

    from app.routes.catalog import _load_showroom_previews
    return render_template(
        'recommendations.html',
        user=user,
        shoes=matching_shoes,
        analysis=analysis,
        selected_style=style,
        target_gender=target_gender,
        selected_occasion=occasion,
        selected_shoe_style=effective_shoe_style,
        sort_by=sort_by,
        ai_concepts=ai_concepts,
        showroom_previews=_load_showroom_previews(),
    )


@outfit_bp.route('/api/outfit/analyze', methods=['POST'])
def api_analyze_outfit():
    """
    Triggers Gemini Vision API on the uploaded outfit photo.
    Caches successful structured analysis in session and MongoDB outfit_analyses collection.
    """
    outfit_filename = os.path.basename(session.get('outfit_filename') or '')
    if not outfit_filename:
        return jsonify({'success': False, 'error': 'Please upload an outfit photo first.'}), 400

    image_path = os.path.join(_UPLOAD_FOLDER, outfit_filename)

    analysis_result = gemini_service.analyze_outfit_image(image_path)
    status_code = int(analysis_result.pop('status_code', 200 if analysis_result.get('success') else 502))

    if not analysis_result.get('success') or analysis_result.get('source') != 'gemini':
        return jsonify(analysis_result), (status_code if status_code >= 400 else 502)

    analysis_result['outfit_filename'] = outfit_filename
    session['outfit_analysis'] = analysis_result
    session.pop('outfit_ai_concepts', None)
    session.modified = True

    db_ok, _ = app_db.check_db_connection()
    if db_ok:
        outfit_col = app_db.get_outfit_analyses_collection()
        if outfit_col is not None:
            try:
                user = get_current_user()
                analysis_doc = {
                    'user_id': user.get('id') if user else 'anonymous',
                    'filename': outfit_filename,
                    'result': analysis_result,
                    'created_at': datetime.now(timezone.utc)
                }
                outfit_col.insert_one(analysis_doc)
            except Exception:
                pass

    return jsonify(analysis_result), 200


@outfit_bp.route('/api/outfit/occasion', methods=['POST'])
def api_set_outfit_occasion():
    """Persist the customer's occasion and women's shoe style preferences in session."""
    body = request.get_json(silent=True) or {}
    changed = False

    if 'occasion' in body:
        raw_occ = str(body.get('occasion') if body.get('occasion') is not None else '').strip().lower()
        if raw_occ not in (*cloudflare_ai_service.VALID_OCCASIONS, 'auto', ''):
            return jsonify({
                'success': False,
                'error': 'Invalid occasion. Choose wedding, formal, casual, regular, party, sport, or auto.',
            }), 400
        occ = _normalize_outfit_occasion(raw_occ)
        if occ != _normalize_outfit_occasion(session.get('outfit_occasion')):
            session['outfit_occasion'] = occ
            changed = True
    else:
        occ = _normalize_outfit_occasion(session.get('outfit_occasion'))

    if 'shoe_style' in body:
        raw_style = str(body.get('shoe_style') if body.get('shoe_style') is not None else '').strip().lower()
        if raw_style not in (*cloudflare_ai_service.VALID_SHOE_STYLES, *tuple(cloudflare_ai_service._SHOE_STYLE_ALIASES.keys()), 'auto', 'any', 'all', 'none', ''):
            return jsonify({
                'success': False,
                'error': 'Invalid shoe style. Choose high_heels, semi_heel, flat, wedge, sandal, sneaker, none, or auto.',
            }), 400
        sstyle = _normalize_outfit_shoe_style(raw_style)
        if sstyle != _normalize_outfit_shoe_style(session.get('outfit_shoe_style')):
            session['outfit_shoe_style'] = sstyle
            changed = True
    else:
        sstyle = _normalize_outfit_shoe_style(session.get('outfit_shoe_style'))

    if changed:
        session.pop('outfit_ai_concepts', None)
    session.modified = True
    return jsonify({'success': True, 'occasion': occ, 'shoe_style': sstyle}), 200


@outfit_bp.route('/api/outfit/generate-shoe-concepts', methods=['POST'])
def api_generate_outfit_shoe_concepts():
    """
    Generate AI shoe design pictures tailored to the analyzed outfit, occasion, and women's shoe style.
    Each generated picture is linked to a customizable catalog shoe and color palette for Design Studio.
    """
    analysis = _ensure_fresh_outfit_analysis()
    if not isinstance(analysis, dict) or not analysis.get('success'):
        return jsonify({'success': False, 'error': 'Please analyze an outfit photo first.'}), 400

    body = request.get_json(silent=True) or {}
    force_refresh = bool(body.get('force_refresh'))
    if 'occasion' in body:
        raw_occ = str(body.get('occasion') if body.get('occasion') is not None else '').strip().lower()
        if raw_occ not in (*cloudflare_ai_service.VALID_OCCASIONS, 'auto', ''):
            return jsonify({
                'success': False,
                'error': 'Invalid occasion. Choose wedding, formal, casual, regular, party, sport, or auto.',
            }), 400
        occ = _normalize_outfit_occasion(raw_occ)
        if occ != _normalize_outfit_occasion(session.get('outfit_occasion')):
            session['outfit_occasion'] = occ
            session.pop('outfit_ai_concepts', None)
            session.modified = True
    else:
        occ = _normalize_outfit_occasion(session.get('outfit_occasion'))

    if 'shoe_style' in body:
        raw_style = str(body.get('shoe_style') if body.get('shoe_style') is not None else '').strip().lower()
        if raw_style not in (*cloudflare_ai_service.VALID_SHOE_STYLES, *tuple(cloudflare_ai_service._SHOE_STYLE_ALIASES.keys()), 'auto', 'any', 'all', 'none', ''):
            return jsonify({
                'success': False,
                'error': 'Invalid shoe style. Choose high_heels, semi_heel, flat, wedge, sandal, sneaker, none, or auto.',
            }), 400
        sstyle = _normalize_outfit_shoe_style(raw_style)
        if sstyle != _normalize_outfit_shoe_style(session.get('outfit_shoe_style')):
            session['outfit_shoe_style'] = sstyle
            session.pop('outfit_ai_concepts', None)
            session.modified = True
    else:
        sstyle = _normalize_outfit_shoe_style(session.get('outfit_shoe_style'))

    if analysis.get('target_gender') == 'Men':
        sstyle = ''

    customizable_shoes = [
        s for s in _merge_catalog_products(get_studio_catalog_shoes())
        if product_shoe_type(s) == 'customizable'
    ]
    concepts_dir = os.path.join(current_app.static_folder, 'uploads', 'ai_concepts')

    result = cloudflare_ai_service.generate_outfit_shoe_concepts(
        analysis=analysis,
        catalog_shoes=customizable_shoes,
        output_dir=concepts_dir,
        outfit_filename=str(session.get('outfit_filename') or ''),
        occasion=occ,
        shoe_style=sstyle,
        force_refresh=force_refresh,
    )
    status_code = int(result.pop('status_code', 200 if result.get('success') else 502))
    if not result.get('success'):
        return jsonify(result), (status_code if status_code >= 400 else 502)

    session['outfit_ai_concepts'] = result.get('concepts') or []
    session.modified = True
    return jsonify(result), 200


@outfit_bp.route('/api/outfit/modify-concept', methods=['POST'])
def api_modify_outfit_concept():
    """Modify an existing selected AI shoe concept via image-to-image editing while preserving its identity."""
    body = request.get_json(silent=True) or {}
    concept_id = str(body.get('concept_id') or '').strip()
    instruction = str(body.get('instruction') or '').strip()[:300]

    if not instruction:
        return jsonify({'success': False, 'error': 'Please describe how you want to modify the shoe.'}), 400

    concept = _find_ai_concept(concept_id)
    if not concept:
        return jsonify({'success': False, 'error': 'Selected AI shoe concept was not found.'}), 404

    concepts_dir = os.path.join(current_app.static_folder, 'uploads', 'ai_concepts')
    source_fname = os.path.basename(str(concept.get('image_url') or ''))
    source_path = os.path.join(concepts_dir, source_fname) if source_fname else ''
    if not source_path or not os.path.isfile(source_path):
        return jsonify({'success': False, 'error': 'Selected AI shoe image file is missing on disk.'}), 404

    result = cloudflare_ai_service.modify_outfit_shoe_concept(
        source_image_path=source_path,
        instruction=instruction,
        concept_record=concept,
        output_dir=concepts_dir,
    )
    status_code = int(result.pop('status_code', 200 if result.get('success') else 502))
    if not result.get('success'):
        return jsonify(result), (status_code if status_code >= 400 else 502)

    updated_concept = result.get('concept')
    if isinstance(updated_concept, dict):
        session_concepts = session.get('outfit_ai_concepts')
        if isinstance(session_concepts, list):
            new_list = []
            for item in session_concepts:
                if isinstance(item, dict) and item.get('id') == updated_concept.get('id'):
                    new_list.append(updated_concept)
                else:
                    new_list.append(item)
            session['outfit_ai_concepts'] = new_list
            session.modified = True

    return jsonify(result), 200
