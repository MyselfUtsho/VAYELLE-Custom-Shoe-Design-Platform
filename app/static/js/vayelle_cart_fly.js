/* ============================================================================
   VAYELLE — Floating Bottom-Right Shopping Bag & Parabolic Shoe-to-Bag Fly FX
   Exposes window.vyFlyShoeToBag({ imageUrl, sourceEl, quantity, shoeName, redirectUrl })
   ============================================================================ */
(function () {
  'use strict';

  var _toastTimer = null;
  var _currentCount = 0;

  function getDock() {
    return document.getElementById('vyFloatingBagDock');
  }

  var MINI_BAG_SVG = '<svg class="vy-inline-bag-icon" viewBox="0 0 70 78" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M23 26 C23 11, 47 11, 47 26" stroke="#C96337" stroke-width="4.5" stroke-linecap="round"/><path d="M9 28 L61 28 L65 70 C65 73.3 62.3 76 59 76 L11 76 C7.7 76 5 73.3 5 70 Z" fill="#242321" stroke="#C96337" stroke-width="2.4"/><path d="M9 28 L61 28 L62 35 L8 35 Z" fill="#C96337"/><text x="35" y="60" text-anchor="middle" fill="#FAF8F4" font-family="Inter, Arial, sans-serif" font-weight="900" font-size="21" letter-spacing="-1">V</text><circle cx="46" cy="49" r="3" fill="#C96337"/></svg>';

  function updateHeaderCartCount(qty) {
    var links = document.querySelectorAll('.header-bag-link');
    links.forEach(function (link) {
      var label = qty > 0 ? ('Cart (' + qty + ')') : 'Cart';
      var textSpan = link.querySelector('.vy-header-bag-text');
      if (textSpan && link.querySelector('.vy-inline-bag-icon')) {
        textSpan.textContent = label;
      } else {
        link.innerHTML = MINI_BAG_SVG + '<span class="vy-header-bag-text">' + label + '</span> <span>↗</span>';
      }
    });
  }

  function setBagCount(qty) {
    var dock = getDock();
    _currentCount = Math.max(0, parseInt(qty, 10) || 0);
    if (dock) {
      var badge = dock.querySelector('.vy-bag-badge');
      if (badge) {
        badge.textContent = String(_currentCount);
        badge.classList.toggle('is-empty', _currentCount === 0);
      }
      dock.dataset.initialCount = String(_currentCount);
      if (_currentCount === 0) {
        dock.classList.remove('is-visible');
        dock.classList.remove('is-open-mouth');
        var toast = dock.querySelector('.vy-bag-toast');
        if (toast) toast.classList.remove('is-open');
      } else {
        dock.classList.add('is-visible');
      }
    }
    updateHeaderCartCount(_currentCount);
  }

  function resolveSourceRect(sourceEl) {
    var el = sourceEl
      || document.getElementById('container3D')
      || document.getElementById('productAngleStage')
      || document.getElementById('ps3dViewport')
      || document.getElementById('pdpMainProductImage');
    if (el && typeof el.getBoundingClientRect === 'function') {
      var r = el.getBoundingClientRect();
      if (r.width > 12 && r.height > 12) return r;
    }
    return {
      left: window.innerWidth * 0.5 - 90,
      top: window.innerHeight * 0.42 - 60,
      width: 180,
      height: 120,
      right: window.innerWidth * 0.5 + 90,
      bottom: window.innerHeight * 0.42 + 60
    };
  }

  function resolveImageUrl(opts, sourceEl) {
    if (opts && opts.imageUrl) return opts.imageUrl;
    var el = sourceEl;
    if (el && el.tagName === 'IMG' && el.src) return el.src;
    if (el && typeof el.querySelector === 'function') {
      var innerImg = el.querySelector('img');
      if (innerImg && innerImg.src) return innerImg.src;
    }
    if (el && el.tagName === 'CANVAS' && typeof el.toDataURL === 'function') {
      try { return el.toDataURL('image/png'); } catch (e) { /* tainted */ }
    }
    var fallbackImg = document.querySelector('#productAngleStage img, #pdpMainProductImage');
    if (fallbackImg && fallbackImg.src) return fallbackImg.src;
    return '/static/images/shoe-white.jpg';
  }

  function showToast(dock, redirectUrl, shoeName) {
    var toast = dock.querySelector('.vy-bag-toast');
    if (!toast) return;
    if (redirectUrl) toast.href = redirectUrl;
    var label = toast.querySelector('.vy-bag-toast-label');
    if (label) {
      label.textContent = (shoeName ? 'Added to Bag' : 'Added to Bag') + ' · Checkout →';
    }
    toast.classList.add('is-open');
    if (_toastTimer) clearTimeout(_toastTimer);
    _toastTimer = setTimeout(function () {
      toast.classList.remove('is-open');
    }, 4500);
  }

  function firePlusBurst(dock, qty) {
    var bagBtn = dock.querySelector('.vy-bag-btn');
    if (!bagBtn) return;
    var plus = document.createElement('span');
    plus.className = 'vy-bag-plus';
    plus.textContent = '+' + Math.max(1, parseInt(qty, 10) || 1);
    bagBtn.appendChild(plus);
    setTimeout(function () {
      if (plus.parentNode) plus.parentNode.removeChild(plus);
    }, 900);
  }

  function vyFlyShoeToBag(opts) {
    opts = opts || {};
    var dock = getDock();
    if (!dock) return;

    var redirectUrl = opts.redirectUrl || '/checkout';
    var qty = Math.max(1, parseInt(opts.quantity, 10) || 1);
    var bagBtn = dock.querySelector('.vy-bag-btn');
    if (bagBtn) bagBtn.href = redirectUrl;

    // Reveal the floating bottom-right shopping bag and open its mouth to catch the shoe
    dock.classList.add('is-visible');
    dock.classList.add('is-open-mouth');

    var srcRect = resolveSourceRect(opts.sourceEl);
    var imgUrl = resolveImageUrl(opts, opts.sourceEl);

    // Measure bag mouth position after dock becomes visible in layout
    var bagRect = bagBtn ? bagBtn.getBoundingClientRect() : {
      left: window.innerWidth - 96,
      top: window.innerHeight - 104,
      width: 70,
      height: 78
    };
    var startW = Math.min(200, Math.max(110, srcRect.width * 0.55));
    var startH = Math.min(140, Math.max(80, startW * 0.72));
    var startX = srcRect.left + srcRect.width * 0.5;
    var startY = srcRect.top + srcRect.height * 0.5;

    // Mouth center sits just above the front lip SVG of the bag
    var targetX = bagRect.left + bagRect.width * 0.5;
    var targetY = bagRect.top + 22;

    // Parabolic control point arcing gracefully upward
    var ctrlX = (startX + targetX) * 0.5;
    var ctrlY = Math.min(startY, targetY) - Math.max(90, Math.min(210, Math.abs(targetX - startX) * 0.28));

    var flyer = document.createElement('img');
    flyer.className = 'vy-flying-shoe';
    flyer.alt = opts.shoeName || 'Flying shoe';
    flyer.src = imgUrl;
    flyer.style.width = startW + 'px';
    flyer.style.height = startH + 'px';
    flyer.style.left = (startX - startW * 0.5) + 'px';
    flyer.style.top = (startY - startH * 0.5) + 'px';
    flyer.style.opacity = '1';
    flyer.style.transform = 'rotate(-10deg) scale(1)';
    document.body.appendChild(flyer);

    var duration = 900;
    var t0 = performance.now();
    var landed = false;

    function tick(now) {
      var raw = Math.min(1, (now - t0) / duration);
      if (raw <= 0.78) {
        // Phase 1: parabolic arc from shoe stage toward the open bag mouth
        var p = raw / 0.78;
        // Ease-in-out cubic
        var e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        var inv = 1 - e;
        var x = inv * inv * startX + 2 * inv * e * ctrlX + e * e * targetX;
        var y = inv * inv * startY + 2 * inv * e * ctrlY + e * e * targetY;
        var scale = 1 - 0.68 * e; // 1.0 -> 0.32 (~54px wide)
        var rot = -10 + 28 * e;   // -10deg -> +18deg nose-down dive
        flyer.style.left = (x - startW * 0.5) + 'px';
        flyer.style.top = (y - startH * 0.5) + 'px';
        flyer.style.transform = 'rotate(' + rot.toFixed(1) + 'deg) scale(' + scale.toFixed(3) + ')';
        flyer.style.opacity = '1';
      } else {
        // Phase 2: drop straight down into the bag interior behind .vy-bag-front
        var d = (raw - 0.78) / 0.22;
        var dropY = targetY + 30 * d;
        var dropScale = 0.32 * (1 - 0.35 * d);
        var dropOpacity = Math.max(0, 1 - Math.max(0, (d - 0.25) / 0.75));
        flyer.style.left = (targetX - startW * 0.5) + 'px';
        flyer.style.top = (dropY - startH * 0.5) + 'px';
        flyer.style.transform = 'rotate(18deg) scale(' + dropScale.toFixed(3) + ')';
        flyer.style.opacity = dropOpacity.toFixed(3);
      }

      if (raw >= 0.86 && !landed) {
        landed = true;
        dock.classList.remove('is-open-mouth');
        dock.classList.remove('is-catching');
        void dock.offsetWidth; // restart bounce animation
        dock.classList.add('is-catching');
        setBagCount(qty);
        firePlusBurst(dock, qty);
        showToast(dock, redirectUrl, opts.shoeName);
        setTimeout(function () {
          dock.classList.remove('is-catching');
        }, 620);
      }

      if (raw < 1) {
        requestAnimationFrame(tick);
      } else {
        if (flyer.parentNode) flyer.parentNode.removeChild(flyer);
      }
    }

    requestAnimationFrame(tick);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var dock = getDock();
    if (!dock) return;
    var initCount = parseInt(dock.dataset.initialCount || '0', 10) || 0;
    _currentCount = initCount;
    if (initCount > 0) {
      dock.classList.add('is-visible');
      updateHeaderCartCount(initCount);
    }
  });

  window.vyFlyShoeToBag = vyFlyShoeToBag;
  window.vySetBagCount = setBagCount;
})();
