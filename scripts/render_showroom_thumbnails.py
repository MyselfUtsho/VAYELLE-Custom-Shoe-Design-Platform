"""Render high-resolution studio-lit side-profile WebP thumbnails from VAYELLE's 3D GLB models.

Uses VAYELLE's Three.js r128 + GLTFLoader + DRACOLoader + Vayelle3DContactShadow pipeline
inside Headless Chrome (WebGL) and saves transparent WebP renders under:
  app/static/images/showroom_previews/<config_or_product_id>.webp
along with manifest.json mapping static GLB configs, dynamic Cloudinary GLB products,
legacy customizable IDs, and preserving any existing image_only_previews / source_types.

Usage:
  py -3.13 scripts/render_showroom_thumbnails.py --only vayelle-runner,genwear-adidas-samba-og,vayelle-heel
  py -3.13 scripts/render_showroom_thumbnails.py --all
"""

from __future__ import annotations

import argparse
import base64
import http.server
import io
import json
import socketserver
import subprocess
import sys
import tempfile
import threading
import urllib.parse
from pathlib import Path

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

APP_DIR = ROOT / 'app'
OUT_DIR = APP_DIR / 'static' / 'images' / 'showroom_previews'
MANIFEST_PATH = OUT_DIR / 'manifest.json'

CHROME_CANDIDATES = [
    Path(r'C:\Program Files\Google\Chrome\Application\chrome.exe'),
    Path(r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'),
    Path(r'C:\Program Files\Microsoft\Edge\Application\msedge.exe'),
    Path(r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'),
]

LEGACY_ID_MAP = {
    '6af34e8d8b606f2441dea532': 'vayelle-runner',
    '6af34e8d8b606f2441dea535': 'vayelle-runner',
    '6af34e8d8b606f2441dea533': 'cloud-street',
    '6af34e8d8b606f2441dea534': 'cloud-street',
}

# Model-specific staging adjustments ONLY for thumbnail photography framing (does not modify GLBs):
# - swapAxis: true -> view along shorter horizontal axis (fixes side-by-side pair GLBs)
# - tiltZ / tiltX: degrees -> level GLBs exported tilted off the floor plane
# - yawDeg: degrees -> fine horizontal rotation alignment for diagonal pairs
# - sideOverride: +1 or -1 -> explicit side camera lock (toe left, heel right)
MODEL_STAGE_OVERRIDES: dict[str, dict] = {
    'imported-air_jordan_1': {'swapAxis': True},
    'imported-caged_heels_v1': {'swapAxis': True},
    'imported-leather_jewel': {'swapAxis': True},
    'imported-leather_shoes': {'swapAxis': True, 'yawDeg': 18},
    'imported-free_shoe_model': {'tiltDeg': 41},
    'imported-adidas_etrusco_libero': {'tiltDeg': -22},
    '6b12e462ec5f0f5e15501eb2': {'tiltDeg': -22},
}

HARNESS_HTML = r"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>VAYELLE Three.js r128 Side-Profile Showroom Renderer</title>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js" crossorigin="anonymous"></script>
  <script src="/static/js/DRACOLoader.js"></script>
  <script src="/static/js/meshopt_decoder.js"></script>
  <script src="/static/js/GLTFLoader.js"></script>
  <script src="/static/js/vayelle_3d_contact_shadow.js"></script>
  <script src="/static/js/shoe_configs.js"></script>
</head>
<body style="margin:0;background:transparent;">
  <canvas id="c" width="900" height="580"></canvas>
  <script>
  (async function () {
    const W = 900, H = 580;
    const canvas = document.getElementById('c');
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    renderer.setSize(W, H, false);
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, W / H, 0.05, 50);

    if (typeof THREE.PMREMGenerator !== 'undefined') {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color(0x3a3530);
        const addPanel = (w, h, pos, color) => {
          const m = new THREE.Mesh(
            new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(color), side: THREE.DoubleSide })
          );
          m.position.set(pos[0], pos[1], pos[2]);
          m.lookAt(0, 0, 0);
          envScene.add(m);
        };
        addPanel(16, 16, [0, 9, 0], 0xf3efe9);
        addPanel(12, 8, [6, 5, 7], 0xfff0dc);
        addPanel(12, 8, [-6, 4, 6], 0xe2e8f0);
        addPanel(12, 6, [0, 4, -8], 0xffcc99);
        const rt = pmrem.fromScene(envScene, 0.04);
        scene.environment = rt.texture;
        pmrem.dispose();
      } catch (e) {
        console.warn('PMREM fallback:', e);
      }
    }

    // Crisp showroom studio lighting matching architectural floating-shelf photography
    const hemi = new THREE.HemisphereLight(0xfaf6f0, 0x3b332d, 0.56);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e8, 1.15);
    key.position.set(2.8, 6.2, 5.2);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xe4ebf4, 0.44);
    fill.position.set(-4.5, 2.8, 4.2);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffb878, 0.72);
    rim.position.set(0.0, 4.2, -5.8);
    scene.add(rim);

    const dracoLoader = new THREE.DRACOLoader();
    dracoLoader.setDecoderPath('/static/draco/');
    const gltfLoader = new THREE.GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);
    if (typeof MeshoptDecoder !== 'undefined' && typeof gltfLoader.setMeshoptDecoder === 'function') {
      if (MeshoptDecoder.ready) await MeshoptDecoder.ready.catch(() => null);
      gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    }

    const contactShadow = (typeof Vayelle3DContactShadow === 'function')
      ? new Vayelle3DContactShadow({ color: 0x090706, opacity: 0.34, blur: 1.8, offsetY: 0.012, resolution: 256 })
      : null;
    if (contactShadow) scene.add(contactShadow.mesh);

    const jobsResp = await fetch('/__jobs');
    const jobsPayload = await jobsResp.json();
    const jobs = jobsPayload.jobs || [];
    const rendered = [];
    const failed = [];

    function loadModel(url) {
      const fetchUrl = /^https?:\/\//i.test(url)
        ? '/__proxy_glb?url=' + encodeURIComponent(url)
        : url;
      return new Promise((resolve, reject) => {
        gltfLoader.load(fetchUrl, resolve, undefined, reject);
      });
    }

    function renderSideView(wrapper, center1, size1, sideSign, stageCfg) {
      let longX = size1.x >= size1.z;
      if (stageCfg && stageCfg.swapAxis) longX = !longX;
      let sx = longX ? 0.05 * sideSign : sideSign;
      let sz = longX ? sideSign : 0.05 * sideSign;
      if (stageCfg && stageCfg.yawDeg) {
        const rad = (Number(stageCfg.yawDeg) * Math.PI) / 180;
        const nx = sx * Math.cos(rad) - sz * Math.sin(rad);
        const nz = sx * Math.sin(rad) + sz * Math.cos(rad);
        sx = nx;
        sz = nz;
      }
      const dir = new THREE.Vector3(sx, 0.045, sz).normalize();
      const lengthSpan = Math.max(size1.x, size1.z, 1.0);
      const dist = Math.max(lengthSpan * 1.98, size1.y * 2.55, 2.2);
      camera.position.copy(center1).add(dir.multiplyScalar(dist));
      camera.lookAt(center1.x, center1.y * 0.96, center1.z);
      camera.updateProjectionMatrix();

      if (contactShadow) {
        contactShadow.fitToObject(wrapper, 0.012);
        contactShadow.markDirty();
        contactShadow.update(renderer, scene);
      }
      renderer.render(scene, camera);
      if (contactShadow) contactShadow.update(renderer, scene);
      renderer.render(scene, camera);
      return canvas.toDataURL('image/png');
    }

    for (const job of jobs) {
      const id = job.id;
      const stageCfg = job.stageCfg || {};
      let wrapper = null;
      try {
        const gltf = await loadModel(job.modelPath);
        const raw = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (!raw) throw new Error('Empty scene');

        wrapper = new THREE.Group();
        wrapper.add(raw);
        scene.add(wrapper);

        raw.updateMatrixWorld(true);
        const boxPre = new THREE.Box3().setFromObject(raw);
        const sizePre = boxPre.getSize(new THREE.Vector3());
        if (stageCfg.tiltDeg) {
          const rad = (Number(stageCfg.tiltDeg) * Math.PI) / 180;
          if (sizePre.x >= sizePre.z) {
            raw.rotation.z += rad;
          } else {
            raw.rotation.x += rad;
          }
        }

        raw.updateMatrixWorld(true);
        const box0 = new THREE.Box3().setFromObject(raw);
        const size0 = box0.getSize(new THREE.Vector3());
        const center0 = box0.getCenter(new THREE.Vector3());
        const horizSpan = Math.max(size0.x, size0.z, 0.001);
        const vertSpan = Math.max(size0.y, 0.001);
        const scale = Math.min(2.10 / horizSpan, 1.24 / vertSpan);

        raw.scale.setScalar(scale);
        raw.position.set(-center0.x * scale, -box0.min.y * scale, -center0.z * scale);

        raw.traverse(obj => {
          if (obj.isMesh && obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach(m => {
              if (m && typeof m.envMapIntensity === 'number') m.envMapIntensity = 1.15;
              if (m) m.needsUpdate = true;
            });
          }
        });

        wrapper.updateMatrixWorld(true);
        const box1 = new THREE.Box3().setFromObject(wrapper);
        const size1 = box1.getSize(new THREE.Vector3());
        const center1 = box1.getCenter(new THREE.Vector3());

        const initSign = stageCfg.sideOverride ? Number(stageCfg.sideOverride) : 1;
        const dataUrlA = renderSideView(wrapper, center1, size1, initSign, stageCfg);

        let finalDataUrl = dataUrlA;
        if (!stageCfg.sideOverride) {
          const checkResp = await fetch('/__check_orientation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, dataUrl: dataUrlA })
          });
          const checkJson = await checkResp.json();
          if (checkJson.needsFlip) {
            finalDataUrl = renderSideView(wrapper, center1, size1, -initSign, stageCfg);
          }
        }

        const saveResp = await fetch('/__save_render', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, dataUrl: finalDataUrl })
        });
        if (!saveResp.ok) throw new Error('Save HTTP ' + saveResp.status);
        rendered.push(id);
      } catch (err) {
        console.error('Failed rendering', id, err);
        failed.push({ id, error: String(err && err.message ? err.message : err) });
      } finally {
        if (wrapper) {
          scene.remove(wrapper);
        }
      }
    }

    await fetch('/__done', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rendered, failed })
    });
  })();
  </script>
</body>
</html>
"""


def find_browser() -> Path:
    for p in CHROME_CANDIDATES:
        if p.is_file():
            return p
    raise FileNotFoundError('No Chromium/Chrome/Edge binary found for headless WebGL rendering.')


def collect_jobs(only_ids: set[str] | None = None) -> list[dict]:
    """Collect static shoe_configs.js GLBs + dynamic customizable DB/Cloudinary GLBs."""
    jobs: list[dict] = []
    seen_ids: set[str] = set()

    # 1. Read shoe_configs.js via node or quick parse
    cfg_path = APP_DIR / 'static' / 'js' / 'shoe_configs.js'
    node_script = (
        "const fs=require('fs'), vm=require('vm');"
        "const ctx={window:{}};"
        "vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'), ctx);"
        "const cfgs=ctx.VAYELLE_SHOE_CONFIGS||ctx.window.VAYELLE_SHOE_CONFIGS||{};"
        "console.log(JSON.stringify(Object.entries(cfgs).filter(([,v])=>v&&v.modelPath).map(([k,v])=>({id:k,modelPath:v.modelPath}))));"
    )
    out = subprocess.check_output(['node', '-e', node_script, str(cfg_path)], text=True, encoding='utf-8')
    for entry in json.loads(out):
        cid = str(entry['id'])
        if only_ids and cid not in only_ids:
            continue
        jobs.append({
            'id': cid,
            'modelPath': entry['modelPath'],
            'stageCfg': MODEL_STAGE_OVERRIDES.get(cid, {}),
        })
        seen_ids.add(cid)

    # 2. Fetch dynamic customizable products from Flask app that carry remote GLB URLs
    try:
        from app import create_app
        from app.services.catalog_service import _merge_catalog_products
        import app.db as app_db

        flask_app = create_app()
        with flask_app.app_context():
            db_ok, _ = app_db.check_db_connection()
            db_shoes = []
            if db_ok:
                col = app_db.get_shoes_collection()
                if col is not None:
                    db_shoes = list(col.find())
            for prod in _merge_catalog_products(db_shoes):
                pid = str(prod.get('_id') or '')
                if not pid or pid in seen_ids or pid in LEGACY_ID_MAP:
                    continue
                glb_url = (
                    prod.get('model_url')
                    or prod.get('glb_url')
                    or prod.get('studio_model_url')
                    or ''
                )
                if not glb_url:
                    continue
                if only_ids and pid not in only_ids:
                    continue
                jobs.append({
                    'id': pid,
                    'modelPath': str(glb_url),
                    'stageCfg': MODEL_STAGE_OVERRIDES.get(pid, {}),
                })
                seen_ids.add(pid)
    except Exception as exc:
        print(f'Warning: skipping dynamic DB GLB discovery ({exc})', file=sys.stderr)

    return jobs


def silhouette_needs_flip(img: Image.Image) -> bool:
    """Return True when the shoe appears to face RIGHT (heel on left, toe on right)."""
    rgba = img.convert('RGBA')
    alpha = rgba.split()[3]
    # Threshold faint floor shadow pixels so only solid shoe body defines height profile
    mask = alpha.point(lambda a: 255 if a >= 170 else 0)
    bbox = mask.getbbox()
    if not bbox:
        return False
    cropped = mask.crop(bbox)
    w, h = cropped.size
    if w < 20 or h < 20:
        return False

    px = cropped.load()
    left_top_ys = []
    right_top_ys = []
    left_end = max(2, int(w * 0.34))
    right_start = min(w - 2, int(w * 0.66))

    for x in range(int(w * 0.06), left_end):
        for y in range(h):
            if px[x, y]:
                left_top_ys.append(y)
                break

    for x in range(right_start, int(w * 0.94)):
        for y in range(h):
            if px[x, y]:
                right_top_ys.append(y)
                break

    if not left_top_ys or not right_top_ys:
        return False

    # Smaller y = closer to top of image = taller collar/heel section
    left_avg_top = sum(left_top_ys) / len(left_top_ys)
    right_avg_top = sum(right_top_ys) / len(right_top_ys)
    # Toe on LEFT means left top edge is LOWER down (larger y) than right heel/collar
    return left_avg_top < right_avg_top


def save_standardized_webp(img: Image.Image, out_file: Path) -> None:
    """Crop to solid shoe body (trimming detached floor-plane shadow gaps) and seat sole flush at y=506."""
    alpha_full = img.split()[3]
    solid_bbox = alpha_full.point(lambda a: 255 if a >= 150 else 0).getbbox()
    bbox = solid_bbox or img.getbbox()
    canvas_out = Image.new('RGBA', (800, 520), (0, 0, 0, 0))
    if bbox:
        # Preserve up to 14px soft contact feathering immediately beneath solid outsole
        x0 = max(0, bbox[0] - 8)
        y0 = max(0, bbox[1] - 4)
        x1 = min(img.width, bbox[2] + 8)
        y1 = min(img.height, bbox[3] + 14)
        cropped = img.crop((x0, y0, x1, y1))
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
        sole_y = solid_rows[-1] if solid_rows else nh - 6
        paste_x = (800 - nw) // 2
        paste_y = max(4, min(516 - nh, 506 - sole_y))
        canvas_out.paste(resized, (paste_x, paste_y), resized)

    canvas_out.save(out_file, 'WEBP', quality=92, method=4)


def main() -> int:
    parser = argparse.ArgumentParser(description='Render 3D GLB side-profile showroom thumbnails.')
    parser.add_argument('--only', help='Comma-separated config/product IDs to render', default='')
    parser.add_argument('--all', action='store_true', help='Render all static + dynamic GLB models')
    args = parser.parse_args()

    only_ids = {s.strip() for s in args.only.split(',') if s.strip()} if args.only else None
    jobs = collect_jobs(only_ids=only_ids)
    if not jobs:
        print('No matching GLB jobs found.')
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    browser = find_browser()

    done_event = threading.Event()
    result_box: dict = {'rendered': [], 'failed': []}

    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(APP_DIR), **kwargs)

        def log_message(self, format, *args):
            return

        def do_GET(self):
            parsed = urllib.parse.urlsplit(self.path)
            if parsed.path == '/__render_harness.html':
                body = HARNESS_HTML.encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            if parsed.path == '/__jobs':
                body = json.dumps({'jobs': jobs}).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            if parsed.path == '/__proxy_glb':
                qs = urllib.parse.parse_qs(parsed.query)
                target = (qs.get('url') or [''])[0]
                if not target.startswith('https://res.cloudinary.com/'):
                    self.send_response(403)
                    self.end_headers()
                    return
                resp = requests.get(target, timeout=30)
                self.send_response(resp.status_code)
                self.send_header('Content-Type', 'model/gltf-binary')
                self.send_header('Content-Length', str(len(resp.content)))
                self.end_headers()
                self.wfile.write(resp.content)
                return

            super().do_GET()

        def do_POST(self):
            length = int(self.headers.get('Content-Length', '0'))
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode('utf-8'))

            if self.path == '/__check_orientation':
                b64 = payload['dataUrl'].split(',', 1)[1]
                img = Image.open(io.BytesIO(base64.b64decode(b64)))
                needs_flip = silhouette_needs_flip(img)
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({'needsFlip': needs_flip}).encode('utf-8'))
                return

            if self.path == '/__save_render':
                shoe_id = str(payload['id']).strip()
                b64 = payload['dataUrl'].split(',', 1)[1]
                img = Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGBA')
                save_standardized_webp(img, OUT_DIR / f'{shoe_id}.webp')
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b'{"ok":true}')
                return

            if self.path == '/__done':
                result_box['rendered'] = payload.get('rendered', [])
                result_box['failed'] = payload.get('failed', [])
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b'{"ok":true}')
                done_event.set()
                return

            self.send_response(404)
            self.end_headers()

    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', 0), QuietHandler)
    port = httpd.server_address[1]
    srv_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    srv_thread.start()

    url = f'http://127.0.0.1:{port}/__render_harness.html'
    tmp_profile = tempfile.mkdtemp(prefix='vy_showroom_chrome_')
    cmd = [
        str(browser),
        '--headless=new',
        '--disable-gpu-sandbox',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--no-first-run',
        '--no-default-browser-check',
        f'--user-data-dir={tmp_profile}',
        '--window-size=940,620',
        url,
    ]

    proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        finished = done_event.wait(timeout=240)
        if not finished:
            raise TimeoutError('Timed out waiting for Three.js showroom render harness.')
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        httpd.shutdown()
        httpd.server_close()

    # Merge into existing manifest so partial/prototype runs preserve existing mappings
    existing: dict = {}
    if MANIFEST_PATH.is_file():
        try:
            existing = json.loads(MANIFEST_PATH.read_text(encoding='utf-8'))
        except Exception:
            existing = {}

    rendered_configs = list(dict.fromkeys((existing.get('rendered_configs') or []) + result_box['rendered']))
    mapping: dict[str, str] = dict(existing.get('previews') or {})
    source_types: dict[str, str] = dict(existing.get('source_types') or {})

    for cid in rendered_configs:
        if (OUT_DIR / f'{cid}.webp').is_file():
            mapping[cid] = f'/static/images/showroom_previews/{cid}.webp'
            source_types[cid] = '3d_glb'
    for legacy_id, target_cid in LEGACY_ID_MAP.items():
        if target_cid in mapping:
            mapping[legacy_id] = mapping[target_cid]
            source_types[legacy_id] = '3d_glb'

    manifest_data = {
        'version': 2,
        'renderer': 'Three.js r128 + GLTFLoader + Vayelle3DContactShadow (Side-Profile Toe-Left)',
        'rendered_configs': rendered_configs,
        'image_only_previews': existing.get('image_only_previews') or {},
        'source_types': source_types,
        'failed_configs': result_box['failed'],
        'previews': mapping,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest_data, indent=2), encoding='utf-8')
    print(f"Rendered {len(result_box['rendered'])} GLB models ({len(mapping)} total manifest IDs mapped).")
    if result_box['failed']:
        print('Failed:', result_box['failed'])
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
