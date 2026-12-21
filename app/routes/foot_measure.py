"""
Independent Flask Blueprint for Automatic Foot Measurement (Phase 2).

Provides the stateless, privacy-preserving image analysis endpoint
`POST /api/foot-measure/analyze` backed by `app.services.foot_measure_service`.
Raw uploaded images are processed strictly in memory and never stored to disk
or saved to MongoDB. Does not modify or replace the existing Size Guide.
"""

from __future__ import annotations

import io
import math
from typing import List, Optional, Tuple

from PIL import Image
from flask import Blueprint, jsonify, render_template, request

from app.auth_utils import get_current_user
from app.services.catalog_service import _find_size
from app.services.foot_measure_service import (
    CONFIDENCE_NOTE,
    MAX_PIXELS,
    MAX_UPLOAD_BYTES,
    MIN_WORK_DIM,
    analyze_live_frame_bytes,
    measure_foot_from_bytes,
)

foot_measure_bp = Blueprint('foot_measure', __name__)

_ALLOWED_EXTENSIONS = {'jpg', 'jpeg', 'png', 'webp'}
_ALLOWED_MIMES = {'image/jpeg', 'image/jpg', 'image/png', 'image/webp'}
_MAX_FILE_BYTES = MAX_UPLOAD_BYTES  # 10 MB


def _normalize_ext(filename: str) -> Optional[str]:
    if not filename or '.' not in filename:
        return None
    ext = filename.rsplit('.', 1)[-1].lower().strip()
    if ext not in _ALLOWED_EXTENSIONS:
        return None
    return 'jpg' if ext == 'jpeg' else ext


def _normalize_mime(mimetype: Optional[str]) -> Optional[str]:
    if not mimetype:
        return None
    low = mimetype.split(';', 1)[0].strip().lower()
    if low == 'image/jpeg' or low == 'image/jpg':
        return 'jpg'
    if low == 'image/png':
        return 'png'
    if low == 'image/webp':
        return 'webp'
    return None


def _detect_magic_format(header: bytes) -> Optional[str]:
    """Identify image format ('jpg', 'png', 'webp') strictly from file magic bytes."""
    if len(header) >= 3 and header[:3] == b'\xff\xd8\xff':
        return 'jpg'
    if len(header) >= 8 and header[:8] == b'\x89PNG\r\n\x1a\n':
        return 'png'
    if len(header) >= 12 and header[:4] == b'RIFF' and header[8:12] == b'WEBP':
        return 'webp'
    return None


def _fmt_size(num_bytes: int) -> str:
    return f'{num_bytes / 1024:.1f} KB' if num_bytes < 1_048_576 else f'{num_bytes / 1_048_576:.2f} MB'


def _error_response(
    message: str,
    status_code: int,
    warnings: Optional[List[str]] = None,
) -> Tuple[object, int]:
    warn_list = list(warnings) if warnings is not None else [message]
    return jsonify({
        'success': False,
        'calibrated': False,
        'foot_detected': False,
        'foot_length_cm': None,
        'foot_width_cm': None,
        'confidence_score': 0.0,
        'confidence_level': 'low',
        'quality_warnings': warn_list,
        'confidence_note': CONFIDENCE_NOTE,
        'annotated_preview': '',
        'error': message,
    }), status_code


def _parse_finite_float(raw: object) -> Optional[float]:
    if raw is None or isinstance(raw, bool):
        return None
    if isinstance(raw, str) and not raw.strip():
        return None
    try:
        val = float(raw)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    return val if math.isfinite(val) else None


def _extract_and_validate_upload(
    field_names: Tuple[str, ...] = ('foot_image', 'image', 'frame'),
    min_dim_px: int = MIN_WORK_DIM,
) -> Tuple[Optional[bytes], Optional[Tuple[object, int]]]:
    """
    Validate an incoming multipart image upload strictly in memory (extension,
    MIME header, magic bytes, file size, decode integrity, and dimensions).
    Never writes images to disk.
    """
    upload = None
    for fname in field_names:
        cand = request.files.get(fname)
        if cand is not None:
            upload = cand
            break
    if upload is None or not upload.filename:
        return None, _error_response('No foot image file was provided.', 400)

    ext_fmt = _normalize_ext(upload.filename)
    if ext_fmt is None:
        return None, _error_response(
            'Invalid file extension. Only JPG, JPEG, PNG, and WebP images are accepted.',
            415,
        )

    raw_mime = (upload.mimetype or '').split(';', 1)[0].strip().lower()
    if raw_mime and raw_mime not in ('application/octet-stream', 'binary/octet-stream'):
        if raw_mime not in _ALLOWED_MIMES:
            return None, _error_response(
                f'Unsupported MIME type ({raw_mime}). Only JPEG, PNG, and WebP images are allowed.',
                415,
            )
        mime_fmt = _normalize_mime(raw_mime)
        if mime_fmt and mime_fmt != ext_fmt:
            return None, _error_response(
                'Image MIME type does not match the uploaded file extension.',
                415,
            )

    raw_bytes = upload.stream.read(_MAX_FILE_BYTES + 1)
    if not raw_bytes:
        return None, _error_response('The uploaded image file is empty.', 400)
    if len(raw_bytes) > _MAX_FILE_BYTES:
        max_mb = _MAX_FILE_BYTES // (1024 * 1024)
        return None, _error_response(
            f'File too large ({_fmt_size(len(raw_bytes))}). Maximum allowed size is {max_mb} MB.',
            413,
        )

    magic_fmt = _detect_magic_format(raw_bytes[:16])
    if magic_fmt is None or magic_fmt != ext_fmt:
        return None, _error_response(
            'File content does not match a valid JPG, PNG, or WebP image.',
            415,
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            width, height = img.size
            pil_fmt = (img.format or '').lower()
            img_fmt = 'jpg' if pil_fmt == 'jpeg' else pil_fmt
            if img_fmt != ext_fmt:
                return None, _error_response(
                    'Decoded image format does not match the file extension.',
                    415,
                )
            if width * height > MAX_PIXELS:
                return None, _error_response(
                    'Image dimensions exceed the maximum safe resolution limit (32 MP).',
                    400,
                )
            if min(width, height) < min_dim_px:
                return None, _error_response(
                    f'Image dimensions ({width}x{height}) are too small. Shortest side must be at least {min_dim_px}px.',
                    400,
                )
            img.verify()
    except Exception:
        return None, _error_response(
            'Corrupt or unreadable image file. Please try another photo.',
            415,
        )

    return raw_bytes, None


@foot_measure_bp.route('/foot-measure', methods=['GET'])
def foot_scanner_page():
    """Render the independent VAYELLE Foot Scanner live camera and upload page."""
    return render_template('foot_measure.html', user=get_current_user())


@foot_measure_bp.route('/api/foot-measure/analyze', methods=['POST'])
def analyze_foot_image():
    """
    Validate an uploaded JPG/JPEG/PNG/WebP image in memory, invoke the local
    OpenCV measurement service, and return structured measurement JSON.
    """
    raw_bytes, err_resp = _extract_and_validate_upload(('foot_image', 'image'))
    if err_resp is not None or raw_bytes is None:
        return err_resp

    reference_type = (request.form.get('reference_type') or 'a4').strip().lower()
    raw_preview = (request.form.get('include_preview') or 'true').strip().lower()
    include_preview = raw_preview not in ('false', '0', 'no', 'off')
    px_per_cm = _parse_finite_float(request.form.get('px_per_cm'))

    call_kwargs = {
        'reference_type': reference_type,
        'include_preview': include_preview,
    }
    if px_per_cm is not None:
        call_kwargs['px_per_cm'] = px_per_cm

    cv_res = measure_foot_from_bytes(raw_bytes, **call_kwargs)

    warnings = list(cv_res.get('warnings') or [])
    return jsonify({
        'success': bool(cv_res.get('success')),
        'calibrated': bool(cv_res.get('calibrated')),
        'foot_detected': bool(cv_res.get('foot_detected', cv_res.get('success'))),
        'foot_length_cm': cv_res.get('foot_length_cm'),
        'foot_width_cm': cv_res.get('foot_width_cm'),
        'confidence_score': float(cv_res.get('confidence_score') or 0.0),
        'confidence_level': cv_res.get('confidence_level') or 'low',
        'quality_warnings': warnings,
        'confidence_note': cv_res.get('confidence_note') or CONFIDENCE_NOTE,
        'annotated_preview': cv_res.get('annotated_preview') or '',
        'error': cv_res.get('error'),
    }), 200


@foot_measure_bp.route('/api/foot-measure/live-frame', methods=['POST'])
def analyze_live_frame():
    """
    Stateless real-time camera frame endpoint for Live Camera foot tracking.
    Detects bare foot silhouette without A4 and returns live centimeter values +
    read-only size recommendation ONLY when valid calibration scale (px_per_cm)
    is provided. Never stores frames on disk or in MongoDB.
    """
    raw_bytes, err_resp = _extract_and_validate_upload(('frame', 'foot_image', 'image'))
    if err_resp is not None or raw_bytes is None:
        return err_resp

    px_per_cm = _parse_finite_float(request.form.get('px_per_cm'))
    calibration_method = (request.form.get('calibration_method') or 'none').strip().lower()[:32]
    tilt_deg = _parse_finite_float(request.form.get('tilt_deg'))

    cv_res = analyze_live_frame_bytes(
        raw_bytes,
        px_per_cm=px_per_cm,
        calibration_method=calibration_method,
        tilt_deg=tilt_deg,
    )

    rec_size = None
    if cv_res.get('success') and cv_res.get('calibrated') and cv_res.get('foot_length_cm'):
        rec_size = _find_size(float(cv_res['foot_length_cm']))

    return jsonify({
        'success': bool(cv_res.get('success')),
        'calibrated': bool(cv_res.get('calibrated')),
        'calibration_method': cv_res.get('calibration_method') or 'none',
        'foot_detected': bool(cv_res.get('foot_detected')),
        'foot_length_cm': cv_res.get('foot_length_cm'),
        'foot_width_cm': cv_res.get('foot_width_cm'),
        'length_px': cv_res.get('length_px'),
        'width_px': cv_res.get('width_px'),
        'confidence_score': float(cv_res.get('confidence_score') or 0.0),
        'confidence_level': cv_res.get('confidence_level') or 'low',
        'confidence_note': cv_res.get('confidence_note') or CONFIDENCE_NOTE,
        'guidance': cv_res.get('guidance') or '',
        'quality_warnings': list(cv_res.get('warnings') or []),
        'contour_norm': list(cv_res.get('contour_norm') or []),
        'axis_norm': cv_res.get('axis_norm'),
        'recommended_size': rec_size,
        'error': cv_res.get('error'),
    }), 200


@foot_measure_bp.route('/api/foot-measure/recommend', methods=['POST'])
def recommend_foot_size():
    """
    Recommend a VAYELLE shoe size from confirmed or manually adjusted foot
    measurements using the existing read-only VAYELLE SIZE_CHART / _find_size().
    Does not store personal measurements in MongoDB.
    """
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({
            'success': False,
            'error': 'Invalid JSON payload. Expected foot_length_cm in centimeters.',
        }), 400

    raw_len = data.get('foot_length_cm')
    length_cm = _parse_finite_float(raw_len)
    if length_cm is None:
        return jsonify({
            'success': False,
            'error': 'Please provide a valid numeric foot_length_cm.',
        }), 400

    if not (18.0 <= length_cm <= 34.0):
        return jsonify({
            'success': False,
            'error': 'Foot length must be between 18.0 and 34.0 cm.',
        }), 400

    raw_wid = data.get('foot_width_cm')
    width_cm: Optional[float] = None
    if raw_wid is not None and not (isinstance(raw_wid, str) and not raw_wid.strip()):
        width_cm = _parse_finite_float(raw_wid)
        if width_cm is None:
            return jsonify({
                'success': False,
                'error': 'foot_width_cm must be numeric when provided.',
            }), 400
        if not (5.0 <= width_cm <= 16.0):
            return jsonify({
                'success': False,
                'error': 'Forefoot width must be between 5.0 and 16.0 cm.',
            }), 400

    matched = _find_size(length_cm)
    if not matched:
        return jsonify({
            'success': False,
            'error': 'No matching size found in VAYELLE size chart.',
        }), 404

    return jsonify({
        'success': True,
        'foot_length_cm': round(length_cm, 2),
        'foot_width_cm': round(width_cm, 2) if width_cm is not None else None,
        'recommended_size': matched,
        'size_chart_source': 'VAYELLE Size Chart',
        'width_note': 'Forefoot width is shown as an additional reference; VAYELLE size chart recommendations are mapped from foot length.',
        'error': None,
    }), 200
