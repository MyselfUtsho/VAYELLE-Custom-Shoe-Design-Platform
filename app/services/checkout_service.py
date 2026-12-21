"""Checkout pricing and SSLCommerz payment verification helpers."""

from datetime import datetime, timezone

from bson import ObjectId
from flask import request, session

import app.db as app_db
from app import sandbox_gateway
from app.services.catalog_service import _merge_catalog_products, _prepare_catalog_product
from app.static_catalog import get_static_shoe


def _resolve_authoritative_cart_base_price(cart_item, shoe_name):
    """Look up authoritative catalog base_price for a session cart item."""
    shoe = None
    shoe_id = str((cart_item or {}).get('shoe_id') or '').strip()
    if shoe_id:
        try:
            shoe = get_static_shoe(shoe_id)
        except Exception:
            shoe = None
        try:
            shoes_col = app_db.get_shoes_collection()
            if shoes_col is not None:
                raw = None
                try:
                    raw = shoes_col.find_one({'_id': ObjectId(shoe_id)})
                except Exception:
                    raw = shoes_col.find_one({'_id': shoe_id})
                if raw:
                    shoe = raw
        except Exception:
            pass
    if shoe:
        prepared = _prepare_catalog_product(shoe)
        if prepared and prepared.get('shoe_name') == shoe_name:
            return float(prepared['base_price'])

    try:
        shoes_col = app_db.get_shoes_collection()
        db_shoes = list(shoes_col.find()) if shoes_col is not None else []
    except Exception:
        db_shoes = []
    catalog = _merge_catalog_products(db_shoes)
    product = next((item for item in catalog if item.get('shoe_name') == shoe_name), None)
    if product:
        return float(product['base_price'])
    return None


def _verify_and_confirm_order(orders, tran_id, val_id):
    """Validate an SSLCommerz transaction server-side and atomically confirm the order."""
    tran_id = str(tran_id or '').strip()
    val_id = str(val_id or '').strip()
    if not tran_id or not val_id:
        return None, None, 400, 'Payment could not be verified.'

    order = orders.find_one({'_id': tran_id})
    if not order or order.get('demo_mode'):
        return None, None, 400, 'Payment could not be verified.'

    creds = sandbox_gateway.get_credentials()
    try:
        verified = sandbox_gateway.verified_method(order, val_id, creds)
    except sandbox_gateway.requests.RequestException:
        return None, None, 503, 'Verification temporarily unavailable.'
    except ValueError:
        return None, None, 400, 'Payment could not be verified.'

    card = str(verified)
    details = getattr(verified, 'details', {}) or {}
    now = datetime.now(timezone.utc)
    update_fields = {
        'status': 'PAID',
        'payment_status': 'PAID',
        'order_status': 'CONFIRMED',
        'card': card,
        'payment_method': card,
        'payment_environment': 'sandbox',
        'val_id': val_id,
        'bank_tran_id': details.get('bank_tran_id', ''),
        'card_issuer': details.get('card_issuer', ''),
        'card_brand': details.get('card_brand', ''),
        'store_amount': details.get('store_amount', ''),
        'tran_date': details.get('tran_date', ''),
        'gateway_status': details.get('gateway_status', 'VALID'),
        'risk_level': details.get('risk_level', '0'),
        'risk_title': details.get('risk_title', ''),
        'validated_at': now,
        'updated_at': now,
    }
    result = orders.update_one({'_id': tran_id, 'status': 'PENDING'}, {'$set': update_fields})
    if not result.matched_count:
        existing = orders.find_one({'_id': tran_id, 'status': 'PAID', 'val_id': val_id})
        if not existing:
            return None, None, 409, 'This payment session has ended.'
        return existing, existing.get('card') or card, 200, None

    updated = orders.find_one({'_id': tran_id}) or dict(order, **update_fields)
    return updated, card, 200, None


def _sync_paid_session(order, card):
    """Update customer session history and clear completed cart/pending state."""
    tran_id = order.get('tran_id')
    if not tran_id:
        return
    pending = session.get('pending_order', {})
    if pending.get('tran_id') == tran_id:
        session.pop('pending_order', None)
    cart_item = session.get('vayelle_cart_item') or {}
    if cart_item and (not order.get('shoe_name') or cart_item.get('shoe_name') == order.get('shoe_name')):
        session.pop('vayelle_cart_item', None)
    history = [h for h in session.get('order_history', []) if h.get('tran_id') != tran_id]
    receipt = {
        key: order.get(key)
        for key in ('tran_id', 'amount', 'currency', 'shoe_name', 'size_eu', 'delivery')
    }
    session['order_history'] = [
        dict(receipt, status='PAID', payment_status='PAID', order_status='CONFIRMED', card=card)
    ] + history[:9]


def _end_payment(status, default_reason):
    """Record a non-verified fail/cancel gateway callback without overwriting PAID orders."""
    pending = session.get('pending_order', {})
    tran_id = (request.values.get('tran_id') or pending.get('tran_id') or '').strip()
    token = (request.args.get('token') or request.form.get('value_a') or '').strip()
    orders = app_db.get_orders_collection()
    reason_field = 'cancel_reason' if status == 'CANCELLED' else 'failure_reason'
    reason_val = request.values.get('error', '').strip() or default_reason

    if request.method == 'POST' and tran_id and token and orders is not None:
        existing = orders.find_one({'_id': tran_id, 'callback_token': token})
        if existing and existing.get('status') == 'PAID':
            return 'ALREADY_PAID', existing, token
        orders.update_one(
            {'_id': tran_id, 'callback_token': token, 'status': 'PENDING'},
            {
                '$set': {
                    'status': status,
                    'payment_status': status,
                    'order_status': 'UNCONFIRMED',
                    reason_field: reason_val,
                    'updated_at': datetime.now(timezone.utc),
                }
            },
        )
        updated = orders.find_one({'_id': tran_id, 'callback_token': token}) or {}
        if pending.get('tran_id') == tran_id:
            session.pop('pending_order', None)
        return status, updated, token

    if request.method == 'GET' and tran_id and token and orders is not None:
        existing = orders.find_one({'_id': tran_id, 'callback_token': token})
        if existing and existing.get('status') == 'PAID':
            return 'ALREADY_PAID', existing, token
        if pending.get('tran_id') == tran_id:
            session.pop('pending_order', None)
        return status, existing or pending, token

    return status, pending, token
