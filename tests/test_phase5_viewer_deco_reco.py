"""Regression tests for Phase 5 fixes (Bugs #4, #7, #11)."""

import json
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


def test_bug4_viewer_removes_shoe_parts_panel(client):
    html = client.get('/viewer?shoe_id=vayelle-runner').get_data(as_text=True)
    assert 'id="parts-quick-grid"' not in html
    assert '>Shoe Parts<' not in html


def test_bug7_floral_pearl_decos_registered_and_present(client):
    meta_path = PROJECT_ROOT / 'app' / 'static' / 'designs' / 'metadata.json'
    assets = json.loads(meta_path.read_text(encoding='utf-8'))
    by_id = {a['asset_id']: a for a in assets}
    for asset_id in ('bridal-pearl-petal-flower', 'champagne-floral-pearl-cluster'):
        assert asset_id in by_id
        assert by_id[asset_id]['category'] == 'floral'
        svg_path = PROJECT_ROOT / 'app' / by_id[asset_id]['image_path'].lstrip('/')
        assert svg_path.exists()

    studio_html = client.get('/studio?shoe_id=vayelle-heel').get_data(as_text=True)
    assert 'bridal-pearl-petal-flower' in studio_html
    assert 'champagne-floral-pearl-cluster' in studio_html

    # 3D floral GLB models & manifest entries
    manifest_path = PROJECT_ROOT / 'app' / 'static' / 'models' / 'decorations' / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    by_3d_id = {d['id']: d for d in manifest.get('decorations', [])}
    for deco_id in ('bridal_pearl_flower_3d', 'layered_ivory_blossom_3d'):
        assert deco_id in by_3d_id
        assert by_3d_id[deco_id]['category'] == 'floral'
        glb_path = PROJECT_ROOT / 'app' / by_3d_id[deco_id]['glb_url'].lstrip('/')
        png_path = PROJECT_ROOT / 'app' / by_3d_id[deco_id]['preview_2d_url'].lstrip('/')
        assert glb_path.is_file() and glb_path.stat().st_size > 1000
        assert png_path.is_file()

    viewer_html = client.get('/viewer?shoe_id=vayelle-heel').get_data(as_text=True)
    assert "{ id: 'floral', label: 'Floral' }" in viewer_html


def test_bug11_recommendations_supports_sorting_and_toolbar(client):
    resp = client.get('/recommendations?sort=price_asc')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    assert 'id="recoSortSelect"' in html
    assert 'class="reco-toolbar"' in html
