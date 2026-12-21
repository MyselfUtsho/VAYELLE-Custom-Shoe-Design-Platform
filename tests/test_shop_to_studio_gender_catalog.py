"""Regression tests for Shop-to-Design Studio gender-based catalog integration."""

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


def test_all_3d_shop_shoes_appear_in_studio_gender_groups_without_duplicates(client):
    with client.application.app_context():
        from app.catalog_utils import product_shoe_type
        from app.services.catalog_service import get_studio_catalog_groups, get_studio_catalog_shoes

        all_shop = get_studio_catalog_shoes(curated_only=False)
        expected_customizable_ids = {
            str(s.get('_id'))
            for s in all_shop
            if product_shoe_type(s) != 'regular'
        }
        groups = get_studio_catalog_groups()
        assert set(groups.keys()) == {'Men', 'Women', 'Unisex'}

        grouped_ids = []
        for gender, items in groups.items():
            for item in items:
                grouped_ids.append(str(item.get('_id')))
                assert product_shoe_type(item) != 'regular'
                raw_g = str(item.get('gender') or '').strip().lower()
                if gender == 'Men':
                    assert raw_g in ('men', 'man', 'male')
                elif gender == 'Women':
                    assert raw_g in ('women', 'woman', 'female')
                else:
                    assert raw_g not in ('men', 'man', 'male', 'women', 'woman', 'female')

        # Zero duplicates and full coverage of 3D-ready Shop shoes
        assert len(grouped_ids) == len(set(grouped_ids))
        assert set(grouped_ids) == expected_customizable_ids
        assert 'genwear-adidas-samba-og' in {str(s.get('_id')) for s in groups['Unisex']}
        assert 'genwear-nike-vomero-18' in {str(s.get('_id')) for s in groups['Unisex']}


def test_studio_renders_gender_tabs_and_preserves_customization_modes(client):
    resp = client.get('/studio?shoe_id=vayelle-runner')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)

    assert 'id="studioGenderTabs"' in html
    assert 'data-gender-tab="Men"' in html
    assert 'data-gender-tab="Women"' in html
    assert 'data-gender-tab="Unisex"' in html
    assert 'id="studioShoeSearch"' in html
    assert 'genwear-adidas-samba-og' in html
    assert 'genwear-nike-vomero-18' in html

    # Navbar dropdown uses Men / Women / Unisex directly without footwear-type subheadings
    assert 'nav-studio-category-label' not in html

    # Regular non-3D shop shoes redirect cleanly to shoe_detail
    reg_resp = client.get('/studio?shoe_id=6af34e8d8b606f2441dea536')
    assert reg_resp.status_code == 302
