import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import app.db as app_db
from app import create_app
from app.services.catalog_service import _find_size
from app.size_chart import SIZE_CHART


def _client():
    app = create_app()
    app.config['TESTING'] = True
    return app.test_client()


def test_valid_length_and_optional_width_recommendation():
    client = _client()
    resp = client.post(
        '/api/foot-measure/recommend',
        json={'foot_length_cm': 26.5, 'foot_width_cm': 10.1},
    )
    assert resp.status_code == 200
    data = resp.get_json()
    assert data['success'] is True
    assert data['foot_length_cm'] == 26.5
    assert data['foot_width_cm'] == 10.1
    assert data['recommended_size'] == _find_size(26.5)
    assert data['recommended_size']['eu'] == 42
    assert 'size chart' in data['size_chart_source'].lower()
    assert 'length' in data['width_note'].lower()


def test_manually_adjusted_lengths_match_existing_size_chart():
    client = _client()
    for test_cm in (21.5, 23.0, 25.0, 26.5, 27.5, 28.5, 30.0):
        expected = _find_size(test_cm)
        resp = client.post('/api/foot-measure/recommend', json={'foot_length_cm': test_cm})
        assert resp.status_code == 200
        data = resp.get_json()
        assert data['recommended_size'] == expected
        assert data['recommended_size'] in SIZE_CHART
        assert data['foot_width_cm'] is None

    # Optional width never overrides length-based chart mapping
    narrow_r = client.post('/api/foot-measure/recommend', json={'foot_length_cm': 26.5, 'foot_width_cm': 8.2})
    wide_r = client.post('/api/foot-measure/recommend', json={'foot_length_cm': 26.5, 'foot_width_cm': 12.1})
    assert narrow_r.get_json()['recommended_size'] == wide_r.get_json()['recommended_size']


def test_invalid_missing_boolean_and_out_of_range_inputs_rejected():
    client = _client()

    bad_payloads = [
        None,
        {},
        {'foot_length_cm': ''},
        {'foot_length_cm': 'abc'},
        {'foot_length_cm': True},
        {'foot_length_cm': float('nan')},
        {'foot_length_cm': 12.0},
        {'foot_length_cm': 40.5},
        {'foot_length_cm': 26.5, 'foot_width_cm': 'wide'},
        {'foot_length_cm': 26.5, 'foot_width_cm': False},
        {'foot_length_cm': 26.5, 'foot_width_cm': 2.0},
        {'foot_length_cm': 26.5, 'foot_width_cm': 22.0},
    ]
    for body in bad_payloads:
        if body is None:
            resp = client.post('/api/foot-measure/recommend', data='not-json', content_type='text/plain')
        else:
            resp = client.post('/api/foot-measure/recommend', json=body)
        assert resp.status_code == 400, f'Expected 400 for {body}, got {resp.status_code}'
        assert resp.get_json()['success'] is False
        assert resp.get_json()['error']


def test_foot_scanner_ui_includes_recommendation_and_confidence_gating():
    client = _client()
    page = client.get('/foot-measure')
    assert page.status_code == 200
    html = page.get_data(as_text=True)
    for elem_id in ('fmRecommendBtn', 'fmRecCard', 'fmRecGuardNote', 'fmRecStaleNote', 'fmRecError'):
        assert f'id="{elem_id}"' in html

    js = client.get('/static/js/foot_measure.js').get_data(as_text=True)
    assert '/api/foot-measure/recommend' in js
    assert 'updateRecommendGuardAndButton' in js
    # Must never auto-invoke recommendation inside renderResults without explicit click
    assert 'isReliable && level === \'medium\'' in js or "isReliable && level === 'medium'" in js


def test_no_mongodb_writes_or_disk_storage_and_size_guide_unchanged(monkeypatch):
    def _forbid_db(*args, **kwargs):
        raise AssertionError('MongoDB should not be accessed by Foot Scanner recommendation')

    client = _client()
    with monkeypatch.context() as mp:
        mp.setattr(app_db, 'get_db', _forbid_db)
        mp.setattr(app_db, 'get_shoes_collection', _forbid_db)
        if hasattr(app_db, 'get_collection'):
            mp.setattr(app_db, 'get_collection', _forbid_db)
        resp = client.post('/api/foot-measure/recommend', json={'foot_length_cm': 27.0, 'foot_width_cm': 10.3})
        assert resp.status_code == 200
        assert resp.get_json()['recommended_size']['eu'] == 43

    # Existing Size Guide still works cleanly
    sg = client.get('/size-guide')
    assert sg.status_code == 200
    assert b'Shoe Size Guide' in sg.data
    sg_find = client.post('/size-guide/find', json={'cm': 26.5})
    assert sg_find.status_code == 200
    assert sg_find.get_json()['size']['eu'] == 42
