"""
Local Computer Vision Foot Measurement Engine for VAYELLE.

Uses OpenCV (perspective homography from a standard A4 reference sheet placed
beside the bare foot on the same flat surface) + Pillow EXIF normalization +
LAB/Otsu silhouette segmentation to estimate foot length and approximate
forefoot width in centimeters with explicit quality/confidence gates.

Strictly local and offline: uses no paid APIs, external cloud services, or
modifications to VAYELLE's existing Size Guide / size_chart logic.
"""

from __future__ import annotations

import base64
import io
import math
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image, ImageOps

# Standard ISO 216 A4 dimensions in centimeters
A4_SHORT_CM = 21.0
A4_LONG_CM = 29.7
A4_ASPECT = A4_LONG_CM / A4_SHORT_CM  # ~1.4142

# Fixed metric scale on the perspective-rectified floor canvas (20 px = 1 cm)
PX_PER_CM = 20.0

# Upload safety & image quality thresholds
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_PIXELS = 32_000_000
MAX_WORK_DIM = 1600
MIN_WORK_DIM = 240

BLUR_WARN_VAR = 45.0
BLUR_FAIL_VAR = 12.0
DARK_FAIL_LUMA = 32.0
DARK_WARN_LUMA = 50.0
BRIGHT_FAIL_LUMA = 242.0
BRIGHT_WARN_LUMA = 228.0
CONTRAST_FAIL_STD = 14.0
CONTRAST_WARN_STD = 22.0

MIN_FOOT_LENGTH_CM = 18.0
MAX_FOOT_LENGTH_CM = 34.0
MIN_FOOT_WIDTH_CM = 6.0
MAX_FOOT_WIDTH_CM = 14.5
MIN_FOOT_AREA_CM2 = 65.0
MAX_FOOT_AREA_CM2 = 520.0


def decode_and_normalize_image(image_bytes: bytes) -> Tuple[Optional[np.ndarray], Dict[str, Any]]:
    """
    Validate raw image bytes, normalize EXIF orientation via Pillow, and return
    an OpenCV BGR numpy array resized to a bounded working resolution.
    """
    meta: Dict[str, Any] = {'width': 0, 'height': 0, 'original_format': None, 'error': None}
    if not isinstance(image_bytes, (bytes, bytearray)) or len(image_bytes) == 0:
        meta['error'] = 'The uploaded image is empty.'
        return None, meta

    if len(image_bytes) > MAX_UPLOAD_BYTES:
        meta['error'] = f'Image exceeds the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB size limit.'
        return None, meta

    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            meta['original_format'] = img.format
            if img.width * img.height > MAX_PIXELS:
                meta['error'] = 'Image resolution is too large to process safely.'
                return None, meta
            img = ImageOps.exif_transpose(img)
            rgb = img.convert('RGB')
    except Exception:
        meta['error'] = 'Could not decode a valid JPG, PNG, or WebP image.'
        return None, meta

    w, h = rgb.size
    if min(w, h) < MIN_WORK_DIM:
        meta['width'], meta['height'] = w, h
        meta['error'] = (
            f'Image resolution ({w}x{h}) is too low. Please use an image at least '
            f'{MIN_WORK_DIM}px on its shortest side.'
        )
        return None, meta

    bgr = cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2BGR)
    max_dim = max(bgr.shape[0], bgr.shape[1])
    if max_dim > MAX_WORK_DIM:
        scale = MAX_WORK_DIM / float(max_dim)
        new_w = max(1, int(round(bgr.shape[1] * scale)))
        new_h = max(1, int(round(bgr.shape[0] * scale)))
        bgr = cv2.resize(bgr, (new_w, new_h), interpolation=cv2.INTER_AREA)

    meta['height'], meta['width'] = int(bgr.shape[0]), int(bgr.shape[1])
    return bgr, meta


def assess_image_quality(bgr: np.ndarray, require_a4_wording: bool = True) -> Dict[str, Any]:
    """
    Evaluate image sharpness (Laplacian variance), brightness, contrast, and
    resolution to detect conditions that degrade calibration or segmentation.
    """
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape[:2]

    lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    mean_luma = float(np.mean(gray))
    std_luma = float(np.std(gray))
    clipped_pct = float(np.mean(gray >= 252)) * 100.0

    warnings: List[str] = []
    fatal = False

    if min(w, h) < 480:
        warnings.append(f'Low image resolution ({w}x{h}); accuracy may be reduced.')

    if lap_var < BLUR_FAIL_VAR:
        fatal = True
        warnings.append(
            'Image is too blurry to detect paper edges and foot outline reliably.'
            if require_a4_wording
            else 'Image is too blurry to track the foot outline reliably.'
        )
    elif lap_var < BLUR_WARN_VAR:
        warnings.append('Image appears slightly blurry; hold the camera steady for sharper focus.')

    if mean_luma < DARK_FAIL_LUMA:
        fatal = True
        warnings.append('Image is too dark. Please move to a brighter, evenly lit area.')
    elif mean_luma < DARK_WARN_LUMA:
        warnings.append('Lighting is dim; brighter illumination improves edge accuracy.')

    if mean_luma > BRIGHT_FAIL_LUMA or clipped_pct > 55.0:
        fatal = True
        warnings.append(
            'Image is overexposed; the white A4 paper washes into the background.'
            if require_a4_wording
            else 'Image is overexposed; harsh glare washes out the foot outline.'
        )
    elif mean_luma > BRIGHT_WARN_LUMA:
        warnings.append(
            'Image is very bright; avoid direct glare on the paper.'
            if require_a4_wording
            else 'Image is very bright; avoid direct glare on the floor.'
        )

    if std_luma < CONTRAST_FAIL_STD:
        fatal = True
        warnings.append(
            'Scene contrast is too low to separate paper, floor, and foot.'
            if require_a4_wording
            else 'Scene contrast is too low to separate your foot from the floor.'
        )
    elif std_luma < CONTRAST_WARN_STD:
        warnings.append(
            'Low background contrast; place the white paper and bare foot on a darker flat floor.'
            if require_a4_wording
            else 'Low floor contrast; position your bare foot on a contrasting matte floor.'
        )

    return {
        'width': w,
        'height': h,
        'blur_variance': round(lap_var, 2),
        'mean_brightness': round(mean_luma, 2),
        'contrast_std': round(std_luma, 2),
        'clipped_highlight_pct': round(clipped_pct, 2),
        'fatal': fatal,
        'warnings': warnings,
    }


def _order_quad_points(pts: np.ndarray) -> np.ndarray:
    """Order 4 2D corner points cleanly as [top-left, top-right, bottom-right, bottom-left]."""
    pts = np.asarray(pts, dtype=np.float32).reshape(4, 2)
    s = pts.sum(axis=1)
    diff = np.diff(pts, axis=1).reshape(4)
    ordered = np.zeros((4, 2), dtype=np.float32)
    ordered[0] = pts[np.argmin(s)]     # top-left: smallest x + y
    ordered[2] = pts[np.argmax(s)]     # bottom-right: largest x + y
    ordered[1] = pts[np.argmin(diff)]  # top-right: smallest y - x
    ordered[3] = pts[np.argmax(diff)]  # bottom-left: largest y - x
    return ordered


CONFIDENCE_NOTE = (
    'Confidence reflects image quality, reference detection, and silhouette '
    'stability—not guaranteed real-world accuracy.'
)


def _refine_quad_by_edge_lines(cnt: np.ndarray, ordered_quad: np.ndarray) -> np.ndarray:
    """
    Fit robust sub-pixel lines (cv2.fitLine) to the middle 76% of each A4 edge
    and intersect adjacent lines to remove integer approxPolyDP quantization.
    Falls back safely to ordered_quad if any edge has too few points or diverges.
    """
    pts = cnt.reshape(-1, 2).astype(np.float32)
    if len(pts) < 32:
        return ordered_quad

    lines: List[Tuple[float, float, float, float]] = []
    for i in range(4):
        p0 = ordered_quad[i]
        p1 = ordered_quad[(i + 1) % 4]
        edge = p1 - p0
        edge_len = float(np.linalg.norm(edge))
        if edge_len < 24.0:
            return ordered_quad
        u = edge / edge_len
        n = np.array([-u[1], u[0]], dtype=np.float32)
        rel = pts - p0
        proj = rel @ u
        perp = np.abs(rel @ n)
        sel = (proj >= 0.12 * edge_len) & (proj <= 0.88 * edge_len) & (perp <= 4.0)
        edge_pts = pts[sel]
        if len(edge_pts) < 8:
            return ordered_quad
        vx, vy, x0, y0 = cv2.fitLine(edge_pts, cv2.DIST_HUBER, 0, 0.01, 0.01).reshape(-1)
        lines.append((float(vx), float(vy), float(x0), float(y0)))

    refined = np.zeros((4, 2), dtype=np.float32)
    for i in range(4):
        # Corner i is intersection of edge (i-1) and edge i
        vx1, vy1, x1, y1 = lines[(i - 1) % 4]
        vx2, vy2, x2, y2 = lines[i]
        denom = vx1 * vy2 - vy1 * vx2
        if abs(denom) < 1e-4:
            return ordered_quad
        dx = x2 - x1
        dy = y2 - y1
        t = (dx * vy2 - dy * vx2) / denom
        ix = x1 + t * vx1
        iy = y1 + t * vy1
        if not (np.isfinite(ix) and np.isfinite(iy)):
            return ordered_quad
        if float(np.hypot(ix - ordered_quad[i][0], iy - ordered_quad[i][1])) > 6.0:
            return ordered_quad
        refined[i] = [ix, iy]

    return _order_quad_points(refined)


def _quad_corner_angles_ok(quad: np.ndarray, min_deg: float = 40.0, max_deg: float = 140.0) -> bool:
    for i in range(4):
        p_prev = quad[(i - 1) % 4]
        p_curr = quad[i]
        p_next = quad[(i + 1) % 4]
        v1 = p_prev - p_curr
        v2 = p_next - p_curr
        n1 = float(np.linalg.norm(v1))
        n2 = float(np.linalg.norm(v2))
        if n1 < 18.0 or n2 < 18.0:
            return False
        cos_ang = float(np.clip(np.dot(v1, v2) / (n1 * n2), -1.0, 1.0))
        deg = math.degrees(math.acos(cos_ang))
        if deg < min_deg or deg > max_deg:
            return False
    return True


def _score_paper_candidate(
    quad: np.ndarray,
    contour_area: float,
    luma_channel: np.ndarray,
    chroma_channel: np.ndarray,
    img_w: int,
    img_h: int,
) -> Tuple[Optional[float], Dict[str, Any]]:
    ordered = _order_quad_points(quad)
    poly_area = float(cv2.contourArea(ordered))
    if poly_area <= 0 or contour_area <= 0:
        return None, {'reason': 'degenerate'}

    border_margin = 4.0
    xs = ordered[:, 0]
    ys = ordered[:, 1]
    touches_edge = bool(
        np.any(xs <= border_margin)
        or np.any(xs >= img_w - 1 - border_margin)
        or np.any(ys <= border_margin)
        or np.any(ys >= img_h - 1 - border_margin)
    )
    if touches_edge:
        return None, {'reason': 'border_clipped'}

    if not _quad_corner_angles_ok(ordered):
        return None, {'reason': 'invalid_angles'}

    rectangularity = min(contour_area, poly_area) / max(contour_area, poly_area)
    if rectangularity < 0.80:
        return None, {'reason': 'non_rectangular'}

    # Measure whiteness contrast inside candidate vs. surrounding ring
    poly_mask = np.zeros((img_h, img_w), dtype=np.uint8)
    cv2.fillPoly(poly_mask, [np.round(ordered).astype(np.int32)], 255)
    interior_mask = cv2.erode(poly_mask, np.ones((7, 7), np.uint8), iterations=1)
    if np.count_nonzero(interior_mask) < 50:
        interior_mask = poly_mask

    dilated = cv2.dilate(poly_mask, np.ones((21, 21), np.uint8), iterations=1)
    ring_mask = cv2.subtract(dilated, cv2.dilate(poly_mask, np.ones((5, 5), np.uint8), iterations=1))

    int_luma = float(np.median(luma_channel[interior_mask > 0]))
    int_chroma = float(np.median(chroma_channel[interior_mask > 0]))
    ring_luma = float(np.median(luma_channel[ring_mask > 0])) if np.count_nonzero(ring_mask) > 25 else int_luma - 20.0
    luma_contrast = int_luma - ring_luma

    # White A4 paper must be reasonably bright, low-chroma, and brighter than immediate border
    if int_luma < 120.0 or int_chroma > 36.0 or luma_contrast < 14.0:
        return None, {'reason': 'insufficient_paper_contrast', 'luma_contrast': luma_contrast}

    w_top = float(np.linalg.norm(ordered[1] - ordered[0]))
    w_bot = float(np.linalg.norm(ordered[2] - ordered[3]))
    h_left = float(np.linalg.norm(ordered[3] - ordered[0]))
    h_right = float(np.linalg.norm(ordered[2] - ordered[1]))
    avg_w = 0.5 * (w_top + w_bot)
    avg_h = 0.5 * (h_left + h_right)
    if min(avg_w, avg_h) < 35.0:
        return None, {'reason': 'too_small'}

    aspect = max(avg_w, avg_h) / max(1.0, min(avg_w, avg_h))
    if aspect < 1.05 or aspect > 2.45:
        return None, {'reason': 'aspect_out_of_range'}

    aspect_err = abs(aspect - A4_ASPECT)
    area_frac = poly_area / float(img_w * img_h)

    score = (
        rectangularity * 40.0
        + min(luma_contrast, 90.0) * 0.45
        + max(0.0, 28.0 - int_chroma) * 0.6
        + min(area_frac * 100.0, 25.0) * 0.6
        - aspect_err * 22.0
    )
    return float(score), {
        'area_fraction': round(area_frac, 4),
        'aspect': round(aspect, 3),
        'rectangularity': round(rectangularity, 3),
        'interior_luma': round(int_luma, 1),
        'luma_contrast': round(luma_contrast, 1),
        'interior_chroma': round(int_chroma, 1),
    }


def detect_a4_quad(bgr: np.ndarray) -> Tuple[Optional[np.ndarray], Dict[str, Any]]:
    """
    Detect a standard white A4 sheet (4 convex corners completely inside frame)
    placed on the floor beside the foot. Returns ([4, 2] quad, metadata).
    """
    h, w = bgr.shape[:2]
    img_area = float(h * w)
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    L_u8 = lab[:, :, 0]
    a_s = lab[:, :, 1].astype(np.float32) - 128.0
    b_s = lab[:, :, 2].astype(np.float32) - 128.0
    chroma = np.hypot(a_s, b_s)

    # Whiteness index highlights neutral white paper against colored skin & floor
    whiteness = np.clip(L_u8.astype(np.float32) - 0.70 * chroma, 0, 255).astype(np.uint8)
    blurred_w = cv2.GaussianBlur(whiteness, (5, 5), 0)

    candidate_masks: List[np.ndarray] = []

    # 1. Otsu on whiteness index
    _, otsu_mask = cv2.threshold(blurred_w, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    candidate_masks.append(otsu_mask)

    # 2. Explicit bright neutral-paper thresholds
    for l_thresh in (175, 155, 135):
        m = ((L_u8 >= l_thresh) & (chroma <= 26.0)).astype(np.uint8) * 255
        candidate_masks.append(m)

    # 3. Edge-based fallback mask
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    blurred_g = cv2.GaussianBlur(gray, (5, 5), 0)
    med_g = float(np.median(blurred_g))
    lo = int(max(15, 0.66 * med_g))
    hi = int(min(240, max(55, 1.33 * med_g)))
    edges = cv2.Canny(blurred_g, lo, hi)
    edges = cv2.dilate(edges, np.ones((3, 3), np.uint8), iterations=1)
    candidate_masks.append(edges)

    best_quad: Optional[np.ndarray] = None
    best_cnt: Optional[np.ndarray] = None
    best_score = -1e9
    best_meta: Dict[str, Any] = {}
    saw_border_clipped = False

    close_k = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
    open_k = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))

    for mask in candidate_masks:
        cleaned = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, close_k)
        cleaned = cv2.morphologyEx(cleaned, cv2.MORPH_OPEN, open_k)
        contours, _ = cv2.findContours(cleaned, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        contours = sorted(contours, key=cv2.contourArea, reverse=True)[:8]

        for cnt in contours:
            c_area = float(cv2.contourArea(cnt))
            if c_area < 0.02 * img_area or c_area > 0.68 * img_area:
                continue
            peri = cv2.arcLength(cnt, True)
            if peri <= 0:
                continue

            for eps_mult in (0.02, 0.03, 0.04, 0.015):
                approx = cv2.approxPolyDP(cnt, eps_mult * peri, True)
                if len(approx) != 4 or not cv2.isContourConvex(approx):
                    continue
                score, c_meta = _score_paper_candidate(approx, c_area, L_u8, chroma, w, h)
                if c_meta.get('reason') == 'border_clipped':
                    saw_border_clipped = True
                if score is not None and score > best_score:
                    best_score = score
                    best_quad = _order_quad_points(approx)
                    best_cnt = cnt
                    best_meta = c_meta
                break

    if best_quad is None:
        return None, {
            'found': False,
            'border_clipped': saw_border_clipped,
            'score': 0.0,
        }

    if best_cnt is not None:
        refined_quad = _refine_quad_by_edge_lines(best_cnt, best_quad)
        ref_score, _ = _score_paper_candidate(refined_quad, float(cv2.contourArea(best_cnt)), L_u8, chroma, w, h)
        if ref_score is not None:
            best_quad = refined_quad
            best_meta['subpixel_refined'] = True

    best_meta['found'] = True
    best_meta['border_clipped'] = False
    best_meta['score'] = round(best_score, 2)
    return best_quad, best_meta


def rectify_scene_with_a4(
    bgr: np.ndarray,
    quad: np.ndarray,
    px_per_cm: float = PX_PER_CM,
) -> Tuple[Optional[np.ndarray], Optional[np.ndarray], Optional[Tuple[int, int, int, int]], Dict[str, Any]]:
    """
    Compute a planar perspective homography from the detected A4 quad to an
    exact metric A4 rectangle (21.0 x 29.7 cm * px_per_cm), then warp the
    entire image so the foot beside the paper shares the calibrated scale.
    """
    h, w = bgr.shape[:2]
    ordered = _order_quad_points(quad)

    w_top = float(np.linalg.norm(ordered[1] - ordered[0]))
    w_bot = float(np.linalg.norm(ordered[2] - ordered[3]))
    h_left = float(np.linalg.norm(ordered[3] - ordered[0]))
    h_right = float(np.linalg.norm(ordered[2] - ordered[1]))

    is_portrait = (0.5 * (h_left + h_right)) >= (0.5 * (w_top + w_bot))
    dst_w = (A4_SHORT_CM if is_portrait else A4_LONG_CM) * px_per_cm
    dst_h = (A4_LONG_CM if is_portrait else A4_SHORT_CM) * px_per_cm

    dst_quad = np.array(
        [[0.0, 0.0], [dst_w, 0.0], [dst_w, dst_h], [0.0, dst_h]],
        dtype=np.float32,
    )
    H = cv2.getPerspectiveTransform(ordered, dst_quad)

    img_corners = np.array(
        [[[0.0, 0.0]], [[float(w), 0.0]], [[float(w), float(h)]], [[0.0, float(h)]]],
        dtype=np.float32,
    )
    warped_corners = cv2.perspectiveTransform(img_corners, H).reshape(4, 2)
    min_x = float(np.min(warped_corners[:, 0]))
    min_y = float(np.min(warped_corners[:, 1]))
    max_x = float(np.max(warped_corners[:, 0]))
    max_y = float(np.max(warped_corners[:, 1]))

    out_w = int(math.ceil(max_x - min_x))
    out_h = int(math.ceil(max_y - min_y))

    # Reject extreme projective blow-ups caused by near-horizon perspective or bad quads
    if out_w < int(dst_w) or out_h < int(dst_h) or out_w > 4200 or out_h > 4200 or (out_w * out_h) > 12_000_000:
        return None, None, None, {
            'error': 'Perspective tilt is too severe to rectify accurately. Take a top-down photo directly above the paper and foot.',
            'out_w': out_w,
            'out_h': out_h,
        }

    shift = np.array([[1.0, 0.0, -min_x], [0.0, 1.0, -min_y], [0.0, 0.0, 1.0]], dtype=np.float64)
    H_scene = shift @ H

    warped_bgr = cv2.warpPerspective(
        bgr, H_scene, (out_w, out_h),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0),
    )
    src_ones = np.full((h, w), 255, dtype=np.uint8)
    valid_mask = cv2.warpPerspective(
        src_ones, H_scene, (out_w, out_h),
        flags=cv2.INTER_NEAREST,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=0,
    )

    ax0 = int(round(-min_x))
    ay0 = int(round(-min_y))
    ax1 = int(round(dst_w - min_x))
    ay1 = int(round(dst_h - min_y))

    taper_x = abs(w_top - w_bot) / max(w_top, w_bot, 1.0)
    taper_y = abs(h_left - h_right) / max(h_left, h_right, 1.0)
    tilt_score = max(taper_x, taper_y)

    return warped_bgr, valid_mask, (ax0, ay0, ax1, ay1), {
        'px_per_cm': px_per_cm,
        'orientation': 'portrait' if is_portrait else 'landscape',
        'warped_size': [out_w, out_h],
        'perspective_tilt': round(tilt_score, 3),
        'a4_rect_px': [ax0, ay0, ax1, ay1],
    }


def segment_foot_beside_a4(
    warped_bgr: np.ndarray,
    valid_mask: np.ndarray,
    a4_rect: Tuple[int, int, int, int],
    px_per_cm: float = PX_PER_CM,
) -> Tuple[Optional[np.ndarray], Dict[str, Any]]:
    """
    Segment the bare foot located on the floor beside the rectified A4 sheet
    using LAB background-color separation + Otsu/floor-MAD thresholding and
    anatomical geometric filtering.
    """
    oh, ow = warped_bgr.shape[:2]
    ax0, ay0, ax1, ay1 = a4_rect

    # Build valid floor search region excluding the rectified A4 paper (+0.3 cm margin)
    pad = int(round(0.3 * px_per_cm))
    search_mask = cv2.erode(valid_mask, np.ones((5, 5), np.uint8), iterations=1)
    x0 = max(0, ax0 - pad)
    y0 = max(0, ay0 - pad)
    x1 = min(ow, ax1 + pad)
    y1 = min(oh, ay1 + pad)
    search_mask[y0:y1, x0:x1] = 0

    valid_coords = search_mask > 0
    if int(np.count_nonzero(valid_coords)) < int(80 * px_per_cm * px_per_cm):
        return None, {'found': False, 'reason': 'insufficient_floor_area'}

    lab = cv2.cvtColor(warped_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    L_vals = lab[:, :, 0][valid_coords]
    a_vals = lab[:, :, 1][valid_coords]
    b_vals = lab[:, :, 2][valid_coords]

    # Median floor color resists the foot occupying 10%-30% of the remaining floor
    med_L = float(np.median(L_vals))
    med_a = float(np.median(a_vals))
    med_b = float(np.median(b_vals))

    delta_e = np.sqrt(
        (lab[:, :, 0] - med_L) ** 2
        + 1.15 * (lab[:, :, 1] - med_a) ** 2
        + 1.15 * (lab[:, :, 2] - med_b) ** 2
    )
    delta_valid = delta_e[valid_coords]
    mad = float(np.median(np.abs(delta_valid - float(np.median(delta_valid)))))
    p99 = float(np.percentile(delta_valid, 99.0))

    if p99 < 11.0:
        return None, {'found': False, 'reason': 'no_distinct_foot_detected'}

    # Otsu on scaled delta_e within search area + noise floor
    de_u8 = np.clip(delta_e * 2.5, 0, 255).astype(np.uint8)
    de_masked = de_u8[valid_coords]
    otsu_val, _ = cv2.threshold(de_masked, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    adaptive_thresh = max(13.5, mad * 3.5, min(38.0, (float(otsu_val) / 2.5) * 0.92))

    fg = ((delta_e >= adaptive_thresh) & valid_coords).astype(np.uint8) * 255
    # Suppress neutral dark cast shadows (darker than floor with near-identical floor chroma)
    # ONLY when a clear higher-luminance foot silhouette already exists in the search area.
    chroma_diff = np.hypot(lab[:, :, 1] - med_a, lab[:, :, 2] - med_b)
    bright_fg_px = int(np.count_nonzero((fg > 0) & (lab[:, :, 0] > med_L + 10.0)))
    shadow_like_mask = (fg > 0) & (lab[:, :, 0] < med_L - 8.0) & (chroma_diff < 10.0)
    shadow_tail_detected = False
    if bright_fg_px >= int(55.0 * px_per_cm * px_per_cm) and int(np.count_nonzero(shadow_like_mask)) > int(12.0 * px_per_cm * px_per_cm):
        fg[shadow_like_mask] = 0
        shadow_tail_detected = True

    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))

    contours, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return None, {'found': False, 'reason': 'no_contour'}

    eroded_border = cv2.erode(valid_mask, np.ones((11, 11), np.uint8), iterations=1)
    border_ring = cv2.subtract(valid_mask, eroded_border)
    paper_ring = np.zeros((oh, ow), dtype=np.uint8)
    paper_ring[max(0, y0 - 2):min(oh, y1 + 2), max(0, x0 - 2):min(ow, x1 + 2)] = 255
    paper_ring[y0:y1, x0:x1] = 0

    px2_per_cm2 = px_per_cm * px_per_cm
    best_cnt: Optional[np.ndarray] = None
    best_score = -1e9
    best_meta: Dict[str, Any] = {}

    for cnt in sorted(contours, key=cv2.contourArea, reverse=True)[:8]:
        area_px = float(cv2.contourArea(cnt))
        area_cm2 = area_px / px2_per_cm2
        if area_cm2 < MIN_FOOT_AREA_CM2 or area_cm2 > MAX_FOOT_AREA_CM2:
            continue

        hull = cv2.convexHull(cnt)
        hull_area = float(cv2.contourArea(hull))
        solidity = area_px / max(hull_area, 1.0)
        if solidity < 0.48:
            continue

        rect = cv2.minAreaRect(cnt)
        rw, rh = rect[1]
        short_cm = min(rw, rh) / px_per_cm
        long_cm = max(rw, rh) / px_per_cm
        aspect = long_cm / max(short_cm, 0.1)
        if long_cm < 14.0 or long_cm > 38.0 or aspect < 1.50 or aspect > 4.2:
            continue

        cnt_mask = np.zeros((oh, ow), dtype=np.uint8)
        cv2.drawContours(cnt_mask, [cnt], -1, 255, -1)
        touches_frame_edge = int(np.count_nonzero(cv2.bitwise_and(cnt_mask, border_ring))) > 6
        touches_paper_edge = int(np.count_nonzero(cv2.bitwise_and(cnt_mask, paper_ring))) > 15

        mean_de = float(np.mean(delta_e[cnt_mask > 0]))
        shadow_suspected = bool(
            solidity < 0.72
            or aspect < 1.75
            or mean_de < 22.0
        )
        score = (
            solidity * 45.0
            + min(mean_de, 60.0) * 0.7
            + min(area_cm2 / 10.0, 28.0)
            - (18.0 if touches_frame_edge else 0.0)
            - (6.0 if touches_paper_edge else 0.0)
        )
        if score > best_score:
            best_score = score
            best_cnt = cnt
            best_meta = {
                'found': True,
                'area_cm2': round(area_cm2, 1),
                'solidity': round(solidity, 3),
                'aspect': round(aspect, 3),
                'mean_floor_delta_e': round(mean_de, 1),
                'touches_frame_edge': touches_frame_edge,
                'touches_paper_edge': touches_paper_edge,
                'shadow_or_fragment_risk': shadow_suspected or shadow_tail_detected,
                'shadow_tail_trimmed': shadow_tail_detected,
                'floor_mad': round(mad, 2),
                'threshold': round(adaptive_thresh, 2),
            }

    if best_cnt is None:
        return None, {'found': False, 'reason': 'no_anatomical_foot_contour'}

    return best_cnt, best_meta


def _extract_contour_axis_pixels(
    foot_contour: np.ndarray,
    min_slice_samples: int = 3,
) -> Dict[str, Any]:
    """
    Compute rotation-invariant anatomical PCA + heel-to-forefoot midline geometry
    strictly in pixel coordinates (shared by A4-calibrated and uncalibrated live paths).
    """
    x, y, bw, bh = cv2.boundingRect(foot_contour)
    local_mask = np.zeros((bh, bw), dtype=np.uint8)
    shifted_cnt = foot_contour.copy()
    shifted_cnt[:, 0, 0] -= x
    shifted_cnt[:, 0, 1] -= y
    cv2.drawContours(local_mask, [shifted_cnt], -1, 255, -1)

    ys, xs = np.nonzero(local_mask)
    pts_abs = np.column_stack((xs.astype(np.float32) + x, ys.astype(np.float32) + y))
    centroid = pts_abs.mean(axis=0)
    centered = pts_abs - centroid

    cov = np.cov(centered.T)
    eigvals, eigvecs = np.linalg.eigh(cov)
    pca_long = eigvecs[:, int(np.argmax(eigvals))].astype(np.float32)
    pca_long /= max(float(np.linalg.norm(pca_long)), 1e-6)
    pca_short = np.array([-pca_long[1], pca_long[0]], dtype=np.float32)

    u_pca = centered @ pca_long
    v_pca = centered @ pca_short
    u0, u1 = float(np.min(u_pca)), float(np.max(u_pca))
    span_pca = max(1.0, u1 - u0)

    low_band = (u_pca >= u0 + 0.10 * span_pca) & (u_pca <= u0 + 0.35 * span_pca)
    high_band = (u_pca >= u0 + 0.65 * span_pca) & (u_pca <= u0 + 0.90 * span_pca)
    w_low = float(np.max(v_pca[low_band]) - np.min(v_pca[low_band])) if int(np.count_nonzero(low_band)) > 5 else 0.0
    w_high = float(np.max(v_pca[high_band]) - np.min(v_pca[high_band])) if int(np.count_nonzero(high_band)) > 5 else 0.0
    if w_low > w_high:
        pca_long = -pca_long
        u_pca = -u_pca
        u0, u1 = float(np.min(u_pca)), float(np.max(u_pca))
        span_pca = max(1.0, u1 - u0)

    heel_mask = (u_pca >= u0 + 0.05 * span_pca) & (u_pca <= u0 + 0.25 * span_pca)
    ball_mask = (u_pca >= u0 + 0.55 * span_pca) & (u_pca <= u0 + 0.78 * span_pca)
    e_long = pca_long.copy()
    if int(np.count_nonzero(heel_mask)) > 15 and int(np.count_nonzero(ball_mask)) > 15:
        heel_c = pts_abs[heel_mask].mean(axis=0)
        ball_c = pts_abs[ball_mask].mean(axis=0)
        mid_vec = (ball_c - heel_c).astype(np.float32)
        mid_len = float(np.linalg.norm(mid_vec))
        if mid_len > 0.25 * span_pca:
            mid_vec /= mid_len
            e_long = 0.55 * pca_long + 0.45 * mid_vec
            e_long /= max(float(np.linalg.norm(e_long)), 1e-6)

    e_short = np.array([-e_long[1], e_long[0]], dtype=np.float32)
    u = centered @ e_long
    v = centered @ e_short

    u_min = float(np.min(u))
    u_max = float(np.max(u))
    length_px = max(1.0, u_max - u_min + 1.0)

    n_bins = 24
    bin_edges = np.linspace(u_min, u_max, n_bins + 1)
    bin_widths_px: List[float] = []
    for i in range(n_bins):
        sel = (u >= bin_edges[i]) & (u <= bin_edges[i + 1])
        if int(np.count_nonzero(sel)) >= min_slice_samples:
            v_slice = v[sel]
            bin_widths_px.append(float(np.max(v_slice) - np.min(v_slice) + 1.0))
        else:
            bin_widths_px.append(0.0)

    forefoot_slice = bin_widths_px[11:20] if len(bin_widths_px) >= 20 else bin_widths_px
    valid_w = [bw_px for bw_px in forefoot_slice if bw_px > 0]
    forefoot_px = float(np.percentile(valid_w, 95)) if valid_w else float(np.max(v) - np.min(v) + 1.0)

    p_start = centroid + e_long * u_min
    p_end = centroid + e_long * u_max

    best_bin_idx = (11 + int(np.argmax(forefoot_slice))) if len(bin_widths_px) >= 20 else int(np.argmax(bin_widths_px))
    u_wide = 0.5 * (bin_edges[best_bin_idx] + bin_edges[min(n_bins, best_bin_idx + 1)])
    sel_wide = (u >= bin_edges[best_bin_idx]) & (u <= bin_edges[min(n_bins, best_bin_idx + 1)])
    if int(np.count_nonzero(sel_wide)) >= 3:
        v_lo, v_hi = float(np.min(v[sel_wide])), float(np.max(v[sel_wide]))
    else:
        v_lo, v_hi = -0.5 * forefoot_px, 0.5 * forefoot_px
    w_p1 = centroid + e_long * u_wide + e_short * v_lo
    w_p2 = centroid + e_long * u_wide + e_short * v_hi

    return {
        'length_px': length_px,
        'width_px': forefoot_px,
        'length_line': [p_start.tolist(), p_end.tolist()],
        'width_line': [w_p1.tolist(), w_p2.tolist()],
    }


def measure_foot_contour(
    foot_contour: np.ndarray,
    px_per_cm: float = PX_PER_CM,
) -> Dict[str, Any]:
    """
    Estimate heel-to-toe length and forefoot width in centimeters from a
    calibrated foot contour using shared anatomical pixel axis geometry.
    """
    geom = _extract_contour_axis_pixels(
        foot_contour,
        min_slice_samples=max(3, int(round(px_per_cm * 0.25))),
    )
    length_cm = geom['length_px'] / px_per_cm
    width_cm = geom['width_px'] / px_per_cm
    ratio = width_cm / max(length_cm, 0.1)
    anatomical_ok = (
        MIN_FOOT_LENGTH_CM <= length_cm <= MAX_FOOT_LENGTH_CM
        and MIN_FOOT_WIDTH_CM <= width_cm <= MAX_FOOT_WIDTH_CM
        and 0.26 <= ratio <= 0.54
    )

    return {
        'foot_length_cm': round(length_cm, 2),
        'foot_width_cm': round(width_cm, 2),
        'width_length_ratio': round(ratio, 3),
        'anatomical_ok': anatomical_ok,
        'length_line': geom['length_line'],
        'width_line': geom['width_line'],
    }


def measure_foot_contour_pixels(
    foot_contour: np.ndarray,
    img_w: int,
    img_h: int,
) -> Dict[str, Any]:
    """
    Compute foot outline dimensions strictly in pixels + normalized coordinates
    for live overlay tracking. Never converts pixels into centimeters.
    """
    geom = _extract_contour_axis_pixels(foot_contour, min_slice_samples=3)
    w_safe = max(1.0, float(img_w))
    h_safe = max(1.0, float(img_h))

    peri = float(cv2.arcLength(foot_contour, True))
    approx = cv2.approxPolyDP(foot_contour, max(1.5, 0.012 * peri), True)
    pts = approx.reshape(-1, 2)
    if len(pts) > 48:
        idx = np.linspace(0, len(pts) - 1, 48, dtype=int)
        pts = pts[idx]
    contour_norm = [[round(float(px) / w_safe, 4), round(float(py) / h_safe, 4)] for px, py in pts]

    p1, p2 = geom['length_line']
    w1, w2 = geom['width_line']
    axis_norm = {
        'heel': [round(p1[0] / w_safe, 4), round(p1[1] / h_safe, 4)],
        'toe': [round(p2[0] / w_safe, 4), round(p2[1] / h_safe, 4)],
        'width_a': [round(w1[0] / w_safe, 4), round(w1[1] / h_safe, 4)],
        'width_b': [round(w2[0] / w_safe, 4), round(w2[1] / h_safe, 4)],
    }

    return {
        'length_px': round(float(geom['length_px']), 2),
        'width_px': round(float(geom['width_px']), 2),
        'aspect_ratio': round(float(geom['length_px']) / max(float(geom['width_px']), 1.0), 3),
        'length_line': geom['length_line'],
        'width_line': geom['width_line'],
        'contour_norm': contour_norm,
        'axis_norm': axis_norm,
    }


def _compute_confidence(
    quality: Dict[str, Any],
    a4_meta: Dict[str, Any],
    calib_meta: Dict[str, Any],
    seg_meta: Dict[str, Any],
    meas_meta: Dict[str, Any],
) -> Tuple[float, str, List[str]]:
    score = 1.0
    warnings = list(quality.get('warnings', []))

    blur = float(quality.get('blur_variance', 0.0))
    if blur < BLUR_WARN_VAR:
        score -= 0.22

    tilt = float(calib_meta.get('perspective_tilt', 0.0))
    if tilt > 0.24:
        score -= 0.22
        warnings.append('Noticeable camera tilt detected; a more top-down angle improves calibration.')
    elif tilt > 0.14:
        score -= 0.10

    a4_score = float(a4_meta.get('score', 0.0))
    if a4_score < 45.0:
        score -= 0.14

    if seg_meta.get('touches_frame_edge'):
        score -= 0.35
        warnings.append('Foot contour touches the frame boundary; ensure full heel and toes are visible.')
    if seg_meta.get('touches_paper_edge'):
        score -= 0.12
        warnings.append('Foot slightly overlaps/touches the A4 paper edge; leave a small gap beside the sheet.')

    solidity = float(seg_meta.get('solidity', 1.0))
    mean_de = float(seg_meta.get('mean_floor_delta_e', 30.0))
    high_allowed = True

    if blur < BLUR_WARN_VAR:
        high_allowed = False
    if tilt > 0.16:
        high_allowed = False
    if seg_meta.get('touches_frame_edge') or seg_meta.get('touches_paper_edge'):
        high_allowed = False
    if solidity < 0.72:
        score -= 0.18
        high_allowed = False
        warnings.append('Foot outline looks irregular or affected by cast shadows/low floor contrast.')
    elif solidity < 0.80:
        score -= 0.08
    if mean_de < 22.0:
        score -= 0.16
        high_allowed = False
        warnings.append('Weak contrast between bare foot and floor surface; use a darker, even background.')
    if seg_meta.get('shadow_tail_trimmed'):
        score -= 0.14
        high_allowed = False
        warnings.append('Cast shadow detected beside the foot and suppressed; even lighting improves outline reliability.')

    if not meas_meta.get('anatomical_ok', False):
        score -= 0.45
        high_allowed = False
        warnings.append('Estimated dimensions fall outside normal anatomical footwear range.')

    score = max(0.05, min(0.98, round(score, 2)))
    if score >= 0.78 and high_allowed and meas_meta.get('anatomical_ok', False):
        level = 'high'
    elif score >= 0.52 and meas_meta.get('anatomical_ok', False):
        level = 'medium'
    else:
        level = 'low'

    # Deduplicate preserving order
    dedup_warnings = list(dict.fromkeys(warnings))
    return score, level, dedup_warnings


def render_annotated_preview(
    warped_bgr: np.ndarray,
    a4_rect: Tuple[int, int, int, int],
    foot_contour: Optional[np.ndarray],
    measurement: Optional[Dict[str, Any]],
) -> str:
    """Render an annotated rectified preview JPEG (base64 data URL)."""
    vis = warped_bgr.copy()
    ax0, ay0, ax1, ay1 = a4_rect
    cv2.rectangle(vis, (ax0, ay0), (ax1, ay1), (74, 155, 92), 3)
    cv2.putText(
        vis,
        'A4 Reference (21.0 x 29.7 cm)',
        (max(10, ax0 + 8), max(28, ay0 + 26)),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.65,
        (40, 125, 60),
        2,
        cv2.LINE_AA,
    )

    if foot_contour is not None:
        cv2.drawContours(vis, [foot_contour], -1, (55, 99, 201), 3)

    if measurement and measurement.get('length_line') and measurement.get('width_line'):
        p1, p2 = measurement['length_line']
        w1, w2 = measurement['width_line']
        cv2.line(vis, tuple(map(int, p1)), tuple(map(int, p2)), (33, 35, 36), 3, cv2.LINE_AA)
        cv2.line(vis, tuple(map(int, w1)), tuple(map(int, w2)), (55, 99, 201), 3, cv2.LINE_AA)
        mid = (int(0.5 * (p1[0] + p2[0])), int(0.5 * (p1[1] + p2[1])))
        cv2.putText(
            vis,
            f"L: {measurement['foot_length_cm']:.1f} cm | W: {measurement['foot_width_cm']:.1f} cm",
            (max(10, mid[0] - 110), max(30, mid[1] - 12)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7,
            (33, 35, 36),
            2,
            cv2.LINE_AA,
        )

    mh, mw = vis.shape[:2]
    max_side = max(mh, mw)
    if max_side > 900:
        s = 900.0 / float(max_side)
        vis = cv2.resize(vis, (max(1, int(round(mw * s))), max(1, int(round(mh * s)))), interpolation=cv2.INTER_AREA)

    ok, buf = cv2.imencode('.jpg', vis, [cv2.IMWRITE_JPEG_QUALITY, 85])
    if not ok:
        return ''
    b64 = base64.b64encode(buf.tobytes()).decode('ascii')
    return f'data:image/jpeg;base64,{b64}'


def segment_foot_no_reference(bgr: np.ndarray) -> Tuple[Optional[np.ndarray], Dict[str, Any]]:
    """
    Segment the bare foot silhouette on a contrasting floor WITHOUT requiring an
    A4 sheet. Returns the contour plus framing/solidity/contrast metadata.
    """
    h, w = bgr.shape[:2]
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(np.float32)

    border_mask = np.zeros((h, w), dtype=bool)
    mw = max(8, int(round(w * 0.08)))
    mh = max(8, int(round(h * 0.06)))
    border_mask[:, :mw] = True
    border_mask[:, max(0, w - mw):] = True
    border_mask[:mh, :] = True

    bg_pixels = lab[border_mask]
    med_L, med_a, med_b = np.median(bg_pixels, axis=0)
    delta_e = np.sqrt(
        (lab[:, :, 0] - med_L) ** 2
        + (lab[:, :, 1] - med_a) ** 2
        + (lab[:, :, 2] - med_b) ** 2
    )
    bg_de = delta_e[border_mask]
    mad = float(np.median(np.abs(bg_de - float(np.median(bg_de)))))
    de_u8 = np.clip(delta_e * 2.5, 0, 255).astype(np.uint8)
    otsu_val, _ = cv2.threshold(de_u8, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    adaptive_thresh = max(12.5, mad * 3.2, min(36.0, (float(otsu_val) / 2.5) * 0.90))

    fg = (delta_e >= adaptive_thresh).astype(np.uint8) * 255
    chroma_diff = np.hypot(lab[:, :, 1] - med_a, lab[:, :, 2] - med_b)
    bright_fg_px = int(np.count_nonzero((fg > 0) & (lab[:, :, 0] > med_L + 10.0)))
    shadow_like = (fg > 0) & (lab[:, :, 0] < med_L - 8.0) & (chroma_diff < 10.0)
    shadow_trimmed = False
    if bright_fg_px >= int(0.025 * h * w) and int(np.count_nonzero(shadow_like)) > int(0.006 * h * w):
        fg[shadow_like] = 0
        shadow_trimmed = True

    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))

    contours, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return None, {'found': False, 'reason': 'no_contour'}

    frame_area = float(max(1, h * w))
    cx_img, cy_img = 0.5 * w, 0.5 * h
    best_cnt: Optional[np.ndarray] = None
    best_score = -1e9
    best_meta: Dict[str, Any] = {}

    for cnt in sorted(contours, key=cv2.contourArea, reverse=True)[:8]:
        area_px = float(cv2.contourArea(cnt))
        area_ratio = area_px / frame_area
        if area_ratio < 0.015 or area_ratio > 0.72:
            continue

        hull = cv2.convexHull(cnt)
        hull_area = float(cv2.contourArea(hull))
        solidity = area_px / max(hull_area, 1.0)
        if solidity < 0.48:
            continue

        rect = cv2.minAreaRect(cnt)
        rw, rh = rect[1]
        short_px = min(rw, rh)
        long_px = max(rw, rh)
        aspect = long_px / max(short_px, 1.0)
        if aspect < 1.45 or aspect > 4.6:
            continue

        bx, by, bw, bh = cv2.boundingRect(cnt)
        margin_x = max(4, int(round(w * 0.025)))
        margin_y = max(4, int(round(h * 0.025)))
        touches_top = by <= margin_y
        touches_bottom = (by + bh) >= (h - margin_y)
        touches_left = bx <= margin_x
        touches_right = (bx + bw) >= (w - margin_x)
        border_clipped = bool(touches_top or touches_left or touches_right or (touches_bottom and area_ratio > 0.50))

        too_close = bool(area_ratio > 0.52 or max(bw / float(w), bh / float(h)) > 0.88)
        too_far = bool(area_ratio < 0.035 or max(bw / float(w), bh / float(h)) < 0.22)
        flatness_ok = bool(1.65 <= aspect <= 4.30)

        cnt_mask = np.zeros((h, w), dtype=np.uint8)
        cv2.drawContours(cnt_mask, [cnt], -1, 255, -1)
        mean_de = float(np.mean(delta_e[cnt_mask > 0]))

        rcx, rcy = bx + 0.5 * bw, by + 0.5 * bh
        center_dist = math.hypot((rcx - cx_img) / max(w, 1), (rcy - cy_img) / max(h, 1))

        score = (
            solidity * 45.0
            + min(mean_de, 60.0) * 0.7
            + min(area_ratio * 120.0, 26.0)
            - center_dist * 24.0
            - (18.0 if border_clipped else 0.0)
        )
        if score > best_score:
            best_score = score
            best_cnt = cnt
            best_meta = {
                'found': True,
                'area_ratio': round(area_ratio, 4),
                'solidity': round(solidity, 3),
                'aspect': round(aspect, 3),
                'mean_floor_delta_e': round(mean_de, 1),
                'border_clipped': border_clipped,
                'too_close': too_close,
                'too_far': too_far,
                'flatness_ok': flatness_ok,
                'shadow_tail_trimmed': shadow_trimmed,
                'floor_mad': round(mad, 2),
                'threshold': round(adaptive_thresh, 2),
            }

    if best_cnt is None:
        return None, {'found': False, 'reason': 'no_anatomical_foot_contour'}

    return best_cnt, best_meta


def render_uncalibrated_preview(
    bgr: np.ndarray,
    foot_contour: Optional[np.ndarray],
    px_meas: Optional[Dict[str, Any]],
    calibrated_cm: Optional[Tuple[float, float]] = None,
) -> str:
    """
    Render detected foot outline + axis calipers onto an RGB image without
    inventing centimeter numbers unless valid calibrated_cm is supplied.
    """
    vis = bgr.copy()
    if foot_contour is not None:
        cv2.drawContours(vis, [foot_contour], -1, (55, 99, 201), 3)

    if px_meas and px_meas.get('length_line') and px_meas.get('width_line'):
        p1, p2 = px_meas['length_line']
        w1, w2 = px_meas['width_line']
        cv2.line(vis, tuple(map(int, p1)), tuple(map(int, p2)), (33, 35, 36), 3, cv2.LINE_AA)
        cv2.line(vis, tuple(map(int, w1)), tuple(map(int, w2)), (55, 99, 201), 3, cv2.LINE_AA)

    banner_txt = (
        f"Calibrated: L {calibrated_cm[0]:.1f} cm | W {calibrated_cm[1]:.1f} cm"
        if calibrated_cm is not None
        else "Foot Outline Detected (Uncalibrated - No cm Scale)"
    )
    cv2.putText(
        vis,
        banner_txt,
        (14, 30),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.62,
        (33, 35, 36),
        2,
        cv2.LINE_AA,
    )

    mh, mw = vis.shape[:2]
    max_side = max(mh, mw)
    if max_side > 900:
        s = 900.0 / float(max_side)
        vis = cv2.resize(vis, (max(1, int(round(mw * s))), max(1, int(round(mh * s)))), interpolation=cv2.INTER_AREA)

    ok, buf = cv2.imencode('.jpg', vis, [cv2.IMWRITE_JPEG_QUALITY, 85])
    if not ok:
        return ''
    b64 = base64.b64encode(buf.tobytes()).decode('ascii')
    return f'data:image/jpeg;base64,{b64}'


def analyze_live_frame_bytes(
    image_bytes: bytes,
    px_per_cm: Optional[float] = None,
    calibration_method: str = 'none',
    tilt_deg: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Fast A4-free real-time frame analyzer for Live Camera streaming.
    Detects foot outline, framing guidance, and quality; only converts pixels
    to centimeters when a valid calibration scale (px_per_cm) is supplied.
    """
    bgr, decode_meta = decode_and_normalize_image(image_bytes)
    if bgr is None:
        return {
            'success': False,
            'calibrated': False,
            'calibration_method': calibration_method,
            'foot_detected': False,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'length_px': None,
            'width_px': None,
            'confidence_score': 0.0,
            'confidence_level': 'low',
            'guidance': decode_meta.get('error') or 'Waiting for valid camera frame.',
            'warnings': [decode_meta.get('error') or 'Invalid frame.'],
            'contour_norm': [],
            'axis_norm': None,
            'error': decode_meta.get('error') or 'Invalid frame.',
        }

    # Cap working dimension for smooth mobile live-frame throughput while scaling px_per_cm proportionally
    orig_w = float(bgr.shape[1])
    h, w = bgr.shape[:2]
    if max(h, w) > 640:
        scale = 640.0 / float(max(h, w))
        bgr = cv2.resize(bgr, (max(1, int(round(w * scale))), max(1, int(round(h * scale)))), interpolation=cv2.INTER_AREA)
    work_h, work_w = bgr.shape[:2]
    scale_factor = float(work_w) / max(orig_w, 1.0)

    effective_px_per_cm: Optional[float] = None
    if px_per_cm is not None and math.isfinite(px_per_cm) and 4.0 <= float(px_per_cm) <= 250.0:
        effective_px_per_cm = float(px_per_cm) * scale_factor

    quality = assess_image_quality(bgr, require_a4_wording=False)
    if quality.get('fatal'):
        return {
            'success': False,
            'calibrated': effective_px_per_cm is not None,
            'calibration_method': calibration_method,
            'foot_detected': False,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'length_px': None,
            'width_px': None,
            'confidence_score': 0.0,
            'confidence_level': 'low',
            'guidance': quality['warnings'][0] if quality['warnings'] else 'Lighting or blur is too poor.',
            'warnings': quality['warnings'],
            'contour_norm': [],
            'axis_norm': None,
            'error': quality['warnings'][0] if quality['warnings'] else 'Image quality check failed.',
        }

    contour, seg_meta = segment_foot_no_reference(bgr)
    if contour is None:
        return {
            'success': False,
            'calibrated': effective_px_per_cm is not None,
            'calibration_method': calibration_method,
            'foot_detected': False,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'length_px': None,
            'width_px': None,
            'confidence_score': 0.0,
            'confidence_level': 'low',
            'guidance': 'Position your foot inside the guide.',
            'warnings': quality['warnings'],
            'contour_norm': [],
            'axis_norm': None,
            'error': None,
        }

    px_meas = measure_foot_contour_pixels(contour, work_w, work_h)
    warnings = list(quality.get('warnings', []))
    score = 0.92
    if float(quality.get('blur_variance', 0.0)) < BLUR_WARN_VAR:
        score -= 0.18
    if tilt_deg is not None and math.isfinite(tilt_deg) and abs(float(tilt_deg)) > 20.0:
        score -= 0.18
        warnings.append('Hold the camera more level directly above your foot.')
    if seg_meta.get('too_close'):
        score -= 0.25
        warnings.append('Move the camera slightly higher.')
    if seg_meta.get('too_far'):
        score -= 0.20
        warnings.append('Move the camera slightly closer.')
    if seg_meta.get('border_clipped'):
        score -= 0.25
        warnings.append('Center your whole foot inside the guide.')
    if not seg_meta.get('flatness_ok', True):
        score -= 0.20
        warnings.append('Keep your foot flat.')
    if float(seg_meta.get('solidity', 1.0)) < 0.72 or float(seg_meta.get('mean_floor_delta_e', 30.0)) < 22.0:
        score -= 0.22
        warnings.append('Weak contrast or shadows detected; use even lighting on a contrasting floor.')

    # Uncalibrated mode: return outline tracking honestly with zero cm invention
    if effective_px_per_cm is None:
        guidance = 'Calibration required.'
        if seg_meta.get('too_close'):
            guidance = 'Move the camera slightly higher.'
        elif seg_meta.get('too_far'):
            guidance = 'Move the camera slightly closer.'
        elif seg_meta.get('border_clipped'):
            guidance = 'Center your whole foot inside the guide.'
        elif not seg_meta.get('flatness_ok', True):
            guidance = 'Keep your foot flat.'
        return {
            'success': False,
            'calibrated': False,
            'calibration_method': 'none',
            'foot_detected': True,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'length_px': px_meas['length_px'],
            'width_px': px_meas['width_px'],
            'confidence_score': max(0.15, round(min(score, 0.55), 2)),
            'confidence_level': 'low',
            'confidence_note': CONFIDENCE_NOTE,
            'guidance': guidance,
            'warnings': list(dict.fromkeys(warnings + ['Apply camera-height calibration to convert pixel outline into centimeters.'])),
            'contour_norm': px_meas['contour_norm'],
            'axis_norm': px_meas['axis_norm'],
            'error': None,
        }

    len_cm = round(float(px_meas['length_px']) / effective_px_per_cm, 2)
    wid_cm = round(float(px_meas['width_px']) / effective_px_per_cm, 2)
    ratio = wid_cm / max(len_cm, 0.1)
    anatomical_ok = (
        MIN_FOOT_LENGTH_CM <= len_cm <= MAX_FOOT_LENGTH_CM
        and MIN_FOOT_WIDTH_CM <= wid_cm <= MAX_FOOT_WIDTH_CM
        and 0.26 <= ratio <= 0.54
    )
    if not anatomical_ok:
        score -= 0.40
        warnings.append('Estimated dimensions fall outside normal anatomical footwear range; check camera height calibration.')

    score = max(0.05, min(0.95, round(score, 2)))
    if score >= 0.72 and anatomical_ok and not seg_meta.get('border_clipped') and not seg_meta.get('too_close'):
        level = 'high'
    elif score >= 0.50 and anatomical_ok:
        level = 'medium'
    else:
        level = 'low'

    reliable = level in ('high', 'medium') and anatomical_ok
    if seg_meta.get('too_close'):
        guidance = 'Move the camera slightly higher.'
    elif seg_meta.get('too_far'):
        guidance = 'Move the camera slightly closer.'
    elif seg_meta.get('border_clipped'):
        guidance = 'Center your whole foot inside the guide.'
    elif not seg_meta.get('flatness_ok', True) or (tilt_deg is not None and abs(float(tilt_deg)) > 20.0):
        guidance = 'Keep your foot flat.'
    elif not reliable:
        guidance = 'Measurement confidence is low.'
    else:
        guidance = 'Foot detected — measurement updating.'

    return {
        'success': reliable,
        'calibrated': True,
        'calibration_method': calibration_method or 'camera_height',
        'foot_detected': True,
        'foot_length_cm': len_cm if reliable else None,
        'foot_width_cm': wid_cm if reliable else None,
        'length_px': px_meas['length_px'],
        'width_px': px_meas['width_px'],
        'confidence_score': score,
        'confidence_level': level,
        'confidence_note': CONFIDENCE_NOTE,
        'guidance': guidance,
        'warnings': list(dict.fromkeys(warnings)),
        'contour_norm': px_meas['contour_norm'],
        'axis_norm': px_meas['axis_norm'],
        'error': None if reliable else guidance,
    }


def measure_foot_from_bytes(
    image_bytes: bytes,
    reference_type: str = 'a4',
    include_preview: bool = True,
    px_per_cm: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Full local OpenCV foot measurement entry point.
    Supports `reference_type='a4'` (legacy calibrated reference sheet) and
    `reference_type='none'` (A4-free foot detection, returning cm only when a
    valid calibration scale `px_per_cm` is provided).
    """
    ref_mode = str(reference_type or 'a4').strip().lower()
    if ref_mode not in ('a4', 'none'):
        return {
            'success': False,
            'calibrated': False,
            'foot_detected': False,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'confidence_score': 0.0,
            'confidence_level': 'low',
            'warnings': ['Supported reference modes are "none" (A4-free) and "a4".'],
            'error': 'Unsupported reference object type.',
            'quality': {},
            'calibration': {},
            'annotated_preview': '',
        }

    bgr, decode_meta = decode_and_normalize_image(image_bytes)
    if bgr is None:
        return {
            'success': False,
            'calibrated': False,
            'foot_detected': False,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'confidence_score': 0.0,
            'confidence_level': 'low',
            'warnings': [decode_meta.get('error') or 'Invalid image file.'],
            'error': decode_meta.get('error') or 'Invalid image file.',
            'quality': decode_meta,
            'calibration': {},
            'annotated_preview': '',
        }

    if ref_mode == 'none':
        quality = assess_image_quality(bgr, require_a4_wording=False)
        if quality.get('fatal'):
            return {
                'success': False,
                'calibrated': False,
                'foot_detected': False,
                'foot_length_cm': None,
                'foot_width_cm': None,
                'confidence_score': 0.0,
                'confidence_level': 'low',
                'warnings': quality['warnings'],
                'error': quality['warnings'][0] if quality['warnings'] else 'Image quality check failed.',
                'quality': quality,
                'calibration': {'mode': 'none'},
                'annotated_preview': '',
            }

        contour, seg_meta = segment_foot_no_reference(bgr)
        if contour is None:
            msg = 'Could not isolate the bare foot outline. Ensure your bare foot sits on a contrasting floor.'
            return {
                'success': False,
                'calibrated': False,
                'foot_detected': False,
                'foot_length_cm': None,
                'foot_width_cm': None,
                'confidence_score': 0.0,
                'confidence_level': 'low',
                'warnings': list(dict.fromkeys(quality['warnings'] + [msg])),
                'error': msg,
                'quality': quality,
                'calibration': {'mode': 'none'},
                'annotated_preview': render_uncalibrated_preview(bgr, None, None) if include_preview else '',
            }

        work_h, work_w = bgr.shape[:2]
        px_meas = measure_foot_contour_pixels(contour, work_w, work_h)
        valid_scale = px_per_cm is not None and math.isfinite(px_per_cm) and 4.0 <= float(px_per_cm) <= 250.0
        if not valid_scale:
            msg = 'Foot outline detected without calibration reference. Real-world centimeters require Live Camera height calibration or manual length entry.'
            preview = render_uncalibrated_preview(bgr, contour, px_meas, calibrated_cm=None) if include_preview else ''
            return {
                'success': False,
                'calibrated': False,
                'foot_detected': True,
                'foot_length_cm': None,
                'foot_width_cm': None,
                'length_px': px_meas['length_px'],
                'width_px': px_meas['width_px'],
                'confidence_score': 0.35,
                'confidence_level': 'low',
                'confidence_note': CONFIDENCE_NOTE,
                'warnings': list(dict.fromkeys(quality['warnings'] + [msg])),
                'error': msg,
                'quality': quality,
                'calibration': {'mode': 'none'},
                'segmentation': seg_meta,
                'annotated_preview': preview,
            }

        len_cm = round(float(px_meas['length_px']) / float(px_per_cm), 2)
        wid_cm = round(float(px_meas['width_px']) / float(px_per_cm), 2)
        ratio = wid_cm / max(len_cm, 0.1)
        anatomical_ok = (
            MIN_FOOT_LENGTH_CM <= len_cm <= MAX_FOOT_LENGTH_CM
            and MIN_FOOT_WIDTH_CM <= wid_cm <= MAX_FOOT_WIDTH_CM
            and 0.26 <= ratio <= 0.54
        )
        preview = render_uncalibrated_preview(bgr, contour, px_meas, calibrated_cm=(len_cm, wid_cm) if anatomical_ok else None) if include_preview else ''
        if not anatomical_ok:
            msg = 'Foot outline detected, but calibrated dimensions fall outside normal footwear range (18–34 cm).'
            return {
                'success': False,
                'calibrated': True,
                'foot_detected': True,
                'foot_length_cm': None,
                'foot_width_cm': None,
                'confidence_score': 0.30,
                'confidence_level': 'low',
                'confidence_note': CONFIDENCE_NOTE,
                'warnings': list(dict.fromkeys(quality['warnings'] + [msg])),
                'error': msg,
                'quality': quality,
                'calibration': {'mode': 'camera_height', 'px_per_cm': round(float(px_per_cm), 3)},
                'segmentation': seg_meta,
                'annotated_preview': preview,
            }

        return {
            'success': True,
            'calibrated': True,
            'foot_detected': True,
            'foot_length_cm': len_cm,
            'foot_width_cm': wid_cm,
            'confidence_score': 0.72 if not quality['warnings'] else 0.60,
            'confidence_level': 'medium',
            'confidence_note': CONFIDENCE_NOTE,
            'warnings': list(quality['warnings']),
            'error': None,
            'quality': quality,
            'calibration': {'mode': 'camera_height', 'px_per_cm': round(float(px_per_cm), 3)},
            'segmentation': seg_meta,
            'annotated_preview': preview,
        }

    quality = assess_image_quality(bgr)
    if quality.get('fatal'):
        return {
            'success': False,
            'calibrated': False,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'confidence_score': 0.0,
            'confidence_level': 'low',
            'warnings': quality['warnings'],
            'error': quality['warnings'][0] if quality['warnings'] else 'Image quality check failed.',
            'quality': quality,
            'calibration': {},
            'annotated_preview': '',
        }

    quad, a4_meta = detect_a4_quad(bgr)
    if quad is None:
        msg = (
            'A4 paper corners appear cut off or near the edge. Keep all 4 corners of the white A4 sheet inside the frame.'
            if a4_meta.get('border_clipped')
            else 'Could not detect the white A4 reference sheet. Place a blank white A4 paper beside your bare foot on a contrasting flat floor.'
        )
        warnings = list(dict.fromkeys(quality['warnings'] + [msg]))
        return {
            'success': False,
            'calibrated': False,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'confidence_score': 0.0,
            'confidence_level': 'low',
            'warnings': warnings,
            'error': msg,
            'quality': quality,
            'calibration': a4_meta,
            'annotated_preview': '',
        }

    warped_bgr, valid_mask, a4_rect, calib_meta = rectify_scene_with_a4(bgr, quad, PX_PER_CM)
    if warped_bgr is None or valid_mask is None or a4_rect is None:
        msg = calib_meta.get('error') or 'Perspective calibration failed.'
        warnings = list(dict.fromkeys(quality['warnings'] + [msg]))
        return {
            'success': False,
            'calibrated': False,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'confidence_score': 0.0,
            'confidence_level': 'low',
            'warnings': warnings,
            'error': msg,
            'quality': quality,
            'calibration': calib_meta,
            'annotated_preview': '',
        }

    foot_contour, seg_meta = segment_foot_beside_a4(warped_bgr, valid_mask, a4_rect, PX_PER_CM)
    if foot_contour is None:
        msg = 'Could not reliably isolate the foot outline beside the A4 sheet. Ensure the bare foot sits cleanly on a contrasting floor next to the paper.'
        warnings = list(dict.fromkeys(quality['warnings'] + [msg]))
        preview = render_annotated_preview(warped_bgr, a4_rect, None, None) if include_preview else ''
        return {
            'success': False,
            'calibrated': True,
            'foot_length_cm': None,
            'foot_width_cm': None,
            'confidence_score': 0.15,
            'confidence_level': 'low',
            'warnings': warnings,
            'error': msg,
            'quality': quality,
            'calibration': calib_meta,
            'segmentation': seg_meta,
            'annotated_preview': preview,
        }

    meas = measure_foot_contour(foot_contour, PX_PER_CM)
    conf_score, conf_level, warnings = _compute_confidence(quality, a4_meta, calib_meta, seg_meta, meas)
    preview = render_annotated_preview(warped_bgr, a4_rect, foot_contour, meas) if include_preview else ''

    reliable = conf_level in ('high', 'medium') and bool(meas.get('anatomical_ok'))
    error_msg = None if reliable else (
        warnings[-1] if warnings else 'Measurement confidence is too low to return a reliable shoe size.'
    )

    return {
        'success': reliable,
        'calibrated': True,
        'foot_length_cm': meas['foot_length_cm'] if reliable else None,
        'foot_width_cm': meas['foot_width_cm'] if reliable else None,
        'confidence_score': conf_score,
        'confidence_level': conf_level,
        'confidence_note': CONFIDENCE_NOTE,
        'warnings': warnings,
        'error': error_msg,
        'quality': quality,
        'calibration': {**a4_meta, **calib_meta},
        'segmentation': seg_meta,
        'annotated_preview': preview,
    }
