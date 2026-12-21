/**
 * VAYELLE Phase 2C — User-Facing AR Shoe Try-On Controller
 *
 * Connects:
 *   - Rear mobile camera (`getUserMedia`, client-side only)
 *   - Pinned MediaPipe PoseLandmarker 1.5.0 (`pose_landmarker_full`, GPU->CPU fallback)
 *   - Decoupled `vayelle:ar-anchors` event bridge
 *   - Existing `VayelleArShoeRenderer` (Phase 2B)
 *
 * Never displays fake/frozen tracking when confidence is low or feet leave frame.
 */
/* global VayelleArShoeRenderer */

const MEDIAPIPE_VERSION = '1.5.0';
const VISION_BUNDLE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/vision_bundle.mjs`;
const WASM_BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const POSE_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';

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

const MIN_VISIBILITY = 0.45;
const MIN_FOOT_SPAN_NORM = 0.04;

const DEBUG_MODE = new URLSearchParams(window.location.search).get('debug') === '1';

const state = {
  selectedShoeId: window.VAYELLE_AR_INITIAL_SHOE_ID || 'genwear-adidas-samba-og',
  renderer: null,
  poseLandmarker: null,
  visionModule: null,
  stream: null,
  rafId: null,
  isLive: false,
  lastVideoTime: -1,
  delegate: 'Pending',
  inferTimestamps: [],
  latencySamples: [],
  glbStatus: 'idle',
  lastTrackState: 'LOST',
  lastLeftRaw: null,
  lastRightRaw: null,
};

const el = {
  stage: document.getElementById('arTryonStage'),
  video: document.getElementById('arTryonVideo'),
  canvas3d: document.getElementById('arTryon3dCanvas'),
  debugCanvas: document.getElementById('arDebugCanvas'),
  debugHud: document.getElementById('arDebugHud'),
  shoeTitle: document.getElementById('arShoeTitle'),
  trackPill: document.getElementById('arTrackPill'),
  trackingHint: document.getElementById('arTrackingHint'),
  startOverlay: document.getElementById('arStartOverlay'),
  startThumb: document.getElementById('arStartThumb'),
  startShoeName: document.getElementById('arStartShoeName'),
  startShoeMeta: document.getElementById('arStartShoeMeta'),
  errorCard: document.getElementById('arErrorCard'),
  errorTitle: document.getElementById('arErrorTitle'),
  errorBody: document.getElementById('arErrorBody'),
  loader: document.getElementById('arLoader'),
  loaderText: document.getElementById('arLoaderText'),
  btnStart: document.getElementById('btnArStart'),
  btnStop: document.getElementById('btnArStop'),
  btnRetry: document.getElementById('btnArRetry'),
  btnExit: document.getElementById('btnArExit'),
  carouselCards: Array.from(document.querySelectorAll('.vy-ar-shoe-card')),
};

function setLoading(active, msg = 'Preparing AR experience…') {
  if (!el.loader) return;
  if (el.loaderText) el.loaderText.textContent = msg;
  el.loader.hidden = !active;
}

function showError(title, body) {
  if (el.startOverlay) el.startOverlay.hidden = true;
  if (el.trackingHint) el.trackingHint.hidden = true;
  if (el.errorTitle) el.errorTitle.textContent = title;
  if (el.errorBody) el.errorBody.textContent = body;
  if (el.errorCard) el.errorCard.hidden = false;
}

function hideError() {
  if (el.errorCard) el.errorCard.hidden = true;
}

function setTrackStatus(mode) {
  if (!el.trackPill) return;
  el.trackPill.className = 'vy-ar-track-pill';
  if (mode === 'both') {
    el.trackPill.classList.add('is-tracking');
    el.trackPill.textContent = 'Both Feet';
  } else if (mode === 'one') {
    el.trackPill.classList.add('is-partial');
    el.trackPill.textContent = '1 Foot';
  } else if (mode === 'lost') {
    el.trackPill.classList.add('is-lost');
    el.trackPill.textContent = 'Searching';
  } else {
    el.trackPill.classList.add('is-ready');
    el.trackPill.textContent = 'Ready';
  }
}

function getCoverViewportRect(video, canvasW, canvasH) {
  // Matches CSS object-fit: cover so normalized [0..1] landmarks align with rendered pixels
  const vw = video.videoWidth || canvasW;
  const vh = video.videoHeight || canvasH;
  if (!vw || !vh || !canvasW || !canvasH) {
    return { offsetX: 0, offsetY: 0, drawW: canvasW, drawH: canvasH, canvasW, canvasH };
  }
  const scale = Math.max(canvasW / vw, canvasH / vh);
  const drawW = vw * scale;
  const drawH = vh * scale;
  const offsetX = (canvasW - drawW) / 2;
  const offsetY = (canvasH - drawH) / 2;
  return { offsetX, offsetY, drawW, drawH, canvasW, canvasH };
}

function isLandmarkConfident(lm) {
  return Boolean(
    lm &&
    Number.isFinite(lm.x) &&
    Number.isFinite(lm.y) &&
    lm.x >= -0.05 && lm.x <= 1.05 &&
    lm.y >= -0.05 && lm.y <= 1.05 &&
    (typeof lm.visibility !== 'number' || lm.visibility >= MIN_VISIBILITY)
  );
}

function extractFootAnchor(pose, side) {
  if (!pose) {
    return { side, heel: null, toe: null, ankle: null, confidence: 0, visible: false };
  }
  const idx = side === 'left'
    ? { knee: LANDMARKS.LEFT_KNEE, ankle: LANDMARKS.LEFT_ANKLE, heel: LANDMARKS.LEFT_HEEL, toe: LANDMARKS.LEFT_TOE }
    : { knee: LANDMARKS.RIGHT_KNEE, ankle: LANDMARKS.RIGHT_ANKLE, heel: LANDMARKS.RIGHT_HEEL, toe: LANDMARKS.RIGHT_TOE };

  const heel = pose[idx.heel];
  const toe = pose[idx.toe];
  const ankle = pose[idx.ankle];
  const knee = pose[idx.knee];

  if (!isLandmarkConfident(heel) || !isLandmarkConfident(toe)) {
    return { side, heel: null, toe: null, ankle: null, confidence: 0, visible: false };
  }

  const span = Math.hypot(toe.x - heel.x, toe.y - heel.y);
  if (span < MIN_FOOT_SPAN_NORM) {
    return { side, heel: null, toe: null, ankle: null, confidence: 0, visible: false };
  }

  const vHeel = typeof heel.visibility === 'number' ? heel.visibility : 1;
  const vToe = typeof toe.visibility === 'number' ? toe.visibility : 1;
  const vAnkle = isLandmarkConfident(ankle) && typeof ankle.visibility === 'number' ? ankle.visibility : vHeel;

  return {
    side,
    heel: { x: heel.x, y: heel.y },
    toe: { x: toe.x, y: toe.y },
    ankle: isLandmarkConfident(ankle) ? { x: ankle.x, y: ankle.y } : null,
    hasKnee: isLandmarkConfident(knee),
    confidence: Math.min(vHeel, vToe, vAnkle),
    visible: true,
  };
}

async function initPoseLandmarker() {
  if (state.poseLandmarker) return state.poseLandmarker;
  setLoading(true, 'Loading foot tracking model…');
  if (!state.visionModule) {
    state.visionModule = await import(VISION_BUNDLE_URL);
  }
  const { FilesetResolver, PoseLandmarker } = state.visionModule;
  const vision = await FilesetResolver.forVisionTasks(WASM_BASE_URL);

  const opts = {
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.35,
    minPosePresenceConfidence: 0.35,
    minTrackingConfidence: 0.35,
  };

  try {
    state.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
      ...opts,
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: 'GPU' },
    });
    state.delegate = 'GPU · Full';
  } catch (gpuErr) {
    console.warn('[VAYELLE AR] GPU delegate unavailable, falling back to CPU:', gpuErr);
    state.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
      ...opts,
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: 'CPU' },
    });
    state.delegate = 'CPU · Full';
  }
  return state.poseLandmarker;
}

function initRenderer() {
  if (state.renderer || !el.canvas3d || typeof VayelleArShoeRenderer !== 'function') {
    return Promise.resolve();
  }
  state.renderer = new VayelleArShoeRenderer(el.canvas3d, el.stage);
  state.glbStatus = 'loading';
  return state.renderer.loadShoe(state.selectedShoeId).then((prof) => {
    state.glbStatus = prof ? `ready (${prof.displayName})` : 'ready';
    return prof;
  }).catch((err) => {
    state.glbStatus = `error (${err && err.message ? err.message : 'failed'})`;
    throw err;
  });
}

function fmtVis(lm) {
  return lm && typeof lm.visibility === 'number' ? lm.visibility.toFixed(2) : '—';
}

function renderDebugOverlay(pose, viewportRect, left, right) {
  if (!DEBUG_MODE) return;
  if (el.debugCanvas && el.stage) {
    el.debugCanvas.hidden = false;
    const cw = el.stage.clientWidth || 360;
    const ch = el.stage.clientHeight || 640;
    if (el.debugCanvas.width !== cw || el.debugCanvas.height !== ch) {
      el.debugCanvas.width = cw;
      el.debugCanvas.height = ch;
    }
    const ctx = el.debugCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, cw, ch);
      if (pose && viewportRect) {
        const toPx = (lm) => ({
          x: viewportRect.offsetX + lm.x * viewportRect.drawW,
          y: viewportRect.offsetY + lm.y * viewportRect.drawH,
        });
        const drawSide = (idxs, color, tag) => {
          const ank = pose[idxs[0]];
          const hl = pose[idxs[1]];
          const toe = pose[idxs[2]];
          ctx.strokeStyle = color;
          ctx.fillStyle = color;
          ctx.lineWidth = 2;
          if (hl && toe && isLandmarkConfident(hl) && isLandmarkConfident(toe)) {
            const pH = toPx(hl);
            const pT = toPx(toe);
            ctx.beginPath();
            ctx.moveTo(pH.x, pH.y);
            ctx.lineTo(pT.x, pT.y);
            ctx.stroke();
          }
          [[ank, 'A'], [hl, 'H'], [toe, 'T']].forEach(([lm, lbl]) => {
            if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.y)) return;
            const p = toPx(lm);
            ctx.globalAlpha = isLandmarkConfident(lm) ? 1.0 : 0.35;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = '700 10px monospace';
            ctx.fillText(`${tag}-${lbl}:${fmtVis(lm)}`, p.x + 6, p.y + 3);
            ctx.globalAlpha = 1.0;
          });
        };
        drawSide([LANDMARKS.LEFT_ANKLE, LANDMARKS.LEFT_HEEL, LANDMARKS.LEFT_TOE], '#38bdf8', 'L');
        drawSide([LANDMARKS.RIGHT_ANKLE, LANDMARKS.RIGHT_HEEL, LANDMARKS.RIGHT_TOE], '#f59e0b', 'R');
      }
    }
  }

  if (el.debugHud) {
    el.debugHud.hidden = false;
    const vw = el.video && el.video.videoWidth ? el.video.videoWidth : 0;
    const vh = el.video && el.video.videoHeight ? el.video.videoHeight : 0;
    const cw = el.stage ? el.stage.clientWidth : 0;
    const ch = el.stage ? el.stage.clientHeight : 0;
    const fps = state.inferTimestamps.length;
    const avgLat = state.latencySamples.length
      ? (state.latencySamples.reduce((a, b) => a + b, 0) / state.latencySamples.length).toFixed(1)
      : '—';
    const rs = state.renderer ? state.renderer.getStats() : null;
    const lt = rs && rs.leftTarget ? `${rs.leftTarget.visible ? 'ON' : 'OFF'} (${rs.leftTarget.x},${rs.leftTarget.y}) s=${rs.leftTarget.scale} ${rs.leftTarget.angleDeg ?? '—'}°` : '—';
    const rt = rs && rs.rightTarget ? `${rs.rightTarget.visible ? 'ON' : 'OFF'} (${rs.rightTarget.x},${rs.rightTarget.y}) s=${rs.rightTarget.scale} ${rs.rightTarget.angleDeg ?? '—'}°` : '—';
    const lRaw = state.lastLeftRaw || {};
    const rRaw = state.lastRightRaw || {};
    const profTxt = rs && rs.profile ? `${rs.profile.shoeId} (${rs.profile.nativeFoot}, ×${rs.profile.scaleMultiplier})` : state.selectedShoeId;

    el.debugHud.textContent =
      `CAM: ${state.isLive ? 'LIVE' : 'IDLE'} ${vw}×${vh} | STAGE: ${cw}×${ch} | DPR: ${(window.devicePixelRatio || 1).toFixed(2)}\n` +
      `MP: ${state.delegate} | STATE: ${state.lastTrackState} | FPS: ${fps} | LAT: ${avgLat} ms\n` +
      `L-VIS A:${fmtVis(lRaw.ankle)} H:${fmtVis(lRaw.heel)} T:${fmtVis(lRaw.toe)} c:${(left ? left.confidence : 0).toFixed(2)}\n` +
      `R-VIS A:${fmtVis(rRaw.ankle)} H:${fmtVis(rRaw.heel)} T:${fmtVis(rRaw.toe)} c:${(right ? right.confidence : 0).toFixed(2)}\n` +
      `L-ANC: ${lt}\n` +
      `R-ANC: ${rt}\n` +
      `GLB: ${state.glbStatus} | ${profTxt} | disp:${rs ? rs.disposedModels : 0}`;
  }
}

function dispatchClearedAnchors() {
  window.dispatchEvent(new CustomEvent('vayelle:ar-anchors', {
    detail: {
      timestamp: performance.now(),
      left: { side: 'left', visible: false, confidence: 0 },
      right: { side: 'right', visible: false, confidence: 0 },
    },
  }));
}

function processFrame() {
  if (!state.isLive) return;
  const video = el.video;
  const canvas3d = el.canvas3d;

  if (!video || !canvas3d || video.readyState < 2) {
    state.rafId = requestAnimationFrame(processFrame);
    return;
  }

  if (video.currentTime !== state.lastVideoTime && state.poseLandmarker) {
    state.lastVideoTime = video.currentTime;
    const nowPerf = performance.now();
    let result = null;
    try {
      result = state.poseLandmarker.detectForVideo(video, nowPerf);
    } catch (err) {
      console.error('[VAYELLE AR] Pose inference error:', err);
    }
    const inferMs = performance.now() - nowPerf;
    const tEnd = performance.now();
    state.inferTimestamps.push(tEnd);
    while (state.inferTimestamps.length && tEnd - state.inferTimestamps[0] > 1000) {
      state.inferTimestamps.shift();
    }
    state.latencySamples.push(inferMs);
    if (state.latencySamples.length > 20) state.latencySamples.shift();

    const pose = result && Array.isArray(result.landmarks) && result.landmarks.length > 0
      ? result.landmarks[0]
      : null;

    state.lastLeftRaw = pose ? { ankle: pose[LANDMARKS.LEFT_ANKLE], heel: pose[LANDMARKS.LEFT_HEEL], toe: pose[LANDMARKS.LEFT_TOE] } : null;
    state.lastRightRaw = pose ? { ankle: pose[LANDMARKS.RIGHT_ANKLE], heel: pose[LANDMARKS.RIGHT_HEEL], toe: pose[LANDMARKS.RIGHT_TOE] } : null;

    let left = extractFootAnchor(pose, 'left');
    let right = extractFootAnchor(pose, 'right');

    // Only guard against L/R X-inversion when feet are primarily separated horizontally (not sideways/stacked vertically)
    if (left.visible && right.visible && left.ankle && right.ankle) {
      const dxAnk = left.ankle.x - right.ankle.x;
      const dyAnk = Math.abs(left.ankle.y - right.ankle.y);
      if (Math.abs(dxAnk) > dyAnk && dxAnk > 0.08) {
        const tmp = left;
        left = { ...right, side: 'left' };
        right = { ...tmp, side: 'right' };
      }
    }

    const cw = el.stage ? el.stage.clientWidth : (canvas3d.clientWidth || 640);
    const ch = el.stage ? el.stage.clientHeight : (canvas3d.clientHeight || 480);
    const viewportRect = getCoverViewportRect(video, cw, ch);
    const angledView = Boolean((left.visible && left.hasKnee) || (right.visible && right.hasKnee));

    window.dispatchEvent(new CustomEvent('vayelle:ar-anchors', {
      detail: {
        timestamp: performance.now(),
        cameraPitchRad: angledView ? 0.45 : 0.12,
        viewportRect,
        left,
        right,
      },
    }));

    if (left.visible && right.visible) {
      state.lastTrackState = 'TRACKING';
      setTrackStatus('both');
      if (el.trackingHint) el.trackingHint.hidden = true;
    } else if (left.visible || right.visible) {
      state.lastTrackState = 'PARTIAL';
      setTrackStatus('one');
      if (el.trackingHint) el.trackingHint.hidden = true;
    } else {
      state.lastTrackState = 'LOST';
      setTrackStatus('lost');
      if (el.trackingHint) el.trackingHint.hidden = false;
    }

    renderDebugOverlay(pose, viewportRect, left, right);
  }

  state.rafId = requestAnimationFrame(processFrame);
}

function stopCameraSession() {
  state.isLive = false;
  if (state.rafId !== null) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  state.lastVideoTime = -1;

  if (state.stream) {
    try {
      state.stream.getTracks().forEach((t) => t.stop());
    } catch (_) {
      // ignore stop errors
    }
    state.stream = null;
  }

  if (el.video) {
    try {
      el.video.pause();
      el.video.srcObject = null;
    } catch (_) {
      // ignore detach errors
    }
  }

  dispatchClearedAnchors();
  state.inferTimestamps = [];
  state.latencySamples = [];
  state.lastTrackState = 'LOST';
  state.lastLeftRaw = null;
  state.lastRightRaw = null;
  if (el.debugCanvas) {
    const dctx = el.debugCanvas.getContext('2d');
    if (dctx) dctx.clearRect(0, 0, el.debugCanvas.width, el.debugCanvas.height);
  }
  if (DEBUG_MODE) renderDebugOverlay(null, null, null, null);
  setTrackStatus('ready');
  if (el.trackingHint) el.trackingHint.hidden = true;
  if (el.btnStop) el.btnStop.hidden = true;
  if (el.startOverlay) el.startOverlay.hidden = false;
}

function cleanupAll() {
  stopCameraSession();
  if (state.poseLandmarker) {
    try {
      state.poseLandmarker.close();
    } catch (_) {
      // ignore close errors
    }
    state.poseLandmarker = null;
  }
  if (state.renderer) {
    state.renderer.dispose();
    state.renderer = null;
  }
}

async function startArExperience() {
  hideError();
  if (!window.isSecureContext) {
    showError(
      'HTTPS connection required',
      'Mobile browsers require HTTPS (or localhost) to access the rear camera. Please reopen VAYELLE over HTTPS.'
    );
    return;
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    showError(
      'Browser unsupported',
      'This browser does not support live camera access via getUserMedia. Please try Safari on iOS or Chrome on Android.'
    );
    return;
  }

  try {
    await Promise.all([initPoseLandmarker(), initRenderer()]);
    setLoading(true, 'Requesting camera permission…');

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 640 },
          height: { ideal: 480 },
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
    if (el.startOverlay) el.startOverlay.hidden = true;
    if (el.btnStop) el.btnStop.hidden = false;
    setTrackStatus('lost');
    if (el.trackingHint) el.trackingHint.hidden = false;

    state.isLive = true;
    state.rafId = requestAnimationFrame(processFrame);
  } catch (err) {
    setLoading(false);
    stopCameraSession();
    const name = err && err.name ? err.name : 'Error';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      showError(
        'Camera permission denied',
        'Allow camera access in your browser site settings and tap Try Again to launch AR Shoe Try-On.'
      );
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      showError(
        'No camera detected',
        'We could not find an active camera on this device.'
      );
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      showError(
        'Camera is in use',
        'Another app or browser tab is using your camera. Close it and tap Try Again.'
      );
    } else {
      showError(
        'Could not start AR',
        `${name}: ${err && err.message ? err.message : 'Unable to initialize camera or 3D tracking.'}`
      );
    }
  }
}

async function selectShoe(card) {
  const nextId = card && card.dataset ? card.dataset.shoeId : '';
  if (!nextId) return;
  state.selectedShoeId = nextId;

  el.carouselCards.forEach((btn) => {
    const active = btn.dataset.shoeId === nextId;
    btn.classList.toggle('is-selected', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  if (el.shoeTitle && card.dataset.shoeName) {
    el.shoeTitle.textContent = card.dataset.shoeName;
  }
  if (el.startShoeName && card.dataset.shoeName) {
    el.startShoeName.textContent = card.dataset.shoeName;
  }
  if (el.startShoeMeta && card.dataset.shoeCategory && card.dataset.shoePrice) {
    el.startShoeMeta.textContent = `${card.dataset.shoeCategory} · ৳${card.dataset.shoePrice}`;
  }
  if (el.startThumb && card.dataset.shoeThumb) {
    el.startThumb.src = card.dataset.shoeThumb;
    if (card.dataset.shoeName) el.startThumb.alt = card.dataset.shoeName;
  }

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('shoe_id', nextId);
    window.history.replaceState({}, '', url.toString());
  } catch (_) {
    // ignore history errors
  }

  if (state.renderer) {
    state.glbStatus = 'loading';
    setLoading(true, `Switching to ${card.dataset.shoeName || 'shoe'}…`);
    try {
      const prof = await state.renderer.loadShoe(nextId);
      state.glbStatus = prof ? `ready (${prof.displayName})` : 'ready';
    } catch (err) {
      state.glbStatus = `error (${err && err.message ? err.message : 'failed'})`;
      console.error('[VAYELLE AR] Shoe load failed:', err);
    } finally {
      setLoading(false);
    }
    if (DEBUG_MODE) renderDebugOverlay(null, null, null, null);
  }
}

// Decoupled anchor bridge -> Phase 2B VayelleArShoeRenderer
window.addEventListener('vayelle:ar-anchors', (evt) => {
  if (!state.renderer || !evt || !evt.detail) return;
  state.renderer.updateAnchors(evt.detail);
});

if (el.btnStart) el.btnStart.addEventListener('click', startArExperience);
if (el.btnRetry) el.btnRetry.addEventListener('click', startArExperience);
if (el.btnStop) el.btnStop.addEventListener('click', stopCameraSession);
if (el.btnExit) {
  el.btnExit.addEventListener('click', () => {
    cleanupAll();
  });
}

el.carouselCards.forEach((card) => {
  card.addEventListener('click', () => selectShoe(card));
});

// Preload initial 3D model so first Start AR click feels responsive
if (DEBUG_MODE) {
  renderDebugOverlay(null, null, null, null);
}
initRenderer().catch((err) => {
  console.warn('[VAYELLE AR] Initial 3D preload deferred:', err);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.isLive) {
    stopCameraSession();
  }
});
window.addEventListener('pagehide', cleanupAll);
window.addEventListener('beforeunload', cleanupAll);

window.VayelleArTryOn = {
  getRenderer: () => state.renderer,
  stopCamera: stopCameraSession,
};
