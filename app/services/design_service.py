"""Design thumbnail storage helper extracted from app/routes/main.py."""

import base64
import io
import math
import os
import uuid

from flask import current_app, url_for
from PIL import Image

import app.cloudinary_service as cloudinary_service


def _ensure_transparent_cutout(image_bytes: bytes) -> tuple[bytes, bool]:
    """Ensure saved design thumbnails are transparent PNGs seated cleanly for the showroom shelf.

    - Already-transparent PNG/WebP images are preserved untouched.
    - Opaque images (JPEG or white-BG PNG) with a flat uniform light backdrop at the corners
      have that backdrop removed with a strict edge-locked flood-fill and are tightly cropped
      onto a transparent 800x520 PNG canvas.
    """
    try:
        im = Image.open(io.BytesIO(image_bytes)).convert('RGBA')
    except Exception:
        return image_bytes, False

    w, h = im.size
    if w < 16 or h < 16:
        return image_bytes, False

    px = im.load()
    corners = [(2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3)]
    transparent_corners = sum(1 for x, y in corners if px[x, y][3] < 200)
    if transparent_corners >= 2:
        # Already a transparent cutout — leave pixels 100% untouched
        return image_bytes, True

    # Check if corners form a uniform light/neutral studio background
    bg_samples = [px[x, y] for x, y in corners]
    br = sum(c[0] for c in bg_samples) / 4.0
    bg = sum(c[1] for c in bg_samples) / 4.0
    bb = sum(c[2] for c in bg_samples) / 4.0
    lum = 0.2126 * br + 0.7152 * bg + 0.0722 * bb
    if lum < 210:
        return image_bytes, False
    for c in bg_samples:
        if math.sqrt((c[0] - br) ** 2 + (c[1] - bg) ** 2 + (c[2] - bb) ** 2) > 16:
            return image_bytes, False

    # Edge-locked flood-fill from borders with tight flat-backdrop tolerance
    hard_tol_sq = 12 * 12
    soft_tol_sq = 24 * 24
    edge_step_sq = 12 * 12
    visited = bytearray(w * h)
    stack = []

    def push_border(x: int, y: int) -> None:
        pos = y * w + x
        if visited[pos]:
            return
        r, g, b, _a = px[x, y]
        if (r - br) ** 2 + (g - bg) ** 2 + (b - bb) ** 2 <= soft_tol_sq:
            visited[pos] = 1
            stack.append((x, y))

    for x in range(w):
        push_border(x, 0)
        push_border(x, h - 1)
    for y in range(h):
        push_border(0, y)
        push_border(w - 1, y)

    while stack:
        cx, cy = stack.pop()
        cr, cg, cb, ca = px[cx, cy]
        dsq = (cr - br) ** 2 + (cg - bg) ** 2 + (cb - bb) ** 2
        if dsq <= hard_tol_sq:
            px[cx, cy] = (cr, cg, cb, 0)
        else:
            d = math.sqrt(dsq)
            a_frac = max(0.0, min(1.0, (d - 12.0) / 12.0))
            px[cx, cy] = (cr, cg, cb, int(round(ca * a_frac)))
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                npos = ny * w + nx
                if visited[npos]:
                    continue
                nr, ng, nb, _na = px[nx, ny]
                if (nr - br) ** 2 + (ng - bg) ** 2 + (nb - bb) ** 2 > soft_tol_sq:
                    continue
                if (nr - cr) ** 2 + (ng - cg) ** 2 + (nb - cb) ** 2 > edge_step_sq:
                    continue
                visited[npos] = 1
                stack.append((nx, ny))

    bbox = im.split()[3].point(lambda a: 255 if a > 24 else 0).getbbox()
    if not bbox:
        return image_bytes, False

    cropped = im.crop(bbox)
    out = Image.new('RGBA', (800, 520), (0, 0, 0, 0))
    ratio = min(700.0 / max(1, cropped.width), 420.0 / max(1, cropped.height))
    nw = max(1, int(round(cropped.width * ratio)))
    nh = max(1, int(round(cropped.height * ratio)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    dx = (800 - nw) // 2
    dy = 506 - nh
    out.paste(resized, (dx, max(8, dy)), resized)

    buf = io.BytesIO()
    out.save(buf, format='PNG', optimize=True)
    return buf.getvalue(), True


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

    processed_bytes, made_transparent = _ensure_transparent_cutout(image_bytes)
    if made_transparent and processed_bytes is not image_bytes:
        image_bytes = processed_bytes
        fmt = 'png'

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
