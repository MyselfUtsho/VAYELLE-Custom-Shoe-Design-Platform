"""Regression tests for Phase 2 GenWear pilot integration (Adidas Samba OG)."""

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


def test_samba_og_assets_and_config_exist():
    glb = PROJECT_ROOT / 'app' / 'static' / 'models' / 'imported' / 'adidas_samba_og.glb'
    prev1 = PROJECT_ROOT / 'app' / 'static' / 'images' / 'model_previews' / 'adidas_samba_og_three_quarter.png'
    prev2 = PROJECT_ROOT / 'app' / 'static' / 'images' / 'model_previews' / 'adidas_samba_og_side.png'
    assert glb.is_file() and glb.stat().st_size > 1_000_000
    assert prev1.is_file()
    assert prev2.is_file()

    cfg_js = (PROJECT_ROOT / 'app' / 'static' / 'js' / 'shoe_configs.js').read_text(encoding='utf-8')
    assert '"genwear-adidas-samba-og"' in cfg_js
    assert '"singleSurface": true' in cfg_js
    assert '"supportsSoleProfile": false' in cfg_js


def test_samba_og_routes_and_curated_shoes_preserved(client):
    studio_resp = client.get('/studio?shoe_id=genwear-adidas-samba-og')
    assert studio_resp.status_code == 200
    studio_html = studio_resp.get_data(as_text=True)
    assert 'Adidas Samba OG' in studio_html

    viewer_resp = client.get('/viewer?shoe_id=genwear-adidas-samba-og')
    assert viewer_resp.status_code == 200
    viewer_html = viewer_resp.get_data(as_text=True)
    assert 'Adidas Samba OG' in viewer_html

    detail_resp = client.get('/shoe/genwear-adidas-samba-og')
    assert detail_resp.status_code == 200

    # Curated 4 customizable shoes remain untouched
    with client.application.app_context():
        from app.services.catalog_service import get_studio_catalog_shoes
        curated = get_studio_catalog_shoes(curated_only=True)
        assert len(curated) == 4
        assert 'genwear-adidas-samba-og' not in {s.get('_id') for s in curated}
