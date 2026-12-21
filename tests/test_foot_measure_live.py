import io
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import app.db as app_db
from app import create_app
from app.services.foot_measure_service import (
    analyze_live_frame_bytes,
    measure_foot_from_bytes,
    segment_foot_no_reference,
)


def _make_bare_foot_frame_no_a4(
    width_px: int = 640,
    height_px: int = 480,
    foot_length_cm: float = 26.5,
    foot_width_cm: float = 10.1,
    px_per_cm: float = 12.0,
    include_foot: bool = True,
) -> bytes:
    """Create a synthetic bare-foot frame on a matte dark floor with NO A4 paper."""
    canvas = np.full((height_px, width_px, 3), (48, 52, 58), dtype=np.uint8)
    # Subtle matte floor grain
    rng = np.random.default_rng(7)
    noise = rng.integers(-6, 7, size=canvas.shape, dtype=np.int16)
    canvas = np.clip(canvas.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    # Textured subtle floor tile lines so empty floor has realistic lighting/contrast without a foot
    for x_line in range(60, width_px, 120):
        cv2.line(canvas, (x_line, 0), (x_line, height_px), (68, 72, 78), 2)
    for y_line in range(60, height_px, 120):
        cv2.line(canvas, (0, y_line), (width_px, y_line), (68, 72, 78), 2)

    if include_foot:
        cx, cy = width_px // 2, height_px // 2
        len_px = int(round(foot_length_cm * px_per_cm))
        wid_px = int(round(foot_width_cm * px_per_cm))
        foot_mask = np.zeros((height_px, width_px), dtype=np.uint8)
        top_y = cy - len_px // 2
        bot_y = top_y + len_px
        heel_r = max(12, int(round(wid_px * 0.34)))
        ball_r_x = max(18, int(round(wid_px * 0.50)))
        ball_r_y = max(24, int(round(len_px * 0.25)))
        toe_y = top_y + int(round(len_px * 0.14))

        cv2.circle(foot_mask, (cx, bot_y - heel_r), heel_r, 255, -1)
        ball_y = top_y + int(round(len_px * 0.32))
        cv2.ellipse(foot_mask, (cx, ball_y), (ball_r_x, ball_r_y), 0, 0, 360, 255, -1)
        hull_pts = np.array([
            [cx - heel_r, bot_y - heel_r],
            [cx + heel_r, bot_y - heel_r],
            [cx + ball_r_x, ball_y],
            [cx - ball_r_x, ball_y],
        ], dtype=np.int32)
        cv2.fillConvexPoly(foot_mask, hull_pts, 255)
        cv2.ellipse(foot_mask, (cx, toe_y), (max(14, int(ball_r_x * 0.86)), max(12, toe_y - top_y)), 0, 0, 360, 255, -1)

        skin = np.full_like(canvas, (152, 178, 224))
        canvas[foot_mask > 0] = skin[foot_mask > 0]
    else:
        # Subtle multi-tone floor plank gradient so contrast_std passes without mimicking a foot
        for r in range(0, height_px, 40):
            tone = 42 if (r // 40) % 2 == 0 else 86
            canvas[r:r + 38, :] = (tone, tone + 4, tone + 8)

    ok, buf = cv2.imencode('.jpg', canvas, [cv2.IMWRITE_JPEG_QUALITY, 92])
    assert ok
    return buf.tobytes()


def test_segment_foot_no_reference_and_uncalibrated_honesty():
    frame_bytes = _make_bare_foot_frame_no_a4(foot_length_cm=26.5, foot_width_cm=10.1, px_per_cm=12.0)
    res_uncal = analyze_live_frame_bytes(frame_bytes, px_per_cm=None)
    assert res_uncal['foot_detected'] is True
    assert res_uncal['calibrated'] is False
    assert res_uncal['success'] is False
    # Never invent centimeter values from pixels without calibration
    assert res_uncal['foot_length_cm'] is None
    assert res_uncal['foot_width_cm'] is None
    assert len(res_uncal['contour_norm']) >= 6
    assert res_uncal['axis_norm'] is not None
    assert 'calibration required' in res_uncal['guidance'].lower()


def test_analyze_live_frame_calibrated_returns_real_dimensions():
    px_per_cm = 12.0
    frame_bytes = _make_bare_foot_frame_no_a4(foot_length_cm=26.5, foot_width_cm=10.1, px_per_cm=px_per_cm)
    res = analyze_live_frame_bytes(frame_bytes, px_per_cm=px_per_cm, calibration_method='camera_height')
    assert res['foot_detected'] is True
    assert res['calibrated'] is True
    assert res['success'] is True
    assert res['confidence_level'] in ('high', 'medium')
    assert abs(res['foot_length_cm'] - 26.5) <= 0.6
    assert abs(res['foot_width_cm'] - 10.1) <= 0.5
    assert 'updating' in res['guidance'].lower()


def test_live_frame_empty_floor_guides_user_and_tilt_flags():
    empty_frame = _make_bare_foot_frame_no_a4(include_foot=False)
    res_empty = analyze_live_frame_bytes(empty_frame, px_per_cm=12.0)
    assert res_empty['foot_detected'] is False
    assert res_empty['foot_length_cm'] is None
    assert 'position your foot' in res_empty['guidance'].lower()

    # Large camera tilt warns user to keep phone level / foot flat
    foot_frame = _make_bare_foot_frame_no_a4(foot_length_cm=26.5, foot_width_cm=10.1, px_per_cm=12.0)
    res_tilt = analyze_live_frame_bytes(foot_frame, px_per_cm=12.0, tilt_deg=35.0)
    assert res_tilt['foot_detected'] is True
    assert 'flat' in res_tilt['guidance'].lower() or any('level' in w.lower() for w in res_tilt['warnings'])


def test_live_frame_and_no_a4_upload_routes_with_no_db_writes(monkeypatch):
    def _forbid_db(*args, **kwargs):
        raise AssertionError('MongoDB should not be touched by live frame measurement')

    app = create_app()
    app.config['TESTING'] = True
    client = app.test_client()

    frame_bytes = _make_bare_foot_frame_no_a4(foot_length_cm=26.5, foot_width_cm=10.1, px_per_cm=12.0)

    with monkeypatch.context() as mp:
        mp.setattr(app_db, 'get_db', _forbid_db)
        mp.setattr(app_db, 'get_shoes_collection', _forbid_db)

        # Uncalibrated live frame -> outline only, no invented size
        r_uncal = client.post(
            '/api/foot-measure/live-frame',
            data={'frame': (io.BytesIO(frame_bytes), 'live.jpg', 'image/jpeg'), 'calibration_method': 'none'},
            content_type='multipart/form-data',
        )
        assert r_uncal.status_code == 200
        d_u = r_uncal.get_json()
        assert d_u['foot_detected'] is True
        assert d_u['calibrated'] is False
        assert d_u['foot_length_cm'] is None
        assert d_u['recommended_size'] is None

        # Calibrated live frame -> returns cm + VAYELLE size chart recommendation
        r_cal = client.post(
            '/api/foot-measure/live-frame',
            data={
                'frame': (io.BytesIO(frame_bytes), 'live.jpg', 'image/jpeg'),
                'px_per_cm': '12.0',
                'calibration_method': 'camera_height',
            },
            content_type='multipart/form-data',
        )
        assert r_cal.status_code == 200
        d_c = r_cal.get_json()
        assert d_c['success'] is True
        assert d_c['calibrated'] is True
        assert abs(d_c['foot_length_cm'] - 26.5) <= 0.6
        assert d_c['recommended_size'] is not None
        assert d_c['recommended_size']['eu'] in (41, 42, 43)

        # Upload workflow without A4 (`reference_type='none'`)
        r_up = client.post(
            '/api/foot-measure/analyze',
            data={
                'foot_image': (io.BytesIO(frame_bytes), 'upload_no_a4.jpg', 'image/jpeg'),
                'reference_type': 'none',
                'include_preview': 'true',
            },
            content_type='multipart/form-data',
        )
        assert r_up.status_code == 200
        d_up = r_up.get_json()
        assert d_up['foot_detected'] is True
        assert d_up['calibrated'] is False
        assert d_up['foot_length_cm'] is None
        assert d_up['annotated_preview'].startswith('data:image/jpeg;base64,')

    # Check frontend defaults to Live Camera & removes mandatory A4 copy
    page = client.get('/foot-measure')
    assert page.status_code == 200
    html = page.get_data(as_text=True)
    assert 'Live Camera Tracking · No A4 Required' in html
    assert 'id="fmLiveOverlay"' in html
    assert 'id="fmCalibrationBox"' in html
    assert 'id="fmLiveHud"' in html
