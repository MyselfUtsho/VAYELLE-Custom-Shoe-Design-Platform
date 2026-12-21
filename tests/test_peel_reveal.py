"""Tests for the dedicated /peel-reveal experience, SVG logo registration, and regressions."""

import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from app import create_app


def _make_client():
    app = create_app()
    app.config['TESTING'] = True
    return app, app.test_client()


def test_peel_reveal_route_renders_all_sections():
    _app, client = _make_client()
    resp = client.get('/peel-reveal')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)

    # Hero intact & peeled
    assert 'Solis Peel-01' in html
    assert 'Shoe A — Intact' in html
    assert 'Shoe B — Peeled' in html

    # Product story & macro close-up
    assert 'material-closeup-peel' in html
    assert 'Outer shell — raw woven canvas' in html
    assert 'The seam — loose cotton fibers' in html
    assert 'Inner core — burnt-orange suede' in html

    # Interactive peel reveal slider & all 5 stages
    assert 'id="peelRevealStage"' in html
    assert 'id="peelRangeInput"' in html
    for pct in (0, 25, 50, 75, 100):
        assert f'data-pct="{pct}"' in html
        assert f'peel-stage-{pct}.webp' in html
        assert f'peel-stage-{pct}.jpg' in html

    # Video section
    assert 'id="peelDemoVideo"' in html
    assert 'vayelle-peel-demo.webm' in html
    assert 'vayelle-peel-demo.mp4' in html
    assert 'vayelle-peel-poster.jpg' in html

    # Logo section
    assert 'The VAYELLE Fold-V Mark' in html
    assert 'vayelle-signature-mark.svg' in html


def test_peel_reveal_assets_exist_and_serve_200():
    _app, client = _make_client()
    asset_urls = [
        '/static/css/peel-reveal.css',
        '/static/js/peel-reveal.js',
        '/static/designs/vayelle-signature-mark.svg',
        '/static/images/peel_reveal/material-closeup-peel.webp',
        '/static/images/peel_reveal/material-closeup-peel.jpg',
        '/static/videos/peel_reveal/vayelle-peel-poster.jpg',
        '/static/videos/peel_reveal/vayelle-peel-demo.webm',
        '/static/videos/peel_reveal/vayelle-peel-demo.mp4',
    ]
    for pct in (0, 25, 50, 75, 100):
        asset_urls.append(f'/static/images/peel_reveal/peel-stage-{pct}.webp')
        asset_urls.append(f'/static/images/peel_reveal/peel-stage-{pct}.jpg')
    for variant in ('charcoal', 'burnt-orange', 'red', 'blue', 'purple', 'white'):
        asset_urls.append(f'/static/images/peel_reveal/logo/vayelle-mark-{variant}.svg')

    for url in asset_urls:
        resp = client.get(url)
        assert resp.status_code == 200, f'Expected 200 for {url}, got {resp.status_code}'
        assert len(resp.data) > 100, f'Asset unexpectedly tiny: {url}'


def test_vayelle_signature_mark_registered_in_metadata():
    meta_path = os.path.join(ROOT, 'app', 'static', 'designs', 'metadata.json')
    with open(meta_path, 'r', encoding='utf-8') as fh:
        data = json.load(fh)

    assert len(data) >= 62, f'Expected >= 62 decorative assets, found {len(data)}'
    matches = [entry for entry in data if entry.get('asset_id') == 'vayelle-signature-mark']
    assert len(matches) == 1, 'vayelle-signature-mark must exist once in metadata.json'
    mark = matches[0]
    assert mark['category'] == 'logos'
    assert mark['image_path'] == '/static/designs/vayelle-signature-mark.svg'
    assert mark['supported_color_editing'] is True
    assert '*' in mark['supported_products']


def test_vayelle_signature_mark_3d_registered_in_manifest():
    manifest_path = os.path.join(ROOT, 'app', 'static', 'models', 'decorations', 'manifest.json')
    with open(manifest_path, 'r', encoding='utf-8') as fh:
        manifest = json.load(fh)

    items = manifest.get('decorations', [])
    matches = [entry for entry in items if entry.get('id') == 'vayelle_signature_mark_3d']
    assert len(matches) == 1, 'vayelle_signature_mark_3d must exist once in 3D manifest.json'
    mark = matches[0]
    assert mark['category'] == 'logos'
    assert mark['supports_tint'] is True
    assert 'shared' in mark['compatibility']

    _app, client = _make_client()
    for url in (mark['glb_url'], mark['preview_2d_url'], mark['svg_url']):
        resp = client.get(url)
        assert resp.status_code == 200, f'Expected 200 for {url}, got {resp.status_code}'
        assert len(resp.data) > 100


def test_solis_peel_01_3d_integration():
    _app, client = _make_client()

    # /peel-reveal CTAs must link to solis-peel-01
    pr_html = client.get('/peel-reveal').get_data(as_text=True)
    assert '/studio?shoe_id=solis-peel-01' in pr_html

    # GLB asset must exist, serve 200, and be valid binary glTF
    glb_resp = client.get('/static/models/sneaker/solis_peel_01.glb')
    assert glb_resp.status_code == 200
    assert glb_resp.data[:4] == b'glTF'
    assert len(glb_resp.data) > 100_000

    # Studio & Viewer routes load Solis Peel-01
    for path in ('/studio?shoe_id=solis-peel-01', '/viewer?shoe_id=solis-peel-01'):
        resp = client.get(path)
        assert resp.status_code == 200, f'{path} returned {resp.status_code}'
        html = resp.get_data(as_text=True)
        assert 'solis-peel-01' in html
        assert 'VAYELLE Solis Peel-01' in html

    # shoe_configs.js maps solis-peel-01 to solis_peel_01.glb
    cfg_path = os.path.join(ROOT, 'app', 'static', 'js', 'shoe_configs.js')
    with open(cfg_path, 'r', encoding='utf-8') as fh:
        cfg_text = fh.read()
    assert '"solis-peel-01"' in cfg_text
    assert '"/static/models/sneaker/solis_peel_01.glb"' in cfg_text


def test_existing_routes_unaffected():
    _app, client = _make_client()
    for path in ('/', '/explore', '/peel-off', '/studio', '/colors', '/size-guide', '/foot-measure', '/ar-tryon'):
        resp = client.get(path)
        assert resp.status_code == 200, f'Regression: {path} returned {resp.status_code}'
