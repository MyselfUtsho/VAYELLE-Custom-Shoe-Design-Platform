/**
 * VAYELLE Phase 2A — Isolated AR Foot-Tracking Feasibility Prototype
 * Uses pinned @mediapipe/tasks-vision@1.5.0 PoseLandmarker to test dual-foot
 * tracking (ankles 27/28, heels 29/30, foot_index/toes 31/32) on live mobile camera.
 */

const MEDIAPIPE_VERSION = '1.5.0';
const VISION_BUNDLE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/vision_bundle.mjs`;
const WASM_BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const MODEL_URLS = {
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
};

// MediaPipe BlazePose 33-landmark indices for feet & lower legs
const LANDMARKS = {
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_TOE: 31,
  RIGHT_TOE: 32,
};

const FOOT_COLORS = {
  left: '#38BDF8',
  right: '#F59E0B',
};

const state = {
  condition: 'A', // 'A' = Strict Top-Down, 'B' = Angled
  sourceMode: 'idle', // 'idle' | 'live' | 'sim'
  modelVariant: 'lite',
  loadedModelVariant: null,
  visThreshold: 0.50,
  delegate: 'Pending',
  poseLandmarker: null,
  visionModule: null,
  stream: null,
  simObjectUrl: null,
  rafId: null,
  isRunning: false,
  lastVideoTime: -1,
  inferTimestamps: [],
  latencySamples: [],
  totalFrames: 0,
  bothFeetFrames: 0,
  swapCount: 0,
  wasSwapped: false,
  leftHistory: [],
  rightHistory: [],
  lastLeftStats: null,
  lastRightStats: null,
};

const el = {
  video: document.getElementById('arVideo'),
  canvas: document.getElementById('arOverlay'),
  stage: document.getElementById('arStage'),
  idleOverlay: document.getElementById('arIdleOverlay'),
  loadingOverlay: document.getElementById('arLoadingOverlay'),
  loadingText: document.getElementById('arLoadingText'),
  statusBanner: document.getElementById('arStatusBanner'),
  statusTitle: document.getElementById('arStatusTitle'),
  statusBody: document.getElementById('arStatusBody'),
  sourceBadge: document.getElementById('arSourceBadge'),
  metricInferFps: document.getElementById('metricInferFps'),
  metricLatencyMs: document.getElementById('metricLatencyMs'),
  metricBothPct: document.getElementById('metricBothPct'),
  metricFrames: document.getElementById('metricFrames'),
  metricBackend: document.getElementById('metricBackend'),
  leftStatus: document.getElementById('leftFootStatus'),
  leftAnkle: document.getElementById('leftVisAnkle'),
  leftHeel: document.getElementById('leftVisHeel'),
  leftToe: document.getElementById('leftVisToe'),
  leftAngle: document.getElementById('leftAngle'),
  leftJitter: document.getElementById('leftJitter'),
  rightStatus: document.getElementById('rightFootStatus'),
  rightAnkle: document.getElementById('rightVisAnkle'),
  rightHeel: document.getElementById('rightVisHeel'),
  rightToe: document.getElementById('rightVisToe'),
  rightAngle: document.getElementById('rightAngle'),
  rightJitter: document.getElementById('rightJitter'),
  swapBanner: document.getElementById('arSwapBanner'),
  swapCount: document.getElementById('arSwapCount'),
  btnStartCam: document.getElementById('btnStartCam'),
  btnStopCam: document.getElementById('btnStopCam'),
  btnScreenshot: document.getElementById('btnScreenshot'),
  btnResetStats: document.getElementById('btnResetStats'),
  selModelVariant: document.getElementById('selModelVariant'),
  selVisThreshold: document.getElementById('selVisThreshold'),
  inputTestVideo: document.getElementById('inputTestVideo'),
  condBtns: Array.from(document.querySelectorAll('.ar-cond-btn')),
};

function showBanner(title, body, isInfo = false) {
  if (!el.statusBanner) return;
  el.statusTitle.textContent = title;
  el.statusBody.textContent = body;
  el.statusBanner.classList.toggle('is-info', isInfo);
  el.statusBanner.hidden = false;
}

function hideBanner() {
  if (el.statusBanner) el.statusBanner.hidden = true;
}

function setLoading(active, msg = 'Loading…') {
  if (!el.loadingOverlay) return;
  if (el.loadingText) el.loadingText.textContent = msg;
  el.loadingOverlay.hidden = !active;
}

function updateSourceBadge(mode) {
  state.sourceMode = mode;
  if (!el.sourceBadge) return;
  el.sourceBadge.className = 'ar-source-badge';
  if (mode === 'live') {
    el.sourceBadge.classList.add('is-live');
    el.sourceBadge.textContent = 'LIVE CAMERA';
  } else if (mode === 'sim') {
    el.sourceBadge.classList.add('is-sim');
    el.sourceBadge.textContent = 'SIMULATED VIDEO FILE';
  } else {
    el.sourceBadge.classList.add('is-idle');
    el.sourceBadge.textContent = 'IDLE';
  }
}

function resetStats() {
  state.inferTimestamps = [];
  state.latencySamples = [];
  state.totalFrames = 0;
  state.bothFeetFrames = 0;
  state.swapCount = 0;
  state.wasSwapped = false;
  state.leftHistory = [];
  state.rightHistory = [];
  state.lastLeftStats = null;
  state.lastRightStats = null;
  if (el.metricInferFps) el.metricInferFps.textContent = '0.0';
  if (el.metricLatencyMs) el.metricLatencyMs.textContent = '— ms';
  if (el.metricBothPct) el.metricBothPct.textContent = '0%';
  if (el.metricFrames) el.metricFrames.textContent = '0';
  if (el.swapBanner) el.swapBanner.hidden = true;
  if (el.swapCount) el.swapCount.textContent = '0';
  updateFootCard('left', null);
  updateFootCard('right', null);
}

async function ensurePoseLandmarker(variant = state.modelVariant) {
  if (state.poseLandmarker && state.loadedModelVariant === variant) {
    return state.poseLandmarker;
  }
  closePoseLandmarker();
  state.modelVariant = variant;
  state.loadedModelVariant = null;

  setLoading(true, `Loading MediaPipe Tasks Vision ${MEDIAPIPE_VERSION} (${variant})…`);

  if (!state.visionModule) {
    state.visionModule = await import(VISION_BUNDLE_URL);
  }
  const { FilesetResolver, PoseLandmarker } = state.visionModule;
  const vision = await FilesetResolver.forVisionTasks(WASM_BASE_URL);
  const modelAssetPath = MODEL_URLS[variant] || MODEL_URLS.lite;

  const baseOptionsCommon = { modelAssetPath };
  const commonConfig = {
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.35,
    minPosePresenceConfidence: 0.35,
    minTrackingConfidence: 0.35,
  };

  try {
    state.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
      ...commonConfig,
      baseOptions: { ...baseOptionsCommon, delegate: 'GPU' },
    });
    state.delegate = 'GPU';
  } catch (gpuErr) {
    console.warn('[AR POC] GPU delegate unavailable, falling back to CPU:', gpuErr);
    state.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
      ...commonConfig,
      baseOptions: { ...baseOptionsCommon, delegate: 'CPU' },
    });
    state.delegate = 'CPU';
  }

  state.loadedModelVariant = variant;
  if (el.metricBackend) {
    const label = variant === 'full' ? 'Full' : 'Lite';
    el.metricBackend.textContent = `${state.delegate} · ${label}`;
  }
  setLoading(false);
  return state.poseLandmarker;
}

function closePoseLandmarker() {
  if (state.poseLandmarker) {
    try {
      state.poseLandmarker.close();
    } catch (_) {
      // ignore close errors
    }
    state.poseLandmarker = null;
  }
  state.loadedModelVariant = null;
}

function stopMediaOnly() {
  state.isRunning = false;
  if (state.rafId !== null) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  state.lastVideoTime = -1;

  if (state.stream) {
    try {
      state.stream.getTracks().forEach((t) => t.stop());
    } catch (_) {
      // ignore track stop errors
    }
    state.stream = null;
  }

  if (state.simObjectUrl) {
    try {
      URL.revokeObjectURL(state.simObjectUrl);
    } catch (_) {
      // ignore
    }
    state.simObjectUrl = null;
  }

  if (el.video) {
    try {
      el.video.pause();
      el.video.srcObject = null;
      el.video.removeAttribute('src');
      el.video.load();
    } catch (_) {
      // ignore
    }
  }

  if (el.canvas) {
    const ctx = el.canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
  }
  window.dispatchEvent(new CustomEvent('vayelle:ar-anchors', {
    detail: {
      timestamp: performance.now(),
      left: { side: 'left', visible: false, confidence: 0 },
      right: { side: 'right', visible: false, confidence: 0 }
    }
  }));

  updateSourceBadge('idle');
  if (el.idleOverlay) el.idleOverlay.hidden = false;
  if (el.btnStartCam) el.btnStartCam.disabled = false;
  if (el.btnStopCam) el.btnStopCam.disabled = true;
  if (el.btnScreenshot) el.btnScreenshot.disabled = true;
}

function cleanupAllResources() {
  stopMediaOnly();
  closePoseLandmarker();
}

function getVideoContentRect(video, canvasW, canvasH) {
  const vw = video.videoWidth || canvasW;
  const vh = video.videoHeight || canvasH;
  if (!vw || !vh || !canvasW || !canvasH) {
    return { offsetX: 0, offsetY: 0, drawW: canvasW, drawH: canvasH };
  }
  const scale = Math.min(canvasW / vw, canvasH / vh);
  const drawW = vw * scale;
  const drawH = vh * scale;
  const offsetX = (canvasW - drawW) / 2;
  const offsetY = (canvasH - drawH) / 2;
  return { offsetX, offsetY, drawW, drawH };
}

function isDetected(lm, threshold) {
  return Boolean(
    lm &&
    Number.isFinite(lm.x) &&
    Number.isFinite(lm.y) &&
    (typeof lm.visibility !== 'number' || lm.visibility >= threshold)
  );
}

function fmtVis(lm) {
  if (!lm || typeof lm.visibility !== 'number') return '—';
  return lm.visibility.toFixed(2);
}

function pushPointAndComputeRms(history, x, y) {
  history.push({ x, y });
  if (history.length > 15) history.shift();
  if (history.length < 3) return null;
  let meanX = 0;
  let meanY = 0;
  for (const pt of history) {
    meanX += pt.x;
    meanY += pt.y;
  }
  meanX /= history.length;
  meanY /= history.length;
  let sumSq = 0;
  for (const pt of history) {
    const dx = pt.x - meanX;
    const dy = pt.y - meanY;
    sumSq += dx * dx + dy * dy;
  }
  return Math.sqrt(sumSq / history.length);
}

function evaluateFoot(pose, side, rect, threshold, history) {
  const idx = side === 'left'
    ? { knee: LANDMARKS.LEFT_KNEE, ankle: LANDMARKS.LEFT_ANKLE, heel: LANDMARKS.LEFT_HEEL, toe: LANDMARKS.LEFT_TOE }
    : { knee: LANDMARKS.RIGHT_KNEE, ankle: LANDMARKS.RIGHT_ANKLE, heel: LANDMARKS.RIGHT_HEEL, toe: LANDMARKS.RIGHT_TOE };

  const knee = pose ? pose[idx.knee] : null;
  const ankle = pose ? pose[idx.ankle] : null;
  const heel = pose ? pose[idx.heel] : null;
  const toe = pose ? pose[idx.toe] : null;

  const hasAnkle = isDetected(ankle, threshold);
  const hasHeel = isDetected(heel, threshold);
  const hasToe = isDetected(toe, threshold);
  const hasKnee = isDetected(knee, threshold);
  const count = (hasAnkle ? 1 : 0) + (hasHeel ? 1 : 0) + (hasToe ? 1 : 0);

  let status = 'LOST';
  if (count === 3) status = 'TRACKING';
  else if (count > 0) status = 'PARTIAL';

  const toPx = (lm) => ({
    x: rect.offsetX + lm.x * rect.drawW,
    y: rect.offsetY + lm.y * rect.drawH,
    vis: lm.visibility ?? 1,
  });

  const pts = {
    knee: hasKnee ? toPx(knee) : null,
    ankle: hasAnkle ? toPx(ankle) : null,
    heel: hasHeel ? toPx(heel) : null,
    toe: hasToe ? toPx(toe) : null,
  };

  let angleDeg = null;
  if (pts.heel && pts.toe) {
    angleDeg = Math.round((Math.atan2(pts.toe.y - pts.heel.y, pts.toe.x - pts.heel.x) * 180) / Math.PI);
  }

  let jitterPx = null;
  const anchor = pts.heel && pts.toe
    ? { x: (pts.heel.x + pts.toe.x) / 2, y: (pts.heel.y + pts.toe.y) / 2 }
    : (pts.ankle || pts.heel || pts.toe);
  if (anchor) {
    jitterPx = pushPointAndComputeRms(history, anchor.x, anchor.y);
  } else {
    history.length = 0;
  }

  return { status, raw: { ankle, heel, toe }, pts, angleDeg, jitterPx };
}

function updateFootCard(side, info) {
  const pill = side === 'left' ? el.leftStatus : el.rightStatus;
  const visA = side === 'left' ? el.leftAnkle : el.rightAnkle;
  const visH = side === 'left' ? el.leftHeel : el.rightHeel;
  const visT = side === 'left' ? el.leftToe : el.rightToe;
  const angEl = side === 'left' ? el.leftAngle : el.rightAngle;
  const jitEl = side === 'left' ? el.leftJitter : el.rightJitter;

  if (!info) {
    if (pill) {
      pill.className = 'ar-status-pill is-lost';
      pill.textContent = 'LOST';
    }
    if (visA) visA.textContent = '—';
    if (visH) visH.textContent = '—';
    if (visT) visT.textContent = '—';
    if (angEl) angEl.textContent = '—';
    if (jitEl) jitEl.textContent = '—';
    return;
  }

  if (pill) {
    pill.className = 'ar-status-pill ' + (
      info.status === 'TRACKING' ? 'is-tracking' :
      info.status === 'PARTIAL' ? 'is-partial' : 'is-lost'
    );
    pill.textContent = info.status;
  }
  if (visA) visA.textContent = fmtVis(info.raw.ankle);
  if (visH) visH.textContent = fmtVis(info.raw.heel);
  if (visT) visT.textContent = fmtVis(info.raw.toe);
  if (angEl) angEl.textContent = info.angleDeg !== null ? `${info.angleDeg}°` : '—';
  if (jitEl) jitEl.textContent = info.jitterPx !== null ? `${info.jitterPx.toFixed(1)} px` : '—';
}

function drawArrow(ctx, from, to, color) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 4) return;
  const ux = dx / len;
  const uy = dy / len;
  const tipX = to.x + ux * 16;
  const tipY = to.y + uy * 16;
  const angle = Math.atan2(uy, ux);
  const head = 10;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - head * Math.cos(angle - Math.PI / 6), tipY - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(tipX - head * Math.cos(angle + Math.PI / 6), tipY - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFootOverlay(ctx, side, info) {
  const color = FOOT_COLORS[side];
  const prefix = side === 'left' ? 'L' : 'R';
  const { pts } = info;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Optional faint dashed line to knee when lower leg is visible (Condition B)
  if (pts.knee && pts.ankle) {
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts.knee.x, pts.knee.y);
    ctx.lineTo(pts.ankle.x, pts.ankle.y);
    ctx.stroke();
    ctx.restore();
  }

  // Foot triangle connections: Ankle-Heel, Heel-Toe, Ankle-Toe
  const segments = [
    [pts.ankle, pts.heel],
    [pts.heel, pts.toe],
    [pts.ankle, pts.toe],
  ];
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  for (const [a, b] of segments) {
    if (a && b) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // Foot heading vector (Heel -> Toe)
  if (pts.heel && pts.toe) {
    drawArrow(ctx, pts.heel, pts.toe, color);
  }

  // Landmark dots + labels
  const markers = [
    [pts.ankle, `${prefix}-Ank`],
    [pts.heel, `${prefix}-Heel`],
    [pts.toe, `${prefix}-Toe`],
  ];
  ctx.font = '700 11px system-ui, sans-serif';
  for (const [pt, label] of markers) {
    if (!pt) continue;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#05070B';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(5, 7, 11, 0.78)';
    const w = ctx.measureText(label).width + 8;
    ctx.fillRect(pt.x + 8, pt.y - 10, w, 16);
    ctx.fillStyle = color;
    ctx.fillText(label, pt.x + 12, pt.y + 2);
  }
  ctx.restore();
}

function processVideoFrame() {
  if (!state.isRunning) return;

  const video = el.video;
  const canvas = el.canvas;
  if (!video || !canvas || video.readyState < 2) {
    state.rafId = requestAnimationFrame(processVideoFrame);
    return;
  }

  const cw = el.stage.clientWidth || video.videoWidth || 640;
  const ch = el.stage.clientHeight || video.videoHeight || 480;
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }

  // Only run inference when a new decoded video frame arrives
  if (video.currentTime !== state.lastVideoTime && state.poseLandmarker) {
    state.lastVideoTime = video.currentTime;
    const nowPerf = performance.now();
    let result = null;
    try {
      result = state.poseLandmarker.detectForVideo(video, nowPerf);
    } catch (err) {
      console.error('[AR POC] Inference error:', err);
    }
    const inferMs = performance.now() - nowPerf;

    // Update sliding 1-second inference FPS & latency
    const tEnd = performance.now();
    state.inferTimestamps.push(tEnd);
    while (state.inferTimestamps.length && tEnd - state.inferTimestamps[0] > 1000) {
      state.inferTimestamps.shift();
    }
    state.latencySamples.push(inferMs);
    if (state.latencySamples.length > 20) state.latencySamples.shift();
    const avgLatency = state.latencySamples.reduce((a, b) => a + b, 0) / state.latencySamples.length;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);

    const rect = getVideoContentRect(video, cw, ch);
    const pose = result && Array.isArray(result.landmarks) && result.landmarks.length > 0
      ? result.landmarks[0]
      : null;

    const leftInfo = evaluateFoot(pose, 'left', rect, state.visThreshold, state.leftHistory);
    const rightInfo = evaluateFoot(pose, 'right', rect, state.visThreshold, state.rightHistory);
    state.lastLeftStats = leftInfo;
    state.lastRightStats = rightInfo;

    drawFootOverlay(ctx, 'left', leftInfo);
    drawFootOverlay(ctx, 'right', rightInfo);

    // Check left/right X-inversion (in first-person top-down POV, left foot should stay left of right foot)
    const lAnchor = leftInfo.pts.ankle || leftInfo.pts.heel;
    const rAnchor = rightInfo.pts.ankle || rightInfo.pts.heel;
    const isSwapped = Boolean(lAnchor && rAnchor && lAnchor.x > rAnchor.x + 8);
    if (isSwapped && !state.wasSwapped) {
      state.swapCount += 1;
    }
    state.wasSwapped = isSwapped;
    if (el.swapBanner) el.swapBanner.hidden = !isSwapped && state.swapCount === 0;
    if (el.swapCount) el.swapCount.textContent = String(state.swapCount);

    // Update totals
    state.totalFrames += 1;
    if (leftInfo.status === 'TRACKING' && rightInfo.status === 'TRACKING') {
      state.bothFeetFrames += 1;
    }
    const bothPct = Math.round((state.bothFeetFrames / Math.max(1, state.totalFrames)) * 100);

    if (el.metricInferFps) el.metricInferFps.textContent = state.inferTimestamps.length.toFixed(1);
    if (el.metricLatencyMs) el.metricLatencyMs.textContent = `${avgLatency.toFixed(1)} ms`;
    if (el.metricBothPct) el.metricBothPct.textContent = `${bothPct}%`;
    if (el.metricFrames) el.metricFrames.textContent = String(state.totalFrames);

    updateFootCard('left', leftInfo);
    updateFootCard('right', rightInfo);

    const toAnchorPayload = (side, info) => {
      const hasHeel = Boolean(info.raw.heel && info.pts.heel);
      const hasToe = Boolean(info.raw.toe && info.pts.toe);
      const visA = info.raw.ankle && typeof info.raw.ankle.visibility === 'number' ? info.raw.ankle.visibility : 0;
      const visH = info.raw.heel && typeof info.raw.heel.visibility === 'number' ? info.raw.heel.visibility : 0;
      const visT = info.raw.toe && typeof info.raw.toe.visibility === 'number' ? info.raw.toe.visibility : 0;
      return {
        side,
        heel: hasHeel ? { x: info.raw.heel.x, y: info.raw.heel.y } : null,
        toe: hasToe ? { x: info.raw.toe.x, y: info.raw.toe.y } : null,
        ankle: info.raw.ankle && info.pts.ankle ? { x: info.raw.ankle.x, y: info.raw.ankle.y } : null,
        confidence: hasHeel && hasToe ? Math.min(visH || 1, visT || 1, visA || 1) : 0,
        visible: hasHeel && hasToe
      };
    };
    window.dispatchEvent(new CustomEvent('vayelle:ar-anchors', {
      detail: {
        timestamp: performance.now(),
        cameraPitchRad: state.condition === 'B' ? 0.55 : 0,
        viewportRect: { offsetX: rect.offsetX, offsetY: rect.offsetY, drawW: rect.drawW, drawH: rect.drawH, canvasW: cw, canvasH: ch },
        left: toAnchorPayload('left', leftInfo),
        right: toAnchorPayload('right', rightInfo)
      }
    }));
  }

  state.rafId = requestAnimationFrame(processVideoFrame);
}

async function startRearCamera() {
  hideBanner();
  if (!window.isSecureContext) {
    showBanner(
      'HTTPS or localhost required',
      'Browsers block getUserMedia() camera access on insecure HTTP origins. Open this page via HTTPS (or localhost) on your mobile device.'
    );
    return;
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    showBanner(
      'Camera API unavailable',
      'This browser does not support navigator.mediaDevices.getUserMedia().'
    );
    return;
  }

  stopMediaOnly();
  resetStats();
  if (el.btnStartCam) el.btnStartCam.disabled = true;

  try {
    await ensurePoseLandmarker(state.modelVariant);
    setLoading(true, 'Requesting rear camera permission…');

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
    } catch (envErr) {
      if (envErr && (envErr.name === 'NotAllowedError' || envErr.name === 'PermissionDeniedError')) {
        throw envErr;
      }
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }

    state.stream = stream;
    el.video.srcObject = stream;
    await el.video.play();

    setLoading(false);
    if (el.idleOverlay) el.idleOverlay.hidden = true;
    updateSourceBadge('live');
    if (el.btnStopCam) el.btnStopCam.disabled = false;
    if (el.btnScreenshot) el.btnScreenshot.disabled = false;

    state.isRunning = true;
    state.rafId = requestAnimationFrame(processVideoFrame);
  } catch (err) {
    setLoading(false);
    stopMediaOnly();
    const name = err && err.name ? err.name : 'Error';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      showBanner('Camera permission denied', 'Allow camera access in your browser site settings and tap Start Rear Camera again.');
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      showBanner('No camera found', 'No active camera device was detected. You can also test a recorded video in Diagnostics below.');
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      showBanner('Camera busy', 'Another application or browser tab is currently holding the camera.');
    } else {
      showBanner('Initialization failed', `${name}: ${err && err.message ? err.message : 'Unable to start camera or MediaPipe model.'}`);
    }
  }
}

async function startSimulatedVideo(file) {
  if (!file) return;
  hideBanner();
  stopMediaOnly();
  resetStats();

  try {
    await ensurePoseLandmarker(state.modelVariant);
    const url = URL.createObjectURL(file);
    state.simObjectUrl = url;
    el.video.loop = true;
    el.video.src = url;
    await el.video.play();

    if (el.idleOverlay) el.idleOverlay.hidden = true;
    updateSourceBadge('sim');
    if (el.btnStopCam) el.btnStopCam.disabled = false;
    if (el.btnScreenshot) el.btnScreenshot.disabled = false;

    showBanner(
      'Simulated Video Mode',
      'Running on an uploaded video file (not live mobile camera).',
      true
    );

    state.isRunning = true;
    state.rafId = requestAnimationFrame(processVideoFrame);
  } catch (err) {
    setLoading(false);
    stopMediaOnly();
    showBanner('Video test failed', err && err.message ? err.message : 'Could not decode video or initialize MediaPipe.');
  }
}

function saveTestScreenshot() {
  if (!el.video || !el.canvas) return;
  const w = el.canvas.width || 640;
  const h = el.canvas.height || 480;
  const headerH = 58;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h + headerH;
  const ctx = out.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#0B0F17';
  ctx.fillRect(0, 0, out.width, out.height);

  // Header metadata bar
  ctx.fillStyle = '#131A26';
  ctx.fillRect(0, 0, out.width, headerH);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 13px system-ui, sans-serif';
  const condLabel = state.condition === 'A' ? 'Condition A (Top-Down Feet Only)' : 'Condition B (Angled Lower Legs)';
  const srcLabel = state.sourceMode === 'live' ? 'LIVE MOBILE/CAM' : 'SIMULATED VIDEO';
  ctx.fillText(`VAYELLE AR POC · ${condLabel} · ${srcLabel}`, 12, 22);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 12px system-ui, sans-serif';
  const lStatus = state.lastLeftStats ? state.lastLeftStats.status : 'LOST';
  const rStatus = state.lastRightStats ? state.lastRightStats.status : 'LOST';
  const fpsTxt = el.metricInferFps ? el.metricInferFps.textContent : '0.0';
  const bothTxt = el.metricBothPct ? el.metricBothPct.textContent : '0%';
  ctx.fillText(
    `FPS: ${fpsTxt} | Both: ${bothTxt} | L: ${lStatus} | R: ${rStatus} | ${new Date().toISOString()}`,
    12,
    43
  );

  // Composite video + overlay
  const rect = getVideoContentRect(el.video, w, h);
  ctx.drawImage(el.video, rect.offsetX, headerH + rect.offsetY, rect.drawW, rect.drawH);
  ctx.drawImage(el.canvas, 0, headerH, w, h);

  const link = document.createElement('a');
  link.download = `vayelle_ar_poc_cond${state.condition}_${Date.now()}.png`;
  link.href = out.toDataURL('image/png');
  link.click();
}

// Event bindings
el.condBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const cond = btn.dataset.condition === 'B' ? 'B' : 'A';
    state.condition = cond;
    el.condBtns.forEach((b) => {
      const active = b.dataset.condition === cond;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    resetStats();
  });
});

if (el.btnStartCam) el.btnStartCam.addEventListener('click', startRearCamera);
if (el.btnStopCam) el.btnStopCam.addEventListener('click', stopMediaOnly);
if (el.btnScreenshot) el.btnScreenshot.addEventListener('click', saveTestScreenshot);
if (el.btnResetStats) el.btnResetStats.addEventListener('click', resetStats);

if (el.selModelVariant) {
  el.selModelVariant.addEventListener('change', async (e) => {
    const nextVariant = e.target.value === 'full' ? 'full' : 'lite';
    state.modelVariant = nextVariant;
    if (state.isRunning) {
      try {
        await ensurePoseLandmarker(nextVariant);
        resetStats();
      } catch (err) {
        showBanner('Model switch failed', err && err.message ? err.message : 'Unable to switch MediaPipe model.');
      }
    }
  });
}

if (el.selVisThreshold) {
  el.selVisThreshold.addEventListener('change', (e) => {
    const val = parseFloat(e.target.value);
    state.visThreshold = Number.isFinite(val) ? val : 0.50;
  });
}

if (el.inputTestVideo) {
  el.inputTestVideo.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) startSimulatedVideo(file);
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cleanupAllResources();
  }
});
window.addEventListener('pagehide', cleanupAllResources);
window.addEventListener('beforeunload', cleanupAllResources);
