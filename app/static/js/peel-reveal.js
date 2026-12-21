/* VAYELLE Solis Peel-01 — Interactive 5-Stage Peel Reveal Slider & Logo Preview */
(function () {
  'use strict';

  var stageEl = document.getElementById('peelRevealStage');
  var rangeEl = document.getElementById('peelRangeInput');
  var fillEl = document.getElementById('peelTrackFill');
  var hintEl = document.getElementById('peelStageHint');
  var pctLabelEl = document.getElementById('peelPercentLabel');
  var shortLabelEl = document.getElementById('peelStageShort');
  var titleEl = document.getElementById('peelStageTitle');
  var descEl = document.getElementById('peelStageDesc');
  var stagesJsonEl = document.getElementById('peelStagesData');

  var layers = stageEl ? Array.prototype.slice.call(stageEl.querySelectorAll('.pr-stage-layer')) : [];
  var milestoneBtns = Array.prototype.slice.call(document.querySelectorAll('.pr-milestone-btn'));

  var stages = [];
  if (stagesJsonEl) {
    try {
      stages = JSON.parse(stagesJsonEl.textContent || '[]');
    } catch (_e) {
      stages = [];
    }
  }

  var currentPct = 0;
  var isDragging = false;
  var dragStartX = 0;
  var dragStartPct = 0;

  function dismissHint() {
    if (hintEl && !hintEl.classList.contains('is-dismissed')) {
      hintEl.classList.add('is-dismissed');
      hintEl.setAttribute('tabindex', '-1');
      hintEl.setAttribute('aria-hidden', 'true');
    }
  }

  function nearestStageIndex(pct) {
    if (!stages.length) return 0;
    var bestIdx = 0;
    var bestDiff = Infinity;
    for (var i = 0; i < stages.length; i++) {
      var diff = Math.abs(stages[i].pct - pct);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function applyPeel(rawPct, shouldDismissHint) {
    var pct = Math.max(0, Math.min(100, Math.round(Number(rawPct) || 0)));
    currentPct = pct;

    if (shouldDismissHint) dismissHint();

    if (rangeEl && Number(rangeEl.value) !== pct) {
      rangeEl.value = String(pct);
    }
    if (fillEl) {
      fillEl.style.width = pct + '%';
    }

    // Continuous smooth crossfade across the 5 perfectly registered stage layers
    var count = layers.length;
    if (count > 1) {
      var segment = 100 / (count - 1);
      var floatIdx = pct / segment;
      var lowIdx = Math.floor(floatIdx);
      var highIdx = Math.min(count - 1, lowIdx + 1);
      var localT = floatIdx - lowIdx;

      for (var i = 0; i < count; i++) {
        if (i === lowIdx) {
          layers[i].style.opacity = '1';
        } else if (i === highIdx && highIdx !== lowIdx) {
          layers[i].style.opacity = localT.toFixed(3);
        } else {
          layers[i].style.opacity = '0';
        }
      }
    }

    var activeIdx = nearestStageIndex(pct);
    var activeStage = stages[activeIdx];
    if (pctLabelEl) pctLabelEl.textContent = pct + '%';
    if (activeStage) {
      if (shortLabelEl) shortLabelEl.textContent = activeStage.short;
      if (titleEl) titleEl.textContent = activeStage.title;
      if (descEl) descEl.textContent = activeStage.description;
      if (rangeEl) rangeEl.setAttribute('aria-valuetext', pct + '% — ' + activeStage.short);
    }

    milestoneBtns.forEach(function (btn) {
      var target = Number(btn.getAttribute('data-pct'));
      var isMatch = activeStage && target === activeStage.pct;
      btn.classList.toggle('is-active', Boolean(isMatch));
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });
  }

  if (hintEl) {
    hintEl.addEventListener('click', function () {
      dismissHint();
      if (rangeEl) rangeEl.focus({ preventScroll: true });
    });
  }

  if (rangeEl) {
    rangeEl.addEventListener('input', function () {
      applyPeel(rangeEl.value, true);
    });
    rangeEl.addEventListener('change', function () {
      applyPeel(rangeEl.value, true);
    });
    rangeEl.addEventListener('keydown', function (ev) {
      if (ev.key === 'Home') {
        ev.preventDefault();
        applyPeel(0, true);
      } else if (ev.key === 'End') {
        ev.preventDefault();
        applyPeel(100, true);
      } else if (ev.key === 'PageUp') {
        ev.preventDefault();
        applyPeel(currentPct + 25, true);
      } else if (ev.key === 'PageDown') {
        ev.preventDefault();
        applyPeel(currentPct - 25, true);
      }
    });
  }

  milestoneBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var pct = Number(btn.getAttribute('data-pct'));
      applyPeel(pct, true);
    });
  });

  if (stageEl) {
    stageEl.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      dismissHint();
      isDragging = true;
      dragStartX = ev.clientX;
      dragStartPct = currentPct;
      if (stageEl.setPointerCapture) {
        try { stageEl.setPointerCapture(ev.pointerId); } catch (_err) {}
      }
    });

    stageEl.addEventListener('pointermove', function (ev) {
      if (!isDragging) return;
      var rect = stageEl.getBoundingClientRect();
      var width = Math.max(180, rect.width);
      var deltaPct = ((ev.clientX - dragStartX) / width) * 120;
      applyPeel(dragStartPct + deltaPct, true);
    });

    function endDrag(ev) {
      if (!isDragging) return;
      isDragging = false;
      if (ev && stageEl.releasePointerCapture) {
        try { stageEl.releasePointerCapture(ev.pointerId); } catch (_err) {}
      }
    }
    stageEl.addEventListener('pointerup', endDrag);
    stageEl.addEventListener('pointercancel', endDrag);
  }

  // Logo colour swatch preview
  var previewCard = document.getElementById('prLogoPreviewCard');
  var previewImg = document.getElementById('prLogoPreviewImg');
  var previewMeta = document.getElementById('prLogoMeta');
  var swatchBtns = Array.prototype.slice.call(document.querySelectorAll('.pr-swatch-btn'));

  swatchBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var src = btn.getAttribute('data-src');
      var name = btn.getAttribute('data-name') || '';
      var hex = btn.getAttribute('data-hex') || '';
      var isDark = btn.getAttribute('data-dark') === 'true';

      if (previewImg && src) {
        previewImg.src = src;
        previewImg.alt = 'VAYELLE Signature Mark in ' + name;
      }
      if (previewCard) previewCard.classList.toggle('is-dark', isDark);
      if (previewMeta) previewMeta.textContent = name + ' · ' + hex + ' · Transparent SVG';

      swatchBtns.forEach(function (other) {
        var active = other === btn;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    });
  });

  // Expose minimal debug hook for automated browser checks
  window.VayellePeelReveal = {
    setPercent: function (pct) { applyPeel(pct, true); },
    getPercent: function () { return currentPct; }
  };

  applyPeel(0, false);
})();
