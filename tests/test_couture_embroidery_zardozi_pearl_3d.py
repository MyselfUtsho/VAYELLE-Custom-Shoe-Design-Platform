"""Regression tests for Point 6 couture 3D embroidery, zardozi, and pearl decorations."""

import json
import struct
import sys
from pathlib import Path

import pytest

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app import create_app

EXPECTED_COUTURE_3D = (
    ('bridal_blue_floral_embroidery_3d', 'embroidery'),
    ('couture_pearl_crystal_scatter_3d', 'pearls'),
    ('zardozi_bullion_vine_spray_3d', 'zardozi'),
    ('bridal_pearl_crystal_border_3d', 'pearls'),
)


@pytest.fixture
def client():
    app = create_app()
    app.config['TESTING'] = True
    with app.test_client() as test_client:
        yield test_client


def test_couture_3d_glbs_have_real_geometry_normal_maps_and_thumbnails():
    manifest_path = PROJECT_ROOT / 'app' / 'static' / 'models' / 'decorations' / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    by_id = {d['id']: d for d in manifest.get('decorations', [])}

    for deco_id, expected_cat in EXPECTED_COUTURE_3D:
        assert deco_id in by_id
        entry = by_id[deco_id]
        assert entry['category'] == expected_cat
        assert entry['supports_tint'] is True

        glb_path = PROJECT_ROOT / 'app' / entry['glb_url'].lstrip('/')
        png_path = PROJECT_ROOT / 'app' / entry['preview_2d_url'].lstrip('/')
        assert glb_path.is_file() and glb_path.stat().st_size > 10_000
        assert png_path.is_file() and png_path.stat().st_size > 100

        data = glb_path.read_bytes()
        magic, ver, _ = struct.unpack_from('<III', data, 0)
        assert magic == 0x46546C67 and ver == 2
        c0_len, _ = struct.unpack_from('<II', data, 12)
        gltf = json.loads(data[20:20 + c0_len].decode('utf-8'))
        assert len(gltf['meshes'][0]['primitives']) >= 10

        mats_by_name = {m['name']: m for m in gltf['materials']}
        for mname in ('Mat_Embroidery_PowderBlue', 'Mat_Embroidery_BridalIvory', 'Mat_Zari_Bullion_Coil'):
            assert mname in mats_by_name
            assert 'normalTexture' in mats_by_name[mname]


def test_couture_selective_tinting_clearcoat_and_routes(client):
    decos_js = (PROJECT_ROOT / 'app' / 'static' / 'js' / 'vayelle_3d_decos.js').read_text(encoding='utf-8')
    for deco_id, _ in EXPECTED_COUTURE_3D:
        assert deco_id in decos_js

    assert 'isPreservedCore' in decos_js
    assert 'THREE.MeshPhysicalMaterial' in decos_js
    assert '/^Mat_(Pearl|Crystal|Gem|Rhinestone)/i' in decos_js

    assert client.get('/studio?shoe_id=vayelle-runner').status_code == 200
    assert client.get('/viewer?shoe_id=vayelle-runner').status_code == 200
