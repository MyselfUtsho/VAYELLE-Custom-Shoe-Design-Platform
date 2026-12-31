/**
 * VAYELLE — Full Custom HSV / HEX / RGB Interactive Color Picker
 * Restores unrestricted custom color selection for Design Studio components
 * while supporting optional quick swatches and bidirectional component sync.
 */
(function (global) {
  'use strict';

  var DEFAULT_QUICK_SWATCHES = ['#F0EEE9', '#FFFFFF', '#242321', '#747966', '#D4B996', '#C96337', '#1E3A5F'];

  function normalizeHex(val) {
    if (typeof val !== 'string') return null;
    var s = val.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(s)) {
      s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    }
    if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
    return '#' + s.toUpperCase();
  }

  function hexToRgb(hex) {
    var norm = normalizeHex(hex) || '#C96337';
    var n = parseInt(norm.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHex(r, g, b) {
    var clamp = function (v) { return Math.max(0, Math.min(255, Math.round(Number(v) || 0))); };
    var toHex = function (v) { return clamp(v).toString(16).padStart(2, '0').toUpperCase(); };
    return '#' + toHex(r) + toHex(g) + toHex(b);
  }

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var d = max - min;
    var h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    var s = max === 0 ? 0 : (d / max) * 100;
    var v = max * 100;
    return { h: h, s: s, v: v };
  }

  function hsvToRgb(h, s, v) {
    h = ((Number(h) % 360) + 360) % 360;
    s = Math.max(0, Math.min(100, Number(s))) / 100;
    v = Math.max(0, Math.min(100, Number(v))) / 100;
    var c = v * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = v - c;
    var rp = 0, gp = 0, bp = 0;
    if (h < 60) { rp = c; gp = x; }
    else if (h < 120) { rp = x; gp = c; }
    else if (h < 180) { gp = c; bp = x; }
    else if (h < 240) { gp = x; bp = c; }
    else if (h < 300) { rp = x; bp = c; }
    else { rp = c; bp = x; }
    return {
      r: Math.round((rp + m) * 255),
      g: Math.round((gp + m) * 255),
      b: Math.round((bp + m) * 255)
    };
  }

  function PickerInstance(container, options) {
    this.container = container;
    this.options = options || {};
    this.components = []; // [{ key, label, color }]
    this.colors = {};
    this.gradients = {};
    this.colorMode = 'solid';
    this.activeGradStop = 0;
    this.userPickedStops = false;
    this.activeKey = '';
    this.hsv = { h: 18, s: 73, v: 79 };
    this.quickSwatches = DEFAULT_QUICK_SWATCHES.slice();
    this._built = false;
    this._draggingSV = false;
    this._onChange = typeof this.options.onChange === 'function' ? this.options.onChange : function () {};
  }

  PickerInstance.prototype._buildDOM = function () {
    if (this._built || !this.container) return;
    this._built = true;

    this.container.innerHTML = [
      '<div class="vy-cp-root">',
      '  <div class="vy-cp-parts" role="tablist" aria-label="Select shoe component to color"></div>',
      '  <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:3px;border-radius:9px;background:#E4E0D8;margin-bottom:8px;">',
      '    <button type="button" class="vy-cp-mode-btn active" data-cp-mode="solid" style="border:none;border-radius:7px;padding:5px 8px;font-size:0.72rem;font-weight:700;cursor:pointer;background:#242321;color:#FAF8F4;">Solid Color</button>',
      '    <button type="button" class="vy-cp-mode-btn" data-cp-mode="gradient" style="border:none;border-radius:7px;padding:5px 8px;font-size:0.72rem;font-weight:700;cursor:pointer;background:transparent;color:#4F4B45;">Gradient</button>',
      '  </div>',
      '  <div class="vy-cp-grad-panel" style="display:none;flex-direction:column;gap:6px;margin-bottom:8px;">',
      '    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">',
      '      <button type="button" class="vy-cp-gstop active" data-cp-stop="0" style="display:flex;align-items:center;gap:6px;padding:5px 8px;border-radius:8px;border:1.5px solid #242321;background:#FFF;font-size:0.7rem;font-weight:700;cursor:pointer;"><span class="vy-cp-gdot-0" style="width:13px;height:13px;border-radius:50%;background:#C96337;border:1px solid rgba(0,0,0,.2);"></span><span>Color 1</span></button>',
      '      <button type="button" class="vy-cp-gstop" data-cp-stop="1" style="display:flex;align-items:center;gap:6px;padding:5px 8px;border-radius:8px;border:1px solid #D2CCC1;background:#FFF;font-size:0.7rem;font-weight:700;cursor:pointer;"><span class="vy-cp-gdot-1" style="width:13px;height:13px;border-radius:50%;background:#1D4ED8;border:1px solid rgba(0,0,0,.2);"></span><span>Color 2</span></button>',
      '    </div>',
      '    <div class="vy-cp-gbar" style="height:10px;border-radius:999px;border:1px solid #D2CCC1;background:linear-gradient(90deg,#C96337,#1D4ED8);"></div>',
      '  </div>',
      '  <div class="vy-cp-sv" role="slider" aria-label="Color saturation and brightness" tabindex="0">',
      '    <div class="vy-cp-sv-white"></div>',
      '    <div class="vy-cp-sv-black"></div>',
      '    <div class="vy-cp-sv-cursor"></div>',
      '  </div>',
      '  <div class="vy-cp-hue-row">',
      '    <div class="vy-cp-preview-wrap" title="Native OS color picker">',
      '      <span class="vy-cp-preview-dot"></span>',
      '      <input type="color" class="vy-cp-native" aria-label="Open system color picker">',
      '    </div>',
      '    <input type="range" class="vy-cp-hue" min="0" max="359" step="1" aria-label="Hue spectrum">',
      '  </div>',
      '  <div class="vy-cp-fields">',
      '    <label class="vy-cp-hex-wrap"><span>HEX</span><input type="text" class="vy-cp-hex" maxlength="7" placeholder="#C96337" spellcheck="false" autocomplete="off" aria-label="HEX color code"></label>',
      '    <label class="vy-cp-rgb-wrap"><span>R</span><input type="number" class="vy-cp-r" min="0" max="255" aria-label="Red channel"></label>',
      '    <label class="vy-cp-rgb-wrap"><span>G</span><input type="number" class="vy-cp-g" min="0" max="255" aria-label="Green channel"></label>',
      '    <label class="vy-cp-rgb-wrap"><span>B</span><input type="number" class="vy-cp-b" min="0" max="255" aria-label="Blue channel"></label>',
      '  </div>',
      '  <div class="vy-cp-swatches-bar">',
      '    <span class="vy-cp-swatches-lbl">Quick Presets</span>',
      '    <div class="vy-cp-swatches"></div>',
      '  </div>',
      '</div>'
    ].join('\n');

    this.els = {
      parts: this.container.querySelector('.vy-cp-parts'),
      sv: this.container.querySelector('.vy-cp-sv'),
      cursor: this.container.querySelector('.vy-cp-sv-cursor'),
      hue: this.container.querySelector('.vy-cp-hue'),
      preview: this.container.querySelector('.vy-cp-preview-dot'),
      nativeInp: this.container.querySelector('.vy-cp-native'),
      hexInp: this.container.querySelector('.vy-cp-hex'),
      rInp: this.container.querySelector('.vy-cp-r'),
      gInp: this.container.querySelector('.vy-cp-g'),
      bInp: this.container.querySelector('.vy-cp-b'),
      swatches: this.container.querySelector('.vy-cp-swatches'),
      gradPanel: this.container.querySelector('.vy-cp-grad-panel'),
      gradBar: this.container.querySelector('.vy-cp-gbar'),
      gDot0: this.container.querySelector('.vy-cp-gdot-0'),
      gDot1: this.container.querySelector('.vy-cp-gdot-1')
    };

    this._bindEvents();
  };

  PickerInstance.prototype._bindEvents = function () {
    var self = this;

    var handleSVPointer = function (clientX, clientY) {
      var rect = self.els.sv.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * 100;
      var v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height)) * 100;
      self.hsv.s = s;
      self.hsv.v = v;
      self._commitFromHsv(true);
    };

    this.container.querySelectorAll('.vy-cp-mode-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-cp-mode') === 'gradient' ? 'gradient' : 'solid';
        self.colorMode = mode;
        self.userPickedStops = false;
        self.container.querySelectorAll('.vy-cp-mode-btn').forEach(function (b) {
          var active = b.getAttribute('data-cp-mode') === mode;
          b.classList.toggle('active', active);
          b.style.background = active ? '#242321' : 'transparent';
          b.style.color = active ? '#FAF8F4' : '#4F4B45';
        });
        if (self.els.gradPanel) self.els.gradPanel.style.display = mode === 'gradient' ? 'flex' : 'none';
        if (self.activeKey) {
          if (mode === 'gradient' && !self.gradients[self.activeKey]) {
            self.gradients[self.activeKey] = { colorA: self.colors[self.activeKey] || '#C96337', colorB: '#1D4ED8' };
          }
          self._syncGradVisuals();
          var g = self.gradients[self.activeKey];
          var curHex = mode === 'gradient' ? g[self.activeGradStop === 1 ? 'colorB' : 'colorA'] : (self.colors[self.activeKey] || '#C96337');
          self._setHexInternal(curHex, false, false, false);
          if (mode === 'gradient') {
            self._onChange(self.activeKey, curHex, { mode: 'gradient', colorA: g.colorA, colorB: g.colorB });
          } else {
            delete self.gradients[self.activeKey];
            self._onChange(self.activeKey, curHex, { mode: 'solid' });
          }
        }
      });
    });

    this.container.querySelectorAll('.vy-cp-gstop').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-cp-stop')) === 1 ? 1 : 0;
        self.activeGradStop = idx;
        self.userPickedStops = true;
        self.container.querySelectorAll('.vy-cp-gstop').forEach(function (b) {
          var active = Number(b.getAttribute('data-cp-stop')) === idx;
          b.style.border = active ? '1.5px solid #242321' : '1px solid #D2CCC1';
        });
        if (self.activeKey && self.gradients[self.activeKey]) {
          var c = idx === 1 ? self.gradients[self.activeKey].colorB : self.gradients[self.activeKey].colorA;
          self._setHexInternal(c, false, false, false);
        }
      });
    });

    this.els.sv.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      self._draggingSV = true;
      if (self.els.sv.setPointerCapture) {
        try { self.els.sv.setPointerCapture(e.pointerId); } catch (err) {}
      }
      handleSVPointer(e.clientX, e.clientY);
    });
    this.els.sv.addEventListener('pointermove', function (e) {
      if (!self._draggingSV) return;
      handleSVPointer(e.clientX, e.clientY);
    });
    var endSV = function () { self._draggingSV = false; };
    this.els.sv.addEventListener('pointerup', endSV);
    this.els.sv.addEventListener('pointercancel', endSV);

    this.els.sv.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 8 : 3;
      if (e.key === 'ArrowRight') { self.hsv.s = Math.min(100, self.hsv.s + step); self._commitFromHsv(true); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { self.hsv.s = Math.max(0, self.hsv.s - step); self._commitFromHsv(true); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { self.hsv.v = Math.min(100, self.hsv.v + step); self._commitFromHsv(true); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { self.hsv.v = Math.max(0, self.hsv.v - step); self._commitFromHsv(true); e.preventDefault(); }
    });

    this.els.hue.addEventListener('input', function () {
      self.hsv.h = Number(self.els.hue.value) || 0;
      self._commitFromHsv(true);
    });

    this.els.nativeInp.addEventListener('input', function () {
      var norm = normalizeHex(self.els.nativeInp.value);
      if (norm) self._setHexInternal(norm, true);
    });

    this.els.hexInp.addEventListener('input', function () {
      var norm = normalizeHex(self.els.hexInp.value);
      if (norm) {
        self.els.hexInp.classList.remove('is-invalid');
        self._setHexInternal(norm, true, true);
      } else {
        self.els.hexInp.classList.add('is-invalid');
      }
    });
    this.els.hexInp.addEventListener('blur', function () {
      var norm = normalizeHex(self.els.hexInp.value);
      if (norm) {
        self.els.hexInp.classList.remove('is-invalid');
        self._setHexInternal(norm, true);
      } else {
        self.els.hexInp.classList.remove('is-invalid');
        self.els.hexInp.value = self.colors[self.activeKey] || '#FFFFFF';
      }
    });

    var commitRgbInputs = function () {
      var r = Math.max(0, Math.min(255, parseInt(self.els.rInp.value, 10) || 0));
      var g = Math.max(0, Math.min(255, parseInt(self.els.gInp.value, 10) || 0));
      var b = Math.max(0, Math.min(255, parseInt(self.els.bInp.value, 10) || 0));
      self._setHexInternal(rgbToHex(r, g, b), true, false, true);
    };
    [this.els.rInp, this.els.gInp, this.els.bInp].forEach(function (inp) {
      inp.addEventListener('input', commitRgbInputs);
      inp.addEventListener('change', function () {
        var r = Math.max(0, Math.min(255, parseInt(self.els.rInp.value, 10) || 0));
        var g = Math.max(0, Math.min(255, parseInt(self.els.gInp.value, 10) || 0));
        var b = Math.max(0, Math.min(255, parseInt(self.els.bInp.value, 10) || 0));
        self._setHexInternal(rgbToHex(r, g, b), true);
      });
    });
  };

  PickerInstance.prototype._emitColorChange = function (norm) {
    if (!this.activeKey) return;
    if (this.colorMode === 'gradient') {
      if (!this.gradients[this.activeKey]) {
        this.gradients[this.activeKey] = { colorA: this.colors[this.activeKey] || norm, colorB: shiftHexShade(norm, -0.45) };
      }
      if (!this.userPickedStops) {
        this.gradients[this.activeKey].colorA = shiftHexShade(norm, 0.22);
        this.gradients[this.activeKey].colorB = shiftHexShade(norm, -0.48);
      } else {
        if (this.activeGradStop === 1) this.gradients[this.activeKey].colorB = norm;
        else this.gradients[this.activeKey].colorA = norm;
      }
      this.colors[this.activeKey] = this.gradients[this.activeKey].colorA;
      this._syncGradVisuals();
      this._updatePartDot(this.activeKey, this.gradients[this.activeKey].colorA);
      this._onChange(this.activeKey, norm, {
        mode: 'gradient',
        colorA: this.gradients[this.activeKey].colorA,
        colorB: this.gradients[this.activeKey].colorB
      });
    } else {
      delete this.gradients[this.activeKey];
      this.colors[this.activeKey] = norm;
      this._updatePartDot(this.activeKey, norm);
      this._onChange(this.activeKey, norm, { mode: 'solid' });
    }
  };

  PickerInstance.prototype._commitFromHsv = function (emit) {
    var rgb = hsvToRgb(this.hsv.h, this.hsv.s, this.hsv.v);
    var hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    this._updateVisuals(hex, rgb, false, false);
    if (emit && this.activeKey) {
      this._emitColorChange(hex);
    }
  };

  function shiftHexShade(hex, factor) {
    var rgb = hexToRgb(hex);
    var mix = function (c) {
      if (factor >= 0) return Math.round(c + (255 - c) * factor);
      return Math.round(c * (1 + factor));
    };
    return rgbToHex(mix(rgb.r), mix(rgb.g), mix(rgb.b));
  }

  PickerInstance.prototype._setHexInternal = function (hex, emit, preserveHexText, preserveRgbText) {
    var norm = normalizeHex(hex);
    if (!norm) return;
    var rgb = hexToRgb(norm);
    var nextHsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    // Preserve hue if grayscale so moving out of black/white keeps smooth slider position
    if (nextHsv.s === 0 || nextHsv.v === 0) nextHsv.h = this.hsv.h;
    this.hsv = nextHsv;
    this._updateVisuals(norm, rgb, preserveHexText, preserveRgbText);
    if (emit && this.activeKey) {
      this._emitColorChange(norm);
    }
  };

  PickerInstance.prototype._syncGradVisuals = function () {
    if (!this._built) return;
    var g = (this.activeKey && this.gradients[this.activeKey]) || { colorA: '#C96337', colorB: '#1D4ED8' };
    if (this.els.gDot0) this.els.gDot0.style.background = g.colorA;
    if (this.els.gDot1) this.els.gDot1.style.background = g.colorB;
    if (this.els.gradBar) this.els.gradBar.style.background = 'linear-gradient(90deg,' + g.colorA + ',' + g.colorB + ')';
  };

  PickerInstance.prototype._updateVisuals = function (hex, rgb, preserveHexText, preserveRgbText) {
    if (!this._built) return;
    var hueCol = hsvToRgb(this.hsv.h, 100, 100);
    this.els.sv.style.backgroundColor = 'rgb(' + hueCol.r + ',' + hueCol.g + ',' + hueCol.b + ')';
    this.els.cursor.style.left = Math.max(0, Math.min(100, this.hsv.s)) + '%';
    this.els.cursor.style.top = Math.max(0, Math.min(100, 100 - this.hsv.v)) + '%';
    this.els.hue.value = String(Math.round(this.hsv.h));
    this.els.preview.style.backgroundColor = hex;
    this.els.nativeInp.value = hex;
    if (!preserveHexText) {
      this.els.hexInp.value = hex;
      this.els.hexInp.classList.remove('is-invalid');
    }
    if (!preserveRgbText) {
      this.els.rInp.value = String(rgb.r);
      this.els.gInp.value = String(rgb.g);
      this.els.bInp.value = String(rgb.b);
    }
    var swBtns = this.els.swatches.querySelectorAll('button');
    for (var i = 0; i < swBtns.length; i++) {
      swBtns[i].classList.toggle('active', swBtns[i].dataset.hex === hex);
    }
  };

  PickerInstance.prototype._updatePartDot = function (key, hex) {
    if (!this._built) return;
    var btn = this.els.parts.querySelector('[data-cp-part="' + CSS.escape(key) + '"]');
    if (!btn) return;
    var dot = btn.querySelector('.vy-cp-part-dot');
    if (dot) dot.style.backgroundColor = hex;
    var hexEl = btn.querySelector('.vy-cp-part-hex');
    if (hexEl) hexEl.textContent = hex;
  };

  PickerInstance.prototype._renderPartsAndSwatches = function () {
    var self = this;
    this.els.parts.innerHTML = '';
    this.components.forEach(function (comp) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vy-cp-part-btn' + (comp.key === self.activeKey ? ' active' : '');
      btn.dataset.cpPart = comp.key;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(comp.key === self.activeKey));

      var partHex = normalizeHex(self.colors[comp.key] || comp.color || '#FFFFFF') || '#FFFFFF';

      var dot = document.createElement('span');
      dot.className = 'vy-cp-part-dot';
      dot.style.backgroundColor = partHex;

      var textWrap = document.createElement('span');
      textWrap.className = 'vy-cp-part-text';

      var lbl = document.createElement('span');
      lbl.className = 'vy-cp-part-lbl';
      lbl.textContent = comp.label;

      var hexSpan = document.createElement('span');
      hexSpan.className = 'vy-cp-part-hex';
      hexSpan.textContent = partHex;

      textWrap.append(lbl, hexSpan);
      btn.append(dot, textWrap);
      btn.addEventListener('click', function () {
        self.selectComponent(comp.key);
      });
      self.els.parts.appendChild(btn);
    });

    this.els.swatches.innerHTML = '';
    this.quickSwatches.forEach(function (rawHex) {
      var hex = normalizeHex(rawHex);
      if (!hex) return;
      var sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'vy-cp-swatch-btn';
      sw.dataset.hex = hex;
      sw.style.backgroundColor = hex;
      sw.title = 'Apply ' + hex;
      sw.setAttribute('aria-label', 'Quick color ' + hex);
      sw.addEventListener('click', function () {
        self._setHexInternal(hex, true);
      });
      self.els.swatches.appendChild(sw);
    });
  };

  PickerInstance.prototype.setData = function (componentsList, currentColors, quickSwatches, activeKey) {
    this._buildDOM();
    this.components = Array.isArray(componentsList) ? componentsList : [];
    this.colors = Object.assign({}, currentColors || {});
    if (Array.isArray(quickSwatches) && quickSwatches.length) {
      var merged = [];
      quickSwatches.concat(DEFAULT_QUICK_SWATCHES).forEach(function (h) {
        var norm = normalizeHex(h);
        if (norm && merged.indexOf(norm) === -1) merged.push(norm);
      });
      this.quickSwatches = merged.slice(0, 8);
    } else {
      this.quickSwatches = DEFAULT_QUICK_SWATCHES.slice();
    }
    var hasActive = this.components.some(function (c) { return c.key === activeKey; });
    if (hasActive) {
      this.activeKey = activeKey;
    } else if (!this.components.some(function (c) { return c.key === this.activeKey; }.bind(this))) {
      this.activeKey = this.components.length ? this.components[0].key : '';
    }
    this._renderPartsAndSwatches();
    var initialHex = (this.activeKey && this.colors[this.activeKey]) || (this.components[0] && this.components[0].color) || '#FFFFFF';
    this._setHexInternal(initialHex, false);
  };

  PickerInstance.prototype.selectComponent = function (key) {
    if (!key) return;
    this.activeKey = key;
    if (!this._built) return;
    var btns = this.els.parts.querySelectorAll('.vy-cp-part-btn');
    for (var i = 0; i < btns.length; i++) {
      var match = btns[i].dataset.cpPart === key;
      btns[i].classList.toggle('active', match);
      btns[i].setAttribute('aria-selected', String(match));
    }
    var hex = this.colors[key] || '#FFFFFF';
    this._setHexInternal(hex, false);
  };

  PickerInstance.prototype.syncColor = function (key, hex) {
    var norm = normalizeHex(hex);
    if (!norm) return;
    this.colors[key] = norm;
    this._updatePartDot(key, norm);
    if (key === this.activeKey) {
      this._setHexInternal(norm, false);
    }
  };

  global.VayelleStudioColorPicker = {
    create: function (container, options) {
      return new PickerInstance(container, options);
    },
    normalizeHex: normalizeHex,
    hexToRgb: hexToRgb,
    rgbToHex: rgbToHex
  };
})(window);
