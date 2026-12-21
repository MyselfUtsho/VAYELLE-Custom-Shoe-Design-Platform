"""Regression tests for shared r128 dynamic contact shadow integration."""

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


def test_contact_shadow_module_exists_and_is_r128_compatible():
    js_path = PROJECT_ROOT / 'app' / 'static' / 'js' / 'vayelle_3d_contact_shadow.js'
    assert js_path.is_file()
    js = js_path.read_text(encoding='utf-8')
    assert 'Vayelle3DContactShadow' in js
    assert 'THREE.WebGLRenderTarget' in js
    assert 'THREE.OrthographicCamera' in js
    assert 'side: THREE.FrontSide' in js
    assert '_computeSignature' in js


def test_studio_and_viewer_load_and_wire_contact_shadow(client):
    studio_html = client.get('/studio?shoe_id=vayelle-runner').get_data(as_text=True)
    assert 'vayelle_3d_contact_shadow.js' in studio_html
    assert 'studio3DContactShadowCtrl = new Vayelle3DContactShadow' in studio_html
    assert 'studio3DContactShadowCtrl.update(renderer3D, scene3D)' in studio_html

    viewer_html = client.get('/viewer?shoe_id=vayelle-runner').get_data(as_text=True)
    assert 'vayelle_3d_contact_shadow.js' in viewer_html
    assert 'Vayelle3DEnvironments.updateContactShadow(renderer, scene)' in viewer_html

    env_js = (PROJECT_ROOT / 'app' / 'static' / 'js' / 'vayelle_3d_environments.js').read_text(encoding='utf-8')
    assert 'new global.Vayelle3DContactShadow' in env_js
    assert 'this._contactShadow.fitToObject(group' in env_js


def test_shadow_visibility_uses_actual_floor_plane_and_prevents_z_fighting(client):
    studio_html = client.get('/studio?shoe_id=vayelle-runner').get_data(as_text=True)
    assert 'const showFloor = camera3D.position.y >= (floorY - 0.01);' in studio_html
    assert 'camera3D.position.y >= (targetY - 0.02)' not in studio_html
    assert 'new THREE.ShadowMaterial({ opacity: 0.12, depthWrite: false })' in studio_html
    assert 'studio3DShadowCatcher.position.y = b.min.y - 0.055;' in studio_html

    env_js = (PROJECT_ROOT / 'app' / 'static' / 'js' / 'vayelle_3d_environments.js').read_text(encoding='utf-8')
    assert 'var showFloor = Number(cameraY) >= (floorY - 0.01);' in env_js
    assert 'Number(cameraY) >= (ty - 0.02)' not in env_js
    assert 'new THREE.ShadowMaterial({ opacity: 0.14, depthWrite: false })' in env_js
    assert 'shadowCatcher.position.y = -0.055;' in env_js

    shadow_js = (PROJECT_ROOT / 'app' / 'static' / 'js' / 'vayelle_3d_contact_shadow.js').read_text(encoding='utf-8')
    assert 'polygonOffset: true' in shadow_js
    assert 'polygonOffsetFactor: -1' in shadow_js
