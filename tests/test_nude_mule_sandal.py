"""Tests for the from-scratch Women's Square-Toe Nude Mule Sandal & independent 3D flower assets."""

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


def test_nude_mule_sandal_registered_and_serves_glb():
    _app, client = _make_client()

    # Studio & Viewer routes load the new sandal
    for path in ('/studio?shoe_id=nude-mule-sandal', '/viewer?shoe_id=nude-mule-sandal'):
        resp = client.get(path)
        assert resp.status_code == 200, f'{path} returned {resp.status_code}'
        html = resp.get_data(as_text=True)
        assert 'nude-mule-sandal' in html
        assert 'VAYELLE Square-Toe Mule Sandal' in html

    # Base sandal GLB & previews exist and are valid
    glb_resp = client.get('/static/models/heel/nude_mule_sandal.glb')
    assert glb_resp.status_code == 200
    assert glb_resp.data[:4] == b'glTF'
    assert len(glb_resp.data) > 500_000

    for preview in ('nude_mule_sandal_three_quarter.png', 'nude_mule_sandal_side.png'):
        r = client.get(f'/static/images/model_previews/{preview}')
        assert r.status_code == 200
        assert len(r.data) > 1000

    # shoe_configs.js maps nude-mule-sandal cleanly
    with open(os.path.join(ROOT, 'app', 'static', 'js', 'shoe_configs.js'), 'r', encoding='utf-8') as fh:
        cfg_text = fh.read()
    assert '"nude-mule-sandal"' in cfg_text
    assert '"/static/models/heel/nude_mule_sandal.glb"' in cfg_text


def test_independent_3d_flowers_registered_in_manifest():
    manifest_path = os.path.join(ROOT, 'app', 'static', 'models', 'decorations', 'manifest.json')
    with open(manifest_path, 'r', encoding='utf-8') as fh:
        manifest = json.load(fh)
    by_id = {d['id']: d for d in manifest.get('decorations', [])}

    _app, client = _make_client()
    for flower_id in ('nude_petal_pearl_flower_3d', 'slim_heel_blossom_3d'):
        assert flower_id in by_id, f'Missing {flower_id} in 3D manifest.json'
        entry = by_id[flower_id]
        assert entry['category'] == 'floral'
        assert 'women_heels' in entry['compatibility']
        assert 'women_flats_sandals' in entry['compatibility']
        assert entry['supports_tint'] is True

        glb_r = client.get(entry['glb_url'])
        assert glb_r.status_code == 200
        assert glb_r.data[:4] == b'glTF'
        assert len(glb_r.data) > 50_000

        prev_r = client.get(entry['preview_2d_url'])
        assert prev_r.status_code == 200
        assert len(prev_r.data) > 1000


def test_base_sandal_contains_no_flowers():
    import struct
    glb_path = os.path.join(ROOT, 'app', 'static', 'models', 'heel', 'nude_mule_sandal.glb')
    with open(glb_path, 'rb') as fh:
        fh.read(12)
        clen, _ = struct.unpack('<II', fh.read(8))
        j = json.loads(fh.read(clen).decode('utf-8'))
    names = [m.get('name', '').lower() for m in j.get('meshes', [])]
    for forbidden in ('flower', 'petal', 'pearl', 'blossom', 'deco'):
        assert not any(forbidden in n for n in names), f'Base sandal must not contain {forbidden}: {names}'
