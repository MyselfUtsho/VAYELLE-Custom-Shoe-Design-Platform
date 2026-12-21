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


def test_studio_redesign_shell_and_assets_present():
    client = _client()
    resp = client.get("/studio?shoe_id=vayelle-runner")
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)

    # Redesigned 4-zone shell and scoped stylesheet + full color picker script
    assert "studio-redesign.css" in html
    assert "vayelle_color_picker.js" in html
    assert "vy-studio-topbar" in html
    assert "vy-studio-main-grid" in html
    assert "vy-studio-bottom-bar" in html

    # Interactive full color picker mounts and gender category tabs
    assert 'id="vyFullColorPickerMount"' in html
    assert 'id="vyColorsTabPickerMount"' in html
    for gender in ("All", "Men", "Women", "Unisex"):
        assert f'data-gender-tab="{gender}"' in html

    # No display plate or pedestal element inside Design Studio
    assert "vy-studio-pedestal" not in html
    assert "showroom-display-plate" not in html
    assert "Floating Display Shelf" not in html


def test_studio_unrestricted_custom_color_picker_not_clamped_by_palette():
    client = _client()
    resp = client.get("/studio?shoe_id=vayelle-runner&palette=%23111111,%23EEEEEE")
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)

    # Must NOT hide native <input type="color"> or clamp custom colors to allowedPalette
    assert "input.style.display='none';input.disabled=true;" not in html
    assert "if (allowedPalette.length && !allowedPalette.includes(" not in html
    assert "if(allowedPalette.length&&!allowedPalette.includes(" not in html
    assert "if (allowedPalette.length ? '' : `" not in html
    assert 'data-studio-comp-hex=' in html


def test_studio_redesign_static_assets_serve_200():
    client = _client()
    css_resp = client.get("/static/css/studio-redesign.css")
    assert css_resp.status_code == 200
    css_text = css_resp.get_data(as_text=True)
    assert ".vy-studio-main-grid" in css_text
    assert ".vy-cp-sv" in css_text

    js_resp = client.get("/static/js/vayelle_color_picker.js")
    assert js_resp.status_code == 200
    js_text = js_resp.get_data(as_text=True)
    for symbol in ("VayelleStudioColorPicker", "normalizeHex", "hexToRgb", "rgbToHex"):
        assert symbol in js_text
