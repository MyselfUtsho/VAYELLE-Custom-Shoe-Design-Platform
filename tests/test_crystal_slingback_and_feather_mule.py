"""Tests for VAYELLE Crystal Slingback Pump, Feather Wedge Mule,
and separate reusable 3D crystal & feather decoration assets."""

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
        magic = fh.read(4)
        assert magic == b'glTF', f'{glb_path} is not a valid GLB'
        fh.read(8)
        clen, _ = struct.unpack('<II', fh.read(8))
        j = json.loads(fh.read(clen).decode('utf-8'))
    return [m.get('name', '').lower() for m in j.get('meshes', [])]


def test_new_shoes_registered_and_serve_glbs():
    _app, client = _make_client()

    shoes = [
        (
            'crystal-slingback-pump',
            'VAYELLE Crystal Slingback Pump',
            '/static/models/heel/crystal_slingback_pump.glb',
            ('crystal_slingback_pump_three_quarter.png', 'crystal_slingback_pump_side.png'),
        ),
        (
            'feather-wedge-mule',
            'VAYELLE Feather Wedge Mule',
            '/static/models/heel/feather_wedge_mule.glb',
            ('feather_wedge_mule_three_quarter.png', 'feather_wedge_mule_side.png'),
        ),
    ]

    with open(os.path.join(ROOT, 'app', 'static', 'js', 'shoe_configs.js'), 'r', encoding='utf-8') as fh:
        cfg_text = fh.read()

    for shoe_id, display_name, glb_url, previews in shoes:
        for route in (f'/studio?shoe_id={shoe_id}', f'/viewer?shoe_id={shoe_id}'):
            resp = client.get(route)
            assert resp.status_code == 200, f'{route} returned {resp.status_code}'
            html = resp.get_data(as_text=True)
            assert shoe_id in html
            assert display_name in html

        glb_resp = client.get(glb_url)
        assert glb_resp.status_code == 200
        assert glb_resp.data[:4] == b'glTF'
        assert len(glb_resp.data) > 500_000

        for preview in previews:
            pr = client.get(f'/static/images/model_previews/{preview}')
            assert pr.status_code == 200
            assert pr.data[:8] == b'\x89PNG\r\n\x1a\n'
            assert len(pr.data) > 1000

        assert f'"{shoe_id}"' in cfg_text
        assert f'"{glb_url}"' in cfg_text


def test_base_shoes_are_undecorated():
    pump_glb = os.path.join(ROOT, 'app', 'static', 'models', 'heel', 'crystal_slingback_pump.glb')
    pump_names = _read_glb_mesh_names(pump_glb)
    for forbidden in ('crystal', 'rhinestone', 'stone', 'gem', 'pearl', 'deco'):
        assert not any(forbidden in n for n in pump_names), f'Base pump must not contain {forbidden}: {pump_names}'
    assert any('buckle' in n for n in pump_names)
    assert any('strap' in n for n in pump_names)
    assert any('heel' in n for n in pump_names)

    mule_glb = os.path.join(ROOT, 'app', 'static', 'models', 'heel', 'feather_wedge_mule.glb')
    mule_names = _read_glb_mesh_names(mule_glb)
    for forbidden in ('feather', 'plume', 'wisp', 'crystal', 'deco'):
        assert not any(forbidden in n for n in mule_names), f'Base wedge mule must not contain {forbidden}: {mule_names}'
    assert any('strap' in n for n in mule_names)
    assert any('wedge_body' in n for n in mule_names)
    assert any('footbed' in n for n in mule_names)


def test_crystal_and_feather_3d_decorations_manifest_and_assets():
    manifest_path = os.path.join(ROOT, 'app', 'static', 'models', 'decorations', 'manifest.json')
    with open(manifest_path, 'r', encoding='utf-8') as fh:
        manifest = json.load(fh)
    by_id = {d['id']: d for d in manifest.get('decorations', [])}

    crystal_ids = [
        'crystal_round_single_3d',
        'crystal_oval_rhinestone_3d',
        'crystal_faceted_gemstone_3d',
        'crystal_mini_cluster_3d',
        'crystal_statement_brooch_3d',
    ]
    removed_duplicates = [
        'feather_small_tuft_3d',
        'feather_medium_cluster_pink_3d',
        'feather_medium_cluster_turquoise_3d',
        'feather_large_cluster_3d',
        'feather_layered_strap_plume_3d',
    ]
    fur_ids = ['fur_strap_trim_3d', 'fur_puff_cluster_3d']

    _app, client = _make_client()

    for cid in crystal_ids:
        assert cid in by_id, f'Missing crystal deco {cid}'
        entry = by_id[cid]
        assert entry['category'] == 'rhinestones'
        assert entry['supports_tint'] is True
        assert 'women_heels' in entry['compatibility']

        gr = client.get(entry['glb_url'])
        assert gr.status_code == 200 and gr.data[:4] == b'glTF' and len(gr.data) > 5_000
        pr = client.get(entry['preview_2d_url'])
        assert pr.status_code == 200 and pr.data[:8] == b'\x89PNG\r\n\x1a\n'

    # Only ONE reusable flower card from the recent set
    for old_id in removed_duplicates:
        assert old_id not in by_id, f'Redundant duplicate card should be removed: {old_id}'
    assert 'fluffy_flower_3d' in by_id
    fl_entry = by_id['fluffy_flower_3d']
    assert fl_entry['category'] == 'floral'
    assert fl_entry['supports_tint'] is True
    assert 'women_heels' in fl_entry['compatibility']
    assert client.get(fl_entry['glb_url']).status_code == 200
    assert client.get(fl_entry['preview_2d_url']).status_code == 200

    # New FUR category with both volumetric 3D faux fur assets
    for fid in fur_ids:
        assert fid in by_id, f'Missing fur deco {fid}'
        entry = by_id[fid]
        assert entry['category'] == 'fur'
        assert entry['supports_tint'] is True
        assert 'women_heels' in entry['compatibility']

        gr = client.get(entry['glb_url'])
        assert gr.status_code == 200 and gr.data[:4] == b'glTF' and len(gr.data) > 50_000
        pr = client.get(entry['preview_2d_url'])
        assert pr.status_code == 200 and pr.data[:8] == b'\x89PNG\r\n\x1a\n'

        mesh_names = _read_glb_mesh_names(os.path.join(ROOT, 'app', 'static', 'models', 'decorations', f'{fid}.glb'))
        assert any('fur_base' in n for n in mesh_names), f'Missing Fur_Base in {fid}: {mesh_names}'
        assert any('fur_shell_' in n for n in mesh_names), f'Missing Fur_Shell layers in {fid}: {mesh_names}'
        assert any('fur_fibers' in n for n in mesh_names), f'Missing Fur_Fibers in {fid}: {mesh_names}'


def test_studio_and_viewer_include_fur_category_and_presets():
    with open(os.path.join(ROOT, 'app', 'static', 'js', 'studio_page.js'), 'r', encoding='utf-8') as fh:
        studio_js = fh.read()
    with open(os.path.join(ROOT, 'app', 'static', 'js', 'viewer_page.js'), 'r', encoding='utf-8') as fh:
        viewer_js = fh.read()
    with open(os.path.join(ROOT, 'app', 'static', 'js', 'vayelle_3d_decos.js'), 'r', encoding='utf-8') as fh:
        decos_js = fh.read()

    assert "fur: 'Fur'" in studio_js
    assert "floral: 'Floral'" in studio_js
    assert "{ id: 'fur', label: 'Fur' }" in viewer_js
    assert "_getFurShellAlphaTexture" in decos_js
    for preset in ('crystal_clear', 'pastel_pink', 'pastel_turquoise', 'pastel_cream'):
        assert f"{preset}:" in decos_js
