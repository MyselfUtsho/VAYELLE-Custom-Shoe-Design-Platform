"""User account profile and order history blueprint."""

from bson import ObjectId
from flask import Blueprint, flash, redirect, render_template, request, session, url_for

import app.db as app_db
from app.auth_utils import get_current_user, login_required
from app.services.catalog_service import _sanitize_doc
from app.size_chart import SIZE_CHART

account_bp = Blueprint('account', __name__)


@account_bp.route('/profile')
@login_required
def profile():
    """
    User Account Profile & Settings
    Manages preferred shoe sizes, favorite styling directions, and saved address.
    """
    user = get_current_user()
    db_ok, _ = app_db.check_db_connection()
    user_record = {}

    if db_ok:
        users_col = app_db.get_users_collection()
        if users_col is not None:
            try:
                user_record = users_col.find_one({'_id': ObjectId(user.get('id'))}) or {}
            except Exception:
                user_record = {}

    return render_template('profile.html', user=user, user_record=user_record, size_chart=SIZE_CHART)


@account_bp.route('/profile/update', methods=['POST'])
@login_required
def profile_update():
    """Updates user profile settings in MongoDB."""
    user = get_current_user()
    name = request.form.get('name', '').strip()
    preferred_size = request.form.get('preferred_size', '').strip()
    style_pref = request.form.get('style_pref', '').strip()
    if preferred_size and preferred_size not in {str(row['eu']) for row in SIZE_CHART}:
        flash('Choose a size from the EU size chart.', 'error')
        return redirect(url_for('account.profile'))

    db_ok, _ = app_db.check_db_connection()
    if db_ok:
        users_col = app_db.get_users_collection()
        if users_col is not None:
            try:
                update_fields = {}
                if name:
                    update_fields['name'] = name
                    session['user_name'] = name
                if preferred_size:
                    update_fields['preferred_size'] = preferred_size
                    session['shoe_size_eu'] = preferred_size
                if style_pref:
                    update_fields['style_pref'] = style_pref

                users_col.update_one(
                    {'_id': ObjectId(user.get('id'))},
                    {'$set': update_fields}
                )
                flash("Profile updated successfully!", "success")
            except Exception as e:
                flash(f"Could not update profile: {e}", "error")

    return redirect(url_for('account.profile'))


@account_bp.route('/order-history')
@login_required
def order_history():
    """
    User Order History & Status
    Displays simulated sandbox transactions and order tracking.
    """
    user = get_current_user()
    orders_list = []
    db_ok, _ = app_db.check_db_connection()

    if db_ok:
        orders_col = app_db.get_orders_collection()
        if orders_col is not None:
            try:
                cursor = orders_col.find({'user_id': user.get('id')}).sort('created_at', -1)
                for ord_doc in cursor:
                    orders_list.append(_sanitize_doc(ord_doc))
            except Exception:
                pass

    session_orders = session.get('order_history', [])
    if not orders_list and session_orders:
        orders_list = session_orders

    return render_template('order_history.html', user=user, orders=orders_list)
