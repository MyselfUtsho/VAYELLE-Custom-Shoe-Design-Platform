"""Regression tests for Phase 6 fix (Bug #3: direct 3D decoration drag/resize/rotate)."""

from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def test_bug3_3d_decos_supports_direct_drag_resize_rotate_without_breaking_controls():
    decos_js = (PROJECT_ROOT / 'app' / 'static' / 'js' / 'vayelle_3d_decos.js').read_text(encoding='utf-8')
    assert '_setControlsEnabled' in decos_js
    assert "vayelleDecoHandle = handleType" in decos_js
    assert "addHandle(Math.PI / 4, 0xD4AF37, 'resize')" in decos_js
    assert "addHandle(-Math.PI / 2, 0x0F172A, 'rotate')" in decos_js
    assert "ds.mode === 'move'" in decos_js
    assert "ds.mode === 'resize'" in decos_js
    assert "ds.mode === 'rotate'" in decos_js
    assert 'localHandleRadius' in decos_js
    assert 'if (this._dragState) return;' in decos_js
    assert 'self._emitChange();' in decos_js
    assert '_notifyInstancesChange' not in decos_js

    studio_html = (
        (PROJECT_ROOT / 'app' / 'templates' / 'studio.html').read_text(encoding='utf-8')
        + '\n'
        + (PROJECT_ROOT / 'app' / 'static' / 'js' / 'studio_page.js').read_text(encoding='utf-8')
    )
    assert 'controls: controls3D' in studio_html
    assert 'const snapCam = camera3D.clone();' in studio_html

    viewer_html = (
        (PROJECT_ROOT / 'app' / 'templates' / 'viewer.html').read_text(encoding='utf-8')
        + '\n'
        + (PROJECT_ROOT / 'app' / 'static' / 'js' / 'viewer_page.js').read_text(encoding='utf-8')
    )
    assert 'scene, camera, renderer, controls,' in viewer_html
