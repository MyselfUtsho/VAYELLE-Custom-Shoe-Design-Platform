/**
 * VAYELLE — Floating-Shelf Showroom, Single-Shoe Hover Spotlight,
 * Frosted-Glass Quick Popup & Split Product Inspection Controller
 * Runs on Home (/), Shop (/explore), Community (/community),
 * My Designs (/my-designs), and AI Recommendations (/recommendations).
 */
(function () {
  'use strict';

  var MODAL_ID = 'vySplitInspectModal';
  var POPUP_ID = 'vyHoverPopup';
  var MANIFEST_URL = '/static/images/showroom_previews/manifest.json';

  var state = {
    items: [],
    index: 0,
    backdrop: null,
    popup: null,
    activeCard: null,
    hideTimer: null,
    previewsMap: null,
    sourceTypes: {},
    manifestPromise: null,
    productCache: {}
  };

  function isTouchOrCompact() {
    return (
      (window.matchMedia && window.matchMedia('(hover: none)').matches) ||
      window.innerWidth <= 820
    );
  }

  function getPreviewContainer(card) {
    return card.querySelector(
      '.shop-product-image, .gallery-preview, .design-preview, .reco-preview, .reco-concept-img, .retail-product-image'
    );
  }

  function loadShowroomManifest() {
    if (state.manifestPromise) return state.manifestPromise;
    state.manifestPromise = fetch(MANIFEST_URL, { headers: { 'Accept': 'application/json' } })
      .then(function (resp) { return resp.ok ? resp.json() : null; })
      .then(function (data) {
        state.previewsMap = (data && data.previews) ? data.previews : {};
        state.sourceTypes = (data && data.source_types) ? data.source_types : {};
        return state.previewsMap;
      })
      .catch(function () {
        state.previewsMap = {};
        state.sourceTypes = {};
        return {};
      });
    return state.manifestPromise;
  }

  function classifyAndUpgradeCard(card, previews) {
    if (!card) return;
    var shoeId = (card.getAttribute('data-shoe-id') || '').trim();
    var preview = getPreviewContainer(card);
    if (!preview) return;
    var img = preview.querySelector('img');
    var hasCustomPreview = card.getAttribute('data-custom-preview') === '1';
    var hasTransparentPreview = card.getAttribute('data-transparent-preview') === '1';
    var currentSrc = img ? (img.getAttribute('src') || '') : '';
    var isCustomDir = currentSrc.indexOf('custom_design_previews/') !== -1;
    var isTransparentThumb = hasTransparentPreview || (currentSrc.indexOf('design_thumbnails/') !== -1 && /\.(png|webp)(\?|$)/i.test(currentSrc));

    if (hasCustomPreview || isCustomDir || isTransparentThumb) {
      card.classList.remove('vy-is-2d-photo');
      return;
    }

    var mappedSrc = (previews && shoeId) ? previews[shoeId] : '';
    var srcType = (state.sourceTypes && shoeId) ? (state.sourceTypes[shoeId] || '') : '';
    var isUserDesignCard = card.classList.contains('gallery-card') || card.classList.contains('design-card');

    if (mappedSrc && !(isUserDesignCard && img && currentSrc)) {
      if (img && currentSrc !== mappedSrc) {
        img.setAttribute('data-fallback-src', currentSrc || '');
        img.src = mappedSrc;
      }
    }

    currentSrc = img ? (img.getAttribute('src') || '') : '';
    var isTransparentShowroomWebp = currentSrc.indexOf('showroom_previews/') !== -1 && currentSrc.indexOf('.webp') !== -1;
    var hasTransparentCutout = Boolean(mappedSrc && (srcType === '3d_glb' || srcType === 'gemini_2d' || srcType === 'local_2d_cutout')) || isTransparentShowroomWebp;

    if (hasTransparentCutout) {
      card.classList.remove('vy-is-2d-photo');
    } else if (img) {
      card.classList.add('vy-is-2d-photo');
    }
  }

  function extractCardData(card) {
    var shoeId = (card.getAttribute('data-shoe-id') || '').trim();
    var designId = (card.getAttribute('data-design-id') || '').trim();
    var img = card.querySelector(
      '.shop-product-image img, .gallery-preview img, .design-preview img, .reco-preview img, .reco-concept-img img, .retail-product-image img'
    );
    var titleEl = card.querySelector(
      '.retail-product-meta h3, .gallery-name, .design-name, .reco-name, .reco-concept-body > div:first-child'
    );
    var priceEl = card.querySelector(
      '.retail-product-meta > strong, .gallery-price, .design-price, .reco-price'
    );
    var metaEl = card.querySelector(
      '.product-category, .gallery-creator, .design-meta, .reco-concept-badge'
    );
    var descEl = card.querySelector(
      '.retail-product-card > p, .shop-product-card > p, .gallery-caption, .reco-info > div[style*="margin-bottom:8px"], .reco-concept-body > div:nth-child(2)'
    );
    var tagEl = card.querySelector('.product-tag, .reco-match-badge');

    var studioLink = card.querySelector('a[href*="/studio"]');
    var detailLink = card.querySelector('a[href*="/shoe/"], a[href*="/community/"], a[href*="/viewer"]');
    var editLink = card.querySelector('a[href*="/studio?design_id="]');
    var viewerLink = card.querySelector('a[href*="/viewer"]');
    var likeBtn = card.querySelector('.like-btn[data-gallery-id]');
    var remixBtn = card.querySelector('.remix-btn');
    var publishBtn = card.querySelector('[data-design-id][onclick*="openPublish"]');
    var deleteBtn = card.querySelector('[onclick*="deleteDesign"]');

    var badgeText = tagEl ? tagEl.textContent.trim() : '';
    if (!badgeText) {
      if (card.classList.contains('gallery-card')) badgeText = 'Community Build';
      else if (card.classList.contains('design-card')) badgeText = 'Saved Design';
      else badgeText = studioLink ? '3D Customizable' : 'Regular Shoe';
    }

    return {
      card: card,
      shoeId: shoeId,
      designId: designId,
      title: titleEl ? titleEl.textContent.trim() : 'VAYELLE Silhouette',
      price: priceEl ? priceEl.textContent.trim() : '',
      meta: metaEl ? metaEl.textContent.trim() : 'VAYELLE Showroom',
      badge: badgeText,
      desc: descEl ? descEl.textContent.trim() : 'Architectural footwear silhouette in the VAYELLE collection.',
      image: (img && (img.getAttribute('src') || img.currentSrc)) || (state.previewsMap && shoeId && state.previewsMap[shoeId]) || '',
      is2DPhoto: card.classList.contains('vy-is-2d-photo'),
      studioHref: studioLink ? studioLink.getAttribute('href') : '',
      detailHref: detailLink ? detailLink.getAttribute('href') : '',
      editHref: editLink ? editLink.getAttribute('href') : '',
      viewerHref: viewerLink ? viewerLink.getAttribute('href') : '',
      likeBtn: likeBtn,
      remixBtn: remixBtn,
      publishBtn: publishBtn,
      deleteBtn: deleteBtn,
      primaryHref: studioLink ? studioLink.getAttribute('href') : (detailLink ? detailLink.getAttribute('href') : '/explore'),
      primaryLabel: studioLink ? 'Customize This Shoe' : 'View Shoe Details'
    };
  }

  function buildShelfHtml(cls) {
    return [
      '<div class="' + cls + '" aria-hidden="true">',
      '  <div class="vy-shelf-top"></div>',
      '  <div class="vy-shelf-contact"></div>',
      '  <div class="vy-shelf-edge"></div>',
      '  <div class="vy-puck-light"></div>',
      '</div>'
    ].join('');
  }

  function updateHoverReadout(item) {
    var box = document.getElementById('vyHoverReadout');
    if (!box) return;
    var titleEl = document.getElementById('vyHoverTitle');
    var specEl = document.getElementById('vyHoverSpec');
    var priceEl = document.getElementById('vyHoverPrice');
    if (!item) {
      box.classList.remove('is-lit');
      if (titleEl) titleEl.textContent = 'Hover a Silhouette';
      if (specEl) specEl.textContent = 'Illuminates shelf & displays specs';
      if (priceEl) priceEl.textContent = '';
      return;
    }
    box.classList.add('is-lit');
    if (titleEl) titleEl.textContent = item.title;
    if (specEl) specEl.textContent = item.badge + ' · ' + (item.meta || 'VAYELLE Showroom');
    if (priceEl) priceEl.textContent = item.price || '';
  }

  function fetchRealProduct(shoeId) {
    if (!shoeId) return Promise.resolve(null);
    if (state.productCache[shoeId]) return Promise.resolve(state.productCache[shoeId]);
    return fetch('/api/products/' + encodeURIComponent(shoeId), { headers: { 'Accept': 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) {
        if (payload && payload.success && payload.product) {
          state.productCache[shoeId] = payload.product;
          return payload.product;
        }
        return null;
      })
      .catch(function () { return null; });
  }

  /* ==========================================================================
     Compact Frosted-Glass Hover Popup (Reference Image 2)
     ========================================================================== */
  function ensurePopup() {
    if (state.popup) return state.popup;
    var el = document.createElement('div');
    el.id = POPUP_ID;
    el.className = 'vy-hover-popup';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'Quick product details');
    document.body.appendChild(el);

    el.addEventListener('mouseenter', function () {
      if (state.hideTimer) {
        clearTimeout(state.hideTimer);
        state.hideTimer = null;
      }
    });
    el.addEventListener('mouseleave', function () {
      scheduleHidePopup();
    });
    state.popup = el;
    return el;
  }

  function positionPopupForCard(popup, card) {
    var rect = card.getBoundingClientRect();
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var popW = Math.min(282, vw - 24);
    popup.style.width = popW + 'px';
    var popH = popup.offsetHeight || 200;

    var left;
    var top;
    if (vw <= 540) {
      left = Math.max(12, Math.round((vw - popW) / 2));
      top = Math.min(vh - popH - 12, Math.max(76, rect.bottom - 20));
    } else {
      // Overlap slightly toward top-right corner like Reference Image 2; flip left on right columns
      var preferRight = (rect.right + popW - 36) <= (vw - 16);
      left = preferRight ? (rect.right - 46) : Math.max(12, rect.left - popW + 46);
      top = Math.max(74, Math.min(vh - popH - 14, rect.top - 18));
    }
    popup.style.left = Math.round(left) + 'px';
    popup.style.top = Math.round(top) + 'px';
  }

  function renderPopupDetails(popup, item, product) {
    var esc = function (txt) {
      var d = document.createElement('div');
      d.textContent = String(txt || '');
      return d.innerHTML;
    };

    var subtitle = item.badge;
    if (product) {
      subtitle = product.shoe_type === 'customizable'
        ? (product.customization_mode === 'whole-shoe' ? '3D Whole-Shoe Tint' : '3D Customizable')
        : 'Ready-to-Wear · 2D';
    }

    var swatchesHtml = '';
    var palette = (product && (product.quick_colors || product.colors || product.available_colors)) || null;
    if (Array.isArray(palette) && palette.length) {
      swatchesHtml = '<div class="vy-popup-swatches">' +
        palette.slice(0, 5).map(function (c) {
          var hex = typeof c === 'string' ? c : (c && (c.hex || c.color));
          if (!hex) return '';
          return '<span class="vy-popup-dot" style="background:' + esc(hex) + ';" title="' + esc(hex) + '"></span>';
        }).join('') +
      '</div>';
    }

    var sizesHtml = '';
    if (product && Array.isArray(product.sizes) && product.sizes.length) {
      sizesHtml = '<div class="vy-popup-sizes">' +
        product.sizes.slice(0, 5).map(function (sz, idx) {
          return '<span class="vy-popup-size-pill' + (idx === 2 ? ' is-featured' : '') + '">' + esc(sz) + '</span>';
        }).join('') +
      '</div>';
    }

    var actionRowHtml = '';
    if (item.card.classList.contains('design-card')) {
      actionRowHtml = [
        '<div class="vy-popup-row-actions">',
        item.editHref ? ('<a class="vy-popup-btn-accent" href="' + esc(item.editHref) + '">Edit in Studio</a>') : '',
        item.publishBtn ? '<button type="button" class="vy-popup-btn-ghost" data-vy-proxy="publish">Publish</button>' : '',
        item.deleteBtn ? '<button type="button" class="vy-popup-btn-ghost vy-popup-btn-danger" data-vy-proxy="delete">Delete</button>' : '',
        '</div>'
      ].join('');
    } else if (item.card.classList.contains('gallery-card')) {
      actionRowHtml = [
        '<div class="vy-popup-row-actions">',
        item.likeBtn ? '<button type="button" class="vy-popup-btn-ghost" data-vy-proxy="like">' + esc(item.likeBtn.textContent.replace(/\s+/g, ' ').trim()) + '</button>' : '',
        item.remixBtn ? '<button type="button" class="vy-popup-btn-accent" data-vy-proxy="remix">Remix in Studio</button>' : '',
        '</div>'
      ].join('');
    } else if (item.studioHref) {
      actionRowHtml = [
        '<div class="vy-popup-row-actions">',
        '<a class="vy-popup-btn-accent" href="' + esc(item.studioHref) + '">Customize</a>',
        '<button type="button" class="vy-popup-btn-ghost vy-popup-btn-cart" data-vy-add-cart>Add to Cart</button>',
        '</div>'
      ].join('');
    } else if (item.detailHref) {
      actionRowHtml = [
        '<div class="vy-popup-row-actions">',
        '<button type="button" class="vy-popup-btn-ghost vy-popup-btn-cart" data-vy-add-cart>Add to Cart</button>',
        '</div>'
      ].join('');
    }

    popup.innerHTML = [
      '<div class="vy-popup-head">',
      '  <div class="vy-popup-thumb">' + (item.image ? '<img src="' + esc(item.image) + '" alt="">' : '👟') + '</div>',
      '  <div style="min-width:0;flex:1;">',
      '    <h4 class="vy-popup-title">' + esc(item.title) + '</h4>',
      '    <div class="vy-popup-sub">' + esc(subtitle) + '</div>',
      item.price ? ('<div class="vy-popup-price">' + esc(item.price) + '</div>') : '',
      '  </div>',
      '</div>',
      swatchesHtml,
      sizesHtml,
      '<div class="vy-popup-actions">',
      '  <button type="button" class="vy-popup-btn-primary" data-vy-open-inspect>View Details →</button>',
      actionRowHtml,
      '</div>'
    ].join('');

    var openBtn = popup.querySelector('[data-vy-open-inspect]');
    if (openBtn) {
      openBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var idx = Number(item.card.dataset.vyIndex || 0);
        hidePopupImmediate();
        openInspect(idx);
      });
    }

    var addCartBtn = popup.querySelector('[data-vy-add-cart]');
    if (addCartBtn) {
      addCartBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var srcImg = item.card.querySelector('img') || popup.querySelector('.vy-popup-thumb img');
        quickAddToCart(item, addCartBtn, srcImg);
      });
    }

    var bindProxy = function (sel, targetBtn) {
      var proxy = popup.querySelector(sel);
      if (proxy && targetBtn) {
        proxy.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          targetBtn.click();
          if (sel === '[data-vy-proxy="like"]') {
            setTimeout(function () {
              if (state.activeCard === item.card) {
                proxy.textContent = targetBtn.textContent.replace(/\s+/g, ' ').trim();
              }
            }, 220);
          } else {
            hidePopupImmediate();
          }
        });
      }
    };
    bindProxy('[data-vy-proxy="like"]', item.likeBtn);
    bindProxy('[data-vy-proxy="remix"]', item.remixBtn);
    bindProxy('[data-vy-proxy="publish"]', item.publishBtn);
    bindProxy('[data-vy-proxy="delete"]', item.deleteBtn);
  }

  function showPopupForCard(card) {
    if (!card) return;
    if (state.hideTimer) {
      clearTimeout(state.hideTimer);
      state.hideTimer = null;
    }

    if (state.activeCard && state.activeCard !== card) {
      state.activeCard.classList.remove('is-lit');
    }
    state.activeCard = card;
    card.classList.add('is-lit');

    var item = extractCardData(card);
    updateHoverReadout(item);

    var popup = ensurePopup();
    var cached = item.shoeId ? state.productCache[item.shoeId] : null;
    renderPopupDetails(popup, item, cached);
    popup.classList.add('is-open');
    positionPopupForCard(popup, card);

    if (item.shoeId && !cached) {
      fetchRealProduct(item.shoeId).then(function (product) {
        if (!product || state.activeCard !== card || !popup.classList.contains('is-open')) return;
        renderPopupDetails(popup, extractCardData(card), product);
        positionPopupForCard(popup, card);
      });
    }
  }

  function hidePopupImmediate() {
    if (state.hideTimer) {
      clearTimeout(state.hideTimer);
      state.hideTimer = null;
    }
    if (state.activeCard) {
      state.activeCard.classList.remove('is-lit');
      state.activeCard = null;
    }
    if (state.popup) {
      state.popup.classList.remove('is-open');
    }
    updateHoverReadout(null);
  }

  function scheduleHidePopup() {
    if (state.hideTimer) clearTimeout(state.hideTimer);
    state.hideTimer = setTimeout(function () {
      hidePopupImmediate();
    }, 170);
  }

  /* ==========================================================================
     Split Product Inspection Modal
     ========================================================================== */
  function ensureModal() {
    if (state.backdrop) return state.backdrop;
    var el = document.createElement('div');
    el.id = MODAL_ID;
    el.className = 'vy-inspect-backdrop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = [
      '<div class="vy-inspect-panel">',
      '  <div class="vy-inspect-stage">',
      '    <div class="vy-inspect-spotlight" aria-hidden="true"></div>',
      '    <div class="vy-inspect-visual" id="vyInspectVisual"></div>',
      buildShelfHtml('vy-float-shelf vy-inspect-plate'),
      '    <div class="vy-inspect-thumbs" id="vyInspectThumbs" style="display:none;"></div>',
      '    <p class="vy-inspect-hint">Use ← / → keys to step through silhouettes · ESC to close</p>',
      '  </div>',
      '  <div class="vy-inspect-info" id="vyInspectInfo">',
      '    <div class="vy-inspect-top">',
      '      <button type="button" class="vy-back-wall-btn" id="vyInspectBack">← Back to Showroom</button>',
      '      <span class="vy-inspect-counter" id="vyInspectCounter">01 / 01</span>',
      '      <button type="button" class="vy-inspect-close-btn" id="vyInspectClose" aria-label="Close inspection">Close ×</button>',
      '    </div>',
      '    <div>',
      '      <div class="vy-inspect-kicker" id="vyInspectKicker">VAYELLE SHOWROOM</div>',
      '      <h2 class="vy-inspect-title" id="vyInspectTitle">Silhouette</h2>',
      '    </div>',
      '    <p class="vy-inspect-desc" id="vyInspectDesc"></p>',
      '    <div class="vy-inspect-specs" id="vyInspectSpecs"></div>',
      '    <div class="vy-inspect-price-row"><span>Price</span><strong id="vyInspectPrice">—</strong></div>',
      '    <div class="vy-inspect-cta-row">',
      '      <a href="/explore" class="vy-inspect-primary" id="vyInspectPrimary">Customize This Shoe</a>',
      '      <button type="button" class="vy-inspect-secondary" id="vyInspectSecondary" style="display:none;">Add to Cart</button>',
      '      <button type="button" class="vy-inspect-arrow" id="vyInspectPrev" aria-label="Previous shoe">←</button>',
      '      <button type="button" class="vy-inspect-arrow" id="vyInspectNext" aria-label="Next shoe">→</button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    document.body.appendChild(el);
    state.backdrop = el;

    el.querySelector('#vyInspectBack').addEventListener('click', closeInspect);
    el.querySelector('#vyInspectClose').addEventListener('click', closeInspect);
    el.addEventListener('click', function (e) {
      if (e.target === el) closeInspect();
    });
    el.querySelector('#vyInspectPrev').addEventListener('click', function () {
      if (!state.items.length) return;
      state.index = (state.index - 1 + state.items.length) % state.items.length;
      renderModalContent('left');
    });
    el.querySelector('#vyInspectNext').addEventListener('click', function () {
      if (!state.items.length) return;
      state.index = (state.index + 1) % state.items.length;
      renderModalContent('right');
    });

    document.addEventListener('keydown', function (e) {
      if (!state.backdrop || !state.backdrop.classList.contains('open')) return;
      if (e.key === 'Escape') closeInspect();
      if (e.key === 'ArrowLeft') el.querySelector('#vyInspectPrev').click();
      if (e.key === 'ArrowRight') el.querySelector('#vyInspectNext').click();
    });

    return el;
  }

  function renderSpecRows(container, item, product) {
    var rows = [];
    if (product) {
      var cat = [product.category || product.type, product.gender || product.audience_category].filter(Boolean).join(' · ');
      rows.push(['Category / Audience', cat || item.meta]);
      if (product.shoe_type === 'customizable') {
        var modeText = product.customization_mode === 'whole-shoe'
          ? '3D Whole-Shoe Tint & Showcase'
          : '3D Multi-Part Studio + Decos';
        rows.push(['Customization', modeText]);
      } else {
        rows.push(['Product Type', 'Ready-to-Wear (2D View)']);
      }
      if (Array.isArray(product.editable_components) && product.editable_components.length) {
        var cleanComps = product.editable_components.slice(0, 5).map(function (c) {
          return String(c).replace(/_/g, ' ');
        });
        if (product.editable_components.length > 5) cleanComps.push('+' + (product.editable_components.length - 5) + ' more');
        rows.push(['Editable Parts', cleanComps.join(', ')]);
      }
      if (Array.isArray(product.materials) && product.materials.length) {
        rows.push(['Materials', product.materials.slice(0, 4).join(', ')]);
      }
      if (Array.isArray(product.soles) && product.soles.length) {
        rows.push(['Sole Options', product.soles.slice(0, 4).join(', ')]);
      }
      if (Array.isArray(product.sizes) && product.sizes.length) {
        rows.push(['Available Sizes', product.sizes.join(', ')]);
      } else if (product.availability) {
        rows.push(['Availability', product.availability]);
      }
    } else {
      rows.push(['Collection / Info', item.meta || 'VAYELLE Footwear']);
      rows.push(['Presentation', item.badge || 'Showroom Silhouette']);
    }
    container.innerHTML = rows.map(function (r) {
      var d = document.createElement('div');
      d.textContent = String(r[1]);
      return '<div class="vy-inspect-spec-row"><span>' + r[0] + '</span><strong>' + d.innerHTML + '</strong></div>';
    }).join('');
  }

  /* ==========================================================================
     Seamless Background Cutout for Multi-Angle Studio Previews + Quick Cart
     ========================================================================== */
  var _bgRemovedCache = {};
  var _bgPending = {};

  function removeSolidBgToDataUrl(url, cb) {
    if (!url || typeof document === 'undefined') { cb(url); return; }
    if (_bgRemovedCache[url]) { cb(_bgRemovedCache[url]); return; }
    if (/\.webp(\?|$)/i.test(url) && url.indexOf('/showroom_previews/') !== -1) {
      _bgRemovedCache[url] = url;
      cb(url);
      return;
    }
    if (_bgPending[url]) { _bgPending[url].push(cb); return; }
    _bgPending[url] = [cb];

    function finish(outUrl) {
      _bgRemovedCache[url] = outUrl;
      var q = _bgPending[url] || [];
      delete _bgPending[url];
      q.forEach(function (fn) { try { fn(outUrl); } catch (e) {} });
    }

    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      try {
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        if (!w || !h) { finish(url); return; }
        var cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        var ctx = cv.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        var id = ctx.getImageData(0, 0, w, h);
        var d = id.data;

        // If corners are already transparent, keep original untouched
        var cIdx = [0, (w - 1) * 4, ((h - 1) * w) * 4, ((h - 1) * w + (w - 1)) * 4];
        var transparentCorners = 0;
        var br = 0, bg = 0, bb = 0, opaqueCount = 0;
        for (var ci = 0; ci < cIdx.length; ci++) {
          var p = cIdx[ci];
          if (d[p + 3] < 200) { transparentCorners++; }
          else { br += d[p]; bg += d[p + 1]; bb += d[p + 2]; opaqueCount++; }
        }
        if (transparentCorners >= 2 || opaqueCount === 0) { finish(url); return; }
        br /= opaqueCount; bg /= opaqueCount; bb /= opaqueCount;

        // Only strip light/neutral studio backgrounds (avoid cutting dark shoes on dark backdrops)
        var lum = 0.2126 * br + 0.7152 * bg + 0.0722 * bb;
        if (lum < 165) { finish(url); return; }

        // Strict flat-backdrop tolerance + neighbor edge-lock so white/grey/cream shoes
        // (like adidas Crazy 8 & Sneaker B33) are NEVER eaten or discolored.
        var hardTol = 10;
        var softTol = 22;
        var edgeStepTol = 10;
        var visited = new Uint8Array(w * h);
        var stack = new Int32Array(w * h);
        var sp = 0;

        function pushBorderIfBg(x, y) {
          var pos = y * w + x;
          if (visited[pos]) return;
          var o = pos * 4;
          var dr = d[o] - br;
          var dg = d[o + 1] - bg;
          var db = d[o + 2] - bb;
          var dist = Math.sqrt(dr * dr + dg * dg + db * db);
          if (dist <= softTol) {
            visited[pos] = 1;
            stack[sp++] = pos;
          }
        }

        function pushNeighborIfBg(x, y, pr, pg, pb) {
          var pos = y * w + x;
          if (visited[pos]) return;
          var o = pos * 4;
          var dr = d[o] - br;
          var dg = d[o + 1] - bg;
          var db = d[o + 2] - bb;
          var dist = Math.sqrt(dr * dr + dg * dg + db * db);
          if (dist > softTol) return;
          var nr = d[o] - pr;
          var ng = d[o + 1] - pg;
          var nb = d[o + 2] - pb;
          if (nr * nr + ng * ng + nb * nb > edgeStepTol * edgeStepTol) return;
          visited[pos] = 1;
          stack[sp++] = pos;
        }

        for (var x = 0; x < w; x++) {
          pushBorderIfBg(x, 0);
          pushBorderIfBg(x, h - 1);
        }
        for (var y = 0; y < h; y++) {
          pushBorderIfBg(0, y);
          pushBorderIfBg(w - 1, y);
        }

        while (sp > 0) {
          var cur = stack[--sp];
          var o = cur * 4;
          var cr = d[o];
          var cg = d[o + 1];
          var cb = d[o + 2];
          var dr = cr - br;
          var dg = cg - bg;
          var db = cb - bb;
          var dist = Math.sqrt(dr * dr + dg * dg + db * db);
          if (dist <= hardTol) {
            d[o + 3] = 0;
          } else {
            var a = (dist - hardTol) / (softTol - hardTol);
            d[o + 3] = Math.round(d[o + 3] * Math.max(0, Math.min(1, a)));
          }
          var cx = cur % w;
          var cy = (cur - cx) / w;
          if (cx > 0) pushNeighborIfBg(cx - 1, cy, cr, cg, cb);
          if (cx + 1 < w) pushNeighborIfBg(cx + 1, cy, cr, cg, cb);
          if (cy > 0) pushNeighborIfBg(cx, cy - 1, cr, cg, cb);
          if (cy + 1 < h) pushNeighborIfBg(cx, cy + 1, cr, cg, cb);
        }

        ctx.putImageData(id, 0, 0);

        // Tightly crop to the visible shoe bounding box so every viewpoint sits flush on the shelf
        // at full showroom scale (matching the hero cutout) instead of floating small with empty padding.
        var minX = w, minY = h, maxX = -1, maxY = -1;
        for (var py = 0; py < h; py++) {
          var rowOff = py * w * 4;
          for (var px = 0; px < w; px++) {
            if (d[rowOff + px * 4 + 3] > 24) {
              if (px < minX) minX = px;
              if (px > maxX) maxX = px;
              if (py < minY) minY = py;
              if (py > maxY) maxY = py;
            }
          }
        }

        if (maxX > minX && maxY > minY) {
          var bw = maxX - minX + 1;
          var bh = maxY - minY + 1;
          var padX = Math.round(bw * 0.03);
          var padTop = Math.round(bh * 0.03);
          var padBottom = Math.round(bh * 0.005);
          var sx = Math.max(0, minX - padX);
          var sy = Math.max(0, minY - padTop);
          var sw = Math.min(w - sx, bw + padX * 2);
          var sh = Math.min(h - sy, bh + padTop + padBottom);

          var cropCv = document.createElement('canvas');
          cropCv.width = sw;
          cropCv.height = sh;
          var cropCtx = cropCv.getContext('2d');
          cropCtx.imageSmoothingEnabled = true;
          cropCtx.imageSmoothingQuality = 'high';
          cropCtx.drawImage(cv, sx, sy, sw, sh, 0, 0, sw, sh);
          finish(cropCv.toDataURL('image/png'));
          return;
        }

        finish(cv.toDataURL('image/png'));
      } catch (e) {
        finish(url);
      }
    };
    img.onerror = function () { finish(url); };
    img.src = url;
  }

  function applyCutoutToImg(imgEl, url) {
    if (!imgEl || !url) return;
    imgEl.src = url;
  }

  function quickAddToCart(item, btn, sourceEl) {
    if (!item || !item.shoeId || !btn || btn.disabled) return;
    var product = state.productCache[item.shoeId] || null;
    var origText = btn.dataset.origLabel || btn.textContent || 'Add to Cart';
    btn.dataset.origLabel = origText;
    btn.disabled = true;
    btn.textContent = 'Adding…';

    var euSize = 42;
    if (product && Array.isArray(product.sizes) && product.sizes.length) {
      var parsed = parseInt(String(product.sizes[0]).replace(/\D+/g, ''), 10);
      if (parsed >= 35 && parsed <= 48) euSize = parsed;
      if (product.sizes.some(function (s) { return String(s).indexOf('42') !== -1; })) euSize = 42;
    }
    var priceNum = parseFloat(String(item.price || '').replace(/[^\d.]/g, '')) || (product && Number(product.base_price)) || 2500;

    fetch('/cart/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shoe_id: item.shoeId,
        shoe_name: item.title || (product && product.shoe_name) || 'VAYELLE Shoe',
        image_url: item.image || (product && product.image_url) || '',
        category: (product && product.category) || 'Sneakers',
        gender: (product && product.gender) || 'Unisex',
        base_price: priceNum,
        shoe_size_eu: euSize,
        quantity: 1,
        material: 'mesh',
        sole: 'flat',
        decos: [],
        quick_add: true,
        design_name: item.title || 'Standard Edition'
      })
    })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, data: j }; }); })
      .then(function (res) {
        if (!res.ok || !res.data || !res.data.success) {
          throw new Error((res.data && res.data.error) || 'Could not add to cart');
        }
        var flyImg = (sourceEl && sourceEl.src) || item.image || (res.data.cart_item && res.data.cart_item.image_url) || '';
        if (typeof window.vyFlyShoeToBag === 'function') {
          window.vyFlyShoeToBag({
            imageUrl: flyImg,
            sourceEl: sourceEl || btn,
            quantity: 1,
            shoeName: item.title || 'VAYELLE Shoe',
            redirectUrl: res.data.redirect || '/checkout'
          });
        }
        btn.classList.add('is-added');
        btn.textContent = 'Added ✓';
        setTimeout(function () {
          btn.disabled = false;
          btn.classList.remove('is-added');
          btn.textContent = origText;
        }, 1600);
      })
      .catch(function (err) {
        console.warn('[VAYELLE Showroom] Add to cart failed:', err);
        btn.textContent = 'Retry Cart';
        btn.disabled = false;
        setTimeout(function () {
          btn.textContent = origText;
        }, 1800);
      });
  }

  var _showroomAnglesManifest = null;
  var _showroomAnglesPromise = null;

  function loadShowroomAnglesManifest() {
    if (_showroomAnglesManifest) return Promise.resolve(_showroomAnglesManifest);
    if (_showroomAnglesPromise) return _showroomAnglesPromise;
    _showroomAnglesPromise = fetch('/static/images/showroom_previews/manifest.json')
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (j) {
        _showroomAnglesManifest = (j && j.angles && typeof j.angles === 'object') ? j.angles : {};
        return _showroomAnglesManifest;
      })
      .catch(function () {
        _showroomAnglesManifest = {};
        return _showroomAnglesManifest;
      });
    return _showroomAnglesPromise;
  }

  function renderAngleThumbButtons(el, primaryImage, product, itemShoeId) {
    var box = el.querySelector('#vyInspectThumbs');
    var visualImg = el.querySelector('#vyInspectVisual img');
    if (!box || !visualImg) return;

    function buildStrip(anglesMap) {
      var urls = [];
      if (primaryImage) urls.push(primaryImage);

      // Saved designs & community posts show custom user colors/art: NEVER mix in
      // unmodified base-shoe showroom angles (they show the wrong colors).
      var activeItem = state.items[state.index];
      var isCustomUserDesign = Boolean(
        activeItem && activeItem.card &&
        (activeItem.card.classList.contains('design-card') || activeItem.card.classList.contains('gallery-card'))
      );

      if (!isCustomUserDesign) {
        var sid = String(itemShoeId || (product && (product._id || product.shoe_id)) || '').trim();
        var cfgId = String((product && product.model_config_id) || '').trim();
        var extraAngles = (anglesMap && ((sid && anglesMap[sid]) || (cfgId && anglesMap[cfgId]))) || [];
        extraAngles.forEach(function (u) {
          if (u && urls.indexOf(u) === -1) urls.push(u);
        });

        var previews = (product && product.preview_images && typeof product.preview_images === 'object')
          ? product.preview_images : null;
        if (previews && urls.length < 3) {
          ['three_quarter', 'side', 'rear_three_quarter', 'front', 'rear', 'top', 'bottom'].forEach(function (k) {
            var pu = previews[k];
            if (pu && /\.webp(\?|$)/i.test(pu) && pu.indexOf('/showroom_previews/') !== -1 && urls.indexOf(pu) === -1) {
              urls.push(pu);
            }
          });
        }
      }
      if (urls.length <= 1) {
        box.style.display = 'none';
        box.innerHTML = '';
        return;
      }
      box.style.display = 'flex';
      box.innerHTML = '';
      urls.slice(0, 5).forEach(function (u, i) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vy-inspect-thumb-btn' + (i === 0 ? ' active' : '');
        btn.setAttribute('aria-label', 'Angle ' + (i + 1));
        var thumbImg = document.createElement('img');
        thumbImg.alt = '';
        thumbImg.onerror = function () {
          btn.remove();
          if (box.querySelectorAll('button').length <= 1) {
            box.style.display = 'none';
          }
        };
        btn.appendChild(thumbImg);
        applyCutoutToImg(thumbImg, u);
        btn.addEventListener('click', function () {
          applyCutoutToImg(visualImg, u);
          box.querySelectorAll('button').forEach(function (b) { b.classList.remove('active'); });
          btn.classList.add('active');
        });
        box.appendChild(btn);
      });
    }

    if (_showroomAnglesManifest) {
      buildStrip(_showroomAnglesManifest);
    } else {
      loadShowroomAnglesManifest().then(buildStrip);
    }
  }

  function renderModalContent(direction) {
    refreshItemsFromDOM();
    var item = state.items[state.index];
    if (!item) return;
    var el = ensureModal();
    var numLabel = String(state.index + 1).padStart(2, '0');
    var totalLabel = String(state.items.length).padStart(2, '0');

    var info = el.querySelector('#vyInspectInfo');
    info.classList.remove('is-switching');
    void info.offsetWidth;
    info.classList.add('is-switching');

    el.querySelector('#vyInspectKicker').textContent = 'NO. ' + numLabel + ' · ' + (item.badge || 'VAYELLE SHOWROOM');
    el.querySelector('#vyInspectTitle').textContent = item.title;
    el.querySelector('#vyInspectDesc').textContent = item.desc;
    el.querySelector('#vyInspectPrice').textContent = item.price || '—';
    el.querySelector('#vyInspectCounter').textContent = numLabel + ' / ' + totalLabel;
    renderSpecRows(el.querySelector('#vyInspectSpecs'), item, state.productCache[item.shoeId] || null);

    var primary = el.querySelector('#vyInspectPrimary');
    if (item.editHref) {
      primary.setAttribute('href', item.editHref);
      primary.textContent = 'Edit in Studio';
    } else if (item.studioHref) {
      primary.setAttribute('href', item.studioHref);
      primary.textContent = 'Customize This Shoe';
    } else if (item.detailHref) {
      primary.setAttribute('href', item.detailHref);
      primary.textContent = 'View Shoe Details';
    } else {
      primary.setAttribute('href', item.primaryHref || '/explore');
      primary.textContent = item.primaryLabel || 'View Details';
    }

    var secondary = el.querySelector('#vyInspectSecondary');
    if (item.shoeId && !item.card.classList.contains('design-card') && !item.card.classList.contains('gallery-card')) {
      secondary.style.display = 'inline-flex';
      secondary.disabled = false;
      secondary.classList.remove('is-added');
      secondary.dataset.origLabel = 'Add to Cart';
      secondary.textContent = 'Add to Cart';
      secondary.onclick = function (e) {
        e.preventDefault();
        var visualImg = el.querySelector('#vyInspectVisual img');
        quickAddToCart(item, secondary, visualImg);
      };
    } else {
      secondary.style.display = 'none';
      secondary.onclick = null;
    }

    var visual = el.querySelector('#vyInspectVisual');
    visual.classList.remove('vy-slide-right', 'vy-slide-left');
    visual.innerHTML = '';
    if (item.image) {
      var img = document.createElement('img');
      img.src = item.image;
      img.alt = item.title;
      visual.appendChild(img);
    } else {
      var fallback = document.createElement('span');
      fallback.style.fontSize = '4.5rem';
      fallback.textContent = '👟';
      visual.appendChild(fallback);
    }
    void visual.offsetWidth;
    visual.classList.add(direction === 'left' ? 'vy-slide-left' : 'vy-slide-right');

    renderAngleThumbButtons(el, item.image, state.productCache[item.shoeId] || null, item.shoeId);

    if (item.shoeId) {
      var activeIdx = state.index;
      fetchRealProduct(item.shoeId).then(function (product) {
        if (!product || state.index !== activeIdx) return;
        if (product.description) el.querySelector('#vyInspectDesc').textContent = product.description;
        if (product.shoe_type === 'customizable' && !item.editHref) {
          primary.setAttribute('href', '/studio?shoe_id=' + encodeURIComponent(item.shoeId));
          primary.textContent = 'Customize This Shoe';
        }
        renderSpecRows(el.querySelector('#vyInspectSpecs'), item, product);
        renderAngleThumbButtons(el, item.image, product, item.shoeId);
      });
    }
  }

  function openInspect(index) {
    hidePopupImmediate();
    refreshItemsFromDOM();
    if (!state.items.length) return;
    state.index = Math.max(0, Math.min(index || 0, state.items.length - 1));
    var el = ensureModal();
    renderModalContent('right');
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
  }

  function closeInspect() {
    if (!state.backdrop) return;
    state.backdrop.classList.remove('open');
    state.backdrop.setAttribute('aria-hidden', 'true');
  }

  function refreshItemsFromDOM() {
    var cards = document.querySelectorAll('.vy-showroom-page .vy-shelf-card');
    state.items = [];
    cards.forEach(function (card, idx) {
      card.dataset.vyIndex = String(idx);
      state.items.push(extractCardData(card));
    });
  }

  function ensureWallChrome(root) {
    root.querySelectorAll('.vy-showroom-wall').forEach(function (wall) {
      if (!wall.querySelector('.vy-wall-backdrop')) {
        var bd = document.createElement('div');
        bd.className = 'vy-wall-backdrop';
        bd.setAttribute('aria-hidden', 'true');
        wall.insertBefore(bd, wall.firstChild);
      }
    });
  }

  function injectFloatingShelf(card) {
    var preview = getPreviewContainer(card);
    if (!preview || preview.querySelector('.vy-float-shelf')) return;

    var spot = document.createElement('div');
    spot.className = 'vy-overhead-spot';
    spot.setAttribute('aria-hidden', 'true');

    var shelf = document.createElement('div');
    shelf.className = 'vy-float-shelf';
    shelf.setAttribute('aria-hidden', 'true');
    shelf.innerHTML =
      '<div class="vy-shelf-top"></div>' +
      '<div class="vy-shelf-contact"></div>' +
      '<div class="vy-shelf-edge"></div>' +
      '<div class="vy-puck-light"></div>';

    preview.insertBefore(spot, preview.firstChild);
    preview.appendChild(shelf);
  }

  function enhanceGalleryCards() {
    var root = document.querySelector('.vy-showroom-page');
    if (!root) return;

    ensureWallChrome(root);

    var grids = root.querySelectorAll(
      '#shopProductGrid, .retail-product-grid, .gallery-grid, .designs-grid, .reco-grid'
    );
    if (!grids.length) return;

    var revealTargets = [];
    grids.forEach(function (grid) {
      grid.classList.add('vy-wall-grid');
      var cards = grid.querySelectorAll(
        '.shop-product-card, .retail-product-card, .gallery-card, .design-card, .reco-card'
      );
      cards.forEach(function (card, localIdx) {
        classifyAndUpgradeCard(card, state.previewsMap);
        if (card.dataset.vyEnhanced === '1') return;
        card.dataset.vyEnhanced = '1';
        card.classList.add('vy-shelf-card', 'vy-reveal');
        card.style.transitionDelay = Math.min(localIdx, 8) * 40 + 'ms';
        injectFloatingShelf(card);

        card.addEventListener('mouseenter', function () {
          if (!isTouchOrCompact()) showPopupForCard(card);
        });
        card.addEventListener('mouseleave', function () {
          if (!isTouchOrCompact()) scheduleHidePopup();
        });

        card.addEventListener('click', function (e) {
          if (e.target && e.target.closest('button, a')) {
            // Allow clicks on underlying actions when triggered, except preview links inside showroom
            var anchor = e.target.closest('a');
            if (!anchor || (!anchor.classList.contains('shop-product-image') && !anchor.classList.contains('retail-product-image') && !anchor.classList.contains('gallery-preview-link'))) {
              return;
            }
          }
          e.preventDefault();
          refreshItemsFromDOM();
          if (isTouchOrCompact()) {
            if (state.activeCard === card && state.popup && state.popup.classList.contains('is-open')) {
              openInspect(Number(card.dataset.vyIndex || 0));
            } else {
              showPopupForCard(card);
            }
          } else {
            openInspect(Number(card.dataset.vyIndex || 0));
          }
        });

        revealTargets.push(card);
      });
    });

    refreshItemsFromDOM();

    if ('IntersectionObserver' in window) {
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08 });
      revealTargets.forEach(function (el) { obs.observe(el); });
      setTimeout(function () {
        revealTargets.forEach(function (el) { el.classList.add('is-visible'); });
      }, 320);
    } else {
      revealTargets.forEach(function (el) { el.classList.add('is-visible'); });
    }
  }

  function observeDynamicGrids() {
    if (typeof MutationObserver === 'undefined') return;
    ['shopProductGrid', 'recoConceptsGrid'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || el.dataset.vyObserved === '1') return;
      el.dataset.vyObserved = '1';
      var mo = new MutationObserver(function () {
        hidePopupImmediate();
        enhanceGalleryCards();
      });
      mo.observe(el, { childList: true });
    });
  }

  function initSizeFinder() {
    var slider = document.getElementById('vyFootLengthSlider');
    if (!slider || slider.dataset.vyBound === '1') return;
    slider.dataset.vyBound = '1';

    function updateSizes() {
      var cm = parseFloat(slider.value) || 26.5;
      var cmEl = document.getElementById('vyCmReadout');
      var euEl = document.getElementById('vySizeEU');
      var ukEl = document.getElementById('vySizeUK');
      var usEl = document.getElementById('vySizeUS');
      var eu = Math.round((cm + 1.5) * 1.5);
      var uk = ((eu - 33) * 0.8 + 1).toFixed(1).replace('.0', '');
      var us = (parseFloat(uk) + 1).toFixed(1).replace('.0', '');
      if (cmEl) cmEl.textContent = cm.toFixed(1) + ' cm';
      if (euEl) euEl.textContent = String(eu);
      if (ukEl) ukEl.textContent = uk;
      if (usEl) usEl.textContent = us;
    }

    slider.addEventListener('input', updateSizes);
    updateSizes();
  }

  function initOpenWallButtons() {
    document.querySelectorAll('.vy-showroom-page [data-vy-open-wall]').forEach(function (btn) {
      if (btn.dataset.vyBound === '1') return;
      btn.dataset.vyBound = '1';
      btn.addEventListener('click', function () {
        openInspect(0);
      });
    });
  }

  function boot() {
    if (!document.querySelector('.vy-showroom-page')) return;
    document.body.classList.add('vy-showroom-active');

    enhanceGalleryCards();
    observeDynamicGrids();
    initSizeFinder();
    initOpenWallButtons();

    document.addEventListener('click', function (e) {
      if (!state.popup || !state.popup.classList.contains('is-open')) return;
      if (e.target.closest('#' + POPUP_ID) || e.target.closest('.vy-shelf-card')) return;
      hidePopupImmediate();
    });

    window.addEventListener('scroll', function () {
      if (state.popup && state.popup.classList.contains('is-open') && state.activeCard) {
        positionPopupForCard(state.popup, state.activeCard);
      }
    }, { passive: true });

    loadShowroomManifest().then(function (previews) {
      if (!previews) return;
      document.querySelectorAll('.vy-showroom-page .vy-shelf-card').forEach(function (card) {
        classifyAndUpgradeCard(card, previews);
      });
      refreshItemsFromDOM();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.VayelleGalleryMotion = {
    refresh: enhanceGalleryCards,
    openInspect: openInspect,
    closeInspect: closeInspect
  };
})();
