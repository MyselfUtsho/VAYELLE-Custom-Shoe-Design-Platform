"""Regression tests for Phase 3 fixes (Bug #2: 3D bottom/floor visibility, Bug #6: curated studio shoes & framing)."""

import sys
from pathlib import Path

import pytest

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app import create_app


@pytest.fixture
def client():
    app = create_app()
    app.config['TESTING'] = True
    with app.test_client() as test_client:
        yield test_client


def test_bug2_live3d_and_viewer_allow_underneath_outsole_inspection(client):
    studio_html = client.get('/studio?shoe_id=vayelle-runner').get_data(as_text=True)
    assert 'maxPolarAngle = Math.PI / 2 + 0.1' not in studio_html
    assert 'studio3DShadowCatcher.visible = showFloor' in studio_html
    assert 'studio3DContactShadow.visible = showFloor' in studio_html

    viewer_html = client.get('/viewer?shoe_id=vayelle-runner').get_data(as_text=True)
    assert 'updateCameraElevation' in viewer_html


def test_bug6_studio_curates_four_flagship_shoes_while_preserving_legacy_access(client):
    with client.application.app_context():
        from app.services.catalog_service import get_studio_catalog_shoes
        curated = get_studio_catalog_shoes(curated_only=True)
        full = get_studio_catalog_shoes(curated_only=False)
        assert len(curated) == 4
        assert len(full) >= 4
        curated_keys = {s.get('model_config_id') or s.get('_id') for s in curated}
        assert curated_keys == {
            'vayelle-runner',
            'cloud-street',
            'vayelle-heel',
            'imported-air_jordan_1',
        }

    # Older shoe_id (e.g. from saved design or order) still resolves in /studio
    legacy_resp = client.get('/studio?shoe_id=vayelle-atelier')
    assert legacy_resp.status_code == 200
