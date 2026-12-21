"""Regression tests for Phase 2 fixes (Bugs #5 and #10: diverse shoe types and contrast colors)."""

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.cloudflare_ai_service import _build_outfit_concept_specs, _colors_are_too_similar
from app.static_catalog import STATIC_SHOES


def test_bug5_and_bug10_red_dress_yields_diverse_silhouettes_and_contrast_colors():
    analysis = {
        'target_gender': 'Women',
        'style_category': 'Party',
        'outfit_type': 'Red satin evening dress',
        'style_traits': ['festive', 'evening'],
        'recommended_shoe_styles': ['heels', 'sandals'],
        'dominant_colors': [
            {'hex': '#B91C1C', 'name': 'Crimson Red'},
            {'hex': '#991B1B', 'name': 'Dark Red'},
            {'hex': '#EF4444', 'name': 'Scarlet'},
        ],
    }

    specs = _build_outfit_concept_specs(analysis, STATIC_SHOES, occasion='party', shoe_style='')
    assert len(specs) == 3

    primary_colors = [s['primary_color'].upper() for s in specs]
    # All 3 primary colors must be distinct
    assert len(set(primary_colors)) == 3
    # At least 2 concepts must be contrasting colors (not shades of red)
    contrast_specs = [s for s in specs if s.get('color_pairing') == 'Contrast Match']
    assert len(contrast_specs) == 2
    for cs in contrast_specs:
        assert not _colors_are_too_similar(cs['primary_color'], '#B91C1C')

    # Silhouettes / style_labels and base_shoe_ids must be diverse
    style_labels = [s['style_label'] for s in specs]
    assert len(set(style_labels)) == 3
    base_ids = [s['base_shoe_id'] for s in specs]
    assert len(set(base_ids)) == 3


def test_bug5_womens_selected_shoe_style_still_varies_sub_silhouettes_and_colors():
    analysis = {
        'target_gender': 'Women',
        'style_category': 'Wedding',
        'outfit_type': 'Crimson bridal lehenga',
        'style_traits': ['bridal', 'embroidered'],
        'recommended_shoe_styles': ['heels'],
        'dominant_colors': [
            {'hex': '#A31621', 'name': 'Bridal Red'},
            {'hex': '#7E1018', 'name': 'Maroon'},
        ],
    }

    specs = _build_outfit_concept_specs(analysis, STATIC_SHOES, occasion='wedding', shoe_style='high_heels')
    assert len(specs) == 3
    assert len({s['primary_color'].upper() for s in specs}) == 3
    assert len({s['style_label'] for s in specs}) == 3
    assert len({s['prompt'] for s in specs}) == 3
