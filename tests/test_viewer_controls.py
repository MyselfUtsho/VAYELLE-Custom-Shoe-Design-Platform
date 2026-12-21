import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import create_app


def _client():
    app = create_app()
    app.config["TESTING"] = True
    return app.test_client()


def test_viewer_material_drawer_hidden_and_autorotate_on_by_default():
    client = _client()
    resp = client.get("/viewer?shoe_id=vayelle-runner&mode=simple")
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)

    # Material drawer starts collapsed and rail tab is not pre-activated
    assert 'id="comp-panel" class="vy-left-drawer is-collapsed"' in html
    assert 'class="vy-rail-btn active" data-tab="materials"' not in html
    assert "let activeStudioTab = null;" in html

    # Auto Rotate is ON by default with visible state label
    assert 'id="btn-autorotate"' in html
    assert "Auto Rotate: On" in html
    assert "autoRotate = true" in html

    # Unnecessary Zoom In, Zoom Out, and Pan buttons are removed
    assert 'id="nav-mode-pan"' not in html
    assert "zoomCamera(0.84)" not in html
    assert "zoomCamera(1.18)" not in html


def test_viewer_css_keeps_autorotate_visible_and_collapses_drawer_on_mobile():
    client = _client()
    resp = client.get("/static/css/full_3d_studio.css")
    assert resp.status_code == 200
    css = resp.get_data(as_text=True)

    assert ".vy-studio3d-shell.is-simple-mode #btn-autorotate" not in css
    assert ".vy-left-drawer.is-collapsed" in css
