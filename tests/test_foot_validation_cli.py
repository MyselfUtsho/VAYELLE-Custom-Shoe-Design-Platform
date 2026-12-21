import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.validate_foot_measurement import validate_local_image
from tests.test_foot_measure import _make_synthetic_scene


def test_validation_utility_saves_preview_and_computes_ground_truth_errors(tmp_path):
    photo_path = tmp_path / 'sample_foot.jpg'
    photo_path.write_bytes(_make_synthetic_scene(foot_length_cm=26.5, foot_width_cm=10.1))

    out_dir = tmp_path / 'out'
    res = validate_local_image(
        image_path=photo_path,
        true_length_cm=26.5,
        true_width_cm=10.1,
        out_dir=out_dir,
    )

    assert res['file_found'] is True
    assert res['success'] is True
    assert res['calibrated'] is True
    assert res['foot_length_cm'] is not None
    assert res['foot_width_cm'] is not None
    assert res['ground_truth'] == {'length_cm': 26.5, 'width_cm': 10.1}
    assert 'length_error_cm' in res['errors']
    assert 'width_error_cm' in res['errors']
    assert abs(res['errors']['length_error_cm']) <= 0.35
    assert abs(res['errors']['width_error_cm']) <= 0.30

    preview_path = Path(res['annotated_preview_path'])
    report_path = Path(res['report_path'])
    assert preview_path.exists() and preview_path.stat().st_size > 1000
    assert report_path.exists()
    saved = json.loads(report_path.read_text(encoding='utf-8'))
    assert saved['errors']['length_error_cm'] == res['errors']['length_error_cm']


def test_validation_cli_subprocess_json_and_unreliable_photo(tmp_path):
    bad_photo = tmp_path / 'no_paper.jpg'
    bad_photo.write_bytes(_make_synthetic_scene(include_a4=False))
    out_dir = tmp_path / 'cli_out'

    proc = subprocess.run(
        [
            sys.executable,
            str(ROOT / 'scripts' / 'validate_foot_measurement.py'),
            '--image', str(bad_photo),
            '--true-length', '26.5',
            '--out-dir', str(out_dir),
            '--non-interactive',
            '--json',
        ],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
    )
    assert proc.returncode == 0
    payload = json.loads(proc.stdout)
    assert payload['file_found'] is True
    assert payload['success'] is False
    assert payload['calibrated'] is False
    assert payload['errors'] == {}
    assert len(payload['warnings']) >= 1


def test_validation_missing_file_returns_clean_error(tmp_path):
    missing = tmp_path / 'does_not_exist.jpg'
    res = validate_local_image(missing, out_dir=tmp_path)
    assert res['file_found'] is False
    assert res['success'] is False
    assert 'not found' in (res['error'] or '').lower()

    proc = subprocess.run(
        [
            sys.executable,
            str(ROOT / 'scripts' / 'validate_foot_measurement.py'),
            '--image', str(missing),
            '--non-interactive',
            '--json',
        ],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
    )
    assert proc.returncode == 1
