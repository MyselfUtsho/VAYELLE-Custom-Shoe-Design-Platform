/**
 * VAYELLE — 3D Surface Painting Studio Engine
 *
 * Paints directly onto every 3D shoe mesh's UV texture via per-mesh layered
 * CanvasTextures (baseCanvas + paintCanvas + previewCanvas -> compositeCanvas).
 * Every stroke and MS Paint-style shape is a real 3D texture locked to the shoe
 * surface across rotation and zoom — never a flat screen overlay.
 */
/* global THREE, VAYELLE_SHOE_CONFIGS, vayelleGetConfig, createVayelleGLTFLoader, whenVayelleDecodersReady */
(function () {
  'use strict';

  var TEX_SIZE = 1024;
  var MAX_HISTORY = 25;

  var SWATCH_COLORS = [
    '#1C1917', '#4B5563', '#9CA3AF', '#FFFFFF', '#F5EFE6', '#D4AF37', '#C96337',
    '#B91C1C', '#E11D48', '#F4B6C2', '#7C3AED', '#1D4ED8', '#0EA5E9', '#63D2C6',
    '#047857', '#16A34A', '#CA8A04', '#92400E', '#78350F', '#0F172A', '#EA580C'
  ];

  var TOOL_LABELS = {
    brush: 'Round Brush',
    pencil: 'Pencil',
    smooth_brush: 'Smooth Brush',
    airbrush: 'Airbrush',
    calligraphy: 'Calligraphy',
    marker: 'Marker',
    eraser: 'Eraser',
    bucket: 'Paint Bucket',
    eyedropper: 'Color Picker',
    line: 'Line',
    arrow: 'Arrow',
    rectangle: 'Rectangle',
    triangle: 'Triangle',
    circle: 'Circle',
    ellipse: 'Ellipse',
    star: 'Star',
    polygon: 'Polygon',
    freeform: 'Freeform'
  };

  var SHAPE_TOOLS = {
    line: true, arrow: true, rectangle: true, triangle: true,
    circle: true, ellipse: true, star: true, polygon: true, freeform: true
  };

  var state = {
    shoeId: '',
    shoeName: '',
    paintId: '',
    mode: 'orbit',
    tool: null,
    color: '#C96337',
    colorMode: 'solid',
    gradColors: ['#C96337', '#1D4ED8'],
    activeGradStop: 0,
    userPickedStops: false,
    strokeDist: 0,
    size: 18,
    smoothness: 0.55,
    opacity: 1.0,
    hardness: 0.80,
    shapeMode: 'stroke',
    polySides: 6,
    isDrawing: false,
    activeLayer: null,
    lastPt: null,
    smoothPt: null,
    shapeStart: null,
    freeformPts: [],
    undoStack: [],
    redoStack: [],
    pendingUndoSnap: null,
    bgTapStart: null
  };

  var scene, camera, renderer, controls, shoeGroup;
  var raycaster = new THREE.Raycaster();
  var pointer = new THREE.Vector2();
  var meshLayers = {};      // key -> layer object
  var paintableMeshes = []; // array of THREE.Mesh
  var toastTimer = null;

  var appEl = document.getElementById('paintStudioApp');
  var wrapEl = document.getElementById('paintStudioCanvasWrap');
  var shoeSelect = document.getElementById('psShoeSelect');
  var undoBtn = document.getElementById('psUndoBtn');
  var redoBtn = document.getElementById('psRedoBtn');
  var clearBtn = document.getElementById('psClearBtn');
  var saveBtn = document.getElementById('psSaveBtn');
  var sendBtn = document.getElementById('psSendToStudioBtn');
  var addCartBtn = document.getElementById('psAddToCartBtn');
  var sizeSelect = document.getElementById('psSizeEuSelect');
  var colorPicker = document.getElementById('psColorPicker');
  var hexInput = document.getElementById('psHexInput');
  var titleInput = document.getElementById('psDesignTitle');
  var toolPill = document.getElementById('psActiveToolPill');
  var hintPill = document.getElementById('psHintPill');
  var toastEl = document.getElementById('psToast');
  var savedListEl = document.getElementById('psSavedList');

  if (!appEl || !wrapEl || typeof THREE === 'undefined') return;

  state.shoeId = appEl.dataset.shoeId || 'imported-sneaker_b33';
  state.shoeName = appEl.dataset.shoeName || 'VAYELLE Shoe';
  state.paintId = appEl.dataset.paintId || '';

  function showToast(msg, ms) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('visible');
    }, ms || 2200);
  }

  function hexToRgba(hex, alpha) {
    var clean = String(hex || '#000000').replace('#', '').trim();
    if (clean.length === 3) clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    var num = parseInt(clean, 16);
    if (!Number.isFinite(num)) num = 0;
    var r = (num >> 16) & 255;
    var g = (num >> 8) & 255;
    var b = num & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + Math.max(0, Math.min(1, alpha)) + ')';
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(function (v) {
      return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    }).join('').toUpperCase();
  }

  function wrapUV(u, v) {
    var cu = Math.max(0, Math.min(1, Number(u) || 0));
    var cv = Math.max(0, Math.min(1, Number(v) || 0));
    return { x: cu * TEX_SIZE, y: cv * TEX_SIZE };
  }

  // ── Scene Setup ────────────────────────────────────────────────────────────

  function initThree() {
    scene = new THREE.Scene();
    scene.background = null;

    var w = Math.max(320, wrapEl.clientWidth);
    var h = Math.max(320, wrapEl.clientHeight);
    camera = new THREE.PerspectiveCamera(36, w / h, 0.05, 80);
    camera.position.set(2.9, 1.55, 3.3);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    wrapEl.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.2;
    controls.maxDistance = 10.0;
    controls.target.set(0, 0.35, 0);
    controls.update();

    // Studio Lighting
    scene.add(new THREE.HemisphereLight(0xFFFDF8, 0xD6CCC0, 0.85));
    var key = new THREE.DirectionalLight(0xFFF8EE, 0.95);
    key.position.set(4.5, 7.0, 5.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);

    var fill = new THREE.DirectionalLight(0xE6EEF8, 0.48);
    fill.position.set(-4.8, 3.0, 2.5);
    scene.add(fill);

    var rim = new THREE.DirectionalLight(0xFFF9F0, 0.55);
    rim.position.set(1.5, 4.2, -5.0);
    scene.add(rim);

    // Ground floor plane receiving subtle contact shadow
    var floor = new THREE.Mesh(
      new THREE.CircleGeometry(7.5, 48),
      new THREE.ShadowMaterial({ opacity: 0.16 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    floor.receiveShadow = true;
    scene.add(floor);

    shoeGroup = new THREE.Group();
    scene.add(shoeGroup);

    window.addEventListener('resize', onResize);
    animate();
  }

  function onResize() {
    if (!wrapEl || !renderer || !camera) return;
    var w = Math.max(320, wrapEl.clientWidth);
    var h = Math.max(320, wrapEl.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  function animate() {
    requestAnimationFrame(animate);
    if (controls) controls.update();
    if (renderer && scene && camera) renderer.render(scene, camera);
  }

  function setCameraAngle(angle) {
    if (!controls || !camera) return;
    var target = new THREE.Vector3(0, 0.36, 0);
    if (angle === 'side') camera.position.set(0.0, 0.55, 3.9);
    else if (angle === 'front') camera.position.set(-3.7, 0.65, 0.05);
    else if (angle === 'rear') camera.position.set(3.7, 0.72, 0.05);
    else if (angle === 'top') camera.position.set(0.0, 4.1, 0.25);
    else camera.position.set(-2.4, 1.35, 3.1); // three_quarter / reset
    controls.target.copy(target);
    controls.update();
  }

  // ── UV Safety & Per-Mesh Layered CanvasTexture Setup ───────────────────────

  function hasTiledOrOverlappingUVs(geom) {
    var uv = geom.attributes.uv;
    var pos = geom.attributes.position;
    if (!uv || !pos || uv.count === 0 || uv.count !== pos.count) return true;
    for (var i = 0; i < uv.count; i++) {
      var u = uv.getX(i);
      var v = uv.getY(i);
      if (!isFinite(u) || !isFinite(v) || u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) {
        return true;
      }
    }
    geom.computeBoundingBox();
    var bb = geom.boundingBox;
    var diag = bb ? bb.max.distanceTo(bb.min) : 1.0;
    var distThreshSq = Math.pow(Math.max(1e-4, diag * 0.10), 2);

    // Thorough 64x64 UV occupancy check: detect mirrored, stacked, or distant triangles sharing the same UV cell
    var index = geom.index;
    var triCount = Math.floor((index ? index.count : pos.count) / 3);
    if (triCount > 0) {
      var GRID = 64;
      var nxMap = new Float32Array(GRID * GRID);
      var nyMap = new Float32Array(GRID * GRID);
      var nzMap = new Float32Array(GRID * GRID);
      var cxMap = new Float32Array(GRID * GRID);
      var cyMap = new Float32Array(GRID * GRID);
      var czMap = new Float32Array(GRID * GRID);
      var seen = new Uint8Array(GRID * GRID);
      var p0 = new THREE.Vector3();
      var p1 = new THREE.Vector3();
      var p2 = new THREE.Vector3();
      var e1 = new THREE.Vector3();
      var e2 = new THREE.Vector3();
      var fn = new THREE.Vector3();
      var overlaps = 0;
      var sampled = 0;
      for (var t = 0; t < triCount; t++) {
        var i0 = index ? index.getX(t * 3) : t * 3;
        var i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
        var i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
        p0.fromBufferAttribute(pos, i0);
        p1.fromBufferAttribute(pos, i1);
        p2.fromBufferAttribute(pos, i2);
        e1.subVectors(p1, p0);
        e2.subVectors(p2, p0);
        fn.crossVectors(e1, e2);
        var len = fn.length();
        if (len < 1e-8) continue;
        fn.divideScalar(len);
        var tx = (p0.x + p1.x + p2.x) / 3;
        var ty = (p0.y + p1.y + p2.y) / 3;
        var tz = (p0.z + p1.z + p2.z) / 3;
        var cu = (uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3;
        var cv = (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3;
        var gx = Math.max(0, Math.min(GRID - 1, Math.floor(cu * GRID)));
        var gy = Math.max(0, Math.min(GRID - 1, Math.floor(cv * GRID)));
        var cell = gy * GRID + gx;
        sampled++;
        if (seen[cell]) {
          var dot = nxMap[cell] * fn.x + nyMap[cell] * fn.y + nzMap[cell] * fn.z;
          var dx = cxMap[cell] - tx;
          var dy = cyMap[cell] - ty;
          var dz = czMap[cell] - tz;
          if (dot < 0.5 || (dx * dx + dy * dy + dz * dz) > distThreshSq) {
            overlaps++;
          }
        } else {
          seen[cell] = 1;
          nxMap[cell] = fn.x;
          nyMap[cell] = fn.y;
          nzMap[cell] = fn.z;
          cxMap[cell] = tx;
          cyMap[cell] = ty;
          czMap[cell] = tz;
        }
      }
      if (sampled > 10 && (overlaps / sampled) > 0.003) {
        return true;
      }
    }
    return false;
  }

  function hasTiledUVsOnly(geom) {
    var uv = geom.attributes.uv;
    var pos = geom.attributes.position;
    if (!uv || !pos || uv.count === 0 || uv.count !== pos.count) return true;
    for (var i = 0; i < uv.count; i++) {
      var u = uv.getX(i);
      var v = uv.getY(i);
      if (!isFinite(u) || !isFinite(v) || u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) {
        return true;
      }
    }
    return false;
  }

  function ensureUVs(mesh, hasOrigMap) {
    var geom = mesh.geometry;
    if (!geom || !geom.attributes || !geom.attributes.position) return false;
    var pos0 = geom.attributes.position;
    // Textured shoes (like Sneaker B33's monogram pattern) keep their EXACT original factory UVs untouched
    // unless UVs are actually missing or tiled outside [0, 1] (like the cork sandal).
    if (hasOrigMap) {
      if (geom.attributes.uv && geom.attributes.uv.count === pos0.count && !hasTiledUVsOnly(geom)) {
        return false;
      }
    }
    // Untextured solid meshes ALWAYS get a guaranteed non-overlapping 3x2 box-projected atlas
    // so brush & eraser strokes can never mirror or affect another spot on the shoe.

    // Re-unwrap missing or tiled/repeating UVs into a non-overlapping 3x2 box-projected atlas
    // so every brushstroke stays strictly where the user painted (zero tiling / repetition).
    if (geom.index) {
      geom = geom.toNonIndexed();
      mesh.geometry = geom;
    }
    var pos = geom.attributes.position;
    geom.computeBoundingBox();
    var bb = geom.boundingBox;
    var sx = Math.max(1e-4, bb.max.x - bb.min.x);
    var sy = Math.max(1e-4, bb.max.y - bb.min.y);
    var sz = Math.max(1e-4, bb.max.z - bb.min.z);

    var uvArr = new Float32Array(pos.count * 2);
    var cellW = 1 / 3;
    var cellH = 1 / 2;
    var padX = cellW * 0.04;
    var padY = cellH * 0.04;
    var innerW = cellW - padX * 2;
    var innerH = cellH - padY * 2;

    var p0 = new THREE.Vector3();
    var p1 = new THREE.Vector3();
    var p2 = new THREE.Vector3();
    var e1 = new THREE.Vector3();
    var e2 = new THREE.Vector3();
    var n = new THREE.Vector3();

    function projectVertex(vi, col, row, uVal, vVal) {
      var cu = Math.max(0, Math.min(1, uVal));
      var cv = Math.max(0, Math.min(1, vVal));
      uvArr[vi * 2] = col * cellW + padX + cu * innerW;
      uvArr[vi * 2 + 1] = row * cellH + padY + cv * innerH;
    }

    for (var i = 0; i + 2 < pos.count; i += 3) {
      p0.fromBufferAttribute(pos, i);
      p1.fromBufferAttribute(pos, i + 1);
      p2.fromBufferAttribute(pos, i + 2);
      e1.subVectors(p1, p0);
      e2.subVectors(p2, p0);
      n.crossVectors(e1, e2);

      var ax = Math.abs(n.x);
      var ay = Math.abs(n.y);
      var az = Math.abs(n.z);

      for (var k = 0; k < 3; k++) {
        var vi = i + k;
        var x = pos.getX(vi);
        var y = pos.getY(vi);
        var z = pos.getZ(vi);
        if (ay >= ax && ay >= az) {
          // +Y (top footbed) or -Y (bottom outsole)
          var colY = n.y >= 0 ? 2 : 0;
          var rowY = n.y >= 0 ? 0 : 1;
          projectVertex(vi, colY, rowY, (x - bb.min.x) / sx, (z - bb.min.z) / sz);
        } else if (ax >= ay && ax >= az) {
          // +X or -X (front/rear)
          var colX = n.x >= 0 ? 0 : 1;
          projectVertex(vi, colX, 0, (z - bb.min.z) / sz, 1.0 - (y - bb.min.y) / sy);
        } else {
          // +Z or -Z (left/right side rim)
          var colZ = n.z >= 0 ? 1 : 2;
          projectVertex(vi, colZ, 1, (x - bb.min.x) / sx, 1.0 - (y - bb.min.y) / sy);
        }
      }
    }

    geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    geom.attributes.uv.needsUpdate = true;
    return true;
  }

  function makeCanvas() {
    var c = document.createElement('canvas');
    c.width = TEX_SIZE;
    c.height = TEX_SIZE;
    return c;
  }

  function bakeBaseLayer(layer) {
    var ctx = layer.baseCanvas.getContext('2d');
    ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
    if (layer.isOverlay) {
      // Transparent overlay layer keeps the original textured GLB mesh 100% untouched underneath!
      return;
    }
    var col = layer.baseColorHex || '#E5E7EB';
    if (layer.originalMap && layer.originalMap.image) {
      try {
        if (layer.reunwrapped) {
          var pattern = ctx.createPattern(layer.originalMap.image, 'repeat');
          if (pattern) {
            ctx.fillStyle = pattern;
            ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
            return;
          }
        }
        ctx.drawImage(layer.originalMap.image, 0, 0, TEX_SIZE, TEX_SIZE);
        return;
      } catch (e) {
        // Fallback to solid base color
      }
    }
    ctx.fillStyle = col;
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  }

  function refreshComposite(layer) {
    if (!layer) return;
    var ctx = layer.compositeCanvas.getContext('2d');
    ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
    ctx.drawImage(layer.baseCanvas, 0, 0);
    ctx.drawImage(layer.paintCanvas, 0, 0);
    if (layer.previewCanvas) {
      ctx.drawImage(layer.previewCanvas, 0, 0);
    }
    layer.texture.needsUpdate = true;
  }

  function attachPaintLayer(mesh, idx, preserveFactoryUV) {
    var mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat) return null;
    // Clone material per mesh so painting one mesh never bleeds into another
    mat = mat.clone();
    mesh.material = mat;

    var key = (mesh.name || mat.name || ('part_' + idx)).trim();
    if (meshLayers[key]) key = key + '_' + idx;

    var hasOrigMap = Boolean(mat.map);
    // Use non-overlapping 3x2 box-projected paint overlay whenever UVs are tiled OR mirrored/overlapping
    // so painting on one side of the shoe NEVER bleeds onto the opposite side.
    var isTiledTextured = hasOrigMap && hasTiledOrOverlappingUVs(mesh.geometry);

    if (isTiledTextured || preserveFactoryUV) {
      // Keep textured tiled meshes (like Sneaker B33's Dior Oblique monogram & stitches) 100% IDENTICAL to Design Studio!
      // Mount a transparent non-overlapping 3x2 box-projected paint overlay directly on top.
      var overlayGeom = mesh.geometry.clone();
      var overlayMat = new THREE.MeshStandardMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
        roughness: 0.55,
        metalness: 0.04,
        side: mat.side !== undefined ? mat.side : THREE.FrontSide
      });
      var overlayMesh = new THREE.Mesh(overlayGeom, overlayMat);
      overlayMesh.name = key + '__paint_overlay';
      overlayMesh.renderOrder = 2;
      overlayMesh.userData._isPaintOverlay = true;
      // Guarantee original GLB tiled texture (e.g. Sneaker B33 monogram) repeats cleanly without stretching
      if (mat.map) {
        mat.map.wrapS = THREE.RepeatWrapping;
        mat.map.wrapT = THREE.RepeatWrapping;
        mat.map.needsUpdate = true;
      }
      ensureUVs(overlayMesh, false);
      mesh.add(overlayMesh);

      var ovLayer = {
        key: key,
        mesh: overlayMesh,
        baseMesh: mesh,
        material: overlayMat,
        origMatName: (mat && mat.name) ? String(mat.name) : '',
        originalMap: null,
        isOverlay: true,
        reunwrapped: true,
        baseColorHex: '#FFFFFF',
        baseCanvas: makeCanvas(),
        paintCanvas: makeCanvas(),
        previewCanvas: makeCanvas(),
        compositeCanvas: makeCanvas(),
        dirty: false,
        texture: null
      };
      bakeBaseLayer(ovLayer);

      var ovTex = new THREE.CanvasTexture(ovLayer.compositeCanvas);
      ovTex.flipY = false;
      ovTex.encoding = THREE.sRGBEncoding;
      ovTex.wrapS = THREE.ClampToEdgeWrapping;
      ovTex.wrapT = THREE.ClampToEdgeWrapping;
      ovTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4);
      ovLayer.texture = ovTex;
      overlayMat.map = ovTex;
      overlayMat.needsUpdate = true;

      refreshComposite(ovLayer);
      overlayMesh.userData._paintLayerKey = key;
      meshLayers[key] = ovLayer;
      paintableMeshes.push(overlayMesh);
      return ovLayer;
    }

    var reunwrapped = ensureUVs(mesh, hasOrigMap);

    var baseColorHex = '#E5E7EB';
    if (mat.color && typeof mat.color.getHexString === 'function') {
      baseColorHex = '#' + mat.color.clone().convertLinearToSRGB().getHexString();
    }

    var layer = {
      key: key,
      mesh: mesh,
      material: mat,
      origMatName: (mat && mat.name) ? String(mat.name) : '',
      originalMap: mat.map || null,
      reunwrapped: reunwrapped,
      baseColorHex: baseColorHex,
      baseCanvas: makeCanvas(),
      paintCanvas: makeCanvas(),
      previewCanvas: makeCanvas(),
      compositeCanvas: makeCanvas(),
      dirty: false,
      texture: null
    };
    bakeBaseLayer(layer);

    var tex = new THREE.CanvasTexture(layer.compositeCanvas);
    tex.flipY = false;
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4);
    layer.texture = tex;

    // Bind texture directly to mesh material.map & neutralize tint multiplier so painted colors match exactly
    mat.map = tex;
    if (mat.color) mat.color.setHex(0xFFFFFF);
    mat.needsUpdate = true;

    refreshComposite(layer);
    mesh.userData._paintLayerKey = key;
    meshLayers[key] = layer;
    paintableMeshes.push(mesh);
    return layer;
  }

  function clearShoeGroup() {
    Object.keys(meshLayers).forEach(function (k) {
      var l = meshLayers[k];
      if (l.texture) l.texture.dispose();
    });
    meshLayers = {};
    paintableMeshes = [];
    state.undoStack = [];
    state.redoStack = [];
    updateHistoryButtons();
    while (shoeGroup.children.length) {
      shoeGroup.remove(shoeGroup.children[0]);
    }
  }

  function resolveModelUrl(shoeId) {
    var cfg = (typeof vayelleGetConfig === 'function') ? vayelleGetConfig(shoeId) : null;
    if (cfg && cfg.modelPath) return cfg.modelPath;
    var opt = shoeSelect ? shoeSelect.querySelector('option[value="' + shoeId + '"]') : null;
    if (opt && opt.dataset.configId && typeof vayelleGetConfig === 'function') {
      var cfg2 = vayelleGetConfig(opt.dataset.configId);
      if (cfg2 && cfg2.modelPath) return cfg2.modelPath;
    }
    if (opt && opt.dataset.model) return opt.dataset.model;
    return '/static/models/imported/sneaker_b33.glb';
  }

  function loadShoe(shoeId, loadPaintId) {
    clearShoeGroup();
    state.shoeId = shoeId;
    var opt = shoeSelect ? shoeSelect.querySelector('option[value="' + shoeId + '"]') : null;
    state.shoeName = opt ? (opt.dataset.name || shoeId) : shoeId;
    if (titleInput && (!titleInput.value || titleInput.value.indexOf('Custom Painted') === 0)) {
      titleInput.value = 'Painted ' + state.shoeName;
    }

    var modelUrl = resolveModelUrl(shoeId);
    showToast('Loading 3D model...', 4000);

    var loader = (typeof createVayelleGLTFLoader === 'function')
      ? createVayelleGLTFLoader()
      : new THREE.GLTFLoader();

    var ready = (typeof whenVayelleDecodersReady === 'function')
      ? whenVayelleDecodersReady()
      : Promise.resolve();

    ready.then(function () {
      loader.load(modelUrl, function (gltf) {
        var root = gltf.scene;
        // Normalize shoe to maxDim = 2.5 centered on ground y = 0
        var box = new THREE.Box3().setFromObject(root);
        var size = box.getSize(new THREE.Vector3());
        var maxDim = Math.max(size.x, size.y, size.z, 1e-4);
        var scale = 2.5 / maxDim;
        root.scale.setScalar(scale);
        root.updateMatrixWorld(true);
        var box2 = new THREE.Box3().setFromObject(root);
        var center = box2.getCenter(new THREE.Vector3());
        root.position.set(-center.x, -box2.min.y, -center.z);
        shoeGroup.add(root);

        // Collect meshes FIRST so adding overlay children never gets re-traversed by root.traverse()
        var targetMeshes = [];
        root.traverse(function (obj) {
          if (obj.isMesh && !(obj.userData && obj.userData._isPaintOverlay)) {
            if (/^PEEL_OFF_/i.test(obj.name || '')) {
              obj.visible = false;
              return;
            }
            if (!/shadow|floor|ground/i.test(obj.name || '')) {
              targetMeshes.push(obj);
            }
          }
        });
        // Detect Peel-off Paint Art panel meshes BEFORE attachPaintLayer() so we preserve their exact factory UVs
        var _preserveMeshNames = {};
        try {
          if (typeof window.VayellePeelPaint === 'object' && window.VayellePeelPaint) {
            var _preRtRaw = sessionStorage.getItem('vayelle_studio_roundtrip_state') || localStorage.getItem('vayelle_studio_roundtrip_state');
            var _preRt = _preRtRaw ? JSON.parse(_preRtRaw) : null;
            var _preCfg = (_preRt && _preRt.model_config_id) || (opt && opt.dataset && opt.dataset.configId) || '';
            var _prePP = window.VayellePeelPaint.resolveSupportedConfig(shoeId, _preCfg);
            var _prePaint = {};
            if (_preRt) {
              var _preMatch = (!_preRt.shoe_id || String(_preRt.shoe_id) === String(shoeId) || (_prePP && String(_preRt.model_config_id || '') === String(_prePP.id)));
              if (_preMatch && _preRt.paint_art && typeof _preRt.paint_art === 'object') {
                _prePaint = Object.assign({}, _preRt.paint_art);
              }
            }
            var _isFromPeelOff = (new URLSearchParams(window.location.search).get('from') === 'peel_off');
            if (_isFromPeelOff && Object.keys(_prePaint).length === 0 && typeof window.VayellePeelPaint.loadDraft === 'function') {
              var _pd1 = window.VayellePeelPaint.loadDraft(shoeId, '');
              var _pd2 = _prePP ? window.VayellePeelPaint.loadDraft(_prePP.id, '') : { paint_art: {} };
              _prePaint = Object.assign({}, _pd2.paint_art || {}, _pd1.paint_art || {});
            }
            if (_prePP && Array.isArray(_prePP.panels)) {
              _prePP.panels.forEach(function (pn) {
                if (_prePaint[pn.id] && pn.meshName) {
                  _preserveMeshNames[String(pn.meshName).toLowerCase()] = true;
                }
              });
            }
          }
        } catch (ePre) {}
        var idx = 0;
        targetMeshes.forEach(function (obj) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          var _mName = String(obj.name || '').toLowerCase();
          var _preserveUV = false;
          Object.keys(_preserveMeshNames).forEach(function (pn) {
            if (_mName === pn || _mName.indexOf(pn) !== -1) _preserveUV = true;
          });
          attachPaintLayer(obj, idx++, _preserveUV);
        });

        setCameraAngle('three_quarter');
        // Apply any component colors transferred from Design Studio (exact config-driven match + linear-accurate tint)
        try {
          var _tRtRaw = sessionStorage.getItem('vayelle_studio_roundtrip_state');
          var _tRt = null;
          try { _tRt = _tRtRaw ? JSON.parse(_tRtRaw) : null; } catch (_eRt) {}
          var _liveRaw = null;
          try { _liveRaw = localStorage.getItem('vayelle_live_color_state_' + shoeId) || localStorage.getItem('vayelle_live_color_state_latest'); } catch (_eLv) {}
          var _liveSnap = null;
          try { _liveSnap = _liveRaw ? JSON.parse(_liveRaw) : null; } catch (_eLv2) {}
          var rawTransfer = sessionStorage.getItem('vayelle_studio_to_paint_colors');
          var transfer = rawTransfer ? JSON.parse(rawTransfer) : null;
          if (rawTransfer) sessionStorage.removeItem('vayelle_studio_to_paint_colors');

          // Fallback to roundtrip state or persistent live color state if transfer key was already consumed
          var _hasTransferColors = transfer && transfer.colors && Object.keys(transfer.colors).length > 0;
          var colorMap = _hasTransferColors
            ? transfer.colors
            : ((_tRt && _tRt.component_colors && Object.keys(_tRt.component_colors).length > 0)
                ? Object.assign({}, _tRt.colors || {}, _tRt.component_colors)
                : ((_liveSnap && _liveSnap.component_colors && Object.keys(_liveSnap.component_colors).length > 0)
                    ? Object.assign({}, _liveSnap.colors || {}, _liveSnap.component_colors)
                    : ((_tRt && _tRt.colors && Object.keys(_tRt.colors).length > 0) ? _tRt.colors : ((_liveSnap && _liveSnap.colors) || {}))));
          var gradientMap = (transfer && transfer.gradients && Object.keys(transfer.gradients).length > 0)
            ? transfer.gradients
            : ((_tRt && _tRt.component_gradients && Object.keys(_tRt.component_gradients).length > 0)
                ? _tRt.component_gradients
                : ((_liveSnap && _liveSnap.component_gradients && typeof _liveSnap.component_gradients === 'object') ? _liveSnap.component_gradients : {}));
          var _tShoeId = (transfer && transfer.shoe_id) || (_tRt && _tRt.shoe_id) || (_liveSnap && _liveSnap.shoe_id) || '';

          if (Object.keys(colorMap).length > 0 || Object.keys(gradientMap).length > 0) {
            var _tCfgId = (shoeSelect && shoeSelect.selectedOptions && shoeSelect.selectedOptions[0] && shoeSelect.selectedOptions[0].dataset && shoeSelect.selectedOptions[0].dataset.configId) || '';
            var _tPpCfg = (typeof window.VayellePeelPaint === 'object' && window.VayellePeelPaint && typeof window.VayellePeelPaint.resolveSupportedConfig === 'function')
              ? window.VayellePeelPaint.resolveSupportedConfig(shoeId, _tCfgId)
              : null;
            var psVayCfg = (typeof vayelleGetConfig === 'function')
              ? (vayelleGetConfig(_tCfgId) || vayelleGetConfig(shoeId) || (_tRt && _tRt.model_config_id ? vayelleGetConfig(_tRt.model_config_id) : null) || (_tPpCfg ? vayelleGetConfig(_tPpCfg.id) : null))
              : null;
            var transferMatch = !_tShoeId ||
              String(_tShoeId) === String(shoeId) ||
              (_tRt && _tRt.model_config_id && (String(_tRt.model_config_id) === String(shoeId) || String(_tRt.model_config_id) === String(_tCfgId) || (_tPpCfg && String(_tRt.model_config_id) === String(_tPpCfg.id))));

            if (transferMatch) {
              var _srgbToLin = function (v) {
                var c = v / 255;
                return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
              };
              var _linToSrgb = function (c) {
                c = Math.max(0, Math.min(1, c));
                var v = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
                return Math.max(0, Math.min(255, Math.round(v * 255)));
              };
              var _applyLinearTintToCanvas = function (ctx, hexStr) {
                var h = String(hexStr || '#FFFFFF').replace('#', '').trim();
                if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
                var n = parseInt(h, 16);
                if (!Number.isFinite(n)) return;
                var tr = _srgbToLin((n >> 16) & 255);
                var tg = _srgbToLin((n >> 8) & 255);
                var tb = _srgbToLin(n & 255);
                var imgData = ctx.getImageData(0, 0, TEX_SIZE, TEX_SIZE);
                var d = imgData.data;
                for (var pi = 0; pi < d.length; pi += 4) {
                  if (d[pi + 3] === 0) continue;
                  d[pi]     = _linToSrgb(_srgbToLin(d[pi])     * tr);
                  d[pi + 1] = _linToSrgb(_srgbToLin(d[pi + 1]) * tg);
                  d[pi + 2] = _linToSrgb(_srgbToLin(d[pi + 2]) * tb);
                }
                ctx.putImageData(imgData, 0, 0);
              };
              var _applyVertexGrad = function (obj, colorA, colorB) {
                if (!obj || !obj.geometry || !obj.geometry.attributes || !obj.geometry.attributes.position) return false;
                if (!obj.userData._vayelleGradGeomCloned) {
                  obj.geometry = obj.geometry.clone();
                  obj.userData._vayelleGradGeomCloned = true;
                }
                var geom = obj.geometry;
                geom.computeBoundingBox();
                var bb = geom.boundingBox;
                var pos = geom.attributes.position;
                var sx = bb ? (bb.max.x - bb.min.x) : 0;
                var sz = bb ? (bb.max.z - bb.min.z) : 0;
                var useAxis = (sx >= sz && sx >= 1e-4) ? 'x' : (sz >= 1e-4 ? 'z' : 'y');
                var minV = bb ? bb.min[useAxis] : 0;
                var span = Math.max(1e-4, bb ? (bb.max[useAxis] - bb.min[useAxis]) : 1);
                var cA = new THREE.Color(colorA || '#C96337').convertSRGBToLinear();
                var cB = new THREE.Color(colorB || '#1D4ED8').convertSRGBToLinear();
                var arr = new Float32Array(pos.count * 3);
                for (var gi = 0; gi < pos.count; gi++) {
                  var gv = useAxis === 'x' ? pos.getX(gi) : (useAxis === 'z' ? pos.getZ(gi) : pos.getY(gi));
                  var gt = Math.max(0, Math.min(1, (gv - minV) / span));
                  arr[gi * 3] = cA.r + (cB.r - cA.r) * gt;
                  arr[gi * 3 + 1] = cA.g + (cB.g - cA.g) * gt;
                  arr[gi * 3 + 2] = cA.b + (cB.b - cA.b) * gt;
                }
                geom.setAttribute('color', new THREE.BufferAttribute(arr, 3));
                geom.attributes.color.needsUpdate = true;
                return true;
              };
              var _findGradForLayer = function (lObj, mName, lKey, cfgKey) {
                if (!gradientMap || !Object.keys(gradientMap).length) return null;
                if (cfgKey && gradientMap[cfgKey] && gradientMap[cfgKey].colorA && gradientMap[cfgKey].colorB) {
                  return gradientMap[cfgKey];
                }
                var tMesh = lObj.baseMesh || lObj.mesh;
                var matName = String(lObj.origMatName || (tMesh && tMesh.material && tMesh.material.name) || '').trim();
                var meshName = String((tMesh && tMesh.name) || mName || '').trim();
                var match = null;
                Object.keys(gradientMap).some(function (gk) {
                  var gs = gradientMap[gk];
                  if (!gs || !gs.colorA || !gs.colorB) return false;
                  var gLow = gk.toLowerCase();
                  if (gLow === String(lKey).toLowerCase() || gLow === String(mName).toLowerCase() || gLow === meshName.toLowerCase() || (matName && gLow === matName.toLowerCase())) {
                    match = gs;
                    return true;
                  }
                  if (psVayCfg && psVayCfg.components && psVayCfg.components[gk]) {
                    var def = psVayCfg.components[gk];
                    var mNames = Array.isArray(def.matchNames) && def.matchNames.length ? def.matchNames : [gk];
                    var meshNames = Array.isArray(def.meshNames) ? def.meshNames : [];
                    if (def.identifyBy === 'material' && mNames.indexOf(matName) !== -1) { match = gs; return true; }
                    if (def.identifyBy === 'node' && meshName === gk) { match = gs; return true; }
                    if (def.identifyBy === 'dynamic' && (meshNames.indexOf(meshName) !== -1 || mNames.indexOf(matName) !== -1)) { match = gs; return true; }
                  }
                  return false;
                });
                return match;
              };
              var _findColorByConfig = function (lObj, mName) {
                if (!psVayCfg || !psVayCfg.components) return null;
                var matName = String(lObj.origMatName || (lObj.material && lObj.material.name) || '').trim();
                var comps = psVayCfg.components;
                var keys = Object.keys(comps);
                for (var ci = 0; ci < keys.length; ci++) {
                  var ck = keys[ci];
                  var def = comps[ck];
                  if (!def) continue;
                  var mNames = Array.isArray(def.matchNames) && def.matchNames.length ? def.matchNames : [ck];
                  var meshNames = Array.isArray(def.meshNames) ? def.meshNames : [];
                  var matched = (def.identifyBy === 'material' && mNames.indexOf(matName) !== -1) ||
                                (def.identifyBy === 'node' && mName === ck) ||
                                (def.identifyBy === 'dynamic' && (meshNames.indexOf(mName) !== -1 || mNames.indexOf(matName) !== -1));
                  if (matched) {
                    // Explicit component_colors ALWAYS win over preserveOriginal (matches Design Studio behavior!)
                    var cVal = colorMap[ck];
                    if (!cVal && !def.preserveOriginal && psVayCfg.legacyMap) {
                      Object.keys(psVayCfg.legacyMap).forEach(function (lk) {
                        if (!cVal && psVayCfg.legacyMap[lk] === ck && colorMap[lk]) cVal = colorMap[lk];
                      });
                    }
                    if (!cVal && !def.preserveOriginal && _tRt && _tRt.colors && psVayCfg.legacyMap) {
                      Object.keys(psVayCfg.legacyMap).forEach(function (lk) {
                        if (!cVal && psVayCfg.legacyMap[lk] === ck && _tRt.colors[lk]) cVal = _tRt.colors[lk];
                      });
                    }
                    return (typeof cVal === 'string' && /^#[0-9a-f]{6}$/i.test(cVal))
                      ? { key: ck, hex: cVal, defHex: def.default || '', explicit: Boolean(colorMap[ck]) }
                      : { key: ck, hex: '', defHex: def.default || '', explicit: false };
                  }
                }
                return null;
              };
              var partPatterns = {
                sole: /sole|midsole|outsole|heel_sole|rubber|bottom/i,
                laces: /lace/i,
                tongue: /tongue/i,
                lining: /lining|inner|collar|interior/i,
                insole: /insole|footbed/i,
                tag: /tag|logo|label|badge/i,
                heel: /heel|patch|back/i,
                mesh: /upper|mesh|body|panel|vamp|quarter|toe|side/i,
                upper: /upper|body|panel|vamp|quarter|toe|heel|side|mesh|leather|shoe/i
              };
              var appliedCount = 0;
              Object.keys(meshLayers).forEach(function (k) {
                var l = meshLayers[k];
                var mName = (l.isOverlay && l.baseMesh && l.baseMesh.name) ? l.baseMesh.name : ((l.mesh && l.mesh.name) || k || '');
                var chosenHex = '';
                var cfgHit = _findColorByConfig(l, mName);
                var targetMesh = l.baseMesh || l.mesh;
                var gradHit = _findGradForLayer(l, mName, k, cfgHit && cfgHit.key);
                if (gradHit && targetMesh && targetMesh.material && _applyVertexGrad(targetMesh, gradHit.colorA, gradHit.colorB)) {
                  var gm = Array.isArray(targetMesh.material) ? targetMesh.material : [targetMesh.material];
                  gm.forEach(function (m) {
                    if (!m) return;
                    m.vertexColors = true;
                    if (m.color) m.color.setHex(0xFFFFFF);
                    m.needsUpdate = true;
                  });
                  var _isSoleGrad = /sole|midsole|outsole|heel_sole|rubber|bottom/i.test(String((cfgHit && cfgHit.key) || '') + ' ' + mName);
                  if (!l.isOverlay && (!l.originalMap || _isSoleGrad)) {
                    var gbCtx = l.baseCanvas.getContext('2d');
                    gbCtx.save();
                    gbCtx.globalCompositeOperation = 'source-over';
                    gbCtx.fillStyle = '#FFFFFF';
                    gbCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
                    gbCtx.restore();
                    refreshComposite(l);
                  }
                  appliedCount++;
                  return;
                }
                if (targetMesh && targetMesh.material) {
                  var sm = Array.isArray(targetMesh.material) ? targetMesh.material : [targetMesh.material];
                  sm.forEach(function (m) { if (m && m.vertexColors) { m.vertexColors = false; m.needsUpdate = true; } });
                }
                if (cfgHit) {
                  chosenHex = cfgHit.hex;
                  // Exact config matched this part: never fall back to colorMap.upper and overwrite another part!
                } else if (!psVayCfg) {
                  // 1) Direct mesh/key match first (for unconfigured/imported multi-part GLB shoes)
                  Object.keys(colorMap).some(function (ck) {
                    var cVal = colorMap[ck];
                    if (typeof cVal === 'string' && /^#[0-9a-f]{6}$/i.test(cVal)) {
                      if (ck.toLowerCase() === mName.toLowerCase() || ck.toLowerCase() === k.toLowerCase()) {
                        chosenHex = cVal;
                        return true;
                      }
                    }
                    return false;
                  });
                  // 2) Semantic part pattern match
                  if (!chosenHex) {
                    ['sole', 'laces', 'tongue', 'lining', 'insole', 'tag', 'heel', 'mesh', 'upper'].some(function (part) {
                      var cVal = colorMap[part];
                      if (typeof cVal === 'string' && /^#[0-9a-f]{6}$/i.test(cVal) && partPatterns[part] && partPatterns[part].test(mName)) {
                        chosenHex = cVal;
                        return true;
                      }
                      return false;
                    });
                  }
                  // 3) Upper fallback only when no config exists
                  if (!chosenHex && typeof colorMap.upper === 'string' && /^#[0-9a-f]{6}$/i.test(colorMap.upper)) {
                    chosenHex = colorMap.upper;
                  }
                }
                if (!chosenHex) return;
                var isSameAsDefaultWhite = /^#(ffffff|fefefe)$/i.test(chosenHex) && (!cfgHit || !cfgHit.defHex || /^#(ffffff|fefefe)$/i.test(cfgHit.defHex));
                if (l.isOverlay) {
                  if (l.baseMesh && l.baseMesh.material && l.baseMesh.material.color) {
                    l.baseMesh.material.color.set(chosenHex).convertSRGBToLinear();
                    l.baseMesh.material.needsUpdate = true;
                    appliedCount++;
                  }
                  return;
                }
                if (l.originalMap) {
                  if (isSameAsDefaultWhite) return;
                  try {
                    _applyLinearTintToCanvas(l.baseCanvas.getContext('2d'), chosenHex);
                    refreshComposite(l);
                    appliedCount++;
                  } catch (tintErr) {
                    // Fallback if canvas tainted (CORS)
                    var bCtxMap = l.baseCanvas.getContext('2d');
                    bCtxMap.save();
                    bCtxMap.globalCompositeOperation = 'multiply';
                    bCtxMap.fillStyle = chosenHex;
                    bCtxMap.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
                    bCtxMap.restore();
                    refreshComposite(l);
                    appliedCount++;
                  }
                  return;
                }
                var bCtx = l.baseCanvas.getContext('2d');
                bCtx.save();
                bCtx.globalCompositeOperation = 'source-over';
                bCtx.fillStyle = chosenHex;
                bCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
                bCtx.restore();
                refreshComposite(l);
                appliedCount++;
              });
              if (appliedCount > 0) {
                showToast('Loaded your Design Studio colors — ready to paint!');
              } else {
                showToast('Ready to paint directly on the 3D shoe!');
              }
            } else {
              showToast('Ready to paint directly on the 3D shoe!');
            }
          } else {
            showToast('Ready to paint directly on the 3D shoe!');
          }
        } catch (e) {
          showToast('Ready to paint directly on the 3D shoe!');
        }
        if (loadPaintId) {
          loadPaintedDesign(loadPaintId);
        }
        // Keep Design Studio 3D charms, chains, bows & decorations visible on the shoe while painting!
        try {
          var rawRt = sessionStorage.getItem('vayelle_studio_roundtrip_state');
          if (rawRt && typeof window.Vayelle3DDecos === 'object' && window.Vayelle3DDecos && typeof window.Vayelle3DDecos.init === 'function') {
            var rt = JSON.parse(rawRt);
            var rtCfgId = (rt && rt.model_config_id) || (shoeSelect && shoeSelect.selectedOptions && shoeSelect.selectedOptions[0] && shoeSelect.selectedOptions[0].dataset && shoeSelect.selectedOptions[0].dataset.configId) || '';
            var ppCfgObj = (typeof window.VayellePeelPaint === 'object' && window.VayellePeelPaint && typeof window.VayellePeelPaint.resolveSupportedConfig === 'function')
              ? window.VayellePeelPaint.resolveSupportedConfig(shoeId, rtCfgId)
              : null;
            var rtMatch = rt && (
              !rt.shoe_id ||
              String(rt.shoe_id) === String(shoeId) ||
              (rt.model_config_id && ppCfgObj && String(rt.model_config_id) === String(ppCfgObj.id)) ||
              (rt.model_config_id && String(rt.model_config_id) === String(shoeId))
            );
            var physList = (rtMatch && Array.isArray(rt.decos))
              ? rt.decos.filter(function (d) { return d && d.layer_type !== 'uv_decal' && (d.item_id || d.itemId || d.deco_type === 'physical_3d'); })
              : [];
            var rtPeel = (rtMatch && rt.peel_off && typeof rt.peel_off === 'object') ? Object.assign({}, rt.peel_off) : {};
            var rtPaint = (rtMatch && rt.paint_art && typeof rt.paint_art === 'object') ? Object.assign({}, rt.paint_art) : {};
            // Fallback to localStorage draft ONLY when coming from Peel-off Studio so old peel-off drafts never leak onto Design Studio shoes
            var _isFromPeelOffRt = (new URLSearchParams(window.location.search).get('from') === 'peel_off');
            if (_isFromPeelOffRt && Object.keys(rtPeel).length === 0 && Object.keys(rtPaint).length === 0 && typeof window.VayellePeelPaint === 'object' && window.VayellePeelPaint && typeof window.VayellePeelPaint.loadDraft === 'function') {
              var _d1 = window.VayellePeelPaint.loadDraft(shoeId, '');
              var _d2 = ppCfgObj ? window.VayellePeelPaint.loadDraft(ppCfgObj.id, '') : { peel_off: {}, paint_art: {} };
              rtPeel = Object.assign({}, _d2.peel_off || {}, _d1.peel_off || {});
              rtPaint = Object.assign({}, _d2.paint_art || {}, _d1.paint_art || {});
            }
            var hasPP = Object.keys(rtPeel).length > 0 || Object.keys(rtPaint).length > 0;
            if (hasPP && ppCfgObj && typeof window.VayellePeelPaint.Controller === 'function') {
              var ppCtrl = new window.VayellePeelPaint.Controller({ highlightEnabled: false });
              ppCtrl.attachModel(root, shoeId, ppCfgObj.id, { highlightEnabled: false });
              ppCtrl.setState({ peel_off: rtPeel, paint_art: rtPaint });
              // Because preserved meshes use a transparent 3x2 paint overlay on top of their untouched factory UVs,
              // ppCtrl renders the EXACT vibrant Peel-off / Paint Art texture underneath with zero stretching!
              showToast('Loaded your Peel-off / Paint Art design — ready to paint!');
            }
            if (physList.length > 0) {
              var decoCtrl = window.Vayelle3DDecos;
              decoCtrl.init({
                scene: scene,
                camera: camera,
                renderer: renderer,
                controls: controls,
                assembly: shoeGroup,
                glbGroup: root
              });
              decoCtrl.loadManifest().then(function () {
                // Normalize product_id to current shoeId so slug vs Mongo ObjectId (e.g. "cloud-street" vs "6af34e...") never drops charms!
                var normalizedPhys = physList.map(function (d) {
                  return Object.assign({}, d, { product_id: shoeId });
                });
                decoCtrl.hydrateRecords(normalizedPhys, { productId: shoeId });
                showToast('Loaded your shoe + ' + normalizedPhys.length + ' 3D charm' + (normalizedPhys.length === 1 ? '' : 's') + '/deco' + (normalizedPhys.length === 1 ? '' : 's') + '!');
              }).catch(function () { /* ignore manifest error */ });
            }
          }
        } catch (decoErr) {
          console.warn('[Paint Studio] Could not mount Design Studio 3D charms:', decoErr);
        }
      }, undefined, function (err) {
        console.error('[Paint Studio] Failed to load GLB:', err);
        showToast('Could not load 3D model for this shoe.');
      });
    });
  }

  // ── Undo / Redo Snapshot Stack ─────────────────────────────────────────────

  function captureSnapshot() {
    var snap = {};
    Object.keys(meshLayers).forEach(function (k) {
      var l = meshLayers[k];
      if (l.dirty) {
        snap[k] = l.paintCanvas.toDataURL('image/png');
      }
    });
    return snap;
  }

  function applySnapshot(snap) {
    Object.keys(meshLayers).forEach(function (k) {
      var l = meshLayers[k];
      var ctx = l.paintCanvas.getContext('2d');
      ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
      l.dirty = false;
      if (snap && snap[k]) {
        var img = new Image();
        img.onload = function () {
          ctx.drawImage(img, 0, 0, TEX_SIZE, TEX_SIZE);
          l.dirty = true;
          refreshComposite(l);
        };
        img.src = snap[k];
      } else {
        refreshComposite(l);
      }
    });
  }

  function updateHistoryButtons() {
    if (undoBtn) undoBtn.disabled = state.undoStack.length === 0;
    if (redoBtn) redoBtn.disabled = state.redoStack.length === 0;
  }

  function pushUndo(snap) {
    state.undoStack.push(snap);
    if (state.undoStack.length > MAX_HISTORY) state.undoStack.shift();
    state.redoStack = [];
    updateHistoryButtons();
  }

  function doUndo() {
    if (!state.undoStack.length) return;
    state.redoStack.push(captureSnapshot());
    var prev = state.undoStack.pop();
    applySnapshot(prev);
    updateHistoryButtons();
    showToast('Undid last action');
  }

  function doRedo() {
    if (!state.redoStack.length) return;
    state.undoStack.push(captureSnapshot());
    var next = state.redoStack.pop();
    applySnapshot(next);
    updateHistoryButtons();
    showToast('Redid action');
  }

  // ── Drawing & Brush Stamps ─────────────────────────────────────────────────

  function activePaintHex(t) {
    if (state.colorMode !== 'gradient') return state.color;
    var a = hexToRgbObj(state.gradColors[0]);
    var b = hexToRgbObj(state.gradColors[1]);
    var f = typeof t === 'number' ? Math.max(0, Math.min(1, t)) : (0.5 - 0.5 * Math.cos((state.strokeDist || 0) * 0.05));
    return rgbToHex(a.r + (b.r - a.r) * f, a.g + (b.g - a.g) * f, a.b + (b.b - a.b) * f);
  }

  function hexToRgbObj(hex) {
    var clean = String(hex || '#000000').replace('#', '').trim();
    if (clean.length === 3) clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    var num = parseInt(clean, 16);
    if (!Number.isFinite(num)) num = 0;
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function activeFillOrStrokeStyle(ctx, x0, y0, x1, y1, alpha) {
    if (state.colorMode !== 'gradient') return hexToRgba(state.color, alpha);
    var gx0 = x0, gy0 = y0, gx1 = x1, gy1 = y1;
    if (Math.hypot(gx1 - gx0, gy1 - gy0) < 2) { gx1 = gx0 + 100; gy1 = gy0 + 100; }
    var g = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
    g.addColorStop(0, hexToRgba(state.gradColors[0], alpha));
    g.addColorStop(1, hexToRgba(state.gradColors[1], alpha));
    return g;
  }

  function stampBrush(ctx, x, y, dx, dy) {
    var r = Math.max(1, state.size * 0.5);
    var t = state.tool;
    var curHex = activePaintHex();
    ctx.save();
    if (t === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      var eg = ctx.createRadialGradient(x, y, r * state.hardness * 0.8, x, y, r);
      eg.addColorStop(0, 'rgba(0,0,0,' + state.opacity + ')');
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (t === 'pencil') {
      ctx.fillStyle = hexToRgba(curHex, state.opacity);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, r * 0.55), 0, Math.PI * 2);
      ctx.fill();
    } else if (t === 'airbrush') {
      var dots = Math.max(8, Math.round(r * 1.4));
      for (var i = 0; i < dots; i++) {
        var ang = Math.random() * Math.PI * 2;
        var rad = Math.sqrt(Math.random()) * r * 1.35;
        ctx.fillStyle = hexToRgba(curHex, state.opacity * 0.14);
        ctx.fillRect(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad, 2, 2);
      }
    } else if (t === 'calligraphy') {
      ctx.translate(x, y);
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = hexToRgba(curHex, state.opacity);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.15, Math.max(1.8, r * 0.28), 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (t === 'marker') {
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(dy || 0, dx || 1) + 0.35);
      ctx.fillStyle = hexToRgba(curHex, state.opacity * 0.32);
      ctx.fillRect(-r * 0.9, -r * 0.35, r * 1.8, r * 0.7);
    } else {
      // Round Brush & Smooth Brush with adjustable Hardness & Opacity
      var hStop = Math.max(0.05, Math.min(0.98, state.hardness * (t === 'smooth_brush' ? 0.72 : 1.0)));
      var grad = ctx.createRadialGradient(x, y, r * hStop * 0.85, x, y, r);
      grad.addColorStop(0, hexToRgba(curHex, state.opacity * (t === 'smooth_brush' ? 0.75 : 1.0)));
      grad.addColorStop(1, hexToRgba(curHex, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function getAtlasCellRect(pt) {
    var cellW = TEX_SIZE / 3;
    var cellH = TEX_SIZE / 2;
    var col = Math.max(0, Math.min(2, Math.floor(pt.x / cellW)));
    var row = Math.max(0, Math.min(1, Math.floor(pt.y / cellH)));
    return { col: col, row: row, x: col * cellW, y: row * cellH, w: cellW, h: cellH };
  }

  function strokeSegment(layer, p0, p1) {
    var ctx = layer.paintCanvas.getContext('2d');
    var dx = p1.x - p0.x;
    var dy = p1.y - p0.y;
    var dist = Math.hypot(dx, dy);
    var step = Math.max(1.5, state.size * (state.tool === 'airbrush' ? 0.25 : 0.14));
    var steps = Math.max(1, Math.ceil(dist / step));
    var useCellClip = Boolean(layer.reunwrapped);
    var cell = useCellClip ? getAtlasCellRect(p0) : null;
    if (useCellClip) {
      var cell1 = getAtlasCellRect(p1);
      if (cell1.col !== cell.col || cell1.row !== cell.row) {
        // Never draw a brushstroke across two different 3x2 UV atlas cells!
        return;
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(cell.x, cell.y, cell.w, cell.h);
      ctx.clip();
    }
    for (var i = 0; i <= steps; i++) {
      var f = i / steps;
      state.strokeDist = (state.strokeDist || 0) + (dist / steps);
      stampBrush(ctx, p0.x + dx * f, p0.y + dy * f, dx, dy);
    }
    if (useCellClip) {
      ctx.restore();
    }
    layer.dirty = true;
    refreshComposite(layer);
  }

  // ── MS Paint-like Shape Renderer ───────────────────────────────────────────

  function drawShape(ctx, tool, p0, p1, freePts) {
    var lw = Math.max(2, state.size * 0.45);
    var x0 = p0.x, y0 = p0.y, x1 = p1.x, y1 = p1.y;
    var cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5;
    var rx = Math.abs(x1 - x0) * 0.5, ry = Math.abs(y1 - y0) * 0.5;
    var rad = Math.hypot(x1 - x0, y1 - y0);

    ctx.save();
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = activeFillOrStrokeStyle(ctx, x0, y0, x1, y1, state.opacity);
    ctx.fillStyle = activeFillOrStrokeStyle(ctx, x0, y0, x1, y1, state.opacity);
    ctx.beginPath();

    if (tool === 'line') {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.restore();
      return;
    } else if (tool === 'arrow') {
      var ang = Math.atan2(y1 - y0, x1 - x0);
      var head = Math.max(14, lw * 3.0);
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - head * Math.cos(ang - 0.5), y1 - head * Math.sin(ang - 0.5));
      ctx.lineTo(x1 - head * Math.cos(ang + 0.5), y1 - head * Math.sin(ang + 0.5));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    } else if (tool === 'rectangle') {
      ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    } else if (tool === 'triangle') {
      ctx.moveTo(cx, Math.min(y0, y1));
      ctx.lineTo(Math.max(x0, x1), Math.max(y0, y1));
      ctx.lineTo(Math.min(x0, x1), Math.max(y0, y1));
      ctx.closePath();
    } else if (tool === 'circle') {
      ctx.arc(x0, y0, Math.max(2, rad), 0, Math.PI * 2);
    } else if (tool === 'ellipse') {
      ctx.ellipse(cx, cy, Math.max(2, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
    } else if (tool === 'star') {
      var spikes = 5;
      var outerR = Math.max(4, rad);
      var innerR = outerR * 0.44;
      for (var s = 0; s < spikes * 2; s++) {
        var r = (s % 2 === 0) ? outerR : innerR;
        var a = (s * Math.PI) / spikes - Math.PI / 2;
        if (s === 0) ctx.moveTo(x0 + Math.cos(a) * r, y0 + Math.sin(a) * r);
        else ctx.lineTo(x0 + Math.cos(a) * r, y0 + Math.sin(a) * r);
      }
      ctx.closePath();
    } else if (tool === 'polygon') {
      var sides = Math.max(3, Math.min(12, state.polySides));
      var pr = Math.max(4, rad);
      for (var k = 0; k < sides; k++) {
        var pa = (k * 2 * Math.PI) / sides - Math.PI / 2;
        if (k === 0) ctx.moveTo(x0 + Math.cos(pa) * pr, y0 + Math.sin(pa) * pr);
        else ctx.lineTo(x0 + Math.cos(pa) * pr, y0 + Math.sin(pa) * pr);
      }
      ctx.closePath();
    } else if (tool === 'freeform' && freePts && freePts.length > 1) {
      ctx.moveTo(freePts[0].x, freePts[0].y);
      for (var fi = 1; fi < freePts.length; fi++) ctx.lineTo(freePts[fi].x, freePts[fi].y);
      if (state.shapeMode !== 'stroke') ctx.closePath();
    }

    if (state.shapeMode === 'fill' || state.shapeMode === 'both') ctx.fill();
    if (state.shapeMode === 'stroke' || state.shapeMode === 'both') ctx.stroke();
    ctx.restore();
  }

  // ── Pointer Raycasting ─────────────────────────────────────────────────────

  function raycastShoe(evt) {
    var rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    var hits = raycaster.intersectObjects(paintableMeshes, false);
    if (!hits.length) return null;
    var hit = hits[0];
    if (!hit.uv) return null;
    var key = hit.object.userData && hit.object.userData._paintLayerKey;
    var layer = key ? meshLayers[key] : null;
    if (!layer) return null;
    return { layer: layer, pt: wrapUV(hit.uv.x, hit.uv.y), hit: hit };
  }

  var TOOL_CURSOR_SVGS = {
    brush: {
      size: 28, hot: '3 25',
      svg: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M22.8 3.2a2.2 2.2 0 0 1 0 3.1l-9.6 9.6-3.1-3.1 9.6-9.6a2.2 2.2 0 0 1 3.1 0Z" fill="%23C96337" stroke="%23FFFFFF" stroke-width="2.4"/><path d="M22.8 3.2a2.2 2.2 0 0 1 0 3.1l-9.6 9.6-3.1-3.1 9.6-9.6a2.2 2.2 0 0 1 3.1 0Z" fill="%23C96337" stroke="%231C1917" stroke-width="1.3"/><path d="M10.1 12.8c-2.2 0-3.7 1.6-3.7 3.6 0 1.4-1.5 2.4-3.1 2.8 1.5 1.5 3.6 2.3 5.5 2.3 2.7 0 4.8-1.9 4.8-4.5 0-1-.4-1.9-1-2.6" fill="%23FAF8F4" stroke="%23FFFFFF" stroke-width="2.4"/><path d="M10.1 12.8c-2.2 0-3.7 1.6-3.7 3.6 0 1.4-1.5 2.4-3.1 2.8 1.5 1.5 3.6 2.3 5.5 2.3 2.7 0 4.8-1.9 4.8-4.5 0-1-.4-1.9-1-2.6Z" fill="%23FAF8F4" stroke="%231C1917" stroke-width="1.3"/></g>'
    },
    pencil: {
      size: 28, hot: '2 26',
      svg: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 3.5a2.4 2.4 0 0 1 3.4 3.4L8.6 22.2 3 25l2.8-5.6L20.5 3.5Z" fill="%23F6D365" stroke="%23FFFFFF" stroke-width="2.5"/><path d="M20.5 3.5a2.4 2.4 0 0 1 3.4 3.4L8.6 22.2 3 25l2.8-5.6L20.5 3.5Z" fill="%23F6D365" stroke="%231C1917" stroke-width="1.3"/><path d="m18.2 5.8 3.4 3.4" stroke="%23C96337" stroke-width="2.2"/><path d="m5.8 19.4 2.8 2.8" stroke="%231C1917" stroke-width="1.2"/><circle cx="3" cy="25" r="1.2" fill="%231C1917"/></g>'
    },
    smooth_brush: {
      size: 28, hot: '3 24',
      svg: '<g fill="none" stroke-linecap="round"><path d="M4 21c3.5-8 7.5-8 11 0s7.5 8 11 0" stroke="%23FFFFFF" stroke-width="4.2"/><path d="M4 21c3.5-8 7.5-8 11 0s7.5 8 11 0" stroke="%231C1917" stroke-width="2.1"/><circle cx="4" cy="21" r="2.6" fill="%23C96337" stroke="%23FFFFFF" stroke-width="1.2"/></g>'
    },
    airbrush: {
      size: 28, hot: '24 5',
      svg: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="9" height="12" rx="2.5" fill="%23FAF8F4" stroke="%23FFFFFF" stroke-width="2.4"/><rect x="4" y="11" width="9" height="12" rx="2.5" fill="%23FAF8F4" stroke="%231C1917" stroke-width="1.3"/><path d="M6.5 11V8h4v3M13 8h3.5" stroke="%231C1917" stroke-width="1.5"/><circle cx="21" cy="4.5" r="1.3" fill="%23C96337"/><circle cx="24" cy="7.5" r="1.1" fill="%23C96337"/><circle cx="20.5" cy="9.5" r="1.1" fill="%23C96337"/><circle cx="24.5" cy="12" r="0.9" fill="%231C1917"/></g>'
    },
    calligraphy: {
      size: 28, hot: '2 26',
      svg: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3 11.5 12.5 5 24l11.5-6.5L26 8 21 3Z" fill="%23242321" stroke="%23FFFFFF" stroke-width="2.4"/><path d="M21 3 11.5 12.5 5 24l11.5-6.5L26 8 21 3Z" fill="%23FAF8F4" stroke="%231C1917" stroke-width="1.3"/><path d="m5 24 6.2-6.2" stroke="%23C96337" stroke-width="1.6"/><circle cx="12.5" cy="16.5" r="1.4" fill="%23C96337"/></g>'
    },
    marker: {
      size: 28, hot: '3 25',
      svg: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M18.5 3.5 24 9 11 22l-7 2 2-7L18.5 3.5Z" fill="%23FAF8F4" stroke="%23FFFFFF" stroke-width="2.4"/><path d="M18.5 3.5 24 9 11 22l-7 2 2-7L18.5 3.5Z" fill="%23FAF8F4" stroke="%231C1917" stroke-width="1.3"/><path d="m6 17 5 5" stroke="%23C96337" stroke-width="2.4"/></g>'
    },
    eraser: {
      size: 28, hot: '5 23',
      svg: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="m8 23-4.5-4.5a2.4 2.4 0 0 1 0-3.4L14.8 3.8a2.4 2.4 0 0 1 3.4 0l5.5 5.5a2.4 2.4 0 0 1 0 3.4L14 23H8Z" fill="%23F8C8D4" stroke="%23FFFFFF" stroke-width="2.4"/><path d="m8 23-4.5-4.5a2.4 2.4 0 0 1 0-3.4L14.8 3.8a2.4 2.4 0 0 1 3.4 0l5.5 5.5a2.4 2.4 0 0 1 0 3.4L14 23H8Z" fill="%23F8C8D4" stroke="%231C1917" stroke-width="1.3"/><path d="m7.5 11.5 9 9" stroke="%231C1917" stroke-width="1.2"/></g>'
    },
    bucket: {
      size: 28, hot: '23 22',
      svg: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="m20 12-8.5-8.5-9 9a2.2 2.2 0 0 0 0 3.1l5.4 5.4c.9.9 2.2.9 3.1 0L20 12Z" fill="%23FAF8F4" stroke="%23FFFFFF" stroke-width="2.4"/><path d="m20 12-8.5-8.5-9 9a2.2 2.2 0 0 0 0 3.1l5.4 5.4c.9.9 2.2.9 3.1 0L20 12Z" fill="%23FAF8F4" stroke="%231C1917" stroke-width="1.3"/><path d="M23 21.5a2.3 2.3 0 1 1-4.6 0c0-1.6 1.9-2.8 2.3-4.5.4 1.7 2.3 2.9 2.3 4.5Z" fill="%23C96337" stroke="%231C1917" stroke-width="1.2"/></g>'
    },
    eyedropper: {
      size: 28, hot: '2 26',
      svg: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="m3 25 1.5-4.5L15.8 9.2l3 3L7.5 23.5 3 25Z" fill="%23FAF8F4" stroke="%23FFFFFF" stroke-width="2.4"/><path d="m3 25 1.5-4.5L15.8 9.2l3 3L7.5 23.5 3 25Z" fill="%23FAF8F4" stroke="%231C1917" stroke-width="1.3"/><path d="m17 7.5 3.6-3.6a2.3 2.3 0 1 1 3.3 3.3L20.3 10.8" fill="%23C96337" stroke="%231C1917" stroke-width="1.3"/></g>'
    },
    line: { size: 24, hot: '4 20', svg: '<line x1="4" y1="20" x2="20" y2="4" stroke="%23FFFFFF" stroke-width="4.2" stroke-linecap="round"/><line x1="4" y1="20" x2="20" y2="4" stroke="%231C1917" stroke-width="2.1" stroke-linecap="round"/>' },
    arrow: { size: 24, hot: '20 4', svg: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20 20 4M11 4h9v9" stroke="%23FFFFFF" stroke-width="4.2"/><path d="M4 20 20 4M11 4h9v9" stroke="%231C1917" stroke-width="2"/></g>' },
    rectangle: { size: 24, hot: '4 6', svg: '<rect x="4" y="6" width="16" height="12" rx="2" fill="rgba(255,255,255,0.8)" stroke="%231C1917" stroke-width="1.8"/>' },
    triangle: { size: 24, hot: '12 4', svg: '<polygon points="12 4 21 19 3 19" fill="rgba(255,255,255,0.8)" stroke="%231C1917" stroke-width="1.8"/>' },
    circle: { size: 24, hot: '12 12', svg: '<circle cx="12" cy="12" r="8" fill="rgba(255,255,255,0.8)" stroke="%231C1917" stroke-width="1.8"/>' },
    ellipse: { size: 24, hot: '12 12', svg: '<ellipse cx="12" cy="12" rx="9" ry="5.5" fill="rgba(255,255,255,0.8)" stroke="%231C1917" stroke-width="1.8"/>' },
    star: { size: 24, hot: '12 3', svg: '<polygon points="12 3 14.9 8.9 21.4 9.8 16.7 14.4 17.8 20.9 12 17.8 6.2 20.9 7.3 14.4 2.6 9.8 9.1 8.9 12 3" fill="%23FAF8F4" stroke="%231C1917" stroke-width="1.6"/>' },
    polygon: { size: 24, hot: '12 3', svg: '<polygon points="12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5 12 3" fill="rgba(255,255,255,0.8)" stroke="%231C1917" stroke-width="1.8"/>' },
    freeform: { size: 24, hot: '4 17', svg: '<path d="M4 17c1-6 4-11 8-11 3 0 2 6 5 6 2 0 3-3 3-5" fill="none" stroke="%23FFFFFF" stroke-width="4" stroke-linecap="round"/><path d="M4 17c1-6 4-11 8-11 3 0 2 6 5 6 2 0 3-3 3-5" fill="none" stroke="%231C1917" stroke-width="2" stroke-linecap="round"/>' }
  };

  function applyToolCursor(tool) {
    if (!wrapEl) return;
    if (!tool || state.mode !== 'paint') {
      wrapEl.style.cursor = '';
      return;
    }
    var spec = TOOL_CURSOR_SVGS[tool] || TOOL_CURSOR_SVGS.brush;
    var sz = spec.size || 24;
    var uri = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="' + sz + '" height="' + sz + '" viewBox="0 0 ' + sz + ' ' + sz + '">' + spec.svg + '</svg>';
    wrapEl.style.cursor = 'url(\'' + uri + '\') ' + spec.hot + ', default';
  }

  function onPointerDown(evt) {
    if (evt.button !== 0 || state.mode !== 'paint') {
      controls.enabled = true;
      return;
    }
    var res = raycastShoe(evt);
    if (!res) {
      // Allow orbiting when dragging empty background, or deselect tool on tap
      state.bgTapStart = { x: evt.clientX, y: evt.clientY };
      controls.enabled = true;
      return;
    }
    state.bgTapStart = null;

    controls.enabled = false;
    // Prevent OrbitControls from starting a rotate/drag on the same pointerdown
    evt.stopImmediatePropagation();
    var layer = res.layer;
    var pt = res.pt;

    if (state.tool === 'eyedropper') {
      var pCtx = layer.compositeCanvas.getContext('2d');
      var px = pCtx.getImageData(Math.min(TEX_SIZE - 1, Math.floor(pt.x)), Math.min(TEX_SIZE - 1, Math.floor(pt.y)), 1, 1).data;
      setColor(rgbToHex(px[0], px[1], px[2]));
      showToast('Picked color ' + state.color);
      controls.enabled = true;
      return;
    }

    if (state.tool === 'bucket') {
      pushUndo(captureSnapshot());
      var bCtx = layer.paintCanvas.getContext('2d');
      bCtx.fillStyle = activeFillOrStrokeStyle(bCtx, 0, 0, TEX_SIZE, TEX_SIZE, state.opacity);
      bCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
      layer.dirty = true;
      refreshComposite(layer);
      showToast('Filled ' + layer.key.replace(/_/g, ' '));
      controls.enabled = true;
      return;
    }

    state.pendingUndoSnap = captureSnapshot();
    state.isDrawing = true;
    state.activeLayer = layer;
    state.lastPt = pt;
    state.smoothPt = { x: pt.x, y: pt.y };

    if (SHAPE_TOOLS[state.tool]) {
      state.shapeStart = pt;
      state.freeformPts = [pt];
    } else {
      strokeSegment(layer, pt, pt);
    }
  }

  function onPointerMove(evt) {
    if (!state.isDrawing || !state.activeLayer) return;
    var res = raycastShoe(evt);
    if (!res) return;
    var layer = state.activeLayer;
    var rawPt = res.pt;

    // If user drags onto another mesh during a brush stroke, smoothly switch layer
    if (!SHAPE_TOOLS[state.tool] && res.layer !== layer) {
      state.activeLayer = res.layer;
      layer = res.layer;
      state.lastPt = rawPt;
      state.smoothPt = { x: rawPt.x, y: rawPt.y };
      return;
    }

    if (SHAPE_TOOLS[state.tool]) {
      var prevCtx = layer.previewCanvas.getContext('2d');
      prevCtx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
      if (state.tool === 'freeform') state.freeformPts.push(rawPt);
      if (layer.reunwrapped && state.shapeStart) {
        var sCell = getAtlasCellRect(state.shapeStart);
        prevCtx.save();
        prevCtx.beginPath();
        prevCtx.rect(sCell.x, sCell.y, sCell.w, sCell.h);
        prevCtx.clip();
        drawShape(prevCtx, state.tool, state.shapeStart, rawPt, state.freeformPts);
        prevCtx.restore();
      } else {
        drawShape(prevCtx, state.tool, state.shapeStart, rawPt, state.freeformPts);
      }
      refreshComposite(layer);
    } else {
      // Never interpolate across different 3x2 UV atlas cells (prevents strokes bleeding onto opposite sides)
      if (layer.reunwrapped) {
        var cPrev = getAtlasCellRect(state.lastPt);
        var cCurr = getAtlasCellRect(rawPt);
        if (cPrev.col !== cCurr.col || cPrev.row !== cCurr.row) {
          state.lastPt = { x: rawPt.x, y: rawPt.y };
          state.smoothPt = { x: rawPt.x, y: rawPt.y };
          return;
        }
      }
      // Exponential pointer smoothing driven by Smoothness slider
      var alpha = Math.max(0.12, 1.0 - state.smoothness * 0.85);
      state.smoothPt.x += (rawPt.x - state.smoothPt.x) * alpha;
      state.smoothPt.y += (rawPt.y - state.smoothPt.y) * alpha;
      // Avoid jump streaks across UV atlas cell seams
      if (Math.hypot(state.smoothPt.x - state.lastPt.x, state.smoothPt.y - state.lastPt.y) < TEX_SIZE * 0.16) {
        strokeSegment(layer, state.lastPt, state.smoothPt);
      }
      state.lastPt = { x: state.smoothPt.x, y: state.smoothPt.y };
    }
  }

  function onPointerUp(evt) {
    if (!state.isDrawing) {
      if (state.bgTapStart && state.mode === 'paint') {
        var moved = Math.hypot(evt.clientX - state.bgTapStart.x, evt.clientY - state.bgTapStart.y);
        state.bgTapStart = null;
        if (moved < 6 && typeof window._psReturnToRotate === 'function') {
          window._psReturnToRotate();
        }
      }
      controls.enabled = true;
      return;
    }
    var layer = state.activeLayer;
    if (SHAPE_TOOLS[state.tool] && layer && state.shapeStart) {
      var prevCtx = layer.previewCanvas.getContext('2d');
      prevCtx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
      var res = raycastShoe(evt);
      var endPt = res ? res.pt : (state.lastPt || state.shapeStart);
      var paintCtx = layer.paintCanvas.getContext('2d');
      if (layer.reunwrapped) {
        var eCell = getAtlasCellRect(state.shapeStart);
        paintCtx.save();
        paintCtx.beginPath();
        paintCtx.rect(eCell.x, eCell.y, eCell.w, eCell.h);
        paintCtx.clip();
        drawShape(paintCtx, state.tool, state.shapeStart, endPt, state.freeformPts);
        paintCtx.restore();
      } else {
        drawShape(paintCtx, state.tool, state.shapeStart, endPt, state.freeformPts);
      }
      layer.dirty = true;
      refreshComposite(layer);
    }
    if (state.pendingUndoSnap) {
      pushUndo(state.pendingUndoSnap);
      state.pendingUndoSnap = null;
    }
    state.isDrawing = false;
    state.activeLayer = null;
    state.shapeStart = null;
    state.freeformPts = [];
    controls.enabled = true;
  }

  // ── Save, Load & Send to Design Studio ─────────────────────────────────────

  function savePaintedDesign(redirectToStudio, options) {
    var opts = options || {};
    var textures = {};
    var dirtyCount = 0;
    Object.keys(meshLayers).forEach(function (k) {
      var l = meshLayers[k];
      if (l.dirty) {
        textures[k] = l.paintCanvas.toDataURL('image/png');
        dirtyCount++;
      }
    });
    if (!dirtyCount && !redirectToStudio && !opts.skipEmptyCheck) {
      showToast('Paint on the shoe first before saving!');
      return Promise.resolve(null);
    }

    var previewData = '';
    try {
      renderer.render(scene, camera);
      previewData = renderer.domElement.toDataURL('image/png');
    } catch (e) {}

    if (!opts.quiet) {
      showToast(redirectToStudio ? 'Sending to Design Studio...' : 'Saving painted design...', 4000);
    }
    return fetch('/api/paint-studio/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shoe_id: state.shoeId,
        shoe_name: state.shoeName,
        title: (titleInput && titleInput.value.trim()) || ('Painted ' + state.shoeName),
        paint_id: state.paintId || '',
        textures: textures,
        preview_image: previewData
      })
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || !res.success) throw new Error((res && res.error) || 'Save failed');
        state.paintId = res.paint_id;
        res.dirty_count = dirtyCount;
        refreshSavedList();
        if (redirectToStudio) {
          var returnPeel = sendBtn && sendBtn.dataset.returnPeel === '1';
          if (returnPeel) {
            var targetPeelShoe = (sendBtn && sendBtn.dataset.peelShoe) || state.shoeId;
            window.location.href = '/peel-off/' + encodeURIComponent(targetPeelShoe) + '?paint_id=' + encodeURIComponent(res.paint_id);
          } else {
            window.location.href = '/studio?shoe_id=' + encodeURIComponent(state.shoeId) + '&paint_id=' + encodeURIComponent(res.paint_id) + '&from_paint=1';
          }
        } else if (!opts.quiet) {
          showToast('Painted design saved!');
        }
        return res;
      })
      .catch(function (err) {
        console.error('[Paint Studio] Save error:', err);
        if (!opts.quiet) showToast('Could not save painted design.');
        return null;
      });
  }

  function setCartBtnLabel(txt) {
    if (!addCartBtn) return;
    var lbl = addCartBtn.querySelector('.vy-btn-label');
    if (lbl) lbl.textContent = txt;
    else addCartBtn.textContent = txt;
  }

  function getCartBtnLabel() {
    if (!addCartBtn) return '';
    var lbl = addCartBtn.querySelector('.vy-btn-label');
    return lbl ? lbl.textContent : addCartBtn.textContent;
  }

  function updateCartButtonPrice() {
    if (!addCartBtn || !shoeSelect) return;
    var opt = shoeSelect.options[shoeSelect.selectedIndex];
    var price = opt ? Number(opt.dataset.price || 0) : 0;
    if (price > 0) {
      setCartBtnLabel('Add to Cart · ৳' + price.toLocaleString('en-BD', { maximumFractionDigits: 0 }));
    } else {
      setCartBtnLabel('Add to Cart');
    }
  }

  function addPaintedDesignToCart() {
    if (!addCartBtn || addCartBtn.disabled) return;
    var prevLabel = getCartBtnLabel();
    var selectedEu = sizeSelect ? Number(sizeSelect.value || 42) : 42;
    addCartBtn.disabled = true;
    setCartBtnLabel('Adding…');
    showToast('Saving painted design to cart…', 4000);

    var _savedPaintPreview = '';
    savePaintedDesign(false, { skipEmptyCheck: true, quiet: true })
      .then(function (saved) {
        if (!saved || !saved.success) {
          throw new Error('Could not save painted preview before adding to cart.');
        }
        _savedPaintPreview = saved.preview_url || '';
        var title = (titleInput && titleInput.value.trim()) || ('Painted ' + state.shoeName);
        return fetch('/cart/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            shoe_id: state.shoeId,
            shoe_name: state.shoeName,
            shoe_size_eu: selectedEu,
            quantity: 1,
            design_name: title,
            paint_id: saved.paint_id || '',
            preview_url: saved.preview_url || '',
            painted_areas: saved.dirty_count || saved.texture_count || 0,
            material: 'mesh',
            sole: 'flat'
          })
        });
      })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (resp) {
        if (!resp.ok || !resp.data || !resp.data.success) {
          throw new Error((resp.data && resp.data.error) || 'Could not add to cart.');
        }
        showToast('Added to bag! Click the shopping bag to checkout.');
        var vpEl = document.getElementById('ps3dViewport') || addCartBtn;
        var flyImg = _savedPaintPreview || (resp.data.cart_item && resp.data.cart_item.image_url) || '';
        if (typeof window.vyFlyShoeToBag === 'function') {
          window.vyFlyShoeToBag({
            imageUrl: flyImg,
            sourceEl: vpEl,
            quantity: 1,
            shoeName: state.shoeName,
            redirectUrl: resp.data.redirect || '/checkout'
          });
        }
        addCartBtn.disabled = false;
        setCartBtnLabel(prevLabel);
      })
      .catch(function (err) {
        console.error('[Paint Studio] Add to cart error:', err);
        showToast(err && err.message ? err.message : 'Could not add to cart.');
        addCartBtn.disabled = false;
        setCartBtnLabel(prevLabel);
      });
  }

  function loadPaintedDesign(paintId) {
    if (!paintId) return;
    fetch('/api/paint-studio/load/' + encodeURIComponent(paintId))
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || !res.success) throw new Error('Not found');
        state.paintId = res.paint_id;
        if (titleInput && res.title) titleInput.value = res.title;
        var texMap = res.textures || {};
        Object.keys(texMap).forEach(function (k) {
          var l = meshLayers[k];
          if (!l) return;
          var img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = function () {
            var ctx = l.paintCanvas.getContext('2d');
            ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
            ctx.drawImage(img, 0, 0, TEX_SIZE, TEX_SIZE);
            l.dirty = true;
            refreshComposite(l);
          };
          img.src = texMap[k] + '?t=' + Date.now();
        });
        showToast('Loaded "' + (res.title || paintId) + '"');
      })
      .catch(function () {
        showToast('Could not load saved painting.');
      });
  }

  function refreshSavedList() {
    if (!savedListEl) return;
    fetch('/api/paint-studio/list')
      .then(function (r) { return r.json(); })
      .then(function (res) {
        var list = (res && res.designs) || [];
        if (!list.length) {
          savedListEl.innerHTML = '<div style="font-size:0.73rem;color:#78716C;">No saved painted designs yet.</div>';
          return;
        }
        savedListEl.innerHTML = '';
        list.forEach(function (d) {
          var row = document.createElement('div');
          row.className = 'ps-saved-item';
          row.innerHTML =
            (d.preview_url ? '<img class="ps-saved-thumb" src="' + d.preview_url + '" alt="">' : '<div class="ps-saved-thumb"></div>') +
            '<div class="ps-saved-meta">' +
              '<div class="ps-saved-name">' + String(d.title || 'Painted Shoe').replace(/</g, '&lt;') + '</div>' +
              '<div class="ps-saved-sub">' + String(d.shoe_name || d.shoe_id || '').replace(/</g, '&lt;') + '</div>' +
            '</div>' +
            '<button type="button" class="ps-saved-load">Load</button>';
          row.querySelector('.ps-saved-load').onclick = function () {
            if (d.shoe_id && d.shoe_id !== state.shoeId) {
              if (shoeSelect) shoeSelect.value = d.shoe_id;
              loadShoe(d.shoe_id, d.paint_id);
            } else {
              loadPaintedDesign(d.paint_id);
            }
          };
          savedListEl.appendChild(row);
        });
      })
      .catch(function () {});
  }

  // ── UI Bindings ────────────────────────────────────────────────────────────

  var paletteHsv = { h: 18, s: 73, v: 79 };

  function hexToHsv(hex) {
    var clean = String(hex || '#C96337').replace('#', '').trim();
    var num = parseInt(clean, 16);
    var r = ((num >> 16) & 255) / 255;
    var g = ((num >> 8) & 255) / 255;
    var b = (num & 255) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    var h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h: h, s: max === 0 ? 0 : (d / max) * 100, v: max * 100 };
  }

  function hsvToHex(h, s, v) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(100, s)) / 100;
    v = Math.max(0, Math.min(100, v)) / 100;
    var c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
    var rp = 0, gp = 0, bp = 0;
    if (h < 60) { rp = c; gp = x; }
    else if (h < 120) { rp = x; gp = c; }
    else if (h < 180) { gp = c; bp = x; }
    else if (h < 240) { gp = x; bp = c; }
    else if (h < 300) { rp = x; bp = c; }
    else { rp = c; bp = x; }
    return rgbToHex((rp + m) * 255, (gp + m) * 255, (bp + m) * 255);
  }

  function syncPaletteUI() {
    var svBox = document.getElementById('psSvBox');
    var svThumb = document.getElementById('psSvThumb');
    var hueSlider = document.getElementById('psHueSlider');
    if (svBox) svBox.style.background = 'hsl(' + Math.round(paletteHsv.h) + ', 100%, 50%)';
    if (svThumb) {
      svThumb.style.left = Math.max(0, Math.min(100, paletteHsv.s)) + '%';
      svThumb.style.top = (100 - Math.max(0, Math.min(100, paletteHsv.v))) + '%';
    }
    if (hueSlider && document.activeElement !== hueSlider) {
      hueSlider.value = String(Math.round(paletteHsv.h));
    }
  }

  function shiftPaintHex(hex, factor) {
    var rgb = hexToRgbObj(hex);
    var mix = function (c) {
      if (factor >= 0) return Math.round(c + (255 - c) * factor);
      return Math.round(c * (1 + factor));
    };
    return rgbToHex(mix(rgb.r), mix(rgb.g), mix(rgb.b));
  }

  function setColor(hex, keepHsv) {
    if (!/^#?[0-9a-fA-F]{6}$/.test(String(hex || '').trim())) return;
    var norm = '#' + String(hex).trim().replace(/^#/, '').toUpperCase();
    state.color = norm;
    if (state.colorMode === 'gradient' && !state.userPickedStops) {
      state.gradColors[0] = shiftPaintHex(norm, 0.22);
      state.gradColors[1] = shiftPaintHex(norm, -0.48);
    } else {
      state.gradColors[state.activeGradStop] = norm;
    }
    if (colorPicker) colorPicker.value = norm;
    if (hexInput && document.activeElement !== hexInput) hexInput.value = norm;
    if (!keepHsv) paletteHsv = hexToHsv(norm);
    var dotA = document.getElementById('psGradDotA');
    var dotB = document.getElementById('psGradDotB');
    var gradBar = document.getElementById('psGradBar');
    if (dotA) dotA.style.background = state.gradColors[0];
    if (dotB) dotB.style.background = state.gradColors[1];
    if (gradBar) gradBar.style.background = 'linear-gradient(90deg, ' + state.gradColors[0] + ', ' + state.gradColors[1] + ')';
    syncPaletteUI();
  }

  function buildSwatches() {
    var svBox = document.getElementById('psSvBox');
    var hueSlider = document.getElementById('psHueSlider');
    var modeRow = document.getElementById('psColorModeRow');
    var gradStops = document.getElementById('psGradStops');
    var gradBar = document.getElementById('psGradBar');
    var stopA = document.getElementById('psGradStopA');
    var stopB = document.getElementById('psGradStopB');

    if (modeRow) {
      modeRow.querySelectorAll('[data-colormode]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          modeRow.querySelectorAll('[data-colormode]').forEach(function (b) { b.classList.remove('active'); });
          btn.classList.add('active');
          state.colorMode = btn.dataset.colormode === 'gradient' ? 'gradient' : 'solid';
          state.userPickedStops = false;
          var isGrad = state.colorMode === 'gradient';
          if (gradStops) gradStops.hidden = !isGrad;
          if (gradBar) gradBar.hidden = !isGrad;
          if (gradBar) gradBar.style.background = 'linear-gradient(90deg, ' + state.gradColors[0] + ', ' + state.gradColors[1] + ')';
          if (typeof updateBrushPreview === 'function') updateBrushPreview();
        });
      });
    }

    function selectStop(idx) {
      state.activeGradStop = idx;
      state.userPickedStops = true;
      if (stopA) stopA.classList.toggle('active', idx === 0);
      if (stopB) stopB.classList.toggle('active', idx === 1);
      setColor(state.gradColors[idx]);
    }
    if (stopA) stopA.addEventListener('click', function () { selectStop(0); });
    if (stopB) stopB.addEventListener('click', function () { selectStop(1); });

    if (!svBox || !hueSlider) return;

    var draggingSV = false;
    function pickSV(evt) {
      var rect = svBox.getBoundingClientRect();
      var x = Math.max(0, Math.min(rect.width, evt.clientX - rect.left));
      var y = Math.max(0, Math.min(rect.height, evt.clientY - rect.top));
      paletteHsv.s = (x / Math.max(1, rect.width)) * 100;
      paletteHsv.v = 100 - (y / Math.max(1, rect.height)) * 100;
      setColor(hsvToHex(paletteHsv.h, paletteHsv.s, paletteHsv.v), true);
    }

    svBox.addEventListener('pointerdown', function (e) {
      draggingSV = true;
      pickSV(e);
    });
    window.addEventListener('pointermove', function (e) {
      if (draggingSV) pickSV(e);
    });
    window.addEventListener('pointerup', function () {
      draggingSV = false;
    });
    hueSlider.addEventListener('input', function () {
      paletteHsv.h = Number(hueSlider.value) || 0;
      setColor(hsvToHex(paletteHsv.h, paletteHsv.s, paletteHsv.v), true);
    });
    syncPaletteUI();
  }

  function buildShoeBrowser() {
    var grid = document.getElementById('psShoeGrid');
    var searchEl = document.getElementById('psShoeSearch');
    var genderTabs = document.getElementById('psGenderTabs');
    var trigger = document.getElementById('psShoeTrigger');
    var triggerLabel = document.getElementById('psShoeTriggerLabel');
    var popover = document.getElementById('psShoePopover');
    if (!grid || !shoeSelect) return;

    var activeGender = 'All';

    function syncTriggerLabel() {
      if (!triggerLabel) return;
      var opt = shoeSelect.options[shoeSelect.selectedIndex];
      triggerLabel.textContent = (opt && (opt.dataset.name || opt.textContent)) || state.shoeName || 'Select Shoe';
    }

    function renderGrid() {
      var q = (searchEl ? searchEl.value : '').trim().toLowerCase();
      grid.innerHTML = '';
      Array.prototype.forEach.call(shoeSelect.options, function (opt) {
        var name = opt.dataset.name || opt.textContent || 'Shoe';
        var gender = opt.dataset.gender || 'Unisex';
        if (activeGender !== 'All' && gender.toLowerCase() !== activeGender.toLowerCase()) return;
        if (q && name.toLowerCase().indexOf(q) === -1) return;

        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'ps-shoe-card' + (opt.value === state.shoeId ? ' active' : '');
        card.title = name + ' (' + gender + ')';
        card.innerHTML =
          '<img src="' + (opt.dataset.image || '/static/images/shoe-white.jpg') + '" alt="" loading="lazy">' +
          '<span class="ps-shoe-card-name">' + name.replace(/</g, '&lt;') + '</span>';
        card.onclick = function () {
          shoeSelect.value = opt.value;
          state.paintId = '';
          updateCartButtonPrice();
          loadShoe(opt.value, '');
          syncTriggerLabel();
          renderGrid();
          if (popover) popover.hidden = true;
          if (trigger) trigger.setAttribute('aria-expanded', 'false');
        };
        grid.appendChild(card);
      });
    }

    if (trigger && popover) {
      trigger.addEventListener('click', function (e) {
        e.stopPropagation();
        var willOpen = popover.hidden;
        popover.hidden = !willOpen;
        trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if (willOpen && searchEl) searchEl.focus();
      });
      document.addEventListener('click', function (e) {
        if (!popover.hidden && !popover.contains(e.target) && !trigger.contains(e.target)) {
          popover.hidden = true;
          trigger.setAttribute('aria-expanded', 'false');
        }
      });
    }

    if (genderTabs) {
      genderTabs.querySelectorAll('.ps-gender-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          genderTabs.querySelectorAll('.ps-gender-btn').forEach(function (b) { b.classList.remove('active'); });
          btn.classList.add('active');
          activeGender = btn.dataset.gender || 'All';
          renderGrid();
        });
      });
    }
    if (searchEl) searchEl.addEventListener('input', renderGrid);
    if (shoeSelect) {
      shoeSelect.addEventListener('change', function () {
        syncTriggerLabel();
        renderGrid();
      });
    }
    syncTriggerLabel();
    renderGrid();
  }

  function bindUI() {
    buildSwatches();
    buildShoeBrowser();

    document.querySelectorAll('.ps-tool-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var clickedTool = btn.dataset.tool || 'brush';
        if (state.mode === 'paint' && state.tool === clickedTool && btn.classList.contains('active')) {
          setMode('orbit');
          return;
        }
        document.querySelectorAll('.ps-tool-btn').forEach(function (x) { x.classList.remove('active'); });
        btn.classList.add('active');
        state.tool = clickedTool;
        if (toolPill) toolPill.textContent = 'Tool: ' + (TOOL_LABELS[state.tool] || state.tool);
        if (SHAPE_TOOLS[state.tool] && hintPill) {
          hintPill.textContent = 'Drag on shoe to preview ' + (TOOL_LABELS[state.tool] || 'shape') + ' · Tap outside shoe to rotate';
        } else if (hintPill) {
          hintPill.textContent = 'Drag on shoe to paint · Tap outside shoe to return to 3D Rotate';
        }
        // Automatically switch into Paint mode when picking a tool
        setMode('paint');
      });
    });

    function setMode(m) {
      state.mode = m;
      document.getElementById('psModePaint').classList.toggle('active', m === 'paint');
      document.getElementById('psModeOrbit').classList.toggle('active', m === 'orbit');
      wrapEl.classList.toggle('is-orbit', m === 'orbit');
      controls.enabled = true;
      if (m === 'orbit') {
        state.tool = null;
        document.querySelectorAll('.ps-tool-btn').forEach(function (x) { x.classList.remove('active'); });
        applyToolCursor(null);
        if (toolPill) toolPill.textContent = 'Mode: 3D Rotate';
        if (hintPill) hintPill.textContent = 'Drag anywhere to rotate 3D shoe · Scroll to zoom · Pick a tool to paint';
      } else {
        if (!state.tool) {
          state.tool = 'brush';
          var brushBtn = document.querySelector('.ps-tool-btn[data-tool="brush"]');
          if (brushBtn) brushBtn.classList.add('active');
        }
        applyToolCursor(state.tool);
        if (toolPill) toolPill.textContent = 'Tool: ' + (TOOL_LABELS[state.tool] || state.tool);
        if (SHAPE_TOOLS[state.tool] && hintPill) {
          hintPill.textContent = 'Drag on shoe to preview ' + (TOOL_LABELS[state.tool] || 'shape') + ' · Tap outside shoe to rotate';
        } else if (hintPill) {
          hintPill.textContent = 'Drag on shoe to paint · Tap outside shoe to return to 3D Rotate';
        }
      }
    }
    window._psReturnToRotate = function () { setMode('orbit'); };
    document.getElementById('psModePaint').onclick = function () { setMode('paint'); };
    document.getElementById('psModeOrbit').onclick = function () { setMode('orbit'); };
    setMode('orbit');

    if (colorPicker) colorPicker.addEventListener('input', function () { setColor(colorPicker.value); });
    if (hexInput) hexInput.addEventListener('change', function () { setColor(hexInput.value); });

    var bindSlider = function (id, valId, fmt, setter) {
      var sl = document.getElementById(id);
      var lbl = document.getElementById(valId);
      if (!sl) return;
      sl.addEventListener('input', function () {
        var v = Number(sl.value);
        if (lbl) lbl.textContent = fmt(v);
        setter(v);
      });
    };
    bindSlider('psSizeSlider', 'psSizeVal', function (v) { return v + ' px'; }, function (v) { state.size = v; });
    bindSlider('psSmoothSlider', 'psSmoothVal', function (v) { return v + '%'; }, function (v) { state.smoothness = v / 100; });
    bindSlider('psOpacitySlider', 'psOpacityVal', function (v) { return v + '%'; }, function (v) { state.opacity = v / 100; });
    bindSlider('psHardnessSlider', 'psHardnessVal', function (v) { return v + '%'; }, function (v) { state.hardness = v / 100; });
    bindSlider('psPolySidesSlider', 'psPolySidesVal', function (v) { return String(v); }, function (v) { state.polySides = v; });

    document.querySelectorAll('.ps-seg-btn').forEach(function (b) {
      b.onclick = function () {
        document.querySelectorAll('.ps-seg-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        state.shapeMode = b.dataset.shapemode || 'stroke';
      };
    });

    document.querySelectorAll('.ps-angle-btn').forEach(function (b) {
      b.onclick = function () { setCameraAngle(b.dataset.angle); };
    });

    if (shoeSelect) {
      shoeSelect.addEventListener('change', function () {
        state.paintId = '';
        updateCartButtonPrice();
        loadShoe(shoeSelect.value, '');
      });
    }
    if (undoBtn) undoBtn.onclick = doUndo;
    if (redoBtn) redoBtn.onclick = doRedo;
    if (clearBtn) {
      clearBtn.onclick = function () {
        pushUndo(captureSnapshot());
        Object.keys(meshLayers).forEach(function (k) {
          var l = meshLayers[k];
          l.paintCanvas.getContext('2d').clearRect(0, 0, TEX_SIZE, TEX_SIZE);
          l.dirty = false;
          refreshComposite(l);
        });
        showToast('Cleared all paint strokes');
      };
    }
    if (saveBtn) saveBtn.onclick = function () { savePaintedDesign(false); };
    if (sendBtn) sendBtn.onclick = function () { savePaintedDesign(true); };
    if (addCartBtn) addCartBtn.onclick = addPaintedDesignToCart;
    updateCartButtonPrice();

    // Canvas pointer events (capture phase so painting intercepts before OrbitControls)
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // Keyboard Undo / Redo
    window.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        doUndo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        doRedo();
      }
    });
  }

  // Boot
  initThree();
  bindUI();
  loadShoe(state.shoeId, state.paintId);
  refreshSavedList();
})();
