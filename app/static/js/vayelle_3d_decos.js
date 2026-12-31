/**
 * VAYELLE — Surface-Conforming Physical 3D Decorations Controller
 *
 * Loads Blender-built 3D .glb decorations from /static/models/decorations/manifest.json
 * via createVayelleGLTFLoader(), projects every vertex onto curved shoe meshes
 * along the hit surface normal (+0.0006 anti-z-fighting epsilon), parents the
 * conformed group onto the target shoe mesh (so it travels with Exploded View),
 * and supports interactive Add, Click-to-Select (transient ring, never exported),
 * Quick Zone placement, Click-to-Place, Reposition/Nudge, Scale, Rotate,
 * Finish/Tint presets, Show/Hide, and Delete.
 */
/* global THREE, createVayelleGLTFLoader, whenVayelleDecodersReady */
(function (global) {
  'use strict';

  var MANIFEST_URL = '/static/models/decorations/manifest.json';
  var ANTI_Z_EPSILON = 0.0006;

  var FINISH_PRESETS = {
    original:     { id: 'original',     label: 'Original',     mode: 'original', swatch: 'linear-gradient(135deg,#D4AF37,#F5EFE6)' },
    antique_gold:     { id: 'antique_gold',     label: 'Antique Gold',     mode: 'metal',  color: '#D4AF37', metalness: 0.90, roughness: 0.24, swatch: '#D4AF37' },
    bright_gold:      { id: 'bright_gold',      label: 'Bright Gold',      mode: 'metal',  color: '#F2C94C', metalness: 0.94, roughness: 0.14, swatch: '#F2C94C' },
    silver:           { id: 'silver',           label: 'Silver',           mode: 'metal',  color: '#DCE2EC', metalness: 0.92, roughness: 0.16, swatch: '#DCE2EC' },
    antique_silver:   { id: 'antique_silver',   label: 'Antique Silver',   mode: 'metal',  color: '#9BA3B0', metalness: 0.88, roughness: 0.28, swatch: '#9BA3B0' },
    champagne:    { id: 'champagne',    label: 'Champagne',    mode: 'metal', color: '#E8D5B7', metalness: 0.82, roughness: 0.24, swatch: '#E8D5B7' },
    rose_gold:    { id: 'rose_gold',    label: 'Rose Gold',    mode: 'metal', color: '#E09F87', metalness: 0.88, roughness: 0.20, swatch: '#E09F87' },
    ruby:         { id: 'ruby',         label: 'Ruby',         mode: 'gem',   color: '#B91C1C', metalness: 0.22, roughness: 0.10, clearcoat: 1.0, swatch: '#B91C1C' },
    emerald:          { id: 'emerald',          label: 'Emerald',          mode: 'gem',    color: '#047857', metalness: 0.22, roughness: 0.10, clearcoat: 1.0, swatch: '#047857' },
    onyx:             { id: 'onyx',             label: 'Onyx',             mode: 'gem',    color: '#18181B', metalness: 0.36, roughness: 0.14, clearcoat: 0.95, swatch: '#18181B' },
    crystal_clear:    { id: 'crystal_clear',    label: 'Crystal Clear',    mode: 'gem',    color: '#EEF4FF', metalness: 0.18, roughness: 0.04, clearcoat: 1.0, swatch: 'linear-gradient(135deg,#FFFFFF,#DCE9FF,#C5D8F5)' },
    pastel_pink:      { id: 'pastel_pink',      label: 'Pastel Pink',      mode: 'pastel', color: '#F4B6C2', metalness: 0.00, roughness: 0.88, clearcoat: 0.0, swatch: '#F4B6C2' },
    pastel_turquoise: { id: 'pastel_turquoise', label: 'Pastel Turquoise', mode: 'pastel', color: '#63D2C6', metalness: 0.00, roughness: 0.88, clearcoat: 0.0, swatch: '#63D2C6' },
    pastel_cream:     { id: 'pastel_cream',     label: 'Cream Ivory',      mode: 'pastel', color: '#F3E5CE', metalness: 0.00, roughness: 0.88, clearcoat: 0.0, swatch: '#F3E5CE' }
  };

  var QUICK_ZONES = [
    { id: 'toe_box',      label: 'Toe Box' },
    { id: 'outer_side',   label: 'Outer Side' },
    { id: 'inner_side',   label: 'Inner Side' },
    { id: 'heel_counter', label: 'Heel Counter' },
    { id: 'tongue',       label: 'Tongue' },
    { id: 'midsole_trim', label: 'Midsole Trim' }
  ];

  function createLoader() {
    if (typeof global.createVayelleGLTFLoader === 'function') {
      return global.createVayelleGLTFLoader();
    }
    var loader = new THREE.GLTFLoader();
    if (typeof THREE.DRACOLoader !== 'undefined') {
      var draco = new THREE.DRACOLoader();
      draco.setDecoderPath('/static/draco/');
      draco.preload();
      loader.setDRACOLoader(draco);
    }
    if (typeof global.MeshoptDecoder !== 'undefined' && typeof loader.setMeshoptDecoder === 'function') {
      loader.setMeshoptDecoder(global.MeshoptDecoder);
    }
    return loader;
  }

  function decodersReady() {
    if (typeof global.whenVayelleDecodersReady === 'function') {
      return global.whenVayelleDecodersReady();
    }
    return Promise.resolve();
  }

  /**
   * Convert KHR_mesh_quantization normalized integer BufferAttributes to Float32Array
   * because Three.js r128 Raycaster and BufferAttribute.getX/Y/Z read raw integers.
   */
  function _dequantizeNormalizedAttribute(attr) {
    if (!attr || !attr.normalized) return null;
    var rawArr = attr.array || (attr.data && attr.data.array);
    if (!rawArr || rawArr instanceof Float32Array) return null;
    var scale = 0;
    var clampMin = -Infinity;
    if (typeof Int8Array !== 'undefined' && rawArr instanceof Int8Array) {
      scale = 1 / 127;
      clampMin = -1;
    } else if (typeof Uint8Array !== 'undefined' && rawArr instanceof Uint8Array) {
      scale = 1 / 255;
      clampMin = 0;
    } else if (typeof Int16Array !== 'undefined' && rawArr instanceof Int16Array) {
      scale = 1 / 32767;
      clampMin = -1;
    } else if (typeof Uint16Array !== 'undefined' && rawArr instanceof Uint16Array) {
      scale = 1 / 65535;
      clampMin = 0;
    } else {
      return null;
    }
    var count = attr.count || 0;
    var itemSize = attr.itemSize || 3;
    var out = new Float32Array(count * itemSize);
    for (var i = 0; i < count; i++) {
      var base = i * itemSize;
      if (itemSize >= 1) out[base] = Math.max(clampMin, attr.getX(i) * scale);
      if (itemSize >= 2) out[base + 1] = Math.max(clampMin, attr.getY(i) * scale);
      if (itemSize >= 3) out[base + 2] = Math.max(clampMin, attr.getZ(i) * scale);
      if (itemSize >= 4 && typeof attr.getW === 'function') out[base + 3] = Math.max(clampMin, attr.getW(i) * scale);
    }
    return new THREE.BufferAttribute(out, itemSize, false);
  }

  function _ensureDequantizedGeometry(mesh) {
    if (!mesh || !mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.position) return;
    var geom = mesh.geometry;
    var pos = geom.attributes.position;
    var norm = geom.attributes.normal;
    if (!(pos && pos.normalized) && !(norm && norm.normalized)) return;
    var names = ['position', 'normal'];
    var posUpdated = false;
    for (var n = 0; n < names.length; n++) {
      var attrName = names[n];
      var attr = geom.attributes[attrName];
      var converted = _dequantizeNormalizedAttribute(attr);
      if (converted) {
        if (typeof geom.setAttribute === 'function') geom.setAttribute(attrName, converted);
        else if (typeof geom.addAttribute === 'function') geom.addAttribute(attrName, converted);
        geom.attributes[attrName].needsUpdate = true;
        if (attrName === 'position') posUpdated = true;
      }
    }
    if (posUpdated) {
      if (typeof geom.computeBoundingBox === 'function') geom.computeBoundingBox();
      if (typeof geom.computeBoundingSphere === 'function') geom.computeBoundingSphere();
    }
  }

  var ZONE_ALIASES = { vamp: 'toe_box', toe_cap: 'toe_box', quarter: 'outer_side' };

  function resolveZoneId(zoneId, item) {
    var raw = zoneId || (item && item.default_zone) || 'outer_side';
    return ZONE_ALIASES[raw] || raw;
  }

  function makeFallbackManifest() {
    return [
      { id: 'zardozi_medallion', name: 'Zardozi Medallion', category: 'zardozi', glb_url: '/static/models/decorations/zardozi_medallion.glb', preview_2d_url: '/static/designs/previews_3d/zardozi_medallion.png', default_scale: 1.0, default_zone: 'outer_side', description: 'Gold bullion coils, ivory seed-beads & champagne sequins', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals'] },
      { id: 'zardozi_paisley',   name: 'Zardozi Paisley',   category: 'zardozi', glb_url: '/static/models/decorations/zardozi_paisley.glb',   preview_2d_url: '/static/designs/previews_3d/zardozi_paisley.png',   default_scale: 1.0, default_zone: 'outer_side', description: 'Twisted gold zari paisley with raised pearl core', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals'] },
      { id: 'zardozi_border',    name: 'Zardozi Border',    category: 'zardozi', glb_url: '/static/models/decorations/zardozi_border.glb',    preview_2d_url: '/static/designs/previews_3d/zardozi_border.png',    default_scale: 1.0, default_zone: 'midsole_trim', description: 'Scalloped metallic thread loops & alternating pearls', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals'] },
      { id: 'floral_embroidery', name: 'Floral Embroidery', category: 'embroidery', glb_url: '/static/models/decorations/floral_embroidery.glb', preview_2d_url: '/static/designs/previews_3d/floral_embroidery.png', default_scale: 1.0, default_zone: 'toe_box', description: 'Raised 3D satin-stitch petals & gold French-knot core', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'women_sneakers'] },
      { id: 'rhinestone_cluster',name: 'Rhinestone Cluster',category: 'rhinestones', glb_url: '/static/models/decorations/rhinestone_cluster.glb', preview_2d_url: '/static/designs/previews_3d/rhinestone_cluster.png', default_scale: 1.0, default_zone: 'toe_box', description: 'Faceted crystal gems in 4-prong metallic bezels', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals'] },
      { id: 'pearl_rosette',     name: 'Pearl Rosette',     category: 'pearls',  glb_url: '/static/models/decorations/pearl_rosette.glb',     preview_2d_url: '/static/designs/previews_3d/pearl_rosette.png',     default_scale: 1.0, default_zone: 'tongue', description: 'Lustrous domed pearl rosette with gold spacer beads', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals'] },
      { id: 'pearl_band',        name: 'Pearl Band',        category: 'pearls',  glb_url: '/static/models/decorations/pearl_band.glb',        preview_2d_url: '/static/designs/previews_3d/pearl_band.png',        default_scale: 1.0, default_zone: 'midsole_trim', description: 'Double-row bridal pearl trim with gold spacers', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals'] },
      { id: 'vayelle_crest_3d',  name: 'VAYELLE Crest 3D',  category: 'logos',   glb_url: '/static/models/decorations/vayelle_crest_3d.glb',  preview_2d_url: '/static/designs/previews_3d/vayelle_crest_3d.png',  default_scale: 1.0, default_zone: 'tongue', description: 'Embossed V monogram shield with perimeter stitching', supports_tint: true, compatibility: ['shared'] },
      { id: 'vayelle_signature_mark_3d', name: 'VAYELLE Signature Mark', category: 'logos', glb_url: '/static/models/decorations/vayelle_signature_mark_3d.glb', preview_2d_url: '/static/designs/previews_3d/vayelle_signature_mark_3d.png', svg_url: '/static/designs/vayelle-signature-mark.svg', default_scale: 1.0, default_zone: 'outer_side', description: 'Original thin-line VAYELLE Fold-V signature mark in beveled 3D relief', supports_tint: true, compatibility: ['shared'] },
      { id: 'triple_stripe_3d',  name: 'Triple Stripe 3D',  category: 'logos',   glb_url: '/static/models/decorations/triple_stripe_3d.glb',  preview_2d_url: '/static/designs/previews_3d/triple_stripe_3d.png',  default_scale: 1.0, default_zone: 'outer_side', description: 'Raised beveled athletic stripes with fine stitching', supports_tint: true, compatibility: ['men_sneakers', 'women_sneakers', 'unisex_sneakers'] },
      { id: 'woven_emboss_patch',name: 'Woven Emboss',      category: 'patterns',glb_url: '/static/models/decorations/woven_emboss_patch.glb',preview_2d_url: '/static/designs/previews_3d/woven_emboss_patch.png',default_scale: 1.0, default_zone: 'heel_counter', description: 'Diamond-quilted & basketweave embossed relief patch', supports_tint: true, compatibility: ['shared'] },
      { id: 'bridal_pearl_flower_3d', name: 'Bridal Pearl Flower 3D', category: 'floral', glb_url: '/static/models/decorations/bridal_pearl_flower_3d.glb', preview_2d_url: '/static/designs/previews_3d/bridal_pearl_flower_3d.png', default_scale: 1.0, default_zone: 'toe_box', description: 'Sculpted 5-petal 3D champagne flower with lustrous pearl center', supports_tint: true, compatibility: ['shared'] },
      { id: 'layered_ivory_blossom_3d', name: 'Layered Ivory Blossom 3D', category: 'floral', glb_url: '/static/models/decorations/layered_ivory_blossom_3d.glb', preview_2d_url: '/static/designs/previews_3d/layered_ivory_blossom_3d.png', default_scale: 1.0, default_zone: 'toe_box', description: 'Multi-tiered 3D ruffled ivory blossom with pearl cluster core', supports_tint: true, compatibility: ['shared'] },
      { id: 'layered_gold_flower_3d', name: 'Layered Gold Flower 3D', category: 'floral', glb_url: '/static/models/decorations/layered_gold_flower_3d.glb', preview_2d_url: '/static/designs/previews_3d/layered_gold_flower_3d.png', default_scale: 1.0, default_zone: 'outer_side', description: 'Two-tier sculpted champagne-gold 3D flower with bezel-set pearl center', supports_tint: true, compatibility: ['shared'] },
      { id: 'textured_champagne_gold_flower_3d', name: 'Textured Champagne-Gold Flower 3D', category: 'floral', glb_url: '/static/models/decorations/textured_champagne_gold_flower_3d.glb', preview_2d_url: '/static/designs/previews_3d/textured_champagne_gold_flower_3d.png', default_scale: 1.0, default_zone: 'outer_side', description: 'Embossed scale-textured metallic champagne-gold 3D petals', supports_tint: true, compatibility: ['shared'] },
      { id: 'jewelled_gold_flower_3d', name: 'Jewelled Gold Flower 3D', category: 'floral', glb_url: '/static/models/decorations/jewelled_gold_flower_3d.glb', preview_2d_url: '/static/designs/previews_3d/jewelled_gold_flower_3d.png', default_scale: 1.0, default_zone: 'toe_box', description: 'Sculpted 3D gold flower with faceted central crystal and beaded gold rim', supports_tint: true, compatibility: ['shared'] },
      { id: 'raised_side_floral_ornament_3d', name: 'Raised Side Floral Ornament 3D', category: 'floral', glb_url: '/static/models/decorations/raised_side_floral_ornament_3d.glb', preview_2d_url: '/static/designs/previews_3d/raised_side_floral_ornament_3d.png', default_scale: 1.15, default_zone: 'heel_counter', description: 'Three-tier raised side floral arrangement with embossed gold layers', supports_tint: true, compatibility: ['shared'] },
      { id: 'bridal_blue_floral_embroidery_3d', name: 'Bridal Blue Floral Embroidery 3D', category: 'embroidery', glb_url: '/static/models/decorations/bridal_blue_floral_embroidery_3d.glb', preview_2d_url: '/static/designs/previews_3d/bridal_blue_floral_embroidery_3d.png', default_scale: 1.05, default_zone: 'outer_side', description: 'Powder-blue & ivory 3D satin-stitch floral spray with pearl & crystal cores', supports_tint: true, compatibility: ['shared'] },
      { id: 'couture_pearl_crystal_scatter_3d', name: 'Couture Pearl & Crystal Scatter 3D', category: 'pearls', glb_url: '/static/models/decorations/couture_pearl_crystal_scatter_3d.glb', preview_2d_url: '/static/designs/previews_3d/couture_pearl_crystal_scatter_3d.png', default_scale: 1.0, default_zone: 'toe_box', description: 'Graduated lustrous half-pearls & bezel-set faceted AB crystal cluster', supports_tint: true, compatibility: ['shared'] },
      { id: 'zardozi_bullion_vine_spray_3d', name: 'Zardozi Bullion Vine Spray 3D', category: 'zardozi', glb_url: '/static/models/decorations/zardozi_bullion_vine_spray_3d.glb', preview_2d_url: '/static/designs/previews_3d/zardozi_bullion_vine_spray_3d.png', default_scale: 1.05, default_zone: 'outer_side', description: 'Twisted metallic bullion-coil vine & raised leaves with pearl buds', supports_tint: true, compatibility: ['shared'] },
      { id: 'bridal_pearl_crystal_border_3d', name: 'Bridal Pearl & Crystal Border 3D', category: 'pearls', glb_url: '/static/models/decorations/bridal_pearl_crystal_border_3d.glb', preview_2d_url: '/static/designs/previews_3d/bridal_pearl_crystal_border_3d.png', default_scale: 1.0, default_zone: 'midsole_trim', description: 'Alternating graduated half-pearl and faceted crystal seam/midsole trim', supports_tint: true, compatibility: ['shared'] },
      { id: 'gold_botanical_floral_brooch_3d', name: 'Gold Botanical Floral Brooch 3D', category: 'floral', glb_url: '/static/models/decorations/gold_botanical_floral_brooch_3d.glb', preview_2d_url: '/static/designs/previews_3d/gold_botanical_floral_brooch_3d.png', default_scale: 1.05, default_zone: 'toe_box', description: 'Sculpted champagne-gold floral brooch with ribbed petals, veined leaves, pearls & crystals', supports_tint: true, compatibility: ['shared'] },
      { id: 'nude_petal_pearl_flower_3d', name: 'Nude Petal Pearl Flower 3D', category: 'floral', glb_url: '/static/models/decorations/nude_petal_pearl_flower_3d.glb', preview_2d_url: '/static/designs/previews_3d/nude_petal_pearl_flower_3d.png', default_scale: 0.95, default_zone: 'outer_side', description: 'Original 5-petal cupped nude leather flower with pearl center and gold micro-stamens', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals'] },
      { id: 'slim_heel_blossom_3d', name: 'Slim Heel Blossom 3D', category: 'floral', glb_url: '/static/models/decorations/slim_heel_blossom_3d.glb', preview_2d_url: '/static/designs/previews_3d/slim_heel_blossom_3d.png', default_scale: 0.85, default_zone: 'heel_counter', description: 'Original dainty curved 5-petal blossom with pearl center for heels and straps', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals'] },
      { id: 'crystal_round_single_3d', name: 'Single Round Crystal 3D', category: 'rhinestones', glb_url: '/static/models/decorations/crystal_round_single_3d.glb', preview_2d_url: '/static/designs/previews_3d/crystal_round_single_3d.png', default_scale: 0.24, default_zone: 'toe_box', description: 'Individual brilliant-cut 16-facet round solitaire crystal in 4-prong silver bezel', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'crystal_oval_rhinestone_3d', name: 'Oval Faceted Rhinestone 3D', category: 'rhinestones', glb_url: '/static/models/decorations/crystal_oval_rhinestone_3d.glb', preview_2d_url: '/static/designs/previews_3d/crystal_oval_rhinestone_3d.png', default_scale: 0.34, default_zone: 'toe_box', description: 'Elongated oval brilliant-cut rhinestone with crisp crown facets', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'crystal_faceted_gemstone_3d', name: 'Faceted Cushion Gemstone 3D', category: 'rhinestones', glb_url: '/static/models/decorations/crystal_faceted_gemstone_3d.glb', preview_2d_url: '/static/designs/previews_3d/crystal_faceted_gemstone_3d.png', default_scale: 0.42, default_zone: 'outer_side', description: 'Cushion-cut step-faceted gemstone with corner prongs', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'crystal_mini_cluster_3d', name: 'Crystal Pavé Cluster 3D', category: 'rhinestones', glb_url: '/static/models/decorations/crystal_mini_cluster_3d.glb', preview_2d_url: '/static/designs/previews_3d/crystal_mini_cluster_3d.png', default_scale: 0.88, default_zone: 'toe_box', description: 'Mixed-cut cluster of 11 graduated crystals with pearl accents', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'crystal_statement_brooch_3d', name: 'Statement Crystal Stone 3D', category: 'rhinestones', glb_url: '/static/models/decorations/crystal_statement_brooch_3d.glb', preview_2d_url: '/static/designs/previews_3d/crystal_statement_brooch_3d.png', default_scale: 0.68, default_zone: 'toe_box', description: 'Large cushion centerpiece crystal haloed by accent stones', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'fluffy_flower_3d', name: 'Fluffy Flower 3D', category: 'floral', glb_url: '/static/models/decorations/feather_medium_cluster_cream_3d.glb', preview_2d_url: '/static/designs/previews_3d/feather_medium_cluster_cream_3d.png', default_scale: 1.05, default_zone: 'toe_box', description: 'Reusable volumetric 3D flower ornament with editable color', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'fur_strap_trim_3d', name: 'Fluffy Fur Strap / Trim 3D', category: 'fur', glb_url: '/static/models/decorations/fur_strap_trim_3d.glb', preview_2d_url: '/static/designs/previews_3d/fur_strap_trim_3d.png', default_scale: 2.35, default_zone: 'toe_box', description: 'Dense volumetric 3D faux fur strap trim with radiating guard hairs', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'fur_puff_cluster_3d', name: 'Fluffy Fur Puff / Cluster 3D', category: 'fur', glb_url: '/static/models/decorations/fur_puff_cluster_3d.glb', preview_2d_url: '/static/designs/previews_3d/fur_puff_cluster_3d.png', default_scale: 1.10, default_zone: 'toe_box', description: 'Voluminous rounded 3D faux fur puff cluster with fine wispy fibers', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'zardozi_panel_floral_3d', name: 'Zardozi Floral Sequin Panel 3D', category: 'zardozi', glb_url: '/static/models/decorations/zardozi_panel_floral_3d.glb', preview_2d_url: '/static/designs/previews_3d/zardozi_panel_floral_3d.png', default_scale: 1.95, default_zone: 'toe_box', description: 'Raised coiled gold dabka rosette panel with tilted sequins and scroll vines', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'zardozi_pearl_crystal_grid_3d', name: 'Zardozi Pearl & Crystal Band 3D', category: 'zardozi', glb_url: '/static/models/decorations/zardozi_pearl_crystal_grid_3d.glb', preview_2d_url: '/static/designs/previews_3d/zardozi_pearl_crystal_grid_3d.png', default_scale: 1.95, default_zone: 'toe_box', description: 'Diagonal lattice of lustrous pearls, faceted crystals, and gold seed-beads', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'zardozi_star_flower_border_3d', name: 'Zardozi Geometric Star Flower 3D', category: 'zardozi', glb_url: '/static/models/decorations/zardozi_star_flower_border_3d.glb', preview_2d_url: '/static/designs/previews_3d/zardozi_star_flower_border_3d.png', default_scale: 1.95, default_zone: 'toe_box', description: 'Antique-silver geometric 5-petal star-flowers with pearl divider arches', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] },
      { id: 'zardozi_dabka_mirror_floral_3d', name: 'Zardozi Dabka Leaf & Mirror 3D', category: 'zardozi', glb_url: '/static/models/decorations/zardozi_dabka_mirror_floral_3d.glb', preview_2d_url: '/static/designs/previews_3d/zardozi_dabka_mirror_floral_3d.png', default_scale: 1.95, default_zone: 'toe_box', description: '4-petal herringbone gold dabka leaf-flower with shisha mirror-work rings', supports_tint: true, compatibility: ['women_heels', 'women_flats_sandals', 'shared'] }
    ];
  }

  var _furAlphaTexCache = {};

  function _getFurShellAlphaTexture(layerIdx, totalLayers) {
    var key = layerIdx + '_' + totalLayers;
    if (_furAlphaTexCache[key]) return _furAlphaTexCache[key];
    if (typeof document === 'undefined' || typeof THREE === 'undefined') return null;

    var size = 512;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;

    var layerFrac = layerIdx / Math.max(1, totalLayers - 1);
    // Base shell (0) is solid dark root; higher shells reveal tapered individual hair strands
    if (layerIdx === 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, size, size);
    } else {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, size, size);
      // Deterministic PRNG so all 16 shells align vertically into real 3D tapered hair cones
      var seed = 13379;
      function rand() {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      }
      var nStrands = 3800;
      for (var i = 0; i < nStrands; i++) {
        var sx = rand() * size;
        var sy = rand() * size;
        // Mix of short & medium-long fibers so outer fur silhouettes feel soft and organic
        var maxLen = 0.28 + 0.72 * Math.pow(rand(), 0.75);
        var baseR = 2.6 + rand() * 3.8;
        if (layerFrac > maxLen) continue;
        var t = layerFrac / Math.max(0.05, maxLen);
        var r = Math.max(0.85, baseR * (1.0 - t * 0.76));
        var bright = Math.round(255 * Math.min(1.0, 0.85 + 0.15 * (1.0 - t)));
        ctx.fillStyle = 'rgb(' + bright + ',' + bright + ',' + bright + ')';
        // Draw wrapped so tiled UVs never show seams
        for (var wx = -1; wx <= 1; wx++) {
          for (var wy = -1; wy <= 1; wy++) {
            var dx = sx + wx * size;
            var dy = sy + wy * size;
            if (dx < -r || dx > size + r || dy < -r || dy > size + r) continue;
            ctx.beginPath();
            ctx.arc(dx, dy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    _furAlphaTexCache[key] = tex;
    return tex;
  }

  function snapshotMaterial(mat) {
    if (!mat) return {};
    return {
      colorHex: mat.color ? mat.color.getHex() : 0xffffff,
      metalness: typeof mat.metalness === 'number' ? mat.metalness : 0.0,
      roughness: typeof mat.roughness === 'number' ? mat.roughness : 0.5,
      clearcoat: typeof mat.clearcoat === 'number' ? mat.clearcoat : 0.0,
      clearcoatRoughness: typeof mat.clearcoatRoughness === 'number' ? mat.clearcoatRoughness : 0.1,
      envMapIntensity: typeof mat.envMapIntensity === 'number' ? mat.envMapIntensity : 1.0,
      emissiveHex: mat.emissive ? mat.emissive.getHex() : 0x000000,
      emissiveIntensity: typeof mat.emissiveIntensity === 'number' ? mat.emissiveIntensity : 0
    };
  }

  function restoreMaterial(mat, snap) {
    if (!mat || !snap) return;
    if (mat.color && typeof snap.colorHex === 'number') mat.color.setHex(snap.colorHex);
    if (typeof mat.metalness === 'number') mat.metalness = snap.metalness;
    if (typeof mat.roughness === 'number') mat.roughness = snap.roughness;
    if (typeof mat.clearcoat === 'number') mat.clearcoat = snap.clearcoat;
    if (typeof mat.clearcoatRoughness === 'number') mat.clearcoatRoughness = snap.clearcoatRoughness;
    if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = snap.envMapIntensity;
    if (mat.emissive && typeof snap.emissiveHex === 'number') {
      mat.emissive.setHex(snap.emissiveHex);
      mat.emissiveIntensity = snap.emissiveIntensity || 0;
    }
    mat.needsUpdate = true;
  }

  var Vayelle3DDecos = {
    _scene: null,
    _camera: null,
    _renderer: null,
    _glbGroup: null,
    _config: null,
    _assembly: null,
    _manifest: [],
    _manifestLoaded: false,
    _templateCache: {},
    _templatePromises: {},
    _instances: [],
    _selectedId: null,
    _placeModeItem: null,
    _repositionMode: false,
    _raycaster: null,
    _pointerDown: null,
    _boundDown: null,
    _boundUp: null,
    _callbacks: {},
    _nextId: 1,
    _hydrateSeq: 0,
    _productId: null,
    _shoeBasis: null,
    _lastConsumedEvent: null,
    _controls: null,
    _dragState: null,

    wasEventConsumed: function (e) {
      return Boolean(e && this._lastConsumedEvent === e);
    },

    _setControlsEnabled: function (enabled) {
      if (this._controls && typeof this._controls.enabled === 'boolean') {
        this._controls.enabled = Boolean(enabled);
      }
    },

    init: function (opts) {
      opts = opts || {};
      this._scene = opts.scene || this._scene;
      this._camera = opts.camera || this._camera;
      this._renderer = opts.renderer || this._renderer;
      this._assembly = opts.assembly || this._assembly;
      this._controls = opts.controls || this._controls;
      this._callbacks = {
        onManifestLoaded: opts.onManifestLoaded || null,
        onInstancesChange: opts.onInstancesChange || null,
        onSelect: opts.onSelect || null,
        onPlaceModeChange: opts.onPlaceModeChange || null,
        onStatus: opts.onStatus || null
      };
      if (!this._raycaster && typeof THREE !== 'undefined') {
        this._raycaster = new THREE.Raycaster();
      }
      this._attachPointerListeners();
      if (opts.glbGroup) {
        this.setTargetModel(opts.glbGroup, opts.config || null);
      }
      if (!this._manifestLoaded) {
        this.loadManifest();
      }
      return this;
    },

    getFinishes: function () {
      return Object.keys(FINISH_PRESETS).map(function (k) { return FINISH_PRESETS[k]; });
    },

    getZones: function () {
      return QUICK_ZONES.slice();
    },

    getManifest: function () {
      return this._manifest.slice();
    },

    resolveShoeProfile: function (product, cfg) {
      if (global.VayelleDecoSync && typeof global.VayelleDecoSync.resolveShoeProfile === 'function') {
        return global.VayelleDecoSync.resolveShoeProfile(product, cfg || this._config);
      }
      var g = String((product && product.gender) || '').trim() || 'Unisex';
      var c = String((product && product.category) || (cfg && cfg.category) || 'Sneakers');
      return { profileKey: 'unisex_sneakers', label: 'Unisex Sneakers', gender: g, category: c };
    },

    isItemCompatible: function (item, profile, showAll) {
      if (global.VayelleDecoSync && typeof global.VayelleDecoSync.isItemCompatible === 'function') {
        return global.VayelleDecoSync.isItemCompatible(item, profile, showAll);
      }
      if (showAll) return true;
      var tags = Array.isArray(item && item.compatibility) ? item.compatibility : [];
      if (!tags.length) return false;
      if (tags.indexOf('shared') !== -1) return true;
      return Boolean(profile && profile.profileKey && tags.indexOf(profile.profileKey) !== -1);
    },

    getCompatibleManifest: function (product, cfg, showAll) {
      var items = this.getManifest();
      var profile = this.resolveShoeProfile(product, cfg || this._config);
      if (global.VayelleDecoSync && typeof global.VayelleDecoSync.filterManifest === 'function') {
        return global.VayelleDecoSync.filterManifest(items, profile, showAll);
      }
      var self = this;
      return items.filter(function (item) {
        return Boolean(showAll) || self.isItemCompatible(item, profile, false);
      });
    },

    getInstances: function () {
      return this._instances.slice();
    },

    getSelectedInstance: function () {
      var id = this._selectedId;
      for (var i = 0; i < this._instances.length; i++) {
        if (this._instances[i].id === id) return this._instances[i];
      }
      return null;
    },

    isPlaceModeActive: function () {
      return Boolean(this._placeModeItem || this._repositionMode);
    },

    loadManifest: function () {
      var self = this;
      return fetch(MANIFEST_URL, { cache: 'no-cache' })
        .then(function (resp) {
          if (!resp.ok) throw new Error('Manifest HTTP ' + resp.status);
          return resp.json();
        })
        .then(function (data) {
          var list = Array.isArray(data) ? data : (Array.isArray(data && data.decorations) ? data.decorations : []);
          if (!list.length) list = makeFallbackManifest();
          self._manifest = list;
          self._manifestLoaded = true;
          if (self._callbacks.onManifestLoaded) self._callbacks.onManifestLoaded(list);
          return list;
        })
        .catch(function (err) {
          console.warn('[VAYELLE 3D Decos] Manifest not ready yet, using fallback catalog:', err);
          self._manifest = makeFallbackManifest();
          if (self._callbacks.onManifestLoaded) self._callbacks.onManifestLoaded(self._manifest);
          return self._manifest;
        });
    },

    setTargetModel: function (glbGroup, config, productId) {
      this._hydrateSeq++;
      this.clearAll(true);
      this._glbGroup = glbGroup;
      this._config = config || null;
      if (productId !== undefined) this._productId = productId || null;
      this._shoeBasis = null;
      if (glbGroup) {
        glbGroup.traverse(function (obj) {
          if (obj.isMesh) _ensureDequantizedGeometry(obj);
        });
        this._computeShoeBasis();
      }
    },

    setShoeRoot: function (glbGroup, config, productId) {
      return this.setTargetModel(glbGroup, config, productId);
    },

    _getTargetMeshes: function () {
      if (this._assembly && typeof this._assembly.getMeshes === 'function') {
        var list = this._assembly.getMeshes();
        if (list && list.length) {
          var visList = list.filter(function (m) { return m && m.visible; });
          for (var i = 0; i < visList.length; i++) {
            _ensureDequantizedGeometry(visList[i]);
          }
          return visList;
        }
      }
      var meshes = [];
      if (!this._glbGroup) return meshes;
      var hidden = (this._config && Array.isArray(this._config.hiddenNodes)) ? this._config.hiddenNodes : [];
      this._glbGroup.traverse(function (obj) {
        if (!obj.isMesh || !obj.visible) return;
        if (hidden.indexOf(obj.name) !== -1) return;
        var cur = obj;
        while (cur) {
          var ud = cur.userData || {};
          if (ud.vayelle3DDeco || ud.vayelleViewerPhysicalDetail || ud.vayelleDecalOverlay || ud.vayelleTransientHighlight) return;
          cur = cur.parent;
        }
        _ensureDequantizedGeometry(obj);
        meshes.push(obj);
      });
      return meshes;
    },

    _computeShoeBasis: function () {
      var meshes = this._getTargetMeshes();
      if (!meshes.length) return null;
      this._glbGroup.updateMatrixWorld(true);
      var box = new THREE.Box3();
      for (var i = 0; i < meshes.length; i++) {
        box.union(new THREE.Box3().setFromObject(meshes[i]));
      }
      if (box.isEmpty()) return null;
      var center = box.getCenter(new THREE.Vector3());
      var size = box.getSize(new THREE.Vector3());
      var maxDim = Math.max(size.x, size.y, size.z, 0.001);
      var longAxis = size.x >= size.z ? 'x' : 'z';
      var latAxis = longAxis === 'x' ? 'z' : 'x';

      // Detect toe sign consistently with VayelleAssembly
      var toeSign = 1;
      if (this._assembly && this._assembly._shoeInfo) {
        toeSign = this._assembly._shoeInfo.toeSign;
      } else {
        var toePos = null, heelPos = null;
        for (var j = 0; j < meshes.length; j++) {
          var n = (meshes[j].name || '').toLowerCase();
          var mb = new THREE.Box3().setFromObject(meshes[j]).getCenter(new THREE.Vector3());
          if (!toePos && (n.indexOf('toe') !== -1 || n === 'caps')) toePos = mb;
          if (!heelPos && (n.indexOf('heel') !== -1 || n === 'patch')) heelPos = mb;
        }
        if (toePos && heelPos) toeSign = toePos[longAxis] >= heelPos[longAxis] ? 1 : -1;
        else if (this._config && typeof this._config.heelDirectionX === 'number' && longAxis === 'x') {
          toeSign = this._config.heelDirectionX > 0 ? -1 : 1;
        } else {
          var posMaxY = -Infinity, negMaxY = -Infinity, v = new THREE.Vector3();
          for (var m = 0; m < meshes.length; m++) {
            var pos = meshes[m].geometry && meshes[m].geometry.attributes && meshes[m].geometry.attributes.position;
            if (!pos) continue;
            var step = Math.max(1, Math.floor(pos.count / 100));
            for (var k = 0; k < pos.count; k += step) {
              v.fromBufferAttribute(pos, k).applyMatrix4(meshes[m].matrixWorld);
              if (v[longAxis] >= center[longAxis]) posMaxY = Math.max(posMaxY, v.y);
              else negMaxY = Math.max(negMaxY, v.y);
            }
          }
          if (posMaxY > -Infinity && negMaxY > -Infinity) toeSign = posMaxY <= negMaxY ? 1 : -1;
        }
      }

      var toeDir = new THREE.Vector3(longAxis === 'x' ? toeSign : 0, 0, longAxis === 'z' ? toeSign : 0);
      var upDir = new THREE.Vector3(0, 1, 0);
      var sideDir = new THREE.Vector3().crossVectors(upDir, toeDir).normalize();

      this._shoeBasis = {
        box: box,
        center: center,
        size: size,
        maxDim: maxDim,
        longAxis: longAxis,
        latAxis: latAxis,
        toeDir: toeDir,
        upDir: upDir,
        sideDir: sideDir
      };
      return this._shoeBasis;
    },

    _getScreenCenterForInstance: function (inst) {
      if (!inst || !inst.group || !this._camera || !this._renderer || !this._renderer.domElement) return null;
      var rect = this._renderer.domElement.getBoundingClientRect();
      var wp = new THREE.Vector3();
      inst.group.getWorldPosition(wp);
      wp.project(this._camera);
      return {
        x: rect.left + (wp.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-wp.y * 0.5 + 0.5) * rect.height
      };
    },

    _getPointerHitContext: function (e) {
      if (!this._renderer || !this._camera || !this._raycaster) return null;
      var rect = this._renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      var ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this._raycaster.setFromCamera(ndc, this._camera);
      return { rect: rect, ndc: ndc };
    },

    _attachPointerListeners: function () {
      if (!this._renderer || !this._renderer.domElement) return;
      var dom = this._renderer.domElement;
      if (this._boundDown) dom.removeEventListener('pointerdown', this._boundDown, true);
      if (this._boundMove) window.removeEventListener('pointermove', this._boundMove);
      if (this._boundUp) window.removeEventListener('pointerup', this._boundUp, true);
      if (this._boundCancel) window.removeEventListener('pointercancel', this._boundCancel, true);
      var self = this;

      this._boundDown = function (e) {
        if (e.button !== 0) return;
        self._pointerDown = { x: e.clientX, y: e.clientY, time: Date.now() };
        if (self._placeModeItem || self._repositionMode) return;
        if (!self._getPointerHitContext(e)) return;

        // 1. Check direct manipulation handles on the currently selected 3D decoration
        var sel = self.getSelectedInstance();
        if (sel && sel.selectionRing) {
          var handleMeshes = [];
          sel.selectionRing.traverse(function (o) {
            if (o.isMesh && o.userData && o.userData.vayelleDecoHandle) {
              handleMeshes.push(o);
            }
          });
          if (handleMeshes.length) {
            var hHits = self._raycaster.intersectObjects(handleMeshes, false);
            if (hHits.length) {
              var hType = hHits[0].object.userData.vayelleDecoHandle;
              var center = self._getScreenCenterForInstance(sel);
              if (center) {
                self._dragState = {
                  mode: hType,
                  id: sel.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  centerX: center.x,
                  centerY: center.y,
                  startScale: Number(sel.scale) || 1.0,
                  startDist: Math.max(12, Math.hypot(e.clientX - center.x, e.clientY - center.y)),
                  startRotation: Number(sel.rotationDeg) || 0,
                  startAngle: Math.atan2(e.clientY - center.y, e.clientX - center.x)
                };
                self._setControlsEnabled(false);
                e.stopPropagation();
                return;
              }
            }
          }
        }

        // 2. Check direct drag-to-move on any visible placed 3D decoration
        var decoMeshes = [];
        for (var i = 0; i < self._instances.length; i++) {
          var inst = self._instances[i];
          if (!inst.visible || !inst.group) continue;
          inst.group.traverse(function (o) {
            if (o.isMesh && !(o.userData && o.userData.vayelleTransientHighlight)) {
              decoMeshes.push(o);
            }
          });
        }
        if (decoMeshes.length) {
          var dHits = self._raycaster.intersectObjects(decoMeshes, false);
          if (dHits.length) {
            var clickedId = self._findInstanceIdFromObject(dHits[0].object);
            if (clickedId) {
              self._lastConsumedEvent = e;
              self.selectInstance(clickedId);
              self._dragState = {
                mode: 'move',
                id: clickedId,
                startX: e.clientX,
                startY: e.clientY,
                moved: false
              };
              self._setControlsEnabled(false);
              e.stopPropagation();
            }
          }
        }
      };

      this._boundMove = function (e) {
        if (!self._dragState) return;
        var ds = self._dragState;
        if (ds.mode === 'move') {
          if (!ds.moved && Math.hypot(e.clientX - ds.startX, e.clientY - ds.startY) < 3) return;
          ds.moved = true;
          if (!self._getPointerHitContext(e)) return;
          var shoeMeshes = self._getTargetMeshes();
          if (!shoeMeshes.length) return;
          var shoeHits = self._raycaster.intersectObjects(shoeMeshes, false);
          if (shoeHits.length) {
            var hit = shoeHits[0];
            var wn = self._computeOutwardWorldNormal(hit);
            self.repositionSelectedToHit(hit.object, hit.point, wn);
          }
        } else if (ds.mode === 'resize') {
          var curDist = Math.max(8, Math.hypot(e.clientX - ds.centerX, e.clientY - ds.centerY));
          var nextScale = Math.max(0.4, Math.min(2.4, ds.startScale * (curDist / ds.startDist)));
          self.setSelectedScale(nextScale);
        } else if (ds.mode === 'rotate') {
          var curAngle = Math.atan2(e.clientY - ds.centerY, e.clientX - ds.centerX);
          var deltaDeg = ((curAngle - ds.startAngle) * 180) / Math.PI;
          var nextRot = Math.round(ds.startRotation - deltaDeg);
          while (nextRot > 180) nextRot -= 360;
          while (nextRot < -180) nextRot += 360;
          self.setSelectedRotation(nextRot);
        }
      };

      var finishDrag = function () {
        if (self._dragState) {
          self._dragState = null;
          self._pointerDown = null;
          self._setControlsEnabled(true);
          self._emitChange();
        }
      };

      this._boundUp = function (e) {
        if (self._dragState) {
          finishDrag();
          return;
        }
        if (e.button !== 0 || !self._pointerDown) return;
        var dx = e.clientX - self._pointerDown.x;
        var dy = e.clientY - self._pointerDown.y;
        var dt = Date.now() - self._pointerDown.time;
        self._pointerDown = null;
        if (Math.hypot(dx, dy) > 5 || dt > 450) return;
        self._onCanvasClick(e);
      };

      this._boundCancel = function () {
        finishDrag();
      };

      dom.addEventListener('pointerdown', this._boundDown, true);
      window.addEventListener('pointermove', this._boundMove);
      window.addEventListener('pointerup', this._boundUp, true);
      window.addEventListener('pointercancel', this._boundCancel, true);
    },

    _onCanvasClick: function (e) {
      if (!this._renderer || !this._camera || !this._raycaster) return;
      var rect = this._renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this._raycaster.setFromCamera(ndc, this._camera);

      // 1. Place Mode or Reposition Mode: raycast shoe meshes
      if (this._placeModeItem || this._repositionMode) {
        var shoeMeshes = this._getTargetMeshes();
        if (!shoeMeshes.length) return;
        var shoeHits = this._raycaster.intersectObjects(shoeMeshes, false);
        if (!shoeHits.length) return;
        this._lastConsumedEvent = e;
        var hit = shoeHits[0];
        var worldNormal = this._computeOutwardWorldNormal(hit);
        if (this._repositionMode && this._selectedId) {
          this.repositionSelectedToHit(hit.object, hit.point, worldNormal);
          this.setRepositionMode(false);
        } else if (this._placeModeItem) {
          var item = this._placeModeItem;
          this.placeDecorationAtHit(item, hit.object, hit.point, worldNormal);
        }
        return;
      }

      // 2. Normal click: check if user clicked an existing 3D decoration mesh
      var decoMeshes = [];
      for (var i = 0; i < this._instances.length; i++) {
        var inst = this._instances[i];
        if (!inst.visible || !inst.group) continue;
        inst.group.traverse(function (o) {
          if (o.isMesh && !(o.userData && o.userData.vayelleTransientHighlight)) {
            decoMeshes.push(o);
          }
        });
      }
      if (decoMeshes.length) {
        var decoHits = this._raycaster.intersectObjects(decoMeshes, false);
        if (decoHits.length) {
          var clickedId = this._findInstanceIdFromObject(decoHits[0].object);
          if (clickedId) {
            this._lastConsumedEvent = e;
            this.selectInstance(clickedId);
            return;
          }
        }
      }

      // Clicking elsewhere deselects decoration (transient ring removed, decoration stays visible!)
      if (this._selectedId) {
        this.deselect();
      }
    },

    _findInstanceIdFromObject: function (obj) {
      var cur = obj;
      while (cur) {
        if (cur.userData && cur.userData.vayelleDecoInstanceId) {
          return cur.userData.vayelleDecoInstanceId;
        }
        cur = cur.parent;
      }
      return null;
    },

    _computeOutwardWorldNormal: function (hit) {
      var n = new THREE.Vector3(0, 0, 1);
      if (hit && hit.face && hit.face.normal && hit.object) {
        n.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
      }
      if (this._camera && hit && hit.point) {
        var toCam = this._camera.position.clone().sub(hit.point);
        if (n.dot(toCam) < 0) n.negate();
      }
      return n;
    },

    enterPlaceMode: function (itemOrId) {
      var item = typeof itemOrId === 'string' ? this.findManifestItem(itemOrId) : itemOrId;
      if (!item) return;
      this._repositionMode = false;
      this._placeModeItem = item;
      this._updateCursor();
      if (this._callbacks.onPlaceModeChange) {
        this._callbacks.onPlaceModeChange({ mode: 'place', item: item });
      }
    },

    cancelPlaceMode: function () {
      this._placeModeItem = null;
      this._repositionMode = false;
      this._updateCursor();
      if (this._callbacks.onPlaceModeChange) {
        this._callbacks.onPlaceModeChange({ mode: 'idle', item: null });
      }
    },

    setRepositionMode: function (active) {
      if (active && !this._selectedId) return;
      this._placeModeItem = null;
      this._repositionMode = Boolean(active);
      this._updateCursor();
      if (this._callbacks.onPlaceModeChange) {
        this._callbacks.onPlaceModeChange({
          mode: this._repositionMode ? 'reposition' : 'idle',
          item: null
        });
      }
    },

    _updateCursor: function () {
      if (!this._renderer || !this._renderer.domElement) return;
      this._renderer.domElement.style.cursor = this.isPlaceModeActive() ? 'crosshair' : '';
    },

    findManifestItem: function (id) {
      for (var i = 0; i < this._manifest.length; i++) {
        if (this._manifest[i].id === id) return this._manifest[i];
      }
      return null;
    },

    _loadTemplate: function (item) {
      var url = item.glb_url;
      if (this._templateCache[url]) {
        return Promise.resolve(this._templateCache[url]);
      }
      if (this._templatePromises[url]) {
        return this._templatePromises[url];
      }
      var self = this;
      var loader = createLoader();
      var promise = decodersReady().then(function () {
        return new Promise(function (resolve, reject) {
          loader.load(
            url,
            function (gltf) {
              var normalized = self._normalizeTemplate(gltf.scene);
              self._templateCache[url] = normalized;
              delete self._templatePromises[url];
              resolve(normalized);
            },
            undefined,
            function (err) {
              delete self._templatePromises[url];
              reject(err);
            }
          );
        });
      });
      this._templatePromises[url] = promise;
      return promise;
    },

    /**
     * Normalize any Blender-exported decoration into canonical XY-base, +Z-relief coordinates
     * centered at XY=(0,0) with underside resting on Z=0.
     */
    _normalizeTemplate: function (rootScene) {
      rootScene.updateMatrixWorld(true);
      var rawMeshes = [];
      rootScene.traverse(function (obj) {
        if (obj.isMesh && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
          rawMeshes.push(obj);
        }
      });

      // Compute bounds in root space to detect whether relief is +Z or +Y (Blender Y-up export)
      var box = new THREE.Box3();
      var v = new THREE.Vector3();
      for (var i = 0; i < rawMeshes.length; i++) {
        var pos = rawMeshes[i].geometry.attributes.position;
        var mw = rawMeshes[i].matrixWorld;
        for (var k = 0; k < pos.count; k++) {
          v.fromBufferAttribute(pos, k).applyMatrix4(mw);
          box.expandByPoint(v);
        }
      }
      var size = box.getSize(new THREE.Vector3());
      // If Y span is thin and sits >= ~0 while Z span is wide, glTF exporter converted Blender +Z to +Y
      var useYAsRelief = (size.y < Math.min(size.x, size.z) * 0.72) && (box.min.y >= -0.01) && (size.z > size.y * 1.25);

      var parts = [];
      var normBox = new THREE.Box3();
      for (var m = 0; m < rawMeshes.length; m++) {
        var mesh = rawMeshes[m];
        var geom = mesh.geometry;
        var pAttr = geom.attributes.position;
        var flat = new Float32Array(pAttr.count * 3);
        var matrix = mesh.matrixWorld;
        for (var vi = 0; vi < pAttr.count; vi++) {
          v.fromBufferAttribute(pAttr, vi).applyMatrix4(matrix);
          var cx = v.x;
          var cy = useYAsRelief ? -v.z : v.y;
          var cz = useYAsRelief ? v.y : v.z;
          flat[vi * 3] = cx;
          flat[vi * 3 + 1] = cy;
          flat[vi * 3 + 2] = cz;
          normBox.expandByPoint(new THREE.Vector3(cx, cy, cz));
        }
        parts.push({
          name: mesh.name || ('part_' + m),
          geometry: geom,
          material: mesh.material,
          flatPositions: flat
        });
      }

      var c = normBox.getCenter(new THREE.Vector3());
      var minZ = normBox.min.z;
      var maxR = 0.001;
      for (var p = 0; p < parts.length; p++) {
        var arr = parts[p].flatPositions;
        for (var idx = 0; idx < arr.length; idx += 3) {
          arr[idx] -= c.x;
          arr[idx + 1] -= c.y;
          arr[idx + 2] = Math.max(0, arr[idx + 2] - minZ);
          var r = Math.hypot(arr[idx], arr[idx + 1]);
          if (r > maxR) maxR = r;
        }
      }

      return {
        parts: parts,
        radius: maxR,
        sizeX: normBox.max.x - normBox.min.x,
        sizeY: normBox.max.y - normBox.min.y,
        reliefHeight: Math.max(0.001, normBox.max.z - minZ)
      };
    },

    placeOnZone: function (itemOrId, zoneId, options) {
      var item = typeof itemOrId === 'string' ? this.findManifestItem(itemOrId) : itemOrId;
      if (!item) return Promise.reject(new Error('Decoration not found'));
      var zone = resolveZoneId(zoneId, item);
      var hit = this._findZoneSurfaceHit(zone);
      if (!hit) {
        return Promise.reject(new Error('Could not resolve shoe surface for zone: ' + zone));
      }
      return this.placeDecorationAtHit(item, hit.object, hit.point, hit.worldNormal, zone, options);
    },

    _findZoneSurfaceHit: function (zoneId) {
      var meshes = this._getTargetMeshes();
      if (!meshes.length || !this._raycaster) return null;
      var b = this._computeShoeBasis();
      if (!b) return null;

      var C = b.center;
      var L = b.size[b.longAxis];
      var W = b.size[b.latAxis];
      var H = b.size.y;
      var dir = new THREE.Vector3(0, -1, 0);
      var preferRe = null;
      var baseOrigin = C.clone();
      var latOffsets = [0, W * 0.26, -W * 0.26, W * 0.38, -W * 0.38];
      var longOffsets = [0];

      if (zoneId === 'toe_box') {
        baseOrigin.copy(C).addScaledVector(b.toeDir, L * 0.28).addScaledVector(b.upDir, H * 0.90);
        dir.copy(b.upDir).multiplyScalar(-0.92).addScaledVector(b.toeDir, -0.18).normalize();
        preferRe = /(toe|cap|upper|body|mesh)/i;
        longOffsets = [0, L * 0.08, -L * 0.08];
      } else if (zoneId === 'outer_side') {
        baseOrigin.copy(C).addScaledVector(b.sideDir, W * 1.15).addScaledVector(b.upDir, H * 0.04).addScaledVector(b.toeDir, -L * 0.03);
        dir.copy(b.sideDir).multiplyScalar(-1).normalize();
        preferRe = /(side|upper|stripe|body|mesh)/i;
        latOffsets = [0];
        longOffsets = [0, L * 0.12, -L * 0.12];
      } else if (zoneId === 'inner_side') {
        baseOrigin.copy(C).addScaledVector(b.sideDir, -W * 1.15).addScaledVector(b.upDir, H * 0.04).addScaledVector(b.toeDir, -L * 0.03);
        dir.copy(b.sideDir).normalize();
        preferRe = /(side|upper|stripe|body|mesh)/i;
        latOffsets = [0];
        longOffsets = [0, L * 0.12, -L * 0.12];
      } else if (zoneId === 'heel_counter') {
        baseOrigin.copy(C).addScaledVector(b.toeDir, -L * 1.15).addScaledVector(b.upDir, H * 0.12);
        dir.copy(b.toeDir).normalize();
        preferRe = /(heel|patch|counter|body|upper)/i;
        longOffsets = [0];
      } else if (zoneId === 'tongue') {
        baseOrigin.copy(C).addScaledVector(b.toeDir, L * 0.24).addScaledVector(b.upDir, H * 0.88);
        dir.copy(b.upDir).multiplyScalar(-0.56).addScaledVector(b.toeDir, -0.83).normalize();
        preferRe = /(tongue_tag|tongue|flap|tag|upper|body)/i;
        longOffsets = [0, -L * 0.08];
      } else if (zoneId === 'midsole_trim') {
        baseOrigin.copy(C).addScaledVector(b.sideDir, W * 1.15).addScaledVector(b.upDir, -H * 0.28).addScaledVector(b.toeDir, L * 0.06);
        dir.copy(b.sideDir).multiplyScalar(-1).normalize();
        preferRe = /(midsole|sole)/i;
        latOffsets = [0];
        longOffsets = [0, L * 0.14, -L * 0.14];
      }

      var preferred = preferRe ? meshes.filter(function (m) { return preferRe.test(m.name || ''); }) : [];
      var upperMeshes = meshes.filter(function (m) { return !/(sole|outsole|insole|lining|shadow|floor)/i.test(m.name || ''); });
      var candidateSets = [];
      if (preferred.length) candidateSets.push(preferred);
      if (upperMeshes.length) candidateSets.push(upperMeshes);
      candidateSets.push(meshes);

      this._raycaster.far = b.maxDim * 4;
      var best = null;
      var usedDir = dir.clone();

      for (var cs = 0; cs < candidateSets.length && !best; cs++) {
        var targets = candidateSets[cs];
        for (var lo = 0; lo < longOffsets.length && !best; lo++) {
          for (var la = 0; la < latOffsets.length && !best; la++) {
            var testOrigin = baseOrigin.clone()
              .addScaledVector(b.sideDir, latOffsets[la])
              .addScaledVector(b.toeDir, longOffsets[lo]);
            this._raycaster.set(testOrigin, dir);
            var hits = this._raycaster.intersectObjects(targets, false);
            if (hits.length) {
              best = hits[0];
              usedDir.copy(dir);
            }
          }
        }
      }

      // Fallback: raycast directly toward the center of the primary upper/target mesh
      if (!best) {
        var fallbackMesh = (preferred[0] || upperMeshes[0] || meshes[0]);
        if (fallbackMesh) {
          var mb = new THREE.Box3().setFromObject(fallbackMesh);
          var mc = mb.getCenter(new THREE.Vector3());
          var fbOrigin = mc.clone().addScaledVector(dir, -b.maxDim * 1.4);
          this._raycaster.set(fbOrigin, dir);
          var fbHits = this._raycaster.intersectObject(fallbackMesh, false);
          if (fbHits.length) {
            best = fbHits[0];
            usedDir.copy(dir);
          } else {
            // Try downward onto the mesh center as final surface guarantee
            var topDir = new THREE.Vector3(0, -1, 0);
            this._raycaster.set(mc.clone().add(new THREE.Vector3(0, b.maxDim, 0)), topDir);
            var topHits = this._raycaster.intersectObject(fallbackMesh, false);
            if (topHits.length) {
              best = topHits[0];
              usedDir.copy(topDir);
            }
          }
        }
      }

      if (!best) return null;
      var wn = new THREE.Vector3(0, 0, 1);
      if (best.face && best.face.normal) {
        wn.copy(best.face.normal).transformDirection(best.object.matrixWorld).normalize();
      }
      if (wn.dot(usedDir) > 0) wn.negate();
      return { object: best.object, point: best.point.clone(), worldNormal: wn };
    },

    placeDecorationAtHit: function (item, targetMesh, worldPoint, worldNormal, zoneLabel, options) {
      var self = this;
      options = options || {};
      if (!targetMesh || (!worldPoint && !options.localAnchor) || (!worldNormal && !options.localNormal)) {
        return Promise.reject(new Error('Invalid surface hit'));
      }
      if (!options.silent && this._callbacks.onStatus) {
        this._callbacks.onStatus('Sculpting ' + item.name + ' onto surface...');
      }
      return this._loadTemplate(item).then(function (template) {
        if (options.hydrateSeq !== undefined && options.hydrateSeq !== self._hydrateSeq) {
          return null;
        }
        var basis = self._computeShoeBasis();
        var shoeMaxDim = basis ? basis.maxDim : 2.5;
        var baseRadius = Math.max(0.01, template.radius);
        var defaultWorldRadius = shoeMaxDim * 0.088 * (Number(item.default_scale) || 1.0);
        var baseUnitScale = defaultWorldRadius / baseRadius;

        var id = options.id ? String(options.id) : ('deco3d_' + (self._nextId++));
        var idNumMatch = /^deco3d_(\d+)$/.exec(id);
        if (idNumMatch) {
          self._nextId = Math.max(self._nextId, Number(idNumMatch[1]) + 1);
        }

        // Deduplicate by id so duplicate rendering never occurs
        for (var exIdx = self._instances.length - 1; exIdx >= 0; exIdx--) {
          if (self._instances[exIdx].id === id) {
            self._disposeInstanceGroup(self._instances[exIdx]);
            self._instances.splice(exIdx, 1);
          }
        }

        var group = new THREE.Group();
        group.name = 'VAYELLE_3D_DECO_' + id;
        group.userData.vayelle3DDeco = true;
        group.userData.vayelleDecoInstanceId = id;

        var childMeshes = [];
        for (var i = 0; i < template.parts.length; i++) {
          var part = template.parts[i];
          var geom = part.geometry.clone();
          var mat = Array.isArray(part.material)
            ? part.material.map(function (m) { return self._cloneDecoMaterial(m); })
            : self._cloneDecoMaterial(part.material);
          var mesh = new THREE.Mesh(geom, mat);
          mesh.name = part.name;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData.vayelle3DDeco = true;
          mesh.userData.vayelleDecoInstanceId = id;
          mesh.userData.vayelleDecoFlatPos = part.flatPositions;
          group.add(mesh);
          childMeshes.push(mesh);
        }

        targetMesh.updateMatrixWorld(true);
        var localAnchor;
        var localNormal;
        if (options.localAnchor && options.localAnchor.isVector3) {
          localAnchor = options.localAnchor.clone();
        } else {
          var invTarget = new THREE.Matrix4().copy(targetMesh.matrixWorld).invert();
          localAnchor = worldPoint.clone().applyMatrix4(invTarget);
        }
        if (options.localNormal && options.localNormal.isVector3 && options.localNormal.lengthSq() > 1e-8) {
          localNormal = options.localNormal.clone().normalize();
        } else {
          var invNorm = new THREE.Matrix4().copy(targetMesh.matrixWorld).invert();
          localNormal = worldPoint.clone().add(worldNormal).applyMatrix4(invNorm).sub(localAnchor).normalize();
        }
        if (localNormal.lengthSq() < 1e-8) localNormal.set(0, 1, 0);

        var rawScale = Number(options.scale);
        var initScale = (Number.isFinite(rawScale) && rawScale > 0) ? Math.max(0.35, Math.min(2.5, rawScale)) : 1.0;
        var rawRot = (options.rotation !== undefined && options.rotation !== null)
          ? Number(options.rotation)
          : Number(options.rotationDeg);
        var initRot = Number.isFinite(rawRot) ? Math.max(-180, Math.min(180, rawRot)) : 0;
        var initFinish = (options.finish && FINISH_PRESETS[options.finish]) ? options.finish : 'original';
        var initTint = options.tint ? String(options.tint) : null;
        var initVisible = options.visible !== false;
        var initCanvasState = (options.canvasState || options.canvas_state)
          ? Object.assign({}, options.canvasState || options.canvas_state)
          : null;

        group.position.copy(localAnchor);
        group.visible = initVisible;
        targetMesh.add(group);

        var instance = {
          id: id,
          itemId: item.id,
          name: item.name,
          category: item.category,
          compatibility: Array.isArray(item.compatibility) ? item.compatibility.slice() : [],
          productId: options.productId || self._productId || null,
          zone: zoneLabel || 'custom',
          targetMesh: targetMesh,
          group: group,
          childMeshes: childMeshes,
          templateRadius: baseRadius,
          baseUnitScale: baseUnitScale,
          scale: initScale,
          rotationDeg: initRot,
          finish: initFinish,
          tint: initTint,
          visible: initVisible,
          canvasState: initCanvasState,
          updatedAt: Number(options.updatedAt || options.updated_at) || Date.now(),
          localAnchor: localAnchor.clone(),
          localNormal: localNormal.clone(),
          selectionRing: null
        };

        self._instances.push(instance);
        self._applyInstanceFinishAndTint(instance);
        self._conformInstanceToSurface(instance);
        if (options.select !== false) {
          self.selectInstance(id);
        }
        if (!options.silent) {
          self._emitChange();
        }
        if (!options.silent && self._callbacks.onStatus) self._callbacks.onStatus('');
        return instance;
      }).catch(function (err) {
        console.error('[VAYELLE 3D Decos] Failed to load decoration GLB:', err);
        if (!options.silent && self._callbacks.onStatus) self._callbacks.onStatus('Could not load ' + item.name);
        throw err;
      });
    },

    _cloneDecoMaterial: function (mat) {
      if (!mat || typeof mat.clone !== 'function') {
        var fallback = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.25 });
        fallback.userData._vayelleOrigSnap = snapshotMaterial(fallback);
        return fallback;
      }
      var matName = String(mat.name || '');
      var cl;
      // Carefully upgrade only pearl & crystal materials to MeshPhysicalMaterial clearcoat
      // without altering existing gold, leather, or embroidery materials.
      if (typeof THREE.MeshPhysicalMaterial === 'function' && /^Mat_(Pearl|Crystal|Gem|Rhinestone)/i.test(matName) && !mat.isMeshPhysicalMaterial) {
        var isCrystal = /^Mat_(Crystal|Gem|Rhinestone)/i.test(matName);
        cl = new THREE.MeshPhysicalMaterial({
          name: mat.name,
          color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
          map: mat.map || null,
          normalMap: mat.normalMap || null,
          normalScale: mat.normalScale ? mat.normalScale.clone() : new THREE.Vector2(1, 1),
          roughnessMap: mat.roughnessMap || null,
          metalnessMap: mat.metalnessMap || null,
          metalness: typeof mat.metalness === 'number' ? mat.metalness : (isCrystal ? 0.18 : 0.05),
          roughness: isCrystal ? 0.05 : (typeof mat.roughness === 'number' ? mat.roughness : 0.12),
          clearcoat: isCrystal ? 1.0 : 0.92,
          clearcoatRoughness: isCrystal ? 0.04 : 0.12,
          envMapIntensity: isCrystal ? 1.85 : 1.55,
          transparent: Boolean(mat.transparent),
          opacity: typeof mat.opacity === 'number' ? mat.opacity : 1.0,
          side: mat.side !== undefined ? mat.side : THREE.FrontSide
        });
      } else {
        cl = mat.clone();
      }
      var isFeatherMat = /^Mat_Feather/i.test(matName);
      var furShellMatch = /^Mat_Fur_Shell_(\d+)/i.exec(matName);
      var isFurBase = /^Mat_Fur_Base/i.test(matName);
      var isFurFibers = /^Mat_Fur_Fibers/i.test(matName);
      var furShade = null;
      if (furShellMatch) {
        var sIdx = Math.max(0, Math.min(15, parseInt(furShellMatch[1], 10) || 0));
        var alphaTex = _getFurShellAlphaTexture(sIdx, 16);
        if (alphaTex) {
          cl.alphaMap = alphaTex;
          cl.alphaTest = 0.35;
          cl.transparent = false;
        }
        cl.metalness = 0.0;
        cl.roughness = 0.94;
        cl.side = THREE.DoubleSide;
        if (typeof cl.envMapIntensity === 'number') cl.envMapIntensity = 0.60;
        furShade = 0.48 + (sIdx / 15) * 0.46;
      } else if (isFurBase) {
        cl.metalness = 0.0;
        cl.roughness = 0.97;
        cl.side = THREE.DoubleSide;
        if (typeof cl.envMapIntensity === 'number') cl.envMapIntensity = 0.45;
        furShade = 0.42;
      } else if (isFurFibers) {
        cl.metalness = 0.0;
        cl.roughness = 0.88;
        cl.side = THREE.DoubleSide;
        if (typeof cl.envMapIntensity === 'number') cl.envMapIntensity = 0.65;
        furShade = 0.94;
      } else if (/^Mat_Mirror/i.test(matName)) {
        cl.metalness = 0.98;
        cl.roughness = 0.04;
        if (typeof cl.envMapIntensity === 'number') cl.envMapIntensity = 2.0;
      } else if (isFeatherMat) {
        cl.metalness = 0.0;
        cl.roughness = 0.88;
        cl.side = THREE.DoubleSide;
        if (typeof cl.envMapIntensity === 'number') cl.envMapIntensity = 0.85;
      } else if (typeof cl.envMapIntensity === 'number') {
        cl.envMapIntensity = Math.max(1.25, cl.envMapIntensity);
      }
      cl.userData = Object.assign({}, cl.userData || {}, {
        _vayelleOrigSnap: snapshotMaterial(cl),
        _vayelleFurShade: furShade
      });
      cl.needsUpdate = true;
      return cl;
    },

    /**
     * Core curved-surface projection:
     * Transforms local triangle neighborhood of targetMesh into tangent (u, v, h) space,
     * bins into a 12x12 spatial grid, and conforms every vertex of every child mesh onto
     * the curved surface + vertex relief + ANTI_Z_EPSILON.
     */
    _conformInstanceToSurface: function (inst) {
      if (!inst || !inst.targetMesh || !inst.group) return;
      var targetMesh = inst.targetMesh;
      var tGeom = targetMesh.geometry;
      if (!tGeom || !tGeom.attributes || !tGeom.attributes.position) return;

      targetMesh.updateMatrixWorld(true);
      var targetMatWorld = targetMesh.matrixWorld;
      var invTargetWorld = new THREE.Matrix4().copy(targetMatWorld).invert();

      var worldAnchor = inst.localAnchor.clone().applyMatrix4(targetMatWorld);
      var worldNormal = inst.localAnchor.clone().add(inst.localNormal).applyMatrix4(targetMatWorld).sub(worldAnchor).normalize();

      // Build stable tangent basis (worldU, worldV, worldNormal)
      var ref = Math.abs(worldNormal.y) < 0.90
        ? new THREE.Vector3(0, 1, 0)
        : (this._shoeBasis ? this._shoeBasis.toeDir.clone() : new THREE.Vector3(1, 0, 0));
      var baseU = new THREE.Vector3().crossVectors(ref, worldNormal).normalize();
      if (baseU.lengthSq() < 1e-6) baseU.set(1, 0, 0);
      var baseV = new THREE.Vector3().crossVectors(worldNormal, baseU).normalize();

      var rad = (Number(inst.rotationDeg) || 0) * Math.PI / 180;
      var cosR = Math.cos(rad);
      var sinR = Math.sin(rad);
      var worldU = baseU.clone().multiplyScalar(cosR).addScaledVector(baseV, sinR).normalize();
      var worldV = baseU.clone().multiplyScalar(-sinR).addScaledVector(baseV, cosR).normalize();

      var worldScale = inst.baseUnitScale * (Number(inst.scale) || 1.0);
      var worldRadius = inst.templateRadius * worldScale;
      var searchRadius = Math.max(0.03, worldRadius * 1.48);
      var surfaceOffset = Math.min(0.0042, Math.max(ANTI_Z_EPSILON * 3, worldRadius * 0.010));

      // Collect nearby triangles across ALL visible target shoe meshes so seams never clip
      var sampleMeshes = this._getTargetMeshes();
      if (sampleMeshes.indexOf(targetMesh) === -1) sampleMeshes.unshift(targetMesh);

      var searchSphere = new THREE.Sphere(worldAnchor, searchRadius * 1.55);
      var meshBox = new THREE.Box3();
      var pA = new THREE.Vector3(), pB = new THREE.Vector3(), pC = new THREE.Vector3();
      var dVec = new THREE.Vector3();
      var localTris = [];

      for (var sm = 0; sm < sampleMeshes.length; sm++) {
        var sMesh = sampleMeshes[sm];
        var sGeom = sMesh && sMesh.geometry;
        if (!sGeom || !sGeom.attributes || !sGeom.attributes.position) continue;
        sMesh.updateMatrixWorld(true);
        meshBox.setFromObject(sMesh);
        if (!meshBox.intersectsSphere(searchSphere)) continue;

        var sMatWorld = sMesh.matrixWorld;
        var invSMat = new THREE.Matrix4().copy(sMatWorld).invert();
        var sAnchor = worldAnchor.clone().applyMatrix4(invSMat);
        var c0 = new THREE.Vector3().setFromMatrixColumn(sMatWorld, 0).length();
        var c1 = new THREE.Vector3().setFromMatrixColumn(sMatWorld, 1).length();
        var c2 = new THREE.Vector3().setFromMatrixColumn(sMatWorld, 2).length();
        var minScale = Math.max(1e-6, Math.min(c0, c1, c2));
        var localSearchR = (searchRadius * 1.45) / minScale;
        var lx = sAnchor.x, ly = sAnchor.y, lz = sAnchor.z;

        var tPos = sGeom.attributes.position;
        var tIndex = sGeom.index;
        var triCount = tIndex ? Math.floor(tIndex.count / 3) : Math.floor(tPos.count / 3);

        for (var ti = 0; ti < triCount; ti++) {
          var i0 = tIndex ? tIndex.getX(ti * 3) : ti * 3;
          var i1 = tIndex ? tIndex.getX(ti * 3 + 1) : ti * 3 + 1;
          var i2 = tIndex ? tIndex.getX(ti * 3 + 2) : ti * 3 + 2;

          var ax = tPos.getX(i0), ay = tPos.getY(i0), az = tPos.getZ(i0);
          var bx = tPos.getX(i1), by = tPos.getY(i1), bz = tPos.getZ(i1);
          var cx = tPos.getX(i2), cy = tPos.getY(i2), cz = tPos.getZ(i2);

          if (
            (ax < lx - localSearchR && bx < lx - localSearchR && cx < lx - localSearchR) ||
            (ax > lx + localSearchR && bx > lx + localSearchR && cx > lx + localSearchR) ||
            (ay < ly - localSearchR && by < ly - localSearchR && cy < ly - localSearchR) ||
            (ay > ly + localSearchR && by > ly + localSearchR && cy > ly + localSearchR) ||
            (az < lz - localSearchR && bz < lz - localSearchR && cz < lz - localSearchR) ||
            (az > lz + localSearchR && bz > lz + localSearchR && cz > lz + localSearchR)
          ) {
            continue;
          }

          pA.set(ax, ay, az).applyMatrix4(sMatWorld);
          pB.set(bx, by, bz).applyMatrix4(sMatWorld);
          pC.set(cx, cy, cz).applyMatrix4(sMatWorld);

          dVec.copy(pA).sub(worldAnchor);
          var au = dVec.dot(worldU), av = dVec.dot(worldV), ah = dVec.dot(worldNormal);
          dVec.copy(pB).sub(worldAnchor);
          var bu = dVec.dot(worldU), bv = dVec.dot(worldV), bh = dVec.dot(worldNormal);
          dVec.copy(pC).sub(worldAnchor);
          var cu = dVec.dot(worldU), cv = dVec.dot(worldV), ch = dVec.dot(worldNormal);

          var minU = Math.min(au, bu, cu), maxU = Math.max(au, bu, cu);
          var minV = Math.min(av, bv, cv), maxV = Math.max(av, bv, cv);
          if (maxU < -searchRadius || minU > searchRadius || maxV < -searchRadius || minV > searchRadius) {
            continue;
          }
          var minH = Math.min(ah, bh, ch), maxH = Math.max(ah, bh, ch);
          if (maxH < -searchRadius * 0.85 || minH > searchRadius * 0.85) {
            continue;
          }

          localTris.push({
            au: au, av: av, ah: ah,
            bu: bu, bv: bv, bh: bh,
            cu: cu, cv: cv, ch: ch,
            minU: minU, maxU: maxU,
            minV: minV, maxV: maxV
          });
        }
      }

      // Build 12x12 spatial hash grid over [-searchRadius, +searchRadius]
      var GRID = 12;
      var cellSpan = (searchRadius * 2) / GRID;
      var cells = new Array(GRID * GRID);
      for (var g = 0; g < cells.length; g++) cells[g] = [];

      for (var k = 0; k < localTris.length; k++) {
        var t = localTris[k];
        var x0 = Math.max(0, Math.floor((t.minU + searchRadius) / cellSpan));
        var x1 = Math.min(GRID - 1, Math.floor((t.maxU + searchRadius) / cellSpan));
        var y0 = Math.max(0, Math.floor((t.minV + searchRadius) / cellSpan));
        var y1 = Math.min(GRID - 1, Math.floor((t.maxV + searchRadius) / cellSpan));
        for (var gy = y0; gy <= y1; gy++) {
          for (var gx = x0; gx <= x1; gx++) {
            cells[gy * GRID + gx].push(t);
          }
        }
      }

      function sampleSurfaceHeight(qu, qv) {
        var gx = Math.max(0, Math.min(GRID - 1, Math.floor((qu + searchRadius) / cellSpan)));
        var gy = Math.max(0, Math.min(GRID - 1, Math.floor((qv + searchRadius) / cellSpan)));
        var bucket = cells[gy * GRID + gx];
        var bestH = -Infinity;

        for (var bi = 0; bi < bucket.length; bi++) {
          var tri = bucket[bi];
          if (qu < tri.minU - 1e-4 || qu > tri.maxU + 1e-4 || qv < tri.minV - 1e-4 || qv > tri.maxV + 1e-4) continue;
          var v0u = tri.bu - tri.au, v0v = tri.bv - tri.av;
          var v1u = tri.cu - tri.au, v1v = tri.cv - tri.av;
          var denom = v0u * v1v - v1u * v0v;
          if (Math.abs(denom) < 1e-10) continue;
          var pu = qu - tri.au, pv = qv - tri.av;
          var w1 = (pu * v1v - v1u * pv) / denom;
          var w2 = (v0u * pv - pu * v0v) / denom;
          var w0 = 1 - w1 - w2;
          if (w0 >= -0.004 && w1 >= -0.004 && w2 >= -0.004) {
            var h = w0 * tri.ah + w1 * tri.bh + w2 * tri.ch;
            if (h >= -searchRadius * 0.65 && h <= searchRadius * 0.65 && h > bestH) {
              bestH = h;
            }
          }
        }
        if (bestH > -Infinity) return bestH;
        // Edge fallback: nearest vertex height damped cleanly to prevent spikes across seams
        var nearestDistSq = Infinity;
        var nearestH = 0;
        for (var li = 0; li < localTris.length; li++) {
          var lt = localTris[li];
          var dA = (qu - lt.au) * (qu - lt.au) + (qv - lt.av) * (qv - lt.av);
          if (dA < nearestDistSq) { nearestDistSq = dA; nearestH = lt.ah; }
          var dB = (qu - lt.bu) * (qu - lt.bu) + (qv - lt.bv) * (qv - lt.bv);
          if (dB < nearestDistSq) { nearestDistSq = dB; nearestH = lt.bh; }
          var dC = (qu - lt.cu) * (qu - lt.cu) + (qv - lt.cv) * (qv - lt.cv);
          if (dC < nearestDistSq) { nearestDistSq = dC; nearestH = lt.ch; }
        }
        return Math.max(-worldRadius * 0.12, Math.min(worldRadius * 0.25, nearestH));
      }

      // Project every vertex of every child mesh in the decoration
      var wFinal = new THREE.Vector3();
      var vLocal = new THREE.Vector3();
      var localAnchor = inst.localAnchor;

      for (var cm = 0; cm < inst.childMeshes.length; cm++) {
        var cMesh = inst.childMeshes[cm];
        var flat = cMesh.userData.vayelleDecoFlatPos;
        var cPos = cMesh.geometry.attributes.position;
        if (!flat || !cPos) continue;
        var outArr = cPos.array;

        for (var vi = 0; vi < flat.length; vi += 3) {
          var wx = flat[vi] * worldScale;
          var wy = flat[vi + 1] * worldScale;
          var wz = flat[vi + 2] * worldScale;
          var surfaceH = sampleSurfaceHeight(wx, wy);

          wFinal
            .copy(worldAnchor)
            .addScaledVector(worldU, wx)
            .addScaledVector(worldV, wy)
            .addScaledVector(worldNormal, surfaceH + wz + surfaceOffset);

          vLocal.copy(wFinal).applyMatrix4(invTargetWorld).sub(localAnchor);
          outArr[vi] = vLocal.x;
          outArr[vi + 1] = vLocal.y;
          outArr[vi + 2] = vLocal.z;
        }
        cPos.needsUpdate = true;
        cMesh.geometry.computeVertexNormals();
        cMesh.geometry.computeBoundingBox();
        cMesh.geometry.computeBoundingSphere();
      }

      // Update transient selection ring orientation & size if present
      this._updateSelectionRing(inst, worldAnchor, worldU, worldV, worldNormal, worldRadius, invTargetWorld);
      inst.worldU = worldU;
      inst.worldV = worldV;
      inst.worldNormal = worldNormal;
    },

    _updateSelectionRing: function (inst, worldAnchor, worldU, worldV, worldNormal, worldRadius, invTargetWorld) {
      if (!inst.group) return;
      if (inst.selectionRing) {
        inst.group.remove(inst.selectionRing);
        if (inst.selectionRing.geometry) inst.selectionRing.geometry.dispose();
        if (inst.selectionRing.material) inst.selectionRing.material.dispose();
        inst.selectionRing = null;
      }
      if (this._selectedId !== inst.id) return;

      var segs = 48;
      var ringRadius = worldRadius * 1.18;
      var pts = [];
      var p = new THREE.Vector3();
      var localAnchor = inst.localAnchor;
      for (var i = 0; i <= segs; i++) {
        var a = (i / segs) * Math.PI * 2;
        p.copy(worldAnchor)
          .addScaledVector(worldU, Math.cos(a) * ringRadius)
          .addScaledVector(worldV, Math.sin(a) * ringRadius)
          .addScaledVector(worldNormal, ANTI_Z_EPSILON * 6)
          .applyMatrix4(invTargetWorld)
          .sub(localAnchor);
        pts.push(p.clone());
      }
      var ringGeom = new THREE.BufferGeometry().setFromPoints(pts);
      var ringMat = new THREE.LineBasicMaterial({ color: 0xD4AF37, transparent: true, opacity: 0.95, depthTest: false });
      var ring = new THREE.Line(ringGeom, ringMat);
      ring.renderOrder = 999;
      ring.userData.vayelleTransientHighlight = true;
      ring.userData.vayelle3DDeco = true;

      // Direct-manipulation handles: convert world handle radius into targetMesh local space
      // so handles remain compact (~0.004-0.012 world units) regardless of GLB mesh scale.
      var worldHandleRadius = Math.max(0.004, Math.min(0.012, worldRadius * 0.14));
      var lp0 = worldAnchor.clone().applyMatrix4(invTargetWorld);
      var lp1 = worldAnchor.clone().addScaledVector(worldU, worldHandleRadius).applyMatrix4(invTargetWorld);
      var localHandleRadius = Math.max(1e-5, lp1.distanceTo(lp0));
      var addHandle = function (angleRad, colorHex, handleType) {
        var hp = new THREE.Vector3()
          .copy(worldAnchor)
          .addScaledVector(worldU, Math.cos(angleRad) * ringRadius)
          .addScaledVector(worldV, Math.sin(angleRad) * ringRadius)
          .addScaledVector(worldNormal, ANTI_Z_EPSILON * 8)
          .applyMatrix4(invTargetWorld)
          .sub(localAnchor);
        var hMesh = new THREE.Mesh(
          new THREE.SphereGeometry(localHandleRadius, 12, 12),
          new THREE.MeshBasicMaterial({ color: colorHex, depthTest: false })
        );
        hMesh.position.copy(hp);
        hMesh.renderOrder = 1000;
        hMesh.userData.vayelleTransientHighlight = true;
        hMesh.userData.vayelle3DDeco = true;
        hMesh.userData.vayelleDecoHandle = handleType;
        ring.add(hMesh);
      };
      addHandle(Math.PI / 4, 0xD4AF37, 'resize');
      addHandle(-Math.PI / 2, 0x0F172A, 'rotate');

      inst.group.add(ring);
      inst.selectionRing = ring;
    },

    selectInstance: function (id) {
      var prev = this.getSelectedInstance();
      this._selectedId = id || null;
      if (prev && prev.id !== id && prev.selectionRing) {
        if (prev.group) prev.group.remove(prev.selectionRing);
        if (prev.selectionRing.geometry) prev.selectionRing.geometry.dispose();
        if (prev.selectionRing.material) prev.selectionRing.material.dispose();
        prev.selectionRing = null;
      }
      var cur = this.getSelectedInstance();
      if (cur && cur.targetMesh) {
        cur.targetMesh.updateMatrixWorld(true);
        var inv = new THREE.Matrix4().copy(cur.targetMesh.matrixWorld).invert();
        var wAnchor = cur.localAnchor.clone().applyMatrix4(cur.targetMesh.matrixWorld);
        var wRadius = cur.templateRadius * cur.baseUnitScale * (Number(cur.scale) || 1.0);
        if (cur.worldU && cur.worldV && cur.worldNormal) {
          this._updateSelectionRing(cur, wAnchor, cur.worldU, cur.worldV, cur.worldNormal, wRadius, inv);
        }
      }
      if (this._callbacks.onSelect) this._callbacks.onSelect(cur);
      return cur;
    },

    selectById: function (id) {
      return this.selectInstance(id);
    },

    deselect: function () {
      var prev = this.getSelectedInstance();
      this._selectedId = null;
      if (prev && prev.selectionRing) {
        if (prev.group) prev.group.remove(prev.selectionRing);
        if (prev.selectionRing.geometry) prev.selectionRing.geometry.dispose();
        if (prev.selectionRing.material) prev.selectionRing.material.dispose();
        prev.selectionRing = null;
      }
      if (this._callbacks.onSelect) this._callbacks.onSelect(null);
    },

    clearTransientSelectionVisuals: function () {
      for (var i = 0; i < this._instances.length; i++) {
        var inst = this._instances[i];
        if (inst.selectionRing) {
          if (inst.group) inst.group.remove(inst.selectionRing);
          if (inst.selectionRing.geometry) inst.selectionRing.geometry.dispose();
          if (inst.selectionRing.material) inst.selectionRing.material.dispose();
          inst.selectionRing = null;
        }
      }
    },

    repositionSelectedToHit: function (newTargetMesh, worldPoint, worldNormal) {
      var inst = this.getSelectedInstance();
      if (!inst || !newTargetMesh || !worldPoint || !worldNormal) return;
      if (inst.group && inst.group.parent) {
        inst.group.parent.remove(inst.group);
      }
      newTargetMesh.updateMatrixWorld(true);
      var inv = new THREE.Matrix4().copy(newTargetMesh.matrixWorld).invert();
      var localAnchor = worldPoint.clone().applyMatrix4(inv);
      var localNormal = worldPoint.clone().add(worldNormal).applyMatrix4(inv).sub(localAnchor).normalize();

      inst.targetMesh = newTargetMesh;
      inst.localAnchor.copy(localAnchor);
      inst.localNormal.copy(localNormal);
      inst.zone = 'custom';
      inst.updatedAt = Date.now();
      inst.group.position.copy(localAnchor);
      newTargetMesh.add(inst.group);

      this._conformInstanceToSurface(inst);
      this._emitChange();
    },

    nudgeSelected: function (du, dv) {
      var inst = this.getSelectedInstance();
      if (!inst || !inst.targetMesh || !this._raycaster || !inst.worldU || !inst.worldV || !inst.worldNormal) return;
      inst.targetMesh.updateMatrixWorld(true);
      var basis = this._computeShoeBasis();
      var step = (basis ? basis.maxDim : 2.5) * 0.018;
      var curWorld = inst.localAnchor.clone().applyMatrix4(inst.targetMesh.matrixWorld);
      var candidate = curWorld.clone()
        .addScaledVector(inst.worldU, (Number(du) || 0) * step)
        .addScaledVector(inst.worldV, (Number(dv) || 0) * step);

      var probeOrigin = candidate.clone().addScaledVector(inst.worldNormal, step * 6);
      var probeDir = inst.worldNormal.clone().negate();
      this._raycaster.set(probeOrigin, probeDir);
      this._raycaster.far = step * 14;
      var hits = this._raycaster.intersectObject(inst.targetMesh, false);
      if (!hits.length) {
        var allMeshes = this._getTargetMeshes();
        hits = this._raycaster.intersectObjects(allMeshes, false);
      }
      if (hits.length) {
        var wn = new THREE.Vector3().copy(hits[0].face.normal).transformDirection(hits[0].object.matrixWorld).normalize();
        if (wn.dot(probeDir) > 0) wn.negate();
        this.repositionSelectedToHit(hits[0].object, hits[0].point, wn);
      }
    },

    setSelectedScale: function (scale) {
      var inst = this.getSelectedInstance();
      if (!inst) return;
      inst.scale = Math.max(0.35, Math.min(2.5, Number(scale) || 1.0));
      inst.updatedAt = Date.now();
      this._conformInstanceToSurface(inst);
      this._emitChange();
    },

    setSelectedRotation: function (deg) {
      var inst = this.getSelectedInstance();
      if (!inst) return;
      inst.rotationDeg = Math.max(-180, Math.min(180, Number(deg) || 0));
      inst.updatedAt = Date.now();
      this._conformInstanceToSurface(inst);
      this._emitChange();
    },

    _applyInstanceFinishAndTint: function (inst) {
      if (!inst || !inst.childMeshes) return;
      var preset = FINISH_PRESETS[inst.finish] || FINISH_PRESETS.original;
      var tintCol = null;
      if (inst.tint && typeof THREE !== 'undefined') {
        try { tintCol = new THREE.Color(inst.tint).convertSRGBToLinear(); } catch (e) { tintCol = null; }
      }

      var hasMultiPartMats = inst.childMeshes.length > 1;
      for (var i = 0; i < inst.childMeshes.length; i++) {
        var mats = Array.isArray(inst.childMeshes[i].material)
          ? inst.childMeshes[i].material
          : [inst.childMeshes[i].material];
        for (var j = 0; j < mats.length; j++) {
          var m = mats[j];
          if (!m) continue;
          var snap = m.userData && m.userData._vayelleOrigSnap;
          var matNameStr = String(m.name || '');
          var isFeather = /^Mat_Feather/i.test(matNameStr);
          var furShade = (m.userData && typeof m.userData._vayelleFurShade === 'number') ? m.userData._vayelleFurShade : null;
          var isPreservedCore = hasMultiPartMats && /^Mat_(Pearl|Crystal|Mirror)/i.test(matNameStr);
          if (furShade !== null) {
            if (preset.mode === 'original' && !tintCol) {
              restoreMaterial(m, snap);
            } else {
              var baseFurCol = tintCol
                ? tintCol.clone()
                : new THREE.Color(preset.color || 0xF5EFE6).convertSRGBToLinear();
              if (m.color) {
                m.color.setRGB(
                  Math.min(1.0, baseFurCol.r * furShade),
                  Math.min(1.0, baseFurCol.g * furShade),
                  Math.min(1.0, baseFurCol.b * furShade)
                );
              }
            }
            if (typeof m.metalness === 'number') m.metalness = 0.0;
            if (typeof m.roughness === 'number') m.roughness = Math.max(0.88, snap ? snap.roughness : 0.94);
            if (typeof m.clearcoat === 'number') m.clearcoat = 0.0;
            m.needsUpdate = true;
            continue;
          }
          if (preset.mode === 'original') {
            restoreMaterial(m, snap);
          } else if (isPreservedCore && preset.mode !== 'gem') {
            // Selective tinting: preserve lustrous pearl & crystal cores when tinting multi-material embroidery/zardozi
            restoreMaterial(m, snap);
          } else if (preset.mode === 'pastel') {
            var pCol = new THREE.Color(preset.color).convertSRGBToLinear();
            if (m.color) m.color.copy(pCol);
            if (typeof m.metalness === 'number') m.metalness = 0.0;
            if (typeof m.roughness === 'number') m.roughness = preset.roughness !== undefined ? preset.roughness : 0.88;
            if (typeof m.clearcoat === 'number') m.clearcoat = 0.0;
          } else {
            var targetColor = new THREE.Color(preset.color).convertSRGBToLinear();
            if (snap && snap.metalness >= 0.45) {
              if (m.color) m.color.copy(targetColor);
              if (typeof m.metalness === 'number') m.metalness = preset.metalness;
              if (typeof m.roughness === 'number') m.roughness = preset.roughness;
            } else {
              if (m.color && snap) {
                var orig = new THREE.Color(snap.colorHex);
                m.color.copy(orig).lerp(targetColor, preset.mode === 'gem' ? 0.85 : 0.45);
              } else if (m.color) {
                m.color.copy(targetColor);
              }
              if (typeof m.metalness === 'number') m.metalness = preset.mode === 'gem' ? preset.metalness : Math.max(snap ? snap.metalness : 0, preset.metalness * 0.55);
              if (typeof m.roughness === 'number') m.roughness = preset.roughness;
            }
            if (typeof m.clearcoat === 'number' && typeof preset.clearcoat === 'number') {
              m.clearcoat = preset.clearcoat;
            }
          }
          if (tintCol && m.color) {
            if (isPreservedCore) {
              m.color.lerp(tintCol, 0.14);
            } else if (isFeather) {
              m.color.copy(tintCol);
              if (typeof m.metalness === 'number') m.metalness = 0.0;
              if (typeof m.roughness === 'number') m.roughness = 0.88;
            } else if (preset.mode === 'original') {
              m.color.copy(tintCol);
            } else {
              m.color.lerp(tintCol, 0.35);
            }
          }
          m.needsUpdate = true;
        }
      }
    },

    setSelectedFinish: function (finishId) {
      var inst = this.getSelectedInstance();
      if (!inst) return;
      var preset = FINISH_PRESETS[finishId] || FINISH_PRESETS.original;
      inst.finish = preset.id;
      inst.updatedAt = Date.now();
      this._applyInstanceFinishAndTint(inst);
      this._emitChange();
    },

    toggleInstanceVisibility: function (id) {
      for (var i = 0; i < this._instances.length; i++) {
        var inst = this._instances[i];
        if (inst.id === id) {
          inst.visible = !inst.visible;
          inst.updatedAt = Date.now();
          if (inst.group) inst.group.visible = inst.visible;
          this._emitChange();
          return inst.visible;
        }
      }
      return true;
    },

    toggleSelectedVisibility: function () {
      var sel = this.getSelectedInstance();
      return sel ? this.toggleInstanceVisibility(sel.id) : true;
    },

    _disposeInstanceGroup: function (inst) {
      if (!inst || !inst.group) return;
      if (inst.group.parent) inst.group.parent.remove(inst.group);
      inst.group.traverse(function (obj) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          var ms = Array.isArray(obj.material) ? obj.material : [obj.material];
          ms.forEach(function (m) { if (m && m.dispose) m.dispose(); });
        }
      });
    },

    deleteInstance: function (id) {
      var idx = -1;
      for (var i = 0; i < this._instances.length; i++) {
        if (this._instances[i].id === id) { idx = i; break; }
      }
      if (idx === -1) return;
      var inst = this._instances[idx];
      if (this._selectedId === id) {
        this._selectedId = null;
        this._repositionMode = false;
        this._updateCursor();
      }
      this._disposeInstanceGroup(inst);
      this._instances.splice(idx, 1);
      if (this._callbacks.onSelect) this._callbacks.onSelect(this.getSelectedInstance());
      this._emitChange();
    },

    removeById: function (id) {
      this.deleteInstance(id);
    },

    removeSelected: function () {
      if (this._selectedId) this.deleteInstance(this._selectedId);
    },

    clearAll: function (silent) {
      this._hydrateSeq++;
      while (this._instances.length) {
        var inst = this._instances.pop();
        this._disposeInstanceGroup(inst);
      }
      this._selectedId = null;
      this._placeModeItem = null;
      this._repositionMode = false;
      this._updateCursor();
      if (!silent) {
        if (this._callbacks.onSelect) this._callbacks.onSelect(null);
        this._emitChange();
      }
    },

    _findInstanceById: function (id) {
      for (var i = 0; i < this._instances.length; i++) {
        if (this._instances[i].id === id) return this._instances[i];
      }
      return null;
    },

    serializeRecords: function (productId) {
      var pid = productId || this._productId || null;
      return this._instances.map(function (inst) {
        var rec = {
          id: inst.id,
          layer_type: 'physical_3d',
          item_id: inst.itemId,
          asset_id: inst.itemId,
          name: inst.name,
          category: inst.category,
          compatibility: Array.isArray(inst.compatibility) ? inst.compatibility.slice() : [],
          product_id: pid || inst.productId || null,
          target_mesh: inst.targetMesh ? (inst.targetMesh.name || null) : null,
          zone: inst.zone || 'outer_side',
          local_anchor: inst.localAnchor ? [inst.localAnchor.x, inst.localAnchor.y, inst.localAnchor.z] : null,
          local_normal: inst.localNormal ? [inst.localNormal.x, inst.localNormal.y, inst.localNormal.z] : null,
          canvas_state: inst.canvasState ? Object.assign({}, inst.canvasState) : null,
          scale: Number(inst.scale) || 1.0,
          rotation: Number(inst.rotationDeg) || 0,
          finish: inst.finish || 'original',
          tint: inst.tint || null,
          visible: inst.visible !== false,
          updated_at: Number(inst.updatedAt) || Date.now()
        };
        if (global.VayelleDecoSync && typeof global.VayelleDecoSync.normalizeRecord === 'function') {
          return global.VayelleDecoSync.normalizeRecord(rec, pid);
        }
        return rec;
      });
    },

    hydrateRecords: function (records, options) {
      var self = this;
      options = options || {};
      var productId = options.productId || this._productId || null;
      if (options.productId) this._productId = options.productId;

      if (!options.preserveExisting) {
        this.clearAll(true);
      }
      var seq = ++this._hydrateSeq;

      var ensureManifest = this._manifestLoaded
        ? Promise.resolve(this._manifest)
        : this.loadManifest();

      return ensureManifest.then(function () {
        if (seq !== self._hydrateSeq) return [];
        if (!self._glbGroup || !Array.isArray(records) || !records.length) {
          if (!options.silent) self._emitChange();
          return [];
        }

        // Filter to physical_3d records matching productId and deduplicate by id
        var byId = {};
        var orderedIds = [];
        for (var i = 0; i < records.length; i++) {
          var raw = records[i];
          if (!raw || raw.layer_type !== 'physical_3d') continue;
          var rec = (global.VayelleDecoSync && typeof global.VayelleDecoSync.normalizeRecord === 'function')
            ? global.VayelleDecoSync.normalizeRecord(raw, productId)
            : raw;
          if (!rec || !rec.id) continue;
          if (productId && rec.product_id && String(rec.product_id) !== String(productId)) continue;
          if (Object.prototype.hasOwnProperty.call(byId, rec.id)) {
            if ((Number(rec.updated_at) || 0) >= (Number(byId[rec.id].updated_at) || 0)) {
              byId[rec.id] = rec;
            }
          } else {
            byId[rec.id] = rec;
            orderedIds.push(rec.id);
          }
        }

        var meshes = self._getTargetMeshes();
        if (!meshes.length) return [];

        var tasks = orderedIds.map(function (id) {
          var rec = byId[id];
          var item = self.findManifestItem(rec.item_id || rec.asset_id);
          if (!item) {
            console.warn('[VAYELLE 3D Decos] Skipping unknown decoration item:', rec.item_id || rec.asset_id);
            return Promise.resolve(null);
          }

          var targetMesh = null;
          if (rec.target_mesh) {
            for (var mi = 0; mi < meshes.length; mi++) {
              if (meshes[mi].name === rec.target_mesh) {
                targetMesh = meshes[mi];
                break;
              }
            }
          }

          var placeOpts = {
            id: rec.id,
            productId: rec.product_id || productId || null,
            scale: rec.scale,
            rotation: rec.rotation,
            finish: rec.finish,
            tint: rec.tint,
            visible: rec.visible !== false,
            canvasState: rec.canvas_state || null,
            updatedAt: rec.updated_at || Date.now(),
            select: false,
            silent: true,
            hydrateSeq: seq
          };

          if (targetMesh && Array.isArray(rec.local_anchor) && rec.local_anchor.length >= 3) {
            targetMesh.updateMatrixWorld(true);
            var lAnchor = new THREE.Vector3(Number(rec.local_anchor[0]) || 0, Number(rec.local_anchor[1]) || 0, Number(rec.local_anchor[2]) || 0);
            var lNorm = (Array.isArray(rec.local_normal) && rec.local_normal.length >= 3)
              ? new THREE.Vector3(Number(rec.local_normal[0]) || 0, Number(rec.local_normal[1]) || 0, Number(rec.local_normal[2]) || 0)
              : new THREE.Vector3(0, 1, 0);
            if (lNorm.lengthSq() < 1e-8) lNorm.set(0, 1, 0);
            lNorm.normalize();
            var wPoint = lAnchor.clone().applyMatrix4(targetMesh.matrixWorld);
            var wNormal = lAnchor.clone().add(lNorm).applyMatrix4(targetMesh.matrixWorld).sub(wPoint).normalize();
            placeOpts.localAnchor = lAnchor;
            placeOpts.localNormal = lNorm;
            return self.placeDecorationAtHit(item, targetMesh, wPoint, wNormal, rec.zone || 'custom', placeOpts)
              .catch(function () { return null; });
          }

          var zone = resolveZoneId(rec.zone, item);
          var hit = self._findZoneSurfaceHit(zone) || self._findZoneSurfaceHit('outer_side');
          if (!hit) return Promise.resolve(null);
          return self.placeDecorationAtHit(item, hit.object, hit.point, hit.worldNormal, zone, placeOpts)
            .catch(function () { return null; });
        });

        return Promise.all(tasks).then(function (results) {
          if (seq !== self._hydrateSeq) return [];
          var placed = results.filter(Boolean);
          if (options.selectFirst && placed.length) {
            self.selectInstance(placed[0].id);
          }
          if (!options.silent) {
            self._emitChange();
          }
          return placed;
        });
      });
    },

    updateById: function (id, patch) {
      var inst = this._findInstanceById(id);
      if (!inst) return null;
      patch = patch || {};
      var needsConform = false;
      var needsMaterial = false;

      if (patch.scale !== undefined) {
        inst.scale = Math.max(0.35, Math.min(2.5, Number(patch.scale) || 1.0));
        needsConform = true;
      }
      if (patch.rotation !== undefined || patch.rotationDeg !== undefined) {
        var rotVal = patch.rotation !== undefined ? patch.rotation : patch.rotationDeg;
        inst.rotationDeg = Math.max(-180, Math.min(180, Number(rotVal) || 0));
        needsConform = true;
      }
      if (patch.finish !== undefined) {
        inst.finish = (patch.finish && FINISH_PRESETS[patch.finish]) ? patch.finish : 'original';
        needsMaterial = true;
      }
      if (patch.tint !== undefined) {
        inst.tint = patch.tint ? String(patch.tint) : null;
        needsMaterial = true;
      }
      if (patch.visible !== undefined) {
        inst.visible = Boolean(patch.visible);
        if (inst.group) inst.group.visible = inst.visible;
      }
      if (patch.canvas_state !== undefined || patch.canvasState !== undefined) {
        var cs = patch.canvas_state !== undefined ? patch.canvas_state : patch.canvasState;
        inst.canvasState = cs ? Object.assign({}, cs) : null;
      }

      if (Array.isArray(patch.local_anchor) && patch.local_anchor.length >= 3) {
        var nextTarget = inst.targetMesh;
        if (patch.target_mesh) {
          var meshes = this._getTargetMeshes();
          for (var i = 0; i < meshes.length; i++) {
            if (meshes[i].name === patch.target_mesh) { nextTarget = meshes[i]; break; }
          }
        }
        if (nextTarget && nextTarget !== inst.targetMesh) {
          if (inst.group && inst.group.parent) inst.group.parent.remove(inst.group);
          inst.targetMesh = nextTarget;
          nextTarget.add(inst.group);
        }
        inst.localAnchor.set(
          Number(patch.local_anchor[0]) || 0,
          Number(patch.local_anchor[1]) || 0,
          Number(patch.local_anchor[2]) || 0
        );
        if (Array.isArray(patch.local_normal) && patch.local_normal.length >= 3) {
          inst.localNormal.set(
            Number(patch.local_normal[0]) || 0,
            Number(patch.local_normal[1]) || 0,
            Number(patch.local_normal[2]) || 0
          );
          if (inst.localNormal.lengthSq() < 1e-8) inst.localNormal.set(0, 1, 0);
          inst.localNormal.normalize();
        }
        if (patch.zone) inst.zone = resolveZoneId(patch.zone);
        if (inst.group) inst.group.position.copy(inst.localAnchor);
        needsConform = true;
      } else if (patch.zone && resolveZoneId(patch.zone) !== inst.zone) {
        var targetZone = resolveZoneId(patch.zone);
        var hit = this._findZoneSurfaceHit(targetZone);
        if (hit) {
          if (inst.group && inst.group.parent) inst.group.parent.remove(inst.group);
          hit.object.updateMatrixWorld(true);
          var inv = new THREE.Matrix4().copy(hit.object.matrixWorld).invert();
          var lAnchor = hit.point.clone().applyMatrix4(inv);
          var lNormal = hit.point.clone().add(hit.worldNormal).applyMatrix4(inv).sub(lAnchor).normalize();
          inst.targetMesh = hit.object;
          inst.localAnchor.copy(lAnchor);
          inst.localNormal.copy(lNormal);
          inst.zone = targetZone;
          if (inst.group) {
            inst.group.position.copy(lAnchor);
            hit.object.add(inst.group);
          }
          needsConform = true;
        }
      }

      inst.updatedAt = Number(patch.updated_at) || Date.now();
      if (needsMaterial) this._applyInstanceFinishAndTint(inst);
      if (needsConform) this._conformInstanceToSurface(inst);
      if (!patch.silent) this._emitChange();
      return inst;
    },

    setCanvasStateForId: function (id, canvasState) {
      var inst = this._findInstanceById(id);
      if (!inst) return null;
      inst.canvasState = canvasState ? Object.assign({}, canvasState) : null;
      inst.updatedAt = Date.now();
      return inst;
    },

    _emitChange: function () {
      if (this._dragState) return;
      if (this._callbacks.onInstancesChange) {
        this._callbacks.onInstancesChange(this._instances.slice(), this.getSelectedInstance());
      }
    }
  };

  global.Vayelle3DDecos = Vayelle3DDecos;
})(typeof window !== 'undefined' ? window : globalThis);
