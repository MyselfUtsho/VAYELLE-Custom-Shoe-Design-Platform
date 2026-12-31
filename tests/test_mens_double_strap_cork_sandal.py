"""Tests for VAYELLE Men's Double-Strap Cork Sandal:
GLB validity, 8 separated editable meshes, catalog visibility, and exact ৳2,000 BDT base price."""

import json
import os
import struct
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from app import create_app
from app.static_catalog import get_static_shoe
from app.services.checkout_service import _resolve_authoritative_cart_base_price


def _make_client():
    app = create_app()
    app.config['TESTING'] = True
    return app, app.test_client()


def test_mens_cork_sandal_catalog_and_base_price_2000():
    shoe = get_static_shoe('mens-double-strap-cork-sandal')
    assert shoe is not None
    assert shoe['shoe_name'] == "VAYELLE Men's Double-Strap Cork Sandal"
    assert shoe['gender'] == 'Men'
    assert shoe['category'] == 'Sandals'
    assert float(shoe['base_price']) == 2000.0
    assert shoe['has_3d_model'] is True
    assert shoe['is_customizable'] is True

    app, client = _make_client()
    with app.app_context():
        assert float(_resolve_authoritative_cart_base_price(
            {'shoe_id': 'mens-double-strap-cork-sandal'},
            "VAYELLE Men's Double-Strap Cork Sandal",
        )) == 2000.0

    # Price calculation API uses exact 2000 BDT base price
    price_resp = client.post('/api/price/calculate', json={
        'shoe_id': 'mens-double-strap-cork-sandal',
        'base_price': 2000,
        'colors': {},
        'decos': [],
    })
    assert price_resp.status_code == 200
    pdata = price_resp.get_json()
    assert float(pdata['base_price']) == 2000.0
    assert float(pdata['total_price']) >= 2000.0

    # Studio, Viewer, and Explore routes serve cleanly
    for route in (
        '/studio?shoe_id=mens-double-strap-cork-sandal',
        '/viewer?shoe_id=mens-double-strap-cork-sandal',
        '/explore?gender=Men',
    ):
        resp = client.get(route)
        assert resp.status_code == 200, f'{route} returned {resp.status_code}'
        html = resp.get_data(as_text=True)
        assert 'mens-double-strap-cork-sandal' in html


def test_mens_cork_sandal_glb_and_eight_editable_parts():
    _app, client = _make_client()
    glb_url = '/static/models/sandal/mens_double_strap_cork_sandal.glb'
    resp = client.get(glb_url)
    assert resp.status_code == 200
    assert resp.data[:4] == b'glTF'
    assert len(resp.data) > 500_000

    for preview in ('mens_double_strap_cork_sandal_three_quarter.png', 'mens_double_strap_cork_sandal_side.png'):
        pr = client.get(f'/static/images/model_previews/{preview}')
        assert pr.status_code == 200
        assert pr.data[:8] == b'\x89PNG\r\n\x1a\n'

    glb_path = os.path.join(ROOT, 'app', 'static', 'models', 'sandal', 'mens_double_strap_cork_sandal.glb')
    with open(glb_path, 'rb') as fh:
        fh.read(12)
        clen, _ = struct.unpack('<II', fh.read(8))
        j = json.loads(fh.read(clen).decode('utf-8'))
    mesh_names = [m.get('name', '') for m in j.get('meshes', [])]
    expected_parts = [
        'Sandal_Strap_Front',
        'Sandal_Strap_Rear',
        'Sandal_Buckle_Front',
        'Sandal_Buckle_Rear',
        'Sandal_Buckle_Pins',
        'Sandal_Footbed',
        'Sandal_Cork_Midsole',
        'Sandal_Welt',
        'Sandal_Outsole',
    ]
    for part in expected_parts:
        assert any(part in n for n in mesh_names), f'Missing editable mesh {part} in {mesh_names}'

    with open(os.path.join(ROOT, 'app', 'static', 'js', 'shoe_configs.js'), 'r', encoding='utf-8') as fh:
        cfg_text = fh.read()
    assert '"mens-double-strap-cork-sandal"' in cfg_text
    assert f'"{glb_url}"' in cfg_text
