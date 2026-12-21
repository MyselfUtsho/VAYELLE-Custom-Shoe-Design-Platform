"""Regression tests for Cloud Dancer Global Design System, Floating-Shelf Showroom Wall, Navbar Fix & Side-Profile WebP Renders."""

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


def test_unified_cloud_dancer_system_and_floating_shelf_assets(client):
    ds_path = PROJECT_ROOT / 'app' / 'static' / 'css' / 'vayelle-design-system.css'
    css_path = PROJECT_ROOT / 'app' / 'static' / 'css' / 'gallery-concrete-theme.css'
    js_path = PROJECT_ROOT / 'app' / 'static' / 'js' / 'vayelle_gallery_motion.js'
    assert ds_path.is_file() and css_path.is_file() and js_path.is_file()

    assert client.get('/static/css/vayelle-design-system.css').status_code == 200
    assert client.get('/static/css/gallery-concrete-theme.css').status_code == 200
    assert client.get('/static/js/vayelle_gallery_motion.js').status_code == 200

    ds_css = ds_path.read_text(encoding='utf-8')
    assert '--vy-p-cloud-dancer: #F0EEE9' in ds_css
    assert '--vy-p-burnt-orange: #C96337' in ds_css
    assert '--vy-p-charcoal: #242321' in ds_css
    assert '--vy-p-stone-grey: #E4E0D8' in ds_css
    assert '--vy-p-muted-olive: #747966' in ds_css
    assert '.nav-studio-dropdown::before' in ds_css
    assert 'z-index: 2000 !important' in ds_css

    showroom_css = css_path.read_text(encoding='utf-8')
    assert '.vy-showroom-wall' in showroom_css
    assert '.vy-float-shelf' in showroom_css
    assert '.vy-puck-light' in showroom_css
    assert '.vy-hover-popup' in showroom_css
    assert '.vy-is-2d-photo' in showroom_css


def test_global_consistency_and_scoped_showroom_pages(client):
    # Every public page must share the unified Cloud Dancer design system
    for route in ['/', '/explore', '/community', '/recommendations', '/studio?shoe_id=vayelle-runner', '/viewer?shoe_id=vayelle-runner', '/colors', '/checkout', '/login']:
        resp = client.get(route)
        assert resp.status_code == 200
        html = resp.get_data(as_text=True)
        assert 'vayelle-design-system.css' in html

    # Floating-shelf showroom belongs on Home, Shop, Community, and Recommendations
    for showroom_route in ['/', '/explore', '/community', '/recommendations']:
        html = client.get(showroom_route).get_data(as_text=True)
        assert 'gallery-concrete-theme.css' in html
        assert 'vayelle_gallery_motion.js' in html
        assert 'vy-showroom-page' in html

    # Active Design Studio & Full 3D Viewer canvases remain free of showroom shelf scripts/styles
    for workspace_route in ['/studio?shoe_id=vayelle-runner', '/viewer?shoe_id=vayelle-runner']:
        html = client.get(workspace_route).get_data(as_text=True)
        assert 'gallery-concrete-theme.css' not in html
        assert 'vayelle_gallery_motion.js' not in html

    # My Designs template must include the floating-shelf showroom markup for logged-in users
    saved_tpl = (PROJECT_ROOT / 'app' / 'templates' / 'saved_designs.html').read_text(encoding='utf-8')
    assert 'vy-showroom-wall' in saved_tpl
    assert 'vayelle_gallery_motion.js' in saved_tpl


def test_showroom_3d_thumbnail_manifest_and_webp_renders(client):
    manifest_path = PROJECT_ROOT / 'app' / 'static' / 'images' / 'showroom_previews' / 'manifest.json'
    assert manifest_path.is_file()
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    rendered = manifest.get('rendered_configs', [])
    previews = manifest.get('previews', {})
    source_types = manifest.get('source_types', {})

    assert len(rendered) >= 28
    assert len(manifest.get('failed_configs', [])) == 0
    assert len(previews) >= 32

    for cid, url in previews.items():
        rel = url.lstrip('/')
        file_path = PROJECT_ROOT / 'app' / rel
        assert file_path.is_file(), f'Missing showroom WebP for {cid}: {file_path}'
        assert file_path.stat().st_size > 2_000

    assert client.get(previews['vayelle-runner']).status_code == 200
    assert client.get(previews['genwear-adidas-samba-og']).status_code == 200
    assert client.get(previews['vayelle-heel']).status_code == 200
    # Regular 2D shoes must never be mislabeled as 3D GLBs
    for pid, stype in source_types.items():
        if pid.startswith('6af') or pid.startswith('6b0'):
            if stype in ('local_2d_cutout', 'gemini_2d'):
                assert pid not in rendered


def test_explore_home_community_and_recommendations_controls(client):
    home_html = client.get('/').get_data(as_text=True)
    assert 'vy-showroom-wall' in home_html
    assert 'data-shoe-id=' in home_html

    explore_html = client.get('/explore').get_data(as_text=True)
    assert 'shopProductGrid' in explore_html
    assert 'vy-showroom-wall' in explore_html
    assert 'vyHoverReadout' in explore_html
    assert 'vyFootLengthSlider' in explore_html
    assert 'data-vy-open-wall' in explore_html
    assert 'data-shoe-id=' in explore_html

    community_html = client.get('/community').get_data(as_text=True)
    assert 'community-page vy-showroom-page' in community_html
    assert 'data-vy-open-wall' in community_html

    reco_html = client.get('/recommendations').get_data(as_text=True)
    assert 'reco-header' in reco_html
    assert 'data-vy-open-wall' in reco_html
