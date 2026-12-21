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


def test_advanced_tools_nav_includes_ar_tryon_and_preserves_foot_scanner(client):
    for route in ('/', '/explore'):
        resp = client.get(route)
        assert resp.status_code == 200
        html = resp.get_data(as_text=True)
        assert 'Advanced Tools' in html
        assert 'href="/foot-measure"' in html
        assert 'href="/ar-tryon"' in html
        assert 'AR Shoe Try-On' in html


def test_ar_tryon_page_renders_clean_ui_without_debug_panels(client):
    resp = client.get('/ar-tryon')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    for token in (
        'arTryonVideo',
        'arTryon3dCanvas',
        'btnArStart',
        'btnArStop',
        'btnArExit',
        'arShoeCarousel',
        'arTrackingHint',
        'playsinline',
        'ar_shoe_profiles.js',
        'ar_shoe_renderer.js',
        'ar_tryon.js',
        'ar_tryon.css',
    ):
        assert token in html, f'Missing expected token {token} in ar_tryon.html'

    # Must not expose Phase 2B debug/synthetic anchor UI in production AR view
    for forbidden in ('simAnchorPanel', 'btnToggleSimAnchors', 'SIMULATION MODE'):
        assert forbidden not in html, f'Unexpected debug token {forbidden} in ar_tryon.html'

    # Dev-only debug HUD and canvas must be hidden by default
    assert 'id="arDebugHud" class="vy-ar-debug-hud" aria-label="AR Diagnostics" hidden' in html
    assert 'id="arDebugCanvas" hidden' in html


def test_ar_tryon_debug_mode_is_gated_by_query_param(client):
    js = client.get('/static/js/ar_tryon.js').get_data(as_text=True)
    assert "get('debug') === '1'" in js
    assert 'width: { ideal: 640 }' in js
    assert 'height: { ideal: 480 }' in js


def test_ar_tryon_preserves_supported_shoe_id_and_handles_unsupported(client):
    resp_ok = client.get('/ar-tryon?shoe_id=vayelle-runner')
    assert resp_ok.status_code == 200
    html_ok = resp_ok.get_data(as_text=True)
    assert 'window.VAYELLE_AR_INITIAL_SHOE_ID = "vayelle-runner"' in html_ok
    assert 'arUnavailableNotice' not in html_ok

    resp_alias = client.get('/ar-tryon?shoe_id=urban-runner')
    assert resp_alias.status_code == 200
    assert 'window.VAYELLE_AR_INITIAL_SHOE_ID = "vayelle-runner"' in resp_alias.get_data(as_text=True)

    resp_pair = client.get('/ar-tryon?shoe_id=genwear-nike-vomero-18')
    assert resp_pair.status_code == 200
    html_pair = resp_pair.get_data(as_text=True)
    assert 'arUnavailableNotice' in html_pair
    assert 'does not have a compatible single-shoe 3D AR model yet' in html_pair
    assert 'window.VAYELLE_AR_INITIAL_SHOE_ID = "genwear-adidas-samba-og"' in html_pair


def test_ar_tryon_static_assets_and_lifecycle_contracts(client):
    js_resp = client.get('/static/js/ar_tryon.js')
    assert js_resp.status_code == 200
    js = js_resp.get_data(as_text=True)
    for token in (
        "MEDIAPIPE_VERSION = '1.5.0'",
        'pose_landmarker_full',
        'facingMode',
        'vayelle:ar-anchors',
        'VayelleArShoeRenderer',
        'poseLandmarker.close()',
        't.stop()',
    ):
        assert token in js, f'Missing expected token {token} in ar_tryon.js'

    css_resp = client.get('/static/css/ar_tryon.css')
    assert css_resp.status_code == 200

    poc_js = client.get('/static/js/ar_foot_poc.js').get_data(as_text=True)
    assert 'loadedModelVariant' in poc_js


def test_existing_features_no_regressions(client):
    for route in ('/foot-measure', '/size-guide', '/studio', '/viewer'):
        resp = client.get(route)
        assert resp.status_code == 200, f'{route} returned {resp.status_code}'
