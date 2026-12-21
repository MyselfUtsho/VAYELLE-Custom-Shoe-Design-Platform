/**
 * VAYELLE — Real-Time Soft Contact Shadow (Three.js r128 compatible)
 *
 * Projects a blurred orthographic silhouette of the 3D shoe onto a single-sided
 * horizontal plane directly beneath the sole, inspired by GenWear's ContactShadows.
 * Uses a dirty-flag + transform check so offscreen GPU passes only run when the
 * model loads, changes, moves, or rotates (zero cost during idle camera orbiting).
 */
/* global THREE */
(function (global) {
  'use strict';

  var BLUR_VERT = [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');

  var BLUR_FRAG = [
    'uniform sampler2D tDiffuse;',
    'uniform vec2 uStep;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec4 sum = vec4(0.0);',
    '  sum += texture2D(tDiffuse, vUv - 4.0 * uStep) * 0.051;',
    '  sum += texture2D(tDiffuse, vUv - 3.0 * uStep) * 0.0918;',
    '  sum += texture2D(tDiffuse, vUv - 2.0 * uStep) * 0.12245;',
    '  sum += texture2D(tDiffuse, vUv - 1.0 * uStep) * 0.1531;',
    '  sum += texture2D(tDiffuse, vUv) * 0.1633;',
    '  sum += texture2D(tDiffuse, vUv + 1.0 * uStep) * 0.1531;',
    '  sum += texture2D(tDiffuse, vUv + 2.0 * uStep) * 0.12245;',
    '  sum += texture2D(tDiffuse, vUv + 3.0 * uStep) * 0.0918;',
    '  sum += texture2D(tDiffuse, vUv + 4.0 * uStep) * 0.051;',
    '  gl_FragColor = sum;',
    '}'
  ].join('\n');

  var DEPTH_VERT = [
    'void main() {',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');

  var DEPTH_FRAG = [
    'uniform vec3 uColor;',
    'uniform float uOpacity;',
    'void main() {',
    '  float falloff = clamp(1.0 - gl_FragCoord.z, 0.0, 1.0);',
    '  gl_FragColor = vec4(uColor, uOpacity * falloff);',
    '}'
  ].join('\n');

  function Vayelle3DContactShadow(opts) {
    opts = opts || {};
    this._resolution = opts.resolution || 256;
    this._blur = (typeof opts.blur === 'number') ? opts.blur : 2.2;
    this._opacity = (typeof opts.opacity === 'number') ? opts.opacity : 0.48;
    this._far = (typeof opts.far === 'number') ? opts.far : 2.6;
    this._color = new THREE.Color(opts.color || 0x0f172a);
    this._planeSize = opts.size || 3.2;
    this._offsetY = (typeof opts.offsetY === 'number') ? opts.offsetY : 0.04;

    this._dirty = true;
    this._targetObject = null;
    this._lastSignature = '';

    var rtOpts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat
    };
    this._rt = new THREE.WebGLRenderTarget(this._resolution, this._resolution, rtOpts);
    this._rtBlur = new THREE.WebGLRenderTarget(this._resolution, this._resolution, rtOpts);

    // Orthographic camera looking upward (+Y) from the shadow plane
    var half = this._planeSize * 0.5;
    this._shadowCamera = new THREE.OrthographicCamera(-half, half, half, -half, 0.001, this._far);
    this._shadowCamera.rotation.x = Math.PI / 2;

    this._depthMat = new THREE.ShaderMaterial({
      vertexShader: DEPTH_VERT,
      fragmentShader: DEPTH_FRAG,
      uniforms: {
        uColor: { value: this._color },
        uOpacity: { value: 1.0 }
      },
      transparent: true,
      depthTest: true,
      depthWrite: true
    });

    this._blurScene = new THREE.Scene();
    this._blurCamera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1);
    this._blurMat = new THREE.ShaderMaterial({
      vertexShader: BLUR_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uStep: { value: new THREE.Vector2(0, 0) }
      },
      depthTest: false,
      depthWrite: false
    });
    this._blurQuad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this._blurMat);
    this._blurScene.add(this._blurQuad);

    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(this._planeSize, this._planeSize),
      new THREE.MeshBasicMaterial({
        map: this._rt.texture,
        transparent: true,
        opacity: this._opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        side: THREE.FrontSide
      })
    );
    this.mesh.name = 'VAYELLE_DYNAMIC_CONTACT_SHADOW';
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.renderOrder = 1;
    this.mesh.userData.vayelleIgnoreRaycast = true;
    this.mesh.userData.vayelleIgnore = true;
  }

  Vayelle3DContactShadow.prototype.setTargetObject = function (obj) {
    this._targetObject = obj || null;
    this._dirty = true;
  };

  Vayelle3DContactShadow.prototype.markDirty = function () {
    this._dirty = true;
  };

  Vayelle3DContactShadow.prototype.fitToObject = function (obj, customOffsetY) {
    if (!obj || typeof THREE === 'undefined') return;
    this._targetObject = obj;
    obj.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;

    var size = box.getSize(new THREE.Vector3());
    var center = box.getCenter(new THREE.Vector3());
    var span = Math.max(size.x, size.z, 0.8) * 1.65;
    var half = span * 0.5;
    var offY = (typeof customOffsetY === 'number') ? customOffsetY : this._offsetY;

    this.mesh.position.set(center.x, box.min.y - offY, center.z);
    this.mesh.scale.set(span / this._planeSize, span / this._planeSize, 1);

    this._shadowCamera.left = -half;
    this._shadowCamera.right = half;
    this._shadowCamera.top = half;
    this._shadowCamera.bottom = -half;
    this._shadowCamera.near = 0.001;
    this._shadowCamera.far = Math.max(this._far, size.y + offY + 0.5);
    this._shadowCamera.position.set(center.x, box.min.y - offY, center.z);
    this._shadowCamera.updateProjectionMatrix();
    this._shadowCamera.updateMatrixWorld(true);

    this._dirty = true;
  };

  Vayelle3DContactShadow.prototype._computeSignature = function () {
    if (!this._targetObject) return '';
    this._targetObject.updateMatrixWorld(true);
    var m = this._targetObject.matrixWorld.elements;
    return [
      m[0].toFixed(3), m[1].toFixed(3), m[2].toFixed(3),
      m[4].toFixed(3), m[5].toFixed(3), m[6].toFixed(3),
      m[8].toFixed(3), m[9].toFixed(3), m[10].toFixed(3),
      m[12].toFixed(3), m[13].toFixed(3), m[14].toFixed(3),
      this._targetObject.children.length
    ].join(',');
  };

  Vayelle3DContactShadow.prototype.update = function (renderer, scene) {
    if (!renderer || !scene || !this._targetObject) return;
    if (!this.mesh.visible) return;

    var sig = this._computeSignature();
    if (!this._dirty && sig === this._lastSignature) return;
    this._lastSignature = sig;
    this._dirty = false;

    var prevTarget = renderer.getRenderTarget();
    var prevOverride = scene.overrideMaterial;
    var prevBg = scene.background;
    var prevFog = scene.fog;
    var prevShadowAuto = renderer.shadowMap.autoUpdate;
    var prevClearAlpha = renderer.getClearAlpha();
    var prevClearColor = new THREE.Color();
    renderer.getClearColor(prevClearColor);

    var hidden = [];
    var targetObj = this._targetObject;
    scene.children.forEach(function (child) {
      if (child !== targetObj && child.visible) {
        hidden.push(child);
        child.visible = false;
      }
    });

    try {
      renderer.shadowMap.autoUpdate = false;
      scene.background = null;
      scene.fog = null;
      scene.overrideMaterial = this._depthMat;

      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(this._rt);
      renderer.clear();
      renderer.render(scene, this._shadowCamera);

      scene.overrideMaterial = null;
      var step = (this._blur * 0.6) / this._resolution;

      // Horizontal blur: rt -> rtBlur
      this._blurMat.uniforms.tDiffuse.value = this._rt.texture;
      this._blurMat.uniforms.uStep.value.set(step, 0);
      renderer.setRenderTarget(this._rtBlur);
      renderer.clear();
      renderer.render(this._blurScene, this._blurCamera);

      // Vertical blur: rtBlur -> rt
      this._blurMat.uniforms.tDiffuse.value = this._rtBlur.texture;
      this._blurMat.uniforms.uStep.value.set(0, step);
      renderer.setRenderTarget(this._rt);
      renderer.clear();
      renderer.render(this._blurScene, this._blurCamera);
    } finally {
      hidden.forEach(function (child) { child.visible = true; });
      scene.overrideMaterial = prevOverride;
      scene.background = prevBg;
      scene.fog = prevFog;
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.setClearColor(prevClearColor, prevClearAlpha);
      renderer.setRenderTarget(prevTarget);
    }
  };

  Vayelle3DContactShadow.prototype.dispose = function () {
    if (this._rt) this._rt.dispose();
    if (this._rtBlur) this._rtBlur.dispose();
    if (this._depthMat) this._depthMat.dispose();
    if (this._blurMat) this._blurMat.dispose();
    if (this._blurQuad && this._blurQuad.geometry) this._blurQuad.geometry.dispose();
    if (this.mesh) {
      if (this.mesh.geometry) this.mesh.geometry.dispose();
      if (this.mesh.material) this.mesh.material.dispose();
    }
  };

  global.Vayelle3DContactShadow = Vayelle3DContactShadow;
})(window);
