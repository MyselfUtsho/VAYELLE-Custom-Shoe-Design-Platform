"""Tests for the 4 handcrafted 3D Zardozi embroidery decoration assets
recreated from the user's reference photos (decorations ONLY, no shoes built)."""

import json
import os
import struct
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from app import create_app


def _make_client():
    app = create_app()
    app.config['TESTING'] = True
    return app, app.test_client()


def _read_glb_mesh_names(glb_path):
    with open(glb_path, 'rb') as fh:
        assert fh.read(4) == b'glTF', f'{glb_path} is not a valid GLB'
        fh.read(8)
        clen, _ = struct.unpack('<II', fh.read(8))
        j = json.loads(fh.read(clen).decode('utf-8'))
    return [m.get('name', '').lower() for m in j.get('meshes', [])]


def test_four_zardozi_ref_decorations_registered_and_valid():
    manifest_path = os.path.join(ROOT, 'app', 'static', 'models', 'decorations', 'manifest.json')
    with open(manifest_path, 'r', encoding='utf-8') as fh:
        manifest = json.load(fh)
    by_id = {d['id']: d for d in manifest.get('decorations', [])}

    zardozi_ids = [
        'zardozi_panel_floral_3d',
        'zardozi_pearl_crystal_grid_3d',
        'zardozi_star_flower_border_3d',
        'zardozi_dabka_mirror_floral_3d',
    ]

    _app, client = _make_client()

    # Existing Zardozi assets preserved alongside the 4 new motifs
    for existing_id in ('zardozi_medallion', 'zardozi_paisley', 'zardozi_border', 'zardozi_bullion_vine_spray_3d'):
        assert existing_id in by_id, f'Existing Zardozi asset missing: {existing_id}'

    for zid in zardozi_ids:
        assert zid in by_id, f'Missing Zardozi motif: {zid}'
        entry = by_id[zid]
        assert entry['category'] == 'zardozi'
        assert entry['supports_tint'] is True
        assert 'women_heels' in entry['compatibility']

        gr = client.get(entry['glb_url'])
        assert gr.status_code == 200 and gr.data[:4] == b'glTF' and len(gr.data) > 50_000
        pr = client.get(entry['preview_2d_url'])
        assert pr.status_code == 200 and pr.data[:8] == b'\x89PNG\r\n\x1a\n'

        # Confirm NO shoe structural components were baked into any decoration GLB
        names = _read_glb_mesh_names(os.path.join(ROOT, 'app', 'static', 'models', 'decorations', f'{zid}.glb'))
        for forbidden in ('heel', 'sole', 'footbed', 'buckle', 'insole', 'wedge', 'upper'):
            assert not any(forbidden in n for n in names), f'Zardozi asset {zid} must not contain shoe part {forbidden}: {names}'


def test_metallic_finishes_present_in_decos_js():
    with open(os.path.join(ROOT, 'app', 'static', 'js', 'vayelle_3d_decos.js'), 'r', encoding='utf-8') as fh:
        decos_js = fh.read()
    for finish in ('antique_gold', 'bright_gold', 'rose_gold', 'silver', 'antique_silver'):
        assert f'{finish}:' in decos_js
    assert 'Mat_Mirror' in decos_js
