/**
 * VAYELLE — Luxury 3D Studio Environments & Display Stage
 *
 * Manages 4 curated photography environments (Clean Atelier, Dark Luxury,
 * Soft Daylight, Minimal Product), lazy PMREM studio lighting maps,
 * 3-point key/fill/rim light balance, and an elevated architectural display plinth.
 */
/* global THREE */
(function (global) {
  'use strict';

  var PRESETS = [
    {
      id: 'clean_atelier',
      name: 'Clean Atelier',
      kicker: 'Warm Ivory · Signature',
      isDark: false,
      swatch: 'linear-gradient(135deg, #FAFAF8 0%, #E7E4DC 60%, #D4AF37 100%)',
      bgHex: 0xF5F4F0,
      fogHex: 0xF5F4F0,
      exposure: 0.90,
      hemiSky: 0xFDFBF7,
      hemiGround: 0xD8D4CB,
      hemiIntensity: 0.42,
      keyColor: 0xFFF9F0,
      keyIntensity: 0.92,
      fillColor: 0xCBD9F0,
      fillIntensity: 0.42,
      rimColor: 0xFFE7C6,
      rimIntensity: 0.48,
      plinthColor: 0xEAE7DF,
      plinthRimColor: 0xC9B171,
      floorColor: 0xE7E4DC,
      shadowOpacity: 0.22,
      envBase: 0x2A2C33,
      envTop: [0.95, 0.92, 0.88],
      envKey: [1.05, 0.98, 0.86],
      envFill: [0.65, 0.72, 0.88],
      envRim: [0.92, 0.85, 0.76]
    },
    {
      id: 'dark_luxury',
      name: 'Dark Luxury',
      kicker: 'Obsidian · Editorial',
      isDark: true,
      swatch: 'linear-gradient(135deg, #1E222D 0%, #101218 65%, #D4AF37 100%)',
      bgHex: 0x13161D,
      fogHex: 0x13161D,
      exposure: 0.92,
      hemiSky: 0xB8C4D8,
      hemiGround: 0x161922,
      hemiIntensity: 0.34,
      keyColor: 0xFFF5E6,
      keyIntensity: 1.02,
      fillColor: 0x8EA6CC,
      fillIntensity: 0.40,
      rimColor: 0xF2D399,
      rimIntensity: 0.70,
      plinthColor: 0x1C2029,
      plinthRimColor: 0xD4AF37,
      floorColor: 0x0E1016,
      shadowOpacity: 0.44,
      envBase: 0x12151C,
      envTop: [0.85, 0.82, 0.78],
      envKey: [1.15, 1.02, 0.85],
      envFill: [0.55, 0.65, 0.85],
      envRim: [1.15, 0.98, 0.74]
    },
    {
      id: 'soft_daylight',
      name: 'Soft Daylight',
      kicker: 'Cool Alabaster · Natural',
      isDark: false,
      swatch: 'linear-gradient(135deg, #F3F6FA 0%, #DDE5EE 65%, #747966 100%)',
      bgHex: 0xEEF2F6,
      fogHex: 0xEEF2F6,
      exposure: 0.90,
      hemiSky: 0xFFFFFF,
      hemiGround: 0xCDD6E0,
      hemiIntensity: 0.46,
      keyColor: 0xFFFDF8,
      keyIntensity: 0.88,
      fillColor: 0xDCE8F8,
      fillIntensity: 0.50,
      rimColor: 0xFFFFFF,
      rimIntensity: 0.44,
      plinthColor: 0xE6EBF0,
      plinthRimColor: 0x9CA3AF,
      floorColor: 0xE0E5EC,
      shadowOpacity: 0.18,
      envBase: 0x353D49,
      envTop: [1.0, 1.02, 1.05],
      envKey: [0.95, 0.96, 0.98],
      envFill: [0.78, 0.84, 0.94],
      envRim: [0.85, 0.88, 0.92]
    },
    {
      id: 'minimal_product',
      name: 'Minimal Product',
      kicker: 'Gallery Crisp · Catalog',
      isDark: false,
      swatch: 'linear-gradient(135deg, #FFFFFF 0%, #F1F5F9 65%, #0F172A 100%)',
      bgHex: 0xFAFAFA,
      fogHex: 0xFAFAFA,
      exposure: 0.88,
      hemiSky: 0xFFFFFF,
      hemiGround: 0xE5E7EB,
      hemiIntensity: 0.42,
      keyColor: 0xFFFFFF,
      keyIntensity: 0.92,
      fillColor: 0xE2E8F0,
      fillIntensity: 0.44,
      rimColor: 0xFFF8EC,
      rimIntensity: 0.44,
      plinthColor: 0xF3F4F6,
      plinthRimColor: 0xCBD5E1,
      floorColor: 0xF4F4F5,
      shadowOpacity: 0.18,
      envBase: 0x3A3D42,
      envTop: [0.95, 0.95, 0.95],
      envKey: [0.95, 0.95, 0.95],
      envFill: [0.72, 0.75, 0.80],
      envRim: [0.85, 0.85, 0.85]
    }
  ];

  function ignoreTree(obj) {
    if (!obj) return;
    obj.traverse(function (node) {
      node.userData = node.userData || {};
      node.userData.vayelleAssemblyIgnore = true;
    });
  }

  function Vayelle3DEnvironments() {
    this._scene = null;
    this._renderer = null;
    this._container = null;
    this._currentId = 'clean_atelier';
    this._envCache = {};
    this._lights = {};
    this._stageGroup = null;
    this._plinthTopMat = null;
    this._plinthRingMat = null;
    this._floorMat = null;
    this._shadowMat = null;
    this._onChange = null;
  }

  Vayelle3DEnvironments.prototype.getPresets = function () {
    return PRESETS.slice();
  };

  Vayelle3DEnvironments.prototype.getCurrentId = function () {
    return this._currentId;
  };

  Vayelle3DEnvironments.prototype.init = function (opts) {
    opts = opts || {};
    this._scene = opts.scene;
    this._renderer = opts.renderer;
    this._container = opts.container || null;
    this._onChange = opts.onChange || null;
    this._buildLighting();
    this._buildStage();
    this.setEnvironment(opts.initialPreset || 'clean_atelier', true);
    return this;
  };

  Vayelle3DEnvironments.prototype._buildLighting = function () {
    if (!this._scene || typeof THREE === 'undefined') return;
    var scene = this._scene;

    var hemi = new THREE.HemisphereLight(0xFDFBF7, 0xD8D4CB, 0.46);
    scene.add(hemi);

    var key = new THREE.DirectionalLight(0xFFF9F0, 1.15);
    key.position.set(4.5, 7.5, 5.0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 4;
    key.shadow.camera.near = 0.8;
    key.shadow.camera.far = 22.0;
    key.shadow.camera.left = -3.4;
    key.shadow.camera.right = 3.4;
    key.shadow.camera.top = 3.4;
    key.shadow.camera.bottom = -3.4;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    var fill = new THREE.DirectionalLight(0xCBD9F0, 0.56);
    fill.position.set(-4.5, 3.0, 2.5);
    scene.add(fill);

    var rim = new THREE.DirectionalLight(0xFFE7C6, 0.68);
    rim.position.set(-2.5, 4.5, -5.0);
    scene.add(rim);

    this._lights = { hemi: hemi, key: key, fill: fill, rim: rim };
  };

  Vayelle3DEnvironments.prototype._buildStage = function () {
    if (!this._scene || typeof THREE === 'undefined') return;
    var stage = new THREE.Group();
    stage.name = 'VAYELLE_DISPLAY_STAGE';

    this._floorMat = new THREE.MeshStandardMaterial({
      color: 0xE7E4DC,
      roughness: 0.94,
      metalness: 0.02,
      transparent: true,
      opacity: 0.0
    });
    var floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), this._floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.18;
    floor.visible = false;
    stage.add(floor);

    // Subtle directional shadow plane + real-time blurred contact shadow
    this._shadowMat = new THREE.ShadowMaterial({ opacity: 0.14, depthWrite: false });
    var shadowCatcher = new THREE.Mesh(new THREE.CircleGeometry(1.95, 48), this._shadowMat);
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = -0.055;
    shadowCatcher.receiveShadow = true;
    shadowCatcher.renderOrder = 0;
    stage.add(shadowCatcher);

    if (typeof global.Vayelle3DContactShadow === 'function') {
      this._contactShadow = new global.Vayelle3DContactShadow({
        opacity: 0.46,
        blur: 2.3,
        offsetY: 0.045,
        resolution: 256
      });
      ignoreTree(this._contactShadow.mesh);
      this._scene.add(this._contactShadow.mesh);
    }

    stage.position.y = -0.68;
    ignoreTree(stage);
    this._scene.add(stage);
    this._stageGroup = stage;
  };

  Vayelle3DEnvironments.prototype.snapStageToModel = function (group) {
    if (!group || !this._stageGroup || typeof THREE === 'undefined') return;
    group.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(group);
    if (box.isEmpty()) return;
    var size = box.getSize(new THREE.Vector3());
    var center = box.getCenter(new THREE.Vector3());
    var horizRadius = Math.max(1.15, Math.max(size.x, size.z) * 0.72);
    var scaleFactor = horizRadius / 1.52;
    this._stageGroup.scale.set(scaleFactor, 1, scaleFactor);
    this._stageGroup.position.set(center.x, box.min.y, center.z);
    if (this._contactShadow) {
      this._contactShadow.fitToObject(group, 0.045);
    }
  };

  Vayelle3DEnvironments.prototype._getEnvTexture = function (preset) {
    if (this._envCache[preset.id]) return this._envCache[preset.id];
    if (!this._renderer || typeof THREE.PMREMGenerator === 'undefined') return null;
    try {
      var pmrem = new THREE.PMREMGenerator(this._renderer);
      pmrem.compileEquirectangularShader();
      var envScene = new THREE.Scene();
      envScene.background = new THREE.Color(preset.envBase);

      var addPanel = function (w, h, pos, col) {
        var m = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(col[0], col[1], col[2]), side: THREE.DoubleSide })
        );
        m.position.set(pos[0], pos[1], pos[2]);
        m.lookAt(0, 0, 0);
        envScene.add(m);
      };

      addPanel(16, 16, [0, 9, 0], preset.envTop);
      addPanel(14, 8, [0, 2.0, 8.5], [1.75, 1.75, 1.75]);
      addPanel(10, 8, [8, 3.8, 5], preset.envKey);
      addPanel(10, 8, [-8, 2.5, 3], preset.envFill);
      addPanel(12, 5, [0, 4.5, -8], preset.envRim);

      var bounce = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 18),
        new THREE.MeshBasicMaterial({ color: preset.isDark ? new THREE.Color(0.24, 0.25, 0.28) : new THREE.Color(0.58, 0.58, 0.60), side: THREE.DoubleSide })
      );
      bounce.position.set(0, -5.5, 0);
      bounce.rotation.x = -Math.PI / 2;
      envScene.add(bounce);

      var rt = pmrem.fromScene(envScene, 0.04);
      pmrem.dispose();
      this._envCache[preset.id] = rt.texture;
      return rt.texture;
    } catch (err) {
      console.warn('[VAYELLE Environments] PMREM env build failed:', err);
      return null;
    }
  };

  Vayelle3DEnvironments.prototype.setEnvironment = function (presetId, silent) {
    var preset = PRESETS.find(function (p) { return p.id === presetId; }) || PRESETS[0];
    this._currentId = preset.id;

    if (this._scene) {
      this._scene.background = new THREE.Color(preset.bgHex);
      if (this._scene.fog) {
        this._scene.fog.color.setHex(preset.fogHex);
      } else {
        this._scene.fog = new THREE.Fog(preset.fogHex, 18, 48);
      }
      var envTex = this._getEnvTexture(preset);
      if (envTex) this._scene.environment = envTex;
    }

    if (this._renderer) {
      this._renderer.toneMappingExposure = preset.exposure;
    }

    if (this._lights.hemi) {
      this._lights.hemi.color.setHex(preset.hemiSky);
      this._lights.hemi.groundColor.setHex(preset.hemiGround);
      this._lights.hemi.intensity = preset.hemiIntensity;
    }
    if (this._lights.key) {
      this._lights.key.color.setHex(preset.keyColor);
      this._lights.key.intensity = preset.keyIntensity;
    }
    if (this._lights.fill) {
      this._lights.fill.color.setHex(preset.fillColor);
      this._lights.fill.intensity = preset.fillIntensity;
    }
    if (this._lights.rim) {
      this._lights.rim.color.setHex(preset.rimColor);
      this._lights.rim.intensity = preset.rimIntensity;
    }

    if (this._plinthTopMat) {
      this._plinthTopMat.color.setHex(preset.plinthColor);
      this._plinthTopMat.envMapIntensity = preset.isDark ? 0.45 : 0.85;
      this._plinthTopMat.needsUpdate = true;
    }
    if (this._plinthRingMat) {
      this._plinthRingMat.color.setHex(preset.plinthRimColor);
      this._plinthRingMat.needsUpdate = true;
    }
    if (this._floorMat) {
      this._floorMat.color.setHex(preset.floorColor);
      this._floorMat.envMapIntensity = preset.isDark ? 0.12 : 0.90;
      this._floorMat.needsUpdate = true;
    }
    if (this._shadowMat) {
      this._shadowMat.opacity = Math.min(0.24, (preset.shadowOpacity || 0.20) * 0.7);
      this._shadowMat.needsUpdate = true;
    }

    if (this._container) {
      this._container.classList.toggle('is-dark-studio', Boolean(preset.isDark));
      this._container.setAttribute('data-env', preset.id);
    }

    if (!silent && typeof this._onChange === 'function') {
      this._onChange(preset);
    }
    return preset;
  };

  Vayelle3DEnvironments.prototype.updateCameraElevation = function (cameraY, targetY) {
    var ty = (typeof targetY === 'number') ? targetY : 0;
    var floorY = (this._contactShadow && this._contactShadow.mesh)
      ? this._contactShadow.mesh.position.y
      : (this._stageGroup ? (this._stageGroup.position.y - 0.055) : (ty - 0.6));
    var showFloor = Number(cameraY) >= (floorY - 0.01);
    if (this._stageGroup) this._stageGroup.visible = showFloor;
    if (this._contactShadow && this._contactShadow.mesh) {
      this._contactShadow.mesh.visible = showFloor;
    }
  };

  Vayelle3DEnvironments.prototype.updateContactShadow = function (renderer, scene) {
    if (this._contactShadow) {
      this._contactShadow.update(renderer, scene);
    }
  };

  Vayelle3DEnvironments.prototype.markContactShadowDirty = function () {
    if (this._contactShadow) {
      this._contactShadow.markDirty();
    }
  };

  global.Vayelle3DEnvironments = new Vayelle3DEnvironments();
})(window);
