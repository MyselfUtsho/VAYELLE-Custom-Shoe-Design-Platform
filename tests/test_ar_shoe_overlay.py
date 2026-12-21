import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import create_app


@pytest.fixture
def client():
    app = create_app()
    app.config['TESTING'] = True
    with app.test_client() as c:
        yield c


def test_ar_poc_page_includes_isolated_3d_overlay_and_sim_controls(client):
    resp = client.get('/experimental/ar-foot-poc')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    for token in (
        'ar3dCanvas',
        'selArShoe',
        'simAnchorPanel',
        'btnToggleSimAnchors',
        'btnSimAnimate',
        'arSimAnchorBanner',
        'shoe_configs.js',
        'vayelle_gltf_loader.js',
        'ar_shoe_profiles.js',
        'ar_shoe_renderer.js',
        'ar_shoe_overlay_controller.js',
    ):
        assert token in html, f'Missing expected token {token} in ar_foot_poc.html'


def test_ar_3d_modules_serve_200_and_contracts(client):
    prof_resp = client.get('/static/js/ar_shoe_profiles.js')
    assert prof_resp.status_code == 200
    prof_js = prof_resp.get_data(as_text=True)
    for token in ('genwear-adidas-samba-og', 'cloud-street', 'vayelle-runner', 'isPair', 'arSupported: false'):
        assert token in prof_js

    rend_resp = client.get('/static/js/ar_shoe_renderer.js')
    assert rend_resp.status_code == 200
    rend_js = rend_resp.get_data(as_text=True)
    for token in ('VayelleArShoeRenderer', 'updateAnchors', 'disposeCurrentShoe', 'createVayelleGLTFLoader', 'rectInput.canvasW', 'orientationchange'):
        assert token in rend_js
    # Ensure updateAnchors does NOT divide CSS-space viewportRect by DPR-scaled canvas buffer width/height
    update_block = rend_js.split('updateAnchors = function', 1)[1].split('_toWorldXY', 1)[0]
    assert 'this.canvas.width' not in update_block
    assert 'this.canvas.height' not in update_block

    ctrl_resp = client.get('/static/js/ar_shoe_overlay_controller.js')
    assert ctrl_resp.status_code == 200
    ctrl_js = ctrl_resp.get_data(as_text=True)
    assert 'SIMULATION' in ctrl_js or 'Synthetic' in ctrl_js
    assert 'vayelle:ar-anchors' in ctrl_js


def test_production_pages_isolated_from_experimental_ar(client):
    for route in ('/viewer', '/studio', '/foot-measure', '/explore', '/shoe/vayelle-runner'):
        resp = client.get(route)
        assert resp.status_code == 200, f'{route} returned {resp.status_code}'
        html = resp.get_data(as_text=True)
        assert 'ar_shoe_renderer' not in html, f'{route} unexpectedly references ar_shoe_renderer'
        assert 'ar-foot-poc' not in html, f'{route} unexpectedly references ar-foot-poc'
