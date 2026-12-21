"""Generate consistent side-profile studio WebP previews for image-only regular shoes.

Uses the project's existing configured GEMINI_API_KEY and Gemini image-generation
models (`gemini-2.5-flash-image` / `gemini-3.1-flash-image`) with the actual product
image as reference, preserving design, colors, materials, stitching, and outsole while
standardizing to a toe-left side-profile resting flush on a transparent 800x520 canvas.

IMPORTANT:
- Only targets regular products WITHOUT a GLB 3D model.
- Saves new assets as `app/static/images/showroom_previews/img2d_<product_id>.webp`
  and never modifies original `image_url` assets or labels them 3D customizable.

Usage:
  py -3.13 scripts/generate_image_only_showroom_previews.py --only 6af837334378c78b8fe80555
  py -3.13 scripts/generate_image_only_showroom_previews.py --all
"""

from __future__ import annotations

import argparse
import base64
from collections import deque
import io
import json
import os
import sys
from pathlib import Path

import requests
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

APP_DIR = ROOT / 'app'
OUT_DIR = APP_DIR / 'static' / 'images' / 'showroom_previews'
MANIFEST_PATH = OUT_DIR / 'manifest.json'

GEMINI_IMAGE_MODELS = (
    'gemini-2.5-flash-image',
    'gemini-3.1-flash-image',
)


def _detect_mime(raw: bytes) -> str:
    if raw[:8] == b'\x89PNG\r\n\x1a\n':
        return 'image/png'
    if raw[:4] == b'RIFF' and raw[8:12] == b'WEBP':
        return 'image/webp'
    return 'image/jpeg'


def remove_studio_backdrop_adaptive(img: Image.Image) -> Image.Image | None:
    """Border-adaptive conservative studio background removal.

    Starts from perimeter pixels near the median border RGB color, stopping whenever
    color distance or local edge difference exceeds conservative thresholds. Returns None
    if segmentation eats too much (< 8%) or removes too little (> 80%).
    """
    rgba = img.convert('RGBA')
    w, h = rgba.size
    px = rgba.load()

    # Sample border pixels along top, left, right edges (exclude bottom shadow if slightly darker)
    border_samples = []
    for x in range(0, w, max(1, w // 24)):
        border_samples.append(px[x, 0][:3])
        border_samples.append(px[x, h - 1][:3])
    for y in range(0, h, max(1, h // 24)):
        border_samples.append(px[0, y][:3])
        border_samples.append(px[w - 1, y][:3])

    rs = sorted(c[0] for c in border_samples)
    gs = sorted(c[1] for c in border_samples)
    bs = sorted(c[2] for c in border_samples)
    mid = len(rs) // 2
    bg_r, bg_g, bg_b = rs[mid], gs[mid], bs[mid]

    # Reject dark/busy backgrounds that aren't bright uniform studio backdrops
    if min(bg_r, bg_g, bg_b) < 150:
        return None

    # Allow slightly higher tolerance only if the entire perimeter is bright neutral grey/white
    bg_sat = max(bg_r, bg_g, bg_b) - min(bg_r, bg_g, bg_b)
    thresh_sq = (36 if bg_sat <= 18 else 26) ** 2

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def is_bg_pixel(x: int, y: int) -> bool:
        r, g, b, a = px[x, y]
        if a < 20:
            return True
        dr = r - bg_r
        dg = g - bg_g
        db = b - bg_b
        # Also allow slightly shadowed neutral floor pixels near the bottom edge
        if (dr * dr + dg * dg + db * db) <= thresh_sq:
            return True
        # Handle slight vignette along uniform grey studio backdrops (R≈G≈B and >=155)
        if abs(r - g) <= 10 and abs(g - b) <= 10 and r >= 158 and abs(r - bg_r) <= 44:
            return True
        return False

    for x in range(w):
        for y in (0, h - 1):
            if is_bg_pixel(x, y):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg_pixel(x, y):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    removed = 0
    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        removed += 1
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and is_bg_pixel(nx, ny):
                    visited[idx] = 1
                    q.append((nx, ny))

    retained_frac = 1.0 - (removed / max(1, w * h))
    if retained_frac < 0.08 or retained_frac > 0.80:
        return None

    r_ch, g_ch, b_ch, a_ch = rgba.split()
    soft_a = a_ch.filter(ImageFilter.GaussianBlur(radius=0.6))
    merged_a = Image.composite(a_ch, soft_a, a_ch.point(lambda v: 255 if v >= 245 else 0))
    return Image.merge('RGBA', (r_ch, g_ch, b_ch, merged_a))


def remove_white_backdrop(img: Image.Image) -> Image.Image:
    """Flood-fill remove studio white/off-white background from corners, keeping white shoe leather intact."""
    rgba = img.convert('RGBA')
    w, h = rgba.size
    px = rgba.load()

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def is_bg_pixel(x: int, y: int) -> bool:
        r, g, b, a = px[x, y]
        if a < 20:
            return True
        max_c = max(r, g, b)
        min_c = min(r, g, b)
        # Bright low-saturation studio background or soft light grey floor near edge
        return max_c >= 232 and (max_c - min_c) <= 22

    # Seed from entire perimeter border
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_pixel(x, y):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg_pixel(x, y):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and is_bg_pixel(nx, ny):
                    visited[idx] = 1
                    q.append((nx, ny))

    # Feather the 1px outer silhouette border slightly for clean placement on dark wall
    r_ch, g_ch, b_ch, a_ch = rgba.split()
    soft_a = a_ch.filter(ImageFilter.GaussianBlur(radius=0.6))
    # Keep solid interior untouched
    merged_a = Image.composite(a_ch, soft_a, a_ch.point(lambda v: 255 if v >= 245 else 0))
    return Image.merge('RGBA', (r_ch, g_ch, b_ch, merged_a))


def save_showroom_webp(img: Image.Image, out_file: Path) -> None:
    """Crop, proportionally scale, and align solid outsole flush to y=506 on 800x520 WebP."""
    bbox = img.getbbox()
    canvas_out = Image.new('RGBA', (800, 520), (0, 0, 0, 0))
    if bbox:
        cropped = img.crop(bbox)
        max_w, max_h = 700, 420
        cw, ch = cropped.size
        ratio = min(max_w / max(cw, 1), max_h / max(ch, 1))
        nw = max(1, int(round(cw * ratio)))
        nh = max(1, int(round(ch * ratio)))
        resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

        alpha_arr = resized.split()[3]
        solid_rows = [
            r_idx for r_idx in range(nh)
            if max(alpha_arr.crop((0, r_idx, nw, r_idx + 1)).getdata()) >= 170
        ]
        sole_y = solid_rows[-1] if solid_rows else nh - 4
        paste_x = (800 - nw) // 2
        paste_y = max(4, min(516 - nh, 506 - sole_y))
        canvas_out.paste(resized, (paste_x, paste_y), resized)

    canvas_out.save(out_file, 'WEBP', quality=92, method=4)


def collect_image_only_products(only_ids: set[str] | None = None) -> list[dict]:
    """Return regular image-only catalog products that lack a GLB model."""
    from app import create_app
    from app.catalog_utils import product_shoe_type
    from app.services.catalog_service import _merge_catalog_products
    import app.db as app_db

    app = create_app()
    with app.app_context():
        db_ok, _ = app_db.check_db_connection()
        db_shoes = []
        if db_ok:
            col = app_db.get_shoes_collection()
            if col is not None:
                db_shoes = list(col.find())
        all_prods = _merge_catalog_products(db_shoes)

    results = []
    for p in all_prods:
        pid = str(p.get('_id') or '')
        if not pid:
            continue
        if only_ids and pid not in only_ids:
            continue
        if product_shoe_type(p) == 'customizable' or p.get('studio_model_id') or p.get('model_url'):
            continue
        img_url = str(p.get('image_url') or p.get('cloudinary_url') or '').strip()
        if not img_url:
            continue
        results.append({
            'id': pid,
            'name': p.get('shoe_name') or p.get('name') or 'VAYELLE Shoe',
            'category': p.get('category') or 'Footwear',
            'image_url': img_url,
        })
    return results


def generate_side_profile_from_reference(api_key: str, prod: dict) -> bytes | None:
    """Call Gemini image generation using the actual product image as visual reference."""
    img_resp = requests.get(prod['image_url'], timeout=25)
    img_resp.raise_for_status()
    ref_bytes = img_resp.content
    ref_mime = _detect_mime(ref_bytes)
    ref_b64 = base64.b64encode(ref_bytes).decode('ascii')

    prompt = (
        f"Studio footwear product photograph of the EXACT shoe shown in the reference image "
        f"({prod['name']}, {prod['category']}). Preserve the exact same shoe design, silhouette, "
        f"upper panels, stitching, laces/straps, colors, materials, textures, branding details, and sole. "
        f"Do NOT redesign, invent, or substitute a different shoe. "
        f"Reposition the single shoe (only 1 shoe, not a pair) into a clean horizontal lateral SIDE-PROFILE view "
        f"at eye level, with the TOE pointing strictly LEFT and the HEEL pointing strictly RIGHT, resting flat "
        f"and level along a clean horizon. Use crisp neutral softbox studio lighting with a solid uniform "
        f"pure white (#FFFFFF) background. No shelf, no pedestal, no text, no watermark, no props."
    )

    payload = {
        'contents': [{
            'parts': [
                {'inline_data': {'mime_type': ref_mime, 'data': ref_b64}},
                {'text': prompt},
            ]
        }],
        'generationConfig': {
            'responseModalities': ['IMAGE'],
        },
    }

    last_err = ''
    for model in GEMINI_IMAGE_MODELS:
        endpoint = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
        resp = requests.post(endpoint, params={'key': api_key}, json=payload, timeout=90)
        if not resp.ok:
            last_err = f'{model} HTTP {resp.status_code}: {resp.text[:220]}'
            continue
        data = resp.json()
        for cand in data.get('candidates') or []:
            parts = ((cand.get('content') or {}).get('parts')) or []
            for part in parts:
                inline = part.get('inlineData') or part.get('inline_data')
                if inline and inline.get('data'):
                    return base64.b64decode(inline['data'])
        last_err = f'{model} returned no inline image part'
    print(f"  [WARN] Gemini failed for {prod['id']} ({prod['name']}): {last_err}")
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description='Generate side-profile or studio cutout previews for image-only shoes.')
    parser.add_argument('--only', default='', help='Comma-separated product IDs')
    parser.add_argument('--all', action='store_true', help='Process all matching image-only shoes')
    parser.add_argument('--local-cutout', action='store_true', help='Use conservative local studio background removal instead of Gemini when API quota is exhausted')
    args = parser.parse_args()

    api_key = ''
    if not args.local_cutout:
        from config import Config
        api_key = (os.getenv('GEMINI_API_KEY') or getattr(Config, 'GEMINI_API_KEY', '') or '').strip()
        if not api_key:
            print('GEMINI_API_KEY is not configured. Skipping Gemini generation.')
            return 1

    only_ids = {s.strip() for s in args.only.split(',') if s.strip()} if args.only else None
    targets = collect_image_only_products(only_ids=only_ids)
    if not targets:
        print('No matching image-only products found.')
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    existing: dict = {}
    if MANIFEST_PATH.is_file():
        try:
            existing = json.loads(MANIFEST_PATH.read_text(encoding='utf-8'))
        except Exception:
            existing = {}

    img_only_previews: dict[str, str] = dict(existing.get('image_only_previews') or {})
    previews: dict[str, str] = dict(existing.get('previews') or {})
    source_types: dict[str, str] = dict(existing.get('source_types') or {})

    generated = 0
    failed = 0
    for prod in targets:
        pid = prod['id']
        out_path = OUT_DIR / f'img2d_{pid}.webp'
        if args.local_cutout:
            print(f"Creating local 2D studio cutout for {pid} ({prod['name']})...")
            try:
                resp = requests.get(prod['image_url'], timeout=25)
                resp.raise_for_status()
                pil_img = Image.open(io.BytesIO(resp.content))
                transparent = remove_studio_backdrop_adaptive(pil_img)
            except Exception as exc:
                print(f"  [WARN] Fetch/process failed for {pid}: {exc}")
                transparent = None
            if transparent is None:
                print(f"  [SKIP] Clean cutout threshold not met for {pid} ({prod['name']}); keeping original photo.")
                failed += 1
                continue
            save_showroom_webp(transparent, out_path)
            source_tag = 'local_2d_cutout'
        else:
            print(f"Generating Gemini side-profile for {pid} ({prod['name']})...")
            raw_img = generate_side_profile_from_reference(api_key, prod)
            if not raw_img:
                failed += 1
                continue
            pil_img = Image.open(io.BytesIO(raw_img))
            transparent = remove_white_backdrop(pil_img)
            save_showroom_webp(transparent, out_path)
            source_tag = 'gemini_2d'

        rel = f'/static/images/showroom_previews/img2d_{pid}.webp'
        img_only_previews[pid] = rel
        previews[pid] = rel
        source_types[pid] = source_tag
        generated += 1
        print(f"  [OK] Saved {out_path.name} ({source_tag})")

    manifest_data = {
        'version': existing.get('version', 2),
        'renderer': existing.get('renderer', 'Three.js r128 + GLTFLoader + Vayelle3DContactShadow'),
        'rendered_configs': existing.get('rendered_configs') or [],
        'image_only_previews': img_only_previews,
        'source_types': source_types,
        'failed_configs': existing.get('failed_configs') or [],
        'previews': previews,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest_data, indent=2), encoding='utf-8')
    print(f'Completed 2D preview pass: {generated} saved, {failed} skipped/failed.')
    return 0 if generated > 0 or failed == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
