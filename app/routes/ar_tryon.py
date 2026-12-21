"""
Isolated Flask Blueprint for VAYELLE AR Shoe Try-On (Phase 2C).

Connects existing verified individual-shoe GLB models, `ar_shoe_profiles.js`,
and `ar_shoe_renderer.js` into a user-facing mobile-first AR experience under
Advanced Tools -> AR Shoe Try-On. Does not modify Foot Scanner, Size Guide,
Design Studio, Full 3D Viewer, or database schemas.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from flask import Blueprint, render_template, request

import app.db as app_db
from app.auth_utils import get_current_user
from app.services.catalog_service import _find_db_shoe, _prepare_catalog_product
from app.static_catalog import get_static_shoe

ar_tryon_bp = Blueprint('ar_tryon', __name__)

# Verified single-shoe AR-compatible models matching ar_shoe_profiles.js
AR_SUPPORTED_SHOES: List[Dict[str, Any]] = [
    {
        'shoe_id': 'genwear-adidas-samba-og',
        'name': 'Adidas Samba OG',
        'category': 'Sneakers',
        'preview_url': '/static/images/showroom_previews/genwear-adidas-samba-og.webp',
        'default_price': 5200,
    },
    {
        'shoe_id': 'cloud-street',
        'name': 'Cloud Street',
        'category': 'Sneakers',
        'preview_url': '/static/images/showroom_previews/cloud-street.webp',
        'default_price': 4400,
    },
    {
        'shoe_id': 'vayelle-runner',
        'name': 'VAYELLE Runner',
        'category': 'Running',
        'preview_url': '/static/images/showroom_previews/vayelle-runner.webp',
        'default_price': 4800,
    },
]

AR_SHOE_ALIASES: Dict[str, str] = {
    'urban-runner': 'vayelle-runner',
    'retro-flex': 'vayelle-runner',
    'mono-classic': 'cloud-street',
}


def _lookup_product_doc(shoe_id: str) -> Optional[Dict[str, Any]]:
    if not shoe_id:
        return None
    doc = None
    try:
        db_ok, _ = app_db.check_db_connection()
        if db_ok:
            shoes_col = app_db.get_shoes_collection()
            if shoes_col is not None:
                doc = _find_db_shoe(shoes_col, shoe_id)
    except Exception:
        doc = None
    if not doc:
        doc = get_static_shoe(shoe_id)
    if doc:
        return _prepare_catalog_product(dict(doc))
    return None


def _build_ar_catalog() -> List[Dict[str, Any]]:
    catalog: List[Dict[str, Any]] = []
    for spec in AR_SUPPORTED_SHOES:
        sid = spec['shoe_id']
        doc = _lookup_product_doc(sid) or {}
        previews = doc.get('preview_images') or {}
        thumb = (
            spec['preview_url']
            or previews.get('side')
            or previews.get('three_quarter')
            or doc.get('image_url')
            or ''
        )
        price = doc.get('base_price') or doc.get('price') or spec['default_price']
        try:
            price_val = float(price)
        except (TypeError, ValueError):
            price_val = float(spec['default_price'])

        catalog.append({
            'shoe_id': sid,
            'name': doc.get('shoe_name') or doc.get('name') or spec['name'],
            'category': doc.get('category') or doc.get('type') or spec['category'],
            'price': price_val,
            'preview_url': thumb,
            'description': doc.get('description') or '',
        })
    return catalog


@ar_tryon_bp.route('/ar-tryon', methods=['GET'])
def ar_tryon_page():
    """Render the user-facing VAYELLE AR Shoe Try-On page."""
    requested_id = (request.args.get('shoe_id') or '').strip()
    canonical_id = AR_SHOE_ALIASES.get(requested_id, requested_id)

    ar_shoes = _build_ar_catalog()
    supported_ids = {item['shoe_id'] for item in ar_shoes}

    unavailable_notice = None
    if canonical_id and canonical_id in supported_ids:
        selected_shoe_id = canonical_id
    else:
        selected_shoe_id = ar_shoes[0]['shoe_id'] if ar_shoes else 'genwear-adidas-samba-og'
        if requested_id:
            req_doc = _lookup_product_doc(requested_id)
            req_name = (
                (req_doc.get('shoe_name') or req_doc.get('name'))
                if req_doc else requested_id
            )
            unavailable_notice = (
                f'"{req_name}" does not have a compatible single-shoe 3D AR model yet '
                f'(pair-only or regular-image products are excluded from live foot placement). '
                f'Choose one of the verified AR-ready VAYELLE silhouettes below.'
            )

    selected_shoe = next(
        (item for item in ar_shoes if item['shoe_id'] == selected_shoe_id),
        ar_shoes[0] if ar_shoes else None,
    )

    return render_template(
        'ar_tryon.html',
        user=get_current_user(),
        ar_shoes=ar_shoes,
        selected_shoe=selected_shoe,
        selected_shoe_id=selected_shoe_id,
        requested_shoe_id=requested_id,
        unavailable_notice=unavailable_notice,
    )
