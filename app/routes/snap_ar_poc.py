"""
Isolated Flask Blueprint for VAYELLE x Snap Camera Kit Web POC.

Strictly isolated at `/experimental/snap-ar-poc`. Does not modify `/ar-tryon`,
MediaPipe tracking, Foot Scanner, Full 3D Viewer, or MongoDB schemas.
Never hardcodes Snap API tokens, Lens Group IDs, or Lens IDs.
"""

from __future__ import annotations

import os
from typing import Any, Dict, List

from flask import Blueprint, render_template, request

from app.services.catalog_service import _prepare_catalog_product
from app.static_catalog import get_static_shoe

snap_ar_poc_bp = Blueprint('snap_ar_poc', __name__)

SNAP_SHOE_SPECS: List[Dict[str, Any]] = [
    {
        'shoe_id': 'genwear-adidas-samba-og',
        'fallback_name': 'Adidas Samba OG',
        'fallback_category': 'Sneakers',
        'fallback_price': 4500,
        'preview_url': '/static/images/showroom_previews/genwear-adidas-samba-og.webp',
        'env_lens_key': 'SNAP_LENS_ID_SAMBA',
    },
    {
        'shoe_id': 'genwear-nike-vomero-18',
        'fallback_name': 'Nike Vomero 18',
        'fallback_category': 'Sneakers',
        'fallback_price': 4800,
        'preview_url': '/static/images/showroom_previews/genwear-nike-vomero-18.webp',
        'env_lens_key': 'SNAP_LENS_ID_VOMERO',
    },
    {
        'shoe_id': 'imported-skechers_shoe',
        'fallback_name': 'Skechers Shoe',
        'fallback_category': 'Sneakers',
        'fallback_price': 3500,
        'preview_url': '/static/images/model_previews/skechers_shoe_three_quarter.png',
        'env_lens_key': 'SNAP_LENS_ID_SKECHERS',
    },
    {
        'shoe_id': 'vayelle-court',
        'fallback_name': 'VAYELLE Court',
        'fallback_category': 'Sneakers',
        'fallback_price': 2950,
        'preview_url': '/static/images/model_previews/vayelle-court_studio_side.jpg',
        'env_lens_key': 'SNAP_LENS_ID_COURT',
    },
]


def _build_snap_shoes() -> List[Dict[str, Any]]:
    shoes: List[Dict[str, Any]] = []
    for spec in SNAP_SHOE_SPECS:
        sid = spec['shoe_id']
        raw_doc = get_static_shoe(sid)
        doc = _prepare_catalog_product(dict(raw_doc)) if raw_doc else {}
        price_raw = doc.get('base_price') or doc.get('price') or spec['fallback_price']
        try:
            price = float(price_raw)
        except (TypeError, ValueError):
            price = float(spec['fallback_price'])

        shoes.append({
            'shoe_id': sid,
            'name': doc.get('shoe_name') or doc.get('name') or spec['fallback_name'],
            'category': doc.get('category') or doc.get('type') or spec['fallback_category'],
            'price': price,
            'preview_url': spec['preview_url'],
            'lens_id': os.getenv(spec['env_lens_key'], '').strip(),
        })
    return shoes


@snap_ar_poc_bp.route('/experimental/snap-ar-poc', methods=['GET'])
def snap_ar_poc_page():
    """Render the isolated 4-shoe Snap Camera Kit Web AR Footwear POC."""
    api_token = os.getenv('SNAP_CAMERA_KIT_API_TOKEN', '').strip()
    lens_group_id = os.getenv('SNAP_LENS_GROUP_ID', '').strip()
    multi_shoe_lens_id = os.getenv('SNAP_MULTI_SHOE_LENS_ID', '').strip()
    shoes = _build_snap_shoes()
    supported_ids = {s['shoe_id'] for s in shoes}

    requested_id = (request.args.get('shoe_id') or '').strip()
    selected_shoe_id = requested_id if requested_id in supported_ids else shoes[0]['shoe_id']
    selected_shoe = next((s for s in shoes if s['shoe_id'] == selected_shoe_id), shoes[0])

    has_per_shoe_lens = any(s['lens_id'] for s in shoes)
    if api_token and lens_group_id and has_per_shoe_lens:
        snap_mode = 'per_shoe'
    elif api_token and lens_group_id and multi_shoe_lens_id:
        snap_mode = 'multi_shoe'
    else:
        snap_mode = 'unconfigured'

    creds_configured = bool(api_token and lens_group_id and (multi_shoe_lens_id or has_per_shoe_lens))

    return render_template(
        'snap_ar_poc.html',
        snap_shoes=shoes,
        selected_shoe=selected_shoe,
        selected_shoe_id=selected_shoe_id,
        snap_api_token_configured=bool(api_token),
        snap_lens_group_id=lens_group_id,
        snap_multi_shoe_lens_id=multi_shoe_lens_id,
        snap_mode=snap_mode,
        snap_creds_configured=creds_configured,
        snap_api_token=api_token,
    )
