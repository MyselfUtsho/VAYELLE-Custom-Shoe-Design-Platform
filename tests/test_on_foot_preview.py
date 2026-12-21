"""Tests for VAYELLE On-Foot Preview templates, category detection, and routes."""
from pathlib import Path
import pytest

from app import create_app
from app.on_foot_templates import (
    ON_FOOT_TEMPLATES,
    get_on_foot_templates,
    resolve_on_foot_context,
)
from app.static_catalog import get_static_shoe


PROJECT_ROOT = Path(__file__).resolve().parents[1]
ON_FOOT_DIR = PROJECT_ROOT / "app" / "static" / "images" / "on_foot"


@pytest.fixture
def client():
    app = create_app()
    app.config["TESTING"] = True
    with app.test_client() as test_client:
        yield test_client


def test_template_image_files_exist_and_are_valid_jpegs():
    assert len(ON_FOOT_TEMPLATES) == 6
    men_count = sum(1 for t in ON_FOOT_TEMPLATES if t["gender"] == "men")
    women_count = sum(1 for t in ON_FOOT_TEMPLATES if t["gender"] == "women")
    assert men_count == 3
    assert women_count == 3

    for tpl in ON_FOOT_TEMPLATES:
        rel = tpl["local_url"].lstrip("/")
        path = PROJECT_ROOT / "app" / rel[len("app/"):] if rel.startswith("app/") else PROJECT_ROOT / "app" / rel
        assert path.is_file(), f"Missing template image: {path}"
        header = path.read_bytes()[:3]
        assert header == b"\xff\xd8\xff", f"Invalid JPEG magic bytes in {path}"
        assert path.stat().st_size > 10_000


def test_category_and_gender_context_detection():
    # Men's shoe
    mono = get_static_shoe("mono-classic")
    ctx_men = resolve_on_foot_context(mono)
    assert ctx_men["product_gender"] == "men"
    assert ctx_men["default_context"] == "men"
    assert ctx_men["allow_gender_switch"] is False

    # Women's sneaker
    retro = get_static_shoe("retro-flex")
    ctx_women = resolve_on_foot_context(retro)
    assert ctx_women["product_gender"] == "women"
    assert ctx_women["default_context"] == "women"
    assert ctx_women["allow_gender_switch"] is False

    # Women's heel
    heel = get_static_shoe("vayelle-heel")
    ctx_heel = resolve_on_foot_context(heel)
    assert ctx_heel["product_gender"] == "women"
    assert ctx_heel["default_context"] == "women"
    assert ctx_heel["is_heel"] is True
    assert ctx_heel["allow_gender_switch"] is False

    # Unisex sneaker
    runner = get_static_shoe("vayelle-runner")
    ctx_unisex = resolve_on_foot_context(runner)
    assert ctx_unisex["product_gender"] == "unisex"
    assert ctx_unisex["allow_gender_switch"] is True

    # Missing metadata safe fallback
    ctx_empty = resolve_on_foot_context({})
    assert ctx_empty["default_context"] in ("men", "women")
    assert ctx_empty["allow_gender_switch"] is True


def test_template_cloudinary_vs_local_resolution(monkeypatch):
    monkeypatch.delenv("ON_FOOT_CLOUDINARY_BASE_URL", raising=False)
    monkeypatch.delenv("CLOUDINARY_ON_FOOT_BASE_URL", raising=False)
    local_templates = get_on_foot_templates()
    assert len(local_templates) == 6
    assert all(t["delivery_source"] == "local" for t in local_templates)
    assert all(t["image_url"].startswith("/static/images/on_foot/") for t in local_templates)

    monkeypatch.setenv("ON_FOOT_CLOUDINARY_BASE_URL", "https://res.cloudinary.com/demo/image/upload")
    cdn_templates = get_on_foot_templates("women")
    assert len(cdn_templates) == 3
    assert all(t["gender"] == "women" for t in cdn_templates)
    assert all(t["delivery_source"] == "cloudinary" for t in cdn_templates)
    assert all("https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/vayelle/on_foot/" in t["image_url"] for t in cdn_templates)


def test_legacy_manual_on_foot_routes_removed(client):
    assert client.get("/api/on-foot/templates").status_code == 404
    assert client.get("/on-foot").status_code == 404
    assert client.get("/on-foot-poc").status_code == 404

    viewer_html = client.get("/viewer?shoe_id=vayelle-runner").get_data(as_text=True)
    assert "vayelle_on_foot.js" not in viewer_html
    assert "on_foot_preview.css" not in viewer_html
    assert "vyOnFootModal" not in viewer_html
