/**
 * VAYELLE Phase 2B — Tracker-Independent AR 3D Shoe Overlay Renderer
 *
 * Renders independent Left and Right 3D GLB shoes on a transparent Three.js
 * WebGL canvas aligned to normalized foot anchors. Completely decoupled from
 * MediaPipe PoseLandmarker and the production Full 3D Viewer.
 */
/* global THREE, createVayelleGLTFLoader, whenVayelleDecodersReady, vayelleGetArShoeProfile */
(function (global) {
  'use strict';

  var CAMERA_FOV_DEG = 45;
  var CAMERA_Z = 5;
  var SMOOTH_RATE = 14.0;
  var MIN_CONFIDENCE = 0.25;
  var TEXTURE_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap'];

  function _clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function _isFinitePt(pt) {
    return Boolean(pt && Number.isFinite(pt.x) && Number.isFinite(pt.y));
  }

  function _disposeObject3D(root) {
    if (!root) return;
    root.traverse(function (obj) {
      if (!obj.isMesh) return;
      if (obj.geometry) {
        obj.geometry.dispose();
      }
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (mat) {
        if (!mat) return;
        TEXTURE_KEYS.forEach(function (k) {
          if (mat[k] && typeof mat[k].dispose === 'function') {
            mat[k].dispose();
          }
        });
        mat.dispose();
      });
    });
  }

  function _prepareNormalizedPivot(sourceScene, profile, side) {
    var clone = sourceScene.clone(true);
    var hidden = Array.isArray(profile.hiddenNodes) ? profile.hiddenNodes : [];

    clone.traverse(function (obj) {
      if (hidden.indexOf(obj.name) !== -1) {
        obj.visible = false;
        return;
      }
      if (obj.isMesh) {
        if (obj.name && obj.name.indexOf('PEEL_OFF_') === 0) {
          obj.visible = false;
          return;
        }
        // Clone materials per foot instance so disposal of one root never breaks the other
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(function (m) { return m ? m.clone() : m; });
        } else if (obj.material) {
          obj.material = obj.material.clone();
        }
      }
    });

    // Apply canonical rotation so toe points along +Z and sole faces -Y
    var alignWrap = new THREE.Group();
    clone.rotation.set(
      profile.canonicalPitchRad || 0,
      profile.canonicalYawRad || 0,
      profile.canonicalRollRad || 0
    );
    alignWrap.add(clone);
    alignWrap.updateMatrixWorld(true);

    var box = new THREE.Box3().setFromObject(alignWrap);
    var size = box.getSize(new THREE.Vector3());
    var center = box.getCenter(new THREE.Vector3());
    var lengthZ = size.z > 1e-4 ? size.z : Math.max(size.x, size.y, size.z, 1);
    var unitScale = 1.0 / lengthZ;

    // Normalize to 1.0 world unit along +Z, centered in X/Z, sole resting on Y=0
    alignWrap.scale.setScalar(unitScale);
    alignWrap.position.set(
      -center.x * unitScale,
      -box.min.y * unitScale + (profile.yOffset || 0),
      -center.z * unitScale
    );

    var footPivot = new THREE.Group();
    footPivot.name = 'ar_foot_' + side;

    var mirrorHolder = new THREE.Group();
    mirrorHolder.add(alignWrap);
    var needsMirror = Boolean(
      profile.mirrorOppositeFoot &&
      profile.nativeFoot &&
      profile.nativeFoot !== 'pair' &&
      profile.nativeFoot !== side
    );
    if (needsMirror) {
      mirrorHolder.scale.x = -1;
    }

    footPivot.add(mirrorHolder);
    footPivot.visible = false;
    return footPivot;
  }

  function VayelleArShoeRenderer(canvas, container) {
    this.canvas = canvas;
    this.container = container || (canvas ? canvas.parentElement : null);
    this._scene = null;
    this._camera = null;
    this._renderer = null;
    this._ro = null;
    this._rafId = null;
    this._loadToken = 0;

    this._profile = null;
    this._leftRoot = null;
    this._rightRoot = null;
    this._enabled = true;
    this._lastRenderMs = performance.now();

    this._targets = {
      left: { visible: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 0.5, angleDeg: null },
      right: { visible: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 0.5, angleDeg: null }
    };

    this._stats = {
      loadedShoeId: null,
      loadCount: 0,
      disposedModels: 0,
      lastError: null
    };

    this._init();
  }

  VayelleArShoeRenderer.prototype._init = function () {
    var W = (this.container && this.container.clientWidth) || this.canvas.clientWidth || 640;
    var H = (this.container && this.container.clientHeight) || this.canvas.clientHeight || 480;

    var scene = new THREE.Scene();
    this._scene = scene;

    // Neutral studio-matched lighting without opaque background
    scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 0.95));
    var key = new THREE.DirectionalLight(0xffffff, 0.95);
    key.position.set(2.5, 4.0, 5.0);
    scene.add(key);
    var rim = new THREE.DirectionalLight(0xcbd5e1, 0.40);
    rim.position.set(-3.0, -1.5, 3.0);
    scene.add(rim);

    var cam = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, W / Math.max(1, H), 0.05, 50);
    cam.position.set(0, 0, CAMERA_Z);
    cam.lookAt(0, 0, 0);
    this._camera = cam;

    var renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true
    });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 1.5));
    renderer.setSize(W, H, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    this._renderer = renderer;

    var self = this;
    this._onOrientationChange = function () {
      setTimeout(function () { self._onResize(); }, 120);
    };
    global.addEventListener('orientationchange', this._onOrientationChange);
    if (typeof ResizeObserver !== 'undefined' && this.container) {
      this._ro = new ResizeObserver(function () { self._onResize(); });
      this._ro.observe(this.container);
    } else {
      this._winResize = function () { self._onResize(); };
      global.addEventListener('resize', this._winResize);
    }

    this._animate();
  };

  VayelleArShoeRenderer.prototype._onResize = function () {
    if (!this._renderer || !this._camera) return;
    var W = (this.container && this.container.clientWidth) || this.canvas.clientWidth;
    var H = (this.container && this.container.clientHeight) || this.canvas.clientHeight;
    if (!W || !H) return;
    this._camera.aspect = W / H;
    this._camera.updateProjectionMatrix();
    this._renderer.setSize(W, H, false);
  };

  VayelleArShoeRenderer.prototype._animate = function () {
    var self = this;
    this._rafId = requestAnimationFrame(function () { self._animate(); });

    var now = performance.now();
    var dt = Math.min(0.1, Math.max(0.001, (now - this._lastRenderMs) / 1000));
    this._lastRenderMs = now;
    var alpha = 1 - Math.exp(-SMOOTH_RATE * dt);

    this._applySmoothedRoot(this._leftRoot, this._targets.left, alpha);
    this._applySmoothedRoot(this._rightRoot, this._targets.right, alpha);

    if (this._renderer && this._scene && this._camera) {
      this._renderer.render(this._scene, this._camera);
    }
  };

  VayelleArShoeRenderer.prototype._applySmoothedRoot = function (root, target, alpha) {
    if (!root) return;
    var shouldShow = Boolean(this._enabled && target.visible);
    if (!shouldShow) {
      root.visible = false;
      return;
    }
    if (!root.visible) {
      // Snap immediately on re-appearance so shoes don't fly across screen
      root.position.copy(target.pos);
      root.quaternion.copy(target.quat);
      root.scale.setScalar(target.scale);
      root.visible = true;
      return;
    }
    root.position.lerp(target.pos, alpha);
    root.quaternion.slerp(target.quat, alpha);
    var nextScale = root.scale.x + (target.scale - root.scale.x) * alpha;
    root.scale.setScalar(nextScale);
  };

  VayelleArShoeRenderer.prototype.setEnabled = function (enabled) {
    this._enabled = Boolean(enabled);
    if (!this._enabled) {
      if (this._leftRoot) this._leftRoot.visible = false;
      if (this._rightRoot) this._rightRoot.visible = false;
    }
  };

  VayelleArShoeRenderer.prototype.disposeCurrentShoe = function () {
    var hadModel = Boolean(this._leftRoot || this._rightRoot);
    if (this._leftRoot) {
      this._scene.remove(this._leftRoot);
      _disposeObject3D(this._leftRoot);
      this._leftRoot = null;
    }
    if (this._rightRoot) {
      this._scene.remove(this._rightRoot);
      _disposeObject3D(this._rightRoot);
      this._rightRoot = null;
    }
    if (hadModel) {
      this._stats.disposedModels += 1;
    }
    this._profile = null;
    this._stats.loadedShoeId = null;
  };

  VayelleArShoeRenderer.prototype.loadShoe = function (shoeId) {
    var self = this;
    var profile = (typeof vayelleGetArShoeProfile === 'function')
      ? vayelleGetArShoeProfile(shoeId)
      : null;

    if (!profile || !profile.modelPath) {
      return Promise.reject(new Error('No AR shoe profile or modelPath for: ' + shoeId));
    }
    if (!profile.arSupported || profile.isPair) {
      return Promise.reject(new Error((profile.displayName || shoeId) + ' is a pair GLB and is excluded from single-foot placement.'));
    }

    var token = ++this._loadToken;
    this._stats.lastError = null;
    this.disposeCurrentShoe();

    var loader = (typeof global.createVayelleGLTFLoader === 'function')
      ? global.createVayelleGLTFLoader()
      : new THREE.GLTFLoader();

    var readyPromise = (typeof global.whenVayelleDecodersReady === 'function')
      ? global.whenVayelleDecodersReady()
      : Promise.resolve();

    return readyPromise.then(function () {
      return new Promise(function (resolve, reject) {
        loader.load(
          profile.modelPath,
          function (gltf) {
            if (token !== self._loadToken) {
              _disposeObject3D(gltf.scene);
              resolve(null);
              return;
            }
            self._profile = profile;
            self._leftRoot = _prepareNormalizedPivot(gltf.scene, profile, 'left');
            self._rightRoot = _prepareNormalizedPivot(gltf.scene, profile, 'right');
            _disposeObject3D(gltf.scene);

            self._scene.add(self._leftRoot);
            self._scene.add(self._rightRoot);
            self._stats.loadedShoeId = shoeId;
            self._stats.loadCount += 1;
            resolve(profile);
          },
          undefined,
          function (err) {
            self._stats.lastError = err ? String(err.message || err) : 'GLB load failed';
            reject(err || new Error('GLB load failed'));
          }
        );
      });
    });
  };

  /**
   * Tracker-independent anchor update.
   * @param {object} frame
   *   {
   *     timestamp: number,
   *     cameraPitchRad?: number, // 0 = top-down, ~0.65 = angled
   *     viewportRect?: { offsetX, offsetY, drawW, drawH, canvasW, canvasH },
   *     left?: { side: 'left', heel: {x,y}, toe: {x,y}, ankle?: {x,y}, confidence: number, visible: boolean },
   *     right?: { side: 'right', heel: {x,y}, toe: {x,y}, ankle?: {x,y}, confidence: number, visible: boolean }
   *   }
   */
  VayelleArShoeRenderer.prototype.updateAnchors = function (frame) {
    if (!frame || !this._camera) return;
    // Always work in CSS pixel space matching frame.viewportRect — never physical canvas buffer pixels (DPR-scaled).
    var rectInput = frame.viewportRect || null;
    var cssW = (rectInput && rectInput.canvasW) ||
      (this.container && this.container.clientWidth) ||
      (this.canvas && this.canvas.clientWidth) ||
      640;
    var cssH = (rectInput && rectInput.canvasH) ||
      (this.container && this.container.clientHeight) ||
      (this.canvas && this.canvas.clientHeight) ||
      480;
    var rect = rectInput || { offsetX: 0, offsetY: 0, drawW: cssW, drawH: cssH, canvasW: cssW, canvasH: cssH };
    var pitchRad = Number.isFinite(frame.cameraPitchRad) ? frame.cameraPitchRad : 0;

    var visH = 2 * Math.tan((CAMERA_FOV_DEG * Math.PI) / 360) * CAMERA_Z;
    var visW = visH * (cssW / Math.max(1, cssH));

    this._updateSingleFootTarget('left', frame.left, rect, cssW, cssH, visW, visH, pitchRad);
    this._updateSingleFootTarget('right', frame.right, rect, cssW, cssH, visW, visH, pitchRad);
  };

  VayelleArShoeRenderer.prototype._toWorldXY = function (normPt, rect, cw, ch, visW, visH) {
    var px = rect.offsetX + _clamp01(normPt.x) * rect.drawW;
    var py = rect.offsetY + _clamp01(normPt.y) * rect.drawH;
    var ndcX = (px / Math.max(1, cw)) * 2 - 1;
    var ndcY = 1 - (py / Math.max(1, ch)) * 2;
    return {
      x: ndcX * (visW * 0.5),
      y: ndcY * (visH * 0.5)
    };
  };

  VayelleArShoeRenderer.prototype._updateSingleFootTarget = function (side, foot, rect, cw, ch, visW, visH, pitchRad) {
    var target = this._targets[side];
    if (!foot || !foot.visible || (typeof foot.confidence === 'number' && foot.confidence < MIN_CONFIDENCE)) {
      target.visible = false;
      return;
    }
    if (!_isFinitePt(foot.heel) || !_isFinitePt(foot.toe)) {
      target.visible = false;
      return;
    }

    var wHeel = this._toWorldXY(foot.heel, rect, cw, ch, visW, visH);
    var wToe = this._toWorldXY(foot.toe, rect, cw, ch, visW, visH);
    var dx = wToe.x - wHeel.x;
    var dy = wToe.y - wHeel.y;
    var span = Math.hypot(dx, dy);
    if (span < 0.05) {
      target.visible = false;
      return;
    }

    var bias = (this._profile && Number.isFinite(this._profile.ankleBias)) ? this._profile.ankleBias : 0.42;
    var scaleMult = (this._profile && Number.isFinite(this._profile.scaleMultiplier)) ? this._profile.scaleMultiplier : 1.22;

    target.pos.set(
      wHeel.x + dx * bias,
      wHeel.y + dy * bias,
      0
    );

    var phi = Math.atan2(dy, dx);
    var qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), phi + Math.PI / 2);
    var qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - pitchRad);
    target.quat.copy(qYaw).multiply(qPitch);
    target.scale = span * scaleMult;
    target.angleDeg = Math.round((phi * 180) / Math.PI);
    target.visible = true;
  };

  VayelleArShoeRenderer.prototype.getStats = function () {
    var profile = this._profile;
    var fmtTarget = function (t) {
      return {
        visible: Boolean(t.visible),
        x: Number(t.pos.x.toFixed(2)),
        y: Number(t.pos.y.toFixed(2)),
        scale: Number(t.scale.toFixed(2)),
        angleDeg: t.angleDeg
      };
    };
    return {
      loadedShoeId: this._stats.loadedShoeId,
      loadCount: this._stats.loadCount,
      disposedModels: this._stats.disposedModels,
      lastError: this._stats.lastError,
      leftVisible: Boolean(this._leftRoot && this._leftRoot.visible),
      rightVisible: Boolean(this._rightRoot && this._rightRoot.visible),
      profile: profile ? {
        shoeId: profile.shoeId,
        nativeFoot: profile.nativeFoot,
        scaleMultiplier: profile.scaleMultiplier,
        ankleBias: profile.ankleBias
      } : null,
      leftTarget: fmtTarget(this._targets.left),
      rightTarget: fmtTarget(this._targets.right)
    };
  };

  VayelleArShoeRenderer.prototype.dispose = function () {
    this._loadToken += 1;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._ro) {
      this._ro.disconnect();
      this._ro = null;
    }
    if (this._winResize) {
      global.removeEventListener('resize', this._winResize);
      this._winResize = null;
    }
    if (this._onOrientationChange) {
      global.removeEventListener('orientationchange', this._onOrientationChange);
      this._onOrientationChange = null;
    }
    this.disposeCurrentShoe();
    if (this._renderer) {
      this._renderer.dispose();
      this._renderer = null;
    }
  };

  global.VayelleArShoeRenderer = VayelleArShoeRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
