"""Regression tests for 4 realistic 3D luxury gold floral shoe ornaments."""

import json
import struct
import sys
from pathlib import Path

import pytest

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app import create_app

EXPECTED_ORNAMENTS = (
    'layered_gold_flower_3d',
    'textured_champagne_gold_flower_3d',
    'jewelled_gold_flower_3d',
    'raised_side_floral_ornament_3d',
)


@pytest.fixture
def client():
    app = create_app()
    app.config['TESTING'] = True
    with app.test_client() as test_client:
        yield test_client


def test_luxury_gold_floral_glbs_are_valid_3d_geometry_with_pbr_materials():
    manifest_path = PROJECT_ROOT / 'app' / 'static' / 'models' / 'decorations' / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    by_id = {d['id']: d for d in manifest.get('decorations', [])}

    for deco_id in EXPECTED_ORNAMENTS:
        assert deco_id in by_id
        entry = by_id[deco_id]
        assert entry['category'] == 'floral'
        assert entry['supports_tint'] is True

        glb_path = PROJECT_ROOT / 'app' / entry['glb_url'].lstrip('/')
        png_path = PROJECT_ROOT / 'app' / entry['preview_2d_url'].lstrip('/')
        assert glb_path.is_file() and glb_path.stat().st_size > 10_000
        assert png_path.is_file() and png_path.stat().st_size > 500

        data = glb_path.read_bytes()
        magic, ver, _ = struct.unpack_from('<III', data, 0)
        assert magic == 0x46546C67 and ver == 2
        c0_len, _ = struct.unpack_from('<II', data, 12)
        gltf = json.loads(data[20:20 + c0_len].decode('utf-8'))
        # Must have real multi-primitive 3D geometry & PBR metallic/normal materials
        assert len(gltf['meshes'][0]['primitives']) >= 6
        assert len(gltf['materials']) == 4
        assert 'normalTexture' in gltf['materials'][1]


def test_luxury_gold_floral_decos_present_in_fallback_manifest_and_routes(client):
    decos_js = (PROJECT_ROOT / 'app' / 'static' / 'js' / 'vayelle_3d_decos.js').read_text(encoding='utf-8')
    for deco_id in EXPECTED_ORNAMENTS:
        assert deco_id in decos_js

    assert client.get('/studio?shoe_id=vayelle-runner').status_code == 200
    assert client.get('/viewer?shoe_id=vayelle-runner').status_code == 200


def test_gold_botanical_floral_brooch_registered_and_valid(client):
    manifest_path = PROJECT_ROOT / 'app' / 'static' / 'models' / 'decorations' / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    entry = next((d for d in manifest['decorations'] if d['id'] == 'gold_botanical_floral_brooch_3d'), None)
    assert entry is not None
    assert entry['category'] == 'floral'
    assert 'shared' in entry['compatibility']

    glb_path = PROJECT_ROOT / 'app' / 'static' / 'models' / 'decorations' / 'gold_botanical_floral_brooch_3d.glb'
    png_path = PROJECT_ROOT / 'app' / 'static' / 'designs' / 'previews_3d' / 'gold_botanical_floral_brooch_3d.png'
    assert glb_path.is_file() and glb_path.stat().st_size > 50_000
    assert png_path.is_file() and png_path.stat().st_size > 5_000

    data = glb_path.read_bytes()
    magic, ver, _ = struct.unpack_from('<III', data, 0)
    assert magic == 0x46546C67 and ver == 2
    c0_len, _ = struct.unpack_from('<II', data, 12)
    gltf = json.loads(data[20:20 + c0_len].decode('utf-8'))
    assert len(gltf['meshes']) >= 50
    mat_names = {m.get('name') for m in gltf.get('materials', [])}
    assert {
        'Mat_Champagne_Gold_Brushed',
        'Mat_Gold_Embossed_Scale',
        'Mat_Gold_Bezel_Setting',
        'Mat_Pearl_Bridal_Nacre',
        'Mat_Crystal_AB_Faceted',
    }.issubset(mat_names)

    decos_js = (PROJECT_ROOT / 'app' / 'static' / 'js' / 'vayelle_3d_decos.js').read_text(encoding='utf-8')
    assert 'gold_botanical_floral_brooch_3d' in decos_js
    assert client.get(entry['glb_url']).status_code == 200
    assert client.get(entry['preview_2d_url']).status_code == 200
