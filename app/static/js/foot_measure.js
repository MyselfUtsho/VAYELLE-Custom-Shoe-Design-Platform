/**
 * VAYELLE Foot Scanner — Real-Time Live Camera & Upload Controller (No Mandatory A4)
 * Continuously detects bare foot outline from live video frames, updates real-time
 * Length / Width / EU-UK-US size when calibrated via Camera-Height Geometry (or XR check),
 * allows capture & confirmation directly from the live stream, and keeps Upload Photo
 * as an A4-free alternative without inventing centimeters on uncalibrated images.
 */
(function (global) {
  'use strict';

  var ANALYZE_ENDPOINT = '/api/foot-measure/analyze';
  var LIVE_FRAME_ENDPOINT = '/api/foot-measure/live-frame';
  var RECOMMEND_ENDPOINT = '/api/foot-measure/recommend';
  var ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
  var MAX_FILE_BYTES = 10 * 1024 * 1024;
  var LIVE_INTERVAL_MS = 400;

  var state = {
    selectedFile: null,
    previewObjectUrl: null,
    stream: null,
    liveTimer: null,
    liveInFlight: false,
    liveOffscreenCanvas: null,
    liveHistory: [],
    latestLivePayload: null,
    calibratedPxPerCm: null,
    calibrationMethod: 'none',
    calHeightCm: null,
    calFovDeg: 65,
    deviceTiltDeg: null,
    detectedLength: null,
    detectedWidth: null,
    isAnalyzing: false
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function clearLiveOverlay() {
    var canvas = byId('fmLiveOverlay');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function drawLiveOverlay(payload) {
    var stage = byId('fmCameraStage');
    var canvas = byId('fmLiveOverlay');
    if (!stage || !canvas) return;
    var cw = stage.clientWidth || 640;
    var ch = stage.clientHeight || 360;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, cw, ch);

    if (!payload || !payload.foot_detected) return;

    var contour = Array.isArray(payload.contour_norm) ? payload.contour_norm : [];
    if (contour.length >= 3) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(contour[0][0] * cw, contour[0][1] * ch);
      for (var i = 1; i < contour.length; i++) {
        ctx.lineTo(contour[i][0] * cw, contour[i][1] * ch);
      }
      ctx.closePath();
      ctx.fillStyle = payload.calibrated ? 'rgba(34, 197, 94, 0.14)' : 'rgba(201, 99, 55, 0.16)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = payload.calibrated && payload.success ? '#22C55E' : '#C96337';
      ctx.stroke();
      ctx.restore();
    }

    var ax = payload.axis_norm;
    if (ax && ax.heel && ax.toe) {
      ctx.save();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(ax.heel[0] * cw, ax.heel[1] * ch);
      ctx.lineTo(ax.toe[0] * cw, ax.toe[1] * ch);
      ctx.stroke();

      if (ax.width_a && ax.width_b) {
        ctx.strokeStyle = '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(ax.width_a[0] * cw, ax.width_a[1] * ch);
        ctx.lineTo(ax.width_b[0] * cw, ax.width_b[1] * ch);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function updateLiveHud(payload) {
    var hud = byId('fmLiveHud');
    var statusEl = byId('fmLiveStatusText');
    var calPill = byId('fmLiveCalStatus');
    var lenEl = byId('fmLiveLen');
    var widEl = byId('fmLiveWid');
    var sizeEl = byId('fmLiveSize');
    var confEl = byId('fmLiveConf');
    var capBtn = byId('fmCaptureBtn');

    if (!hud) return;
    hud.style.display = state.stream ? 'block' : 'none';

    var hasCal = state.calibratedPxPerCm !== null && state.calibratedPxPerCm > 0;
    if (calPill) {
      calPill.className = 'vy-fm-live-cal-pill ' + (hasCal ? 'is-cal' : 'is-uncal');
      calPill.textContent = hasCal
        ? ('Height Calibrated (' + Math.round(state.calHeightCm || 75) + ' cm)')
        : 'Calibration Required';
    }

    if (!payload) {
      if (statusEl) statusEl.textContent = hasCal ? 'Position your foot inside the guide.' : 'Calibration required.';
      if (lenEl) lenEl.textContent = '— cm';
      if (widEl) widEl.textContent = '— cm';
      if (sizeEl) sizeEl.textContent = '—';
      if (confEl) confEl.textContent = 'Low';
      return;
    }

    if (statusEl) {
      statusEl.textContent = payload.guidance || (payload.foot_detected ? 'Foot detected.' : 'Position your foot inside the guide.');
    }

    var level = String(payload.confidence_level || 'low').toUpperCase();
    if (confEl) confEl.textContent = payload.foot_detected ? level : 'No Foot';

    var avgLen = null;
    var avgWid = null;
    if (payload.success && payload.calibrated && payload.foot_length_cm && payload.foot_width_cm) {
      state.liveHistory.push({
        len: Number(payload.foot_length_cm),
        wid: Number(payload.foot_width_cm),
        sz: payload.recommended_size || null
      });
      if (state.liveHistory.length > 4) state.liveHistory.shift();

      var sumL = 0;
      var sumW = 0;
      for (var i = 0; i < state.liveHistory.length; i++) {
        sumL += state.liveHistory[i].len;
        sumW += state.liveHistory[i].wid;
      }
      avgLen = sumL / state.liveHistory.length;
      avgWid = sumW / state.liveHistory.length;
      payload._stabilizedLengthCm = Math.round(avgLen * 100) / 100;
      payload._stabilizedWidthCm = Math.round(avgWid * 100) / 100;
    } else if (!payload.foot_detected || !hasCal) {
      state.liveHistory = [];
    }

    if (lenEl) lenEl.textContent = avgLen !== null ? (avgLen.toFixed(1) + ' cm') : '— cm';
    if (widEl) widEl.textContent = avgWid !== null ? (avgWid.toFixed(1) + ' cm') : '— cm';

    var sz = payload.recommended_size;
    if (sizeEl) {
      sizeEl.textContent = (sz && sz.eu)
        ? ('EU ' + sz.eu + ' / UK ' + sz.uk)
        : '—';
    }

    if (capBtn) {
      capBtn.disabled = state.isAnalyzing || !state.stream;
    }
  }

  function stopLiveLoop() {
    if (state.liveTimer) {
      clearInterval(state.liveTimer);
      state.liveTimer = null;
    }
    state.liveInFlight = false;
  }

  function stopCameraTracks() {
    stopLiveLoop();
    state.liveHistory = [];
    state.latestLivePayload = null;
    clearLiveOverlay();
    if (state.stream) {
      try {
        state.stream.getTracks().forEach(function (track) {
          track.stop();
        });
      } catch (e) {}
      state.stream = null;
    }
    var video = byId('fmVideo');
    if (video) {
      try {
        video.pause();
        video.srcObject = null;
      } catch (e) {}
    }
    var hud = byId('fmLiveHud');
    if (hud) hud.style.display = 'none';
    var idle = byId('fmCameraIdle');
    if (idle) idle.style.display = 'flex';
    var startBtn = byId('fmStartCamBtn');
    var capBtn = byId('fmCaptureBtn');
    var stopBtn = byId('fmStopCamBtn');
    if (startBtn) startBtn.disabled = false;
    if (capBtn) capBtn.disabled = true;
    if (stopBtn) stopBtn.disabled = true;
  }

  function showCameraNotice(title, body) {
    var box = byId('fmCameraNotice');
    var titleEl = byId('fmCameraNoticeTitle');
    var bodyEl = byId('fmCameraNoticeBody');
    if (titleEl) titleEl.textContent = title || 'Camera unavailable';
    if (bodyEl) bodyEl.textContent = body || '';
    if (box) box.style.display = 'flex';
  }

  function hideCameraNotice() {
    var box = byId('fmCameraNotice');
    if (box) box.style.display = 'none';
  }

  function setLoading(active, message) {
    state.isAnalyzing = Boolean(active);
    var box = byId('fmLoadingState');
    var txt = byId('fmLoadingText');
    var analyzeBtn = byId('fmAnalyzeBtn');
    var capBtn = byId('fmCaptureBtn');
    if (txt && message) txt.textContent = message;
    if (box) box.style.display = active ? 'flex' : 'none';
    if (analyzeBtn) analyzeBtn.disabled = active || !state.selectedFile;
    if (capBtn) capBtn.disabled = active || !state.stream;
  }

  function clearErrorAndWarnings() {
    var err = byId('fmErrorBanner');
    var warnBox = byId('fmWarningsBox');
    var warnList = byId('fmWarningsList');
    if (err) { err.style.display = 'none'; err.textContent = ''; }
    if (warnBox) warnBox.style.display = 'none';
    if (warnList) warnList.innerHTML = '';
  }

  function renderResults(payload) {
    clearErrorAndWarnings();
    var badge = byId('fmConfBadge');
    var lenEl = byId('fmLengthVal');
    var widEl = byId('fmWidthVal');
    var metaBox = byId('fmConfMeta');
    var scoreEl = byId('fmConfScoreText');
    var calEl = byId('fmCalibratedText');
    var noteEl = byId('fmConfNote');
    var errBanner = byId('fmErrorBanner');
    var warnBox = byId('fmWarningsBox');
    var warnList = byId('fmWarningsList');
    var annImg = byId('fmAnnotatedImg');
    var annEmpty = byId('fmAnnotatedPlaceholder');
    var adjLen = byId('fmAdjLength');
    var adjWid = byId('fmAdjWidth');
    var resetBtn = byId('fmResetAdjBtn');
    var recCard = byId('fmRecCard');
    var recErr = byId('fmRecError');
    var recStale = byId('fmRecStaleNote');

    if (recCard) recCard.style.display = 'none';
    if (recStale) recStale.style.display = 'none';
    if (recErr) { recErr.style.display = 'none'; recErr.textContent = ''; }

    var level = String((payload && payload.confidence_level) || 'low').toLowerCase();
    var isReliable = Boolean(payload && payload.success && level !== 'low');
    if (badge) {
      if (isReliable) {
        badge.className = 'vy-fm-conf-badge ' + (level === 'high' ? 'is-high' : 'is-medium');
        badge.textContent = 'Confidence: ' + level.toUpperCase();
      } else if (payload && payload.foot_detected && !payload.calibrated) {
        badge.className = 'vy-fm-conf-badge is-medium';
        badge.textContent = 'Outline Only (Uncalibrated)';
      } else {
        badge.className = 'vy-fm-conf-badge is-low';
        badge.textContent = 'Measurement Unreliable';
      }
    }

    var hasLen = payload && payload.foot_length_cm !== null && payload.foot_length_cm !== undefined;
    var hasWid = payload && payload.foot_width_cm !== null && payload.foot_width_cm !== undefined;
    state.detectedLength = (isReliable && hasLen) ? Number(payload.foot_length_cm) : null;
    state.detectedWidth = (isReliable && hasWid) ? Number(payload.foot_width_cm) : null;

    if (lenEl) lenEl.textContent = (isReliable && hasLen) ? Number(payload.foot_length_cm).toFixed(2) : '—';
    if (widEl) widEl.textContent = (isReliable && hasWid) ? Number(payload.foot_width_cm).toFixed(2) : '—';

    if (adjLen) adjLen.value = (isReliable && hasLen) ? Number(payload.foot_length_cm).toFixed(1) : '';
    if (adjWid) adjWid.value = (isReliable && hasWid) ? Number(payload.foot_width_cm).toFixed(1) : '';
    if (resetBtn) resetBtn.disabled = !(isReliable && (hasLen || hasWid));
    updateRecommendGuardAndButton(level, isReliable, payload);

    if (metaBox) {
      metaBox.style.display = 'block';
      if (scoreEl) scoreEl.textContent = Number((payload && payload.confidence_score) || 0).toFixed(2);
      if (calEl) {
        calEl.textContent = (payload && payload.calibrated)
          ? (payload.calibration_method === 'a4' ? 'A4 Verified' : 'Height Geometry')
          : 'Not Calibrated';
      }
      if (noteEl) noteEl.textContent = (payload && payload.confidence_note) || '';
    }

    if (payload && payload.error && errBanner) {
      errBanner.textContent = payload.error;
      errBanner.style.display = 'block';
    }

    var warnings = (payload && Array.isArray(payload.quality_warnings)) ? payload.quality_warnings : [];
    if (warnings.length && warnBox && warnList) {
      warnList.innerHTML = '';
      warnings.forEach(function (w) {
        var li = document.createElement('li');
        li.textContent = w;
        warnList.appendChild(li);
      });
      warnBox.style.display = 'block';
    }

    if (payload && payload.annotated_preview && annImg && annEmpty) {
      annImg.src = payload.annotated_preview;
      annImg.style.display = 'block';
      annEmpty.style.display = 'none';
    } else if (annImg && annEmpty) {
      annImg.style.display = 'none';
      annImg.removeAttribute('src');
      annEmpty.style.display = 'block';
    }
  }

  function applyGeometryCalibration() {
    var hInp = byId('fmCalHeightCm');
    var fovSel = byId('fmCalFovDeg');
    var video = byId('fmVideo');
    var heightCm = hInp ? parseFloat(hInp.value) : 75;
    var fovDeg = fovSel ? parseFloat(fovSel.value) : 65;

    if (!isFinite(heightCm) || heightCm < 40 || heightCm > 140) {
      showCameraNotice('Invalid camera height', 'Enter a camera height between 40 cm and 140 cm above the floor.');
      return false;
    }
    hideCameraNotice();

    var vw = (video && video.videoWidth) ? video.videoWidth : 640;
    var vh = (video && video.videoHeight) ? video.videoHeight : 480;
    var sendScale = Math.min(1.0, 480.0 / Math.max(vw, vh));
    var workLong = Math.max(vw, vh) * sendScale;
    var fovRad = (fovDeg * Math.PI) / 180.0;
    var spanCm = 2.0 * heightCm * Math.tan(fovRad / 2.0);
    var pxPerCm = workLong / Math.max(spanCm, 1.0);

    state.calHeightCm = heightCm;
    state.calFovDeg = fovDeg;
    state.calibratedPxPerCm = Math.round(pxPerCm * 100) / 100;
    state.calibrationMethod = 'camera_height';
    state.liveHistory = [];

    document.querySelectorAll('.vy-fm-preset-chip').forEach(function (chip) {
      chip.classList.toggle('active', Number(chip.dataset.calHeight) === Math.round(heightCm));
    });
    updateLiveHud(state.latestLivePayload);
    return true;
  }

  function clearGeometryCalibration() {
    state.calibratedPxPerCm = null;
    state.calibrationMethod = 'none';
    state.calHeightCm = null;
    state.liveHistory = [];
    document.querySelectorAll('.vy-fm-preset-chip').forEach(function (chip) {
      chip.classList.remove('active');
    });
    updateLiveHud(state.latestLivePayload);
  }

  function detectCapabilities() {
    var depthEl = byId('fmDepthSupportBadge');
    if (depthEl) {
      if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
        navigator.xr.isSessionSupported('immersive-ar').then(function (supported) {
          depthEl.textContent = supported
            ? 'WebXR AR detected · Camera-Height Geometry ready'
            : 'Depth API unavailable · Using Camera-Height Geometry';
        }).catch(function () {
          depthEl.textContent = 'Depth API unavailable · Using Camera-Height Geometry';
        });
      } else {
        depthEl.textContent = 'Depth API unavailable · Using Camera-Height Geometry';
      }
    }

    if (typeof global.DeviceOrientationEvent !== 'undefined') {
      global.addEventListener('deviceorientation', function (evt) {
        if (evt && typeof evt.beta === 'number' && typeof evt.gamma === 'number') {
          var tilt = Math.round(Math.hypot(evt.beta, evt.gamma));
          state.deviceTiltDeg = tilt;
          var tiltEl = byId('fmCalTiltText');
          if (tiltEl) tiltEl.textContent = 'Tilt: ' + tilt + '°';
        }
      });
    }
  }

  function handleSelectedFile(file) {
    if (!file) return;
    var nameLower = String(file.name || '').toLowerCase();
    var extOk = /\.(jpe?g|png|webp)$/.test(nameLower);
    var mimeOk = !file.type || ALLOWED_MIMES.indexOf(file.type.toLowerCase()) !== -1;
    if (!extOk || !mimeOk) {
      renderResults({
        success: false,
        calibrated: false,
        confidence_score: 0,
        confidence_level: 'low',
        error: 'Unsupported image format. Please choose a JPG, PNG, or WebP photo.',
        quality_warnings: ['Supported file types: .jpg, .jpeg, .png, .webp.']
      });
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      renderResults({
        success: false,
        calibrated: false,
        confidence_score: 0,
        confidence_level: 'low',
        error: 'Image exceeds the 10 MB size limit. Please choose a smaller photo.',
        quality_warnings: []
      });
      return;
    }

    state.selectedFile = file;
    if (state.previewObjectUrl) {
      try { URL.revokeObjectURL(state.previewObjectUrl); } catch (e) {}
    }
    state.previewObjectUrl = URL.createObjectURL(file);

    var prompt = byId('fmDropPrompt');
    var wrap = byId('fmSourcePreviewWrap');
    var img = byId('fmSourcePreview');
    var fname = byId('fmSelectedFileName');
    var analyzeBtn = byId('fmAnalyzeBtn');

    if (img) img.src = state.previewObjectUrl;
    if (fname) fname.textContent = file.name || 'foot-photo.jpg';
    if (prompt) prompt.style.display = 'none';
    if (wrap) wrap.style.display = 'flex';
    if (analyzeBtn) analyzeBtn.disabled = false;
    clearErrorAndWarnings();
  }

  async function submitImageForAnalysis(fileOrBlob, filename) {
    if (state.isAnalyzing || !fileOrBlob) return;
    setLoading(true, 'Detecting bare foot outline without A4…');
    try {
      var formData = new FormData();
      formData.append('foot_image', fileOrBlob, filename || 'foot_upload.jpg');
      formData.append('reference_type', 'none');
      formData.append('include_preview', 'true');
      if (state.calibratedPxPerCm !== null && state.calibratedPxPerCm > 0) {
        formData.append('px_per_cm', String(state.calibratedPxPerCm));
      }

      var resp = await fetch(ANALYZE_ENDPOINT, {
        method: 'POST',
        body: formData
      });
      var data = null;
      try {
        data = await resp.json();
      } catch (e) {
        data = {
          success: false,
          calibrated: false,
          confidence_score: 0,
          confidence_level: 'low',
          error: 'Server returned an unexpected response while analyzing the photo.',
          quality_warnings: []
        };
      }
      renderResults(data);
    } catch (err) {
      renderResults({
        success: false,
        calibrated: false,
        confidence_score: 0,
        confidence_level: 'low',
        error: 'Network error while sending the image to VAYELLE Foot Scanner.',
        quality_warnings: ['Check your connection and try again.']
      });
    } finally {
      setLoading(false);
    }
  }

  async function processSingleLiveFrame() {
    if (!state.stream || state.liveInFlight || state.isAnalyzing) return;
    var video = byId('fmVideo');
    if (!video || !video.videoWidth || !video.videoHeight) return;

    state.liveInFlight = true;
    try {
      if (!state.liveOffscreenCanvas) {
        state.liveOffscreenCanvas = document.createElement('canvas');
      }
      var vw = video.videoWidth;
      var vh = video.videoHeight;
      var scale = Math.min(1.0, 480.0 / Math.max(vw, vh));
      var tw = Math.max(240, Math.round(vw * scale));
      var th = Math.max(240, Math.round(vh * scale));
      state.liveOffscreenCanvas.width = tw;
      state.liveOffscreenCanvas.height = th;
      var ctx = state.liveOffscreenCanvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, tw, th);

      var blob = await new Promise(function (resolve) {
        state.liveOffscreenCanvas.toBlob(resolve, 'image/jpeg', 0.80);
      });
      if (!blob || !state.stream) return;

      var formData = new FormData();
      formData.append('frame', blob, 'live_frame.jpg');
      formData.append('calibration_method', state.calibrationMethod || 'none');
      if (state.calibratedPxPerCm !== null && state.calibratedPxPerCm > 0) {
        // Adjust scale proportionally if stream resolution changed since Apply Calibration
        var calScale = (state.calHeightCm && state.calFovDeg)
          ? (Math.max(tw, th) / Math.max(1.0, 2.0 * state.calHeightCm * Math.tan((state.calFovDeg * Math.PI) / 360.0)))
          : state.calibratedPxPerCm;
        state.calibratedPxPerCm = Math.round(calScale * 100) / 100;
        formData.append('px_per_cm', String(state.calibratedPxPerCm));
      }
      if (state.deviceTiltDeg !== null && isFinite(state.deviceTiltDeg)) {
        formData.append('tilt_deg', String(state.deviceTiltDeg));
      }

      var resp = await fetch(LIVE_FRAME_ENDPOINT, {
        method: 'POST',
        body: formData
      });
      if (!resp.ok || !state.stream) return;
      var data = await resp.json();
      if (!state.stream) return;
      state.latestLivePayload = data;
      drawLiveOverlay(data);
      updateLiveHud(data);
    } catch (e) {
      // Transient frame error shouldn't crash continuous loop
    } finally {
      state.liveInFlight = false;
    }
  }

  function startLiveLoop() {
    stopLiveLoop();
    processSingleLiveFrame();
    state.liveTimer = setInterval(processSingleLiveFrame, LIVE_INTERVAL_MS);
  }

  function switchTab(mode) {
    var uploadTab = byId('fmTabUpload');
    var camTab = byId('fmTabCamera');
    var uploadPanel = byId('fmUploadPanel');
    var camPanel = byId('fmCameraPanel');
    var isCam = mode === 'camera';

    if (!isCam) {
      stopCameraTracks();
    }
    if (uploadTab) {
      uploadTab.classList.toggle('active', !isCam);
      uploadTab.setAttribute('aria-selected', String(!isCam));
    }
    if (camTab) {
      camTab.classList.toggle('active', isCam);
      camTab.setAttribute('aria-selected', String(isCam));
    }
    if (uploadPanel) {
      uploadPanel.classList.toggle('active', !isCam);
      uploadPanel.hidden = isCam;
    }
    if (camPanel) {
      camPanel.classList.toggle('active', isCam);
      camPanel.hidden = !isCam;
    }
  }

  async function startCamera() {
    hideCameraNotice();
    if (!global.isSecureContext) {
      showCameraNotice(
        'Secure context (HTTPS or localhost) required for live camera',
        'Your browser blocks live camera streaming on plain HTTP addresses. Open VAYELLE over HTTPS or localhost, or use Upload Photo.'
      );
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      showCameraNotice(
        'Live camera is not supported in this browser',
        'Please switch to Upload Photo to select a foot picture directly from your device.'
      );
      return;
    }

    stopCameraTracks();
    var startBtn = byId('fmStartCamBtn');
    if (startBtn) startBtn.disabled = true;

    try {
      var stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false
        });
      } catch (errEnv) {
        if (errEnv && (errEnv.name === 'NotAllowedError' || errEnv.name === 'PermissionDeniedError')) {
          throw errEnv;
        }
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      state.stream = stream;
      var video = byId('fmVideo');
      if (video) {
        video.srcObject = stream;
        video.onloadedmetadata = function () {
          var st = byId('fmCameraStage');
          if (st && video.videoWidth > 0 && video.videoHeight > 0) {
            st.style.height = 'auto';
            st.style.aspectRatio = video.videoWidth + ' / ' + video.videoHeight;
          }
        };
        if (typeof video.play === 'function') {
          try { await video.play(); } catch (e) {}
        }
      }
      var idle = byId('fmCameraIdle');
      if (idle) idle.style.display = 'none';
      var capBtn = byId('fmCaptureBtn');
      var stopBtn = byId('fmStopCamBtn');
      if (capBtn) capBtn.disabled = false;
      if (stopBtn) stopBtn.disabled = false;
      updateLiveHud(null);
      startLiveLoop();
    } catch (err) {
      stopCameraTracks();
      var name = err && err.name ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        showCameraNotice(
          'Camera permission denied',
          'Allow camera access in your browser site settings to use Live Camera, or upload a foot photo instead.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        showCameraNotice(
          'No camera device found',
          'No active camera was detected on this device. Use Upload Photo to detect a foot outline instead.'
        );
      } else {
        showCameraNotice(
          'Could not access camera',
          'The camera is unavailable right now (' + (name || 'device error') + '). You can still upload a foot photo.'
        );
      }
    }
  }

  function captureCameraFrame() {
    var video = byId('fmVideo');
    var overlay = byId('fmLiveOverlay');
    var canvas = byId('fmCaptureCanvas');
    if (!state.stream || !video || !canvas) return;

    var vw = video.videoWidth || 1280;
    var vh = video.videoHeight || 720;
    canvas.width = vw;
    canvas.height = vh;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, vw, vh);
    if (overlay && overlay.width > 0 && overlay.height > 0) {
      ctx.drawImage(overlay, 0, 0, vw, vh);
    }

    var snapshotUrl = '';
    try {
      snapshotUrl = canvas.toDataURL('image/jpeg', 0.90);
    } catch (e) {}

    var liveSnap = state.latestLivePayload ? Object.assign({}, state.latestLivePayload) : null;
    stopCameraTracks();

    if (liveSnap && liveSnap.foot_detected) {
      var finalLen = (typeof liveSnap._stabilizedLengthCm === 'number')
        ? liveSnap._stabilizedLengthCm
        : liveSnap.foot_length_cm;
      var finalWid = (typeof liveSnap._stabilizedWidthCm === 'number')
        ? liveSnap._stabilizedWidthCm
        : liveSnap.foot_width_cm;
      liveSnap.foot_length_cm = finalLen;
      liveSnap.foot_width_cm = finalWid;
      liveSnap.annotated_preview = snapshotUrl;
      renderResults(liveSnap);
      return;
    }

    canvas.toBlob(function (blob) {
      if (!blob) {
        showCameraNotice('Capture failed', 'Could not capture a live measurement snapshot. Please try again.');
        return;
      }
      submitImageForAnalysis(blob, 'live_camera_confirm.jpg');
    }, 'image/jpeg', 0.92);
  }

  function updateRecommendGuardAndButton(level, isReliable, payload) {
    var guard = byId('fmRecGuardNote');
    if (guard) {
      if (isReliable && level === 'high') {
        guard.className = 'vy-fm-rec-guard is-neutral';
        guard.textContent = 'Review or fine-tune the live measured length above, then click Get Recommended Size.';
        guard.style.display = 'block';
      } else if (isReliable && level === 'medium') {
        guard.className = 'vy-fm-rec-guard is-warn';
        guard.textContent = 'Medium confidence: inspect the tracked foot contour carefully and adjust the length if needed before requesting a size.';
        guard.style.display = 'block';
      } else if (payload && payload.foot_detected && !payload.calibrated) {
        guard.className = 'vy-fm-rec-guard is-warn';
        guard.textContent = 'Foot outline detected without calibration scale. Apply Camera Scale Calibration in Live Camera or enter your foot length manually (18.0–34.0 cm) below.';
        guard.style.display = 'block';
      } else if (payload) {
        guard.className = 'vy-fm-rec-guard is-danger';
        guard.textContent = 'Automatic detection was unreliable or low confidence. Reposition your foot with even lighting, or manually enter a confirmed foot length (18.0–34.0 cm) below.';
        guard.style.display = 'block';
      } else {
        guard.style.display = 'none';
      }
    }
    refreshRecommendButtonState();
  }

  function refreshRecommendButtonState() {
    var adjLen = byId('fmAdjLength');
    var recBtn = byId('fmRecommendBtn');
    if (!recBtn) return;
    var val = adjLen && adjLen.value !== '' ? parseFloat(adjLen.value) : NaN;
    recBtn.disabled = !(isFinite(val) && val >= 18.0 && val <= 34.0);
  }

  async function requestSizeRecommendation() {
    var adjLen = byId('fmAdjLength');
    var adjWid = byId('fmAdjWidth');
    var recBtn = byId('fmRecommendBtn');
    var recErr = byId('fmRecError');
    var recCard = byId('fmRecCard');
    var recStale = byId('fmRecStaleNote');

    if (recErr) { recErr.style.display = 'none'; recErr.textContent = ''; }
    var lengthVal = adjLen && adjLen.value !== '' ? parseFloat(adjLen.value) : NaN;
    var widthVal = adjWid && adjWid.value !== '' ? parseFloat(adjWid.value) : null;

    if (!isFinite(lengthVal) || lengthVal < 18.0 || lengthVal > 34.0) {
      if (recErr) {
        recErr.textContent = 'Enter a confirmed foot length between 18.0 and 34.0 cm to get a recommended shoe size.';
        recErr.style.display = 'block';
      }
      return;
    }

    if (recBtn) { recBtn.disabled = true; recBtn.textContent = 'Calculating…'; }
    try {
      var resp = await fetch(RECOMMEND_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          foot_length_cm: lengthVal,
          foot_width_cm: (widthVal !== null && isFinite(widthVal)) ? widthVal : null
        })
      });
      var data = await resp.json();
      if (!resp.ok || !data || !data.success || !data.recommended_size) {
        throw new Error((data && data.error) || 'Could not determine a recommended shoe size.');
      }

      var sz = data.recommended_size;
      var euStr = 'EU ' + sz.eu;
      var headEl = byId('fmRecEuHeadline');
      var euEl = byId('fmRecEu');
      var ukEl = byId('fmRecUk');
      var usmEl = byId('fmRecUsM');
      var uswEl = byId('fmRecUsW');
      var srcEl = byId('fmRecSourceBadge');
      var sumEl = byId('fmRecConfirmedSummary');
      var wNoteEl = byId('fmRecWidthNote');

      if (headEl) headEl.textContent = euStr;
      if (euEl) euEl.textContent = sz.eu;
      if (ukEl) ukEl.textContent = sz.uk;
      if (usmEl) usmEl.textContent = sz.us_m;
      if (uswEl) uswEl.textContent = sz.us_w;
      if (srcEl) srcEl.textContent = data.size_chart_source || 'VAYELLE Size Chart';
      if (sumEl) {
        var msg = 'Matched from confirmed length ' + Number(data.foot_length_cm).toFixed(1) + ' cm (chart ref ' + sz.cm + ' cm)';
        if (data.foot_width_cm !== null && data.foot_width_cm !== undefined) {
          msg += ' · Width ' + Number(data.foot_width_cm).toFixed(1) + ' cm';
        }
        sumEl.textContent = msg + '.';
      }
      if (wNoteEl) wNoteEl.textContent = data.width_note || '';
      if (recStale) recStale.style.display = 'none';
      if (recCard) recCard.style.display = 'block';
    } catch (err) {
      if (recErr) {
        recErr.textContent = (err && err.message) || 'Could not compute recommended size.';
        recErr.style.display = 'block';
      }
    } finally {
      if (recBtn) recBtn.textContent = 'Get Recommended Size';
      refreshRecommendButtonState();
    }
  }

  function stepManualInput(targetId, delta) {
    var inp = byId(targetId);
    if (!inp) return;
    var minVal = parseFloat(inp.min || '5');
    var maxVal = parseFloat(inp.max || '40');
    var current = parseFloat(inp.value);
    if (isNaN(current)) {
      current = targetId === 'fmAdjLength'
        ? (state.detectedLength !== null ? state.detectedLength : 25.0)
        : (state.detectedWidth !== null ? state.detectedWidth : 9.5);
    }
    var next = Math.max(minVal, Math.min(maxVal, Math.round((current + delta) * 10) / 10));
    inp.value = next.toFixed(1);
    syncConfirmedDisplayFromInputs();
  }

  function syncConfirmedDisplayFromInputs() {
    var adjLen = byId('fmAdjLength');
    var adjWid = byId('fmAdjWidth');
    var lenEl = byId('fmLengthVal');
    var widEl = byId('fmWidthVal');
    var recCard = byId('fmRecCard');
    var recStale = byId('fmRecStaleNote');
    if (adjLen && adjLen.value !== '' && !isNaN(parseFloat(adjLen.value)) && lenEl) {
      lenEl.textContent = Number(adjLen.value).toFixed(2);
    }
    if (adjWid && adjWid.value !== '' && !isNaN(parseFloat(adjWid.value)) && widEl) {
      widEl.textContent = Number(adjWid.value).toFixed(2);
    }
    if (recCard && recCard.style.display !== 'none' && recStale) {
      recStale.style.display = 'block';
    }
    refreshRecommendButtonState();
  }

  function init() {
    var tabUpload = byId('fmTabUpload');
    var tabCamera = byId('fmTabCamera');
    var dropZone = byId('fmDropZone');
    var fileInput = byId('fmFileInput');
    var browseBtn = byId('fmBrowseBtn');
    var changeBtn = byId('fmChangePhotoBtn');
    var analyzeBtn = byId('fmAnalyzeBtn');
    var startCamBtn = byId('fmStartCamBtn');
    var capBtn = byId('fmCaptureBtn');
    var stopCamBtn = byId('fmStopCamBtn');
    var fallbackUploadBtn = byId('fmFallbackUploadBtn');
    var resetAdjBtn = byId('fmResetAdjBtn');
    var adjLen = byId('fmAdjLength');
    var adjWid = byId('fmAdjWidth');
    var calApplyBtn = byId('fmCalApplyBtn');
    var calClearBtn = byId('fmCalClearBtn');

    detectCapabilities();

    if (tabUpload) tabUpload.addEventListener('click', function () { switchTab('upload'); });
    if (tabCamera) tabCamera.addEventListener('click', function () { switchTab('camera'); });
    if (fallbackUploadBtn) fallbackUploadBtn.addEventListener('click', function () { switchTab('upload'); });

    if (calApplyBtn) calApplyBtn.addEventListener('click', applyGeometryCalibration);
    if (calClearBtn) calClearBtn.addEventListener('click', clearGeometryCalibration);
    document.querySelectorAll('.vy-fm-preset-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var hInp = byId('fmCalHeightCm');
        if (hInp && chip.dataset.calHeight) hInp.value = chip.dataset.calHeight;
        applyGeometryCalibration();
      });
    });

    if (browseBtn && fileInput) {
      browseBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        fileInput.click();
      });
    }
    if (changeBtn && fileInput) {
      changeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        fileInput.click();
      });
    }
    if (dropZone && fileInput) {
      dropZone.addEventListener('click', function (e) {
        if (e.target && e.target.closest('button')) return;
        fileInput.click();
      });
      dropZone.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fileInput.click();
        }
      });
      dropZone.addEventListener('dragover', function (e) {
        e.preventDefault();
        dropZone.classList.add('is-dragover');
      });
      dropZone.addEventListener('dragleave', function () {
        dropZone.classList.remove('is-dragover');
      });
      dropZone.addEventListener('drop', function (e) {
        e.preventDefault();
        dropZone.classList.remove('is-dragover');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleSelectedFile(e.dataTransfer.files[0]);
        }
      });
    }
    if (fileInput) {
      fileInput.addEventListener('change', function () {
        if (fileInput.files && fileInput.files[0]) {
          handleSelectedFile(fileInput.files[0]);
        }
      });
    }

    if (analyzeBtn) {
      analyzeBtn.addEventListener('click', function () {
        if (state.selectedFile) {
          submitImageForAnalysis(state.selectedFile, state.selectedFile.name);
        }
      });
    }

    if (startCamBtn) startCamBtn.addEventListener('click', startCamera);
    if (capBtn) capBtn.addEventListener('click', captureCameraFrame);
    if (stopCamBtn) stopCamBtn.addEventListener('click', stopCameraTracks);

    document.querySelectorAll('.vy-fm-step-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        stepManualInput(btn.dataset.target, parseFloat(btn.dataset.delta || '0'));
      });
    });

    if (adjLen) adjLen.addEventListener('input', syncConfirmedDisplayFromInputs);
    if (adjWid) adjWid.addEventListener('input', syncConfirmedDisplayFromInputs);
    var recBtn = byId('fmRecommendBtn');
    if (recBtn) recBtn.addEventListener('click', requestSizeRecommendation);
    if (resetAdjBtn) {
      resetAdjBtn.addEventListener('click', function () {
        if (adjLen && state.detectedLength !== null) adjLen.value = state.detectedLength.toFixed(1);
        if (adjWid && state.detectedWidth !== null) adjWid.value = state.detectedWidth.toFixed(1);
        syncConfirmedDisplayFromInputs();
      });
    }

    global.addEventListener('pagehide', stopCameraTracks);
    global.addEventListener('beforeunload', stopCameraTracks);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.VayelleFootScanner = {
    switchTab: switchTab,
    stopCamera: stopCameraTracks,
    applyCalibration: applyGeometryCalibration,
    clearCalibration: clearGeometryCalibration,
    getConfirmedMeasurements: function () {
      var l = byId('fmAdjLength');
      var w = byId('fmAdjWidth');
      return {
        length_cm: l && l.value ? parseFloat(l.value) : state.detectedLength,
        width_cm: w && w.value ? parseFloat(w.value) : state.detectedWidth
      };
    }
  };
})(window);
