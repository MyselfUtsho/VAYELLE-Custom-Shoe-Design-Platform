/**
 * VAYELLE x Snap Camera Kit Web SDK — Isolated Prototype Controller
 *
 * Pinned to @snap/camera-kit@1.24.1 via jsDelivr ESM CDN.
 * Never hardcodes credentials; reads environment config from window.VAYELLE_SNAP_CONFIG
 * or optional session-only form inputs.
 */

const SNAP_SDK_VERSION = '1.24.1';
const SNAP_SDK_URL = `https://cdn.jsdelivr.net/npm/@snap/camera-kit@${SNAP_SDK_VERSION}/+esm`;

const cfg = window.VAYELLE_SNAP_CONFIG || { apiToken: '', lensGroupId: '', multiShoeLensId: '', mode: 'unconfigured', selectedShoeId: '', shoes: [] };

const state = {
  sdk: null,
  cameraKit: null,
  session: null,
  stream: null,
  lenses: [],
  activeShoeId: cfg.selectedShoeId || (cfg.shoes && cfg.shoes[0] && cfg.shoes[0].shoe_id) || 'genwear-adidas-samba-og',
  isLive: false,
};

const el = {
  canvas: document.getElementById('snapArCanvas'),
  shoeTitle: document.getElementById('snapShoeTitle'),
  statusPill: document.getElementById('snapStatusPill'),
  noticeBanner: document.getElementById('snapNoticeBanner'),
  startOverlay: document.getElementById('snapStartOverlay'),
  loader: document.getElementById('snapLoader'),
  loaderText: document.getElementById('snapLoaderText'),
  btnStart: document.getElementById('btnSnapStart'),
  btnStop: document.getElementById('btnSnapStop'),
  btnExit: document.getElementById('btnSnapExit'),
  inputToken: document.getElementById('inputSnapApiToken'),
  inputGroupId: document.getElementById('inputSnapGroupId'),
  inputLensId: document.getElementById('inputSnapLensId'),
  carouselCards: Array.from(document.querySelectorAll('.vy-snap-shoe-card')),
};

function showNotice(msg, ms = 0) {
  if (!el.noticeBanner) return;
  el.noticeBanner.textContent = msg;
  el.noticeBanner.hidden = false;
  if (ms > 0) {
    setTimeout(() => {
      if (el.noticeBanner.textContent === msg) el.noticeBanner.hidden = true;
    }, ms);
  }
}

function hideNotice() {
  if (el.noticeBanner) el.noticeBanner.hidden = true;
}

function setLoading(active, msg = 'Loading Snap Camera Kit Web…') {
  if (!el.loader) return;
  if (el.loaderText) el.loaderText.textContent = msg;
  el.loader.hidden = !active;
}

function setStatus(mode, text) {
  if (!el.statusPill) return;
  el.statusPill.className = 'vy-snap-status-pill';
  el.statusPill.classList.add(mode === 'live' ? 'is-live' : mode === 'error' ? 'is-error' : 'is-ready');
  el.statusPill.textContent = text;
}

function getCredentials() {
  const apiToken = (el.inputToken ? el.inputToken.value.trim() : '') || (cfg.apiToken || '').trim();
  const lensGroupId = (el.inputGroupId ? el.inputGroupId.value.trim() : '') || (cfg.lensGroupId || '').trim();
  const manualLensId = el.inputLensId ? el.inputLensId.value.trim() : '';
  return { apiToken, lensGroupId, manualLensId };
}

function findLensForShoe(shoeId, manualLensId) {
  if (!state.lenses.length) return null;
  if (manualLensId) {
    const manual = state.lenses.find((l) => l.id === manualLensId);
    if (manual) return { lens: manual, isMultiShoe: false };
  }
  const card = el.carouselCards.find((c) => c.dataset.shoeId === shoeId);
  const targetLensId = card && card.dataset ? card.dataset.lensId : '';
  if (targetLensId) {
    const matched = state.lenses.find((l) => l.id === targetLensId);
    if (matched) return { lens: matched, isMultiShoe: false };
  }
  const multiId = (cfg.multiShoeLensId || '').trim();
  if (multiId) {
    const multi = state.lenses.find((l) => l.id === multiId);
    if (multi) return { lens: multi, isMultiShoe: true };
  }
  return { lens: state.lenses[0], isMultiShoe: Boolean(multiId && state.lenses[0].id === multiId) };
}

async function applyLensForShoe(session, shoeId, manualLensId) {
  const match = findLensForShoe(shoeId, manualLensId);
  if (!match || !match.lens) {
    return null;
  }
  if (match.isMultiShoe) {
    try {
      await session.applyLens(match.lens, { launchParams: { shoe_id: shoeId } });
    } catch (_) {
      await session.applyLens(match.lens);
    }
  } else {
    await session.applyLens(match.lens);
  }
  return match;
}

function formatCameraError(err) {
  const name = err && err.name ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Allow camera access in your browser settings and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'The camera is currently in use by another app. Close it and try again.';
  }
  return err && err.message ? err.message : 'Unable to start Snap Camera Kit Web.';
}

async function loadSnapSdk() {
  if (state.sdk) return state.sdk;
  setLoading(true, `Loading @snap/camera-kit@${SNAP_SDK_VERSION}…`);
  state.sdk = await import(SNAP_SDK_URL);
  return state.sdk;
}

async function stopSnapSession() {
  state.isLive = false;
  if (state.session) {
    try {
      await state.session.pause();
    } catch (_) {
      // ignore
    }
    try {
      await state.session.destroy();
    } catch (_) {
      // ignore
    }
    state.session = null;
  }
  if (state.stream) {
    try {
      state.stream.getTracks().forEach((t) => t.stop());
    } catch (_) {
      // ignore
    }
    state.stream = null;
  }
  state.lenses = [];
  if (el.btnStop) el.btnStop.hidden = true;
  if (el.startOverlay) el.startOverlay.hidden = false;
  setStatus('ready', 'Ready');
}

async function startSnapAr() {
  hideNotice();
  if (!window.isSecureContext) {
    setStatus('error', 'HTTPS Req');
    showNotice('Camera Kit Web requires HTTPS (or localhost) to access the rear camera.');
    return;
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    setStatus('error', 'Unsupported');
    showNotice('This browser does not support getUserMedia(). Use Safari 16+ or Chrome 95+.');
    return;
  }

  const { apiToken, lensGroupId, manualLensId } = getCredentials();
  if (!apiToken || !lensGroupId) {
    setStatus('error', 'No Creds');
    showNotice('Enter your Snap Camera Kit API Token and Lens Group ID (or set them in .env) to start.');
    return;
  }

  try {
    const sdk = await loadSnapSdk();
    const { bootstrapCameraKit, createMediaStreamSource } = sdk;

    setLoading(true, 'Bootstrapping Camera Kit…');
    state.cameraKit = await bootstrapCameraKit({ apiToken });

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

    setLoading(true, 'Creating Camera Kit session…');
    const session = await state.cameraKit.createSession({ liveRenderTarget: el.canvas });
    state.session = session;

    const source = createMediaStreamSource(stream, { cameraType: 'environment' });
    await session.setSource(source);
    await session.play();

    setLoading(true, 'Loading Footwear Try-On Lens…');
    const { lenses } = await state.cameraKit.lensRepository.loadLensGroups([lensGroupId]);
    state.lenses = Array.isArray(lenses) ? lenses : [];

    const match = await applyLensForShoe(session, state.activeShoeId, manualLensId);
    if (!match) {
      showNotice('No matching Lens found in this Lens Group. Verify your Lens Group ID and Lens ID.', 6000);
    }

    setLoading(false);
    state.isLive = true;
    if (el.startOverlay) el.startOverlay.hidden = true;
    if (el.btnStop) el.btnStop.hidden = false;
    setStatus('live', 'Live');
  } catch (err) {
    setLoading(false);
    await stopSnapSession();
    setStatus('error', 'Error');
    showNotice(`Snap AR error: ${formatCameraError(err)}`);
  }
}

async function selectShoeCard(card) {
  const shoeId = card && card.dataset ? card.dataset.shoeId : '';
  if (!shoeId) return;
  state.activeShoeId = shoeId;

  el.carouselCards.forEach((btn) => {
    const active = btn.dataset.shoeId === shoeId;
    btn.classList.toggle('is-selected', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  if (el.shoeTitle && card.dataset.shoeName) {
    el.shoeTitle.textContent = card.dataset.shoeName;
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('shoe_id', shoeId);
    window.history.replaceState({}, '', url.toString());
  } catch (_) {
    // ignore history errors
  }

  if (!state.isLive || !state.session) return;
  const targetLensId = (card.dataset.lensId || '').trim();
  const multiId = (cfg.multiShoeLensId || '').trim();
  if (!targetLensId && !multiId) {
    showNotice(`"${card.dataset.shoeName}" does not have a published Snap Lens ID configured yet.`, 4500);
    return;
  }
  const resolvedId = targetLensId || multiId;
  const lens = state.lenses.find((l) => l.id === resolvedId);
  if (!lens) {
    showNotice(`Lens ID "${resolvedId}" was not found in the loaded Lens Group.`, 4500);
    return;
  }
  const shoeName = card.dataset.shoeName || 'shoe';
  setLoading(true, `Switching to ${shoeName}…`);
  try {
    const match = await applyLensForShoe(state.session, shoeId, '');
    if (!match) {
      showNotice(`No matching Lens found for "${shoeName}".`, 4500);
    } else {
      hideNotice();
    }
  } catch (err) {
    showNotice(`Failed to switch Lens: ${err && err.message ? err.message : 'error'}`, 4500);
  } finally {
    setLoading(false);
  }
}

if (el.btnStart) el.btnStart.addEventListener('click', startSnapAr);
if (el.btnStop) el.btnStop.addEventListener('click', () => { stopSnapSession(); });
if (el.btnExit) el.btnExit.addEventListener('click', () => { stopSnapSession(); });
el.carouselCards.forEach((card) => card.addEventListener('click', () => { selectShoeCard(card); }));

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.isLive) {
    stopSnapSession();
  }
});
window.addEventListener('pagehide', () => { stopSnapSession(); });
window.addEventListener('beforeunload', () => { stopSnapSession(); });
