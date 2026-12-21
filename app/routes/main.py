from app import sandbox_gateway
from app.size_chart import SIZE_CHART, size_row
import os
import re
import uuid
from datetime import datetime, timezone
from flask import Blueprint, current_app, g, render_template, request, redirect, url_for, session, jsonify, flash, make_response
from app.auth_utils import get_current_user, login_required
import app.db as app_db
from app.catalog_utils import (
    category_label,
    enrich_product,
    gender_matches,
    normalize_category,
    product_shoe_type,
)
from app.cloudflare_ai_service import (
    generate_cloudflare_on_foot_preview,
    get_cloudflare_ai_model,
    is_cloudflare_ai_configured,
    is_daily_quota_exhausted,
)
from app.services.catalog_service import (
    _find_db_shoe,
    _find_size,
    _merge_catalog_products,
    _prepare_catalog_product,
    _sanitize_doc,
    get_studio_catalog_groups,
    get_studio_catalog_shoes,
)
from app.services.checkout_service import (
    _end_payment,
    _resolve_authoritative_cart_base_price,
    _sync_paid_session,
    _verify_and_confirm_order,
)
from app.services.design_service import _store_design_thumbnail
from app.services.outfit_service import (
    _ALLOWED_EXT,
    _MAX_SIZE,
    _UPLOAD_FOLDER,
    _allowed_ext,
    _ensure_fresh_outfit_analysis,
    _filter_and_rank_recommendations,
    _find_ai_concept,
    _fmt_size,
    _get_valid_session_concepts,
    _is_complete_outfit_analysis,
    _is_gender_compatible_for_reco,
    _magic_type,
    _normalize_outfit_occasion,
    _normalize_outfit_shoe_style,
    _shoe_matches_womens_style,
)
from app.services.studio_service import (
    PEEL_OFF_ALIASES,
    PEEL_OFF_COMPATIBLE_SNEAKERS,
    _build_concept_component_colors,
    _build_studio_context,
    _find_db_option,
    _load_studio_decorations,
    _load_studio_options,
    _normalize_studio_option,
    _resolve_material_and_sole_pricing,
    _resolve_peel_off_shoe_id,
)

main_bp = Blueprint('main', __name__)


# Helper functions extracted to app/services/ (re-exported above)

# ── Athoy Roy — Module 1: Home & Catalog Browsing ───────────────────────────
@main_bp.route('/')
def index():
    """Homepage route: displays hero section and featured collection."""
    user = get_current_user()
    db_ok, _ = app_db.check_db_connection()
    shoes_list = []
    
    if db_ok:
        shoes_col = app_db.get_shoes_collection()
        if shoes_col is not None:
            try:
                shoes_list = list(shoes_col.find().sort('created_at', -1).limit(8))
            except Exception:
                shoes_list = []

    from app.routes.catalog import _load_showroom_previews
    shoes_list = _merge_catalog_products(shoes_list)
    showroom_previews = _load_showroom_previews()
    return render_template('index.html', user=user, shoes=shoes_list[:8], showroom_previews=showroom_previews)

# Catalog & budget routes moved to app/routes/catalog.py

# ── Khairul Islam Bhuiya — Module 1: Outfit Image Upload ─────────────────────
# Outfit upload routes moved to app/routes/outfit.py

# Khairul Islam Bhuiya — Module 2: Shoe Size Guide & SSLCommerz Sandbox Pay
# ════════════════════════════════════════════════════════════════════════════

# _find_size extracted to app/services/catalog_service.py

# Size guide routes moved to app/routes/catalog.py

# Checkout & payment routes moved to app/routes/checkout.py

# EXTENDED INTEGRATED FEATURES — Modules 1, 2, 3 Complete Workflows
# ════════════════════════════════════════════════════════════════════════════

# Catalog lookup helpers extracted to app/services/catalog_service.py

# Shoe detail route moved to app/routes/catalog.py

# Studio & Peel-off helpers extracted to app/services/studio_service.py and app/services/outfit_service.py

# Studio, viewer, peel-off, and on-foot routes moved to app/routes/studio.py

# Design & community page routes moved to app/routes/designs.py

# Outfit analysis & recommendations routes moved to app/routes/outfit.py

# Account routes (profile, profile_update, order_history) moved to app/routes/account.py


# ════════════════════════════════════════════════════════════════════════════
# REST JSON APIS FOR STUDIO, DESIGN PERSISTENCE, COMMUNITY & AI
# ════════════════════════════════════════════════════════════════════════════

# _store_design_thumbnail extracted to app/services/design_service.py

# Design & community API routes moved to app/routes/designs.py

# Outfit API routes moved to app/routes/outfit.py

# Studio API routes moved to app/routes/studio.py
