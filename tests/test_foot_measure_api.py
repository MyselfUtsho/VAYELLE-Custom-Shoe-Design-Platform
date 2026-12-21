import io
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import create_app
import app.routes.foot_measure as foot_measure_route
from tests.test_foot_measure import _make_synthetic_scene


def _client():
    app = create_app()
    app.config['TESTING'] = True
    return app, app.test_client()


def _reencode_bytes(jpg_bytes: bytes, fmt: str) -> bytes:
    with Image.open(io.BytesIO(jpg_bytes)) as img:
        out = io.BytesIO()
        img.save(out, format=fmt)
        return out.getvalue()


def _all_upload_files():
    uploads_dir = ROOT / 'app' / 'static' / 'uploads'
    if not uploads_dir.exists():
        return set()
    return {str(p.resolve()) for p in uploads_dir.rglob('*') if p.is_file()}


def test_blueprint_registered_and_route_methods():
    app, client = _client()
    assert 'foot_measure' in app.blueprints
    rules = {r.rule: r.methods for r in app.url_map.iter_rules()}
    assert '/api/foot-measure/analyze' in rules
    assert 'POST' in rules['/api/foot-measure/analyze']

    get_resp = client.get('/api/foot-measure/analyze')
    assert get_resp.status_code == 405


def test_valid_jpg_png_and_webp_uploads_and_no_disk_storage():
    _, client = _client()
    before_files = _all_upload_files()

    jpg_bytes = _make_synthetic_scene(foot_length_cm=26.5, foot_width_cm=10.1)
    png_bytes = _reencode_bytes(jpg_bytes, 'PNG')
    webp_bytes = _reencode_bytes(jpg_bytes, 'WEBP')

    samples = [
        ('foot.jpg', 'image/jpeg', jpg_bytes),
        ('foot.jpeg', 'image/jpeg', jpg_bytes),
        ('foot.png', 'image/png', png_bytes),
        ('foot.webp', 'image/webp', webp_bytes),
    ]

    for fname, mime, raw in samples:
        resp = client.post(
            '/api/foot-measure/analyze',
            data={'foot_image': (io.BytesIO(raw), fname, mime)},
            content_type='multipart/form-data',
        )
        assert resp.status_code == 200, f'{fname}: {resp.get_data(as_text=True)}'
        data = resp.get_json()
        assert data['success'] is True, data
        assert data['calibrated'] is True
        assert abs(data['foot_length_cm'] - 26.5) <= 0.35
        assert abs(data['foot_width_cm'] - 10.1) <= 0.30
        assert data['confidence_level'] in ('high', 'medium')
        assert isinstance(data['confidence_score'], float)
        assert isinstance(data['quality_warnings'], list)
        assert data['confidence_note']
        assert data['annotated_preview'].startswith('data:image/jpeg;base64,')

    # Check include_preview=false omits preview cleanly
    resp_no_prev = client.post(
        '/api/foot-measure/analyze',
        data={
            'foot_image': (io.BytesIO(jpg_bytes), 'foot.jpg', 'image/jpeg'),
            'include_preview': 'false',
        },
        content_type='multipart/form-data',
    )
    assert resp_no_prev.status_code == 200
    assert resp_no_prev.get_json()['annotated_preview'] == ''

    # Confirm zero permanent files written under static/uploads
    after_files = _all_upload_files()
    assert after_files == before_files


def test_security_rejects_bad_extensions_mime_mismatch_and_magic_mismatch():
    _, client = _client()
    jpg_bytes = _make_synthetic_scene(foot_length_cm=25.0, foot_width_cm=9.6)
    png_bytes = _reencode_bytes(jpg_bytes, 'PNG')

    # Unsupported extension
    r_txt = client.post(
        '/api/foot-measure/analyze',
        data={'foot_image': (io.BytesIO(b'hello'), 'notes.txt', 'text/plain')},
        content_type='multipart/form-data',
    )
    assert r_txt.status_code == 415
    assert r_txt.get_json()['success'] is False

    # MIME header mismatch against extension
    r_mime = client.post(
        '/api/foot-measure/analyze',
        data={'foot_image': (io.BytesIO(jpg_bytes), 'foot.jpg', 'image/png')},
        content_type='multipart/form-data',
    )
    assert r_mime.status_code == 415
    assert r_mime.get_json()['success'] is False

    # Magic-byte content mismatch (PNG bytes spoofing .jpg extension)
    r_magic = client.post(
        '/api/foot-measure/analyze',
        data={'foot_image': (io.BytesIO(png_bytes), 'spoof.jpg', 'image/jpeg')},
        content_type='multipart/form-data',
    )
    assert r_magic.status_code == 415
    assert r_magic.get_json()['success'] is False


def test_rejects_missing_empty_corrupt_small_and_oversized_files():
    _, client = _client()

    # Missing file
    r_missing = client.post('/api/foot-measure/analyze', data={}, content_type='multipart/form-data')
    assert r_missing.status_code == 400
    assert r_missing.get_json()['success'] is False

    # Empty 0-byte file
    r_empty = client.post(
        '/api/foot-measure/analyze',
        data={'foot_image': (io.BytesIO(b''), 'empty.jpg', 'image/jpeg')},
        content_type='multipart/form-data',
    )
    assert r_empty.status_code == 400
    assert r_empty.get_json()['success'] is False

    # Corrupt file with fake JPEG header
    r_corrupt = client.post(
        '/api/foot-measure/analyze',
        data={'foot_image': (io.BytesIO(b'\xff\xd8\xff\xe0corrupt-garbage'), 'bad.jpg', 'image/jpeg')},
        content_type='multipart/form-data',
    )
    assert r_corrupt.status_code == 415
    assert r_corrupt.get_json()['success'] is False

    # Too small image (< 240px)
    tiny_buf = io.BytesIO()
    Image.new('RGB', (120, 120), (220, 220, 220)).save(tiny_buf, format='PNG')
    r_small = client.post(
        '/api/foot-measure/analyze',
        data={'foot_image': (io.BytesIO(tiny_buf.getvalue()), 'tiny.png', 'image/png')},
        content_type='multipart/form-data',
    )
    assert r_small.status_code == 400
    assert r_small.get_json()['success'] is False

    # Oversized upload (> 10 MB)
    huge = b'\xff\xd8\xff' + (b'\x00' * (10 * 1024 * 1024 + 64))
    r_huge = client.post(
        '/api/foot-measure/analyze',
        data={'foot_image': (io.BytesIO(huge), 'huge.jpg', 'image/jpeg')},
        content_type='multipart/form-data',
    )
    assert r_huge.status_code == 413
    assert r_huge.get_json()['success'] is False


def test_missing_a4_and_mocked_unreliable_segmentation_responses():
    _, client = _client()
    no_a4 = _make_synthetic_scene(include_a4=False)
    r_no_a4 = client.post(
        '/api/foot-measure/analyze',
        data={'foot_image': (io.BytesIO(no_a4), 'no_a4.jpg', 'image/jpeg')},
        content_type='multipart/form-data',
    )
    assert r_no_a4.status_code == 200
    d_no_a4 = r_no_a4.get_json()
    assert d_no_a4['success'] is False
    assert d_no_a4['calibrated'] is False
    assert d_no_a4['confidence_level'] == 'low'
    assert len(d_no_a4['quality_warnings']) >= 1
    assert d_no_a4['error']


def test_mocked_cv_unreliable_segmentation_returns_clean_json(monkeypatch):
    _, client = _client()
    buf = io.BytesIO()
    Image.new('RGB', (400, 400), (120, 120, 120)).save(buf, format='PNG')

    def fake_cv(raw_bytes, reference_type='a4', include_preview=True):
        return {
            'success': False,
            'calibrated': True,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'confidence_score': 0.15,
            'confidence_level': 'low',
            'confidence_note': 'Test note',
            'warnings': ['Could not reliably isolate the foot outline beside the A4 sheet.'],
            'error': 'Could not reliably isolate the foot outline beside the A4 sheet.',
            'annotated_preview': 'data:image/jpeg;base64,abc123' if include_preview else '',
        }

    monkeypatch.setattr(foot_measure_route, 'measure_foot_from_bytes', fake_cv)
    resp = client.post(
        '/api/foot-measure/analyze',
        data={'image': (io.BytesIO(buf.getvalue()), 'test.png', 'image/png')},
        content_type='multipart/form-data',
    )
    assert resp.status_code == 200
    payload = resp.get_json()
    assert payload['success'] is False
    assert payload['calibrated'] is True
    assert payload['confidence_level'] == 'low'
    assert payload['annotated_preview'] == 'data:image/jpeg;base64,abc123'
    assert 'foot outline' in payload['error'].lower()


def test_existing_size_guide_completely_untouched():
    _, client = _client()
    g = client.get('/size-guide')
    assert g.status_code == 200
    assert b'Shoe Size Guide' in g.data

    p = client.post('/size-guide/find', json={'cm': 26.5})
    assert p.status_code == 200
    j = p.get_json()
    assert j['success'] is True and j['size']['eu'] == 42
