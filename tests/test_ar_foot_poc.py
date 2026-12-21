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


def test_ar_foot_poc_page_renders_isolated_ui(client):
    resp = client.get('/experimental/ar-foot-poc')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    for token in (
        'arVideo',
        'arOverlay',
        'leftFootCard',
        'rightFootCard',
        'metricInferFps',
        'data-condition="A"',
        'data-condition="B"',
        'ar_foot_poc.js',
        'ar_foot_poc.css',
    ):
        assert token in html, f'Missing expected token {token} in ar_foot_poc.html'


def test_ar_foot_poc_static_assets_and_pins(client):
    js_resp = client.get('/static/js/ar_foot_poc.js')
    assert js_resp.status_code == 200
    js = js_resp.get_data(as_text=True)
    for required in (
        "@mediapipe/tasks-vision",
        "MEDIAPIPE_VERSION = '1.5.0'",
        'LEFT_ANKLE: 27',
        'RIGHT_ANKLE: 28',
        'LEFT_HEEL: 29',
        'RIGHT_HEEL: 30',
        'LEFT_TOE: 31',
        'RIGHT_TOE: 32',
        'facingMode',
        'poseLandmarker.close()',
        't.stop()',
    ):
        assert required in js, f'Missing expected implementation token {required}'

    css_resp = client.get('/static/css/ar_foot_poc.css')
    assert css_resp.status_code == 200


def test_existing_features_untouched_and_isolated(client):
    fm_resp = client.get('/foot-measure')
    assert fm_resp.status_code == 200

    viewer_resp = client.get('/viewer')
    assert viewer_resp.status_code == 200
    viewer_html = viewer_resp.get_data(as_text=True)
    assert 'ar-foot-poc' not in viewer_html
    assert 'ar_foot_poc' not in viewer_html

    explore_resp = client.get('/explore')
    assert explore_resp.status_code == 200
    explore_html = explore_resp.get_data(as_text=True)
    assert 'ar-foot-poc' not in explore_html
