"""Studio options, decorations, pricing, Peel-off compatibility, and context helpers."""

import json
import os
import re

from bson import ObjectId
from flask import current_app, request, session

import app.db as app_db
from app.auth_utils import get_current_user
from app.catalog_utils import product_shoe_type
from app.services.catalog_service import (
    _find_db_shoe,
    _merge_catalog_products,
    _prepare_catalog_product,
    _sanitize_doc,
    get_studio_catalog_shoes,
)
from app.services.outfit_service import _find_ai_concept, _get_valid_session_concepts
from app.static_catalog import get_static_shoe

PEEL_OFF_COMPATIBLE_SNEAKERS = [
    {
        'id': 'vayelle-runner',
        'name': 'VAYELLE Runner',
        'tagline': '5 independently editable panels with sculpted side & heel overlays',
        'panels': ['Outer Side Panel', 'Inner Side Panel', 'Toe Box', 'Heel Counter', 'Upper Quarter'],
        'fallback_image': '/static/images/model_previews/vayelle-runner_studio_side.jpg',
    },
    {
        'id': 'cloud-street',
        'name': 'Cloud Street',
        'tagline': 'Clean street silhouette with curved upper, stripe & collar panels',
        'panels': ['Side & Main Upper', 'Toe Cap', 'Side Stripes', 'Heel Patch', 'Collar Band'],
        'fallback_image': '/static/images/model_previews/natali_pp_model_three_quarter.png',
    },
    {
        'id': 'vayelle-atelier',
        'name': 'VAYELLE Atelier',
        'tagline': 'Multi-part atelier runner with layered side, toe & rear overlays',
        'panels': ['Side Panel', 'Toe Overlay', 'Heel Counter', 'Rear Quarter Detail', 'Main Upper'],
        'fallback_image': '/static/images/model_previews/vayelle-atelier_studio_side.jpg',
    },
]

PEEL_OFF_ALIASES = {
    'urban-runner': 'vayelle-runner',
    'retro-flex': 'vayelle-runner',
    'mono-classic': 'cloud-street',
}


def _normalize_studio_option(doc, kind):
    """Validate and normalize a MongoDB material or sole document."""
    if not isinstance(doc, dict):
        return None
    slug = str(doc.get('slug') or doc.get('id') or '').strip().lower()
    name = str(doc.get('name') or '').strip()
    if not slug or not name:
        return None
    raw_cost = doc.get('extra_cost')
    if raw_cost is None:
        return None
    try:
        extra_cost = float(raw_cost)
    except (TypeError, ValueError):
        return None
    if extra_cost < 0:
        return None

    is_active = bool(doc.get('is_active', True))
    if 'available' in doc:
        available = bool(doc.get('available'))
    else:
        avail_str = str(doc.get('availability', 'In Stock')).strip().lower()
        available = avail_str not in {'out of stock', 'unavailable', 'false', '0'}

    raw_sort = doc.get('sort_order', 999)
    try:
        sort_order = int(raw_sort)
    except (TypeError, ValueError):
        sort_order = 999

    normalized = {
        '_id': str(doc.get('_id', '')),
        'slug': slug,
        'name': name,
        'subtitle': str(doc.get('subtitle') or '').strip(),
        'extra_cost': round(extra_cost, 2),
        'available': available,
        'is_active': is_active,
        'is_selectable': bool(is_active and available),
        'sort_order': sort_order,
        'description': str(doc.get('description') or '').strip(),
    }
    if kind == 'material':
        normalized['group'] = str(doc.get('group') or 'other').strip().lower()
        normalized['group_label'] = str(doc.get('group_label') or 'Material finishes').strip()
        normalized['durability'] = doc.get('durability', 3)
    return normalized


def _load_studio_options(db_ok=None):
    """Retrieve and normalize Studio materials and soles directly from MongoDB."""
    if db_ok is None:
        db_ok, _ = app_db.check_db_connection()

    status = {'materials_error': None, 'soles_error': None}
    if not db_ok:
        status['materials_error'] = 'Database connection unavailable. Material options could not be loaded.'
        status['soles_error'] = 'Database connection unavailable. Sole options could not be loaded.'
        return [], [], status

    materials_list = []
    soles_list = []

    mat_col = app_db.get_materials_collection()
    if mat_col is None:
        status['materials_error'] = 'Materials collection is currently unavailable.'
    else:
        try:
            for doc in mat_col.find():
                norm = _normalize_studio_option(doc, 'material')
                if norm is not None:
                    materials_list.append(norm)
            materials_list.sort(key=lambda item: (item['sort_order'], item['name']))
        except Exception as exc:
            current_app.logger.warning('Materials query failed: %s', exc)
            status['materials_error'] = 'Failed to load material options from MongoDB.'
            materials_list = []

    sol_col = app_db.get_soles_collection()
    if sol_col is None:
        status['soles_error'] = 'Soles collection is currently unavailable.'
    else:
        try:
            for doc in sol_col.find():
                norm = _normalize_studio_option(doc, 'sole')
                if norm is not None:
                    soles_list.append(norm)
            soles_list.sort(key=lambda item: (item['sort_order'], item['name']))
        except Exception as exc:
            current_app.logger.warning('Soles query failed: %s', exc)
            status['soles_error'] = 'Failed to load sole options from MongoDB.'
            soles_list = []

    return materials_list, soles_list, status


def _load_studio_decorations(db_ok=None):
    """Retrieve active studio decoration assets strictly from MongoDB (no local fallback)."""
    if db_ok is None:
        db_ok, _ = app_db.check_db_connection()

    if not db_ok:
        return [], {
            'source': 'unavailable',
            'count': 0,
            'error': 'Decoration catalog unavailable: MongoDB is not connected.',
        }

    deco_col = app_db.get_design_assets_collection()
    if deco_col is None:
        return [], {
            'source': 'unavailable',
            'count': 0,
            'error': 'Decorations collection is currently unavailable.',
        }

    assets = []
    try:
        for raw_doc in deco_col.find({'is_active': {'$ne': False}}):
            clean = _sanitize_doc(raw_doc)
            if not isinstance(clean, dict):
                continue
            asset_id = str(clean.get('asset_id') or '').strip()
            image_url = str(clean.get('cloudinary_url') or clean.get('image_path') or '').strip()
            if not asset_id or not image_url:
                continue
            clean['asset_id'] = asset_id
            clean['image_path'] = image_url
            assets.append(clean)
        # Additively include any new local metadata.json assets not yet synced to MongoDB
        try:
            import json
            import os
            meta_path = os.path.join(current_app.static_folder, 'designs', 'metadata.json')
            if os.path.isfile(meta_path):
                with open(meta_path, 'r', encoding='utf-8') as fh:
                    local_meta = json.load(fh) or []
                seen_ids = {a['asset_id'] for a in assets}
                for entry in local_meta:
                    aid = str((entry or {}).get('asset_id') or '').strip()
                    if aid and aid not in seen_ids and entry.get('image_path'):
                        assets.append(dict(entry))
                        seen_ids.add(aid)
        except Exception:
            pass
        assets.sort(key=lambda item: (int(item.get('sort_order', 9999) or 9999), str(item.get('asset_id') or '')))
    except Exception as exc:
        current_app.logger.warning('Decorations query failed: %s', exc)
        return [], {
            'source': 'error',
            'count': 0,
            'error': 'Failed to load decoration assets from MongoDB.',
        }

    if not assets:
        return [], {
            'source': 'empty',
            'count': 0,
            'error': 'No decoration assets found in MongoDB. Run scripts/sync_decorations_to_atlas.py to populate the shared catalog.',
        }

    return assets, {
        'source': 'mongodb',
        'count': len(assets),
        'error': None,
    }


def _find_db_option(col, slug, kind):
    """Look up a single material or sole option in MongoDB and verify availability."""
    if col is None:
        return None, f'{kind.title()} catalog is unavailable because the database is not connected.', 503
    clean_slug = str(slug or '').strip().lower()
    if not clean_slug:
        return None, f'Please select a valid {kind}.', 400
    try:
        raw = col.find_one({'$or': [{'slug': clean_slug}, {'id': clean_slug}]})
    except Exception as exc:
        current_app.logger.warning('Failed to query %s "%s": %s', kind, clean_slug, exc)
        return None, f'Could not validate selected {kind} with the database.', 503

    norm = _normalize_studio_option(raw, kind)
    if norm is None:
        return None, f'Selected {kind} "{clean_slug}" does not exist or is invalid.', 400
    if not norm['is_active']:
        return None, f'Selected {kind} "{norm["name"]}" is currently inactive.', 400
    if not norm['available']:
        return None, f'Selected {kind} "{norm["name"]}" is currently unavailable.', 400
    return norm, None, 200


def _resolve_material_and_sole_pricing(material_slug, sole_slug):
    """Validate selected material and sole against MongoDB and return authoritative extra costs."""
    db_ok, _ = app_db.check_db_connection()
    if not db_ok:
        return False, None, ('Database connection unavailable for price validation.', 503)

    mat_doc, mat_err, mat_code = _find_db_option(app_db.get_materials_collection(), material_slug, 'material')
    if mat_err:
        return False, None, (mat_err, mat_code)

    sol_doc, sol_err, sol_code = _find_db_option(app_db.get_soles_collection(), sole_slug, 'sole')
    if sol_err:
        return False, None, (sol_err, sol_code)

    return True, {
        'material': mat_doc,
        'sole': sol_doc,
        'material_cost': mat_doc['extra_cost'],
        'sole_cost': sol_doc['extra_cost'],
    }, None


def _resolve_peel_off_shoe_id(shoe_id):
    raw = (shoe_id or '').strip()
    low = raw.lower()
    if low in PEEL_OFF_ALIASES:
        return PEEL_OFF_ALIASES[low]
    for item in PEEL_OFF_COMPATIBLE_SNEAKERS:
        if item['id'].lower() == low:
            return item['id']
    return None


def _build_concept_component_colors(selected_shoe: dict, concept: dict) -> dict:
    """Map concept palette colors onto a customizable shoe's editable components."""
    primary = concept.get('primary_color') or '#192841'
    secondary = concept.get('secondary_color') or '#18181B'
    accent = concept.get('accent_color') or '#D4AF37'
    comp_colors = {}
    for comp in (selected_shoe or {}).get('editable_components') or []:
        key = str(comp)
        low = key.lower()
        if any(k in low for k in ('insole', 'inner_base', 'cushion')):
            comp_colors[key] = '#E7B39C'
        elif any(k in low for k in ('lining', 'inner_side')):
            comp_colors[key] = '#E7D8C9'
        elif any(k in low for k in ('sole', 'outsole', 'midsole', 'toppiece', 'top piece')):
            comp_colors[key] = secondary
        elif any(k in low for k in ('lace', 'eyelets', 'hardware', 'metal', 'silver', 'gold', 'grill', 'tag', 'stripe', 'stitch', 'decal')):
            comp_colors[key] = accent
        else:
            comp_colors[key] = primary
    return comp_colors


def _build_studio_context(shoe_id, design_id):
    """Shared context builder for Design Studio and dedicated Peel-off Studio."""
    user = get_current_user()
    selected_shoe = None
    initial_design = None

    concept_id = request.args.get('concept_id', '').strip()
    material_param = request.args.get('material', '').strip().lower()
    ai_concept = _find_ai_concept(concept_id) if concept_id else None
    outfit_ai_concepts = _get_valid_session_concepts()
    if ai_concept and not shoe_id and not design_id:
        shoe_id = ai_concept.get('base_shoe_id') or 'urban-runner'

    db_ok, _ = app_db.check_db_connection()

    if design_id and db_ok:
        saved_col = app_db.get_saved_designs_collection()
        if saved_col is not None:
            try:
                raw_design = saved_col.find_one({'_id': ObjectId(design_id)})
                if raw_design:
                    initial_design = _sanitize_doc(raw_design)
                    shoe_id = initial_design.get('shoe_id')
            except Exception:
                initial_design = None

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

    initial_colors = {}
    for c_part in ['upper', 'sole', 'toe', 'heel', 'laces', 'stripe']:
        val = request.args.get(c_part)
        if val:
            initial_colors[c_part] = val.strip()

    url_comp_colors = {}
    for arg_k, arg_v in request.args.items():
        if arg_k.startswith('comp_') and arg_v:
            url_comp_colors[arg_k[5:]] = arg_v.strip()

    if ai_concept and not initial_design:
        p_col = initial_colors.get('upper') or ai_concept.get('primary_color') or '#192841'
        s_col = initial_colors.get('sole') or ai_concept.get('secondary_color') or '#18181B'
        a_col = initial_colors.get('laces') or ai_concept.get('accent_color') or '#D4AF37'
        merged_colors = {
            'upper': p_col,
            'sole': s_col,
            'toe': initial_colors.get('toe') or p_col,
            'heel': initial_colors.get('heel') or p_col,
            'laces': a_col,
            'stripe': initial_colors.get('stripe') or a_col,
        }
        initial_design = {
            'shoe_id': str(selected_shoe.get('_id', shoe_id)) if selected_shoe else (shoe_id or 'urban-runner'),
            'design_name': ai_concept.get('title') or 'Outfit Matched Design',
            'design_state': {
                'colors': merged_colors,
                'component_colors': _build_concept_component_colors(selected_shoe, ai_concept),
                'material': material_param or ai_concept.get('material') or 'leather',
                'sole': 'flat',
                'decos': [],
            },
        }
    elif initial_colors and not initial_design:
        shoe_title = selected_shoe.get('shoe_name') or selected_shoe.get('name') if selected_shoe else 'Shoe'
        initial_design = {
            'shoe_id': str(selected_shoe.get('_id', shoe_id)) if selected_shoe else (shoe_id or 'urban-runner'),
            'design_name': f"Custom {shoe_title}",
            'design_state': {
                'colors': initial_colors,
                'component_colors': url_comp_colors or None,
                'material': material_param or 'mesh',
                'sole': request.args.get('sole_style', '').strip().lower() or 'flat',
                'decos': []
            }
        }
    elif url_comp_colors and not initial_design:
        shoe_title = selected_shoe.get('shoe_name') or selected_shoe.get('name') if selected_shoe else 'Shoe'
        initial_design = {
            'shoe_id': str(selected_shoe.get('_id', shoe_id)) if selected_shoe else (shoe_id or 'urban-runner'),
            'design_name': f"Custom {shoe_title}",
            'design_state': {
                'colors': {},
                'component_colors': url_comp_colors,
                'material': material_param or 'mesh',
                'sole': request.args.get('sole_style', '').strip().lower() or 'flat',
                'decos': []
            }
        }

    materials_list, soles_list, options_status = _load_studio_options(db_ok=db_ok)
    all_shop_shoes = _merge_catalog_products(get_studio_catalog_shoes(curated_only=False))
    showroom_previews = {}
    try:
        sr_manifest = os.path.join(current_app.static_folder, 'images', 'showroom_previews', 'manifest.json')
        if os.path.isfile(sr_manifest):
            with open(sr_manifest, 'r', encoding='utf-8') as sr_file:
                showroom_previews = {str(k): str(v) for k, v in ((json.load(sr_file) or {}).get('previews') or {}).items() if v}
    except Exception:
        showroom_previews = {}
    catalog_shoes = []
    seen_studio_ids = set()
    for item in all_shop_shoes:
        if product_shoe_type(item) == 'regular':
            continue
        sid = str(item.get('_id') or item.get('shoe_id') or '')
        if sid and sid not in seen_studio_ids:
            if not item.get('showroom_preview') and sid in showroom_previews:
                item = dict(item)
                item['showroom_preview'] = showroom_previews[sid]
            catalog_shoes.append(item)
            seen_studio_ids.add(sid)
    deco_assets, deco_status = _load_studio_decorations(db_ok=db_ok)

    # Resolve saved / URL palette so it persists across shoe switches and refreshes
    raw_url_palette = request.args.get('palette') or request.args.get('allowed_palette') or ''
    active_palette = []
    for item in raw_url_palette.split(','):
        hx = item.strip().upper()
        if hx and not hx.startswith('#'):
            hx = '#' + hx
        if re.fullmatch(r'#[0-9A-F]{6}', hx) and hx not in active_palette:
            active_palette.append(hx)
    if not active_palette:
        for entry in (session.get('active_palette') or []):
            hx = entry.get('hex') if isinstance(entry, dict) else (entry if isinstance(entry, str) else '')
            hx = str(hx or '').strip().upper()
            if hx and not hx.startswith('#'):
                hx = '#' + hx
            if re.fullmatch(r'#[0-9A-F]{6}', hx) and hx not in active_palette:
                active_palette.append(hx)
    active_palette = active_palette[:10]

    # Resolve initial material, sole, colors, and estimated price server-side
    # so the first paint matches the final customized state without flashing defaults.
    design_state_init = (initial_design or {}).get('design_state') or {}
    selectable_materials = [m['slug'] for m in materials_list if m.get('is_selectable')]
    selectable_soles = [s['slug'] for s in soles_list if s.get('is_selectable')]

    req_material = (material_param or design_state_init.get('material') or 'mesh').strip().lower()
    if req_material in selectable_materials:
        initial_material = req_material
    elif selectable_materials:
        initial_material = selectable_materials[0]
    else:
        initial_material = req_material

    sole_param = request.args.get('sole_style', '').strip().lower()
    req_sole = (sole_param or design_state_init.get('sole') or 'flat').strip().lower()
    if req_sole in selectable_soles:
        initial_sole = req_sole
    elif selectable_soles:
        initial_sole = selectable_soles[0]
    else:
        initial_sole = req_sole

    initial_colors = {
        'upper': '#E55B3C',
        'toe': '#FFFFFF',
        'heel': '#FFFFFF',
        'sole': '#1A1A1A',
        'laces': '#FFFFFF',
        'stripe': '#000000',
    }
    if isinstance(design_state_init.get('colors'), dict):
        for k, v in design_state_init['colors'].items():
            if k in initial_colors and v:
                initial_colors[k] = str(v).strip()
    for c_part in ['upper', 'toe', 'heel', 'sole', 'laces', 'stripe']:
        if c_part in initial_colors and request.args.get(c_part):
            initial_colors[c_part] = request.args.get(c_part).strip()
    if active_palette:
        for idx, c_part in enumerate(['upper', 'sole', 'toe', 'heel', 'laces', 'stripe']):
            if str(initial_colors.get(c_part) or '').upper() not in active_palette:
                initial_colors[c_part] = active_palette[idx % len(active_palette)]

    base_price = 2500.0
    if selected_shoe:
        try:
            base_price = float(selected_shoe.get('base_price') or selected_shoe.get('price') or 2500.0)
        except (TypeError, ValueError):
            base_price = 2500.0
    pricing_ok, pricing_info, _ = _resolve_material_and_sole_pricing(initial_material, initial_sole)
    mat_cost = float(pricing_info.get('material_cost', 0.0)) if pricing_ok and pricing_info else 0.0
    sole_cost = float(pricing_info.get('sole_cost', 0.0)) if pricing_ok and pricing_info else 0.0
    decos_count = len(design_state_init.get('decos') or []) if isinstance(design_state_init.get('decos'), list) else 0
    initial_estimated_price = max(1000.0, base_price + mat_cost + sole_cost + (decos_count * 150.0))

    return {
        'user': user,
        'shoe': selected_shoe,
        'shoe_id': shoe_id,
        'initial_design': initial_design,
        'ai_concept': ai_concept,
        'outfit_ai_concepts': outfit_ai_concepts,
        'materials': materials_list,
        'soles': soles_list,
        'options_status': options_status,
        'catalog_shoes': catalog_shoes,
        'deco_assets': deco_assets,
        'deco_status': deco_status,
        'active_palette': active_palette,
        'initial_material': initial_material,
        'initial_sole': initial_sole,
        'initial_colors': initial_colors,
        'initial_estimated_price': initial_estimated_price,
    }
