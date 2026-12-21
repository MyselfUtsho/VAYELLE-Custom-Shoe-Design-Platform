"""Reconstruct and render side-profile WebP previews for saved & community custom 3D shoe designs.

Reuses VAYELLE's Three.js r128 pipeline (GLTFLoader, DRACOLoader, MeshoptDecoder,
shoe_configs.js, vayelle_3d_materials.js, vayelle_3d_decos.js, vayelle_deco_sync.js)
inside Headless Chrome so every saved/published custom shoe displays its actual saved
colors, materials, and 3D/UV decorations directly on floating showroom shelves
with zero white rectangular backgrounds.

Does NOT modify MongoDB documents or schemas. Logs any unmapped records honestly under
`unreconstructible` in manifest.json instead of fabricating fake 3D previews.

Usage:
  py -3.13 scripts/render_custom_design_previews.py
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

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

APP_DIR = ROOT / 'app'
OUT_DIR = APP_DIR / 'static' / 'images' / 'custom_design_previews'
MANIFEST_PATH = OUT_DIR / 'manifest.json'

CHROME_CANDIDATES = [
    Path(r'C:\Program Files\Google\Chrome\Application\chrome.exe'),
    Path(r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'),
    Path(r'C:\Program Files\Microsoft\Edge\Application\msedge.exe'),
    Path(r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'),
]

LEGACY_SHOE_ALIASES = {
    '6af34e8d8b606f2441dea532': 'vayelle-runner',
    '6af34e8d8b606f2441dea535': 'vayelle-runner',
    '6af34e8d8b606f2441dea533': 'cloud-street',
    '6af34e8d8b606f2441dea534': 'cloud-street',
    'urban-runner': 'vayelle-runner',
    'mono-classic': 'cloud-street',
}

MODEL_STAGE_OVERRIDES: dict[str, dict] = {
    'imported-air_jordan_1': {'swapAxis': True},
    'imported-caged_heels_v1': {'swapAxis': True},
    'imported-leather_jewel': {'swapAxis': True},
    'imported-leather_shoes': {'swapAxis': True, 'yawDeg': 18},
    'imported-free_shoe_model': {'tiltDeg': 41},
    'imported-adidas_etrusco_libero': {'tiltDeg': -22},
}

HARNESS_HTML = r"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>VAYELLE Custom 3D Design Reconstruction Renderer</title>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js" crossorigin="anonymous"></script>
  <script src="/static/js/DRACOLoader.js"></script>
  <script src="/static/js/meshopt_decoder.js"></script>
  <script src="/static/js/GLTFLoader.js"></script>
  <script src="/static/js/shoe_configs.js"></script>
  <script src="/static/js/vayelle_3d_materials.js"></script>
  <script src="/static/js/vayelle_deco_sync.js"></script>
  <script src="/static/js/vayelle_3d_decos.js"></script>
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

    scene.add(new THREE.HemisphereLight(0xfaf6f0, 0x3b332d, 0.56));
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

    const materialsEngine = (typeof Vayelle3DMaterials === 'function')
      ? new Vayelle3DMaterials(renderer)
      : null;

    const payloadResp = await fetch('/__jobs');
    const payload = await payloadResp.json();
    const jobs = payload.jobs || [];
    const uvAssetMap = payload.uvAssetMap || {};

    const rendered = [];
    const failed = [];

    function loadModel(url) {
      return new Promise((resolve, reject) => {
        gltfLoader.load(url, resolve, undefined, reject);
      });
    }

    function loadImage(url) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
    }

    function resolveMeshPath(root, path) {
      if (!root || !Array.isArray(path)) return null;
      let node = root;
      for (const entry of path) {
        let next = node.children && node.children[entry.index];
        if (!next || (entry.name && next.name !== entry.name)) {
          next = (node.children || []).find(c => c.name === entry.name);
        }
        if (!next) return null;
        node = next;
      }
      return node && node.isMesh ? node : null;
    }

    function findMeshByName(root, name) {
      let found = null;
      root.traverse(obj => {
        if (!found && obj.isMesh && obj.name === name && !(obj.userData && obj.userData.vayelleDecalOverlay)) {
          found = obj;
        }
      });
      return found;
    }

    async function applyUvDecals(shoeGroup, decos) {
      const uvRecords = (decos || []).filter(d => d && typeof d === 'object' && d.layer_type === 'uv_decal' && d.visible !== false);
      if (!uvRecords.length) return;

      const byMesh = new Map();
      for (const rec of uvRecords) {
        let mesh = null;
        if (Array.isArray(rec.mesh_path) && rec.mesh_path.length) {
          mesh = resolveMeshPath(shoeGroup, rec.mesh_path);
        }
        if (!mesh && rec.mesh_name) {
          mesh = findMeshByName(shoeGroup, rec.mesh_name);
        }
        if (!mesh) {
          shoeGroup.traverse(o => { if (!mesh && o.isMesh && o.visible) mesh = o; });
        }
        if (!mesh) continue;
        if (!byMesh.has(mesh)) byMesh.set(mesh, []);
        byMesh.get(mesh).push(rec);
      }

      for (const [mesh, records] of byMesh.entries()) {
        const size = 1024;
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        let drewAny = false;

        for (const rec of records) {
          const assetSrc = uvAssetMap[rec.asset_id] || rec.image_data || null;
          if (!assetSrc) continue;
          try {
            const img = await loadImage(assetSrc);
            const cx = Math.max(0, Math.min(1, Number(rec.u) || 0.5)) * size;
            const cy = Math.max(0, Math.min(1, Number(rec.v) || 0.5)) * size;
            const w = Math.max(0.025, Math.min(0.45, Number(rec.width_u) || 0.14)) * size;
            const aspect = (img.naturalHeight || 64) / (img.naturalWidth || 64);
            const h = Math.max(0.025, Math.min(0.45, Number(rec.height_v) || ((w / size) * aspect))) * size;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(-(Number(rec.rotation) || 0) * Math.PI / 180);
            ctx.drawImage(img, -w / 2, -h / 2, w, h);
            ctx.restore();
            drewAny = true;
          } catch (e) {
            console.warn('UV decal image load failed:', rec.asset_id, e);
          }
        }
        if (!drewAny) continue;

        const tex = new THREE.CanvasTexture(c);
        tex.flipY = false;
        tex.encoding = THREE.sRGBEncoding;
        tex.needsUpdate = true;
        const baseMat = new THREE.MeshStandardMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.012,
          depthWrite: false,
          roughness: 0.72,
          metalness: 0,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        });
        const overlayMat = Array.isArray(mesh.material) ? mesh.material.map(() => baseMat) : baseMat;
        const overlay = new THREE.Mesh(mesh.geometry, overlayMat);
        overlay.name = 'VAYELLE_UV_DECAL_OVERLAY_' + (mesh.name || 'mesh');
        overlay.position.copy(mesh.position);
        overlay.quaternion.copy(mesh.quaternion);
        overlay.scale.copy(mesh.scale);
        overlay.renderOrder = (mesh.renderOrder || 0) + 2;
        overlay.userData.vayelleDecalOverlay = true;
        if (mesh.parent) mesh.parent.add(overlay);
      }
    }

    function applyDesignStateToModel(raw, cfg, ds, peelOffEnabled) {
      const matMap = {};
      const compDefs = cfg.components || {};
      const hidden = cfg.hiddenNodes || [];

      raw.traverse(obj => {
        if (hidden.indexOf(obj.name) !== -1) {
          obj.visible = false;
          return;
        }
        if (!obj.isMesh) return;
        if (obj.name && obj.name.indexOf('PEEL_OFF_') === 0) {
          obj.visible = Boolean(peelOffEnabled);
          return;
        }
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material = obj.material.map(m => m ? m.clone() : m);
          } else {
            obj.material = obj.material.clone();
          }
        }
        Object.keys(compDefs).forEach(key => {
          const def = compDefs[key];
          if (def.identifyBy === 'material') {
            const names = Array.isArray(def.matchNames) && def.matchNames.length ? def.matchNames : [key];
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach(m => {
              if (m && names.indexOf(m.name) !== -1) {
                if (!matMap[key]) matMap[key] = [];
                matMap[key].push(m);
              }
            });
          } else if (def.identifyBy === 'node' && obj.name === key) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach(m => {
              if (m) {
                if (!matMap[key]) matMap[key] = [];
                matMap[key].push(m);
              }
            });
          }
        });
      });

      // Resolve saved colors (supporting legacy keys like upper, sole, laces, toe, heel, stripe)
      const savedColors = Object.assign({}, ds.colors || {}, ds.component_colors || {});
      const resolvedColors = {};
      Object.keys(savedColors).forEach(rawKey => {
        const hex = savedColors[rawKey];
        if (!hex || typeof hex !== 'string') return;
        if (matMap[rawKey]) {
          resolvedColors[rawKey] = hex;
        } else if (cfg.legacyMap && cfg.legacyMap[rawKey.toLowerCase()]) {
          const mappedKey = cfg.legacyMap[rawKey.toLowerCase()];
          if (!resolvedColors[mappedKey]) resolvedColors[mappedKey] = hex;
        }
      });

      Object.keys(compDefs).forEach(key => {
        const hex = resolvedColors[key] || compDefs[key].default;
        if (!hex || !matMap[key]) return;
        const c = new THREE.Color(hex).convertSRGBToLinear();
        matMap[key].forEach(m => {
          if (m && m.color) m.color.copy(c);
          if (typeof m.envMapIntensity === 'number') m.envMapIntensity = 1.05;
          m.needsUpdate = true;
        });
      });

      // Fallback whole-shoe tint if wholeShoe config has no component map
      if (cfg.wholeShoe && (savedColors.whole || savedColors.upper)) {
        const tintHex = savedColors.whole || savedColors.upper;
        const tc = new THREE.Color(tintHex).convertSRGBToLinear();
        raw.traverse(obj => {
          if (!obj.isMesh || !obj.visible) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(m => { if (m && m.color) { m.color.copy(tc); m.needsUpdate = true; } });
        });
      }

      if (materialsEngine && ds.material) {
        materialsEngine.applyGlobal(String(ds.material).toLowerCase(), matMap);
      }
      return matMap;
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
      renderer.render(scene, camera);
      return canvas.toDataURL('image/png');
    }

    for (const job of jobs) {
      const id = job.id;
      const cfg = window.vayelleGetConfig ? window.vayelleGetConfig(job.configId) : null;
      if (!cfg || !cfg.modelPath) {
        failed.push({ id, error: 'Missing shoe config for ' + job.configId });
        continue;
      }
      const stageCfg = job.stageCfg || {};
      let wrapper = null;
      let decosCtrl = null;
      try {
        const gltf = await loadModel(cfg.modelPath);
        const raw = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (!raw) throw new Error('Empty scene');

        wrapper = new THREE.Group();
        wrapper.add(raw);
        scene.add(wrapper);

        const ds = job.designState || {};
        const peelEnabled = ds.peel_off && ds.peel_off.enabled;
        applyDesignStateToModel(raw, cfg, ds, peelEnabled);

        const rawDecos = Array.isArray(ds.decos) ? ds.decos : [];
        if (rawDecos.length) {
          await applyUvDecals(raw, rawDecos);
          const physDecos = rawDecos.filter(d => d && typeof d === 'object' && d.layer_type === 'physical_3d');
          if (physDecos.length && typeof window.Vayelle3DDecos === 'function') {
            decosCtrl = new window.Vayelle3DDecos(scene, camera, renderer);
            decosCtrl.bind(raw, { shoeCategory: cfg.category || 'sneaker', productId: null });
            await decosCtrl.hydrateRecords(physDecos.map(d => Object.assign({}, d, { product_id: null })), {
              productId: null,
              silent: true
            });
          }
        }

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
        console.error('Failed rendering custom design', id, err);
        failed.push({ id, error: String(err && err.message ? err.message : err) });
      } finally {
        if (decosCtrl && typeof decosCtrl.dispose === 'function') decosCtrl.dispose();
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


def find_browser() -> Path:
    for p in CHROME_CANDIDATES:
        if p.is_file():
            return p
    raise FileNotFoundError('No Chromium/Chrome/Edge binary found.')


def load_valid_config_keys() -> set[str]:
    cfg_path = APP_DIR / 'static' / 'js' / 'shoe_configs.js'
    node_script = (
        "const fs=require('fs'), vm=require('vm');"
        "const ctx={window:{}};"
        "vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'), ctx);"
        "const cfgs=ctx.VAYELLE_SHOE_CONFIGS||ctx.window.VAYELLE_SHOE_CONFIGS||{};"
        "const valid={};"
        "for (const [k,v] of Object.entries(cfgs)) {"
        "  if (typeof v==='string' && cfgs[v] && cfgs[v].modelPath) valid[k]=cfgs[v].modelPath;"
        "  else if (v && v.modelPath) valid[k]=v.modelPath;"
        "}"
        "console.log(JSON.stringify(Object.keys(valid)));"
    )
    out = subprocess.check_output(['node', '-e', node_script, str(cfg_path)], text=True, encoding='utf-8')
    return set(json.loads(out))


def silhouette_needs_flip(img: Image.Image) -> bool:
    rgba = img.convert('RGBA')
    alpha = rgba.split()[3]
    mask = alpha.point(lambda a: 255 if a >= 170 else 0)
    bbox = mask.getbbox()
    if not bbox:
        return False
    cropped = mask.crop(bbox)
    w, h = cropped.size
    if w < 20 or h < 20:
        return False
    px = cropped.load()
    left_top_ys, right_top_ys = [], []
    for x in range(int(w * 0.06), max(2, int(w * 0.34))):
        for y in range(h):
            if px[x, y]:
                left_top_ys.append(y)
                break
    for x in range(min(w - 2, int(w * 0.66)), int(w * 0.94)):
        for y in range(h):
            if px[x, y]:
                right_top_ys.append(y)
                break
    if not left_top_ys or not right_top_ys:
        return False
    return (sum(left_top_ys) / len(left_top_ys)) < (sum(right_top_ys) / len(right_top_ys))


def save_standardized_webp(img: Image.Image, out_file: Path) -> None:
    alpha_full = img.split()[3]
    solid_bbox = alpha_full.point(lambda a: 255 if a >= 150 else 0).getbbox()
    bbox = solid_bbox or img.getbbox()
    canvas_out = Image.new('RGBA', (800, 520), (0, 0, 0, 0))
    if bbox:
        x0 = max(0, bbox[0] - 8)
        y0 = max(0, bbox[1] - 4)
        x1 = min(img.width, bbox[2] + 8)
        y1 = min(img.height, bbox[3] + 12)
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


def collect_custom_design_jobs() -> tuple[list[dict], list[dict], dict[str, str]]:
    from app import create_app
    from app.services.studio_service import _load_studio_decorations
    import app.db as app_db

    valid_cfg_keys = load_valid_config_keys()
    uv_asset_map: dict[str, str] = {}
    jobs: list[dict] = []
    unreconstructible: list[dict] = []

    flask_app = create_app()
    with flask_app.app_context():
        decos_result = _load_studio_decorations()
        decos_list = decos_result[0] if isinstance(decos_result, tuple) else (decos_result or [])
        for item in decos_list:
            aid = str(item.get('asset_id') or '').strip()
            local_p = str(item.get('source_local_path') or '').strip()
            img_p = str(item.get('image_path') or '').strip()
            chosen = local_p if local_p.startswith('/static/') else img_p
            if aid and chosen:
                uv_asset_map[aid] = chosen

        seen_ids: set[str] = set()
        for source_name, col in [
            ('gallery', app_db.get_gallery_collection()),
            ('saved_designs', app_db.get_saved_designs_collection()),
        ]:
            if col is None:
                continue
            query = {'is_public': True} if source_name == 'gallery' else {}
            for doc in col.find(query):
                doc_id = str(doc.get('_id') or '').strip()
                if not doc_id or doc_id in seen_ids:
                    continue
                seen_ids.add(doc_id)

                ds = doc.get('design_state') if isinstance(doc.get('design_state'), dict) else {}
                raw_cfg = str(ds.get('model_config_id') or doc.get('shoe_id') or '').strip()
                config_id = LEGACY_SHOE_ALIASES.get(raw_cfg, raw_cfg)
                if not config_id or config_id not in valid_cfg_keys:
                    unreconstructible.append({
                        'id': doc_id,
                        'source': source_name,
                        'design_name': doc.get('design_name') or '',
                        'shoe_id': doc.get('shoe_id') or '',
                        'reason': f'No matching 3D GLB config for shoe_id={raw_cfg!r}',
                    })
                    continue

                jobs.append({
                    'id': doc_id,
                    'source': source_name,
                    'designId': str(doc.get('design_id') or '') if source_name == 'gallery' else doc_id,
                    'configId': config_id,
                    'stageCfg': MODEL_STAGE_OVERRIDES.get(config_id, {}),
                    'designState': ds,
                })

    return jobs, unreconstructible, uv_asset_map


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    jobs, unreconstructible, uv_asset_map = collect_custom_design_jobs()
    print(f'Collected {len(jobs)} reconstructible custom 3D designs ({len(unreconstructible)} unreconstructible).')
    if not jobs:
        return 1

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
                body = json.dumps({'jobs': jobs, 'uvAssetMap': uv_asset_map}, default=str).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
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
                doc_id = str(payload['id']).strip()
                b64 = payload['dataUrl'].split(',', 1)[1]
                img = Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGBA')
                save_standardized_webp(img, OUT_DIR / f'{doc_id}.webp')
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
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    url = f'http://127.0.0.1:{port}/__render_harness.html'
    tmp_profile = tempfile.mkdtemp(prefix='vy_custom_chrome_')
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
            raise TimeoutError('Timed out waiting for custom design reconstruction harness.')
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        httpd.shutdown()
        httpd.server_close()

    previews: dict[str, str] = {}
    rendered_set = set(result_box['rendered'])
    for job in jobs:
        did = job['id']
        if did in rendered_set and (OUT_DIR / f'{did}.webp').is_file():
            rel = f'/static/images/custom_design_previews/{did}.webp'
            previews[did] = rel
            if job.get('designId') and job['designId'] not in previews:
                previews[job['designId']] = rel

    manifest_data = {
        'version': 1,
        'renderer': 'Three.js r128 + Vayelle3DMaterials + Vayelle3DDecos + UV Decal Reconstruction',
        'rendered_count': len(rendered_set),
        'failed': result_box['failed'],
        'unreconstructible': unreconstructible,
        'previews': previews,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest_data, indent=2), encoding='utf-8')
    print(f'Rendered {len(rendered_set)} custom 3D designs ({len(unreconstructible)} unreconstructible, {len(result_box["failed"])} failed).')
    if result_box['failed']:
        print('Failed:', result_box['failed'])
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
