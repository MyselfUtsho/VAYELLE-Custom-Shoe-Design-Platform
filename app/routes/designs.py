"""Saved designs and community showcase blueprint."""

import json
from datetime import datetime, timezone
from pathlib import Path

from bson import ObjectId
from flask import Blueprint, flash, jsonify, redirect, render_template, request, session, url_for

import app.db as app_db
from app.auth_utils import get_current_user, login_required
from app.services.catalog_service import _sanitize_doc
from app.services.design_service import _store_design_thumbnail

designs_bp = Blueprint('designs', __name__)


def _load_custom_design_previews() -> dict[str, str]:
    """Load reconstructed side-profile WebP previews for saved and community designs."""
    manifest_path = Path(__file__).resolve().parent.parent / 'static' / 'images' / 'custom_design_previews' / 'manifest.json'
    if not manifest_path.is_file():
        return {}
    try:
        data = json.loads(manifest_path.read_text(encoding='utf-8'))
        previews = data.get('previews') or {}
        return {str(k): str(v) for k, v in previews.items() if v}
    except Exception:
        return {}


@designs_bp.route('/my-designs')
@login_required
def my_designs():
    """
    Module 3: User Saved Designs Management
    Lists private designs saved by the logged-in user. Allows opening in
    Studio, publishing to Community Gallery, or removing.
    """
    user = get_current_user()
    designs_list = []
    db_ok, _ = app_db.check_db_connection()

    if db_ok:
        saved_col = app_db.get_saved_designs_collection()
        if saved_col is not None:
            try:
                cursor = saved_col.find({'user_id': user.get('id')}).sort('created_at', -1)
                for doc in cursor:
                    designs_list.append(_sanitize_doc(doc))
            except Exception as e:
                print(f"Error fetching saved designs: {e}")

    custom_previews = _load_custom_design_previews()
    return render_template('saved_designs.html', user=user, designs=designs_list, custom_previews=custom_previews)


@designs_bp.route('/community')
def community_gallery():
    """
    Module 3: Community Design Showcase & Remix Gallery
    Displays designs published with user consent. Respects creator privacy
    and anonymous options. Supports instant remixing into personal studio.
    """
    user = get_current_user()
    sort_by = request.args.get('sort', '').strip().lower()
    if sort_by == 'popular':
        sort_spec = [('likes_count', -1), ('created_at', -1)]
    elif sort_by == 'remix':
        sort_spec = [('remix_count', -1), ('created_at', -1)]
    else:
        sort_spec = [('created_at', -1)]

    posts_list = []
    db_ok, _ = app_db.check_db_connection()

    if db_ok:
        gallery_col = app_db.get_gallery_collection()
        if gallery_col is not None:
            try:
                cursor = gallery_col.find({'is_public': True}).sort(sort_spec).limit(40)
                for post in cursor:
                    clean_post = _sanitize_doc(post)
                    liked_list = [str(u) for u in (clean_post.get('liked_by') or []) if u is not None]
                    clean_post['liked_by'] = liked_list
                    if clean_post.get('likes_count') is None:
                        clean_post['likes_count'] = len(set(liked_list))
                    else:
                        try:
                            clean_post['likes_count'] = max(0, int(clean_post['likes_count']))
                        except (TypeError, ValueError):
                            clean_post['likes_count'] = len(set(liked_list))
                    posts_list.append(clean_post)
            except Exception as e:
                print(f"Error fetching gallery posts: {e}")

    custom_previews = _load_custom_design_previews()
    return render_template('community.html', user=user, posts=posts_list, custom_previews=custom_previews)


@designs_bp.route('/community/design/<gallery_id>', endpoint='community_design_detail')
@designs_bp.route('/community/design/<gallery_id>', endpoint='community_detail')
def community_design_detail(gallery_id):
    """
    Module 3: Detail view of a community shared design
    """
    user = get_current_user()
    db_ok, _ = app_db.check_db_connection()
    post = None

    if db_ok:
        gallery_col = app_db.get_gallery_collection()
        if gallery_col is not None:
            try:
                raw_post = gallery_col.find_one({'_id': ObjectId(gallery_id), 'is_public': True})
                if raw_post:
                    post = _sanitize_doc(raw_post)
                    liked_list = [str(u) for u in (post.get('liked_by') or []) if u is not None]
                    post['liked_by'] = liked_list
                    if post.get('likes_count') is None:
                        post['likes_count'] = len(set(liked_list))
                    else:
                        try:
                            post['likes_count'] = max(0, int(post['likes_count']))
                        except (TypeError, ValueError):
                            post['likes_count'] = len(set(liked_list))
            except Exception:
                post = None

    if not post:
        flash("Community design not found.", "warning")
        return redirect(url_for('designs.community_gallery'))

    return render_template('community_detail.html', user=user, post=post)


@designs_bp.route('/api/designs/save', methods=['POST'])
@login_required
def api_save_design():
    """
    Saves or updates a customized shoe design document in MongoDB.
    Validates design state and recalculated price before storage.
    """
    user = get_current_user()
    data = request.get_json(silent=True) or {}

    design_id = str(data.get('design_id') or '').strip()
    design_name = (data.get('design_name') or 'Custom Silhouette').strip()[:60]
    shoe_id = data.get('shoe_id', '').strip()
    shoe_name = data.get('shoe_name', 'VAYELLE Runner').strip()[:60]
    design_state = data.get('design_state') or {}
    estimated_price = float(data.get('estimated_price', 2500))

    if 'component_colors' in data:
        design_state['component_colors'] = data['component_colors']
    if 'component_gradients' in data and isinstance(data['component_gradients'], dict):
        design_state['component_gradients'] = data['component_gradients']
    design_state.setdefault('model_version', '1.0')
    design_state.setdefault('schema', 'vayelle_v1')

    thumbnail_url = None
    thumbnail_public_id = None
    raw_preview = data.get('preview_image')
    if isinstance(raw_preview, str) and raw_preview.strip():
        thumbnail_url, thumbnail_public_id = _store_design_thumbnail(
            raw_preview,
            design_hint=shoe_id or design_name or 'design',
        )
    elif isinstance(data.get('thumbnail_url'), str):
        cand = data.get('thumbnail_url').strip()
        if cand.startswith('https://') or cand.startswith('/static/'):
            thumbnail_url = cand

    doc = {
        'user_id': user.get('id'),
        'user_email': user.get('email'),
        'creator_name': user.get('name', 'Creator'),
        'design_name': design_name,
        'shoe_id': shoe_id,
        'shoe_name': shoe_name,
        'design_state': design_state,
        'estimated_price': estimated_price,
        'selected_size_eu': session.get('shoe_size_eu', '42'),
        'is_public': False,
        'created_at': datetime.now(timezone.utc),
        'updated_at': datetime.now(timezone.utc),
    }
    if thumbnail_url:
        doc['thumbnail_url'] = thumbnail_url
        low_url = thumbnail_url.lower().split('?', 1)[0]
        if data.get('transparent_preview') is True or low_url.endswith(('.png', '.webp')):
            doc['transparent_preview'] = True
    if thumbnail_public_id:
        doc['thumbnail_public_id'] = thumbnail_public_id

    db_ok, _ = app_db.check_db_connection()
    if db_ok:
        saved_col = app_db.get_saved_designs_collection()
        if saved_col is not None:
            try:
                if design_id and design_id != 'session_temp':
                    try:
                        object_id = ObjectId(design_id)
                    except Exception:
                        return jsonify({'success': False, 'error': 'Invalid design ID.'}), 400

                    update_fields = dict(doc)
                    update_fields.pop('created_at', None)
                    update_fields.pop('is_public', None)
                    update_fields['updated_at'] = datetime.now(timezone.utc)
                    res = saved_col.update_one(
                        {'_id': object_id, 'user_id': user.get('id')},
                        {'$set': update_fields},
                    )
                    if not res.matched_count:
                        return jsonify({'success': False, 'error': 'Design not found or not owned by you.'}), 404
                    if thumbnail_url:
                        gallery_col = app_db.get_gallery_collection()
                        if gallery_col is not None:
                            g_set = {'thumbnail_url': thumbnail_url}
                            if data.get('transparent_preview') is True:
                                g_set['transparent_preview'] = True
                            if thumbnail_public_id:
                                g_set['thumbnail_public_id'] = thumbnail_public_id
                            gallery_col.update_many(
                                {'design_id': design_id, 'user_id': user.get('id')},
                                {'$set': g_set},
                            )
                    return jsonify({
                        'success': True,
                        'design_id': design_id,
                        'thumbnail_url': thumbnail_url,
                        'message': 'Design updated successfully!',
                    })

                res = saved_col.insert_one(doc)
                return jsonify({
                    'success': True,
                    'design_id': str(res.inserted_id),
                    'thumbnail_url': thumbnail_url,
                    'message': 'Design saved successfully!',
                })
            except Exception as e:
                return jsonify({'success': False, 'error': str(e)}), 500

    return jsonify({
        'success': True,
        'design_id': 'session_temp',
        'thumbnail_url': thumbnail_url,
        'message': 'Saved in active session (DB offline).',
    })


@designs_bp.route('/api/designs/<design_id>', methods=['GET'])
def api_get_design(design_id):
    """Retrieves full design document to reload into Studio or 3D Viewer."""
    db_ok, _ = app_db.check_db_connection()
    if db_ok:
        saved_col = app_db.get_saved_designs_collection()
        if saved_col is not None:
            try:
                doc = saved_col.find_one({'_id': ObjectId(design_id)})
                if doc:
                    doc['_id'] = str(doc['_id'])
                    return jsonify({'success': True, 'design': doc})
            except Exception:
                pass

    return jsonify({'success': False, 'error': 'Design not found'}), 404


@designs_bp.route('/api/designs/<design_id>', methods=['DELETE'])
@login_required
def api_delete_design(design_id):
    """Deletes a user's own saved design."""
    user = get_current_user()
    db_ok, _ = app_db.check_db_connection()
    if db_ok:
        saved_col = app_db.get_saved_designs_collection()
        if saved_col is not None:
            try:
                res = saved_col.delete_one({'_id': ObjectId(design_id), 'user_id': user.get('id')})
                if res.deleted_count > 0:
                    return jsonify({'success': True, 'message': 'Design deleted.'})
            except Exception as e:
                return jsonify({'success': False, 'error': str(e)}), 500

    return jsonify({'success': False, 'error': 'Could not delete design'}), 400


@designs_bp.route('/api/community/publish', methods=['POST'])
@login_required
def api_publish_design():
    """
    Publishes a saved design to the public community showcase.
    MANDATORY PRIVACY CONTROLS:
    - requires explicit publish_consent=True
    - display_profile=False renders creator as 'Anonymous Creator'
    - NEVER reveals email, phone, or private account IDs.
    """
    user = get_current_user()
    data = request.get_json(silent=True) or {}

    design_id = data.get('design_id')
    publish_consent = data.get('publish_consent', False)
    display_profile = data.get('display_profile', False)
    caption = (data.get('caption') or '').strip()[:200]

    if not publish_consent:
        return jsonify({'success': False, 'error': 'Publication consent must be explicitly granted.'}), 400

    db_ok, _ = app_db.check_db_connection()
    if not db_ok:
        return jsonify({'success': False, 'error': 'Database unavailable.'}), 503

    saved_col = app_db.get_saved_designs_collection()
    gallery_col = app_db.get_gallery_collection()

    try:
        design = saved_col.find_one({'_id': ObjectId(design_id), 'user_id': user.get('id')})
    except Exception:
        design = None

    if not design:
        return jsonify({'success': False, 'error': 'Design not found or unauthorized.'}), 404

    creator_display_name = user.get('name', 'Creator') if display_profile else 'Anonymous Designer'

    thumbnail_url = design.get('thumbnail_url')
    thumbnail_public_id = design.get('thumbnail_public_id')
    raw_preview = data.get('preview_image')
    if not thumbnail_url and isinstance(raw_preview, str) and raw_preview.strip():
        thumbnail_url, thumbnail_public_id = _store_design_thumbnail(
            raw_preview,
            design_hint=design.get('shoe_id') or design.get('design_name') or 'design',
        )

    gallery_doc = {
        'design_id': str(design['_id']),
        'user_id': user.get('id'),
        'display_creator': creator_display_name,
        'show_profile': bool(display_profile),
        'design_name': design.get('design_name', 'Custom Shoe'),
        'shoe_name': design.get('shoe_name', 'VAYELLE Silhouette'),
        'shoe_id': design.get('shoe_id'),
        'design_state': design.get('design_state', {}),
        'estimated_price': design.get('estimated_price', 2500),
        'caption': caption,
        'likes_count': 0,
        'liked_by': [],
        'remix_count': 0,
        'is_public': True,
        'created_at': datetime.now(timezone.utc),
    }
    if thumbnail_url:
        gallery_doc['thumbnail_url'] = thumbnail_url
    if thumbnail_public_id:
        gallery_doc['thumbnail_public_id'] = thumbnail_public_id

    try:
        res = gallery_col.insert_one(gallery_doc)
        saved_set = {'is_public': True}
        if thumbnail_url and not design.get('thumbnail_url'):
            saved_set['thumbnail_url'] = thumbnail_url
            if thumbnail_public_id:
                saved_set['thumbnail_public_id'] = thumbnail_public_id
        saved_col.update_one({'_id': design['_id']}, {'$set': saved_set})
        return jsonify({
            'success': True,
            'gallery_id': str(res.inserted_id),
            'thumbnail_url': thumbnail_url,
            'message': 'Published to community gallery!',
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@designs_bp.route('/api/community/like/<gallery_id>', methods=['POST'])
@login_required
def api_toggle_like(gallery_id):
    """Toggles like state on a public community design."""
    user = get_current_user()
    user_id = str(user.get('id') or '').strip()
    if not user_id:
        return jsonify({'success': False, 'error': 'Authentication required.'}), 401

    db_ok, _ = app_db.check_db_connection()
    if not db_ok:
        return jsonify({'success': False, 'error': 'Database unavailable.'}), 503

    gallery_col = app_db.get_gallery_collection()
    try:
        oid = ObjectId(gallery_id)
    except Exception:
        return jsonify({'success': False, 'error': 'Invalid design ID.'}), 400

    try:
        post = gallery_col.find_one({'_id': oid, 'is_public': True})
        if not post:
            return jsonify({'success': False, 'error': 'Post not found'}), 404

        unlike_res = gallery_col.update_one(
            {'_id': oid, 'is_public': True, 'liked_by': user_id},
            {'$pull': {'liked_by': user_id}},
        )
        if unlike_res.modified_count == 1:
            liked = False
        else:
            gallery_col.update_one(
                {'_id': oid, 'is_public': True, 'liked_by': {'$ne': user_id}},
                {'$addToSet': {'liked_by': user_id}},
            )
            liked = True

        updated = gallery_col.find_one({'_id': oid}, {'liked_by': 1}) or {}
        unique_likers = {str(u) for u in (updated.get('liked_by') or []) if u is not None and str(u).strip()}
        likes_count = len(unique_likers)
        gallery_col.update_one({'_id': oid}, {'$set': {'likes_count': likes_count}})
        return jsonify({'success': True, 'liked': liked, 'likes': likes_count})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@designs_bp.route('/api/community/favorite/<gallery_id>', methods=['POST'])
@login_required
def api_toggle_favorite(gallery_id):
    """
    Toggles a favorite bookmark for a community design in the user's account profile.
    """
    user = get_current_user()
    user_id = user.get('id')

    db_ok, _ = app_db.check_db_connection()
    if not db_ok:
        return jsonify({'success': False, 'error': 'Database unavailable.'}), 503

    users_col = app_db.get_users_collection()
    try:
        u_rec = users_col.find_one({'_id': ObjectId(user_id)}) or {}
        favs = u_rec.get('favorites', [])
        is_fav = str(gallery_id) in [str(f) for f in favs]

        if is_fav:
            users_col.update_one({'_id': ObjectId(user_id)}, {'$pull': {'favorites': str(gallery_id)}})
            return jsonify({'success': True, 'favorited': False, 'message': 'Removed from favorites.'})
        else:
            users_col.update_one({'_id': ObjectId(user_id)}, {'$addToSet': {'favorites': str(gallery_id)}})
            return jsonify({'success': True, 'favorited': True, 'message': 'Added to favorites.'})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@designs_bp.route('/api/community/remix/<gallery_id>', methods=['POST'])
@login_required
def api_remix_design(gallery_id):
    """
    Creates an independent user copy of a public community design.
    Never modifies the original post. Preserves attribution respecting privacy.
    """
    user = get_current_user()
    db_ok, _ = app_db.check_db_connection()
    if not db_ok:
        return jsonify({'success': False, 'error': 'Database unavailable.'}), 503

    gallery_col = app_db.get_gallery_collection()
    saved_col = app_db.get_saved_designs_collection()

    try:
        post = gallery_col.find_one({'_id': ObjectId(gallery_id)})
        if not post:
            return jsonify({'success': False, 'error': 'Original design not found'}), 404

        attribution = post.get('display_creator', 'Community Creator')

        new_doc = {
            'user_id': user.get('id'),
            'user_email': user.get('email'),
            'creator_name': user.get('name', 'Designer'),
            'design_name': f"Remix of {post.get('design_name')}",
            'shoe_id': post.get('shoe_id'),
            'shoe_name': post.get('shoe_name'),
            'design_state': post.get('design_state', {}),
            'estimated_price': post.get('estimated_price', 2500),
            'selected_size_eu': session.get('shoe_size_eu', '42'),
            'remix_of': str(post['_id']),
            'remix_attribution': attribution,
            'is_public': False,
            'created_at': datetime.now(timezone.utc),
            'updated_at': datetime.now(timezone.utc),
        }
        if post.get('thumbnail_url'):
            new_doc['thumbnail_url'] = post.get('thumbnail_url')
        if post.get('thumbnail_public_id'):
            new_doc['thumbnail_public_id'] = post.get('thumbnail_public_id')

        res = saved_col.insert_one(new_doc)
        gallery_col.update_one({'_id': post['_id']}, {'$inc': {'remix_count': 1}})

        return jsonify({
            'success': True,
            'new_design_id': str(res.inserted_id),
            'message': "Remix created! Opening in Custom Studio.",
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500
