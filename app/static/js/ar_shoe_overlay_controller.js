/**
 * VAYELLE Phase 2B — Isolated 3D Shoe Overlay & Synthetic Anchor Simulation Controller
 *
 * Bridges either:
 *   1. Real/recorded tracker anchors via `vayelle:ar-anchors` CustomEvent, OR
 *   2. Built-in Synthetic Anchor Simulation Mode (clearly labeled as NOT real foot tracking)
 * into `VayelleArShoeRenderer`.
 */
/* global VayelleArShoeRenderer, vayelleListArShoes */
(function (global) {
  'use strict';

  var _renderer = null;
  var _simActive = false;
  var _simAnimating = false;
  var _simAnimRaf = null;
  var _simStartMs = 0;
  var _overlayEnabled = true;

  var el = {};

  function _q(id) {
    return document.getElementById(id);
  }

  function _setShoeStatus(msg, isError) {
    if (!el.shoeStatus) return;
    el.shoeStatus.textContent = msg;
    el.shoeStatus.classList.toggle('is-error', Boolean(isError));
  }

  function _refreshStatsText() {
    if (!el.statsText || !_renderer) return;
    var s = _renderer.getStats();
    el.statsText.textContent =
      'Loaded: ' + (s.loadedShoeId || 'none') +
      ' | Loads: ' + s.loadCount +
      ' | Disposed: ' + s.disposedModels +
      ' | L: ' + (s.leftVisible ? 'ON' : 'OFF') +
      ' | R: ' + (s.rightVisible ? 'ON' : 'OFF');
  }

  function _buildSimAnchorFrame(tSec) {
    var baseLx = parseFloat(el.leftX ? el.leftX.value : '0.36');
    var baseLy = parseFloat(el.leftY ? el.leftY.value : '0.62');
    var baseLRot = parseFloat(el.leftRot ? el.leftRot.value : '-90');

    var baseRx = parseFloat(el.rightX ? el.rightX.value : '0.64');
    var baseRy = parseFloat(el.rightY ? el.rightY.value : '0.62');
    var baseRRot = parseFloat(el.rightRot ? el.rightRot.value : '-90');

    var size = parseFloat(el.footSize ? el.footSize.value : '0.24');
    var pitchDeg = parseFloat(el.camPitch ? el.camPitch.value : '0');

    if (_simAnimating) {
      // Independent stepping & pivot motion for Left vs Right foot
      baseLx += Math.sin(tSec * 1.4) * 0.04;
      baseLy += Math.cos(tSec * 2.1) * 0.05;
      baseLRot += Math.sin(tSec * 1.8) * 18;

      baseRx += Math.cos(tSec * 1.3) * 0.04;
      baseRy += Math.sin(tSec * 2.1) * 0.05;
      baseRRot += Math.cos(tSec * 1.6) * 18;
    }

    function makeEndpoints(cx, cy, deg) {
      // 0 deg = right, -90 deg = screen-up (toes pointing away in first-person top-down POV)
      var rad = (deg * Math.PI) / 180;
      var half = size * 0.5;
      var dx = Math.cos(rad) * half;
      var dy = Math.sin(rad) * half;
      return {
        heel: { x: cx - dx, y: cy - dy },
        toe: { x: cx + dx, y: cy + dy },
        ankle: { x: cx - dx * 0.85, y: cy - dy * 0.85 },
        confidence: 1.0,
        visible: true
      };
    }

    var cw = (el.canvas && el.canvas.width) || (el.stage && el.stage.clientWidth) || 640;
    var ch = (el.canvas && el.canvas.height) || (el.stage && el.stage.clientHeight) || 480;

    return {
      timestamp: performance.now(),
      cameraPitchRad: (pitchDeg * Math.PI) / 180,
      viewportRect: { offsetX: 0, offsetY: 0, drawW: cw, drawH: ch, canvasW: cw, canvasH: ch },
      left: Object.assign({ side: 'left' }, makeEndpoints(baseLx, baseLy, baseLRot)),
      right: Object.assign({ side: 'right' }, makeEndpoints(baseRx, baseRy, baseRRot))
    };
  }

  function _pushSimFrame() {
    if (!_renderer || !_simActive) return;
    var tSec = (performance.now() - _simStartMs) / 1000;
    _renderer.updateAnchors(_buildSimAnchorFrame(tSec));
    _refreshStatsText();
  }

  function _simLoop() {
    if (!_simActive || !_simAnimating) {
      _simAnimRaf = null;
      return;
    }
    _pushSimFrame();
    _simAnimRaf = requestAnimationFrame(_simLoop);
  }

  function _setSimActive(active) {
    _simActive = Boolean(active);
    if (el.simBanner) el.simBanner.hidden = !_simActive;
    if (el.btnToggleSim) {
      el.btnToggleSim.textContent = _simActive ? 'Disable Synthetic Anchors' : 'Enable Synthetic Anchors';
      el.btnToggleSim.classList.toggle('is-active', _simActive);
      el.btnToggleSim.setAttribute('aria-pressed', String(_simActive));
    }
    if (el.idleOverlay && _simActive) {
      el.idleOverlay.hidden = true;
    } else if (el.idleOverlay && !_simActive && el.sourceBadge && el.sourceBadge.textContent === 'IDLE') {
      el.idleOverlay.hidden = false;
    }

    if (!_simActive) {
      _simAnimating = false;
      if (_simAnimRaf !== null) {
        cancelAnimationFrame(_simAnimRaf);
        _simAnimRaf = null;
      }
      if (el.btnSimAnim) {
        el.btnSimAnim.textContent = 'Animate Motion: OFF';
        el.btnSimAnim.setAttribute('aria-pressed', 'false');
      }
      if (_renderer) {
        _renderer.updateAnchors({
          timestamp: performance.now(),
          left: { side: 'left', visible: false, confidence: 0 },
          right: { side: 'right', visible: false, confidence: 0 }
        });
      }
      _refreshStatsText();
      return;
    }

    _simStartMs = performance.now();
    _pushSimFrame();
  }

  function _loadSelectedShoe(shoeId) {
    if (!_renderer || !shoeId) return;
    _setShoeStatus('Loading 3D model…', false);
    _renderer.loadShoe(shoeId).then(function (profile) {
      if (!profile) return;
      _setShoeStatus('Ready: ' + profile.displayName + ' (native ' + profile.nativeFoot + ')', false);
      if (_simActive) _pushSimFrame();
      _refreshStatsText();
    }).catch(function (err) {
      _setShoeStatus('Model error: ' + (err && err.message ? err.message : 'failed'), true);
      _refreshStatsText();
    });
  }

  function _populateShoeSelect() {
    if (!el.shoeSelect || typeof vayelleListArShoes !== 'function') return;
    var list = vayelleListArShoes(false);
    el.shoeSelect.innerHTML = '';
    list.forEach(function (item) {
      var opt = document.createElement('option');
      opt.value = item.shoeId;
      opt.textContent = item.displayName;
      el.shoeSelect.appendChild(opt);
    });
  }

  function _applyCleanViewState() {
    if (!el.landmarkCanvas || !el.chkCleanView) return;
    el.landmarkCanvas.style.opacity = el.chkCleanView.checked ? '0' : '1';
  }

  function init() {
    el.stage = _q('arStage');
    el.canvas = _q('ar3dCanvas');
    el.landmarkCanvas = _q('arOverlay');
    el.idleOverlay = _q('arIdleOverlay');
    el.sourceBadge = _q('arSourceBadge');
    el.shoeSelect = _q('selArShoe');
    el.chkOverlay = _q('chkAr3dEnabled');
    el.chkCleanView = _q('chkCleanView');
    el.shoeStatus = _q('ar3dStatusText');
    el.statsText = _q('simRendererStats');
    el.simBanner = _q('arSimAnchorBanner');
    el.btnToggleSim = _q('btnToggleSimAnchors');
    el.btnSimAnim = _q('btnSimAnimate');

    el.leftX = _q('simLeftX');
    el.leftY = _q('simLeftY');
    el.leftRot = _q('simLeftRot');
    el.rightX = _q('simRightX');
    el.rightY = _q('simRightY');
    el.rightRot = _q('simRightRot');
    el.footSize = _q('simFootSize');
    el.camPitch = _q('simCameraPitch');

    if (!el.canvas || typeof VayelleArShoeRenderer !== 'function') return;

    _populateShoeSelect();
    _renderer = new VayelleArShoeRenderer(el.canvas, el.stage);

    if (el.shoeSelect && el.shoeSelect.value) {
      _loadSelectedShoe(el.shoeSelect.value);
    }

    if (el.shoeSelect) {
      el.shoeSelect.addEventListener('change', function () {
        _loadSelectedShoe(el.shoeSelect.value);
      });
    }

    if (el.chkOverlay) {
      el.chkOverlay.addEventListener('change', function () {
        _overlayEnabled = Boolean(el.chkOverlay.checked);
        _renderer.setEnabled(_overlayEnabled);
        _refreshStatsText();
      });
    }

    if (el.chkCleanView) {
      el.chkCleanView.addEventListener('change', _applyCleanViewState);
      _applyCleanViewState();
    }

    if (el.btnToggleSim) {
      el.btnToggleSim.addEventListener('click', function () {
        _setSimActive(!_simActive);
      });
    }

    if (el.btnSimAnim) {
      el.btnSimAnim.addEventListener('click', function () {
        if (!_simActive) _setSimActive(true);
        _simAnimating = !_simAnimating;
        el.btnSimAnim.textContent = _simAnimating ? 'Animate Motion: ON' : 'Animate Motion: OFF';
        el.btnSimAnim.setAttribute('aria-pressed', String(_simAnimating));
        if (_simAnimating) {
          _simStartMs = performance.now();
          _simLoop();
        }
      });
    }

    [el.leftX, el.leftY, el.leftRot, el.rightX, el.rightY, el.rightRot, el.footSize, el.camPitch].forEach(function (inp) {
      if (!inp) return;
      inp.addEventListener('input', function () {
        if (_simActive) _pushSimFrame();
      });
    });

    // Listen for decoupled real/recorded tracker anchors (ignored when Synthetic Simulation is active)
    global.addEventListener('vayelle:ar-anchors', function (evt) {
      if (_simActive || !_renderer || !evt || !evt.detail) return;
      _renderer.updateAnchors(evt.detail);
      _refreshStatsText();
    });

    var cleanup = function () {
      if (_simAnimRaf !== null) {
        cancelAnimationFrame(_simAnimRaf);
        _simAnimRaf = null;
      }
      if (_renderer) {
        _renderer.dispose();
        _renderer = null;
      }
    };
    global.addEventListener('pagehide', cleanup);
    global.addEventListener('beforeunload', cleanup);

    global.VayelleArOverlayController = {
      getRenderer: function () { return _renderer; },
      setSimulationActive: _setSimActive,
      loadShoe: _loadSelectedShoe
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
