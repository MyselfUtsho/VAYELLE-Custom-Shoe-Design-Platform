"""Cart, checkout, and SSLCommerz sandbox payment blueprint."""

import os
import uuid as _uuid
from datetime import datetime, timezone

from bson import ObjectId
from flask import Blueprint, current_app, flash, jsonify, redirect, render_template, request, session, url_for

import app.db as app_db
from app import sandbox_gateway
from app.auth_utils import get_current_user
from app.services.catalog_service import _find_db_shoe, _merge_catalog_products, _prepare_catalog_product
from app.services.checkout_service import (
    _end_payment,
    _resolve_authoritative_cart_base_price,
    _sync_paid_session,
    _verify_and_confirm_order,
)
from app.services.studio_service import _resolve_material_and_sole_pricing
from app.size_chart import SIZE_CHART, size_row
from app.static_catalog import get_static_shoe

checkout_bp = Blueprint('checkout', __name__)


@checkout_bp.route('/checkout')
def checkout():
    """
    Module 2 — Khairul Islam Bhuiya
    Full checkout page with order summary, shipping form,
    delivery options, and SSLCommerz Sandbox payment initiation.
    """
    user = get_current_user()
    shoes_col = app_db.get_shoes_collection()
    try:
        database_shoes = list(shoes_col.find().sort('created_at', -1)) if shoes_col is not None else []
    except Exception as exc:
        current_app.logger.warning('Checkout catalog read failed: %s', exc)
        database_shoes = []
    shoes_list = _merge_catalog_products(database_shoes)
    cart_item = session.get('vayelle_cart_item')
    if cart_item:
        cart_product = _prepare_catalog_product({
            '_id': cart_item.get('shoe_id', ''),
            'shoe_id': cart_item.get('shoe_id', ''),
            'shoe_name': cart_item.get('shoe_name', 'Custom VAYELLE Shoe'),
            'base_price': cart_item.get('checkout_price', cart_item.get('unit_price', 2500)),
            'image_url': cart_item.get('image_url', ''),
            'gender': cart_item.get('gender', 'Unisex'),
            'category': cart_item.get('category', 'Sneakers'),
        })
        shoes_list = [cart_product] + [item for item in shoes_list if str(item.get('_id', '')) != str(cart_product['_id'])]

    saved_size = size_row((cart_item or {}).get('shoe_size_eu') or session.get('shoe_size_eu')) or {}

    return render_template(
        'checkout.html',
        user=user,
        shoes=shoes_list,
        saved_size=saved_size,
        cart_item=cart_item,
        size_chart=SIZE_CHART,
    )


@checkout_bp.route('/cart/add', methods=['POST'])
def cart_add():
    """Add the configured Studio shoe to the current session cart and continue to checkout."""
    data = request.get_json(silent=True) or request.form
    shoe_id = str(data.get('shoe_id') or '').strip()
    shoe_name = str(data.get('shoe_name') or 'VAYELLE Custom Shoe').strip()[:100]
    try:
        quantity = max(1, min(10, int(data.get('quantity', 1))))
    except (TypeError, ValueError):
        quantity = 1
    try:
        eu_size = int(data.get('shoe_size_eu', ''))
    except (TypeError, ValueError):
        return jsonify({'success': False, 'error': 'Please select your EU shoe size.'}), 400
    selected_size = next((row for row in SIZE_CHART if row['eu'] == eu_size), None)
    if not selected_size:
        return jsonify({'success': False, 'error': 'Please select a valid EU shoe size.'}), 400

    shoe = None
    try:
        shoe = get_static_shoe(shoe_id)
    except Exception:
        pass
    try:
        shoes_col = app_db.get_shoes_collection()
        if shoes_col is not None:
            raw = _find_db_shoe(shoes_col, shoe_id)
            if raw:
                raw['_id'] = str(raw.get('_id'))
                shoe = raw
    except Exception:
        pass
    if not shoe and shoe_name:
        try:
            shoes_col = app_db.get_shoes_collection()
            db_shoes = list(shoes_col.find()) if shoes_col is not None else []
        except Exception:
            db_shoes = []
        catalog = _merge_catalog_products(db_shoes)
        shoe = next(
            (item for item in catalog if (item.get('shoe_name') or '').strip().lower() == shoe_name.lower()),
            None,
        )
    if shoe:
        shoe = _prepare_catalog_product(shoe)
    if shoe:
        shoe_id = str(shoe.get('_id') or shoe_id or '')
        shoe_name = shoe.get('shoe_name') or shoe.get('name') or shoe_name
        image_url = shoe.get('image_url') or ''
        base_price = float(shoe.get('base_price') or shoe.get('price') or 2500)
        category = shoe.get('category') or 'Sneakers'
        gender = shoe.get('gender') or 'Unisex'
    else:
        return jsonify(success=False, error='Choose an available catalog shoe before checkout.'), 400
    material = str(data.get('material') or 'mesh').strip().lower()
    raw_sole = str(data.get('sole') or 'flat').strip().lower()
    sole = {'classic': 'flat', 'running': 'runner'}.get(raw_sole, raw_sole)
    pricing_ok, pricing, pricing_err = _resolve_material_and_sole_pricing(material, sole)
    if not pricing_ok:
        err_msg, err_code = pricing_err
        if data.get('quick_add') and err_code == 400:
            material_cost = 0.0
            sole_cost = 0.0
        else:
            return jsonify({'success': False, 'error': err_msg}), err_code
    else:
        material_cost = pricing['material_cost']
        sole_cost = pricing['sole_cost']
    deco_records = data.get('decos') or []
    if not isinstance(deco_records, list):
        deco_records = []
    design_state = data.get('design_state') or {}
    fabric_json = design_state.get('fabric_json') if isinstance(design_state, dict) else {}
    fabric_objects = (fabric_json or {}).get('objects', []) if isinstance(fabric_json, dict) else []
    fabric_ids = {
        str(obj.get('assetPlacementId') or obj.get('assetId') or index)
        for index, obj in enumerate(fabric_objects)
        if isinstance(obj, dict) and (obj.get('assetId') or obj.get('layerName'))
    }
    uv_ids = {
        str(obj.get('source_2d_id') or obj.get('id') or index)
        for index, obj in enumerate(deco_records)
        if isinstance(obj, dict) and obj.get('layer_type') == 'uv_decal'
    }
    deco_count = min(30, max(len(fabric_ids), len(uv_ids), len(deco_records)))
    decoration_cost = deco_count * 150
    unit_price = round(base_price + material_cost + sole_cost + decoration_cost, 2)
    # Optional Painting Studio metadata & preview validation
    import re as _re
    raw_paint_id = str(data.get('paint_id') or '').strip()
    paint_id = raw_paint_id if _re.match(r'^[A-Za-z0-9_-]{3,80}$', raw_paint_id) else ''
    raw_preview_url = str(data.get('preview_url') or '').strip()
    if raw_preview_url.startswith('/static/uploads/painted_designs/') and '..' not in raw_preview_url:
        rel_preview = raw_preview_url[len('/static/'):].replace('/', os.sep)
        abs_preview = os.path.normpath(os.path.join(current_app.static_folder, rel_preview))
        static_root = os.path.normpath(current_app.static_folder)
        if abs_preview.startswith(static_root) and os.path.isfile(abs_preview):
            image_url = raw_preview_url
    try:
        painted_areas = max(0, min(50, int(data.get('painted_areas') or 0)))
    except (TypeError, ValueError):
        painted_areas = 0

    # Keep session cookie compact (<4KB) by omitting bulky fabric_json / raw deco payloads
    cart_item = {
        'shoe_id': shoe_id, 'shoe_name': shoe_name, 'image_url': image_url,
        'category': category, 'gender': gender,
        'base_price': base_price, 'material': material, 'sole': sole,
        'material_cost': material_cost, 'sole_cost': sole_cost,
        'deco_count': deco_count, 'decoration_cost': decoration_cost,
        'unit_price': unit_price, 'quantity': quantity,
        'checkout_price': unit_price * quantity, 'shoe_size_eu': eu_size,
        'design_name': str(data.get('design_name') or 'VAYELLE Custom Design')[:80],
        'component_colors': data.get('component_colors') or {},
    }
    if paint_id:
        cart_item['paint_id'] = paint_id
        cart_item['painted_areas'] = painted_areas
        cart_item['is_painted'] = True
    session['vayelle_cart_item'] = cart_item
    session['shoe_size_eu'] = selected_size['eu']
    session['shoe_size_uk'] = selected_size['uk']
    session['shoe_size_us_m'] = selected_size['us_m']
    session['shoe_size_us_w'] = selected_size['us_w']
    session['shoe_size_cm'] = selected_size['cm']
    session.modified = True
    return jsonify({
        'success': True,
        'message': 'Added to your VAYELLE cart.',
        'redirect': url_for('checkout.checkout'),
        'cart_item': {
            'shoe_name': shoe_name,
            'quantity': quantity,
            'size_eu': eu_size,
            'total': cart_item['checkout_price'],
        },
    })


@checkout_bp.route('/cart/update-qty', methods=['POST'])
def cart_update_qty():
    """Update quantity of the current session cart item."""
    cart_item = session.get('vayelle_cart_item')
    if not cart_item:
        return jsonify({'success': False, 'error': 'Cart is empty.'}), 404
    data = request.get_json(silent=True) or request.form
    try:
        current_qty = max(0, min(10, int(cart_item.get('quantity', 1))))
    except (TypeError, ValueError):
        current_qty = 1
    if 'quantity' in data and data.get('quantity') not in (None, ''):
        try:
            quantity = int(data.get('quantity'))
        except (TypeError, ValueError):
            quantity = current_qty
    elif 'delta' in data and data.get('delta') not in (None, ''):
        try:
            quantity = current_qty + int(data.get('delta'))
        except (TypeError, ValueError):
            quantity = current_qty
    else:
        quantity = current_qty
    quantity = max(0, min(10, quantity))
    try:
        unit_price = float(cart_item.get('unit_price', cart_item.get('base_price', 0)))
    except (TypeError, ValueError):
        unit_price = 0.0
    cart_item['quantity'] = quantity
    cart_item['checkout_price'] = round(unit_price * quantity, 2)
    session['vayelle_cart_item'] = cart_item
    session.modified = True
    return jsonify({
        'success': True,
        'quantity': quantity,
        'unit_price': unit_price,
        'checkout_price': cart_item['checkout_price'],
    })


@checkout_bp.route('/cart/remove', methods=['POST'])
def cart_remove():
    """Remove the current item from the session cart."""
    session.pop('vayelle_cart_item', None)
    session.modified = True
    return jsonify({'success': True, 'message': 'Item removed from cart.'})


@checkout_bp.route('/payment/initiate', methods=['POST'])
def payment_initiate():
    """
    Module 2 — Khairul Islam Bhuiya
    Initiates an SSLCommerz Sandbox payment session.
    Validates authoritative pricing, creates a PENDING order, calls Sandbox API, and redirects.
    """
    name = request.form.get('cus_name', '').strip()
    email = request.form.get('cus_email', '').strip()
    phone = request.form.get('cus_phone', '').strip()
    address = request.form.get('cus_address', '').strip()
    city = request.form.get('cus_city', 'Dhaka').strip() or 'Dhaka'
    shoe_name = request.form.get('shoe_name', 'Custom Shoe').strip()
    delivery = request.form.get('delivery_type', 'Standard').strip()
    payment_method = request.form.get('payment_method', 'sslcommerz_sandbox').strip().lower()

    if payment_method not in ('sslcommerz_sandbox', 'sslcommerz', ''):
        flash('Please select SSLCommerz Sandbox as the payment method.', 'error')
        return redirect(url_for('checkout.checkout'))

    postcode = request.form.get('ship_postcode', '').strip()
    if len(postcode) != 4 or not postcode.isascii() or not postcode.isdigit():
        flash('Enter the four-digit postcode for your delivery address.', 'error')
        return redirect(url_for('checkout.checkout'))

    if not all([name, email, phone, address]):
        flash('Please fill in all required shipping fields.', 'error')
        return redirect(url_for('checkout.checkout'))

    if '@' not in email or '.' not in email.split('@')[-1]:
        flash('Please enter a valid email address.', 'error')
        return redirect(url_for('checkout.checkout'))

    cart_item = session.get('vayelle_cart_item') or {}
    size = str(request.form.get('size_eu') or cart_item.get('shoe_size_eu') or session.get('shoe_size_eu', ''))
    fees = {'Standard': 0, 'Express': 150, 'Same Day': 300}
    if size not in {str(row['eu']) for row in SIZE_CHART} or delivery not in fees:
        flash('Choose a shoe size and delivery option.', 'error')
        return redirect(url_for('checkout.checkout'))

    if cart_item.get('shoe_name') == shoe_name:
        auth_base = _resolve_authoritative_cart_base_price(cart_item, shoe_name)
        if auth_base is None:
            flash('Please select a catalog shoe.', 'error')
            return redirect(url_for('checkout.checkout'))
        raw_sole = str(cart_item.get('sole') or 'flat').strip().lower()
        norm_sole = {'classic': 'flat', 'running': 'runner'}.get(raw_sole, raw_sole)
        ok, pricing, error = _resolve_material_and_sole_pricing(cart_item.get('material'), norm_sole)
        if not ok:
            flash(error[0], 'error')
            return redirect(url_for('checkout.checkout'))
        try:
            raw_cart_qty = int(cart_item.get('quantity', 1))
        except (TypeError, ValueError):
            raw_cart_qty = 1
        if raw_cart_qty <= 0:
            flash('Please set quantity to at least 1 before continuing to payment.', 'error')
            return redirect(url_for('checkout.checkout'))
        quantity = max(1, min(10, raw_cart_qty))
        try:
            deco_count = min(30, max(0, int(cart_item.get('deco_count', 0))))
        except (TypeError, ValueError):
            deco_count = 0
        decoration_cost = deco_count * 150
        subtotal = (auth_base + pricing['material_cost'] + pricing['sole_cost'] + decoration_cost) * quantity
        customization_copy = dict(cart_item)
        customization_copy['base_price'] = auth_base
        customization_copy['material_cost'] = pricing['material_cost']
        customization_copy['sole_cost'] = pricing['sole_cost']
        customization_copy['decoration_cost'] = decoration_cost
        customization_copy['quantity'] = quantity
        customization_copy['shoe_size_eu'] = int(size)
    else:
        customization_copy = {}
        quantity = 1
        try:
            shoes = app_db.get_shoes_collection()
            db_shoes = list(shoes.find()) if shoes is not None else []
        except Exception as exc:
            current_app.logger.warning('Payment catalog read failed: %s', exc)
            db_shoes = []
        catalog = _merge_catalog_products(db_shoes)
        product = next((item for item in catalog if item['shoe_name'] == shoe_name), None)
        if not product:
            product = next((item for item in catalog if (item.get('shoe_name') or '').strip().lower() == shoe_name.lower()), None)
        if not product:
            flash('Please select a catalog shoe.', 'error')
            return redirect(url_for('checkout.checkout'))
        subtotal = float(product['base_price'])

    amount = round(float(subtotal) + fees[delivery], 2)
    if amount <= 0:
        flash('Order total must be greater than zero.', 'error')
        return redirect(url_for('checkout.checkout'))

    creds = sandbox_gateway.get_credentials()
    store_id = creds['store_id']
    password = creds['store_passwd']
    if not store_id or not password:
        return render_template(
            'payment_fail.html',
            order={},
            outcome='failed',
            reason='Sandbox setup required. Configure SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASS with your free sandbox store credentials, then restart VAYELLE.',
        ), 503

    callback_token = _uuid.uuid4().hex
    tran_id = 'VAYELLE-' + _uuid.uuid4().hex[:12].upper()
    now = datetime.now(timezone.utc)

    session['pending_order'] = {
        'tran_id': tran_id,
        'order_id': tran_id,
        'name': name,
        'email': email,
        'phone': phone,
        'address': address,
        'ship_postcode': postcode,
        'city': city,
        'shoe_name': shoe_name,
        'delivery': delivery,
        'amount': amount,
        'currency': 'BDT',
        'size_eu': int(size),
        'quantity': quantity,
    }

    orders = app_db.get_orders_collection()
    if orders is None:
        return render_template(
            'payment_fail.html',
            order={},
            outcome='failed',
            reason='Order storage is unavailable. Please retry.',
        ), 503

    user = get_current_user() or {}
    customer_id = user.get('id', 'guest')
    order_doc = {
        '_id': tran_id,
        'order_id': tran_id,
        'tran_id': tran_id,
        'user_id': customer_id,
        'customer_id': customer_id,
        'name': name,
        'email': email,
        'phone': phone,
        'address': address,
        'ship_postcode': postcode,
        'city': city,
        'shoe_name': shoe_name,
        'delivery': delivery,
        'amount': amount,
        'currency': 'BDT',
        'size_eu': int(size),
        'quantity': quantity,
        'payment_method': 'SSLCommerz Sandbox',
        'payment_environment': 'sandbox',
        'status': 'PENDING',
        'payment_status': 'PENDING',
        'order_status': 'PENDING',
        'customization': customization_copy,
        'callback_token': callback_token,
        'created_at': now,
        'updated_at': now,
    }
    orders.insert_one(order_doc)

    base_url = os.getenv('PAYMENT_BASE_URL', request.host_url).rstrip('/')
    payload = {
        'store_id': store_id,
        'store_passwd': password,
        'total_amount': f'{amount:.2f}',
        'currency': 'BDT',
        'tran_id': tran_id,
        'success_url': base_url + url_for('checkout.payment_success'),
        'fail_url': base_url + url_for('checkout.payment_fail', token=callback_token),
        'cancel_url': base_url + url_for('checkout.payment_cancel', token=callback_token),
        'ipn_url': base_url + url_for('checkout.payment_ipn'),
        'cus_name': name,
        'cus_email': email,
        'cus_add1': address,
        'cus_city': city,
        'cus_country': 'Bangladesh',
        'cus_phone': phone,
        'num_of_item': quantity,
        'ship_name': name,
        'ship_add1': address,
        'ship_city': city,
        'ship_postcode': postcode,
        'cus_postcode': postcode,
        'ship_country': 'Bangladesh',
        'ship_phone': phone,
        'shipping_method': 'Courier',
        'product_name': shoe_name,
        'product_category': 'Footwear',
        'product_profile': 'physical-goods',
        'value_a': callback_token,
        'value_b': str(int(size)),
    }

    try:
        session_info = sandbox_gateway.start_session(payload)
        gateway_url = session_info['gateway_url']
        sessionkey = session_info.get('sessionkey', '')
        if sessionkey:
            orders.update_one(
                {'_id': tran_id},
                {'$set': {'sessionkey': sessionkey, 'updated_at': datetime.now(timezone.utc)}},
            )
    except (sandbox_gateway.requests.RequestException, ValueError) as exc:
        reason = str(exc) if isinstance(exc, sandbox_gateway.SessionError) else 'REQUEST: unable to start a sandbox session.'
        orders.update_one(
            {'_id': tran_id, 'status': 'PENDING'},
            {
                '$set': {
                    'status': 'INIT_FAILED',
                    'payment_status': 'INIT_FAILED',
                    'order_status': 'UNCONFIRMED',
                    'failure_reason': reason,
                    'updated_at': datetime.now(timezone.utc),
                }
            },
        )
        session.pop('pending_order', None)
        return render_template('payment_fail.html', order=order_doc, outcome='failed', reason=reason), 502

    return redirect(gateway_url, code=303)


@checkout_bp.post('/payment/ipn')
def payment_ipn():
    """SSLCommerz Instant Payment Notification (IPN) webhook endpoint."""
    orders = app_db.get_orders_collection()
    if orders is None:
        return jsonify({'success': False, 'error': 'Order storage unavailable.'}), 503

    tran_id = request.values.get('tran_id', '').strip()
    val_id = request.values.get('val_id', '').strip()
    ipn_status = request.values.get('status', '').strip().upper()

    if val_id and ipn_status in ('', 'VALID', 'VALIDATED'):
        order, _card, code, err = _verify_and_confirm_order(orders, tran_id, val_id)
        if err:
            return jsonify({'success': False, 'error': err}), code
        return jsonify({
            'success': True,
            'status': 'PAID',
            'order_status': 'CONFIRMED',
            'tran_id': order.get('tran_id', tran_id),
        }), 200

    if tran_id and ipn_status in ('FAILED', 'CANCELLED', 'EXPIRED', 'UNATTEMPTED'):
        order = orders.find_one({'_id': tran_id})
        if not order:
            return jsonify({'success': False, 'error': 'Unknown transaction.'}), 400
        if order.get('status') == 'PAID':
            return jsonify({
                'success': True,
                'status': 'ALREADY_PAID',
                'order_status': 'CONFIRMED',
                'tran_id': tran_id,
            }), 200

        creds = sandbox_gateway.get_credentials()
        token = (request.args.get('token') or request.values.get('value_a') or '').strip()
        token_ok = bool(token and order.get('callback_token') and token == order.get('callback_token'))
        sig_ok = sandbox_gateway.verify_ipn_hash(request.values, creds.get('store_passwd', ''))
        if not (sig_ok or token_ok):
            return jsonify({'success': False, 'error': 'Invalid IPN signature.'}), 400

        target_status = 'CANCELLED' if ipn_status == 'CANCELLED' else 'FAILED'
        reason_field = 'cancel_reason' if target_status == 'CANCELLED' else 'failure_reason'
        reason_text = request.values.get('error', '').strip() or f'Gateway reported {ipn_status.lower()} transaction.'
        orders.update_one(
            {'_id': tran_id, 'status': 'PENDING'},
            {
                '$set': {
                    'status': target_status,
                    'payment_status': target_status,
                    'order_status': 'UNCONFIRMED',
                    reason_field: reason_text,
                    'updated_at': datetime.now(timezone.utc),
                }
            },
        )
        return jsonify({
            'success': True,
            'status': target_status,
            'order_status': 'UNCONFIRMED',
            'tran_id': tran_id,
        }), 200

    return jsonify({'success': False, 'error': 'Invalid IPN payload.'}), 400


@checkout_bp.route('/payment/success', methods=['GET', 'POST'])
def payment_success():
    """SSLCommerz callback & PRG receipt view — verifies transaction server-side."""
    orders = app_db.get_orders_collection()
    if orders is None:
        return render_template('payment_fail.html', order={}, outcome='failed', reason='Order storage unavailable.'), 503

    tran_id = request.values.get('tran_id', '').strip()
    val_id = request.values.get('val_id', '').strip()
    token = request.args.get('token', '').strip()

    if request.method == 'GET' and tran_id and token and not val_id:
        order = orders.find_one({'_id': tran_id, 'callback_token': token})
        if (
            not order
            or order.get('demo_mode')
            or order.get('status') != 'PAID'
            or order.get('order_status', 'CONFIRMED') != 'CONFIRMED'
            or not order.get('val_id')
        ):
            return render_template(
                'payment_fail.html',
                order={},
                outcome='failed',
                reason='Payment could not be verified.',
            ), 400
        card = order.get('card') or order.get('payment_method') or 'Hosted payment'
        _sync_paid_session(order, card)
        return render_template(
            'payment_success.html',
            tran_id=order['tran_id'],
            val_id=order['val_id'],
            amount=order['amount'],
            card=card,
            order=order,
        )

    order, card, code, err = _verify_and_confirm_order(orders, tran_id, val_id)
    if err:
        return render_template('payment_fail.html', order={}, outcome='failed', reason=err), code

    if request.method == 'POST' and order.get('callback_token'):
        return redirect(
            url_for('checkout.payment_success', tran_id=tran_id, token=order['callback_token']),
            code=303,
        )

    _sync_paid_session(order, card)
    return render_template(
        'payment_success.html',
        tran_id=tran_id,
        val_id=val_id,
        amount=order['amount'],
        card=card,
        order=order,
    )


@checkout_bp.route('/payment/fail', methods=['GET', 'POST'])
def payment_fail():
    """SSLCommerz callback — payment failed."""
    default_reason = 'The transaction could not be completed.'
    state, order, token = _end_payment('FAILED', default_reason)
    if state == 'ALREADY_PAID' and order.get('tran_id') and token:
        return redirect(url_for('checkout.payment_success', tran_id=order['tran_id'], token=token), code=303)
    if request.method == 'POST' and order.get('tran_id') and token:
        return redirect(url_for('checkout.payment_fail', tran_id=order['tran_id'], token=token), code=303)
    reason = (
        request.values.get('error', '').strip()
        or (order.get('failure_reason') if isinstance(order, dict) else '')
        or default_reason
    )
    return render_template('payment_fail.html', order=order or {}, outcome='failed', reason=reason)


@checkout_bp.route('/payment/cancel', methods=['GET', 'POST'])
def payment_cancel():
    """SSLCommerz callback — payment cancelled."""
    default_reason = 'You cancelled the payment. Your order was not placed.'
    state, order, token = _end_payment('CANCELLED', default_reason)
    if state == 'ALREADY_PAID' and order.get('tran_id') and token:
        return redirect(url_for('checkout.payment_success', tran_id=order['tran_id'], token=token), code=303)
    if request.method == 'POST' and order.get('tran_id') and token:
        return redirect(url_for('checkout.payment_cancel', tran_id=order['tran_id'], token=token), code=303)
    reason = (
        request.values.get('error', '').strip()
        or (order.get('cancel_reason') if isinstance(order, dict) else '')
        or default_reason
    )
    return render_template('payment_fail.html', order=order or {}, outcome='cancelled', reason=reason)
