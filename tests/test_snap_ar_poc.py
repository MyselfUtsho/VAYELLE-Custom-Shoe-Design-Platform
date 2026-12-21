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


def test_snap_ar_poc_page_renders_without_hardcoded_credentials(client, monkeypatch):
    for key in (
        'SNAP_CAMERA_KIT_API_TOKEN',
        'SNAP_LENS_GROUP_ID',
        'SNAP_MULTI_SHOE_LENS_ID',
        'SNAP_LENS_ID_SAMBA',
        'SNAP_LENS_ID_VOMERO',
        'SNAP_LENS_ID_SKECHERS',
        'SNAP_LENS_ID_COURT',
    ):
        monkeypatch.delenv(key, raising=False)

    resp = client.get('/experimental/snap-ar-poc')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    for token in (
        'snapArCanvas',
        'btnSnapStart',
        'btnSnapStop',
        'snapShoeCarousel',
        'snap_ar_poc.js',
        'snap_ar_poc.css',
        'Pending Snap Portal Credentials',
        'inputSnapApiToken',
        'inputSnapGroupId',
        'Adidas Samba OG',
        'Nike Vomero 18',
        'Skechers Shoe',
        'VAYELLE Court',
        'No ID',
    ):
        assert token in html, f'Missing expected token {token} in snap_ar_poc.html'
    assert '"mode": "unconfigured"' in html or 'mode: "unconfigured"' in html


@pytest.mark.parametrize(
    'shoe_id,expected_name',
    [
        ('genwear-adidas-samba-og', 'Adidas Samba OG'),
        ('genwear-nike-vomero-18', 'Nike Vomero 18'),
        ('imported-skechers_shoe', 'Skechers Shoe'),
        ('vayelle-court', 'VAYELLE Court'),
    ],
)
def test_snap_ar_poc_preselects_all_four_shoes(client, shoe_id, expected_name):
    resp = client.get(f'/experimental/snap-ar-poc?shoe_id={shoe_id}')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    assert f'"selectedShoeId": "{shoe_id}"' in html or f'selectedShoeId: "{shoe_id}"' in html
    assert f'<span id="snapShoeTitle" class="vy-snap-shoe-name">{expected_name}</span>' in html


def test_snap_ar_poc_per_shoe_env_configuration(client, monkeypatch):
    monkeypatch.setenv('SNAP_CAMERA_KIT_API_TOKEN', 'test-token-placeholder')
    monkeypatch.setenv('SNAP_LENS_GROUP_ID', 'test-group-id')
    monkeypatch.setenv('SNAP_LENS_ID_SAMBA', 'lens-samba-1')
    monkeypatch.setenv('SNAP_LENS_ID_VOMERO', 'lens-vomero-2')
    monkeypatch.delenv('SNAP_MULTI_SHOE_LENS_ID', raising=False)
    monkeypatch.delenv('SNAP_LENS_ID_SKECHERS', raising=False)
    monkeypatch.delenv('SNAP_LENS_ID_COURT', raising=False)

    resp = client.get('/experimental/snap-ar-poc')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    assert 'Credentials Configured via Environment' in html
    assert 'inputSnapApiToken' not in html
    assert '"mode": "per_shoe"' in html or 'mode: "per_shoe"' in html
    assert 'data-lens-id="lens-samba-1"' in html
    assert 'data-lens-id="lens-vomero-2"' in html


def test_snap_ar_poc_multi_shoe_launch_params_mode(client, monkeypatch):
    monkeypatch.setenv('SNAP_CAMERA_KIT_API_TOKEN', 'test-token-placeholder')
    monkeypatch.setenv('SNAP_LENS_GROUP_ID', 'test-group-id')
    monkeypatch.setenv('SNAP_MULTI_SHOE_LENS_ID', 'lens-multi-all-4')
    for key in (
        'SNAP_LENS_ID_SAMBA',
        'SNAP_LENS_ID_VOMERO',
        'SNAP_LENS_ID_SKECHERS',
        'SNAP_LENS_ID_COURT',
    ):
        monkeypatch.delenv(key, raising=False)

    resp = client.get('/experimental/snap-ar-poc')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    assert 'Credentials Configured via Environment' in html
    assert '"mode": "multi_shoe"' in html or 'mode: "multi_shoe"' in html
    assert '"multiShoeLensId": "lens-multi-all-4"' in html or 'multiShoeLensId: "lens-multi-all-4"' in html
    assert 'No ID' not in html


def test_snap_ar_poc_static_assets_and_sdk_contracts(client):
    js_resp = client.get('/static/js/snap_ar_poc.js')
    assert js_resp.status_code == 200
    js = js_resp.get_data(as_text=True)
    for token in (
        '@snap/camera-kit@',
        "SNAP_SDK_VERSION = '1.24.1'",
        'bootstrapCameraKit',
        'createMediaStreamSource',
        'liveRenderTarget',
        'loadLensGroups',
        'applyLens',
        'launchParams',
        'destroy',
        't.stop()',
    ):
        assert token in js, f'Missing expected SDK token {token} in snap_ar_poc.js'

    css_resp = client.get('/static/css/snap_ar_poc.css')
    assert css_resp.status_code == 200


def test_existing_pages_isolated_and_intact(client):
    for route in ('/ar-tryon', '/foot-measure', '/viewer', '/explore', '/size-guide', '/studio'):
        resp = client.get(route)
        assert resp.status_code == 200, f'{route} returned {resp.status_code}'
        html = resp.get_data(as_text=True)
        assert 'snap_ar_poc' not in html, f'{route} unexpectedly references snap_ar_poc'
