"""Tests for VAYELLE Painting Studio (/paint-studio) & Save/Load/Transfer API."""

import base64
import io
import os
import shutil
import sys

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from app import create_app


def _make_client():
    app = create_app()
    app.config['TESTING'] = True
    return app, app.test_client()


def _sample_png_data_url():
    im = Image.new('RGBA', (64, 64), (201, 99, 55, 255))
    buf = io.BytesIO()
    im.save(buf, format='PNG')
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')


def test_paint_studio_page_and_navbar_link():
    _app, client = _make_client()
    resp = client.get('/paint-studio?shoe_id=imported-sneaker_b33')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)

    # Navbar link directly beside Design Studio
    assert 'Design Studio' in html
    assert 'Painting Studio' in html
    assert '/paint-studio' in html

    # Required drawing & MS Paint shape tools
    for tool in (
        'brush', 'pencil', 'smooth_brush', 'airbrush', 'calligraphy',
        'marker', 'eraser', 'bucket', 'eyedropper',
        'line', 'arrow', 'rectangle', 'triangle', 'circle',
        'ellipse', 'star', 'polygon', 'freeform',
    ):
        assert f'data-tool="{tool}"' in html, f'Missing tool {tool}'

    # Brush sliders & actions
    for control_id in (
        'psSizeSlider', 'psSmoothSlider', 'psOpacitySlider', 'psHardnessSlider',
        'psUndoBtn', 'psRedoBtn', 'psSaveBtn', 'psSendToStudioBtn',
    ):
        assert control_id in html, f'Missing control {control_id}'


def test_paint_studio_save_list_load_and_transfer():
    app, client = _make_client()
    test_pid = 'paint_test_unit_check'
    dest_dir = os.path.join(app.root_path, 'static', 'uploads', 'painted_designs', test_pid)
    try:
        save_resp = client.post('/api/paint-studio/save', json={
            'paint_id': test_pid,
            'shoe_id': 'imported-sneaker_b33',
            'shoe_name': 'Sneaker B33',
            'title': 'Unit Test Painted Runner',
            'textures': {'Runner_Suede_Main': _sample_png_data_url()},
            'preview_image': _sample_png_data_url(),
        })
        assert save_resp.status_code == 200
        sdata = save_resp.get_json()
        assert sdata['success'] is True
        assert sdata['paint_id'] == test_pid
        assert 'Runner_Suede_Main' in sdata['textures']
        assert sdata['preview_url'].endswith('/preview.png')

        list_resp = client.get('/api/paint-studio/list')
        assert list_resp.status_code == 200
        ids = [d['paint_id'] for d in list_resp.get_json()['designs']]
        assert test_pid in ids

        load_resp = client.get(f'/api/paint-studio/load/{test_pid}')
        assert load_resp.status_code == 200
        ldata = load_resp.get_json()
        assert ldata['title'] == 'Unit Test Painted Runner'
        assert 'Runner_Suede_Main' in ldata['textures']

        # Static texture serves cleanly
        tex_resp = client.get(ldata['textures']['Runner_Suede_Main'])
        assert tex_resp.status_code == 200
        assert tex_resp.data[:8] == b'\x89PNG\r\n\x1a\n'

        # Design Studio accepts paint_id query param cleanly
        studio_resp = client.get(f'/studio?shoe_id=imported-sneaker_b33&paint_id={test_pid}')
        assert studio_resp.status_code == 200
    finally:
        if os.path.isdir(dest_dir):
            shutil.rmtree(dest_dir, ignore_errors=True)


def test_paint_studio_default_b33_and_add_to_cart():
    app, client = _make_client()

    # 1. Default shoe is Sneaker B33
    resp = client.get('/paint-studio')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    assert 'data-shoe-id="imported-sneaker_b33"' in html
    assert 'data-shoe-name="Sneaker B33"' in html
    assert 'id="psAddToCartBtn"' in html
    assert 'id="psSizeEuSelect"' in html

    # 2. Save painted Sneaker B33 & Add to Cart -> Checkout
    test_pid = 'paint_test_b33_cart'
    dest_dir = os.path.join(app.root_path, 'static', 'uploads', 'painted_designs', test_pid)
    try:
        save_resp = client.post('/api/paint-studio/save', json={
            'paint_id': test_pid,
            'shoe_id': 'imported-sneaker_b33',
            'shoe_name': 'Sneaker B33',
            'title': 'Painted B33 Coral',
            'textures': {'Upper': _sample_png_data_url()},
            'preview_image': _sample_png_data_url(),
        })
        assert save_resp.status_code == 200
        sdata = save_resp.get_json()
        assert sdata['success'] is True

        cart_resp = client.post('/cart/add', json={
            'shoe_id': 'imported-sneaker_b33',
            'shoe_name': 'Sneaker B33',
            'shoe_size_eu': 42,
            'quantity': 1,
            'design_name': 'Painted B33 Coral',
            'paint_id': test_pid,
            'preview_url': sdata['preview_url'],
            'painted_areas': 1,
            'material': 'mesh',
            'sole': 'flat',
        })
        assert cart_resp.status_code == 200
        cdata = cart_resp.get_json()
        assert cdata['success'] is True
        assert cdata['redirect'] == '/checkout'
        assert cdata['cart_item']['shoe_name'] == 'Sneaker B33'
        assert cdata['cart_item']['total'] == 3600.0

        with client.session_transaction() as sess:
            ci = sess.get('vayelle_cart_item') or {}
            assert ci.get('paint_id') == test_pid
            assert ci.get('image_url') == sdata['preview_url']
            assert ci.get('base_price') == 3500.0
            assert ci.get('material_cost') == 100.0
            assert ci.get('sole_cost') == 0.0
            assert ci.get('unit_price') == 3600.0
            assert ci.get('is_painted') is True

        ck_resp = client.get('/checkout')
        assert ck_resp.status_code == 200
        ck_html = ck_resp.get_data(as_text=True)
        assert 'Sneaker B33' in ck_html
        assert 'Painted B33 Coral' in ck_html
        assert 'Painted Custom 3D' in ck_html
        assert sdata['preview_url'] in ck_html
        assert '3600' in ck_html or '3,600' in ck_html
    finally:
        if os.path.isdir(dest_dir):
            shutil.rmtree(dest_dir, ignore_errors=True)
