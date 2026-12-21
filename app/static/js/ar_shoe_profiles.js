/**
 * VAYELLE Phase 2B — Isolated AR Shoe Profile Registry
 *
 * Maps existing `VAYELLE_SHOE_CONFIGS` entries (without modifying `shoe_configs.js`)
 * to verified AR normalization metadata:
 *   - `nativeFoot`: 'left' | 'right' | 'pair'
 *   - `canonicalYawRad`: Y-axis rotation (radians) so native toe points along +Z
 *   - `scaleMultiplier`: ratio from Heel-to-Toe landmark span to full shoe outsole length
 *   - `arSupported` / `isPair`: excludes multi-shoe pair GLBs until split in Blender
 */
(function (global) {
  'use strict';

  var PROFILES = {
    'genwear-adidas-samba-og': {
      shoeId: 'genwear-adidas-samba-og',
      displayName: 'Adidas Samba OG',
      nativeFoot: 'left',
      canonicalYawRad: 0,
      canonicalPitchRad: 0,
      canonicalRollRad: 0,
      scaleMultiplier: 1.40,
      ankleBias: 0.48,
      yOffset: 0,
      mirrorOppositeFoot: true,
      isPair: false,
      arSupported: true,
      notes: 'Uncompressed single left shoe (~1.63 MB); native toe at +Z (verified min/max bounds).'
    },
    'cloud-street': {
      shoeId: 'cloud-street',
      displayName: 'Cloud Street',
      nativeFoot: 'right',
      canonicalYawRad: -Math.PI / 2,
      canonicalPitchRad: 0,
      canonicalRollRad: 0,
      scaleMultiplier: 1.38,
      ankleBias: 0.48,
      yOffset: 0,
      mirrorOppositeFoot: true,
      isPair: false,
      arSupported: true,
      notes: 'Draco-compressed single shoe (~444 KB); heelDirectionX=-1 (native toe at +X).'
    },
    'vayelle-runner': {
      shoeId: 'vayelle-runner',
      displayName: 'VAYELLE Runner',
      nativeFoot: 'right',
      canonicalYawRad: Math.PI / 2,
      canonicalPitchRad: 0,
      canonicalRollRad: 0,
      scaleMultiplier: 1.42,
      ankleBias: 0.48,
      yOffset: 0,
      mirrorOppositeFoot: true,
      isPair: false,
      arSupported: true,
      notes: 'Draco-compressed single right shoe (~3.09 MB); heelDirectionX=1 (native toe at -X).'
    },
    'genwear-nike-vomero-18': {
      shoeId: 'genwear-nike-vomero-18',
      displayName: 'Nike Vomero 18 (Pair GLB — Excluded)',
      nativeFoot: 'pair',
      isPair: true,
      arSupported: false,
      notes: 'Excluded from single-foot placement because nike_vomero_18.glb embeds both shoes as one mesh.'
    },
    'vayelle-heel': {
      shoeId: 'vayelle-heel',
      displayName: 'VAYELLE Heel (Pair GLB — Excluded)',
      nativeFoot: 'pair',
      isPair: true,
      arSupported: false,
      notes: 'Excluded from single-foot placement because clover_heel.glb renders a fused pair.'
    }
  };

  function getArShoeProfile(shoeId) {
    if (!shoeId) return null;
    var p = PROFILES[shoeId];
    if (!p) return null;
    var baseCfg = (typeof global.vayelleGetConfig === 'function')
      ? global.vayelleGetConfig(shoeId)
      : null;
    return Object.assign({}, p, {
      config: baseCfg,
      modelPath: baseCfg ? baseCfg.modelPath : null,
      hiddenNodes: baseCfg && Array.isArray(baseCfg.hiddenNodes) ? baseCfg.hiddenNodes.slice() : []
    });
  }

  function listArShoes(includeUnsupported) {
    var out = [];
    Object.keys(PROFILES).forEach(function (id) {
      var prof = getArShoeProfile(id);
      if (!prof || !prof.modelPath) return;
      if (includeUnsupported || prof.arSupported) {
        out.push(prof);
      }
    });
    return out;
  }

  global.VAYELLE_AR_SHOE_PROFILES = PROFILES;
  global.vayelleGetArShoeProfile = getArShoeProfile;
  global.vayelleListArShoes = listArShoes;
})(typeof window !== 'undefined' ? window : globalThis);
