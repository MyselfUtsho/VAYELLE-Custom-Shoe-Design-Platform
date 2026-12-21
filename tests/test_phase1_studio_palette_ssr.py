"""Regression tests for Phase 1 fixes (Bug #1: Color Studio palette persistence, Bug #8: Studio SSR initial state)."""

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


def test_bug1_saved_palette_persists_into_studio_across_shoes(client):
    palette = ['#112233', '#445566', '#AABBCC']
    resp = client.post('/api/color/save-session', json={
        'palette': palette,
        'name': 'Test Saved Palette',
        'shoe_name': 'VAYELLE Runner',
    })
    assert resp.status_code == 200
    data = resp.get_json()
    assert data['success'] is True

    # Visit /studio without ?palette= query param; session palette should still be passed
    studio_resp = client.get('/studio?shoe_id=vayelle-runner')
    assert studio_resp.status_code == 200
    html = studio_resp.get_data(as_text=True)
    assert 'SERVER_ACTIVE_PALETTE = ["#112233", "#445566", "#AABBCC"]' in html
    assert "u.searchParams.set('palette',allowedPalette.join(','))" in html

    # Switch to another shoe route; session palette still persists
    studio_resp2 = client.get('/studio?shoe_id=cloud-street')
    assert studio_resp2.status_code == 200
    html2 = studio_resp2.get_data(as_text=True)
    assert 'SERVER_ACTIVE_PALETTE = ["#112233", "#445566", "#AABBCC"]' in html2


def test_bug8_studio_renders_initial_material_sole_colors_and_price_ssr(client):
    resp = client.get('/studio?shoe_id=vayelle-runner&material=leather&sole_style=flat&upper=%23123456')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    # Initial upper color rendered in SSR HTML
    assert 'id="col-upper" value="#123456"' in html
    # Active class rendered on selected material & sole buttons on initial load
    assert 'data-mid="leather"' in html
    assert 'data-sid="flat"' in html
    # Verify price endpoint matches SSR price (no stale base_price flash)
    price_resp = client.post('/api/price/calculate', json={
        'shoe_id': 'vayelle-runner',
        'material': 'leather',
        'sole': 'flat',
        'deco_count': 0,
    })
    assert price_resp.status_code == 200
    formatted_price = price_resp.get_json()['formatted']
    assert f'id="studioSummaryPrice">{formatted_price}</div>' in html
    assert 'function syncStudioURLState()' in html
    assert '_initEstPrice' in html

    # Component colors in URL (comp_*) also render in SSR initial_design
    comp_resp = client.get('/studio?shoe_id=vayelle-runner&material=leather&comp_Upper=%23ABCDEF')
    assert comp_resp.status_code == 200
    assert '#ABCDEF' in comp_resp.get_data(as_text=True)
