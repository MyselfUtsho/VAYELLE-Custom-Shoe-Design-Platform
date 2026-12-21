"""Regression tests for Phase 4 fix (Bug #9: Peel-Off Before/After waits for async textures)."""

from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def test_bug9_peel_paint_awaits_texture_load_before_comparison_snapshot():
    js_path = PROJECT_ROOT / 'app' / 'static' / 'js' / 'vayelle_peel_paint.js'
    js = js_path.read_text(encoding='utf-8')
    assert 'return Promise.all(pendingPromises);' in js
    assert 'return this.syncToModel(true);' in js
    assert 'Promise.resolve(ctrl.setOriginalPreviewMode(true))' in js
    assert 'return Promise.resolve(ctrl.setOriginalPreviewMode(false));' in js
