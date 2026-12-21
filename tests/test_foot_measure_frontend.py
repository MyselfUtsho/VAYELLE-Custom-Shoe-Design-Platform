import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import create_app


def _client():
    app = create_app()
    app.config['TESTING'] = True
    return app.test_client()


def test_foot_scanner_page_loads_with_controls_and_separate_navigation():
    client = _client()
    resp = client.get('/foot-measure')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)

    # Independent Advanced Tools -> Foot Scanner nav while preserving Size Guide in More
    assert 'Advanced Tools' in html
    assert 'href="/foot-measure"' in html
    assert 'href="/size-guide"' in html

    # Upload Photo, Live Camera (getUserMedia), Annotated Preview, and Manual Adjustment controls
    for elem_id in (
        'vyFootScannerPage',
        'fmTabUpload',
        'fmTabCamera',
        'fmDropZone',
        'fmFileInput',
        'fmAnalyzeBtn',
        'fmVideo',
        'fmStartCamBtn',
        'fmCaptureBtn',
        'fmStopCamBtn',
        'fmCaptureCanvas',
        'fmAnnotatedImg',
        'fmAdjLength',
        'fmAdjWidth',
    ):
        assert f'id="{elem_id}"' in html

    assert 'foot-measure.css' in html
    assert 'foot_measure.js' in html


def test_foot_scanner_static_assets_serve_200_and_contain_camera_lifecycle():
    client = _client()
    css_resp = client.get('/static/css/foot-measure.css')
    assert css_resp.status_code == 200
    css_text = css_resp.get_data(as_text=True)
    assert '.vy-fm-grid' in css_text
    assert '#F0EEE9' in css_text

    js_resp = client.get('/static/js/foot_measure.js')
    assert js_resp.status_code == 200
    js_text = js_resp.get_data(as_text=True)
    for token in (
        '/api/foot-measure/analyze',
        'getUserMedia',
        'environment',
        'toBlob',
        'track.stop',
        'isSecureContext',
        'pagehide',
    ):
        assert token in js_text


def test_existing_size_guide_unchanged_after_nav_update():
    client = _client()
    sg = client.get('/size-guide')
    assert sg.status_code == 200
    sg_html = sg.get_data(as_text=True)
    assert 'Shoe Size Guide' in sg_html
    assert 'Advanced Tools' in sg_html
    assert 'href="/foot-measure"' in sg_html

    find_resp = client.post('/size-guide/find', json={'cm': 26.5})
    assert find_resp.status_code == 200
    assert find_resp.get_json()['size']['eu'] == 42
