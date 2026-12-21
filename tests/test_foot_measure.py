import io
import math
import sys
from pathlib import Path

import cv2
import numpy as np
import pytest
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import create_app
from app.services.foot_measure_service import measure_foot_from_bytes


def _draw_realistic_foot_mask(
    h: int,
    w: int,
    origin_x: float,
    origin_y: float,
    length_cm: float,
    width_cm: float,
    px_per_cm: float,
) -> np.ndarray:
    """
    Draw a realistic bare-foot binary silhouette (heel -> narrowed arch ->
    wider forefoot ball -> 5 rounded toes) whose bounding length == length_cm
    and max forefoot width == width_cm in source pixels.
    """
    mask = np.zeros((h, w), dtype=np.uint8)
    L = length_cm * px_per_cm
    W = width_cm * px_per_cm

    # Anchor coordinate: origin_y is bottom (heel), origin_y - L is top (longest toe tip)
    cy_heel = origin_y - 0.14 * L
    rx_heel = 0.31 * W
    ry_heel = 0.14 * L
    cv2.ellipse(
        mask,
        (int(round(origin_x)), int(round(cy_heel))),
        (max(1, int(round(rx_heel))), max(1, int(round(ry_heel)))),
        0, 0, 360, 255, -1,
    )

    # Arch + midfoot + forefoot polygon tapered between heel and ball
    y_heel_join = origin_y - 0.16 * L
    y_arch = origin_y - 0.42 * L
    y_ball = origin_y - 0.72 * L
    y_toe_base = origin_y - 0.83 * L
    poly = np.array([
        [origin_x - 0.30 * W, y_heel_join],
        [origin_x - 0.27 * W, y_arch],
        [origin_x - 0.50 * W, y_ball],
        [origin_x - 0.46 * W, y_toe_base],
        [origin_x + 0.44 * W, y_toe_base],
        [origin_x + 0.50 * W, y_ball],
        [origin_x + 0.34 * W, y_arch],
        [origin_x + 0.30 * W, y_heel_join],
    ], dtype=np.int32)
    cv2.fillPoly(mask, [poly], 255)

    # Forefoot ball ellipse ensuring smooth contour and exact width W
    cv2.ellipse(
        mask,
        (int(round(origin_x)), int(round(y_ball))),
        (max(1, int(round(0.50 * W))), max(1, int(round(0.11 * L)))),
        0, 0, 360, 255, -1,
    )

    # 5 toes (big toe ellipse reaches exact top y = origin_y - L)
    toe_specs = [
        (-0.27 * W, 1.000, 0.145 * W, 0.088 * L),  # big toe -> top at origin_y - L
        (-0.08 * W, 0.985, 0.110 * W, 0.080 * L),
        (0.09 * W,  0.960, 0.100 * W, 0.072 * L),
        (0.24 * W,  0.935, 0.090 * W, 0.064 * L),
        (0.37 * W,  0.905, 0.080 * W, 0.055 * L),
    ]
    for dx, reach_frac, rx_t, ry_t in toe_specs:
        y_center = (origin_y - reach_frac * L) + ry_t
        cv2.ellipse(
            mask,
            (int(round(origin_x + dx)), int(round(y_center))),
            (max(1, int(round(rx_t))), max(1, int(round(ry_t)))),
            0, 0, 360, 255, -1,
        )

    # Verify synthetic ground-truth mask bounding box matches requested cm (within discrete pixel quantization)
    ys_m, xs_m = np.nonzero(mask)
    actual_len_cm = (int(ys_m.max()) - int(ys_m.min()) + 1) / px_per_cm
    actual_wid_cm = (int(xs_m.max()) - int(xs_m.min()) + 1) / px_per_cm
    assert abs(actual_len_cm - length_cm) <= 0.18, f'{actual_len_cm} vs {length_cm}'
    assert abs(actual_wid_cm - width_cm) <= 0.18, f'{actual_wid_cm} vs {width_cm}'
    return mask


def _make_synthetic_scene(
    foot_length_cm: float = 26.5,
    foot_width_cm: float = 10.1,
    include_a4: bool = True,
    clip_a4: bool = False,
    perspective_tilt: float = 0.0,
    blur_sigma: float = 0.0,
    brightness_scale: float = 1.0,
    brightness_bias: float = 0.0,
    exif_rotate_90: bool = False,
    landscape_a4: bool = False,
    a4_position: str = 'left',
    foot_angle_deg: float = 0.0,
    cast_shadow: bool = False,
    omit_foot: bool = False,
) -> bytes:
    """
    Generate a textured slate-wood floor scene with A4 paper placed beside
    (left, right, or above) a bare foot of known cm dimensions.
    """
    px_per_cm = 18.0
    canvas_w_cm = 66.0 if abs(foot_angle_deg) > 1.0 or a4_position == 'above' else 54.0
    canvas_h_cm = 72.0 if a4_position == 'above' else 48.0
    w = int(round(canvas_w_cm * px_per_cm))
    h = int(round(canvas_h_cm * px_per_cm))

    rng = np.random.default_rng(42)
    # Dark warm slate-wood floor with subtle grain
    floor = np.zeros((h, w, 3), dtype=np.uint8)
    floor[:, :] = (62, 70, 82)  # BGR matte dark wood/slate
    grain = rng.normal(0, 4.5, (h, w, 1)).astype(np.float32)
    floor = np.clip(floor.astype(np.float32) + grain, 0, 255).astype(np.uint8)

    a4_w_cm = 29.7 if landscape_a4 else 21.0
    a4_h_cm = 21.0 if landscape_a4 else 29.7

    if a4_position == 'right':
        foot_cx_cm = 14.0
        foot_cy_cm = 23.0
        ax0_cm = foot_cx_cm + foot_width_cm * 0.5 + 4.5
        ay0_cm = 7.0
    elif a4_position == 'above':
        ax0_cm = 18.0
        ay0_cm = 4.5
        foot_cx_cm = 30.0
        foot_cy_cm = ay0_cm + a4_h_cm + 5.0 + foot_length_cm * 0.5
    else:  # 'left'
        ax0_cm = 5.0
        ay0_cm = 7.0
        foot_cx_cm = ax0_cm + a4_w_cm + 4.0 + max(foot_width_cm, foot_length_cm if abs(foot_angle_deg) > 40 else foot_width_cm) * 0.5
        foot_cy_cm = ay0_cm + a4_h_cm * 0.5

    if include_a4:
        ax0 = -35 if clip_a4 else int(round(ax0_cm * px_per_cm))
        ay0 = int(round(ay0_cm * px_per_cm))
        ax1 = ax0 + int(round(a4_w_cm * px_per_cm))
        ay1 = ay0 + int(round(a4_h_cm * px_per_cm))
        cv2.rectangle(floor, (max(0, ax0), max(0, ay0)), (min(w - 1, ax1), min(h - 1, ay1)), (242, 243, 245), -1)

    if not omit_foot:
        # Draw canonical vertical foot centered on temp mask, then rotate cleanly around center
        foot_center_x = foot_cx_cm * px_per_cm
        foot_bottom_y = foot_cy_cm * px_per_cm + (foot_length_cm * 0.5) * px_per_cm
        foot_mask = _draw_realistic_foot_mask(
            h, w, foot_center_x, foot_bottom_y, foot_length_cm, foot_width_cm, px_per_cm
        )
        if abs(foot_angle_deg) > 0.1:
            rot_m = cv2.getRotationMatrix2D((foot_center_x, foot_cy_cm * px_per_cm), foot_angle_deg, 1.0)
            foot_mask = cv2.warpAffine(foot_mask, rot_m, (w, h), flags=cv2.INTER_NEAREST)

        if cast_shadow:
            # Simulate a directional cast shadow extending laterally from the foot onto the floor
            sh_m = np.float32([[1, 0, int(round(3.8 * px_per_cm))], [0, 1, int(round(0.6 * px_per_cm))]])
            sh_mask = cv2.warpAffine(foot_mask, sh_m, (w, h))
            shadow_only = (sh_mask > 0) & (foot_mask == 0)
            floor[shadow_only] = np.clip(floor[shadow_only].astype(np.float32) * 0.45, 0, 255).astype(np.uint8)

        # Warm skin tone (BGR) with gentle shading variation
        skin = np.zeros_like(floor, dtype=np.float32)
        skin[:, :] = (148, 178, 224)
        yy = np.linspace(-8.0, 8.0, h, dtype=np.float32)[:, None, None]
        skin = np.clip(skin + yy, 0, 255).astype(np.uint8)
        floor[foot_mask > 0] = skin[foot_mask > 0]

    if perspective_tilt > 0:
        src = np.array([[0, 0], [w, 0], [w, h], [0, h]], dtype=np.float32)
        inset = perspective_tilt * w
        dst = np.array([
            [inset * 0.9, inset * 0.35],
            [w - inset * 0.85, inset * 0.45],
            [w - inset * 0.12, h - inset * 0.2],
            [inset * 0.15, h - inset * 0.15],
        ], dtype=np.float32)
        M = cv2.getPerspectiveTransform(src, dst)
        floor = cv2.warpPerspective(floor, M, (w, h), borderValue=(62, 70, 82))

    if blur_sigma > 0:
        k = int(max(3, round(blur_sigma * 4) | 1))
        floor = cv2.GaussianBlur(floor, (k, k), blur_sigma)

    if brightness_scale != 1.0 or brightness_bias != 0.0:
        floor = np.clip(floor.astype(np.float32) * brightness_scale + brightness_bias, 0, 255).astype(np.uint8)

    if exif_rotate_90:
        # Rotate canvas 90 CCW and write EXIF Orientation=6 (90 CW to restore)
        rot_bgr = cv2.rotate(floor, cv2.ROTATE_90_COUNTERCLOCKWISE)
        pil_img = Image.fromarray(cv2.cvtColor(rot_bgr, cv2.COLOR_BGR2RGB))
        exif = pil_img.getexif()
        exif[0x0112] = 6
        buf = io.BytesIO()
        pil_img.save(buf, format='JPEG', quality=95, exif=exif)
        return buf.getvalue()

    ok, enc = cv2.imencode('.jpg', floor, [cv2.IMWRITE_JPEG_QUALITY, 95])
    assert ok
    return enc.tobytes()


@pytest.mark.parametrize('expected_len,expected_wid,landscape_a4', [
    (24.5, 9.4, False),
    (26.5, 10.1, False),
    (28.2, 10.6, True),
])
def test_known_dimension_synthetic_measurements(expected_len, expected_wid, landscape_a4):
    img_bytes = _make_synthetic_scene(
        foot_length_cm=expected_len,
        foot_width_cm=expected_wid,
        landscape_a4=landscape_a4,
    )
    res = measure_foot_from_bytes(img_bytes, reference_type='a4', include_preview=True)
    assert res['success'] is True, res
    assert res['calibrated'] is True
    assert res['confidence_level'] in ('high', 'medium')
    assert abs(res['foot_length_cm'] - expected_len) <= 0.5, (
        f"Length error too large: got {res['foot_length_cm']}, expected {expected_len}"
    )
    assert abs(res['foot_width_cm'] - expected_wid) <= 0.5, (
        f"Width error too large: got {res['foot_width_cm']}, expected {expected_wid}"
    )
    assert res['annotated_preview'].startswith('data:image/jpeg;base64,')


def test_perspective_distortion_homography_recovery():
    expected_len, expected_wid = 26.5, 10.1
    img_bytes = _make_synthetic_scene(
        foot_length_cm=expected_len,
        foot_width_cm=expected_wid,
        perspective_tilt=0.14,
    )
    res = measure_foot_from_bytes(img_bytes)
    assert res['success'] is True, res
    assert res['calibrated'] is True
    assert abs(res['foot_length_cm'] - expected_len) <= 0.8, (
        f"Perspective-rectified length off: got {res['foot_length_cm']}, expected {expected_len}"
    )
    assert abs(res['foot_width_cm'] - expected_wid) <= 0.7


def test_exif_orientation_normalization():
    img_bytes = _make_synthetic_scene(foot_length_cm=25.8, foot_width_cm=9.8, exif_rotate_90=True)
    res = measure_foot_from_bytes(img_bytes)
    assert res['success'] is True, res
    assert abs(res['foot_length_cm'] - 25.8) <= 0.5
    assert abs(res['foot_width_cm'] - 9.8) <= 0.5


def test_missing_a4_reference_fails_safely():
    img_bytes = _make_synthetic_scene(include_a4=False)
    res = measure_foot_from_bytes(img_bytes)
    assert res['success'] is False
    assert res['calibrated'] is False
    assert res['foot_length_cm'] is None
    assert res['confidence_level'] == 'low'
    assert len(res['warnings']) >= 1


def test_partially_visible_clipped_a4_rejected():
    img_bytes = _make_synthetic_scene(clip_a4=True)
    res = measure_foot_from_bytes(img_bytes)
    assert res['success'] is False
    assert res['calibrated'] is False
    assert res['confidence_level'] == 'low'
    assert any('corner' in w.lower() or 'a4' in w.lower() for w in res['warnings'])


def test_severely_blurred_image_rejected_with_warning():
    img_bytes = _make_synthetic_scene(blur_sigma=9.0)
    res = measure_foot_from_bytes(img_bytes)
    assert res['confidence_level'] != 'high'
    assert res['success'] is False or any('blur' in w.lower() for w in res['warnings'])


def test_poor_lighting_dark_and_overexposed_rejected():
    dark_bytes = _make_synthetic_scene(brightness_scale=0.14)
    dark_res = measure_foot_from_bytes(dark_bytes)
    assert dark_res['success'] is False
    assert dark_res['confidence_level'] == 'low'
    assert any('dark' in w.lower() or 'contrast' in w.lower() for w in dark_res['warnings'])

    bright_bytes = _make_synthetic_scene(brightness_scale=1.0, brightness_bias=210.0)
    bright_res = measure_foot_from_bytes(bright_bytes)
    assert bright_res['success'] is False
    assert bright_res['confidence_level'] == 'low'
    assert any('overexposed' in w.lower() or 'contrast' in w.lower() for w in bright_res['warnings'])


def test_invalid_or_corrupt_images_and_unsupported_reference():
    assert measure_foot_from_bytes(b'')['success'] is False
    assert measure_foot_from_bytes(b'not-an-image-at-all')['success'] is False

    tiny_buf = io.BytesIO()
    Image.new('RGB', (120, 120), (200, 200, 200)).save(tiny_buf, format='PNG')
    tiny_res = measure_foot_from_bytes(tiny_buf.getvalue())
    assert tiny_res['success'] is False
    assert 'too low' in (tiny_res['error'] or '').lower()

    bad_ref = measure_foot_from_bytes(tiny_buf.getvalue(), reference_type='banana')
    assert bad_ref['success'] is False


def test_existing_size_guide_unchanged():
    app = create_app()
    app.config['TESTING'] = True
    client = app.test_client()

    get_resp = client.get('/size-guide')
    assert get_resp.status_code == 200
    assert b'Shoe Size Guide' in get_resp.data

    post_resp = client.post('/size-guide/find', json={'cm': 26.5})
    assert post_resp.status_code == 200
    data = post_resp.get_json()
    assert data['success'] is True
    assert data['size']['eu'] == 42


@pytest.mark.parametrize('shape_name,length_cm,width_cm', [
    ('narrow', 23.5, 8.2),
    ('wide', 27.5, 11.4),
])
def test_diverse_foot_shapes_narrow_and_wide(shape_name, length_cm, width_cm):
    res = measure_foot_from_bytes(
        _make_synthetic_scene(foot_length_cm=length_cm, foot_width_cm=width_cm)
    )
    assert res['success'] is True, f'{shape_name}: {res}'
    assert abs(res['foot_length_cm'] - length_cm) <= 0.45
    assert abs(res['foot_width_cm'] - width_cm) <= 0.40


@pytest.mark.parametrize('angle_deg', [25.0, 90.0])
def test_rotated_foot_orientations_relative_to_a4(angle_deg):
    res = measure_foot_from_bytes(
        _make_synthetic_scene(foot_length_cm=26.2, foot_width_cm=9.9, foot_angle_deg=angle_deg)
    )
    assert res['success'] is True, f'angle={angle_deg}: {res}'
    assert abs(res['foot_length_cm'] - 26.2) <= 0.50
    assert abs(res['foot_width_cm'] - 9.9) <= 0.45


@pytest.mark.parametrize('a4_pos', ['left', 'right', 'above'])
def test_a4_reference_positions_around_foot(a4_pos):
    res = measure_foot_from_bytes(
        _make_synthetic_scene(foot_length_cm=25.6, foot_width_cm=9.7, a4_position=a4_pos)
    )
    assert res['success'] is True, f'a4_position={a4_pos}: {res}'
    assert abs(res['foot_length_cm'] - 25.6) <= 0.45
    assert abs(res['foot_width_cm'] - 9.7) <= 0.40


def test_cast_shadow_reduces_reliability_or_flags_warning():
    res = measure_foot_from_bytes(
        _make_synthetic_scene(foot_length_cm=26.5, foot_width_cm=10.1, cast_shadow=True)
    )
    assert res['confidence_level'] != 'high'
    assert any('shadow' in w.lower() for w in res['warnings'])
    if res['success']:
        assert abs(res['foot_length_cm'] - 26.5) <= 0.5
        assert abs(res['foot_width_cm'] - 10.1) <= 0.5


def test_segmentation_failure_empty_floor_with_a4_only():
    res = measure_foot_from_bytes(_make_synthetic_scene(omit_foot=True))
    assert res['success'] is False
    assert res['calibrated'] is True
    assert res['foot_length_cm'] is None
    assert res['confidence_level'] == 'low'
    assert any('foot outline' in w.lower() or 'isolate' in w.lower() for w in res['warnings'])


def test_confidence_semantics_and_tilt_downgrade():
    steep = measure_foot_from_bytes(
        _make_synthetic_scene(foot_length_cm=26.0, foot_width_cm=10.0, perspective_tilt=0.19)
    )
    assert steep.get('confidence_note')
    # Steep tilt >= 0.16 must never return high confidence
    assert steep['confidence_level'] != 'high'

