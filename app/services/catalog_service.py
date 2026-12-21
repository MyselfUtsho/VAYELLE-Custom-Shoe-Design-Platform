"""Catalog, product lookup, and sizing helpers extracted from app/routes/main.py."""

import re
from datetime import datetime

from bson import ObjectId
from flask import g

import app.db as app_db
from app.catalog_utils import enrich_product, gender_matches
from app.size_chart import SIZE_CHART, size_row
from app.static_catalog import get_all_static_shoes, get_static_shoe


def _sanitize_doc(doc):
    """Recursively converts MongoDB ObjectIds and datetimes to JSON-safe primitives."""
    if not doc:
        return doc
    clean = {}
    for k, v in doc.items():
        if isinstance(v, ObjectId):
            clean[k] = str(v)
        elif isinstance(v, datetime):
            clean[k] = v.isoformat()
        elif isinstance(v, dict):
            clean[k] = _sanitize_doc(v)
        elif isinstance(v, list):
            clean[k] = [
                _sanitize_doc(item)
                if isinstance(item, dict)
                else (str(item) if isinstance(item, ObjectId) else item)
                for item in v
            ]
        else:
            clean[k] = v
    return clean


def _prepare_catalog_product(product):
    """Convert a database or static record into a consistent catalog product."""
    return enrich_product(_sanitize_doc(product) if product else {})


def _merge_catalog_products(database_products=None):
    """Merge database and fallback products, deduplicating legacy copies."""
    products = []
    seen = set()

    for raw in list(database_products or []) + list(get_all_static_shoes()):
        item = _prepare_catalog_product(raw)
        keys = set()
        for field in ('_id', 'shoe_id'):
            value = item.get(field)
            if value is not None and str(value).strip():
                keys.add(field + ':' + str(value).strip().lower())
        name = item.get('shoe_name') or item.get('name') or ''
        slug = re.sub(r'[^a-z0-9]+', '-', str(name).strip().lower()).strip('-')
        if slug:
            keys.add('name:' + slug)
        if keys & seen:
            continue
        seen.update(keys)
        products.append(item)
    return products


STUDIO_CURATED_SHOE_IDS = (
    'vayelle-runner',
    'cloud-street',
    'vayelle-heel',
    'imported-air_jordan_1',
)


def get_studio_catalog_shoes(curated_only=False):
    """Return database shoes together with static fallback products for the studio."""
    if not curated_only and hasattr(g, 'studio_catalog_shoes'):
        return g.studio_catalog_shoes

    catalog_shoes = []
    db_ok, _ = app_db.check_db_connection()
    if db_ok:
        shoes_col = app_db.get_shoes_collection()
        if shoes_col is not None:
            try:
                catalog_shoes = [_sanitize_doc(s) for s in shoes_col.find()]
            except Exception:
                catalog_shoes = []

    catalog_shoes = _merge_catalog_products(catalog_shoes)
    g.studio_catalog_shoes = catalog_shoes

    if curated_only:
        by_key = {}
        for item in catalog_shoes:
            for k in (item.get('_id'), item.get('shoe_id')):
                if k:
                    by_key.setdefault(str(k), item)
        for item in catalog_shoes:
            mcid = item.get('model_config_id')
            if mcid:
                by_key.setdefault(str(mcid), item)
        curated = []
        seen = set()
        for cid in STUDIO_CURATED_SHOE_IDS:
            match = by_key.get(cid)
            if match and str(match.get('_id')) not in seen:
                curated.append(match)
                seen.add(str(match.get('_id')))
        return curated or catalog_shoes[:4]

    return catalog_shoes


def get_studio_catalog_groups(curated_only=False):
    """Group all 3D-supported Shop shoes under Men, Women, and Unisex."""
    from app.catalog_utils import product_shoe_type
    groups = {'Men': [], 'Women': [], 'Unisex': []}
    seen_ids = set()
    for shoe in get_studio_catalog_shoes(curated_only=curated_only):
        if product_shoe_type(shoe) == 'regular':
            continue
        sid = str(shoe.get('_id') or shoe.get('shoe_id') or '')
        if not sid or sid in seen_ids:
            continue
        seen_ids.add(sid)
        gender = str(shoe.get('gender') or '').strip().lower()
        if gender in ('men', 'man', 'male'):
            group = 'Men'
        elif gender in ('women', 'woman', 'female'):
            group = 'Women'
        else:
            group = 'Unisex'
        groups[group].append(shoe)
    return groups


def _find_db_shoe(shoes_col, shoe_id):
    """Look up a shoe in MongoDB by ObjectId, string _id, shoe_id, or static shoe_name."""
    if shoes_col is None or not shoe_id:
        return None
    try:
        doc = shoes_col.find_one({'_id': ObjectId(shoe_id)})
        if doc:
            return doc
    except Exception:
        pass
    try:
        doc = shoes_col.find_one({'_id': shoe_id}) or shoes_col.find_one({'shoe_id': shoe_id})
        if doc:
            return doc
    except Exception:
        pass
    static_match = get_static_shoe(shoe_id)
    if static_match and static_match.get('shoe_name'):
        try:
            return shoes_col.find_one({'shoe_name': static_match['shoe_name']})
        except Exception:
            pass
    return None


def _find_size(cm: float):
    """Return the best matching size row for a given foot length in cm."""
    best, best_diff = None, float('inf')
    for row in SIZE_CHART:
        diff = abs(row['cm'] - cm)
        if diff < best_diff:
            best_diff, best = diff, row
    return best
