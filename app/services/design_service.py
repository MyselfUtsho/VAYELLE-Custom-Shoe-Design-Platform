"""Design thumbnail storage helper extracted from app/routes/main.py."""

import base64
import os
import uuid

from flask import current_app, url_for

import app.cloudinary_service as cloudinary_service


def _store_design_thumbnail(data_url, design_hint='design'):
    """
    Validate and persist a base64 custom design thumbnail (Cloudinary first,
    local static/uploads/design_thumbnails fallback). Returns (url, public_id).
    """
    if not data_url or not isinstance(data_url, str):
        return None, None
    raw = data_url.strip()
    if not raw.startswith('data:image/') or ';base64,' not in raw:
        return None, None

    _, b64_payload = raw.split(';base64,', 1)
    try:
        image_bytes = base64.b64decode(b64_payload, validate=True)
    except Exception:
        return None, None

    if not image_bytes or len(image_bytes) > 5 * 1024 * 1024:
        return None, None

    fmt = cloudinary_service.detect_image_format(image_bytes)
    if not fmt:
        return None, None

    if cloudinary_service.is_cloudinary_configured():
        meta, err = cloudinary_service.upload_design_thumbnail(image_bytes, design_hint=design_hint)
        if meta and meta.get('secure_url'):
            return meta['secure_url'], meta.get('public_id')
        current_app.logger.warning('Design thumbnail Cloudinary upload skipped: %s', err)

    thumb_dir = os.path.join(current_app.static_folder, 'uploads', 'design_thumbnails')
    os.makedirs(thumb_dir, exist_ok=True)
    fname = f"design_{uuid.uuid4().hex}.{fmt}"
    with open(os.path.join(thumb_dir, fname), 'wb') as fh:
        fh.write(image_bytes)
    return url_for('static', filename=f'uploads/design_thumbnails/{fname}'), None
