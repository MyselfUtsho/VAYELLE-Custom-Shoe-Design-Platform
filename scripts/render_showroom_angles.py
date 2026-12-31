"""Render 2 additional studio-lit transparent WebP showroom viewpoints for all 3D GLB shoes.

Uses the exact same Three.js r128 + GLTFLoader + DRACOLoader + Vayelle3DContactShadow
pipeline as render_showroom_thumbnails.py, leaving existing side-profile WebPs untouched.

Outputs under:
  app/static/images/showroom_previews/angles/<id>_three_quarter.webp
  app/static/images/showroom_previews/angles/<id>_rear_three_quarter.webp
and records them under "angles" in app/static/images/showroom_previews/manifest.json.
"""

from __future__ import annotations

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

from scripts.render_showroom_thumbnails import (
    APP_DIR,
    LEGACY_ID_MAP,
    MANIFEST_PATH,
    MODEL_STAGE_OVERRIDES,
    OUT_DIR,
    collect_jobs,
    find_browser,
    save_standardized_webp,
    silhouette_needs_flip,
)

ANGLES_DIR = OUT_DIR / 'angles'

ANGLE_HARNESS_HTML = r"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>VAYELLE Three.js r128 Multi-Angle Showroom Renderer</title>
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
    const jobs = (await jobsResp.json()).jobs || [];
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

    function computeBaseDir(size1, sideSign, stageCfg) {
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
      return { sx, sz };
    }

    function renderAngle(wrapper, center1, size1, sx, sz, yawOffsetDeg, elevY) {
      const rad = (yawOffsetDeg * Math.PI) / 180;
      const rx = sx * Math.cos(rad) - sz * Math.sin(rad);
      const rz = sx * Math.sin(rad) + sz * Math.cos(rad);
      const dir = new THREE.Vector3(rx, elevY, rz).normalize();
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
          if (sizePre.x >= sizePre.z) raw.rotation.z += rad;
          else raw.rotation.x += rad;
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

        let sideSign = stageCfg.sideOverride ? Number(stageCfg.sideOverride) : 1;
        let base = computeBaseDir(size1, sideSign, stageCfg);
        if (!stageCfg.sideOverride) {
          const sideUrl = renderAngle(wrapper, center1, size1, base.sx, base.sz, 0, 0.045);
          const checkResp = await fetch('/__check_orientation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, dataUrl: sideUrl })
          });
          const checkJson = await checkResp.json();
          if (checkJson.needsFlip) {
            sideSign = -sideSign;
            base = computeBaseDir(size1, sideSign, stageCfg);
          }
        }

        // Angle 2: 3/4 Hero view (toe turned toward viewer, subtle elevation)
        const urlThreeQ = renderAngle(wrapper, center1, size1, base.sx, base.sz, -38, 0.24);
        await fetch('/__save_angle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, angle: 'three_quarter', dataUrl: urlThreeQ })
        });

        // Angle 3: Elevated Rear 3/4 view (opposite quarter + heel & collar detail)
        const urlRear = renderAngle(wrapper, center1, size1, base.sx, base.sz, 142, 0.30);
        await fetch('/__save_angle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, angle: 'rear_three_quarter', dataUrl: urlRear })
        });

        rendered.push(id);
      } catch (err) {
        console.error('Failed rendering angles for', id, err);
        failed.push({ id, error: String(err && err.message ? err.message : err) });
      } finally {
        if (wrapper) scene.remove(wrapper);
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


def main() -> int:
    ANGLES_DIR.mkdir(parents=True, exist_ok=True)
    jobs = collect_jobs(None)
    if not jobs:
        print('No GLB jobs found.')
        return 1

    browser = find_browser()
    print(f'Rendering 2 additional transparent WebP angles for {len(jobs)} GLB models using {browser.name}...')

    done_event = threading.Event()
    result_box: dict = {'rendered': [], 'failed': []}

    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(APP_DIR), **kwargs)

        def log_message(self, format, *args):
            pass

        def do_GET(self):
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == '/__render_harness.html':
                body = ANGLE_HARNESS_HTML.encode('utf-8')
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
                if not target.startswith(('http://', 'https://')):
                    self.send_response(400)
                    self.end_headers()
                    return
                try:
                    r = requests.get(target, timeout=45)
                    r.raise_for_status()
                    data = r.content
                    self.send_response(200)
                    self.send_header('Content-Type', 'model/gltf-binary')
                    self.send_header('Content-Length', str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                except Exception:
                    self.send_response(502)
                    self.end_headers()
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

            if self.path == '/__save_angle':
                shoe_id = str(payload['id']).strip()
                angle = str(payload['angle']).strip()
                b64 = payload['dataUrl'].split(',', 1)[1]
                img = Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGBA')
                save_standardized_webp(img, ANGLES_DIR / f'{shoe_id}_{angle}.webp')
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
    tmp_profile = tempfile.mkdtemp(prefix='vy_angles_chrome_')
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
        finished = done_event.wait(timeout=300)
        if not finished:
            raise TimeoutError('Timed out waiting for multi-angle showroom render harness.')
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        httpd.shutdown()
        httpd.server_close()

    existing: dict = {}
    if MANIFEST_PATH.is_file():
        try:
            existing = json.loads(MANIFEST_PATH.read_text(encoding='utf-8'))
        except Exception:
            existing = {}

    angles_map: dict[str, list[str]] = dict(existing.get('angles') or {})
    for cid in result_box['rendered']:
        urls = []
        for a in ('three_quarter', 'rear_three_quarter'):
            f = ANGLES_DIR / f'{cid}_{a}.webp'
            if f.is_file():
                urls.append(f'/static/images/showroom_previews/angles/{cid}_{a}.webp')
        if urls:
            angles_map[cid] = urls

    for legacy_id, target_cid in LEGACY_ID_MAP.items():
        if target_cid in angles_map:
            angles_map[legacy_id] = angles_map[target_cid]

    existing['angles'] = angles_map
    MANIFEST_PATH.write_text(json.dumps(existing, indent=2), encoding='utf-8')
    print(f"Rendered multi-angle WebPs for {len(result_box['rendered'])} GLB models ({len(angles_map)} manifest IDs mapped).")
    if result_box['failed']:
        print('Failed:', result_box['failed'])
    return 0


if __name__ == '__main__':
    sys.exit(main())
