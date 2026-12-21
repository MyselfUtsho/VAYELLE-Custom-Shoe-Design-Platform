"""
VAYELLE — Standalone Local Real-Image Foot Measurement Validation Utility.

Runs the local OpenCV foot measurement engine (app.services.foot_measure_service)
on a local foot photo, saves an annotated rectified measurement preview,
reports confidence/warnings, and computes real error vs. optional manually
measured ground-truth length and width (cm).

Strictly local: never uploads images or connects to external services, and
does not require live camera access.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import sys
from pathlib import Path
from typing import Any, Dict, Optional

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.services.foot_measure_service import measure_foot_from_bytes  # noqa: E402

DEFAULT_OUT_DIR = PROJECT_ROOT / 'validation_outputs'


def _save_preview_data_url(data_url: str, dest_path: Path) -> Optional[Path]:
    """Decode a data:image/jpeg;base64,... URL into a local JPEG file."""
    if not data_url or ',' not in data_url:
        return None
    try:
        _, b64_part = data_url.split(',', 1)
        raw = base64.b64decode(b64_part)
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        dest_path.write_bytes(raw)
        return dest_path
    except Exception:
        return None


def _compute_ground_truth_errors(
    est_len: Optional[float],
    est_wid: Optional[float],
    true_len: Optional[float],
    true_wid: Optional[float],
) -> Dict[str, Any]:
    errors: Dict[str, Any] = {}
    if true_len is not None and est_len is not None:
        diff = round(float(est_len) - float(true_len), 2)
        errors['length_error_cm'] = diff
        errors['length_abs_error_cm'] = round(abs(diff), 2)
        if true_len > 0:
            errors['length_error_pct'] = round((abs(diff) / float(true_len)) * 100.0, 2)
    if true_wid is not None and est_wid is not None:
        wdiff = round(float(est_wid) - float(true_wid), 2)
        errors['width_error_cm'] = wdiff
        errors['width_abs_error_cm'] = round(abs(wdiff), 2)
        if true_wid > 0:
            errors['width_error_pct'] = round((abs(wdiff) / float(true_wid)) * 100.0, 2)
    return errors


def validate_local_image(
    image_path: str | Path,
    true_length_cm: Optional[float] = None,
    true_width_cm: Optional[float] = None,
    out_dir: Optional[str | Path] = None,
    reference_type: str = 'a4',
) -> Dict[str, Any]:
    """
    Validate a local foot image file using foot_measure_service.py, save the
    annotated preview and JSON summary report locally, and compute error margins
    when manual ground-truth measurements are provided.
    """
    src_path = Path(image_path).expanduser().resolve()
    if not src_path.exists() or not src_path.is_file():
        return {
            'file_found': False,
            'success': False,
            'calibrated': False,
            'image_path': str(src_path),
            'foot_length_cm': None,
            'foot_width_cm': None,
            'confidence_score': 0.0,
            'confidence_level': 'low',
            'confidence_note': '',
            'warnings': [f'Image file not found: {src_path}'],
            'error': f'Image file not found: {src_path}',
            'ground_truth': {
                'length_cm': true_length_cm,
                'width_cm': true_width_cm,
            },
            'errors': {},
            'annotated_preview_path': None,
            'report_path': None,
        }

    try:
        image_bytes = src_path.read_bytes()
    except OSError as exc:
        return {
            'file_found': False,
            'success': False,
            'calibrated': False,
            'image_path': str(src_path),
            'foot_length_cm': None,
            'foot_width_cm': None,
            'confidence_score': 0.0,
            'confidence_level': 'low',
            'confidence_note': '',
            'warnings': [f'Could not read image: {exc}'],
            'error': f'Could not read image: {exc}',
            'ground_truth': {
                'length_cm': true_length_cm,
                'width_cm': true_width_cm,
            },
            'errors': {},
            'annotated_preview_path': None,
            'report_path': None,
        }

    cv_res = measure_foot_from_bytes(image_bytes, reference_type=reference_type, include_preview=True)

    output_dir = Path(out_dir).expanduser().resolve() if out_dir else DEFAULT_OUT_DIR
    output_dir.mkdir(parents=True, exist_ok=True)
    safe_stem = ''.join(ch if (ch.isalnum() or ch in '-_') else '_' for ch in src_path.stem) or 'foot_photo'

    preview_url = cv_res.get('annotated_preview') or ''
    saved_preview = _save_preview_data_url(preview_url, output_dir / f'annotated_{safe_stem}.jpg')

    errors = _compute_ground_truth_errors(
        cv_res.get('foot_length_cm'),
        cv_res.get('foot_width_cm'),
        true_length_cm,
        true_width_cm,
    )

    report: Dict[str, Any] = {
        'file_found': True,
        'success': bool(cv_res.get('success')),
        'calibrated': bool(cv_res.get('calibrated')),
        'image_path': str(src_path),
        'foot_length_cm': cv_res.get('foot_length_cm'),
        'foot_width_cm': cv_res.get('foot_width_cm'),
        'confidence_score': cv_res.get('confidence_score', 0.0),
        'confidence_level': cv_res.get('confidence_level', 'low'),
        'confidence_note': cv_res.get('confidence_note', ''),
        'warnings': list(cv_res.get('warnings') or []),
        'error': cv_res.get('error'),
        'quality': cv_res.get('quality') or {},
        'calibration': cv_res.get('calibration') or {},
        'segmentation': cv_res.get('segmentation') or {},
        'ground_truth': {
            'length_cm': true_length_cm,
            'width_cm': true_width_cm,
        },
        'errors': errors,
        'annotated_preview_path': str(saved_preview) if saved_preview else None,
        'report_path': str(output_dir / f'report_{safe_stem}.json'),
    }

    report_file = Path(report['report_path'])
    report_file.write_text(json.dumps(report, indent=2), encoding='utf-8')
    return report


def _pick_image_dialog() -> Optional[str]:
    """Open a local OS file picker (no camera required)."""
    import tkinter as tk
    from tkinter import filedialog

    root = tk.Tk()
    root.withdraw()
    try:
        root.attributes('-topmost', True)
    except Exception:
        pass
    selected = filedialog.askopenfilename(
        title='Select a local foot photo (JPG / PNG / WebP)',
        filetypes=[('Image files', '*.jpg *.jpeg *.png *.webp *.bmp'), ('All files', '*.*')],
    )
    root.destroy()
    return selected or None


def _prompt_optional_float(label: str) -> Optional[float]:
    raw = input(label).strip()
    if not raw:
        return None
    try:
        return float(raw)
    except ValueError:
        print(f'Ignoring invalid numeric input "{raw}".')
        return None


def _print_report(res: Dict[str, Any]) -> None:
    print('\n=== VAYELLE Local Foot Measurement Validation ===')
    print(f"Image Path        : {res.get('image_path')}")
    print(f"Processing Status : {'SUCCESS' if res.get('success') else 'FAILED / UNRELIABLE'}")
    print(f"A4 Calibrated     : {'Yes' if res.get('calibrated') else 'No'}")
    if res.get('foot_length_cm') is not None:
        print(f"Estimated Length  : {res['foot_length_cm']:.2f} cm")
    else:
        print('Estimated Length  : N/A')
    if res.get('foot_width_cm') is not None:
        print(f"Estimated Width   : {res['foot_width_cm']:.2f} cm")
    else:
        print('Estimated Width   : N/A')
    print(f"Confidence        : {res.get('confidence_score', 0.0):.2f} ({res.get('confidence_level', 'low')})")
    if res.get('confidence_note'):
        print(f"Note              : {res['confidence_note']}")
    if res.get('error'):
        print(f"Failure Reason    : {res['error']}")
    warnings = res.get('warnings') or []
    if warnings:
        print('Warnings          :')
        for w in warnings:
            print(f'  - {w}')

    gt = res.get('ground_truth') or {}
    errs = res.get('errors') or {}
    if gt.get('length_cm') is not None or gt.get('width_cm') is not None:
        print('Ground-Truth Comparison:')
        if gt.get('length_cm') is not None:
            print(f"  Manual Length   : {gt['length_cm']:.2f} cm")
            if 'length_error_cm' in errs:
                print(f"  Length Error    : {errs['length_error_cm']:+.2f} cm (abs {errs['length_abs_error_cm']:.2f} cm / {errs.get('length_error_pct', 0):.2f}%)")
            else:
                print('  Length Error    : Not computed (no estimated length)')
        if gt.get('width_cm') is not None:
            print(f"  Manual Width    : {gt['width_cm']:.2f} cm")
            if 'width_error_cm' in errs:
                print(f"  Width Error     : {errs['width_error_cm']:+.2f} cm (abs {errs['width_abs_error_cm']:.2f} cm / {errs.get('width_error_pct', 0):.2f}%)")
            else:
                print('  Width Error     : Not computed (no estimated width)')

    print(f"Annotated Preview : {res.get('annotated_preview_path') or 'Not generated'}")
    print(f"JSON Report       : {res.get('report_path') or 'Not saved'}\n")


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description='Validate VAYELLE local OpenCV foot measurement on a local image.'
    )
    parser.add_argument('--image', '-i', help='Path to a local foot photo (JPG/PNG/WebP).')
    parser.add_argument('--pick', action='store_true', help='Open a file picker dialog to select a local photo.')
    parser.add_argument('--true-length', type=float, default=None, help='Optional manual ground-truth foot length (cm).')
    parser.add_argument('--true-width', type=float, default=None, help='Optional manual ground-truth forefoot width (cm).')
    parser.add_argument('--out-dir', default=None, help='Directory to save annotated preview & JSON report.')
    parser.add_argument('--open', action='store_true', help='Open the saved annotated preview image when finished.')
    parser.add_argument('--json', action='store_true', help='Output JSON summary.')
    parser.add_argument('--non-interactive', action='store_true', help='Never prompt stdin.')

    args = parser.parse_args(argv)
    image_path = args.image

    if not image_path and args.pick:
        image_path = _pick_image_dialog()

    if not image_path and not args.non_interactive:
        raw = input('Enter path to local foot image (or drag & drop file here): ').strip().strip('"').strip("'")
        image_path = raw or None

    if not image_path:
        msg = {'file_found': False, 'success': False, 'error': 'No image path provided.'}
        print(json.dumps(msg, indent=2) if args.json else 'Error: No image path provided.')
        return 1

    true_len = args.true_length
    true_wid = args.true_width
    if not args.non_interactive and not args.json and true_len is None and true_wid is None:
        true_len = _prompt_optional_float('Optional manual foot length in cm (press Enter to skip): ')
        true_wid = _prompt_optional_float('Optional manual forefoot width in cm (press Enter to skip): ')

    result = validate_local_image(
        image_path=image_path,
        true_length_cm=true_len,
        true_width_cm=true_wid,
        out_dir=args.out_dir,
    )

    if args.json:
        print(json.dumps(result, indent=2))
    else:
        _print_report(result)

    if args.open and result.get('annotated_preview_path') and hasattr(os, 'startfile'):
        try:
            os.startfile(result['annotated_preview_path'])  # type: ignore[attr-defined]
        except OSError:
            pass

    return 0 if result.get('file_found') else 1


if __name__ == '__main__':
    raise SystemExit(main())
