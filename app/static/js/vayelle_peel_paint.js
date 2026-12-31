/**
 * VAYELLE — Peel-off Material & Paint Art Customization Engine
 *
 * Implements two distinct, independent customization layers for the 3 supported
 * VAYELLE sneaker models:
 *   1. Peel-off Material: separate physical overlay meshes (PEEL_OFF_<Panel>)
 *      created in Blender with realistic thickness, curvature, and tactile weave.
 *   2. Paint Art: direct UV-mapped artwork applied onto the existing base shoe
 *      panel surface without creating separate overlay geometry.
 *
 * Also provides cross-view localStorage + URL synchronization and the
 * Before/After Side-by-Side Comparison Modal.
 */
/* global THREE, VayelleState */
(function (global) {
  'use strict';

  var STORAGE_PREFIX = 'vayelle_peel_paint_v1:';
  var SYNC_EVENT_NAME = 'vayelle:peel-paint-synced';

  var SUPPORTED_SNEAKERS = {
    'vayelle-runner': {
      id: 'vayelle-runner',
      configId: 'vayelle-runner',
      displayName: 'VAYELLE Runner',
      subtitle: '5 Editable Panels · Curved Peel-Off & UV Paint',
      previewImage: '/static/images/shoe-black-runner.jpg',
      aliases: ['urban-runner', 'retro-flex', 'vayelle-runner'],
      panels: [
        { id: 'Side_Panel_Outer', label: 'Outer Side Panel', meshName: 'Side_Panel_Outer', peelMeshName: 'PEEL_OFF_Side_Panel_Outer' },
        { id: 'Side_Panel_Inner', label: 'Inner Side Panel', meshName: 'Side_Panel_Inner', peelMeshName: 'PEEL_OFF_Side_Panel_Inner' },
        { id: 'Toe_Cap',          label: 'Toe Box',          meshName: 'Toe_Cap',          peelMeshName: 'PEEL_OFF_Toe_Cap' },
        { id: 'Heel_Counter',     label: 'Heel Counter',     meshName: 'Heel_Counter',     peelMeshName: 'PEEL_OFF_Heel_Counter' },
        { id: 'Upper_Body',       label: 'Upper Quarter',    meshName: 'Upper_Body',       peelMeshName: 'PEEL_OFF_Upper_Body' }
      ]
    },
    'cloud-street': {
      id: 'cloud-street',
      configId: 'cloud-street',
      displayName: 'Cloud Street',
      subtitle: '5 Editable Panels · Curved Peel-Off & UV Paint',
      previewImage: '/static/images/shoe-white.jpg',
      aliases: ['cloud-street', 'mono-classic'],
      panels: [
        { id: 'Upper_Mesh',   label: 'Side & Main Upper', meshName: 'Upper_Mesh',   peelMeshName: 'PEEL_OFF_Upper_Mesh' },
        { id: 'Toe_Cap',      label: 'Toe Cap',           meshName: 'Toe_Cap',      peelMeshName: 'PEEL_OFF_Toe_Cap' },
        { id: 'Side_Stripes', label: 'Side Stripes',      meshName: 'Side_Stripes', peelMeshName: 'PEEL_OFF_Side_Stripes' },
        { id: 'Heel_Patch',   label: 'Heel Patch',        meshName: 'Heel_Patch',   peelMeshName: 'PEEL_OFF_Heel_Patch' },
        { id: 'Collar_Band',  label: 'Collar Band',       meshName: 'Collar_Band',  peelMeshName: 'PEEL_OFF_Collar_Band' }
      ]
    },
    'vayelle-atelier': {
      id: 'vayelle-atelier',
      configId: 'vayelle-atelier',
      displayName: 'VAYELLE Atelier',
      subtitle: '5 Editable Panels · Curved Peel-Off & UV Paint',
      previewImage: '/static/assets/shoes/6af34e8d8b606f2441dea532/base.jpg',
      aliases: ['vayelle-atelier'],
      panels: [
        { id: 'Sides',       label: 'Side Panel',           meshName: 'Sides',       peelMeshName: 'PEEL_OFF_Sides' },
        { id: 'Front',       label: 'Toe Overlay',          meshName: 'Front',       peelMeshName: 'PEEL_OFF_Front' },
        { id: 'Back',        label: 'Heel Counter',         meshName: 'Back',        peelMeshName: 'PEEL_OFF_Back' },
        { id: 'Middle_back', label: 'Rear Quarter Detail',  meshName: 'Middle_back', peelMeshName: 'PEEL_OFF_Middle_back' },
        { id: 'Cube004_1',   label: 'Main Upper',           meshName: 'Cube004_1',   peelMeshName: 'PEEL_OFF_Cube004_1' }
      ]
    }
  };

  var PEEL_OFF_DESIGNS = [
    {
      id: 'comet-terracotta-cutout',
      name: 'Frayed Terracotta Cutout',
      style: 'Tear-Away Print',
      textureUrl: '/static/peel_off_paint/peel_off/comet-terracotta-cutout.png',
      thumbUrl: '/static/peel_off_paint/peel_off/comet-terracotta-cutout_thumb.png',
      roughness: 0.84,
      metalness: 0.02,
      bumpScale: 0.012,
      repeat: [1.5, 1.5]
    },
    {
      id: 'indigo-botanical-weave',
      name: 'Indigo Botanical Jacquard',
      style: 'Woven Floral',
      textureUrl: '/static/peel_off_paint/peel_off/indigo-botanical-weave.png',
      thumbUrl: '/static/peel_off_paint/peel_off/indigo-botanical-weave_thumb.png',
      roughness: 0.80,
      metalness: 0.04,
      bumpScale: 0.014,
      repeat: [1.6, 1.6]
    },
    {
      id: 'bauhaus-geo-patch',
      name: 'Bauhaus Geo Patchwork',
      style: 'Geometric',
      textureUrl: '/static/peel_off_paint/peel_off/bauhaus-geo-patch.png',
      thumbUrl: '/static/peel_off_paint/peel_off/bauhaus-geo-patch_thumb.png',
      roughness: 0.68,
      metalness: 0.03,
      bumpScale: 0.009,
      repeat: [1.4, 1.4]
    },
    {
      id: 'ink-contour-topo',
      name: 'Ink Line-Art Contour',
      style: 'Line Art',
      textureUrl: '/static/peel_off_paint/peel_off/ink-contour-topo.png',
      thumbUrl: '/static/peel_off_paint/peel_off/ink-contour-topo_thumb.png',
      roughness: 0.78,
      metalness: 0.02,
      bumpScale: 0.008,
      repeat: [1.5, 1.5]
    },
    {
      id: 'sunset-terrazzo-skin',
      name: 'Sunset Terrazzo Skin',
      style: 'Colorful Print',
      textureUrl: '/static/peel_off_paint/peel_off/sunset-terrazzo-skin.png',
      thumbUrl: '/static/peel_off_paint/peel_off/sunset-terrazzo-skin_thumb.png',
      roughness: 0.62,
      metalness: 0.04,
      bumpScale: 0.009,
      repeat: [1.8, 1.8]
    },
    {
      id: 'emerald-velvet-damask',
      name: 'Emerald Velvet Damask',
      style: 'Luxury Fabric',
      textureUrl: '/static/peel_off_paint/peel_off/emerald-velvet-damask.png',
      thumbUrl: '/static/peel_off_paint/peel_off/emerald-velvet-damask_thumb.png',
      roughness: 0.88,
      metalness: 0.10,
      bumpScale: 0.015,
      repeat: [1.6, 1.6]
    },
    {
      id: 'kinetic-grid-mesh',
      name: 'Kinetic Grid Textile',
      style: 'Abstract Tech',
      textureUrl: '/static/peel_off_paint/peel_off/kinetic-grid-mesh.png',
      thumbUrl: '/static/peel_off_paint/peel_off/kinetic-grid-mesh_thumb.png',
      roughness: 0.56,
      metalness: 0.14,
      bumpScale: 0.012,
      repeat: [1.8, 1.8]
    },
    {
      id: 'floral-washed-denim',
      name: 'Washed Floral Denim',
      style: 'Printed Denim',
      textureUrl: '/static/peel_off_paint/peel_off/floral-washed-denim.png',
      thumbUrl: '/static/peel_off_paint/peel_off/floral-washed-denim_thumb.png',
      roughness: 0.86,
      metalness: 0.02,
      bumpScale: 0.015,
      repeat: [1.5, 1.5]
    }
  ];

  var PAINT_ART_DESIGNS = [
    {
      id: 'pop-cartoon-splash',
      name: 'Pop Cartoon Splash',
      style: 'Cartoon Art',
      textureUrl: '/static/peel_off_paint/paint_art/pop-cartoon-splash.png',
      thumbUrl: '/static/peel_off_paint/paint_art/pop-cartoon-splash_thumb.png',
      repeat: [1.5, 1.5]
    },
    {
      id: 'neon-botanical-bloom',
      name: 'Neon Botanical Bloom',
      style: 'Floral Painting',
      textureUrl: '/static/peel_off_paint/paint_art/neon-botanical-bloom.png',
      thumbUrl: '/static/peel_off_paint/paint_art/neon-botanical-bloom_thumb.png',
      repeat: [1.6, 1.6]
    },
    {
      id: 'street-graffiti-burst',
      name: 'Street Graffiti Burst',
      style: 'Abstract Graffiti',
      textureUrl: '/static/peel_off_paint/paint_art/street-graffiti-burst.png',
      thumbUrl: '/static/peel_off_paint/paint_art/street-graffiti-burst_thumb.png',
      repeat: [1.5, 1.5]
    },
    {
      id: 'pastel-doodle-party',
      name: 'Pastel Doodle Party',
      style: 'Cartoon Doodles',
      textureUrl: '/static/peel_off_paint/paint_art/pastel-doodle-party.png',
      thumbUrl: '/static/peel_off_paint/paint_art/pastel-doodle-party_thumb.png',
      repeat: [1.6, 1.6]
    },
    {
      id: 'watercolor-prism-wash',
      name: 'Watercolor Prism Wash',
      style: 'Watercolor Art',
      textureUrl: '/static/peel_off_paint/paint_art/watercolor-prism-wash.png',
      thumbUrl: '/static/peel_off_paint/paint_art/watercolor-prism-wash_thumb.png',
      repeat: [1.2, 1.2]
    },
    {
      id: 'tropical-hibiscus-mural',
      name: 'Tropical Hibiscus Mural',
      style: 'Floral Mural',
      textureUrl: '/static/peel_off_paint/paint_art/tropical-hibiscus-mural.png',
      thumbUrl: '/static/peel_off_paint/paint_art/tropical-hibiscus-mural_thumb.png',
      repeat: [1.5, 1.5]
    },
    {
      id: 'retro-comic-halftone',
      name: 'Retro Comic Halftone',
      style: 'Pop Comic',
      textureUrl: '/static/peel_off_paint/paint_art/retro-comic-halftone.png',
      thumbUrl: '/static/peel_off_paint/paint_art/retro-comic-halftone_thumb.png',
      repeat: [1.5, 1.5]
    },
    {
      id: 'cosmic-swirl-ink',
      name: 'Cosmic Swirl Ink',
      style: 'Abstract Swirl',
      textureUrl: '/static/peel_off_paint/paint_art/cosmic-swirl-ink.png',
      thumbUrl: '/static/peel_off_paint/paint_art/cosmic-swirl-ink_thumb.png',
      repeat: [1.4, 1.4]
    }
  ];

  var _textureCache = {};
  var _weaveBumpTex = null;

  function _findDesign(list, id) {
    if (!id) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function resolveSupportedConfig(shoeId, modelConfigId) {
    var candidates = [modelConfigId, shoeId];
    for (var c = 0; c < candidates.length; c++) {
      var raw = String(candidates[c] || '').trim().toLowerCase();
      if (!raw) continue;
      if (SUPPORTED_SNEAKERS[raw]) return SUPPORTED_SNEAKERS[raw];
      var keys = Object.keys(SUPPORTED_SNEAKERS);
      for (var k = 0; k < keys.length; k++) {
        var entry = SUPPORTED_SNEAKERS[keys[k]];
        if (entry.aliases && entry.aliases.indexOf(raw) !== -1) {
          return entry;
        }
      }
    }
    return null;
  }

  function isSupported(shoeId, modelConfigId) {
    return Boolean(resolveSupportedConfig(shoeId, modelConfigId));
  }

  function getSupportedList() {
    return Object.keys(SUPPORTED_SNEAKERS).map(function (k) {
      return SUPPORTED_SNEAKERS[k];
    });
  }

  function _getWeaveBumpTexture() {
    if (_weaveBumpTex) return _weaveBumpTex;
    if (typeof document === 'undefined' || typeof THREE === 'undefined') return null;
    var size = 128;
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (var y = 0; y < size; y += 4) {
      for (var x = 0; x < size; x += 4) {
        var odd = ((x + y) / 4) % 2 === 0;
        ctx.fillStyle = odd ? 'rgba(255,255,255,0.28)' : 'rgba(20,20,20,0.28)';
        ctx.fillRect(x, y, 3, 3);
      }
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.needsUpdate = true;
    _weaveBumpTex = tex;
    return tex;
  }

  function _boostPaintArtCanvas(img) {
    try {
      var w = img.naturalWidth || img.width || 512;
      var h = img.naturalHeight || img.height || 512;
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      var imgData = ctx.getImageData(0, 0, w, h);
      var d = imgData.data;
      var gamma = 1.24; // Counteract ACESFilmic + bright studio lighting washout
      var satBoost = 1.18;
      for (var i = 0; i < d.length; i += 4) {
        var r = Math.pow(d[i] / 255, gamma);
        var g = Math.pow(d[i + 1] / 255, gamma);
        var b = Math.pow(d[i + 2] / 255, gamma);
        var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = lum + (r - lum) * satBoost;
        g = lum + (g - lum) * satBoost;
        b = lum + (b - lum) * satBoost;
        d[i] = Math.max(0, Math.min(255, Math.round(r * 255)));
        d[i + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
        d[i + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      }
      ctx.putImageData(imgData, 0, 0);
      return canvas;
    } catch (e) {
      return null;
    }
  }

  function _loadTexture(url, repeatArr, onReady, isPaintArt) {
    if (typeof THREE === 'undefined') return;
    var key = url + '|' + (repeatArr ? repeatArr.join(',') : '1,1') + (isPaintArt ? '|vibrant' : '');
    if (_textureCache[key]) {
      var cached = _textureCache[key];
      if (cached._loaded) {
        if (onReady) onReady(cached.tex);
      } else {
        cached.callbacks.push(onReady);
      }
      return;
    }
    var entry = { _loaded: false, tex: null, callbacks: onReady ? [onReady] : [] };
    _textureCache[key] = entry;
    var loader = new THREE.TextureLoader();
    loader.load(
      url,
      function (tex) {
        var finalTex = tex;
        if (isPaintArt && tex.image) {
          var boosted = _boostPaintArtCanvas(tex.image);
          if (boosted) {
            finalTex = new THREE.CanvasTexture(boosted);
          }
        }
        finalTex.encoding = THREE.sRGBEncoding;
        finalTex.flipY = false;
        finalTex.wrapS = THREE.RepeatWrapping;
        finalTex.wrapT = THREE.RepeatWrapping;
        if (Array.isArray(repeatArr) && repeatArr.length >= 2) {
          finalTex.repeat.set(repeatArr[0], repeatArr[1]);
        }
        finalTex.needsUpdate = true;
        entry._loaded = true;
        entry.tex = finalTex;
        entry.callbacks.splice(0).forEach(function (cb) {
          if (typeof cb === 'function') cb(finalTex);
        });
      },
      undefined,
      function (err) {
        console.warn('[VAYELLE Peel&Paint] Texture load failed:', url, err);
        delete _textureCache[key];
      }
    );
  }

  // ── 3D Controller ──────────────────────────────────────────────────────────
  function Controller(options) {
    this._opts = options || {};
    this._rootGroup = null;
    this._config = null;
    this._panelMap = {};       // panelId -> { panel, baseMesh, peelMesh }
    this._meshToPanelId = new Map();
    this._state = { peel_off: {}, paint_art: {} };
    this._selectedPanelId = null;
    this._originalPreview = false;
    this._applyVersion = 0;
  }

  Controller.prototype.attachModel = function (rootGroup, shoeId, modelConfigId, attachOpts) {
    this._rootGroup = rootGroup || null;
    this._config = resolveSupportedConfig(shoeId, modelConfigId);
    this._panelMap = {};
    this._meshToPanelId = new Map();
    this._selectedPanelId = null;

    if (!rootGroup) return null;

    // Index all meshes and count material sharing so Paint Art never bleeds onto sibling panels
    var matUsageCount = new Map();
    var allMeshesByName = {};
    rootGroup.traverse(function (obj) {
      if (!obj.isMesh) return;
      if (obj.name && obj.name.indexOf('PEEL_OFF_') === 0) {
        obj.userData.vayellePeelOffMesh = true;
        obj.visible = false;
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.renderOrder = Math.max(obj.renderOrder || 0, 2);
      } else {
        var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(function (m) {
          if (m) matUsageCount.set(m, (matUsageCount.get(m) || 0) + 1);
        });
      }
      if (obj.name) allMeshesByName[obj.name] = obj;
    });

    if (!this._config) {
      this._selectedPanelId = null;
      return null;
    }

    var onMatCloned = (attachOpts && typeof attachOpts.onMaterialCloned === 'function')
      ? attachOpts.onMaterialCloned
      : (typeof this._opts.onMaterialCloned === 'function' ? this._opts.onMaterialCloned : null);

    var self = this;
    this._config.panels.forEach(function (panel) {
      var baseMesh = allMeshesByName[panel.meshName] || null;
      var peelMesh = allMeshesByName[panel.peelMeshName] || null;

      if (baseMesh) {
        // Clone shared material so per-panel Paint Art stays isolated to this panel
        if (Array.isArray(baseMesh.material)) {
          baseMesh.material = baseMesh.material.map(function (m) {
            if (!m) return m;
            if ((matUsageCount.get(m) || 0) > 1) {
              var cloned = m.clone();
              if (onMatCloned) onMatCloned(m, cloned);
              return cloned;
            }
            return m;
          });
        } else if (baseMesh.material && (matUsageCount.get(baseMesh.material) || 0) > 1) {
          var oldM = baseMesh.material;
          var newM = oldM.clone();
          baseMesh.material = newM;
          if (onMatCloned) onMatCloned(oldM, newM);
        }

        // Snapshot original base material maps & colors on the mesh entry (NOT inside userData,
        // because Three.js r128 Material.clone() JSON-serializes userData and strips Texture prototypes)
        var mats = Array.isArray(baseMesh.material) ? baseMesh.material : [baseMesh.material];
        var origMaps = [];
        mats.forEach(function (m, mIdx) {
          if (!m) { origMaps[mIdx] = null; return; }
          var validMap = (m.map && m.map.isTexture && m.map.matrix && m.map.matrix.elements) ? m.map : null;
          origMaps[mIdx] = validMap;
          if (!Object.prototype.hasOwnProperty.call(m.userData, 'vayelleOrigColorHex')) {
            m.userData.vayelleOrigColorHex = m.color ? m.color.getHex() : 0xffffff;
          }
          if (!Object.prototype.hasOwnProperty.call(m.userData, 'vayelleOrigEmissiveHex')) {
            m.userData.vayelleOrigEmissiveHex = m.emissive ? m.emissive.getHex() : 0x000000;
          }
        });

        baseMesh.userData.vayellePanelId = panel.id;
        self._meshToPanelId.set(baseMesh, panel.id);
      }

      if (peelMesh) {
        peelMesh.userData.vayellePeelOffMesh = true;
        peelMesh.userData.vayellePanelId = panel.id;
        peelMesh.visible = false;
        self._meshToPanelId.set(peelMesh, panel.id);
      }

      self._panelMap[panel.id] = {
        panel: panel,
        baseMesh: baseMesh,
        peelMesh: peelMesh,
        origMaps: (baseMesh && typeof origMaps !== 'undefined') ? origMaps : [],
        liveMaps: []
      };
    });

    if (this._config.panels.length) {
      this._selectedPanelId = this._config.panels[0].id;
    }

    // Re-apply active state onto the newly attached model
    this.syncToModel();
    return this._config;
  };

  Controller.prototype.getConfig = function () {
    return this._config;
  };

  Controller.prototype.isSupported = function () {
    return Boolean(this._config);
  };

  Controller.prototype.getSelectedPanelId = function () {
    return this._selectedPanelId;
  };

  Controller.prototype.selectPanel = function (panelId) {
    if (panelId && !this._panelMap[panelId]) return false;
    this._selectedPanelId = panelId || null;
    this._refreshHighlights();
    return true;
  };

  Controller.prototype.pickPanelFromObject = function (obj) {
    var cur = obj;
    while (cur) {
      if (this._meshToPanelId.has(cur)) {
        return this._meshToPanelId.get(cur);
      }
      if (cur.userData && cur.userData.vayellePanelId && this._panelMap[cur.userData.vayellePanelId]) {
        return cur.userData.vayellePanelId;
      }
      cur = cur.parent;
    }
    return null;
  };

  Controller.prototype.getState = function () {
    return {
      peel_off: Object.assign({}, this._state.peel_off),
      paint_art: Object.assign({}, this._state.paint_art)
    };
  };

  Controller.prototype.setState = function (nextState) {
    var src = nextState || {};
    var cleanPeel = {};
    var cleanPaint = {};
    var validPanels = this._config ? this._config.panels.map(function (p) { return p.id; }) : null;

    if (src.peel_off && typeof src.peel_off === 'object') {
      Object.keys(src.peel_off).forEach(function (pid) {
        if ((!validPanels || validPanels.indexOf(pid) !== -1) && _findDesign(PEEL_OFF_DESIGNS, src.peel_off[pid])) {
          cleanPeel[pid] = src.peel_off[pid];
        }
      });
    }
    if (src.paint_art && typeof src.paint_art === 'object') {
      Object.keys(src.paint_art).forEach(function (pid) {
        if ((!validPanels || validPanels.indexOf(pid) !== -1) && _findDesign(PAINT_ART_DESIGNS, src.paint_art[pid])) {
          cleanPaint[pid] = src.paint_art[pid];
        }
      });
    }
    this._state = { peel_off: cleanPeel, paint_art: cleanPaint };
    this.syncToModel();
  };

  Controller.prototype.applyPeelOff = function (panelId, designId) {
    if (!panelId || !this._panelMap[panelId]) return false;
    if (designId) {
      if (!_findDesign(PEEL_OFF_DESIGNS, designId)) return false;
      this._state.peel_off[panelId] = designId;
    } else {
      delete this._state.peel_off[panelId];
    }
    this.syncToModel();
    return true;
  };

  Controller.prototype.applyPaintArt = function (panelId, designId) {
    if (!panelId || !this._panelMap[panelId]) return false;
    if (designId) {
      if (!_findDesign(PAINT_ART_DESIGNS, designId)) return false;
      this._state.paint_art[panelId] = designId;
    } else {
      delete this._state.paint_art[panelId];
    }
    this.syncToModel();
    return true;
  };

  Controller.prototype.clearAll = function () {
    this._state = { peel_off: {}, paint_art: {} };
    this.syncToModel();
  };

  Controller.prototype.setOriginalPreviewMode = function (enabled) {
    var goingOrig = Boolean(enabled);
    // Snapshot live Painting Studio texture maps BEFORE entering Before-mode preview so they are NEVER lost
    if (goingOrig && !this._originalPreview) {
      var self = this;
      Object.keys(this._panelMap).forEach(function (pid) {
        var entry = self._panelMap[pid];
        if (!entry.baseMesh) return;
        var mats = Array.isArray(entry.baseMesh.material) ? entry.baseMesh.material : [entry.baseMesh.material];
        if (!entry.liveMaps) entry.liveMaps = [];
        mats.forEach(function (m, mIdx) {
          if (!m) return;
          if (!m.userData) m.userData = {};
          var origMap = (entry.origMaps && entry.origMaps[mIdx]) || null;
          var curValid = (m.map && m.map.isTexture && m.map.matrix && m.map.matrix.elements) ? m.map : null;
          if (curValid && curValid !== origMap) {
            entry.liveMaps[mIdx] = curValid;
            if (m.color) m.userData.vayelleLivePaintedColorHex = m.color.getHex();
          }
        });
      });
    }
    this._originalPreview = goingOrig;
    return this.syncToModel(true);
  };

  Controller.prototype.notifyBaseColorChanged = function () {
    // Capture updated component colors on unpainted base meshes
    var self = this;
    Object.keys(this._panelMap).forEach(function (pid) {
      var entry = self._panelMap[pid];
      if (!entry.baseMesh || self._state.paint_art[pid]) return;
      var mats = Array.isArray(entry.baseMesh.material) ? entry.baseMesh.material : [entry.baseMesh.material];
      mats.forEach(function (m) {
        if (m && m.color) {
          m.userData.vayelleActiveColorHex = m.color.getHex();
        }
      });
    });
  };

  Controller.prototype._refreshHighlights = function () {
    var self = this;
    var activeHighlight = !this._originalPreview ? this._selectedPanelId : null;
    Object.keys(this._panelMap).forEach(function (pid) {
      var entry = self._panelMap[pid];
      var isSel = Boolean(activeHighlight && pid === activeHighlight && self._opts.highlightEnabled !== false);
      var targets = [];
      if (entry.baseMesh) targets.push(entry.baseMesh);
      if (entry.peelMesh && entry.peelMesh.visible) targets.push(entry.peelMesh);
      targets.forEach(function (mesh) {
        var mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach(function (m) {
          if (!m || !m.emissive) return;
          var hasDesign = Boolean((self._state.peel_off && self._state.peel_off[pid]) || (self._state.paint_art && self._state.paint_art[pid]) || (m.userData && m.userData.vayellePaintActive));
          if (isSel && !hasDesign) {
            // Subtle neutral hint only on bare/undecorated panels — never tint applied prints or Peel-off skins!
            m.emissive.setHex(0xffffff);
            m.emissiveIntensity = 0.07;
          } else {
            var baseHex = hasDesign ? 0x000000 : (m.userData.vayelleOrigEmissiveHex || 0x000000);
            m.emissive.setHex(baseHex);
            m.emissiveIntensity = baseHex ? 1.0 : 0.0;
          }
        });
      });
    });
  };

  Controller.prototype.syncToModel = function (suppressCallback) {
    if (!this._rootGroup || !this._config) return Promise.resolve();
    var self = this;
    var version = ++this._applyVersion;
    var isOrig = this._originalPreview;
    var pendingPromises = [];

    Object.keys(this._panelMap).forEach(function (pid) {
      var entry = self._panelMap[pid];
      var peelDesignId = !isOrig ? self._state.peel_off[pid] : null;
      var paintDesignId = !isOrig ? self._state.paint_art[pid] : null;

      // 1. Peel-off separate physical overlay mesh
      if (entry.peelMesh) {
        if (!peelDesignId) {
          entry.peelMesh.visible = false;
        } else {
          var peelDesign = _findDesign(PEEL_OFF_DESIGNS, peelDesignId);
          if (peelDesign) {
            pendingPromises.push(new Promise(function (resolve) {
              _loadTexture(peelDesign.textureUrl, peelDesign.repeat, function (tex) {
                if (self._applyVersion !== version || self._originalPreview) {
                  resolve();
                  return;
                }
                if (!entry.peelMesh) {
                  resolve();
                  return;
                }
                var bump = _getWeaveBumpTexture();
                var pMat = entry.peelMesh.userData.vayellePeelMaterial;
                if (!pMat) {
                  pMat = new THREE.MeshStandardMaterial({
                    name: 'MAT_PEEL_OFF_' + pid,
                    color: 0xffffff,
                    map: tex,
                    bumpMap: bump,
                    bumpScale: peelDesign.bumpScale || 0.012,
                    roughness: peelDesign.roughness !== undefined ? peelDesign.roughness : 0.78,
                    metalness: peelDesign.metalness !== undefined ? peelDesign.metalness : 0.03,
                    envMapIntensity: 1.0,
                    polygonOffset: true,
                    polygonOffsetFactor: -2,
                    polygonOffsetUnits: -2,
                    side: THREE.DoubleSide
                  });
                  entry.peelMesh.userData.vayellePeelMaterial = pMat;
                  entry.peelMesh.material = pMat;
                } else {
                  pMat.map = tex;
                  pMat.bumpMap = bump;
                  pMat.bumpScale = peelDesign.bumpScale || 0.012;
                  pMat.roughness = peelDesign.roughness !== undefined ? peelDesign.roughness : 0.78;
                  pMat.metalness = peelDesign.metalness !== undefined ? peelDesign.metalness : 0.03;
                  pMat.polygonOffset = true;
                  pMat.polygonOffsetFactor = -2;
                  pMat.polygonOffsetUnits = -2;
                  pMat.needsUpdate = true;
                }
                entry.peelMesh.renderOrder = 2;
                entry.peelMesh.visible = true;
                self._refreshHighlights();
                if (!suppressCallback && typeof self._opts.onTextureApplied === 'function') {
                  self._opts.onTextureApplied();
                }
                resolve();
              });
            }));
          } else {
            entry.peelMesh.visible = false;
          }
        }
      }

      // 2. Paint Art directly on base panel material
      if (entry.baseMesh) {
        var mats = Array.isArray(entry.baseMesh.material) ? entry.baseMesh.material : [entry.baseMesh.material];
        if (!paintDesignId) {
          mats.forEach(function (m, mIdx) {
            if (!m) return;
            var origMap = (entry.origMaps && entry.origMaps[mIdx]) || null;
            var validOrig = (origMap && origMap.isTexture && origMap.matrix && origMap.matrix.elements) ? origMap : null;
            var liveMap = (entry.liveMaps && entry.liveMaps[mIdx]) || null;
            var validLive = (liveMap && liveMap.isTexture && liveMap.matrix && liveMap.matrix.elements) ? liveMap : null;
            var hasLivePaint = !isOrig && Boolean(validLive);
            var targetMap = isOrig
              ? validOrig
              : (hasLivePaint ? validLive : validOrig);
            if (m.map !== targetMap) {
              m.map = targetMap;
              m.needsUpdate = true;
            }
            if (m.color) {
              var restoreHex = isOrig
                ? (m.userData.vayelleOrigColorHex !== undefined ? m.userData.vayelleOrigColorHex : 0xffffff)
                : (hasLivePaint
                    ? (m.userData.vayelleLivePaintedColorHex !== undefined ? m.userData.vayelleLivePaintedColorHex : 0xffffff)
                    : (m.userData.vayelleActiveColorHex !== undefined
                        ? m.userData.vayelleActiveColorHex
                        : (m.userData.vayelleOrigColorHex !== undefined ? m.userData.vayelleOrigColorHex : 0xffffff)));
              m.color.setHex(restoreHex);
            }
          });
        } else {
          var paintDesign = _findDesign(PAINT_ART_DESIGNS, paintDesignId);
          if (paintDesign) {
            // Remember current unpainted color so removing Paint Art restores it cleanly
            mats.forEach(function (m) {
              if (m && m.color && !m.userData.vayellePaintActive) {
                m.userData.vayelleActiveColorHex = m.color.getHex();
              }
            });
            pendingPromises.push(new Promise(function (resolve) {
              _loadTexture(paintDesign.textureUrl, paintDesign.repeat, function (tex) {
                if (self._applyVersion !== version || self._originalPreview) {
                  resolve();
                  return;
                }
                if (!entry.baseMesh) {
                  resolve();
                  return;
                }
                var curMats = Array.isArray(entry.baseMesh.material) ? entry.baseMesh.material : [entry.baseMesh.material];
                curMats.forEach(function (m) {
                  if (!m) return;
                  if (m.userData.vayelleOrigRoughness === undefined && typeof m.roughness === 'number') {
                    m.userData.vayelleOrigRoughness = m.roughness;
                  }
                  if (m.userData.vayelleOrigMetalness === undefined && typeof m.metalness === 'number') {
                    m.userData.vayelleOrigMetalness = m.metalness;
                  }
                  m.userData.vayellePaintActive = true;
                  m.map = tex;
                  if (m.color) m.color.setHex(0xffffff);
                  if (typeof m.roughness === 'number') m.roughness = 0.80;
                  if (typeof m.metalness === 'number') m.metalness = 0.02;
                  if (m.emissive) {
                    m.emissive.setHex(0x000000);
                    m.emissiveIntensity = 0.0;
                  }
                  m.needsUpdate = true;
                });
                if (!suppressCallback && typeof self._opts.onTextureApplied === 'function') {
                  self._opts.onTextureApplied();
                }
                resolve();
              }, true);
            }));
          }
        }
        if (!paintDesignId) {
          mats.forEach(function (m) {
            if (!m) return;
            m.userData.vayellePaintActive = false;
            if (m.userData.vayelleOrigRoughness !== undefined && typeof m.roughness === 'number') {
              m.roughness = m.userData.vayelleOrigRoughness;
            }
            if (m.userData.vayelleOrigMetalness !== undefined && typeof m.metalness === 'number') {
              m.metalness = m.userData.vayelleOrigMetalness;
            }
          });
        }
      }
    });

    this._refreshHighlights();
    return Promise.all(pendingPromises);
  };

  // ── Cross-View Persistence & URL Sync ──────────────────────────────────────
  function getStorageKey(shoeId, designId) {
    return STORAGE_PREFIX + (designId ? ('design:' + designId) : ('shoe:' + (shoeId || 'default')));
  }

  function normalizeState(raw) {
    var out = { peel_off: {}, paint_art: {} };
    if (!raw || typeof raw !== 'object') return out;
    if (raw.peel_off && typeof raw.peel_off === 'object') {
      Object.keys(raw.peel_off).forEach(function (k) {
        if (raw.peel_off[k]) out.peel_off[k] = String(raw.peel_off[k]);
      });
    }
    if (raw.paint_art && typeof raw.paint_art === 'object') {
      Object.keys(raw.paint_art).forEach(function (k) {
        if (raw.paint_art[k]) out.paint_art[k] = String(raw.paint_art[k]);
      });
    }
    return out;
  }

  function saveDraft(shoeId, designId, state) {
    var norm = normalizeState(state);
    var key = getStorageKey(shoeId, designId);
    var payload = {
      shoe_id: shoeId || null,
      design_id: designId || null,
      updated_at: Date.now(),
      peel_off: norm.peel_off,
      paint_art: norm.paint_art
    };
    try {
      if (typeof global.localStorage !== 'undefined' && global.localStorage) {
        global.localStorage.setItem(key, JSON.stringify(payload));
      }
    } catch (e) { /* ignore storage errors */ }
    if (typeof VayelleState !== 'undefined') {
      if (typeof VayelleState.setPeelOff === 'function') VayelleState.setPeelOff(norm.peel_off);
      if (typeof VayelleState.setPaintArt === 'function') VayelleState.setPaintArt(norm.paint_art);
    }
    try {
      if (typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
        global.dispatchEvent(new global.CustomEvent(SYNC_EVENT_NAME, {
          detail: { shoeId: shoeId, designId: designId, peel_off: norm.peel_off, paint_art: norm.paint_art }
        }));
      }
    } catch (e2) { /* ignore */ }
    return norm;
  }

  function loadDraft(shoeId, designId) {
    var key = getStorageKey(shoeId, designId);
    try {
      if (typeof global.localStorage === 'undefined' || !global.localStorage) return { peel_off: {}, paint_art: {} };
      var raw = global.localStorage.getItem(key);
      if (!raw && designId && shoeId) {
        raw = global.localStorage.getItem(getStorageKey(shoeId, null));
      }
      if (!raw) return { peel_off: {}, paint_art: {} };
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      return { peel_off: {}, paint_art: {} };
    }
  }

  function encodeURLParam(state) {
    var norm = normalizeState(state);
    if (!Object.keys(norm.peel_off).length && !Object.keys(norm.paint_art).length) return '';
    return JSON.stringify(norm);
  }

  function decodeURLParam(str) {
    if (!str) return { peel_off: {}, paint_art: {} };
    try {
      return normalizeState(JSON.parse(str));
    } catch (e) {
      return { peel_off: {}, paint_art: {} };
    }
  }

  // ── Before / After Side-by-Side Comparison Modal ───────────────────────────
  var _compareModalEl = null;
  var _compareTarget = null;
  var _compareTargetRenderer = null;
  var _compareContext = null;
  var _compareAngle = 'three_quarter';
  var _isCapturingCompare = false;

  function _ensureCompareStyles() {
    if (typeof document === 'undefined' || document.getElementById('vy-peel-compare-styles')) return;
    var style = document.createElement('style');
    style.id = 'vy-peel-compare-styles';
    style.textContent = [
      '.vy-pp-modal-backdrop{position:fixed;inset:0;z-index:9999;background:rgba(10,15,28,.78);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:20px;opacity:0;transition:opacity .22s ease;}',
      '.vy-pp-modal-backdrop.is-open{display:flex;opacity:1;}',
      '.vy-pp-modal{width:min(1140px,100%);max-height:94vh;overflow:auto;background:linear-gradient(180deg,#FFFFFF 0%,#F8FAFC 100%);border:1px solid rgba(15,23,42,.1);border-radius:24px;box-shadow:0 30px 80px rgba(2,6,23,.45);padding:24px 26px;color:#0F172A;font-family:inherit;}',
      '.vy-pp-modal-head{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding-bottom:16px;border-bottom:1px solid #E2E8F0;margin-bottom:16px;}',
      '.vy-pp-modal-kicker{font-size:.66rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#B84E31;margin-bottom:4px;}',
      '.vy-pp-modal-head h3{margin:0;font-size:1.25rem;font-weight:850;letter-spacing:-.025em;color:#0F172A;}',
      '.vy-pp-modal-sub{font-size:.8rem;color:#475569;margin-top:4px;}',
      '.vy-pp-angle-row{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:16px;align-items:center;padding:10px 14px;background:#F1F5F9;border:1px solid #E2E8F0;border-radius:14px;}',
      '.vy-pp-angle-btn{border:1px solid #CBD5E1;background:#FFFFFF;color:#334155;border-radius:999px;padding:6px 13px;font-size:.74rem;font-weight:750;cursor:pointer;transition:all .16s ease;}',
      '.vy-pp-angle-btn:hover{border-color:#0F172A;color:#0F172A;}',
      '#vyPeelPaintCompareModal .vy-pp-angle-btn:not(.active){background:#FFFFFF !important;color:#334155 !important;border-color:#CBD5E1 !important;}',
      '#vyPeelPaintCompareModal .vy-pp-angle-btn.active{background:#0F172A !important;color:#FFFFFF !important;border-color:#0F172A !important;box-shadow:0 4px 12px rgba(15,23,42,.18);}',
      '.vy-pp-compare-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:stretch;}',
      '@media(max-width:760px){.vy-pp-compare-grid{grid-template-columns:1fr;}.vy-pp-modal{padding:16px;}}',
      '.vy-pp-compare-card{border:1px solid #E2E8F0;border-radius:20px;overflow:hidden;background:#FFFFFF;display:flex;flex-direction:column;box-shadow:0 8px 24px rgba(15,23,42,.05);transition:transform .2s ease,box-shadow .2s ease;}',
      '.vy-pp-compare-card.is-custom{border:2px solid #D4AF37;box-shadow:0 14px 34px rgba(180,132,19,.14);}',
      '.vy-pp-compare-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;background:#FFFFFF;border-bottom:1px solid #E2E8F0;}',
      '.vy-pp-card-title-grp{display:flex;flex-direction:column;gap:2px;}',
      '.vy-pp-card-main-lbl{font-size:.86rem;font-weight:850;letter-spacing:-.01em;color:#0F172A;}',
      '.vy-pp-card-sub-lbl{font-size:.7rem;color:#64748B;font-weight:600;}',
      '.vy-pp-badge{font-size:.68rem;font-weight:850;text-transform:uppercase;letter-spacing:.09em;padding:5px 11px;border-radius:999px;background:#0F172A;color:#FFFFFF;}',
      '.vy-pp-badge.is-gold{background:linear-gradient(135deg,#F59E0B,#D97706);color:#FFFFFF;box-shadow:0 2px 8px rgba(217,119,6,.25);}',
      '.vy-pp-compare-img-wrap{position:relative;aspect-ratio:4/3;background:radial-gradient(circle at 50% 42%,#FFFFFF 0%,#F1F5F9 62%,#E2E8F0 100%);display:grid;place-items:center;overflow:hidden;}',
      '.vy-pp-compare-img-wrap img{width:100%;height:100%;object-fit:contain;display:block;transition:opacity .18s ease,transform .2s ease;}',
      '.vy-pp-compare-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;}',
      '.vy-pp-layer-chip{display:inline-flex;align-items:center;gap:8px;padding:6px 11px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;font-size:.73rem;color:#0F172A;box-shadow:0 2px 6px rgba(15,23,42,.04);}',
      '.vy-pp-layer-chip img{width:24px;height:24px;border-radius:6px;object-fit:cover;border:1px solid #CBD5E1;}',
      '.vy-pp-layer-chip .vy-tag{font-size:.63rem;font-weight:800;text-transform:uppercase;padding:2px 6px;border-radius:999px;background:#FEF3C7;color:#92400E;}',
      '.vy-pp-layer-chip.is-paint .vy-tag{background:#E0F2FE;color:#0369A1;}',
      '.vy-pp-compare-summary{margin-top:14px;padding:13px 16px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;font-size:.78rem;color:#334155;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;}',
      '.vy-pp-return-btn{border:0;background:#0F172A;color:#FFFFFF;border-radius:11px;padding:10px 18px;font-size:.8rem;font-weight:750;cursor:pointer;transition:background .16s ease,transform .12s ease;}',
      '.vy-pp-return-btn:hover{background:#B84E31;transform:translateY(-1px);}'
    ].join('');
    document.head.appendChild(style);
  }

  function _captureSnapshot(renderer, scene, camera, modelGroup, angleKey, cfg) {
    if (!renderer || !scene || !camera || !modelGroup) return '';
    var w = 800, h = 600;
    if (!_compareTarget || _compareTarget.width !== w || _compareTarget.height !== h || _compareTargetRenderer !== renderer) {
      if (_compareTarget) {
        try { _compareTarget.dispose(); } catch (e) {}
      }
      _compareTarget = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true
      });
      if (_compareTarget.texture) _compareTarget.texture.encoding = THREE.sRGBEncoding;
      _compareTargetRenderer = renderer;
    }

    var bounds = new THREE.Box3().setFromObject(modelGroup);
    var center = bounds.getCenter(new THREE.Vector3());
    var size = bounds.getSize(new THREE.Vector3());
    var maxDim = Math.max(size.x, size.y, size.z, 0.1);
    var dist = maxDim * 2.15;

    var savedPos = camera.position.clone();
    var savedUp = camera.up.clone();
    var savedAspect = camera.aspect;
    var savedQuat = camera.quaternion.clone();

    if (angleKey !== 'current') {
      var heelDir = cfg ? Number(cfg.heelDirection || cfg.heelDirectionX || 1) : 1;
      var axisZ = Boolean(cfg && cfg.soleAxis === 'z');
      var cfgPos = cfg && cfg.cameraPos ? cfg.cameraPos : [3, 2, 5];
      var dir = new THREE.Vector3(cfgPos[0], cfgPos[1], cfgPos[2]);
      if (angleKey === 'side') dir = axisZ ? new THREE.Vector3(1, 0.22, 0) : new THREE.Vector3(0, 0.22, 1);
      else if (angleKey === 'toe') dir = axisZ ? new THREE.Vector3(0, 0.18, -heelDir) : new THREE.Vector3(-heelDir, 0.18, 0);
      else if (angleKey === 'heel') dir = axisZ ? new THREE.Vector3(0, 0.18, heelDir) : new THREE.Vector3(heelDir, 0.18, 0);
      else if (angleKey === 'top') dir = new THREE.Vector3(0, 1, 0.01);
      dir.normalize();
      camera.up.set(0, 1, 0);
      camera.position.copy(center).add(dir.multiplyScalar(dist));
      camera.lookAt(center);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    var dataUrl = '';
    try {
      renderer.setRenderTarget(_compareTarget);
      renderer.clear(true, true, true);
      renderer.render(scene, camera);

      var pixels = new Uint8Array(w * h * 4);
      renderer.readRenderTargetPixels(_compareTarget, 0, 0, w, h, pixels);

      var shot = document.createElement('canvas');
      shot.width = w;
      shot.height = h;
      var ctx2d = shot.getContext('2d');
      var imgData = ctx2d.createImageData(w, h);
      var rowBytes = w * 4;
      for (var y = 0; y < h; y++) {
        var srcStart = (h - 1 - y) * rowBytes;
        imgData.data.set(pixels.subarray(srcStart, srcStart + rowBytes), y * rowBytes);
      }
      ctx2d.putImageData(imgData, 0, 0);
      dataUrl = shot.toDataURL('image/png');
    } catch (rtErr) {
      console.warn('[VAYELLE Peel&Paint] RenderTarget capture failed, falling back to direct canvas:', rtErr);
      try {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        if (renderer.domElement && renderer.domElement.toDataURL) {
          dataUrl = renderer.domElement.toDataURL('image/png');
        }
      } catch (cErr) {
        console.warn('[VAYELLE Peel&Paint] Direct canvas capture failed:', cErr);
      }
    } finally {
      try { renderer.setRenderTarget(null); } catch (e) {}
      camera.position.copy(savedPos);
      camera.up.copy(savedUp);
      camera.quaternion.copy(savedQuat);
      camera.aspect = savedAspect;
      camera.updateProjectionMatrix();
      try { renderer.render(scene, camera); } catch (e) {}
    }

    return dataUrl;
  }

  function _renderComparisonChips(ctrl) {
    if (!_compareModalEl || !ctrl) return;
    var chipsBox = _compareModalEl.querySelector('#vyCompareChipsRow');
    if (!chipsBox) return;
    var cfg = ctrl.getConfig();
    var st = ctrl.getState();
    var panels = (cfg && Array.isArray(cfg.panels)) ? cfg.panels : [];
    var html = [];
    panels.forEach(function (panel) {
      var peelId = st.peel_off && st.peel_off[panel.id];
      var paintId = st.paint_art && st.paint_art[panel.id];
      if (peelId) {
        var pd = PEEL_OFF_DESIGNS.find(function (x) { return x.id === peelId; });
        html.push(
          '<div class="vy-pp-layer-chip">' +
          (pd ? '<img src="' + pd.thumbUrl + '" alt="' + pd.name + '">' : '') +
          '<span><strong>' + panel.label + '</strong> &middot; ' + (pd ? pd.name : peelId) + '</span>' +
          '<span class="vy-tag">Peel-off</span></div>'
        );
      }
      if (paintId) {
        var ad = PAINT_ART_DESIGNS.find(function (x) { return x.id === paintId; });
        html.push(
          '<div class="vy-pp-layer-chip is-paint">' +
          (ad ? '<img src="' + ad.thumbUrl + '" alt="' + ad.name + '">' : '') +
          '<span><strong>' + panel.label + '</strong> &middot; ' + (ad ? ad.name : paintId) + '</span>' +
          '<span class="vy-tag">Paint Art</span></div>'
        );
      }
    });
    chipsBox.innerHTML = html.length
      ? html.join('')
      : '<span style="font-size:.75rem;color:#64748B;">No Peel-off materials or Paint Art layers applied yet. Select a material from the studio panel to compare.</span>';
  }

  function _renderComparisonImages() {
    if (_isCapturingCompare || !_compareModalEl || !_compareContext) return;
    var ctx = _compareContext;
    var ctrl = ctx.controller;
    if (!ctrl || !ctx.renderer || !ctx.scene || !ctx.camera || !ctx.modelGroup) return;

    _isCapturingCompare = true;
    var summaryEl = _compareModalEl.querySelector('#vyCompareSummaryText');
    if (summaryEl) summaryEl.textContent = 'Capturing comparison...';
    var origUrl = null;
    var customUrl = null;

    function _nextFrame() {
      return new Promise(function (res) {
        if (typeof global.requestAnimationFrame === 'function') {
          global.requestAnimationFrame(function () { res(); });
        } else {
          setTimeout(res, 16);
        }
      });
    }

    Promise.resolve(ctrl.setOriginalPreviewMode(true))
      .then(_nextFrame)
      .then(function () {
        origUrl = _captureSnapshot(ctx.renderer, ctx.scene, ctx.camera, ctx.modelGroup, _compareAngle, ctx.shoeConfig);
        return Promise.resolve(ctrl.setOriginalPreviewMode(false));
      })
      .then(_nextFrame)
      .then(function () {
        customUrl = _captureSnapshot(ctx.renderer, ctx.scene, ctx.camera, ctx.modelGroup, _compareAngle, ctx.shoeConfig);
        var origImg = _compareModalEl.querySelector('#vyCompareOriginalImg');
        var customImg = _compareModalEl.querySelector('#vyCompareCustomImg');
        if (origImg && origUrl) origImg.src = origUrl;
        if (customImg && customUrl) customImg.src = customUrl;

        _renderComparisonChips(ctrl);

        var st = ctrl.getState();
        var peelCount = Object.keys(st.peel_off).length;
        var paintCount = Object.keys(st.paint_art).length;
        if (summaryEl) {
          summaryEl.innerHTML = '<strong>Active Layers:</strong> ' + peelCount + ' Peel-off Material' + (peelCount === 1 ? '' : 's') +
            ' &middot; ' + paintCount + ' Paint Art Panel' + (paintCount === 1 ? '' : 's') +
            ' <span style="color:#64748B;">(Original sneaker preview remains untouched)</span>';
        }
      })
      .catch(function (err) {
        console.error('[VAYELLE Peel&Paint] Comparison capture failed:', err);
        try { ctrl.setOriginalPreviewMode(false); } catch (e) {}
        if (summaryEl) summaryEl.textContent = 'Could not capture comparison preview. Please close and try again.';
      })
      .then(function () {
        _isCapturingCompare = false;
      });
  }

  function openCompareModal(context) {
    if (typeof document === 'undefined') return;
    _ensureCompareStyles();
    _compareContext = context || {};
    _compareAngle = 'three_quarter';

    if (!_compareModalEl) {
      _compareModalEl = document.createElement('div');
      _compareModalEl.className = 'vy-pp-modal-backdrop';
      _compareModalEl.id = 'vyPeelPaintCompareModal';
      _compareModalEl.setAttribute('role', 'dialog');
      _compareModalEl.setAttribute('aria-modal', 'true');
      _compareModalEl.innerHTML = [
        '<div class="vy-pp-modal">',
        '  <div class="vy-pp-modal-head">',
        '    <div>',
        '      <div class="vy-pp-modal-kicker">Side-by-Side 3D Studio Inspection</div>',
        '      <h3 id="vyCompareModalTitle">Before / After Comparison</h3>',
        '      <div class="vy-pp-modal-sub">Matched camera angle, lighting, and scale comparing the unmodified sneaker against your Peel-off &amp; Paint Art finish.</div>',
        '    </div>',
        '    <button type="button" class="vy-pp-return-btn" id="vyCompareCloseTopBtn">Return to Customization</button>',
        '  </div>',
        '  <div class="vy-pp-angle-row" id="vyCompareAngleRow">',
        '    <span style="font-size:.73rem;font-weight:800;color:#334155;margin-right:4px;">Camera View:</span>',
        '    <button type="button" class="vy-pp-angle-btn active" data-angle="three_quarter">3/4 Hero</button>',
        '    <button type="button" class="vy-pp-angle-btn" data-angle="side">Side Profile</button>',
        '    <button type="button" class="vy-pp-angle-btn" data-angle="toe">Toe Box</button>',
        '    <button type="button" class="vy-pp-angle-btn" data-angle="heel">Heel Counter</button>',
        '    <button type="button" class="vy-pp-angle-btn" data-angle="top">Top View</button>',
        '    <button type="button" class="vy-pp-angle-btn" data-angle="current">Current Orbit</button>',
        '  </div>',
        '  <div class="vy-pp-compare-grid">',
        '    <div class="vy-pp-compare-card">',
        '      <div class="vy-pp-compare-card-head">',
        '        <div class="vy-pp-card-title-grp"><span class="vy-pp-card-main-lbl">Original Sneaker</span><span class="vy-pp-card-sub-lbl">Base factory finish (unmodified)</span></div>',
        '        <span class="vy-pp-badge">ORIGINAL</span>',
        '      </div>',
        '      <div class="vy-pp-compare-img-wrap"><img id="vyCompareOriginalImg" alt="Original sneaker preview"></div>',
        '    </div>',
        '    <div class="vy-pp-compare-card is-custom">',
        '      <div class="vy-pp-compare-card-head">',
        '        <div class="vy-pp-card-title-grp"><span class="vy-pp-card-main-lbl">Customized Sneaker</span><span class="vy-pp-card-sub-lbl">Applied Peel-off skins &amp; Paint Art</span></div>',
        '        <span class="vy-pp-badge is-gold">CUSTOMIZED</span>',
        '      </div>',
        '      <div class="vy-pp-compare-img-wrap"><img id="vyCompareCustomImg" alt="Customized sneaker preview"></div>',
        '    </div>',
        '  </div>',
        '  <div class="vy-pp-compare-chips" id="vyCompareChipsRow"></div>',
        '  <div class="vy-pp-compare-summary">',
        '    <span id="vyCompareSummaryText">Capturing comparison...</span>',
        '    <button type="button" class="vy-pp-return-btn" id="vyCompareReturnBtn">Return to Customization</button>',
        '  </div>',
        '</div>'
      ].join('');
      document.body.appendChild(_compareModalEl);

      _compareModalEl.querySelector('#vyCompareCloseTopBtn').addEventListener('click', closeCompareModal);
      _compareModalEl.querySelector('#vyCompareReturnBtn').addEventListener('click', closeCompareModal);
      _compareModalEl.addEventListener('click', function (e) {
        if (e.target === _compareModalEl) closeCompareModal();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && _compareModalEl && _compareModalEl.classList.contains('is-open')) {
          closeCompareModal();
        }
      });
      _compareModalEl.querySelectorAll('.vy-pp-angle-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          _compareAngle = btn.getAttribute('data-angle') || 'three_quarter';
          _compareModalEl.querySelectorAll('.vy-pp-angle-btn').forEach(function (b) {
            b.classList.toggle('active', b === btn);
          });
          _renderComparisonImages();
        });
      });
    }

    var titleEl = _compareModalEl.querySelector('#vyCompareModalTitle');
    if (titleEl) {
      titleEl.textContent = (context && context.shoeName ? context.shoeName + ' — ' : '') + 'Before / After Comparison';
    }
    _compareModalEl.querySelectorAll('.vy-pp-angle-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-angle') === _compareAngle);
    });
    _compareModalEl.classList.add('is-open');
    _renderComparisonImages();
  }

  function refreshCompareModalIfOpen() {
    if (!_isCapturingCompare && _compareModalEl && _compareModalEl.classList.contains('is-open')) {
      _renderComparisonImages();
    }
  }

  function closeCompareModal() {
    if (_compareModalEl) {
      _compareModalEl.classList.remove('is-open');
    }
  }

  global.VayellePeelPaint = {
    STORAGE_PREFIX: STORAGE_PREFIX,
    SYNC_EVENT_NAME: SYNC_EVENT_NAME,
    SUPPORTED_SNEAKERS: SUPPORTED_SNEAKERS,
    PEEL_OFF_DESIGNS: PEEL_OFF_DESIGNS,
    PAINT_ART_DESIGNS: PAINT_ART_DESIGNS,
    Controller: Controller,
    resolveSupportedConfig: resolveSupportedConfig,
    isSupported: isSupported,
    getSupportedList: getSupportedList,
    saveDraft: saveDraft,
    loadDraft: loadDraft,
    normalizeState: normalizeState,
    encodeURLParam: encodeURLParam,
    decodeURLParam: decodeURLParam,
    openCompareModal: openCompareModal,
    refreshCompareModalIfOpen: refreshCompareModalIfOpen,
    closeCompareModal: closeCompareModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
