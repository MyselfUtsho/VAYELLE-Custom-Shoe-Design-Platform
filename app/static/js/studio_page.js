
function studioOpenClassicInspector(targetId){
  var controls=document.getElementById('studioSidebarControls');
  var button=document.querySelector('.studio-sidebar-toggle');
  var chev=document.getElementById('studioSidebarChevron');
  if(controls){controls.style.display='';if(button)button.setAttribute('aria-expanded','true');if(chev)chev.textContent='−';}
  var target=targetId?document.getElementById(targetId):null;
  var sidebar=controls?controls.closest('.studio-sidebar'):null;
  if(target&&sidebar){
    var targetRect=target.getBoundingClientRect(),sidebarRect=sidebar.getBoundingClientRect();
    var targetCenter=targetRect.top-sidebarRect.top+targetRect.height/2;
    sidebar.scrollTo({top:Math.max(0,sidebar.scrollTop+targetCenter-sidebar.clientHeight/2),behavior:'smooth'});
    target.style.outline='2px solid #C96337';setTimeout(function(){target.style.outline='';},1200);
  }
}
function studioToggleSidebarControls(){
  var controls=document.getElementById('studioSidebarControls');var button=document.querySelector('.studio-sidebar-toggle');var chev=document.getElementById('studioSidebarChevron');if(!controls)return;
  var collapsed=controls.style.display==='none';controls.style.display=collapsed?'':'none';if(button)button.setAttribute('aria-expanded',collapsed?'true':'false');if(chev)chev.textContent=collapsed?'−':'+';
}
function studioToggleMobileShoePanel(){
  var sec=document.getElementById('studioShoeBrowserSection');
  var btn=document.getElementById('vyMobileShoeToggle');
  if(!sec)return;
  var collapsed=sec.classList.toggle('is-mobile-collapsed');
  if(btn){btn.setAttribute('aria-expanded',collapsed?'false':'true');btn.textContent=collapsed?'Browse Shoes ▾':'Hide Shoes ▴';}
}
let studioActiveWorkspaceTab = 'product';
function studioWorkspaceTab(section, button){
  studioActiveWorkspaceTab = section || 'product';
  document.querySelectorAll('.studio-workspace-tabs [data-studio-tab]').forEach(function(b){var active=button?(b===button):(b.getAttribute('data-studio-tab')===studioActiveWorkspaceTab);b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  var panel=document.querySelector('.studio-panel');
  var summary=document.querySelector('.product-summary-card');
  var propsCard=document.getElementById('vyStudioPropsCard');
  if (typeof renderStudioPeelPaintPanel === 'function') renderStudioPeelPaintPanel();
  if (typeof studioPeelPaintController !== 'undefined' && studioPeelPaintController) {
    studioPeelPaintController._opts.highlightEnabled = (studioActiveWorkspaceTab === 'peel-paint');
    studioPeelPaintController._refreshHighlights();
  }
  if(studioActiveWorkspaceTab==='product'){
    if(propsCard)propsCard.style.display='';
    if(summary)summary.style.display='';
    if(panel)panel.style.display='none';
    if (typeof studioSyncFullColorPickers === 'function') studioSyncFullColorPickers();
    if (typeof studioSyncQuickMaterialButtons === 'function') studioSyncQuickMaterialButtons();
    if (typeof studioSyncQuickSoleButtons === 'function') studioSyncQuickSoleButtons();
    if (isStudioLive3DOpen()) {
      // Keep Live 3D active while interacting with tabs
    } else if (isStudio2DProductOpen() && studioAiConceptMode && typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.syncProductView) {
      VayelleCanvasEditor.syncProductView();
    } else if (studioAiConceptMode && typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.isAiConceptMode && VayelleCanvasEditor.isAiConceptMode()) {
      switchStudioMode('canvas');
    } else {
      switchStudioGalleryTab('product');
    }
    return;
  }
  if(propsCard)propsCard.style.display='none';
  if(summary)summary.style.display='none';
  if(panel)panel.style.display='block';
  document.querySelectorAll('.studio-panel [data-studio-section]').forEach(function(el){el.style.display=(el.getAttribute('data-studio-section')===studioActiveWorkspaceTab)?'':'none';});
  if(studioActiveWorkspaceTab==='colors'){
    if (typeof studioSyncFullColorPickers === 'function') studioSyncFullColorPickers();
    if (typeof studioSyncQuickMaterialButtons === 'function') studioSyncQuickMaterialButtons();
  }
  if(studioActiveWorkspaceTab==='materials' && typeof studioSyncQuickMaterialButtons === 'function') studioSyncQuickMaterialButtons();
  if(studioActiveWorkspaceTab==='sole' && typeof studioSyncQuickSoleButtons === 'function') studioSyncQuickSoleButtons();
  if (isStudioLive3DOpen()) {
    // Keep Live 3D open so user can inspect materials/colors/decos directly on the 3D shoe
  } else if (isStudio2DProductOpen() && studioAiConceptMode && typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.syncProductView) {
    VayelleCanvasEditor.syncProductView();
  } else if (studioAiConceptMode && typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.isAiConceptMode && VayelleCanvasEditor.isAiConceptMode()) {
    switchStudioMode('canvas');
  } else {
    switchStudioGalleryTab('product');
  }
}
let selectedStudioTextFont='Arial';
function updateStudioFontPreviews(value){
  var raw=String(value||'').trim();
  var sample=(raw||'VAYELLE').slice(0,24);
  document.querySelectorAll('.studio-font-sample').forEach(function(el){el.textContent=sample;});
  var dragBox=document.getElementById('studioTextDragSource');
  var dragSample=document.getElementById('studioTextDragSample');
  if(dragBox && dragSample){
    if(raw){
      var col=(document.getElementById('studioTextColor')||{}).value||'#202020';
      dragSample.textContent=raw.slice(0,28);
      dragSample.style.fontFamily='"'+selectedStudioTextFont+'",sans-serif';
      dragSample.style.color=col;
      dragBox.style.display='flex';
      studioTextAssetForPlacement=null;
    }else{
      dragBox.style.display='none';
    }
  }
}
function selectStudioTextFont(button){
  if(!button)return;
  selectedStudioTextFont=button.getAttribute('data-font')||'Arial';
  document.querySelectorAll('.studio-font-option').forEach(function(option){
    var active=option===button;
    option.classList.toggle('active',active);
    option.setAttribute('aria-selected',String(active));
  });
  var inp=document.getElementById('studioTextInput');
  if(inp && inp.value.trim()) updateStudioFontPreviews(inp.value);
}
let studioTextAssetForPlacement=null;
function studioCreateTextAsset(value,fontFamily,fontSize,fontColor,textFinish='print'){
  const textCanvas=document.createElement('canvas');
  const ctx=textCanvas.getContext('2d');
  if(!ctx)throw new Error('Text preview canvas is unavailable.');
  const bitmapFontSize=fontSize*2;
  ctx.font='700 '+bitmapFontSize+'px "'+fontFamily+'"';
  const metrics=ctx.measureText(value);
  const horizontalPadding=Math.max(18,Math.ceil(bitmapFontSize*.18));
  const verticalPadding=Math.max(14,Math.ceil(bitmapFontSize*.18));
  const ascent=metrics.actualBoundingBoxAscent||bitmapFontSize*.8;
  const descent=metrics.actualBoundingBoxDescent||bitmapFontSize*.2;
  const textWidth=Math.ceil(metrics.width);
  textCanvas.width=Math.min(1800,Math.max(1,textWidth+horizontalPadding*2));
  textCanvas.height=Math.ceil(ascent+descent+verticalPadding*2);
  ctx.font='700 '+bitmapFontSize+'px "'+fontFamily+'"';
  ctx.textBaseline='alphabetic';
  const x=horizontalPadding, y=verticalPadding+ascent;
  if(textFinish==='embroidery'){
    // A restrained stitch edge and tiny highlight create a thread-like finish.
    ctx.save(); ctx.lineJoin='round'; ctx.lineCap='round';
    ctx.shadowColor='rgba(0,0,0,.28)'; ctx.shadowBlur=2.2; ctx.shadowOffsetY=2;
    ctx.strokeStyle='rgba(20,20,20,.62)'; ctx.lineWidth=Math.max(3,bitmapFontSize*.075);
    ctx.setLineDash([Math.max(2,bitmapFontSize*.055),Math.max(1,bitmapFontSize*.035)]);
    ctx.strokeText(value,x,y); ctx.setLineDash([]);
    ctx.shadowColor='transparent'; ctx.shadowBlur=0; ctx.shadowOffsetY=0;
    ctx.fillStyle=fontColor; ctx.fillText(value,x,y);
    ctx.strokeStyle='rgba(255,255,255,.30)'; ctx.lineWidth=Math.max(1,bitmapFontSize*.018); ctx.strokeText(value,x,y);
    ctx.restore();
  } else if(textFinish==='heat-transfer'){
    ctx.save(); ctx.shadowColor='rgba(0,0,0,.22)'; ctx.shadowBlur=1.3; ctx.shadowOffsetY=1.2;
    ctx.fillStyle=fontColor; ctx.fillText(value,x,y); ctx.restore();
    ctx.strokeStyle='rgba(255,255,255,.15)'; ctx.lineWidth=1; ctx.strokeText(value,x,y);
  } else {
    ctx.fillStyle=fontColor; ctx.fillText(value,x,y);
  }
  const asset={
    asset_id:'text-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),
    asset_name:'Text · '+value.slice(0,28),
    category:'text',
    image_path:textCanvas.toDataURL('image/png'),
    license_source:'User-created text artwork',
    textContent:value,
    textFont:fontFamily,
    textSize:fontSize,
    textColor:fontColor,
    textFinish:textFinish,
    render_type:'uv_decal'
  };
  VAYELLE_DESIGN_ASSETS.push(asset);
  return asset;
}
function studioGetCurrentTextAsset(){
  const value=document.getElementById('studioTextInput').value.trim();
  if(!value)throw new Error('Type text before dragging it onto the shoe.');
  const fontSize=Number(document.getElementById('studioTextSize').value)||44;
  const fontColor=document.getElementById('studioTextColor').value||'#202020';
  const textFinish=(document.getElementById('studioTextFinish')||{}).value||'print';
  const current=studioTextAssetForPlacement;
  if(current&&current.textContent===value&&current.textFont===selectedStudioTextFont&&current.textSize===fontSize&&current.textColor===fontColor&&current.textFinish===textFinish)return current;
  studioTextAssetForPlacement=studioCreateTextAsset(value,selectedStudioTextFont,fontSize,fontColor,textFinish);
  const sample=document.getElementById('studioTextDragSample');
  if(sample){sample.textContent=value;sample.style.fontFamily='"'+selectedStudioTextFont+'",sans-serif';sample.style.color=fontColor;}
  document.getElementById('studioTextDragSource').style.display='flex';
  return studioTextAssetForPlacement;
}
function selectStudioTextForPlacement(){
  try{selectedDesignAsset=studioGetCurrentTextAsset();}
  catch(error){const status=document.getElementById('studioTextStatus');if(status)status.textContent=error.message;return;}
  const box=document.getElementById('studioTextDragSource');
  const lbl=document.getElementById('studioTextDragLabel');
  if(box){box.style.border='2px solid #C96337';box.style.background='#FFF6F1';}
  if(lbl) lbl.innerHTML='SELECTED ✓<br>Click on the shoe to place';
  const status=document.getElementById('studioTextStatus');
  if(status)status.textContent='Text selected! Now click anywhere on the shoe to place it.';
}
function beginStudioTextDrag(event){
  try{
    selectedDesignAsset=studioGetCurrentTextAsset();
    event.dataTransfer.setData('text/plain',selectedDesignAsset.asset_id);
    event.dataTransfer.effectAllowed='copy';
    const status=document.getElementById('studioTextStatus');
    if(status)status.textContent='Dragging '+selectedDesignAsset.asset_name+'. Drop it directly on the shoe surface.';
  }catch(error){
    event.preventDefault();
    const status=document.getElementById('studioTextStatus');
    if(status)status.textContent=error.message;
  }
}
function setupStudioTextDragSource(){
  const source=document.getElementById('studioTextDragSource');
  if(source&&!source._textDragHooked){
    source._textDragHooked=true;
    source.addEventListener('dragstart',beginStudioTextDrag);
  }
}

// ── Server-injected state (from Flask route) ───────────────────────────────
const _studioBootstrap = window.VAYELLE_STUDIO_BOOTSTRAP || {};
const SERVER_SHOE = _studioBootstrap.shoe || null;
const SERVER_DESIGN = _studioBootstrap.initial_design || null;
const SERVER_AI_CONCEPT = _studioBootstrap.ai_concept || null;
const SERVER_AI_CONCEPTS = Array.isArray(_studioBootstrap.outfit_ai_concepts) ? _studioBootstrap.outfit_ai_concepts : [];
const CATALOG_SHOES = Array.isArray(_studioBootstrap.catalog_shoes) ? _studioBootstrap.catalog_shoes : [];
const STUDIO_MATERIALS = Array.isArray(_studioBootstrap.materials) ? _studioBootstrap.materials : [];
const STUDIO_SOLES = Array.isArray(_studioBootstrap.soles) ? _studioBootstrap.soles : [];
const PEEL_OFF_WORKSPACE = Boolean(_studioBootstrap.peel_off_workspace);
const sessionProductStates = {};

function getStudioMaterialOption(slug) {
  const key = String(slug || '').trim().toLowerCase();
  return STUDIO_MATERIALS.find(m => String(m.slug || '').toLowerCase() === key) || null;
}
function getStudioSoleOption(slug) {
  const key = String(slug || '').trim().toLowerCase();
  return STUDIO_SOLES.find(s => String(s.slug || '').toLowerCase() === key) || null;
}
function getFirstSelectableMaterialSlug(preferred) {
  const pref = getStudioMaterialOption(preferred);
  if (pref && pref.is_selectable) return pref.slug;
  const first = STUDIO_MATERIALS.find(m => m.is_selectable);
  return first ? first.slug : '';
}
function getFirstSelectableSoleSlug(preferred) {
  const pref = getStudioSoleOption(preferred);
  if (pref && pref.is_selectable) return pref.slug;
  const first = STUDIO_SOLES.find(s => s.is_selectable);
  return first ? first.slug : '';
}

const _defaultMatSlug = getFirstSelectableMaterialSlug('mesh');
const _defaultSoleSlug = getFirstSelectableSoleSlug('flat');
const _defaultMatOpt = getStudioMaterialOption(_defaultMatSlug);
const _defaultSoleOpt = getStudioSoleOption(_defaultSoleSlug);

// Unified Design State shared across 2D & 3D
let designState = {
  shoe_id: _studioBootstrap.shoe_id || '',
  shoe_name: 'Urban Runner',
  colors: {
    upper: '#E55B3C',
    toe: '#FFFFFF',
    heel: '#FFFFFF',
    sole: '#1A1A1A',
    laces: '#FFFFFF',
    stripe: '#000000'
  },
  material: _defaultMatSlug || 'mesh',
  material_cost: _defaultMatOpt ? Number(_defaultMatOpt.extra_cost || 0) : 0,
  sole: _defaultSoleSlug || 'flat',
  sole_cost: _defaultSoleOpt ? Number(_defaultSoleOpt.extra_cost || 0) : 0,
  decos: [],
  base_price: 2500,
  estimated_price: 2500
};

// Initialize shoe details
const _initUrlP = new URLSearchParams(window.location.search);
const SERVER_ACTIVE_PALETTE = Array.isArray(_studioBootstrap.active_palette) ? _studioBootstrap.active_palette : [];
let _savedLocalPalette = [];
try {
  const rawSavedPal = localStorage.getItem('vayelle_saved_palette');
  if (rawSavedPal) {
    const parsedPal = JSON.parse(rawSavedPal);
    if (Array.isArray(parsedPal)) {
      _savedLocalPalette = parsedPal.map(v => String(v || '').trim().toUpperCase()).filter(v => /^#[0-9A-F]{6}$/.test(v));
    }
  }
} catch (e) {}
const _urlPaletteList = (_initUrlP.get('palette') || _initUrlP.get('allowed_palette') || '').split(',').map(v => v.trim().toUpperCase()).filter(v => /^#[0-9A-F]{6}$/.test(v));
const allowedPalette = (_urlPaletteList.length ? _urlPaletteList : (Array.isArray(SERVER_ACTIVE_PALETTE) && SERVER_ACTIVE_PALETTE.length ? SERVER_ACTIVE_PALETTE : _savedLocalPalette)).slice(0, 10);
if (allowedPalette.length) {
  try { localStorage.setItem('vayelle_saved_palette', JSON.stringify(allowedPalette)); } catch (e) {}
}
let _handoffDecosParsed = [];
try {
  const _handoffDecos = _initUrlP.get('decos');
  if (_handoffDecos) { const parsed = JSON.parse(_handoffDecos); if (Array.isArray(parsed)) { _handoffDecosParsed = parsed; designState.decos = parsed; } }
} catch (error) { console.warn('[VAYELLE] Could not restore decoration handoff.', error); }
let activeDesignId = (SERVER_DESIGN && SERVER_DESIGN._id) || _initUrlP.get('design_id') || '';
let studioAiConceptMode = Boolean(SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.image_url && !_initUrlP.get('design_id'));
if (!designState.shoe_id) designState.shoe_id = _initUrlP.get('shoe_id') || '';
// Quick palette choices are preserved as optional presets, never blocking custom colors.
if (SERVER_SHOE) {
  designState.shoe_name = (studioAiConceptMode && SERVER_AI_CONCEPT.title) ? SERVER_AI_CONCEPT.title : (SERVER_SHOE.shoe_name || SERVER_SHOE.name || 'Urban Runner');
  designState.base_price = parseFloat(SERVER_SHOE.base_price || SERVER_SHOE.price || 2500);
  designState.estimated_price = designState.base_price;
  document.getElementById('shoeTitle').textContent = designState.shoe_name;
  const summaryName=document.getElementById('studioSummaryShoeName');if(summaryName)summaryName.textContent=designState.shoe_name;
  const _initEstPrice = Math.max(1000, Number(designState.base_price||2500) + Number(designState.material_cost||0) + Number(designState.sole_cost||0) + ((Array.isArray(designState.decos) ? designState.decos.length : 0) * 150));
  const summaryPrice=document.getElementById('studioSummaryPrice');if(summaryPrice)summaryPrice.textContent='৳'+_initEstPrice.toLocaleString('en-BD');
  syncStudioWorkspaceProductHeader(designState.shoe_name,'৳'+_initEstPrice.toLocaleString('en-BD'));
  if (!designState.shoe_id) designState.shoe_id = SERVER_SHOE._id || '';
}

// Resolve synchronized product configuration (preferring Cloudinary model_url with local fallback)
function getActiveCatalogProduct() {
  const byId = CATALOG_SHOES.find(item => String(item._id) === String(designState.shoe_id) || String(item.shoe_id || '') === String(designState.shoe_id));
  if (byId) return byId;
  if (SERVER_SHOE && (SERVER_SHOE.model_url || (SERVER_SHOE.cloudinary_model && SERVER_SHOE.cloudinary_model.secure_url))) {
    return SERVER_SHOE;
  }
  const targetName = (SERVER_SHOE && (SERVER_SHOE.shoe_name || SERVER_SHOE.name)) || designState.shoe_name || '';
  if (targetName) {
    const byName = CATALOG_SHOES.find(item => String(item.shoe_name || item.name || '').toLowerCase() === String(targetName).toLowerCase());
    if (byName) return byName;
  }
  return SERVER_SHOE || {};
}

function buildDynamicConfigFromMapping(product) {
  if (!product || !product.component_mapping || !product.component_mapping.categories) return null;
  const modelUrl = product.model_url || (product.cloudinary_model && product.cloudinary_model.secure_url) || (product.model && product.model.path) || product.model_path || '';
  if (!modelUrl) return null;
  const cats = product.component_mapping.categories;
  const components = {};
  const legacyMap = {};
  const defaultColors = { upper: '#E55B3C', sole: '#1A1A1A', midsole: '#FFFFFF', heel: '#1A1A1A', laces: '#FFFFFF', tongue: '#FFFFFF', straps: '#1A1A1A', other: '#FFFFFF' };
  Object.keys(cats).forEach(function(catKey) {
    const def = cats[catKey];
    if (!def || (!(def.meshes && def.meshes.length) && !(def.materials && def.materials.length))) return;
    components[catKey] = {
      label: def.label || catKey,
      identifyBy: 'dynamic',
      matchNames: Array.isArray(def.materials) ? def.materials : [],
      meshNames: Array.isArray(def.meshes) ? def.meshes : [],
      default: defaultColors[catKey] || '#FFFFFF'
    };
    if (['upper', 'sole', 'laces', 'heel'].includes(catKey)) legacyMap[catKey] = catKey;
  });
  if (!Object.keys(components).length) return null;
  return {
    displayName: product.shoe_name || product.name || 'Custom 3D Shoe',
    modelPath: modelUrl,
    draco: true,
    cameraPos: [3, 2, 5],
    cameraTarget: [0, 0, 0],
    supportsSoleProfile: Boolean(components.sole),
    supportsSurfaceMaterial: true,
    components: components,
    legacyMap: legacyMap,
    _isDynamicMapped: true
  };
}

function resolveProductModelConfig(modelConfigId, productOverride) {
  const product = productOverride || getActiveCatalogProduct();
  if (typeof vayelleGetConfig === 'function') {
    const baseCfg = vayelleGetConfig(modelConfigId);
    if (baseCfg) {
      const isPeelPaintLocal = (typeof VayellePeelPaint !== 'undefined' && VayellePeelPaint.isSupported(designState.shoe_id, modelConfigId));
      const cloudUrl = (product && (product.model_url || (product.cloudinary_model && product.cloudinary_model.secure_url))) || '';
      if (cloudUrl && /^https?:\/\//i.test(cloudUrl) && !isPeelPaintLocal) {
        return Object.assign({}, baseCfg, { _remoteModelPath: cloudUrl });
      }
      return baseCfg;
    }
  }
  return buildDynamicConfigFromMapping(product);
}

let activeVayelleCfg = resolveProductModelConfig(
  (SERVER_SHOE && (SERVER_SHOE.model_config_id || SERVER_SHOE.shoe_id)) || _initUrlP.get('model_config_id') || (SERVER_DESIGN && SERVER_DESIGN.design_state && SERVER_DESIGN.design_state.model_config_id) || _initUrlP.get('shoe_id') || designState.shoe_id || ''
);
if (activeVayelleCfg && (!SERVER_SHOE || document.getElementById('shoeTitle').textContent === 'Loading shoe…')) {
  designState.shoe_name = activeVayelleCfg.displayName || designState.shoe_name;
  document.getElementById('shoeTitle').textContent = designState.shoe_name;
}

if (activeVayelleCfg && activeVayelleCfg.defaultMaterial && !(SERVER_DESIGN && SERVER_DESIGN.design_state && SERVER_DESIGN.design_state.material)) {
  const resolvedMatSlug = getFirstSelectableMaterialSlug(activeVayelleCfg.defaultMaterial);
  const resolvedMatOpt = getStudioMaterialOption(resolvedMatSlug);
  if (resolvedMatOpt) {
    designState.material = resolvedMatOpt.slug;
    designState.material_cost = Number(resolvedMatOpt.extra_cost || 0);
  }
}

// Initialize product-specific component_colors defaults
if (activeVayelleCfg && activeVayelleCfg.components) {
  designState.component_colors = {};
  Object.keys(activeVayelleCfg.components).forEach(function(k) {
    const component = activeVayelleCfg.components[k];
    if (!component.preserveOriginal) {
      designState.component_colors[k] = component.default || '#FFFFFF';
    }
  });
}

// Restore saved design state if present
if (SERVER_DESIGN && SERVER_DESIGN.design_state) {
  const ds = SERVER_DESIGN.design_state;
  if (SERVER_DESIGN.shoe_id) designState.shoe_id = SERVER_DESIGN.shoe_id;
  if (ds.colors) Object.assign(designState.colors, ds.colors);
  if (ds.component_colors) {
    designState.component_colors = Object.assign({}, ds.component_colors);
    if (typeof _studioCompColors !== 'undefined') {
      _studioCompColors = Object.assign({}, ds.component_colors);
    }
  }
  if (ds.component_gradients && typeof ds.component_gradients === 'object') {
    designState.component_gradients = Object.assign({}, ds.component_gradients);
  }
  if (ds.material) designState.material = ds.material;
  if (ds.sole) designState.sole = ds.sole;
  if (Array.isArray(ds.decos)) designState.decos = ds.decos;
  if (ds.peel_off && typeof ds.peel_off === 'object') designState.peel_off = Object.assign({}, ds.peel_off);
  if (ds.paint_art && typeof ds.paint_art === 'object') designState.paint_art = Object.assign({}, ds.paint_art);
  if (SERVER_DESIGN.estimated_price) designState.estimated_price = SERVER_DESIGN.estimated_price;
  if (SERVER_DESIGN.design_name) document.getElementById('designName').value = SERVER_DESIGN.design_name;
}
if (typeof VayellePeelPaint !== 'undefined') {
  let _urlPeelPaint = { peel_off: {}, paint_art: {} };
  try {
    const _ppParam = _initUrlP.get('peel_paint');
    if (_ppParam) _urlPeelPaint = VayellePeelPaint.decodeURLParam(_ppParam);
  } catch (e) {}
  const _draftPeelPaint = (PEEL_OFF_WORKSPACE || activeDesignId) ? VayellePeelPaint.loadDraft(designState.shoe_id, activeDesignId) : { peel_off: {}, paint_art: {} };
  const _hasUrlPP = Object.keys(_urlPeelPaint.peel_off).length || Object.keys(_urlPeelPaint.paint_art).length;
  const _hasSavedPP = (designState.peel_off && Object.keys(designState.peel_off).length) || (designState.paint_art && Object.keys(designState.paint_art).length);
  const _hasDraftPP = Object.keys(_draftPeelPaint.peel_off).length || Object.keys(_draftPeelPaint.paint_art).length;
  const _mergedPP = _hasUrlPP ? _urlPeelPaint : (_hasSavedPP ? { peel_off: designState.peel_off, paint_art: designState.paint_art } : (_hasDraftPP ? _draftPeelPaint : { peel_off: {}, paint_art: {} }));
  designState.peel_off = Object.assign({}, _mergedPP.peel_off);
  designState.paint_art = Object.assign({}, _mergedPP.paint_art);
}
if (typeof VayelleDecoSync !== 'undefined') {
  const _allowDecoDraft = Boolean(activeDesignId || _initUrlP.has('decos') || _initUrlP.has('from_viewer') || _initUrlP.has('draft'));
  const initialDraft = _allowDecoDraft ? VayelleDecoSync.loadDraft(designState.shoe_id, activeDesignId) : [];
  designState.decos = VayelleDecoSync.mergeDecos(
    _handoffDecosParsed,
    designState.decos,
    initialDraft,
    designState.shoe_id,
    { preferDraftOverSaved: _initUrlP.has('decos') || _initUrlP.has('from_viewer') || _initUrlP.has('draft') }
  );
}
if (typeof VayelleState !== 'undefined') {
  if (designState.shoe_id) VayelleState.setProductId(designState.shoe_id);
  VayelleState.setDecos(designState.decos || []);
  if (typeof VayelleState.setPeelOff === 'function') VayelleState.setPeelOff(designState.peel_off || {});
  if (typeof VayelleState.setPaintArt === 'function') VayelleState.setPaintArt(designState.paint_art || {});
}

// Fabric.js Canvas for 2D Studio
const canvas = new fabric.Canvas('fabricCanvas', { preserveObjectStacking: true });
canvas.selection = true;
canvas.on('selection:created', refreshDesignLayerList); canvas.on('selection:updated', refreshDesignLayerList); canvas.on('selection:cleared', refreshDesignLayerList);
canvas.on('selection:created', e=>{const obj=e.selected&&e.selected[0];if(obj&&obj.layerType==='physical_3d'&&obj.decoRecordId){if(!_isSyncingPhysical3DFrom3D&&studio3DDecos)studio3DDecos.selectById(obj.decoRecordId);return;}if(obj&&obj.assetPlacementId){studioSelected3DPlacementId=obj.assetPlacementId;if(shoe3DGroup){const rec=studioFindPlacementRecord(obj.assetPlacementId);if(rec)studioApply3DSelectionVisual(rec);}}});
canvas.on('selection:updated', e=>{const obj=e.selected&&e.selected[0];if(obj&&obj.layerType==='physical_3d'&&obj.decoRecordId){if(!_isSyncingPhysical3DFrom3D&&studio3DDecos)studio3DDecos.selectById(obj.decoRecordId);return;}if(obj&&obj.assetPlacementId){studioSelected3DPlacementId=obj.assetPlacementId;if(shoe3DGroup){const rec=studioFindPlacementRecord(obj.assetPlacementId);if(rec)studioApply3DSelectionVisual(rec);}}});
canvas.on('selection:cleared', ()=>{if(!_isSyncingPhysical3DFrom3D&&studio3DDecos&&studio3DDecos.getSelectedInstance()){studio3DDecos.deselect();}if(!studio3DPlacementDrag){studioSelected3DPlacementId=null;if(shoe3DGroup){studioClear3DSelectionVisual();studioRefreshAllUVOverlays();}}});
canvas.on('object:added', refreshDesignLayerList); canvas.on('object:removed', refreshDesignLayerList); canvas.on('object:modified', refreshDesignLayerList);

// Undo/Redo stack
let history = [], redoStack = [], isHistorizing = false;
const STUDIO_FABRIC_EXPORT_PROPS = ['assetId','assetPlacementId','layerName','layerHidden','tintColor','locked','_isShoeBase','textContent','textFinish','textFont','textSize','textColor','layerType','decoRecordId','itemId','baseScale2D'];
function saveSnapshot() {
  if (isHistorizing) return;
  const snapshot=JSON.stringify({
    canvas:canvas.toJSON(STUDIO_FABRIC_EXPORT_PROPS),
    decos:designState.decos||[],
    peel_off:designState.peel_off||{},
    paint_art:designState.paint_art||{}
  });
  if(history[history.length-1]===snapshot)return;
  history.push(snapshot);
  if (history.length > 30) history.shift();
  redoStack = [];
}
canvas.on('object:modified', saveSnapshot);
canvas.on('object:modified', e => { if(!e.target) return; if(e.target.layerType==='physical_3d'&&e.target.decoRecordId){if(!_isSyncingPhysical3DFrom3D)queuePhysical3DFabricSync(e.target,true);} else if(e.target.assetId) queueFabricUVSync(e.target); });
canvas.on('object:moving', e => { if(!e.target) return; if(e.target.layerType==='physical_3d'&&e.target.decoRecordId){if(!_isSyncingPhysical3DFrom3D)queuePhysical3DFabricSync(e.target,true);} else if(e.target.assetId) queueFabricUVSync(e.target); });
canvas.on('object:scaling', e => { if(!e.target) return; if(e.target.layerType==='physical_3d'&&e.target.decoRecordId){if(!_isSyncingPhysical3DFrom3D)queuePhysical3DFabricSync(e.target,false);} else if(e.target.assetId) queueFabricUVSync(e.target); });
canvas.on('object:rotating', e => { if(!e.target) return; if(e.target.layerType==='physical_3d'&&e.target.decoRecordId){if(!_isSyncingPhysical3DFrom3D)queuePhysical3DFabricSync(e.target,false);} else if(e.target.assetId) queueFabricUVSync(e.target); });
canvas.on('object:added', () => { if (!isHistorizing) saveSnapshot(); });

function restoreCanvasSnapshot(snapshot) {
  const state=JSON.parse(snapshot);
  designState.decos=Array.isArray(state.decos)?state.decos:[];
  designState.peel_off=(state.peel_off&&typeof state.peel_off==='object')?Object.assign({},state.peel_off):{};
  designState.paint_art=(state.paint_art&&typeof state.paint_art==='object')?Object.assign({},state.paint_art):{};
  if(typeof studioPeelPaintController!=='undefined'&&studioPeelPaintController){
    studioPeelPaintController.setState({peel_off:designState.peel_off,paint_art:designState.paint_art});
  }
  if(typeof VayellePeelPaint!=='undefined'){
    VayellePeelPaint.saveDraft(designState.shoe_id,activeDesignId,{peel_off:designState.peel_off,paint_art:designState.paint_art});
  }
  if(typeof renderStudioPeelPaintPanel==='function') renderStudioPeelPaintPanel();
  isHistorizing=true;
  canvas.loadFromJSON(state.canvas,()=>{
    canvas.renderAll();
    isHistorizing=false;
    if(shoe3DGroup){
      const activePhysicalDetails=new Set(designState.decos.filter(d=>d&&d.layer_type==='physical_detail').map(d=>d.id));
      const stalePhysicalDetails=new Set();
      shoe3DGroup.traverse(obj=>{
        const id=obj.userData&&obj.userData.vayellePhysicalDetailId;
        if(id&&!activePhysicalDetails.has(id))stalePhysicalDetails.add(id);
      });
      stalePhysicalDetails.forEach(studioDisposePhysicalDetail);
    }
    studioRefreshAllUVOverlays();
    studioRestorePhysicalDetails();
    if(typeof studioHydratePhysical3DDecos==='function') studioHydratePhysical3DDecos(designState.decos);
    if(typeof saveStudioDecoDraft==='function') saveStudioDecoDraft();
    refreshDesignLayerList();
    refreshStudioAngleGallery();
    calcPrice();
    update3DLink();
  });
}

function undoCanvas() {
  if (isHistorizing||history.length < 2) return;
  redoStack.push(history.pop());
  restoreCanvasSnapshot(history[history.length - 1]);
}
function redoCanvas() {
  if (isHistorizing||!redoStack.length) return;
  const state = redoStack.pop();
  history.push(state);
  restoreCanvasSnapshot(state);
}

// ── Realistic 2D Footwear Renderer ──────────────────────────────────────────
function renderShoe2D() {
  const offCanvas = document.createElement('canvas');
  offCanvas.width = 560;
  offCanvas.height = 380;

  if (typeof Vayelle2D !== 'undefined' && Vayelle2D.render) {
    Vayelle2D.render({
      targetCanvas: offCanvas,
      width: 560,
      height: 380,
      colors: designState.colors,
      componentColors: designState.component_colors || {},
      silhouette: activeVayelleCfg ? activeVayelleCfg.silhouette2D : null,
      material: designState.material,
      soleStyle: designState.sole,
      shoeId: designState.shoe_id
    });
  }

  const dataURL = offCanvas.toDataURL('image/png');
  fabric.Image.fromURL(dataURL, function(img) {
    canvas.getObjects().filter(o => o._isShoeBase).forEach(o => canvas.remove(o));
    img.set({
      left: 0,
      top: 0,
      selectable: false,
      evented: false,
      _isShoeBase: true
    });
    canvas.add(img);
    canvas.sendToBack(img);
    canvas.renderAll();
    saveSnapshot();
  });
}

// Quick Swatch Picker Helper
function setPartColor(part, hex) {
  const norm = (typeof VayelleStudioColorPicker !== 'undefined' && VayelleStudioColorPicker.normalizeHex)
    ? (VayelleStudioColorPicker.normalizeHex(hex) || hex)
    : hex;
  const input = document.getElementById('col-' + part);
  if (input) {
    input.value = norm;
    studioUpdateDesign();
    renderStudioSummarySwatches();
    const mappedKey = (activeVayelleCfg && activeVayelleCfg.legacyMap && activeVayelleCfg.legacyMap[part]) || part;
    if (typeof studioSyncFullColorPickers === 'function') studioSyncFullColorPickers(mappedKey, norm);
  }
  if (part === 'upper') {
    syncStudioPrimaryColorToAiConcept(norm);
  }
}

// ── Three.js Live 3D Preview Engine ─────────────────────────────────────────
let scene3D, camera3D, renderer3D, controls3D, shoe3DGroup, is3DInitialized = false;
let studio3DDecos = null;
let studio3DShadowCatcher = null;
let studio3DContactShadow = null;
let studio3DContactShadowCtrl = null;
let studio3DModelReady = false;
let studio3dSoleMeshes = [];
let studioGalleryActive = true;
let studio2DTab = 'product';
let studioGalleryTimer = null;
let studioAngleImages = {};
let studioActiveAngle = 'side';
let studioAngleRenderTarget = null;
const studioSurfaceTextures = {};
const STUDIO_ANGLE_SIZE = { width: 760, height: 520 };

function hexToThree(hex) {
  return parseInt(String(hex || '#000000').replace('#', ''), 16);
}

function buildStudio3DEnvironmentMap(renderer) {
  if (!renderer || typeof THREE.PMREMGenerator === 'undefined') return null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x1e222a);

    const softboxTop = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2), side: THREE.DoubleSide })
    );
    softboxTop.position.set(0, 9, 0);
    softboxTop.rotation.x = Math.PI / 2;
    envScene.add(softboxTop);

    const softboxFront = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.75, 1.75), side: THREE.DoubleSide })
    );
    softboxFront.position.set(0, 2.0, 8.5);
    softboxFront.lookAt(0, 0, 0);
    envScene.add(softboxFront);

    const bounceBottom = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.62, 0.65, 0.70), side: THREE.DoubleSide })
    );
    bounceBottom.position.set(0, -7, 0);
    bounceBottom.rotation.x = -Math.PI / 2;
    envScene.add(bounceBottom);

    const keyCard = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.95, 1.92, 1.88), side: THREE.DoubleSide })
    );
    keyCard.position.set(8, 3.8, 5);
    keyCard.lookAt(0, 0, 0);
    envScene.add(keyCard);

    const fillCard = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.24, 1.42), side: THREE.DoubleSide })
    );
    fillCard.position.set(-8, 2.5, 3);
    fillCard.lookAt(0, 0, 0);
    envScene.add(fillCard);

    const rimCard = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.92, 1.96), side: THREE.DoubleSide })
    );
    rimCard.position.set(0, 4.5, -8);
    rimCard.lookAt(0, 0, 0);
    envScene.add(rimCard);

    const bounceFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 0.23, 0.26), side: THREE.DoubleSide })
    );
    bounceFloor.position.set(0, -5.5, 0);
    bounceFloor.rotation.x = -Math.PI / 2;
    envScene.add(bounceFloor);

    const envRT = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return envRT.texture;
  } catch (e) {
    console.warn('[VAYELLE Studio 3D] PMREM studio environment skipped:', e);
    return null;
  }
}

function buildStudio3DContactShadowTexture() {
  try {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
    grad.addColorStop(0.5, 'rgba(15, 23, 42, 0.08)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  } catch (e) {
    return null;
  }
}

function updateStudio3DZoomLimits() {
  if (!controls3D || !camera3D || !shoe3DGroup || !shoe3DGroup.children.length) return;
  shoe3DGroup.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(shoe3DGroup);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.length() * 0.5, 0.35);
  const vFov = THREE.MathUtils.degToRad(camera3D.fov || 40);
  const aspect = Math.max(camera3D.aspect || 1, 0.5);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
  const fitDist = radius / Math.sin(Math.min(vFov, hFov) / 2);

  controls3D.minDistance = Math.max(radius * 0.95, 0.65);
  controls3D.maxDistance = Math.max(fitDist * 1.85, radius * 4.5, 3.6);

  const offset = camera3D.position.clone().sub(controls3D.target);
  const dist = offset.length();
  if (dist > controls3D.maxDistance && dist > 0.0001) {
    offset.setLength(controls3D.maxDistance);
    camera3D.position.copy(controls3D.target).add(offset);
  } else if (dist < controls3D.minDistance && dist > 0.0001) {
    offset.setLength(controls3D.minDistance);
    camera3D.position.copy(controls3D.target).add(offset);
  }
  controls3D.update();
}

function initStudio3D() {
  if (is3DInitialized) return;
  const container = document.getElementById('container3D');
  const canvas3D = document.getElementById('studio3dCanvas');
  const w = container.clientWidth || 560;
  const h = container.clientHeight || 380;

  scene3D = new THREE.Scene();
  scene3D.background = null;
  camera3D = new THREE.PerspectiveCamera(34, w / h, 0.01, 100);
  camera3D.position.set(0, 0.4, 2.6);

  renderer3D = new THREE.WebGLRenderer({ canvas: canvas3D, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer3D.setClearColor(0x000000, 0);
  renderer3D.setSize(w, h, false);
  canvas3D.style.width = '100%';
  canvas3D.style.height = '100%';
  canvas3D.style.touchAction = 'none';
  renderer3D.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer3D.outputEncoding = THREE.sRGBEncoding;
  renderer3D.toneMapping = THREE.ACESFilmicToneMapping;
  renderer3D.toneMappingExposure = 1.08;
  renderer3D.shadowMap.enabled = true;
  renderer3D.shadowMap.type = THREE.PCFSoftShadowMap;

  // Match Painting Studio's realistic, sculpted warm studio lighting (no washed-out env flood)
  scene3D.environment = null;

  scene3D.add(new THREE.HemisphereLight(0xFFFDF8, 0xD6CCC0, 0.85));
  const keyLight = new THREE.DirectionalLight(0xFFF8EE, 0.95);
  keyLight.position.set(4.5, 7.0, 5.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.radius = 4;
  keyLight.shadow.camera.near = 1.0;
  keyLight.shadow.camera.far = 22.0;
  keyLight.shadow.camera.left = -2.4;
  keyLight.shadow.camera.right = 2.4;
  keyLight.shadow.camera.top = 2.4;
  keyLight.shadow.camera.bottom = -2.4;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene3D.add(keyLight);

  const fillLight3D = new THREE.DirectionalLight(0xE6EEF8, 0.48);
  fillLight3D.position.set(-4.8, 3.0, 2.5);
  scene3D.add(fillLight3D);

  const rimLight3D = new THREE.DirectionalLight(0xFFF9F0, 0.55);
  rimLight3D.position.set(1.5, 4.2, -5.0);
  scene3D.add(rimLight3D);

  studio3DShadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.ShadowMaterial({ opacity: 0.12, depthWrite: false })
  );
  studio3DShadowCatcher.rotation.x = -Math.PI / 2;
  studio3DShadowCatcher.position.y = -0.8;
  studio3DShadowCatcher.receiveShadow = true;
  studio3DShadowCatcher.renderOrder = 0;
  scene3D.add(studio3DShadowCatcher);

  if (typeof Vayelle3DContactShadow === 'function') {
    studio3DContactShadowCtrl = new Vayelle3DContactShadow({
      opacity: 0.45,
      blur: 2.2,
      offsetY: 0.04,
      resolution: 256
    });
    studio3DContactShadow = studio3DContactShadowCtrl.mesh;
    scene3D.add(studio3DContactShadow);
  } else {
    const contactTex = buildStudio3DContactShadowTexture();
    studio3DContactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity: 0.55, depthWrite: false })
    );
    studio3DContactShadow.rotation.x = -Math.PI / 2;
    studio3DContactShadow.position.y = -0.798;
    scene3D.add(studio3DContactShadow);
  }

  shoe3DGroup = new THREE.Group();
  scene3D.add(shoe3DGroup);

  if (typeof THREE.OrbitControls !== 'undefined') {
    controls3D = new THREE.OrbitControls(camera3D, renderer3D.domElement);
    controls3D.enableDamping = true;
    controls3D.dampingFactor = 0.05;
    controls3D.minDistance = 0.65;
    controls3D.maxDistance = 4.2;
  }

  function resizeStudio3DCanvas() {
    const c3d = document.getElementById('container3D');
    if (!c3d || !renderer3D || !camera3D || c3d.style.display === 'none') return;
    const rw = Math.max(1, Math.round(c3d.clientWidth || 0));
    const rh = Math.max(1, Math.round(c3d.clientHeight || 0));
    if (rw <= 1 || rh <= 1) return;
    camera3D.aspect = rw / rh;
    camera3D.updateProjectionMatrix();
    renderer3D.setSize(rw, rh, false);
    if (renderer3D.domElement) {
      renderer3D.domElement.style.width = '100%';
      renderer3D.domElement.style.height = '100%';
    }
    updateStudio3DZoomLimits();
  }
  window.addEventListener('resize', resizeStudio3DCanvas);
  if (typeof ResizeObserver !== 'undefined' && container) {
    try {
      new ResizeObserver(resizeStudio3DCanvas).observe(container);
    } catch (e) {}
  }

  if (typeof Vayelle3DDecos !== 'undefined') {
    studio3DDecos = Vayelle3DDecos;
    studio3DDecos.init({
      scene: scene3D,
      camera: camera3D,
      renderer: renderer3D,
      controls: controls3D,
      onManifestLoaded: function (items) {
        if (Array.isArray(items) && items.length) {
          studio3DCraftManifest = items;
          renderStudio3DCraftPanel();
        }
      },
      onInstancesChange: function (instances, selected) {
        onStudio3DDecosInstancesChanged(instances, selected);
      },
      onSelect: function (selected) {
        onStudio3DDecosSelected(selected);
      },
      onPlaceModeChange: function (state) {
        const banner = document.getElementById('studio3DPlaceBanner');
        const txt = document.getElementById('studio3DPlaceBannerText');
        if (banner && txt) {
          if (state && state.mode === 'reposition') {
            txt.textContent = 'Click a new point on the 3D shoe to move decoration';
            banner.style.display = 'flex';
          } else if (state && state.mode === 'place' && state.item) {
            txt.textContent = 'Click on the 3D shoe to place ' + state.item.name;
            banner.style.display = 'flex';
          } else {
            banner.style.display = 'none';
          }
        }
        renderStudio3DDecoControls(studio3DDecos ? studio3DDecos.getSelectedInstance() : null);
      },
      onStatus: function (msg) {
        if (msg) setDesignPlacementHint(msg);
      }
    });
  }

  is3DInitialized = true;
  loadStudio3DProductModel();

  function animate3D() {
    requestAnimationFrame(animate3D);
    if (controls3D) controls3D.update();
    if (camera3D) {
      const targetY = controls3D ? controls3D.target.y : 0;
      const floorY = studio3DContactShadow
        ? studio3DContactShadow.position.y
        : (studio3DShadowCatcher ? studio3DShadowCatcher.position.y : (targetY - 0.6));
      const showFloor = camera3D.position.y >= (floorY - 0.01);
      if (studio3DShadowCatcher) studio3DShadowCatcher.visible = showFloor;
      if (studio3DContactShadow) studio3DContactShadow.visible = showFloor;
    }
    if (studio3DContactShadowCtrl && renderer3D && scene3D) {
      studio3DContactShadowCtrl.update(renderer3D, scene3D);
    }
    if (renderer3D && scene3D && camera3D) renderer3D.render(scene3D, camera3D);
  }
  animate3D();
}

// Load the active product into the existing renderer. This is also used when
// switching products, so the page never creates a second WebGL context.
let studioModelLoadVersion = 0;
let studioDynamicModelLoaded = false;
function getActiveDynamicModelPath(modelConfig) {
  const product = getActiveCatalogProduct();
  if (product.shoe_type === 'regular' || (modelConfig && modelConfig.components)) return '';
  if (product.component_mapping && product.component_mapping.categories && Object.keys(product.component_mapping.categories).length) return '';
  return (product.model && product.model.path) || product.model_path || product.model_url || '';
}

function loadStudio3DProductModel() {
  if (!is3DInitialized || !shoe3DGroup) return;
  const loadVersion = ++studioModelLoadVersion;
  const urlP = new URLSearchParams(window.location.search);
  const urlShoeId = designState.shoe_id || urlP.get('shoe_id') || '';
  const vayCfg = resolveProductModelConfig(activeProductModelConfigId() || urlP.get('model_config_id') || urlShoeId) || activeVayelleCfg;
  const dynamicModelPath = getActiveDynamicModelPath(vayCfg);
  activeVayelleCfg = vayCfg;
  if (typeof renderDesignCategoryButtons === 'function') renderDesignCategoryButtons();
  studio3DModelReady = false;
  studioDynamicModelLoaded = false;
  studio3dSoleMeshes = [];
  studio3dMatLookup = {};

  function discardStale(gltf) {
    if (loadVersion === studioModelLoadVersion) return false;
    if (gltf && gltf.scene) gltf.scene.traverse(function(obj) {
      if (obj.isMesh) {
        if (obj.geometry) obj.geometry.dispose();
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        materials.forEach(function(m) { if (m && m.dispose) m.dispose(); });
      }
    });
    return true;
  }

  if (dynamicModelPath && typeof THREE.GLTFLoader !== 'undefined') {
    const loader = (typeof createVayelleGLTFLoader === 'function') ? createVayelleGLTFLoader() : new THREE.GLTFLoader();
    if (typeof createVayelleGLTFLoader !== 'function') {
      if (typeof THREE.DRACOLoader !== 'undefined') {
        const dynamicDraco = new THREE.DRACOLoader();
        dynamicDraco.setDecoderPath('/static/draco/');
        dynamicDraco.preload();
        loader.setDRACOLoader(dynamicDraco);
      }
      if (typeof MeshoptDecoder !== 'undefined' && typeof loader.setMeshoptDecoder === 'function') {
        loader.setMeshoptDecoder(MeshoptDecoder);
      }
    }
    const startDynamicLoad = () => loader.load(dynamicModelPath, function(gltf) {
      if (discardStale(gltf)) return;
      const group = gltf.scene;
      let meshCount = 0;
      group.traverse(function(obj) {
        if (!obj.isMesh) return;
        meshCount += 1;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const cloned = mats.map(function(material) { return material ? material.clone() : material; });
        obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
        const meshName = String(obj.name || '').toLowerCase();
        if (/(sole|outsole|midsole|bottom)/.test(meshName) && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
          obj.geometry = obj.geometry.clone();
          const position = obj.geometry.attributes.position;
          const base = new Float32Array(position.array);
          const box = new THREE.Box3().setFromBufferAttribute(position);
          const size = box.getSize(new THREE.Vector3());
          const axisIndex = size.x >= size.z ? 0 : 2;
          let minAxis = Infinity;
          let maxAxis = -Infinity;
          let topY = -Infinity;
          for (let vi = 0; vi < base.length; vi += 3) {
            minAxis = Math.min(minAxis, base[vi + axisIndex]);
            maxAxis = Math.max(maxAxis, base[vi + axisIndex]);
            topY = Math.max(topY, base[vi + 1]);
          }
          obj.userData.vayelleSoleBasePositions = base;
          obj.userData.vayelleSoleAxisIndex = axisIndex;
          obj.userData.vayelleSoleBounds = { minAxis: minAxis, maxAxis: maxAxis, topY: topY };
          studio3dSoleMeshes.push(obj);
        }
      });
      if (!meshCount) {
        setDesignPlacementHint('The uploaded GLB contains no renderable mesh.', true);
        return;
      }
      const bounds = new THREE.Box3().setFromObject(group);
      if (bounds.isEmpty()) {
        setDesignPlacementHint('The uploaded GLB has no visible geometry.', true);
        return;
      }
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      const scale = 2.05 / Math.max(size.x, size.y, size.z, 0.0001);
      group.scale.setScalar(scale);
      group.position.sub(center.multiplyScalar(scale));
      shoe3DGroup.add(group);
      studioDynamicModelLoaded = true;
      studio3DModelReady = true;
      buildStudioComponentPanel();
      camera3D.position.set(1.9, 0.85, 2.75);
      camera3D.lookAt(0, 0, 0);
      if (controls3D) {
        controls3D.target.set(0, 0, 0);
        controls3D.update();
      }
      restore3DSurfaceDecals();
      studioRefreshAllUVOverlays();
      update3DModelColors();
      if (typeof onStudio3DShoeRootReady === 'function') onStudio3DShoeRootReady();
      refreshStudioAngleGallery();
      setDesignPlacementHint('Loaded the Manager-uploaded 3D shoe model. Decorations can be placed on supported UV-mapped surfaces.');
    }, undefined, function(error) {
      if (loadVersion !== studioModelLoadVersion) return;
      console.error('[VAYELLE] Dynamic product GLB failed to load:', error);
      studio3DModelReady = false;
      const soleNote = document.getElementById('soleDisabledNote');
      if (soleNote) {
        soleNote.style.display = 'block';
        soleNote.textContent = 'Sole profile editing is unavailable because this 3D model could not be loaded.';
      }
      setDesignPlacementHint('This product model could not be loaded. Check that its GLB file is still available and valid.', true);
    });
    if (typeof whenVayelleDecodersReady === 'function') whenVayelleDecodersReady().then(startDynamicLoad);
    else startDynamicLoad();
    return;
  }

  if (vayCfg && typeof THREE.GLTFLoader !== 'undefined') {
    const loader = (typeof createVayelleGLTFLoader === 'function') ? createVayelleGLTFLoader() : new THREE.GLTFLoader();
    if (typeof createVayelleGLTFLoader !== 'function') {
      if (typeof THREE.DRACOLoader !== 'undefined') {
        const draco = new THREE.DRACOLoader();
        draco.setDecoderPath('/static/draco/');
        draco.preload();
        loader.setDRACOLoader(draco);
      }
      if (typeof MeshoptDecoder !== 'undefined' && typeof loader.setMeshoptDecoder === 'function') {
        loader.setMeshoptDecoder(MeshoptDecoder);
      }
    }
    const handleConfiguredGltf = function(gltf) {
      if (discardStale(gltf)) return;
      const group = gltf.scene;
      const hidden = vayCfg.hiddenNodes || [];
      group.traverse(function(obj) {
        if (hidden.indexOf(obj.name) !== -1) { obj.visible = false; return; }
        if (!obj.isMesh) return;
        if ((obj.name && obj.name.indexOf('PEEL_OFF_') === 0) || (obj.userData && obj.userData.vayellePeelOffMesh)) {
          obj.userData.vayellePeelOffMesh = true;
          obj.visible = false;
          return;
        }
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        Object.keys(vayCfg.components).forEach(function(key) {
          const def = vayCfg.components[key];
          let matchedSoleMesh = false;
          mats.forEach(function(m, i) {
            if (!m) return;
            const materialNames = Array.isArray(def.matchNames) && def.matchNames.length ? def.matchNames : [key];
            const meshNames = Array.isArray(def.meshNames) ? def.meshNames : [];
            const match = (def.identifyBy === 'material' && materialNames.indexOf(m.name) !== -1) ||
                          (def.identifyBy === 'node' && obj.name === key) ||
                          (def.identifyBy === 'dynamic' && (meshNames.indexOf(obj.name) !== -1 || (m.name && def.matchNames && def.matchNames.indexOf(m.name) !== -1)));
            if (!match) return;
            const cl = m.clone();
            if (Array.isArray(obj.material)) obj.material[i] = cl;
            else obj.material = cl;
            if (!studio3dMatLookup[key]) studio3dMatLookup[key] = [];
            studio3dMatLookup[key].push(cl);
            if (key.toLowerCase() === 'sole') matchedSoleMesh = true;
          });
          if (key.toLowerCase() === 'sole' && def.identifyBy === 'node' && obj.name === key) matchedSoleMesh = true;
          const soleMeshIsIsolated = mats.length === 1 || /(sole|outsole|midsole|bottom)/i.test(String(obj.name || ''));
          if (matchedSoleMesh && soleMeshIsIsolated && obj.geometry && !obj.userData.vayelleSoleBasePositions) {
            obj.geometry = obj.geometry.clone();
            const position = obj.geometry.attributes.position;
            if (position) {
              const base = new Float32Array(position.array);
              const axisIndex = vayCfg.soleAxis === 'z' ? 2 : 0;
              let minAxis = Infinity, maxAxis = -Infinity, topY = -Infinity;
              for (let vi = 0; vi < base.length; vi += 3) {
                minAxis = Math.min(minAxis, base[vi + axisIndex]);
                maxAxis = Math.max(maxAxis, base[vi + axisIndex]);
                topY = Math.max(topY, base[vi + 1]);
              }
              obj.userData.vayelleSoleBasePositions = base;
              obj.userData.vayelleSoleAxisIndex = axisIndex;
              obj.userData.vayelleSoleBounds = { minAxis: minAxis, maxAxis: maxAxis, topY: topY };
              studio3dSoleMeshes.push(obj);
            }
          }
        });
      });

      const box = new THREE.Box3().setFromObject(group);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const sc = 1.6 / Math.max(size.x, size.y, size.z, 0.001);
      group.scale.setScalar(sc);
      group.position.sub(center.multiplyScalar(sc));
      shoe3DGroup.add(group);
      studio3DModelReady = true;
      restore3DSurfaceDecals();
      studioRefreshAllUVOverlays();
      const camPos = vayCfg.cameraPos || [3, 2, 5];
      const camTgt = vayCfg.cameraTarget || [0, 0, 0];
      camera3D.position.set(...camPos.map(v => v * 0.65));
      if (controls3D) controls3D.target.set(...camTgt.map(v => v * 0.65));
      update3DModelColors();
      buildStudioComponentPanel();
      if (controls3D) controls3D.update();
      if (typeof onStudio3DShoeRootReady === 'function') onStudio3DShoeRootReady();
      refreshStudioAngleGallery();
    };

    const startConfiguredLoad = () => loader.load(vayCfg.modelPath, handleConfiguredGltf, undefined, function(err) {
      if (loadVersion !== studioModelLoadVersion) return;
      const fallbackPath = vayCfg._remoteModelPath || vayCfg._localModelPath;
      if (fallbackPath && vayCfg.modelPath !== fallbackPath) {
        console.warn('Studio 3D GLB primary path failed, falling back to:', fallbackPath);
        loader.load(fallbackPath, handleConfiguredGltf, undefined, function() {
          _loadStudio3DLegacy(loadVersion);
        });
        return;
      }
      console.warn('Studio 3D GLB load failed, using legacy fallback:', err);
      _loadStudio3DLegacy(loadVersion);
    });
    if (typeof whenVayelleDecodersReady === 'function') whenVayelleDecodersReady().then(startConfiguredLoad);
    else startConfiguredLoad();
  } else if (typeof THREE.GLTFLoader !== 'undefined') {
    _loadStudio3DLegacy(loadVersion);
  } else {
    buildProceduralFallbackShoe();
  }
}

// Legacy fallback: load non-Draco customizer_shoe.glb
function _loadStudio3DLegacy(loadVersion) {
  const expectedVersion = loadVersion || studioModelLoadVersion;
  studio3dMatLookup = null;
  studio3dSoleMeshes = [];
  const loader = (typeof createVayelleGLTFLoader === 'function') ? createVayelleGLTFLoader() : new THREE.GLTFLoader();
  const startLegacyLoad = () => loader.load('/static/models/customizer_shoe.glb', function(gltf) {
    if (expectedVersion !== studioModelLoadVersion) {
      gltf.scene.traverse(function(obj) { if (obj.isMesh) { if (obj.geometry) obj.geometry.dispose(); const ms = Array.isArray(obj.material) ? obj.material : [obj.material]; ms.forEach(function(m) { if (m && m.dispose) m.dispose(); }); } });
      return;
    }
    const glbModel = gltf.scene;
    glbModel.scale.set(1.4, 1.4, 1.4);
    glbModel.position.set(0, -0.25, 0);
    glbModel.traverse(function(o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    shoe3DGroup.add(glbModel);
    studio3DModelReady = true;
    buildStudioComponentPanel();
    update3DModelColors();
    if (typeof onStudio3DShoeRootReady === 'function') onStudio3DShoeRootReady();
    refreshStudioAngleGallery();
  }, undefined, function(err) {
    if (expectedVersion !== studioModelLoadVersion) return;
    console.warn('Legacy GLB load error, procedural fallback:', err);
    buildProceduralFallbackShoe();
  });
  if (typeof whenVayelleDecodersReady === 'function') whenVayelleDecodersReady().then(startLegacyLoad);
  else startLegacyLoad();
}

// studio3dMatLookup: { componentKey: [THREE.Material, ...] } when VAYELLE config loaded
var studio3dMatLookup = null;
// _studioCompColors: live tracker of current component hex values for save/restore
var _studioCompColors = {};

function getStudioSurfaceTexture(kind) {
  if (studioSurfaceTextures[kind]) return studioSurfaceTextures[kind];
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  let seed = ({ leather: 17, suede: 31, mesh: 47, canvas: 61, synthetic: 79 }[kind] || 101);
  const rand = function() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

  if (kind === 'mesh') {
    ctx.strokeStyle = 'rgba(35,35,35,.46)'; ctx.lineWidth = 1.4;
    for (let x = -size; x < size * 2; x += 9) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + size, size); ctx.stroke(); }
    for (let x = -size; x < size * 2; x += 9) { ctx.beginPath(); ctx.moveTo(x, size); ctx.lineTo(x + size, 0); ctx.stroke(); }
  } else if (kind === 'canvas') {
    for (let p = 0; p < size; p += 5) {
      ctx.strokeStyle = p % 10 ? 'rgba(35,35,35,.24)' : 'rgba(245,245,245,.30)';
      ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
    }
  } else if (kind === 'leather') {
    for (let i = 0; i < 1900; i++) {
      const r = rand() * 1.15 + 0.25;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(35,35,35,.24)' : 'rgba(245,245,245,.22)';
      ctx.beginPath(); ctx.ellipse(rand() * size, rand() * size, r * 1.7, r, rand() * 3.14, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'suede') {
    for (let i = 0; i < 3400; i++) {
      const r = rand() * 1.1 + 0.25;
      ctx.fillStyle = rand() > 0.52 ? 'rgba(28,28,28,.30)' : 'rgba(245,245,245,.22)';
      ctx.beginPath(); ctx.arc(rand() * size, rand() * size, r, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.strokeStyle = 'rgba(45,45,45,.20)'; ctx.lineWidth = 1;
    for (let x = -size; x < size * 2; x += 7) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + size * .7, size); ctx.stroke(); }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.2, 2.2);
  texture.anisotropy = renderer3D && renderer3D.capabilities ? Math.min(4, renderer3D.capabilities.getMaxAnisotropy()) : 1;
  texture.needsUpdate = true;
  studioSurfaceTextures[kind] = texture;
  return texture;
}

function applyStudio3DSoleProfile() {
  if ((activeVayelleCfg && activeVayelleCfg.supportsSoleProfile === false) || !studio3dSoleMeshes.length) return;
  const profileMap = {
    flat:     { heel: 1.00, toe: 1.00 },
    platform: { heel: 1.32, toe: 1.32 },
    chunky:   { heel: 1.44, toe: 1.38 },
    runner:   { heel: 1.24, toe: 1.10 },
    wedge:    { heel: 1.48, toe: 1.04 }
  };
  const profile = profileMap[designState.sole || 'flat'] || profileMap.flat;
  const heelDirection = activeVayelleCfg
    ? Number(activeVayelleCfg.heelDirection || activeVayelleCfg.heelDirectionX || 1)
    : 1;
  const axisZ = !!(activeVayelleCfg && activeVayelleCfg.soleAxis === 'z');

  // Compute global world-space bounds across all sole meshes so multi-part/rotated soles stay locked together!
  if (shoe3DGroup) shoe3DGroup.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let worldTopY = -Infinity;
  let worldMinY = Infinity;
  let worldMinAlong = Infinity;
  let worldMaxAlong = -Infinity;

  studio3dSoleMeshes.forEach(function(mesh) {
    const base = mesh.userData.vayelleSoleBasePositions;
    if (!base) return;
    const matW = mesh.matrixWorld;
    for (let i = 0; i < base.length; i += 3) {
      v.set(base[i], base[i + 1], base[i + 2]).applyMatrix4(matW);
      if (v.y > worldTopY) worldTopY = v.y;
      if (v.y < worldMinY) worldMinY = v.y;
      const along = axisZ ? v.z : v.x;
      if (along < worldMinAlong) worldMinAlong = along;
      if (along > worldMaxAlong) worldMaxAlong = along;
    }
  });

  if (!isFinite(worldTopY) || !isFinite(worldMinY) || !isFinite(worldMinAlong)) return;
  const span = Math.max(0.0001, worldMaxAlong - worldMinAlong);
  const soleHeight = Math.max(0.0001, worldTopY - worldMinY);
  const invMatW = new THREE.Matrix4();

  studio3dSoleMeshes.forEach(function(mesh) {
    const base = mesh.userData.vayelleSoleBasePositions;
    const attribute = mesh.geometry && mesh.geometry.attributes.position;
    if (!base || !attribute) return;
    const out = attribute.array;
    const matW = mesh.matrixWorld;
    invMatW.copy(matW).invert();
    for (let i = 0; i < base.length; i += 3) {
      // Transform base vertex to world space so vertical expansion is ALWAYS true world Y (even on rotated GLB meshes)
      v.set(base[i], base[i + 1], base[i + 2]).applyMatrix4(matW);
      const along = axisZ ? v.z : v.x;
      const lengthT = Math.max(0, Math.min(1, (along - worldMinAlong) / span));
      const heelT = heelDirection > 0 ? lengthT : 1 - lengthT;
      const thicknessFactor = profile.toe + (profile.heel - profile.toe) * heelT;
      // Only extrude the lower outsole band downward (heightT < 0.42).
      // Upper seam, midfoot rim, toe bumper & heel foxing stay 100% LOCKED to the upper — zero hollow gaps!
      const heightT = Math.max(0, Math.min(1, (v.y - worldMinY) / soleHeight));
      const bottomWeight = heightT < 0.42 ? Math.pow(1 - heightT / 0.42, 1.5) : 0;
      v.y -= soleHeight * (thicknessFactor - 1.0) * bottomWeight;
      v.applyMatrix4(invMatW);
      out[i] = v.x;
      out[i + 1] = v.y;
      out[i + 2] = v.z;
    }
    attribute.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  });
  if (typeof studio3DNeedsRender !== 'undefined') studio3DNeedsRender = true;
}

function studioAngleDirection(key, distance) {
  const heelDir = activeVayelleCfg ? Number(activeVayelleCfg.heelDirection || activeVayelleCfg.heelDirectionX || 1) : 1;
  const axisZ = !!(activeVayelleCfg && activeVayelleCfg.soleAxis === 'z');
  const cfgPos = activeVayelleCfg && activeVayelleCfg.cameraPos ? activeVayelleCfg.cameraPos : [3, 2, 5];
  const diag = new THREE.Vector3(cfgPos[0], cfgPos[1], cfgPos[2]).normalize();
  if (key === 'side') return axisZ ? new THREE.Vector3(1, 0.25, 0) : new THREE.Vector3(0, 0.25, 1);
  if (key === 'toe') return axisZ ? new THREE.Vector3(0, 0.16, -heelDir) : new THREE.Vector3(-heelDir, 0.16, 0);
  if (key === 'heel') return axisZ ? new THREE.Vector3(0, 0.16, heelDir) : new THREE.Vector3(heelDir, 0.16, 0);
  if (key === 'top') return new THREE.Vector3(0, 1, 0);
  if (key === 'outsole') return new THREE.Vector3(0, -1, 0);
  return diag;
}

function studioRenderAngleSnapshot(key, target, center, distance, snapCam) {
  const cam = snapCam || camera3D;
  const dir = studioAngleDirection(key, distance).normalize();
  cam.up.set(0, 1, 0);
  if (key === 'top') cam.up.set(0, 0, -1);
  if (key === 'outsole') cam.up.set(0, 0, 1);
  cam.position.copy(center).add(dir.multiplyScalar(distance));
  cam.lookAt(center);
  cam.aspect = target.width / target.height;
  cam.updateProjectionMatrix();

  renderer3D.setRenderTarget(target);
  renderer3D.clear(true, true, true);
  renderer3D.render(scene3D, cam);
  const pixels = new Uint8Array(target.width * target.height * 4);
  renderer3D.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixels);

  const shot = document.createElement('canvas');
  shot.width = target.width; shot.height = target.height;
  const ctx = shot.getContext('2d');
  const imageData = ctx.createImageData(target.width, target.height);
  const rowBytes = target.width * 4;
  for (let y = 0; y < target.height; y++) {
    const srcStart = (target.height - 1 - y) * rowBytes;
    imageData.data.set(pixels.subarray(srcStart, srcStart + rowBytes), y * rowBytes);
  }
  ctx.putImageData(imageData, 0, 0);
  return shot.toDataURL('image/png');
}

function refreshStudioAngleGallery() {
  if (!studioGalleryActive) return;
  if (studioAiConceptMode && typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.isAiConceptMode && VayelleCanvasEditor.isAiConceptMode()) return;
  if (studioGalleryTimer) clearTimeout(studioGalleryTimer);
  studioGalleryTimer = setTimeout(function() {
    if (!studioGalleryActive || !studio3DModelReady || !renderer3D || !shoe3DGroup || !shoe3DGroup.children.length) return;
    const stage = document.getElementById('studioAnglePlaceholder');
    const main = document.getElementById('studioAngleMain');
    if (stage) stage.textContent = 'Updating product views…';

    const width = STUDIO_ANGLE_SIZE.width, height = STUDIO_ANGLE_SIZE.height;
    if (!studioAngleRenderTarget || studioAngleRenderTarget.width !== width || studioAngleRenderTarget.height !== height) {
      if (studioAngleRenderTarget) studioAngleRenderTarget.dispose();
      studioAngleRenderTarget = new THREE.WebGLRenderTarget(width, height, { antialias: true, depthBuffer: true });
      if (studioAngleRenderTarget.texture) studioAngleRenderTarget.texture.encoding = THREE.sRGBEncoding;
    }

    const bounds = new THREE.Box3().setFromObject(shoe3DGroup);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.1);
    const distance = maxDim * 2.55;
    const snapCam = camera3D.clone();
    const prevHighlight = (typeof studioPeelPaintController !== 'undefined' && studioPeelPaintController) ? studioPeelPaintController._opts.highlightEnabled : null;
    if (typeof studioPeelPaintController !== 'undefined' && studioPeelPaintController) {
      studioPeelPaintController._opts.highlightEnabled = false;
      studioPeelPaintController._refreshHighlights();
    }

    try {
      ['side', 'toe', 'heel', 'top', 'outsole'].forEach(function(key) {
        studioAngleImages[key] = studioRenderAngleSnapshot(key, studioAngleRenderTarget, center, distance, snapCam);
      });
    } catch (error) {
      console.warn('[VAYELLE] Product angle capture failed:', error);
      if (stage) { stage.style.display = 'grid'; stage.textContent = 'Unable to create angle views in this browser. Use the Live 3D Preview instead.'; }
    } finally {
      if (typeof studioPeelPaintController !== 'undefined' && studioPeelPaintController && prevHighlight !== null) {
        studioPeelPaintController._opts.highlightEnabled = prevHighlight;
        studioPeelPaintController._refreshHighlights();
      }
      renderer3D.setRenderTarget(null);
      renderer3D.render(scene3D, camera3D);
    }

    if (studioAngleImages.side) {
      document.querySelectorAll('#studioAngleThumbs [data-angle]').forEach(function(button) {
        const image = button.querySelector('img');
        const key = button.dataset.angle;
        if (image && studioAngleImages[key]) image.src = studioAngleImages[key];
      });
      if (main) main.style.display = 'block';
      if (stage) stage.style.display = 'none';
      selectStudioAngle(studioActiveAngle, { preserveLive3DCamera: true });
      saveStudioProductPreviews();
      if (typeof studioRefreshCanvasEditorImages === 'function') studioRefreshCanvasEditorImages();
    }
  }, 140);
}

function saveStudioProductPreviews() {
  const productId = String(designState.shoe_id || '').trim();
  if (!productId) return;
  ['side', 'toe', 'heel', 'top', 'outsole'].forEach(function(view) {
    const image = studioAngleImages[view];
    if (!image) return;
    fetch('/api/products/' + encodeURIComponent(productId) + '/studio-preview', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({view: view, image: image})
    }).catch(function(error) {
      console.warn('[VAYELLE] Could not save Studio product preview:', error);
    });
  });
}

let _studioCamAnimId = null;
let _studioCamPrevDamping = null;
let _studioCamDragCancelBound = false;

function cancelStudioCameraAnimation() {
  if (_studioCamAnimId !== null) {
    cancelAnimationFrame(_studioCamAnimId);
    _studioCamAnimId = null;
    if (controls3D && _studioCamPrevDamping !== null) {
      controls3D.enableDamping = _studioCamPrevDamping;
      _studioCamPrevDamping = null;
    }
  }
}

function animateStudio3DCameraToAngle(key) {
  if (!camera3D || !shoe3DGroup) return;
  const containerEl = document.getElementById('container3D');
  const box = new THREE.Box3().setFromObject(shoe3DGroup);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.1);
  const targetDist = maxDim * 2.55;

  const targetDir = studioAngleDirection(key, targetDist).clone().normalize();
  const targetUp = new THREE.Vector3(0, 1, 0);
  if (key === 'top') targetUp.set(0, 0, -1);
  if (key === 'outsole') targetUp.set(0, 0, 1);

  if (containerEl && containerEl.clientWidth > 0 && containerEl.clientHeight > 0) {
    camera3D.aspect = containerEl.clientWidth / containerEl.clientHeight;
    camera3D.updateProjectionMatrix();
  }

  // Respect reduced-motion preference
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || typeof requestAnimationFrame !== 'function') {
    cancelStudioCameraAnimation();
    camera3D.up.copy(targetUp);
    camera3D.position.copy(center).add(targetDir.multiplyScalar(targetDist));
    camera3D.lookAt(center);
    if (controls3D) { controls3D.target.copy(center); controls3D.update(); }
    if (typeof studio3DNeedsRender !== 'undefined') studio3DNeedsRender = true;
    return;
  }

  // Cancel any prior transition and let manual user orbit immediately take over
  cancelStudioCameraAnimation();
  if (controls3D && !_studioCamDragCancelBound && typeof controls3D.addEventListener === 'function') {
    _studioCamDragCancelBound = true;
    controls3D.addEventListener('start', cancelStudioCameraAnimation);
  }

  const startTarget = controls3D ? controls3D.target.clone() : center.clone();
  const startOffset = camera3D.position.clone().sub(startTarget);
  const startDist = Math.max(0.1, startOffset.length());
  const startDir = startOffset.clone().normalize();
  const startUp = camera3D.up.clone().normalize();

  // Compute start/end spherical angles (avoid straight-through clipping)
  const startSph = new THREE.Spherical().setFromVector3(startOffset);
  const endOffset = targetDir.clone().multiplyScalar(targetDist);
  const endSph = new THREE.Spherical().setFromVector3(endOffset);

  // Take shortest azimuthal arc around the shoe
  let dTheta = endSph.theta - startSph.theta;
  while (dTheta > Math.PI) dTheta -= Math.PI * 2;
  while (dTheta < -Math.PI) dTheta += Math.PI * 2;

  const duration = 620;
  const t0 = performance.now();
  const curSph = new THREE.Spherical();
  const curOffset = new THREE.Vector3();
  const curTarget = new THREE.Vector3();
  const curUp = new THREE.Vector3();

  // Disable OrbitControls damping momentarily so it doesn't fight the camera path
  const prevDamping = controls3D ? controls3D.enableDamping : false;
  _studioCamPrevDamping = prevDamping;
  if (controls3D) controls3D.enableDamping = false;

  function step(now) {
    const raw = Math.min(1, (now - t0) / duration);
    // Ease-in-out cubic for silky studio turntable feel
    const ease = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;

    // Interpolate orbit position around shoe center
    const phi = startSph.phi + (endSph.phi - startSph.phi) * ease;
    const clampedPhi = Math.max(0.001, Math.min(Math.PI - 0.001, phi));
    curSph.set(
      startDist + (targetDist - startDist) * ease,
      clampedPhi,
      startSph.theta + dTheta * ease
    );
    curOffset.setFromSpherical(curSph);

    curTarget.lerpVectors(startTarget, center, ease);
    curUp.lerpVectors(startUp, targetUp, ease).normalize();
    if (curUp.lengthSq() < 1e-6) curUp.copy(targetUp);

    camera3D.up.copy(curUp);
    camera3D.position.copy(curTarget).add(curOffset);
    camera3D.lookAt(curTarget);
    if (controls3D) controls3D.target.copy(curTarget);
    if (typeof studio3DNeedsRender !== 'undefined') studio3DNeedsRender = true;
    if (renderer3D && scene3D) renderer3D.render(scene3D, camera3D);

    if (raw < 1) {
      _studioCamAnimId = requestAnimationFrame(step);
    } else {
      _studioCamAnimId = null;
      _studioCamPrevDamping = null;
      camera3D.up.copy(targetUp);
      camera3D.position.copy(center).add(targetDir.multiplyScalar(targetDist));
      camera3D.lookAt(center);
      if (controls3D) {
        controls3D.target.copy(center);
        controls3D.enableDamping = prevDamping;
        controls3D.update();
      }
      if (typeof studio3DNeedsRender !== 'undefined') studio3DNeedsRender = true;
    }
  }

  _studioCamAnimId = requestAnimationFrame(step);
}

function selectStudioAngle(key, opts) {
  if (!studioAngleImages[key]) return;
  studioActiveAngle = key;
  const main = document.getElementById('studioAngleMain');
  const placeholder = document.getElementById('studioAnglePlaceholder');
  if (main) { main.src = studioAngleImages[key]; main.style.display = 'block'; }
  if (placeholder) placeholder.style.display = 'none';
  if (!(opts && opts.preserveLive3DCamera) && document.getElementById('container3D').style.display !== 'none' && camera3D && shoe3DGroup) {
    animateStudio3DCameraToAngle(key);
  }
  document.querySelectorAll('#studioAngleThumbs [data-angle]').forEach(function(button) {
    const active = button.dataset.angle === key;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function switchStudioGalleryTab(tab) {
  studio2DTab = tab === 'design' ? 'design' : 'product';
  studioGalleryActive = studio2DTab === 'product';
  const gallery = document.getElementById('productAngleGallery');
  const designWrap = document.getElementById('studioDesignCanvasWrap');
  if (gallery) gallery.style.display = studioGalleryActive ? 'flex' : 'none';
  if (designWrap) designWrap.style.display = studioGalleryActive ? 'none' : 'block';
  if (studioGalleryActive) {
    const main = document.getElementById('studioAngleMain');
    const placeholder = document.getElementById('studioAnglePlaceholder');
    if (main && !studioAngleImages[studioActiveAngle]) main.style.display = 'none';
    if (placeholder && !studioAngleImages[studioActiveAngle]) { placeholder.style.display = 'grid'; placeholder.textContent = 'Preparing realistic product views…'; }
    initStudio3D();
    if (studio3DModelReady) refreshStudioAngleGallery();
  } else {
    renderShoe2D();
  }
}

const _studioGradTextures = {};
function getStudioGradientTexture(colorA, colorB) {
  const key = String(colorA) + '|' + String(colorB);
  if (_studioGradTextures[key]) return _studioGradTextures[key];
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, colorA || '#C96337');
  g.addColorStop(1, colorB || '#1D4ED8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  _studioGradTextures[key] = tex;
  return tex;
}

function update3DModelColors() {
  if (!shoe3DGroup) return;
  const c = designState.colors;

  // ── VAYELLE config path: use matLookup for precise component targeting ──
  const matKey = designState.material || 'mesh';
  const matProfiles = {
    leather:   { roughness: 0.42, metalness: 0.02, bumpScale: 0.010 },
    suede:     { roughness: 0.94, metalness: 0.00, bumpScale: 0.014 },
    mesh:      { roughness: 0.78, metalness: 0.00, bumpScale: 0.012 },
    canvas:    { roughness: 0.88, metalness: 0.00, bumpScale: 0.009 },
    synthetic: { roughness: 0.28, metalness: 0.08, bumpScale: 0.004 }
  };
  const studioMatKind = matProfiles[matKey] ? matKey : 'mesh';
  const profile = matProfiles[studioMatKind];

  if (studio3dMatLookup && Object.keys(studio3dMatLookup).length) {
    const urlP      = new URLSearchParams(window.location.search);
    const urlShoeId = designState.shoe_id || urlP.get('shoe_id') || '';
    const vayCfg    = (typeof vayelleGetConfig === 'function') ? (activeVayelleCfg || vayelleGetConfig(activeProductModelConfigId())) : null;
    if (vayCfg) {
      Object.keys(studio3dMatLookup).forEach(function(key) {
        const mats = studio3dMatLookup[key];
        if (!mats) return;
        // Try to find color: first from designState.component_colors, then legacy map
        var hex = (designState.component_colors && designState.component_colors[key]) || null;
        const componentConfig = vayCfg.components && vayCfg.components[key];
        if (!hex && !(componentConfig && componentConfig.preserveOriginal) && vayCfg.legacyMap) {
          // Find which legacy key maps to this component
          Object.keys(vayCfg.legacyMap).forEach(function(lk) {
            if (vayCfg.legacyMap[lk] === key && c[lk]) hex = c[lk];
          });
        }
        if (!hex && !(componentConfig && componentConfig.preserveOriginal) && !(designState.component_gradients && designState.component_gradients[key])) hex = componentConfig && componentConfig.default;
        if (!hex && !(designState.component_gradients && designState.component_gradients[key])) return;
        hex = hex || '#FFFFFF';
        // Track live color for save payload
        _studioCompColors[key] = hex;
        const color = new THREE.Color(hex);
        const isSole = key.toLowerCase() === 'sole';
        const isHardware = /(rings|hook|hardware|eyelet)/i.test(key);
        const isStitch = /stitch/i.test(key);

function applyStudioVertexGradient(obj, colorA, colorB) {
  if (!obj || !obj.geometry || !obj.geometry.attributes || !obj.geometry.attributes.position) return;
  if (!obj.userData._vayelleGradGeomCloned) {
    obj.geometry = obj.geometry.clone();
    obj.userData._vayelleGradGeomCloned = true;
  }
  const geom = obj.geometry;
  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  const pos = geom.attributes.position;
  const sx = bb ? (bb.max.x - bb.min.x) : 0;
  const sz = bb ? (bb.max.z - bb.min.z) : 0;
  const sy = bb ? (bb.max.y - bb.min.y) : 0;
  // Use whichever horizontal axis spans more (X or Z), or Y if vertical
  const useAxis = (sx >= sz && sx >= 1e-4) ? 'x' : (sz >= 1e-4 ? 'z' : 'y');
  const minV = bb ? bb.min[useAxis] : 0;
  const span = Math.max(1e-4, bb ? (bb.max[useAxis] - bb.min[useAxis]) : 1);
  const cA = new THREE.Color(colorA || '#C96337').convertSRGBToLinear();
  const cB = new THREE.Color(colorB || '#1D4ED8').convertSRGBToLinear();
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const val = useAxis === 'x' ? pos.getX(i) : (useAxis === 'z' ? pos.getZ(i) : pos.getY(i));
    const t = Math.max(0, Math.min(1, (val - minV) / span));
    arr[i * 3] = cA.r + (cB.r - cA.r) * t;
    arr[i * 3 + 1] = cA.g + (cB.g - cA.g) * t;
    arr[i * 3 + 2] = cA.b + (cB.b - cA.b) * t;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  geom.attributes.color.needsUpdate = true;
}

        mats.forEach(function(m) {
          if (!m) return;
          if (!(m.userData && m.userData._vayelleHasPaintedTex)) {
            const gradSpec = designState.component_gradients && designState.component_gradients[key];
            if (gradSpec && gradSpec.colorA && gradSpec.colorB) {
              if (!m.userData._vayelleOrigMapSaved) { m.userData._vayelleOrigMap = m.map || null; m.userData._vayelleOrigMapSaved = true; }
              if (shoe3DGroup) {
                shoe3DGroup.traverse(function(obj) {
                  if (!obj.isMesh || !obj.geometry) return;
                  const mats2 = Array.isArray(obj.material) ? obj.material : [obj.material];
                  if (mats2.indexOf(m) !== -1) applyStudioVertexGradient(obj, gradSpec.colorA, gradSpec.colorB);
                });
              }
              if (isSole) m.map = null;
              else if (m.userData._vayelleOrigMap !== undefined) m.map = m.userData._vayelleOrigMap;
              m.vertexColors = true;
              if (m.color) m.color.setHex(0xFFFFFF);
              if (typeof studio3DNeedsRender !== 'undefined') studio3DNeedsRender = true;
            } else {
              if (!m.userData._vayelleOrigMapSaved) { m.userData._vayelleOrigMap = m.map || null; m.userData._vayelleOrigMapSaved = true; }
              if (isSole) m.map = null;
              else if (m.userData._vayelleOrigMap !== undefined) m.map = m.userData._vayelleOrigMap;
              m.vertexColors = false;
              if (m.color) m.color.set(color).convertSRGBToLinear();
            }
          } else if (m.userData && m.userData._vayellePaintImgEl && m.map && m.map.image && typeof m.map.image.getContext === 'function') {
            // Re-composite updated base color underneath the painted UV strokes in linear space so colors never reset to white
            const pCanvas = m.map.image;
            const pCtx = pCanvas.getContext('2d');
            pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
            if (!isSole && m.userData._vayelleOrigMap && m.userData._vayelleOrigMap.image) {
              try { pCtx.drawImage(m.userData._vayelleOrigMap.image, 0, 0, pCanvas.width, pCanvas.height); } catch (e) {}
              _studioApplyLinearTintHex(pCtx, pCanvas.width, pCanvas.height, hex);
            } else {
              pCtx.fillStyle = hex;
              pCtx.fillRect(0, 0, pCanvas.width, pCanvas.height);
            }
            pCtx.drawImage(m.userData._vayellePaintImgEl, 0, 0, pCanvas.width, pCanvas.height);
            m.map.needsUpdate = true;
            if (m.color) m.color.setHex(0xFFFFFF);
            if (typeof studio3DNeedsRender !== 'undefined') studio3DNeedsRender = true;
          }
          if (typeof m.roughness === 'number') m.roughness = isHardware ? 0.26 : (isSole ? 0.78 : (isStitch ? 0.9 : profile.roughness));
          if (typeof m.metalness === 'number') m.metalness = isHardware ? 0.72 : (isSole || isStitch ? 0.02 : profile.metalness);
          const textureEligible = !isSole && !isHardware && !isStitch && !/(lace|insole|inside|lining|tag|patch)/i.test(key);
          if (textureEligible) {
            m.bumpMap = getStudioSurfaceTexture(studioMatKind);
            m.bumpScale = profile.bumpScale;
          }
          m.needsUpdate = true;
        });
      });
      applyStudio3DSoleProfile();
      const hasAnyGrad = designState.component_gradients && Object.keys(designState.component_gradients).length > 0;
      const hasPaintId = Boolean((designState && designState.paint_id) || new URLSearchParams(window.location.search).get('paint_id'));
      if (!hasAnyGrad && !hasPaintId && typeof studioPeelPaintController !== 'undefined' && studioPeelPaintController) {
        studioPeelPaintController.notifyBaseColorChanged();
        studioPeelPaintController.syncToModel();
      }
      refreshStudioAngleGallery();
      return;
    }
  }

  if (studioDynamicModelLoaded) {
    shoe3DGroup.traverse(function(child) {
      if (!child.isMesh || !child.material || (child.userData && child.userData.vayelleDecalOverlay)) return;
      if (!child._vayelleCloned) {
        child.material = Array.isArray(child.material)
          ? child.material.map(material => material ? material.clone() : material)
          : child.material.clone();
        child._vayelleCloned = true;
      }
      const name = (child.name || '').toLowerCase();
      const materialName = (Array.isArray(child.material)
        ? child.material.map(material => material && material.name || '').join(' ')
        : child.material.name || '').toLowerCase();
      const key = /(sole|outsole|midsole|bottom)/i.test(name + ' ' + materialName) ? 'sole' :
        /(lace|eyelet|hook|ring)/i.test(name + ' ' + materialName) ? 'laces' :
        /(toe|front|cap)/i.test(name + ' ' + materialName) ? 'toe' :
        /(heel|rear|back)/i.test(name + ' ' + materialName) ? 'heel' :
        /(logo|stripe|stitch|accent)/i.test(name + ' ' + materialName) ? 'stripe' : 'upper';
      const hex = c[key] || c.upper || '#FFFFFF';
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach(function(material) {
        if (!material || !material.color) return;
        if (!(material.userData && material.userData._vayelleHasPaintedTex)) {
          const gradSpec = designState.component_gradients && designState.component_gradients[key];
          if (gradSpec && gradSpec.colorA && gradSpec.colorB) {
            if (!material.userData._vayelleOrigMapSaved) { material.userData._vayelleOrigMap = material.map || null; material.userData._vayelleOrigMapSaved = true; }
            applyStudioVertexGradient(child, gradSpec.colorA, gradSpec.colorB);
            if (key === 'sole') material.map = null;
            else if (material.userData._vayelleOrigMap !== undefined) material.map = material.userData._vayelleOrigMap;
            material.vertexColors = true;
            material.color.setHex(0xFFFFFF);
          } else {
            if (!material.userData._vayelleOrigMapSaved) { material.userData._vayelleOrigMap = material.map || null; material.userData._vayelleOrigMapSaved = true; }
            if (key === 'sole') material.map = null;
            else if (material.userData._vayelleOrigMap !== undefined) material.map = material.userData._vayelleOrigMap;
            material.vertexColors = false;
            material.color.set(hex).convertSRGBToLinear();
          }
        } else if (material.userData && material.userData._vayellePaintImgEl && material.map && material.map.image && typeof material.map.image.getContext === 'function') {
          const pCanvas = material.map.image;
          const pCtx = pCanvas.getContext('2d');
          pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
          if (key !== 'sole' && material.userData._vayelleOrigMap && material.userData._vayelleOrigMap.image) {
            try { pCtx.drawImage(material.userData._vayelleOrigMap.image, 0, 0, pCanvas.width, pCanvas.height); } catch (e) {}
          } else {
            pCtx.fillStyle = hex;
            pCtx.fillRect(0, 0, pCanvas.width, pCanvas.height);
          }
          pCtx.drawImage(material.userData._vayellePaintImgEl, 0, 0, pCanvas.width, pCanvas.height);
          material.map.needsUpdate = true;
          material.color.setHex(0xFFFFFF);
        }
        material.roughness = key === 'sole' ? 0.72 : profile.roughness;
        material.metalness = profile.metalness;
        material.needsUpdate = true;
      });
    });
    applyStudio3DSoleProfile();
    refreshStudioAngleGallery();
    return;
  }

  // ── Legacy path: heuristic name-based coloring ──

  shoe3DGroup.traverse(function(child) {
    if (child.isMesh && child.material) {
      if (!child._vayelleCloned) { child.material = child.material.clone(); child._vayelleCloned = true; }
      const name = (child.name || '').toLowerCase();
      const matName = (child.material.name || '').toLowerCase();
      if (!(child.material.userData && child.material.userData._vayelleHasPaintedTex)) {
        if (name.includes('side') || name.includes('plane_1') || matName.includes('upper')) {
          child.material.color.setHex(hexToThree(c.upper)).convertSRGBToLinear(); child.material.roughness = profile.roughness; child.material.metalness = profile.metalness;
        } else if (name.includes('front') || matName.includes('sidedesign')) {
          child.material.color.setHex(hexToThree(c.toe)).convertSRGBToLinear(); child.material.roughness = profile.roughness;
        } else if (name.includes('back') || name.includes('middle_back') || matName.includes('bottumback')) {
          child.material.color.setHex(hexToThree(c.heel)).convertSRGBToLinear(); child.material.roughness = profile.roughness;
        } else if (name.includes('bottum') || name.includes('cube002') || matName.includes('sole')) {
          child.material.color.setHex(hexToThree(c.sole)).convertSRGBToLinear(); child.material.roughness = 0.75;
        } else if (name.includes('lace') || name.includes('ring') || name.includes('hook')) {
          child.material.color.setHex(hexToThree(c.laces)).convertSRGBToLinear(); child.material.roughness = 0.85;
        } else if (name.includes('logo') || name.includes('stitch')) {
          child.material.color.setHex(hexToThree(c.stripe)).convertSRGBToLinear();
        }
      }
      child.material.needsUpdate = true;
    }
  });
  applyStudio3DSoleProfile();
  refreshStudioAngleGallery();
}

function buildProceduralFallbackShoe() {
  const c = designState.colors;
  const upperGeo = new THREE.BoxGeometry(1.6, 0.55, 0.7);
  const upperMat = new THREE.MeshStandardMaterial({ color: hexToThree(c.upper), roughness: 0.5 });
  const upperMesh = new THREE.Mesh(upperGeo, upperMat);
  upperMesh.name = 'Sides';
  shoe3DGroup.add(upperMesh);

  const soleGeo = new THREE.BoxGeometry(1.8, 0.22, 0.75);
  const soleMat = new THREE.MeshStandardMaterial({ color: hexToThree(c.sole), roughness: 0.8 });
  const soleMesh = new THREE.Mesh(soleGeo, soleMat);
  soleMesh.name = 'Very_bottum';
  soleMesh.position.y = -0.32;
  shoe3DGroup.add(soleMesh);
  studio3DModelReady = true;
  if (typeof onStudio3DShoeRootReady === 'function') onStudio3DShoeRootReady();
  refreshStudioAngleGallery();
}

// ── Mode Switcher (2D Studio ↔ 3D Live View ↔ 2D Canvas Editor) ──────────────
function switchStudioMode(mode) {
  const c2D = document.getElementById('container2D');
  const c3D = document.getElementById('container3D');
  const cEditor = document.getElementById('canvasEditorView');
  const b2D = document.getElementById('modeBtn2D');
  const b3D = document.getElementById('modeBtn3D');
  const bCanvas = document.getElementById('modeBtnCanvasEditor');

  const visualColumn = document.getElementById('studioProductVisualColumn');
  if (mode === 'canvas') {
    c2D.style.display = 'none';
    c3D.style.display = 'none';
    if (cEditor) cEditor.style.display = 'flex';
    if (visualColumn) visualColumn.classList.remove('is-3d');
    b2D.classList.remove('active');
    b3D.classList.remove('active');
    if (bCanvas) bCanvas.classList.add('active');
    studioGalleryActive = true;
    initStudio3D();
    update3DModelColors();
    if (studio3DModelReady && (!studioAngleImages || !studioAngleImages.side)) {
      refreshStudioAngleGallery();
    }
    if (typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.open) {
      VayelleCanvasEditor.open();
    }
  } else if (mode === '3d') {
    if (cEditor) cEditor.style.display = 'none';
    if (bCanvas) bCanvas.classList.remove('active');
    // Keep the five angle thumbnails below the 3D hero.
    // if the user was on the internal Fabric artwork editor.
    if (studio2DTab !== 'product') switchStudioGalleryTab('product');
    c2D.style.display = 'flex';
    c3D.style.display = 'block';
    if(visualColumn)visualColumn.classList.add('is-3d');
    b2D.classList.remove('active');
    b3D.classList.add('active');
    studioGalleryActive = studio2DTab === 'product';
    initStudio3D();
    update3DModelColors();
    if (renderer3D && camera3D) {
      const w = c3D.clientWidth || 760, h = c3D.clientHeight || 480;
      camera3D.aspect = w / h; camera3D.updateProjectionMatrix(); renderer3D.setSize(w, h);
      updateStudio3DZoomLimits();
      if(studio3DModelReady)refreshStudioAngleGallery();
    }
  } else {
    if (cEditor) cEditor.style.display = 'none';
    if (bCanvas) bCanvas.classList.remove('active');
    c2D.style.display = 'flex'; c3D.style.display = 'none';
    if(visualColumn)visualColumn.classList.remove('is-3d');
    b3D.classList.remove('active'); b2D.classList.add('active');
    if (studioAiConceptMode && typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.isAiConceptMode && VayelleCanvasEditor.isAiConceptMode()) {
      studio2DTab = 'product';
      studioGalleryActive = true;
      const gallery = document.getElementById('productAngleGallery');
      const designWrap = document.getElementById('studioDesignCanvasWrap');
      if (gallery) gallery.style.display = 'flex';
      if (designWrap) designWrap.style.display = 'none';
      if (VayelleCanvasEditor.syncProductView) VayelleCanvasEditor.syncProductView();
    } else {
      switchStudioGalleryTab('product');
    }
  }
}

// ── Product detail card: selected product, palette-safe swatches and cart action ──
function activeProductModelConfigId() {
  const product = CATALOG_SHOES.find(item => String(item._id) === String(designState.shoe_id));
  if (product) return product.model_config_id || product.shoe_id || '';
  return (SERVER_SHOE && (SERVER_SHOE.model_config_id || SERVER_SHOE.shoe_id)) ||
    _initUrlP.get('model_config_id') || designState.shoe_id || '';
}
function renderStudioSummarySwatches() {
  const mount=document.getElementById('studioSummarySwatches'); if(!mount) return;
  const choices=allowedPalette.length ? allowedPalette : ['#171717','#F5F3EE','#B84E31','#365D89'];
  mount.innerHTML='';
  choices.forEach((hex,index)=>{
    const button=document.createElement('button');button.type='button';button.className='product-summary-swatch';
    button.style.background=hex;button.title='Use '+hex+' on the upper';button.setAttribute('aria-label','Use '+hex+' on the upper');
    button.setAttribute('aria-pressed',String(String(designState.colors.upper).toUpperCase()===hex));
    button.addEventListener('click',()=>setPartColor('upper',hex));mount.appendChild(button);
  });
}
function syncStudioWorkspaceProductHeader(name,price) {
  const title=document.getElementById('studioWorkspaceShoeName');if(title)title.textContent=name;
  const amount=document.getElementById('studioWorkspaceShoePrice');if(amount)amount.textContent=price;
}
function refreshStudioProductSummary() {
  const product=CATALOG_SHOES.find(item=>String(item._id)===String(designState.shoe_id)) || SERVER_SHOE || {};
  const name=(studioAiConceptMode && SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.title) ? SERVER_AI_CONCEPT.title : (product.shoe_name || product.name || designState.shoe_name || 'Your VAYELLE Shoe');
  const title=document.getElementById('studioSummaryShoeName');if(title)title.textContent=name;
  const desc=document.getElementById('studioSummaryDescription');
  if(desc)desc.textContent=(studioAiConceptMode && SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.subtitle) ? SERVER_AI_CONCEPT.subtitle : (product.description || 'A considered VAYELLE silhouette, made personal with your colours, materials and design details.');
  const catEl=document.getElementById('studioSummaryCategory');
  if(catEl)catEl.textContent=product.category || 'Sneakers';
  const genEl=document.getElementById('studioSummaryGender');
  if(genEl)genEl.textContent=product.gender || 'Unisex';
  const price=document.getElementById('studioSummaryPrice');
  const _estSummary = Math.max(1000, Number(designState.base_price||product.base_price||2500) + Number(designState.material_cost||0) + Number(designState.sole_cost||0) + ((Array.isArray(designState.decos) ? designState.decos.length : 0) * 150));
  const _formattedSummary = '৳'+_estSummary.toLocaleString('en-BD');
  if(price && !price.dataset.liveCalculated){price.textContent=_formattedSummary;}
  syncStudioWorkspaceProductHeader(name, price ? price.textContent : _formattedSummary);
  const button=document.getElementById('studioAddToBagBtn');if(button)button.disabled=false;
  renderStudioSummarySwatches();
}
async function addStudioToBag() {
  const status=document.getElementById('studioSummaryStatus');
  const button=document.getElementById('studioAddToBagBtn');
  const size=document.getElementById('studioSummarySize');
  const quantity=document.getElementById('studioSummaryQty');
  const euSize=size?size.value:'';
  if(!euSize){if(status){status.textContent='Please select your EU shoe size above before adding to cart.';status.style.display='block';status.style.background='#fff3df';status.style.color='#8a4b08';}if(size){size.style.borderColor='#dc2626';size.focus();size.addEventListener('change',function(){size.style.borderColor='';},{once:true});}return;}
  const qty=Math.max(1,Math.min(10,parseInt(quantity&&quantity.value,10)||1));
  if(quantity)quantity.value=String(qty);
  const btnLabel = button ? button.querySelector('.vy-btn-label') : null;
  const setBtnLabel = (txt) => { if (btnLabel) btnLabel.textContent = txt; else if (button) button.textContent = txt; };
  const getBtnLabel = () => btnLabel ? btnLabel.textContent : (button ? button.textContent : '');
  if(button){button.disabled=true;setBtnLabel('ADDING…');}
  try {
    const product=CATALOG_SHOES.find(item=>String(item._id)===String(designState.shoe_id)) || SERVER_SHOE || {};
    const componentColors=Object.assign({},designState.component_colors||_studioCompColors||{});
    const payload={
      shoe_id:designState.shoe_id,
      shoe_name:designState.shoe_name,
      image_url:(studioAiConceptMode && SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.image_url) ? SERVER_AI_CONCEPT.image_url : (product.image_url||''),
      category:product.category||'Sneakers',
      gender:product.gender||'Unisex',
      base_price:Number(designState.base_price||product.base_price||2500),
      material:designState.material||'mesh',sole:designState.sole||'flat',
      shoe_size_eu:euSize,quantity:qty,
      design_name:(document.getElementById('designName')&&document.getElementById('designName').value)||((studioAiConceptMode && SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.title) ? SERVER_AI_CONCEPT.title : ('Custom '+designState.shoe_name)),
      component_colors:componentColors,
      decos:designState.decos||[],
      design_state:{colors:designState.colors,component_colors:componentColors,material:designState.material,sole:designState.sole,model_config_id:(typeof activeProductModelConfigId==='function'?activeProductModelConfigId():''),decos:designState.decos||[],fabric_json:(typeof canvas!=='undefined'&&canvas&&typeof canvas.toJSON==='function')?canvas.toJSON(STUDIO_FABRIC_EXPORT_PROPS):{}}
    };
    const response=await fetch('/cart/add',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const result=await response.json();
    if(!response.ok||!result.success) throw new Error(result.error||'Could not add this design to your cart.');
    if(status){status.textContent=result.message+' · '+result.cart_item.quantity+' pair(s), EU '+result.cart_item.size_eu+'.';status.style.display='block';status.style.background='#e8f5ed';status.style.color='#17633a';}
    const c3d = document.getElementById('container3D');
    const c3dVisible = !!(c3d && c3d.offsetParent !== null && c3d.style.display !== 'none');
    const stageImg = document.querySelector('#productAngleStage img');
    const flySource = c3dVisible ? c3d : (stageImg || document.getElementById('productAngleStage') || button);
    let flyImg = '';
    if (c3dVisible && typeof renderer3D !== 'undefined' && renderer3D && renderer3D.domElement && typeof renderer3D.domElement.toDataURL === 'function') {
      try { flyImg = renderer3D.domElement.toDataURL('image/png'); } catch (e) { flyImg = ''; }
    }
    if (!flyImg && stageImg && stageImg.src) flyImg = stageImg.src;
    if (!flyImg) flyImg = payload.image_url || (result.cart_item && result.cart_item.image_url) || '';
    if (typeof window.vyFlyShoeToBag === 'function') {
      window.vyFlyShoeToBag({ imageUrl: flyImg, sourceEl: flySource, quantity: qty, shoeName: designState.shoe_name, redirectUrl: result.redirect || '/checkout' });
    }
    if (button) {
      setBtnLabel('✓ Added to Bag');
      setTimeout(() => { if (button) setBtnLabel('Add to Cart →'); }, 1800);
    }
  } catch(error) {
    if(status){status.textContent=error.message||'Could not add to cart. Please try again.';status.style.display='block';status.style.background='#fff0ef';status.style.color='#a22d27';}
  } finally {
    if(button){button.disabled=false;if(getBtnLabel()==='ADDING…')setBtnLabel('Add to Cart →');}
  }
}

// ── State Synchronization & Updating ─────────────────────────────────────────
let _studioViewerTransferBusy = false;

function buildViewerTransferPayload(effectiveDesignId) {
  if (typeof reconcilePhysical3DDecosFromEngine === 'function' && typeof studio3DDecos !== 'undefined' && studio3DDecos && typeof studio3DDecos.getInstances === 'function' && is3DInitialized) {
    try { reconcilePhysical3DDecosFromEngine(); } catch (e) {}
  }
  const c = designState.colors || {};
  const shoeId = designState.shoe_id || '';
  const productConfigId = activeProductModelConfigId();
  const strengthEl = document.getElementById('aiConceptTintStrength');
  const activePaintId = (designState && designState.paint_id) || new URLSearchParams(window.location.search).get('paint_id') || '';
  return {
    shoe_id: shoeId,
    model_config_id: productConfigId || shoeId,
    design_id: effectiveDesignId || activeDesignId || '',
    concept_id: (SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.id) ? SERVER_AI_CONCEPT.id : '',
    tint_strength: (SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.id && strengthEl && Number(strengthEl.value) > 0) ? String(strengthEl.value) : '',
    palette: Array.isArray(allowedPalette) ? allowedPalette.slice() : [],
    colors: {
      upper: c.upper || '',
      sole: c.sole || '',
      toe: c.toe || '',
      heel: c.heel || '',
      laces: c.laces || '',
      stripe: c.stripe || '',
    },
    component_colors: designState.component_colors ? Object.assign({}, designState.component_colors) : {},
    component_gradients: designState.component_gradients ? Object.assign({}, designState.component_gradients) : {},
    material: designState.material || 'mesh',
    sole_style: designState.sole || 'flat',
    decos: Array.isArray(designState.decos) ? designState.decos.slice() : [],
    layers: Array.isArray(designState.layers) ? designState.layers.slice() : [],
    peel_off: designState.peel_off ? Object.assign({}, designState.peel_off) : {},
    paint_art: designState.paint_art ? Object.assign({}, designState.paint_art) : {},
    paint_id: activePaintId,
    workspace: PEEL_OFF_WORKSPACE ? 'peel_off' : '',
    tab: PEEL_OFF_WORKSPACE ? 'peel_paint' : '',
    mode: 'simple',
  };
}

async function openFull3DViewWithTransfer(evt, linkEl) {
  if (!evt || evt.defaultPrevented) return;
  if (evt.metaKey || evt.ctrlKey || evt.shiftKey || evt.altKey || evt.button === 1) return;
  evt.preventDefault();
  if (_studioViewerTransferBusy) return;
  _studioViewerTransferBusy = true;

  const fallbackHref = (linkEl && linkEl.href) ? linkEl.href : '/viewer?mode=simple';
  const effectiveDesignId = activeDesignId || '';
  const payload = buildViewerTransferPayload(effectiveDesignId);

  try {
    if (typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.saveDraft === 'function') {
      VayelleDecoSync.saveDraft(payload.shoe_id, effectiveDesignId, payload.decos);
    }
    if (typeof VayellePeelPaint !== 'undefined' && typeof VayellePeelPaint.saveDraft === 'function') {
      VayellePeelPaint.saveDraft(payload.shoe_id, effectiveDesignId, {
        peel_off: payload.peel_off,
        paint_art: payload.paint_art,
      });
    }
  } catch (e) {}

  try {
    const resp = await fetch('/api/viewer/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (resp.ok) {
      const data = await resp.json();
      if (data && data.success && data.viewer_url) {
        window.location.href = data.viewer_url;
        return;
      }
    }
  } catch (err) {
    console.warn('[VAYELLE Studio] POST viewer transfer failed, falling back to draft URL:', err);
  } finally {
    _studioViewerTransferBusy = false;
  }

  const sep = fallbackHref.indexOf('?') === -1 ? '?' : '&';
  window.location.href = fallbackHref + (fallbackHref.indexOf('draft=') === -1 ? (sep + 'draft=1') : '');
}

function persistStudioLiveColorState() {
  try {
    const ds = (typeof designState !== 'undefined' && designState) ? designState : {};
    const shoeId = String(ds.shoe_id || (typeof SERVER_SHOE !== 'undefined' && SERVER_SHOE && (SERVER_SHOE._id || SERVER_SHOE.shoe_id)) || '').trim();
    if (!shoeId) return;
    const cfgId = (typeof activeProductModelConfigId === 'function' ? activeProductModelConfigId() : '') || (typeof activeVayelleCfg !== 'undefined' && activeVayelleCfg && (activeVayelleCfg.configId || activeVayelleCfg.id)) || shoeId;
    const mergedComp = Object.assign(
      {},
      (typeof _studioCompColors !== 'undefined' && _studioCompColors) ? _studioCompColors : {},
      (ds.component_colors && typeof ds.component_colors === 'object') ? ds.component_colors : {}
    );
    const snap = {
      shoe_id: shoeId,
      model_config_id: String(cfgId || shoeId),
      design_id: (typeof activeDesignId !== 'undefined' && activeDesignId) ? String(activeDesignId) : '',
      colors: (ds.colors && typeof ds.colors === 'object') ? Object.assign({}, ds.colors) : {},
      component_colors: mergedComp,
      component_gradients: (ds.component_gradients && typeof ds.component_gradients === 'object') ? Object.assign({}, ds.component_gradients) : {},
      material: ds.material || 'mesh',
      sole: ds.sole || 'flat',
      updated_at: Date.now()
    };
    const json = JSON.stringify(snap);
    try { localStorage.setItem('vayelle_live_color_state_' + shoeId, json); } catch (e) {}
    try { localStorage.setItem('vayelle_live_color_state_latest', json); } catch (e) {}
    try {
      sessionStorage.setItem('vayelle_studio_to_paint_colors', JSON.stringify({
        shoe_id: shoeId,
        model_config_id: String(cfgId || shoeId),
        colors: Object.assign({}, snap.colors, mergedComp),
        gradients: snap.component_gradients,
        material: snap.material,
        sole: snap.sole
      }));
    } catch (e) {}
  } catch (e) {}
}

function loadStudioLiveColorState(shoeId, cfgId) {
  try {
    const sid = String(shoeId || '').trim();
    const cid = String(cfgId || '').trim();
    let parsed = null;
    if (sid) {
      const raw = localStorage.getItem('vayelle_live_color_state_' + sid);
      if (raw) parsed = JSON.parse(raw);
    }
    if (!parsed) {
      const rawLatest = localStorage.getItem('vayelle_live_color_state_latest');
      if (rawLatest) {
        const cand = JSON.parse(rawLatest);
        if (cand && (String(cand.shoe_id) === sid || (cid && String(cand.model_config_id) === cid))) {
          parsed = cand;
        }
      }
    }
    return (parsed && typeof parsed === 'object') ? parsed : null;
  } catch (e) { return null; }
}

function update3DLink(designId) {
  if (designId !== undefined && designId !== null && designId !== '') {
    activeDesignId = String(designId);
  }
  const effectiveDesignId = designId || activeDesignId || '';
  const btn = document.getElementById('view3dBtn');
  const aiFullBtn = document.getElementById('studioAiFull3dLink');
  const colorBtn = document.getElementById('viewColorStudioBtn');
  const bottomColorBtn = document.getElementById('vyBottomColorLink');
  const c = designState.colors;
  const shoeId = designState.shoe_id || '';

  if (btn || aiFullBtn) {
    const q = new URLSearchParams();
    if (shoeId) q.set('shoe_id', shoeId);
    const productConfigId = activeProductModelConfigId();
    if (productConfigId) q.set('model_config_id', productConfigId);
    if (SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.id) {
      q.set('concept_id', SERVER_AI_CONCEPT.id);
      const strengthEl = document.getElementById('aiConceptTintStrength');
      if (strengthEl && Number(strengthEl.value) > 0) {
        q.set('tint_strength', String(strengthEl.value));
      }
    }
    if (effectiveDesignId) q.set('design_id', effectiveDesignId);
    q.set('material', designState.material || 'mesh');
    q.set('sole_style', designState.sole || 'flat');
    if (PEEL_OFF_WORKSPACE) {
      q.set('workspace', 'peel_off');
      q.set('tab', 'peel_paint');
    }
    const activePaintId = (designState && designState.paint_id) || new URLSearchParams(window.location.search).get('paint_id') || '';
    if (activePaintId) q.set('paint_id', activePaintId);
    q.set('mode', 'simple');
    const viewerHref = '/viewer?' + q.toString();
    if (btn) {
      btn.href = viewerHref;
      if (!btn.dataset.transferBound) {
        btn.dataset.transferBound = '1';
        btn.addEventListener('click', function(evt) { openFull3DViewWithTransfer(evt, btn); });
      }
    }
    if (aiFullBtn) {
      aiFullBtn.href = viewerHref;
      if (!aiFullBtn.dataset.transferBound) {
        aiFullBtn.dataset.transferBound = '1';
        aiFullBtn.addEventListener('click', function(evt) { openFull3DViewWithTransfer(evt, aiFullBtn); });
      }
    }
  }

  if (colorBtn || bottomColorBtn) {
    const upperHex = (c.upper || '#E55B3C').replace('#', '');
    const shoeName = SERVER_SHOE ? (SERVER_SHOE.shoe_name || SERVER_SHOE.name || '') : '';
    const colorHref = `/colors?shoe_id=${encodeURIComponent(shoeId)}&shoe_name=${encodeURIComponent(shoeName)}&hex=${encodeURIComponent(upperHex)}`;
    if (colorBtn) colorBtn.href = colorHref;
    if (bottomColorBtn) bottomColorBtn.href = colorHref;
  }
}

function studioUpdateDesign() {
  designState.colors = {
    upper: document.getElementById('col-upper').value,
    toe: document.getElementById('col-toe').value,
    heel: document.getElementById('col-heel').value,
    sole: document.getElementById('col-sole').value,
    laces: document.getElementById('col-laces').value,
    stripe: document.getElementById('col-stripe').value,
  };

  // Sync legacy color edits into component_colors when a VAYELLE config is active
  if (designState.component_colors && typeof vayelleGetConfig === 'function') {
    const urlP = new URLSearchParams(window.location.search);
    const vayCfg = activeVayelleCfg || vayelleGetConfig(activeProductModelConfigId());
    if (vayCfg && vayCfg.legacyMap) {
      Object.keys(vayCfg.legacyMap).forEach(function(lk) {
        const ck = vayCfg.legacyMap[lk];
        if (ck && designState.colors[lk]) designState.component_colors[ck] = designState.colors[lk];
      });
    }
  }

  // Immediate visual feedback across 2D & 3D
  renderShoe2D();
  if (is3DInitialized) update3DModelColors();
  if (typeof studioSyncCanvasEditorColorsUI === 'function') studioSyncCanvasEditorColorsUI();
  if (typeof studioSyncFullColorPickers === 'function') studioSyncFullColorPickers();
  syncStudioPrimaryColorToAiConcept(designState.colors.upper);
  persistStudioLiveColorState();
  calcPrice();
  update3DLink();
  if (typeof syncStudioURLState === 'function') syncStudioURLState();
}

function studioSelectMaterial(mid, costOrBtn, maybeBtn) {
  if (activeVayelleCfg && activeVayelleCfg.supportsSurfaceMaterial === false) return;
  const opt = getStudioMaterialOption(mid);
  if (!opt || !opt.is_selectable) return;
  const btn = (costOrBtn && typeof costOrBtn === 'object' && costOrBtn.nodeType)
    ? costOrBtn
    : (maybeBtn || document.querySelector(`#materialSection .material-btn[data-mid="${opt.slug}"]`));
  document.querySelectorAll('#materialSection .material-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  designState.material = opt.slug;
  designState.material_cost = Number(opt.extra_cost || 0);
  renderShoe2D();
  if (is3DInitialized) update3DModelColors();
  calcPrice();
  update3DLink();
  if (typeof studioSyncQuickMaterialButtons === 'function') studioSyncQuickMaterialButtons();
  if (typeof syncStudioURLState === 'function') syncStudioURLState();
}

function studioSelectSole(sid, costOrBtn, maybeBtn) {
  const opt = getStudioSoleOption(sid);
  if (!opt || !opt.is_selectable) return;
  const btn = (costOrBtn && typeof costOrBtn === 'object' && costOrBtn.nodeType)
    ? costOrBtn
    : (maybeBtn || document.querySelector(`#soleSection .material-btn[data-sid="${opt.slug}"]`));
  document.querySelectorAll('#soleSection .material-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  designState.sole = opt.slug;
  designState.sole_cost = Number(opt.extra_cost || 0);
  renderShoe2D();
  if (is3DInitialized) update3DModelColors();
  const bi = document.getElementById('budgetInput');
  if (bi && bi.value) filterMaterialsByBudget(bi.value);
  calcPrice();
  update3DLink();
  if (typeof studioSyncQuickSoleButtons === 'function') studioSyncQuickSoleButtons();
  if (typeof syncStudioURLState === 'function') syncStudioURLState();
}

function filterMaterialsByBudget(val) {
  const raw = String(val || '').trim();
  const adviceEl = document.getElementById('budgetAdvice');
  if (!raw) {
    document.querySelectorAll('#materialSection .material-btn').forEach(b => {
      const isAvail = b.dataset.available !== 'false';
      b.style.opacity = isAvail ? '1' : '0.48';
      b.style.pointerEvents = isAvail ? 'auto' : 'none';
      b.disabled = !isAvail;
    });
    if (adviceEl) adviceEl.style.display = 'none';
    return;
  }
  const maxB = parseFloat(raw);
  if (isNaN(maxB) || maxB <= 0) {
    if (adviceEl) {
      adviceEl.style.display = 'block';
      adviceEl.textContent = 'Enter a valid positive budget in BDT (৳).';
      adviceEl.style.color = '#dc2626';
    }
    return;
  }
  const baseP = designState.base_price || 2500;
  const soleP = designState.sole_cost || 0;
  const availMargin = maxB - baseP - soleP;
  let countAffordable = 0;
  const excluded = [];
  document.querySelectorAll('#materialSection .material-btn').forEach(b => {
    const isAvail = b.dataset.available !== 'false';
    if (!isAvail) {
      b.style.opacity = '0.48';
      b.style.pointerEvents = 'none';
      b.disabled = true;
      return;
    }
    const opt = getStudioMaterialOption(b.dataset.mid);
    const cost = opt ? Number(opt.extra_cost || 0) : parseFloat(b.dataset.extraCost || '0');
    const label = (opt && opt.name) || (b.textContent || '').trim().split('+')[0].trim();
    if (cost <= availMargin) {
      b.style.opacity = '1';
      b.style.pointerEvents = 'auto';
      b.disabled = false;
      countAffordable++;
    } else {
      b.style.opacity = '0.35';
      b.style.pointerEvents = 'none';
      b.disabled = true;
      excluded.push(`${label} (৳${(baseP + soleP + cost).toLocaleString()})`);
    }
  });
  if (adviceEl) {
    adviceEl.style.display = 'block';
    if (availMargin < 0) {
      adviceEl.textContent = `Budget ৳${maxB.toLocaleString()} is below base + sole (৳${(baseP + soleP).toLocaleString()}).`;
      adviceEl.style.color = '#dc2626';
    } else if (excluded.length) {
      adviceEl.textContent = `${countAffordable} materials fit ৳${maxB.toLocaleString()}. Exceeds budget: ${excluded.join(', ')}.`;
      adviceEl.style.color = 'var(--accent)';
    } else {
      adviceEl.textContent = `All ${countAffordable} materials fit within ৳${maxB.toLocaleString()}.`;
      adviceEl.style.color = '#059669';
    }
  }
}

function _escapeStudioHtml(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function requestAiMaterialSuggestions() {
  const prefEl = document.getElementById('materialPrefInput');
  const budgetEl = document.getElementById('budgetInput');
  const btn = document.getElementById('materialSuggestBtn');
  const statusEl = document.getElementById('materialAiStatus');
  const resultsEl = document.getElementById('materialAiResults');
  if (!prefEl || !statusEl || !resultsEl) return;

  const preferences = String(prefEl.value || '').trim();
  if (!preferences) {
    statusEl.style.display = 'block';
    statusEl.style.color = '#dc2626';
    statusEl.textContent = 'Please write your style, weather, or comfort preferences first.';
    resultsEl.style.display = 'none';
    resultsEl.innerHTML = '';
    prefEl.focus();
    return;
  }

  const rawBudget = budgetEl ? String(budgetEl.value || '').trim() : '';
  if (rawBudget) {
    const parsedB = parseFloat(rawBudget);
    if (isNaN(parsedB) || parsedB <= 0) {
      statusEl.style.display = 'block';
      statusEl.style.color = '#dc2626';
      statusEl.textContent = 'Enter a valid positive budget in BDT (৳) or clear the budget box.';
      return;
    }
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Asking Gemini AI…';
  }
  statusEl.style.display = 'block';
  statusEl.style.color = 'var(--text-muted)';
  statusEl.textContent = 'Analyzing your preferences, budget, and current design…';
  resultsEl.style.display = 'none';
  resultsEl.innerHTML = '';

  const product = (typeof getActiveCatalogProduct === 'function') ? getActiveCatalogProduct() : (SERVER_SHOE || {});
  const payload = {
    preferences: preferences,
    max_budget: rawBudget ? parseFloat(rawBudget) : null,
    base_price: designState.base_price || 2500,
    sole_cost: designState.sole_cost || 0,
    shoe_id: designState.shoe_id || '',
    shoe_name: designState.shoe_name || (product && product.shoe_name) || 'VAYELLE Shoe',
    category: (activeVayelleCfg && activeVayelleCfg.category) || (product && product.category) || 'Footwear',
    colors: designState.colors || {},
    component_colors: designState.component_colors || {},
    current_material: designState.material || '',
    current_sole: designState.sole || '',
    decos: Array.isArray(designState.decos) ? designState.decos : []
  };

  try {
    const resp = await fetch('/api/studio/suggest-materials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify(payload)
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data || !data.success || !Array.isArray(data.suggestions)) {
      statusEl.style.display = 'block';
      statusEl.style.color = '#dc2626';
      statusEl.textContent = (data && data.error) ? data.error : 'Could not get Gemini material suggestions. Please try again.';
      return;
    }

    statusEl.style.display = 'block';
    statusEl.style.color = '#059669';
    statusEl.textContent = data.summary || `Top ${data.suggestions.length} material match(es) via Gemini AI:`;

    resultsEl.innerHTML = data.suggestions.map(item => {
      const slug = _escapeStudioHtml(item.slug);
      const name = _escapeStudioHtml(item.name || item.slug);
      const reason = _escapeStudioHtml(item.reason || '');
      const score = Number(item.match_score) || 85;
      const total = Number(item.estimated_total || 0);
      const budgetBadge = data.budget_applied != null
        ? (item.within_budget
            ? '<span style="font-size:0.68rem;font-weight:700;color:#15803d;background:#dcfce7;padding:1px 6px;border-radius:999px;">Within Budget</span>'
            : '<span style="font-size:0.68rem;font-weight:700;color:#b45309;background:#fef3c7;padding:1px 6px;border-radius:999px;">Over Budget</span>')
        : '';
      return `<div class="ai-material-card" style="padding:8px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg,#FAFAF8);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <strong style="font-size:0.8rem;color:var(--text-heading);">${name}</strong>
          <div style="display:flex;align-items:center;gap:4px;">
            ${budgetBadge}
            <span style="font-size:0.68rem;font-weight:700;color:var(--accent);">${score}% match</span>
          </div>
        </div>
        <div style="font-size:0.73rem;color:var(--text-muted);margin:3px 0 6px;line-height:1.35;">${reason}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="font-size:0.72rem;font-weight:600;color:var(--text-heading);">Est. ৳${total.toLocaleString()}</span>
          <button type="button" class="btn btn-accent btn-sm" style="padding:3px 10px;font-size:0.72rem;" onclick="studioSelectMaterial('${slug}')">Apply</button>
        </div>
      </div>`;
    }).join('');
    resultsEl.style.display = 'flex';
  } catch (err) {
    statusEl.style.display = 'block';
    statusEl.style.color = '#dc2626';
    statusEl.textContent = 'Network error while contacting Gemini material advisor.';
    console.error(err);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '✨ Suggest Materials with AI';
    }
  }
}

function disposeStudio3DModels() {
  studioModelLoadVersion++;
  studio3DModelReady = false;
  studio3dSoleMeshes = [];
  studioAngleImages = {};
  if (typeof studio3DDecos !== 'undefined' && studio3DDecos) {
    studio3DDecos.clearAll(true);
  }
  if (typeof renderStudio3DDecoControls === 'function') renderStudio3DDecoControls(null);
  const mainAngle = document.getElementById('studioAngleMain');
  const anglePlaceholder = document.getElementById('studioAnglePlaceholder');
  if (mainAngle) { mainAngle.removeAttribute('src'); mainAngle.style.display = 'none'; }
  if (anglePlaceholder) { anglePlaceholder.style.display = 'grid'; anglePlaceholder.textContent = 'Preparing realistic product views…'; }
  document.querySelectorAll('#studioAngleThumbs img').forEach(function(img) { img.removeAttribute('src'); });
  if (!shoe3DGroup) return;
  while (shoe3DGroup.children.length > 0) {
    const child = shoe3DGroup.children[0];
    shoe3DGroup.remove(child);
    child.traverse(function(obj) {
      if (obj.isMesh) {
        if (obj.geometry) obj.geometry.dispose();
        const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
        ms.forEach(m => { if (m && m.dispose) m.dispose(); });
      }
    });
  }
  studio3dMatLookup = null;
}

window.switchStudioProduct = function(newShoeId) {
  if (!newShoeId) return;
  const oldId = designState.shoe_id || 'urban-runner';
  // Save current product session state
  sessionProductStates[oldId] = {
    colors: Object.assign({}, designState.colors),
    component_colors: designState.component_colors ? Object.assign({}, designState.component_colors) : null,
    material: designState.material,
    material_cost: designState.material_cost,
    sole: designState.sole,
    sole_cost: designState.sole_cost,
    decos: JSON.parse(JSON.stringify(designState.decos||[])),
    peel_off: Object.assign({}, designState.peel_off || {}),
    paint_art: Object.assign({}, designState.paint_art || {}),
    fabric_json: canvas.toJSON(STUDIO_FABRIC_EXPORT_PROPS)
  };
  activeDesignId = '';
  _handoffDecosParsed = [];

  const catShoe = CATALOG_SHOES.find(s => String(s._id) === String(newShoeId)) || null;
  const modelConfigId = catShoe ? (catShoe.model_config_id || catShoe.shoe_id || newShoeId) : newShoeId;
  activeVayelleCfg = resolveProductModelConfig(modelConfigId, catShoe);

  designState.shoe_id = newShoeId;
  designState.shoe_name = (catShoe && catShoe.shoe_name) || (activeVayelleCfg && activeVayelleCfg.displayName) || newShoeId;
  designState.base_price = catShoe ? parseFloat(catShoe.base_price || 2500) : 2500;
  document.getElementById('shoeTitle').textContent = designState.shoe_name;

  // Restore saved session state for newShoeId or initialize clean product defaults
  const prev = sessionProductStates[newShoeId];
  _studioCompColors = {};
  if (prev) {
    designState.colors = Object.assign({}, prev.colors);
    designState.component_colors = prev.component_colors ? Object.assign({}, prev.component_colors) : null;
    designState.material = getFirstSelectableMaterialSlug(prev.material || 'mesh');
    const prevMatOpt = getStudioMaterialOption(designState.material);
    designState.material_cost = prevMatOpt ? Number(prevMatOpt.extra_cost || 0) : 0;
    designState.sole = getFirstSelectableSoleSlug(prev.sole || 'flat');
    const prevSoleOpt = getStudioSoleOption(designState.sole);
    designState.sole_cost = prevSoleOpt ? Number(prevSoleOpt.extra_cost || 0) : 0;
    designState.decos = Array.isArray(prev.decos)?JSON.parse(JSON.stringify(prev.decos)):[];
    designState.peel_off = (prev.peel_off && typeof prev.peel_off === 'object') ? Object.assign({}, prev.peel_off) : {};
    designState.paint_art = (prev.paint_art && typeof prev.paint_art === 'object') ? Object.assign({}, prev.paint_art) : {};
    if(prev.fabric_json) canvas.loadFromJSON(prev.fabric_json,()=>{canvas.renderAll();refreshDesignLayerList();});
  } else {
    designState.colors = { upper:'#E55B3C', toe:'#FFFFFF', heel:'#FFFFFF', sole:'#1A1A1A', laces:'#FFFFFF', stripe:'#000000' };
    designState.material = getFirstSelectableMaterialSlug((activeVayelleCfg && activeVayelleCfg.defaultMaterial) || 'mesh');
    const defMatOpt = getStudioMaterialOption(designState.material);
    designState.material_cost = defMatOpt ? Number(defMatOpt.extra_cost || 0) : 0;
    designState.sole = getFirstSelectableSoleSlug('flat');
    const defSoleOpt = getStudioSoleOption(designState.sole);
    designState.sole_cost = defSoleOpt ? Number(defSoleOpt.extra_cost || 0) : 0;
    designState.decos = [];
    const _loadedPP = (typeof VayellePeelPaint !== 'undefined' && PEEL_OFF_WORKSPACE) ? VayellePeelPaint.loadDraft(newShoeId, '') : { peel_off: {}, paint_art: {} };
    designState.peel_off = Object.assign({}, _loadedPP.peel_off || {});
    designState.paint_art = Object.assign({}, _loadedPP.paint_art || {});
    canvas.clear();
    if (activeVayelleCfg && activeVayelleCfg.components) {
      designState.component_colors = {};
      Object.keys(activeVayelleCfg.components).forEach(function(k) {
        const component = activeVayelleCfg.components[k];
        if (!component.preserveOriginal) {
          designState.component_colors[k] = component.default || '#FFFFFF';
        }
      });
      if (activeVayelleCfg.legacyMap) {
        Object.keys(activeVayelleCfg.legacyMap).forEach(function(lk) {
          const ck = activeVayelleCfg.legacyMap[lk];
          if (ck && designState.component_colors[ck]) designState.colors[lk] = designState.component_colors[ck];
        });
      }
    } else {
      designState.component_colors = null;
    }
  }

  // Sync active material & sole buttons
  document.querySelectorAll('#materialSection .material-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mid === designState.material);
  });
  document.querySelectorAll('#soleSection .material-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.sid === designState.sole);
  });

  // Sync legacy inputs
  const c = designState.colors;
  ['upper','toe','heel','sole','laces','stripe'].forEach(k => {
    const el = document.getElementById('col-' + k);
    if (el && c[k]) el.value = c[k];
  });

  // Update URL without full page reload
  try {
    const u = new URL(window.location.href);
    u.searchParams.set('shoe_id', newShoeId);
    if(modelConfigId)u.searchParams.set('model_config_id',modelConfigId);
    if(allowedPalette.length)u.searchParams.set('palette',allowedPalette.join(','));
    u.searchParams.delete('design_id');
    window.history.replaceState({}, '', u.toString());
  } catch(e) {}

  buildStudioComponentPanel();
  if (typeof renderStudio3DCraftPanel === 'function') renderStudio3DCraftPanel();
  if (typeof renderStudioPeelPaintPanel === 'function') renderStudioPeelPaintPanel();
  refreshStudioProductSummary();
  if (typeof syncStudioShoeBrowserSelection === 'function') syncStudioShoeBrowserSelection(newShoeId);
  renderShoe2D();
  const bi = document.getElementById('budgetInput');
  if (bi && bi.value) filterMaterialsByBudget(bi.value);
  calcPrice();
  update3DLink();

  // Reuse the same renderer/WebGL context when switching products.
  if (is3DInitialized) {
    disposeStudio3DModels();
    if (shoe3DGroup) loadStudio3DProductModel();
  }
};

// ── Fabric.js Decorations & Text ─────────────────────────────────────────────
// Loaded strictly from MongoDB (with Cloudinary image URLs) via backend context.
const VAYELLE_DESIGN_ASSETS = [];
const STUDIO_DECO_STATUS = _studioBootstrap.deco_status || { source: 'mongodb', count: 0, error: null };
const REMOVED_DESIGN_CATEGORIES = new Set(['prints', 'embellishments']);
const UPDATED_DESIGN_ASSETS = Array.isArray(_studioBootstrap.deco_assets) ? _studioBootstrap.deco_assets : [];
(Array.isArray(UPDATED_DESIGN_ASSETS) ? UPDATED_DESIGN_ASSETS : []).filter(asset => !REMOVED_DESIGN_CATEGORIES.has(asset.category)).forEach(asset => {
  const existingIndex = VAYELLE_DESIGN_ASSETS.findIndex(existing => existing.asset_id === asset.asset_id);
  if (existingIndex >= 0) VAYELLE_DESIGN_ASSETS[existingIndex] = asset;
  else VAYELLE_DESIGN_ASSETS.push(asset);
});
let activeDesignCategory = 'floral';
let selectedDesignAsset = null;
let studioSelected3DPlacementId = null;
let studio3DPlacementDrag = null;
let studio3DPointerMoved = false;
function studioCurrentFootwearFamily() {
  const activeProduct = (typeof getActiveCatalogProduct === 'function') ? getActiveCatalogProduct() : (SERVER_SHOE || {});
  const cfgCategory = String(activeVayelleCfg && activeVayelleCfg.category || '').toLowerCase();
  const shoeCategory = String(activeProduct && (activeProduct.category || activeProduct.shoe_type || activeProduct.type) || '').toLowerCase();
  const modelId = String((activeVayelleCfg && (activeVayelleCfg.id || activeVayelleCfg.modelConfigId)) || (activeProduct && (activeProduct.model_config_id || activeProduct.shoe_id)) || '').toLowerCase();
  const raw = [cfgCategory, shoeCategory, modelId].join(' ');
  if (/sneaker|runner|athletic|sport|canvas/.test(raw)) return 'sneaker';
  if (/sandal|slide|kolhapuri|mule/.test(raw)) return 'sandal';
  if (/heel|pump|stiletto|wedge/.test(raw)) return 'heel';
  if (/flat|ballet|loafer/.test(raw)) return 'flat';
  return '';
}
function studioAssetSupportsCurrentProduct(asset) {
  if (typeof studioAiConceptMode !== 'undefined' && studioAiConceptMode) return true;
  const families = asset && (asset.compatible_families || asset.supported_families);
  if (!Array.isArray(families) || !families.length || families.includes('*')) return true;
  const family = studioCurrentFootwearFamily();
  if (!family) return true;
  return families.includes(family);
}
function renderDesignCategoryButtons() {
  const row = document.getElementById('designCategoryButtons');
  if (!row) return;
  const productAssets = VAYELLE_DESIGN_ASSETS.filter(studioAssetSupportsCurrentProduct);
  const availableCategories = [...new Set(productAssets.map(asset => asset.category).filter(Boolean))];
  const preferredOrder = ['floral', 'embroidery', 'textile-patterns', 'pearls', 'stones', 'zardouzi', 'metalwork', 'trims', 'surface-finishes', 'logos'];
  const categories = [
    ...preferredOrder.filter(category => availableCategories.includes(category)),
    ...availableCategories.filter(category => !preferredOrder.includes(category))
  ];
  const labels = { floral: 'Patches & Embroidery', embroidery: 'Embroidery', 'textile-patterns': 'Textile & Prints', pearls: 'Pearls & Beads', stones: 'Crystals & Stones', zardouzi: 'Zardozi', metalwork: 'Gold & Metalwork', trims: 'Bows & Trims', 'surface-finishes': 'Glitter & Surface Finishes', logos: 'Logo', embellishments: 'Embellishments' };
  row.innerHTML = '';
  categories.forEach(category => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'design-category-btn';
    button.dataset.cat = category;
    button.textContent = labels[category] || category.charAt(0).toUpperCase() + category.slice(1);
    button.addEventListener('click', () => filterDesignAssets(category));
    row.appendChild(button);
  });
  activeDesignCategory = categories.includes(activeDesignCategory) ? activeDesignCategory : (categories[0] || '');
  filterDesignAssets(activeDesignCategory);
}
function filterDesignAssets(category) {
  activeDesignCategory = category || 'floral';
  document.querySelectorAll('#designCategoryButtons .design-category-btn').forEach(b => b.classList.toggle('active', b.dataset.cat === activeDesignCategory));
  const grid = document.getElementById('designAssetsGrid'); if (!grid) return;
  grid.innerHTML = '';
  if (!VAYELLE_DESIGN_ASSETS.length) {
    const notice = document.createElement('div');
    notice.style.cssText = 'grid-column:1/-1;padding:12px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:0.78rem;line-height:1.45;';
    notice.textContent = (STUDIO_DECO_STATUS && STUDIO_DECO_STATUS.error) ? STUDIO_DECO_STATUS.error : 'Decorations are currently unavailable from the shared database.';
    grid.appendChild(notice);
    refreshDesignLayerList();
    return;
  }
  VAYELLE_DESIGN_ASSETS.filter(a => a.category === activeDesignCategory && studioAssetSupportsCurrentProduct(a)).forEach(asset => {
    const card = document.createElement('button'); card.type='button'; card.className='design-asset-card'; card.title='Add '+asset.asset_name;
    card.innerHTML = '<img src="'+asset.image_path+'" alt="'+asset.asset_name+'" loading="lazy"><span>'+asset.asset_name+'</span>';
    card.addEventListener('click', () => {
      selectedDesignAsset=asset;
      grid.querySelectorAll('.design-asset-card').forEach(el=>el.classList.toggle('selected',el===card));
      if (typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.isOpen && VayelleCanvasEditor.isOpen()) {
        VayelleCanvasEditor.addDecorationAsset(asset);
        setDesignPlacementHint('Added ' + asset.asset_name + ' onto the shoe canvas. Drag to move or resize.');
      } else {
        setDesignPlacementHint('Selected '+asset.asset_name+'. Drag this tile onto the shoe in Product View or Live 3D. The artwork is only added after a real shoe surface is hit.');
      }
    });
    card.draggable = true; card.addEventListener('dragstart', e => { selectedDesignAsset=asset;grid.querySelectorAll('.design-asset-card').forEach(el=>el.classList.toggle('selected',el===card));e.dataTransfer.setData('text/plain',asset.asset_id);e.dataTransfer.effectAllowed='copy'; });
    grid.appendChild(card);
  });
  refreshDesignLayerList();
}
function studioClearPendingDesignAsset(placedAsset){
  selectedDesignAsset=null;
  document.querySelectorAll('#designAssetsGrid .design-asset-card.selected').forEach(card=>card.classList.remove('selected'));
  const textStatus=document.getElementById('studioTextStatus');
  studioSelected3DPlacementId=null;studioClear3DSelectionVisual();if(shoe3DGroup)studioRefreshAllUVOverlays();
  if(placedAsset&&placedAsset.category==='text'&&textStatus) textStatus.textContent='Text applied and deselected. Click the text on the 3D shoe or select its layer to move and edit it.';
}
function studioCompleteAssetPlacement(asset, placementId){
  studioClearPendingDesignAsset(asset);
  if(canvas){canvas.discardActiveObject();canvas.renderAll();}
  refreshDesignLayerList();
  saveSnapshot();
}
function studioFindCanvasObjectForPlacement(placementId){
  if(!placementId||!canvas)return null;
  return canvas.getObjects().find(obj=>obj.assetPlacementId===placementId||obj.assetPlacementId===((designState.decos||[]).find(d=>d.id===placementId)||{}).source_2d_id) || null;
}
function addDesignAssetTo2D(asset, dropPoint, options={}) {
  if (!asset) return;
  fabric.Image.fromURL(asset.image_path, function(img) {
    if(!img) return;
    const placementId=options.placementId||('placement-'+Date.now()+'-'+Math.random().toString(36).slice(2,7));
    const targetCanvasWidth = Number(asset.default_canvas_width) || (asset.category === 'text' ? Math.min(160, Math.max(72, (Number(asset.textSize) || 44) * 2.2)) : 0);
    const initialScale=targetCanvasWidth>0?Math.max(.08,Math.min(1.35,targetCanvasWidth/Math.max(1,img.width||1))):1.35;
    img.set({left:dropPoint ? dropPoint.x : canvas.getWidth()/2, top:dropPoint ? dropPoint.y : canvas.getHeight()/2, originX:'center', originY:'center',
      scaleX:initialScale, scaleY:initialScale, cornerColor:'#b88b43', borderColor:'#b88b43', transparentCorners:false,
      shadow:new fabric.Shadow({color:'rgba(15,23,42,.18)',blur:asset.category==='pearls'||asset.category==='stones'?5:3,offsetX:1,offsetY:2}),
      assetId:asset.asset_id, assetPlacementId:placementId, layerName:asset.asset_name, layerHidden:false, selectable:true, evented:true,
      objectCaching:false, textContent:asset.textContent||null, textFinish:asset.textFinish||null, textFont:asset.textFont||null, textSize:asset.textSize||null, textColor:asset.textColor||null});
    img.setCoords(); canvas.add(img);
    if(options.selectAfter===true){canvas.setActiveObject(img);}else{canvas.discardActiveObject();}
    canvas.renderAll(); refreshDesignLayerList(); calcPrice(); update3DLink();
    const record=(designState.decos||[]).find(d=>d.id===placementId);
    if(record){record.source_2d_id=placementId;record.canvas_state={left:img.left,top:img.top,scaleX:img.scaleX,scaleY:img.scaleY,angle:img.angle||0};}
    const finish=()=>{
      if(options.selectAfter===true){canvas.setActiveObject(img);canvas.renderAll();studioSelected3DPlacementId=placementId;const rec=studioFindPlacementRecord(placementId);if(rec)studioApply3DSelectionVisual(rec);refreshDesignLayerList();}
      else{canvas.discardActiveObject();canvas.renderAll();studioCompleteAssetPlacement(asset,placementId);}
    };
    if(options.skipSync){finish();return;}
    studioWaitForModelReady().then(async ready=>{
      const synced=ready ? await studioSyncFabricAssetTo3D(img) : false;
      if(!synced){canvas.remove(img);canvas.discardActiveObject();canvas.renderAll();refreshDesignLayerList();calcPrice();setDesignPlacementHint('This artwork was not added because it did not land on a supported 3D shoe surface. Drag it onto the visible shoe itself.',true);}
      else finish();
    }).catch(error=>{console.error('[VAYELLE] Decoration synchronization failed:',error);canvas.remove(img);canvas.discardActiveObject();canvas.renderAll();setDesignPlacementHint('The decoration could not be attached to this shoe surface.',true);});
  }, {crossOrigin:'anonymous'});
}
function refreshDesignLayerList() {
  const list=document.getElementById('designLayerList');if(!list||!canvas)return;
  const items=canvas.getObjects().filter(o=>!o._isShoeBase&&(o.assetId||o.layerType==='physical_3d'));
  const decalRecords=(designState.decos||[]).filter(d=>d&&(d.layer_type==='uv_decal'||d.layer_type==='physical_detail'||d.layer_type==='physical_3d'));
  list.innerHTML='';
  if(!items.length&&!decalRecords.length){list.innerHTML='<span class="design-placement-hint">Choose a design asset, then place it on the product view or the Live 3D shoe.</span>';return;}
  items.forEach(obj=>{
    const isPhys3D=obj.layerType==='physical_3d'&&obj.decoRecordId;
    const row=document.createElement('div');row.className='design-layer-row';
    const select=document.createElement('button');select.textContent='Select';select.onclick=()=>{canvas.setActiveObject(obj);canvas.renderAll();if(isPhys3D&&studio3DDecos)studio3DDecos.selectById(obj.decoRecordId);};
    const name=document.createElement('span');name.className='layer-name';name.textContent=(obj.layerName||obj.itemId||obj.assetId)+(isPhys3D?' · 3D':'');
    const related=isPhys3D?decalRecords.find(d=>d.id===obj.decoRecordId):decalRecords.find(d=>d.id===obj.assetPlacementId||d.source_2d_id===obj.assetPlacementId);
    const vis=document.createElement('button');vis.textContent=obj.visible?'◉':'○';vis.title='Show or hide';vis.onclick=()=>{obj.visible=!obj.visible;obj.layerHidden=!obj.visible;if(isPhys3D){if(studio3DDecos)studio3DDecos.updateById(obj.decoRecordId,{visible:obj.visible});}else if(related)studioSetUVDecalVisibility(related.id,obj.visible);canvas.renderAll();refreshDesignLayerList();saveSnapshot();};
    const lock=document.createElement('button');lock.textContent=obj.locked?'🔒':'🔓';lock.title='Lock/unlock';lock.onclick=()=>{obj.locked=!obj.locked;obj.set({selectable:!obj.locked,evented:!obj.locked});canvas.renderAll();refreshDesignLayerList();saveSnapshot();};
    const rename=document.createElement('button');rename.textContent='✎';rename.title='Rename';rename.onclick=()=>{const value=prompt('Layer name',obj.layerName||obj.itemId||obj.assetId);if(value&&value.trim()){obj.layerName=value.trim();canvas.renderAll();refreshDesignLayerList();saveSnapshot();}};
    const remove=document.createElement('button');remove.textContent='×';remove.title='Delete layer';remove.onclick=()=>{if(isPhys3D){removePhysical3DDeco(obj.decoRecordId);return;}if(related)studioRemoveUVDecal(related.id);canvas.remove(obj);canvas.renderAll();refreshDesignLayerList();saveSnapshot();};
    row.append(select,name,vis,lock,rename,remove);list.appendChild(row);
  });
  decalRecords.filter(d=>!items.some(o=>(d.layer_type==='physical_3d'&&o.decoRecordId===d.id)||o.assetPlacementId===d.id||o.assetPlacementId===d.source_2d_id)).forEach(d=>{
    const row=document.createElement('div');row.className='design-layer-row';
    const isPhys3D=d.layer_type==='physical_3d';
    const select=document.createElement('button');select.textContent='Select';select.title='Select this applied decoration';select.onclick=()=>{if(isPhys3D){if(studio3DDecos)studio3DDecos.selectById(d.id);}else studioSelectPlacementIn2D(d.id,null);};
    const name=document.createElement('span');name.className='layer-name';name.textContent=(d.name||d.asset_name||d.item_id||d.asset_id)+(isPhys3D?' · 3D Craft':' · 3D surface');
    const vis=document.createElement('button');vis.textContent=d.visible===false?'○':'◉';vis.title='Show or hide';vis.onclick=()=>{if(isPhys3D&&studio3DDecos){studio3DDecos.updateById(d.id,{visible:d.visible===false});}else studioSetUVDecalVisibility(d.id,d.visible===false);};
    const remove=document.createElement('button');remove.textContent='×';remove.title='Delete';remove.onclick=()=>{if(isPhys3D)removePhysical3DDeco(d.id);else studioRemoveUVDecal(d.id);};
    row.append(select,name,vis,remove);list.appendChild(row);
  });
  const prop=document.getElementById('designLayerProperties');const selected=canvas.getActiveObject();
  if(prop){if(!selected||(!selected.assetId&&selected.layerType!=='physical_3d')){prop.innerHTML='Select a 2D layer to edit its position, size, rotation and opacity. 3D placements follow their mesh UV coordinates.';return;}
    const isPhysSel=selected.layerType==='physical_3d'&&selected.decoRecordId;
    const width=Math.round((selected.width||1)*(selected.scaleX||1)),height=Math.round((selected.height||1)*(selected.scaleY||1));
    const selectedTint=selected.tintColor||allowedPalette[0]||'#B88B43';
    prop.innerHTML='<strong>Selected: '+(selected.layerName||selected.itemId||selected.assetId)+'</strong><div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:6px;"><label>X <input data-prop="left" type="number" value="'+Math.round(selected.left||0)+'" style="width:100%"></label><label>Y <input data-prop="top" type="number" value="'+Math.round(selected.top||0)+'" style="width:100%"></label><label>Width <input data-prop="width" type="number" value="'+width+'" style="width:100%"></label><label>Height <input data-prop="height" type="number" value="'+height+'" style="width:100%"></label><label style="grid-column:1/-1">Rotation <input data-prop="angle" type="range" min="-180" max="180" value="'+Math.round(selected.angle||0)+'" style="width:100%"></label><label style="grid-column:1/-1">Opacity <input data-prop="opacity" type="range" min="0" max="1" step="0.05" value="'+(selected.opacity==null?1:selected.opacity)+'" style="width:100%"></label><label style="grid-column:1/-1">Artwork colour <input id="selectedLayerTint" type="color" value="'+selectedTint+'" style="width:100%;height:32px"></label></div>';
    const tintInput=prop.querySelector('#selectedLayerTint');if(tintInput)tintInput.addEventListener('input',()=>recolorSelectedDesignLayer(tintInput.value));
    prop.querySelectorAll('[data-prop]').forEach(inp=>{const apply=()=>{const key=inp.dataset.prop,val=parseFloat(inp.value);if(!Number.isFinite(val))return;if(key==='width')selected.scaleX=Math.max(4,val)/(selected.width||1);else if(key==='height')selected.scaleY=Math.max(4,val)/(selected.height||1);else selected.set(key,val);selected.setCoords();canvas.renderAll();};const syncFn=(movePos)=>{if(isPhysSel)queuePhysical3DFabricSync(selected,movePos);else queueFabricUVSync(selected);};inp.addEventListener('input',()=>{apply();syncFn(inp.dataset.prop==='left'||inp.dataset.prop==='top');});inp.addEventListener('change',()=>{apply();syncFn(inp.dataset.prop==='left'||inp.dataset.prop==='top');saveSnapshot();});});
  }
}
function duplicateSelectedDesignLayer(){
  const obj=canvas.getActiveObject();
  if(!obj||(!obj.assetId&&obj.layerType!=='physical_3d'))return;
  if(obj.layerType==='physical_3d'&&obj.itemId){
    const item=findStudio3DCraftItem(obj.itemId);
    if(item){addStudio3DCraftItem(item.id,{canvasPoint:{x:(obj.left||0)+22,y:(obj.top||0)+22}});return;}
  }
  obj.clone(clone=>{clone.set({left:(obj.left||0)+18,top:(obj.top||0)+18,assetPlacementId:'placement-'+Date.now()+'-'+Math.random().toString(36).slice(2,6)});canvas.add(clone);canvas.setActiveObject(clone);canvas.renderAll();refreshDesignLayerList();saveSnapshot();},['assetId','layerName','layerHidden','locked']);
}
function deleteSelectedDesignLayer(){const obj=canvas.getActiveObject();if(!obj)return;if(obj.layerType==='physical_3d'&&obj.decoRecordId){removePhysical3DDeco(obj.decoRecordId);return;}if(obj.assetId){const related=(designState.decos||[]).find(d=>d.id===obj.assetPlacementId||d.source_2d_id===obj.assetPlacementId);if(related)studioRemoveUVDecal(related.id);canvas.remove(obj);canvas.discardActiveObject();canvas.renderAll();refreshDesignLayerList();saveSnapshot();}}
function recolorSelectedDesignLayer(hex){
  const obj=canvas.getActiveObject();if(!obj||(!obj.assetId&&obj.layerType!=='physical_3d'))return;
  const normHex=(typeof VayelleStudioColorPicker!=='undefined'&&VayelleStudioColorPicker.normalizeHex)?(VayelleStudioColorPicker.normalizeHex(hex)||hex):hex;
  obj.filters=[];
  if(fabric.Image.filters.BlendColor)obj.filters.push(new fabric.Image.filters.BlendColor({color:normHex,mode:'tint',alpha:.82}));
  obj.applyFilters();obj.set('tintColor',normHex);canvas.renderAll();
  if(obj.layerType==='physical_3d'&&obj.decoRecordId){
    if(studio3DDecos)studio3DDecos.updateById(obj.decoRecordId,{tint:normHex});
    return;
  }
  const related=(designState.decos||[]).find(d=>d.id===obj.assetPlacementId||d.source_2d_id===obj.assetPlacementId);
  if(related){related.tint=normHex;if(related.layer_type==='physical_detail'&&shoe3DGroup){shoe3DGroup.traverse(group=>{if(group.userData&&group.userData.vayellePhysicalDetailId===related.id)group.traverse(child=>{if(child.isMesh&&child.material&&child.material.color)child.material.color.set(normHex).convertSRGBToLinear();});});}else studioRefreshAllUVOverlays();}
  refreshStudioAngleGallery();update3DLink();saveSnapshot();
}
// UV-aligned artwork system. Each selected GLB mesh receives a transparent
// overlay mesh using the source geometry's UVs; artwork is painted into a canvas
// texture at the exact Raycaster UV hit, so it follows the shoe surface.
const VAYELLE_UV_TEXTURE_SIZE = 1024;
const VAYELLE_UV_IMAGE_CACHE = {};
let studioSurfacePlacementBusy = false;
function studioLoadDesignImage(asset) {
  if (VAYELLE_UV_IMAGE_CACHE[asset.asset_id]) return Promise.resolve(VAYELLE_UV_IMAGE_CACHE[asset.asset_id]);
  return new Promise((resolve, reject) => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => { VAYELLE_UV_IMAGE_CACHE[asset.asset_id] = img; resolve(img); };
    img.onerror = reject; img.src = asset.image_path;
  });
}
function studioMeshPath(mesh) {
  const path=[]; let node=mesh;
  while(node && node !== shoe3DGroup && node.parent) {
    const parent=node.parent; path.unshift({index:parent.children.indexOf(node),name:node.name||''}); node=parent;
  }
  return path;
}
function studioResolveMeshPath(path) {
  if(!shoe3DGroup || !Array.isArray(path)) return null;
  let node=shoe3DGroup;
  for(const entry of path) {
    let next=node.children[entry.index];
    if(!next || (entry.name && next.name!==entry.name)) next=node.children.find(child=>child.name===entry.name);
    if(!next) return null; node=next;
  }
  return node && node.isMesh ? node : null;
}
function studioFindMeshByName(name) {
  let result=null; if(!shoe3DGroup) return null;
  shoe3DGroup.traverse(obj=>{if(!result && obj.isMesh && obj.name===name && !(obj.userData&&obj.userData.vayelleDecalOverlay)) result=obj;});
  return result;
}
function studioEnsureUVOverlay(mesh) {
  if(mesh.userData.vayelleUVOverlay) return mesh.userData.vayelleUVOverlay;
  const decalCanvas=document.createElement('canvas'); decalCanvas.width=VAYELLE_UV_TEXTURE_SIZE; decalCanvas.height=VAYELLE_UV_TEXTURE_SIZE;
  const decalCtx=decalCanvas.getContext('2d');
  const texture=new THREE.CanvasTexture(decalCanvas);
  // GLTFLoader uses flipY=false; matching it keeps our painted UV coordinates aligned.
  texture.flipY=false; texture.encoding=THREE.sRGBEncoding; texture.generateMipmaps=true; texture.minFilter=THREE.LinearMipmapLinearFilter; texture.magFilter=THREE.LinearFilter;
  const baseMaterial=new THREE.MeshStandardMaterial({map:texture,transparent:true,alphaTest:0.012,depthWrite:false,depthTest:true,roughness:.78,metalness:0,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const sourceMaterials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  const overlayMaterials=Array.isArray(mesh.material)?sourceMaterials.map(()=>baseMaterial):baseMaterial;
  const overlay=new THREE.Mesh(mesh.geometry,overlayMaterials);
  overlay.name='VAYELLE_UV_DECAL_OVERLAY_'+(mesh.name||'mesh');
  overlay.position.copy(mesh.position); overlay.quaternion.copy(mesh.quaternion); overlay.scale.copy(mesh.scale);
  overlay.visible=mesh.visible; overlay.renderOrder=(mesh.renderOrder||0)+2; overlay.frustumCulled=false;
  overlay.userData.vayelleDecalOverlay=true; overlay.userData.sourceMesh=mesh;
  mesh.parent.add(overlay);
  mesh.userData.vayelleUVOverlay={canvas:decalCanvas,ctx:decalCtx,texture:texture,mesh:overlay,material:baseMaterial,records:[]};
  return mesh.userData.vayelleUVOverlay;
}
function studioTintDesignImage(ctx,img,tint) {
  if(!tint) return;
  const temp=document.createElement('canvas'); temp.width=img.naturalWidth||128; temp.height=img.naturalHeight||128;
  const tctx=temp.getContext('2d'); tctx.drawImage(img,0,0,temp.width,temp.height);
  tctx.globalCompositeOperation='source-in'; tctx.fillStyle=tint; tctx.fillRect(0,0,temp.width,temp.height); tctx.globalCompositeOperation='source-over';
  ctx.drawImage(temp,-1,-1,2,2); // the transformed context scales this tint sample; original asset remains the default path.
}
async function studioRedrawUVOverlay(mesh) {
  if(!mesh || !mesh.userData.vayelleUVOverlay) return;
  const overlay=mesh.userData.vayelleUVOverlay, ctx=overlay.ctx, size=VAYELLE_UV_TEXTURE_SIZE;
  ctx.clearRect(0,0,size,size);
  const records=(designState.decos||[]).filter(d=>d.layer_type==='uv_decal' && d.visible!==false && JSON.stringify(d.mesh_path)===JSON.stringify(studioMeshPath(mesh)));
  for(const record of records) {
    const asset=VAYELLE_DESIGN_ASSETS.find(a=>a.asset_id===record.asset_id)||(record.image_data?{asset_id:record.asset_id,asset_name:record.asset_name,category:record.category,image_path:record.image_data,textContent:record.text_meta&&record.text_meta.content,textFont:record.text_meta&&record.text_meta.font,textSize:record.text_meta&&record.text_meta.size,textColor:record.text_meta&&record.text_meta.color,textFinish:record.text_meta&&record.text_meta.finish}:null); if(!asset) continue;
    try {
      const img=await studioLoadDesignImage(asset);
      const cx=Math.max(0,Math.min(1,Number(record.u)||0))*size;
      const cy=Math.max(0,Math.min(1,Number(record.v)||0))*size;
      const w=Math.max(0.025,Math.min(0.45,Number(record.width_u)||0.12))*size;
      const aspect=(img.naturalHeight||64)/(img.naturalWidth||64);
      const h=record.category==='text' ? (w*aspect) : Math.max(0.025,Math.min(0.45,Number(record.height_v)||((w/size)*aspect)))*size;
      ctx.save(); ctx.translate(cx,cy); ctx.rotate(-(Number(record.rotation)||0)*Math.PI/180);
      if (record.flip_x) ctx.scale(-1, 1);
      // A restrained ambient contact edge helps flat artwork sit into the shoe instead of floating.
      if(record.category==='trims'||['faux_fur','glitter','gold_embellishment','photo_applique','zardozi_applique','rhinestone_applique','pearl_applique','embroidered_thread','fabric_band','fabric_print','satin_bow','gemstone_applique','mirrorwork_applique'].includes(record.finish)){
        ctx.save();ctx.shadowColor='rgba(8,12,20,.28)';ctx.shadowBlur=Math.max(3,size*.004);ctx.shadowOffsetY=Math.max(1,size*.002);
        ctx.drawImage(img,-w/2,-h/2,w,h);ctx.restore();
      }
      if(record.gradient && record.gradient.color1 && record.gradient.color2) {
        const off=document.createElement('canvas'); off.width=img.naturalWidth||128; off.height=img.naturalHeight||128;
        const oc=off.getContext('2d'); oc.drawImage(img,0,0,off.width,off.height);
        oc.globalCompositeOperation='source-in';
        const grad=oc.createLinearGradient(0,0,off.width,off.height*0.15);
        grad.addColorStop(0,record.gradient.color1);
        grad.addColorStop(1,record.gradient.color2);
        oc.fillStyle=grad; oc.fillRect(0,0,off.width,off.height); oc.globalCompositeOperation='source-over';
        ctx.drawImage(off,-w/2,-h/2,w,h);
      } else if(record.tint) {
        const off=document.createElement('canvas'); off.width=img.naturalWidth||128; off.height=img.naturalHeight||128;
        const oc=off.getContext('2d'); oc.drawImage(img,0,0,off.width,off.height); oc.globalCompositeOperation='source-in'; oc.fillStyle=record.tint; oc.fillRect(0,0,off.width,off.height); oc.globalCompositeOperation='source-over';
        ctx.drawImage(off,-w/2,-h/2,w,h);
      } else ctx.drawImage(img,-w/2,-h/2,w,h);
      if(record.id===studioSelected3DPlacementId){ctx.strokeStyle='rgba(212,175,55,.95)';ctx.lineWidth=Math.max(2,size*.0025);ctx.setLineDash([size*.008,size*.005]);ctx.strokeRect(-w/2,-h/2,w,h);ctx.setLineDash([]);}
      ctx.restore();
    } catch(error) { console.warn('[VAYELLE] Could not load design asset',asset.asset_id,error); }
  }
  overlay.texture.needsUpdate=true;
  if (typeof studio3DNeedsRender !== 'undefined') studio3DNeedsRender = true;
  if (typeof renderer3D !== 'undefined' && renderer3D && scene3D && camera3D) renderer3D.render(scene3D, camera3D);
}
async function studioCreateUVDecal(mesh, asset, uv, options={}) {
  if(!mesh || !mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.uv || !uv) return null;
  if(mesh.userData && mesh.userData.vayelleDecalOverlay) return null;
  const record={
    id:options.id||('decal-'+Date.now()+'-'+Math.random().toString(36).slice(2,7)),
    asset_id:asset.asset_id,asset_name:asset.asset_name,category:asset.category,
    layer_type:'uv_decal',product_id:designState.shoe_id,mesh_name:mesh.name||'',mesh_path:studioMeshPath(mesh),
    u:Number(uv.x),v:Number(uv.y),width_u:Number(options.width_u)||0.12,height_v:Number(options.height_v)||0.12,
    rotation:Number(options.rotation)||0,flip_x:Boolean(options.flip_x),visible:options.visible!==false,tint:options.tint||null,
    source_2d_id:options.source_2d_id||null,canvas_state:options.canvas_state||null,finish:asset.finish||null,render_type:asset.render_type||'uv_decal',text_meta:asset.category==='text'?{content:asset.textContent,font:asset.textFont,size:asset.textSize,color:asset.textColor,finish:asset.textFinish}:null,license_source:asset.license_source,
    image_data:asset.image_path&&asset.image_path.indexOf('data:image/')===0?asset.image_path:null
  };
  const existing=(designState.decos||[]).findIndex(d=>d.id===record.id && d.layer_type==='uv_decal');
  if(existing>=0) designState.decos[existing]=record; else {designState.decos=designState.decos||[];designState.decos.push(record);}
  const state=studioEnsureUVOverlay(mesh); state.records=designState.decos.filter(d=>d.layer_type==='uv_decal' && JSON.stringify(d.mesh_path)===JSON.stringify(record.mesh_path));
  await studioRedrawUVOverlay(mesh);
  return record;
}
function studioRefreshAllUVOverlays() {
  if(!shoe3DGroup) return;
  const meshes=[]; shoe3DGroup.traverse(obj=>{if(obj.isMesh && !(obj.userData&&(obj.userData.vayelleDecalOverlay||obj.userData.vayellePeelOffMesh)) && !(obj.name&&obj.name.indexOf('PEEL_OFF_')===0) && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.uv) meshes.push(obj);});
  meshes.forEach(mesh=>{
    const state=mesh.userData.vayelleUVOverlay;
    const has=(designState.decos||[]).some(d=>d.layer_type==='uv_decal' && JSON.stringify(d.mesh_path)===JSON.stringify(studioMeshPath(mesh)));
    if(has) {studioEnsureUVOverlay(mesh);studioRedrawUVOverlay(mesh);}
    else if(state) {state.ctx.clearRect(0,0,VAYELLE_UV_TEXTURE_SIZE,VAYELLE_UV_TEXTURE_SIZE);state.texture.needsUpdate=true;}
  });
  studioApplyPhysicalDetailVisibility();
}
function studioFindSurfaceHitFromUV(mesh,u,v){
  if(!mesh||!mesh.geometry||!mesh.geometry.attributes||!mesh.geometry.attributes.position||!mesh.geometry.attributes.uv)return null;
  const geometry=mesh.geometry,pos=geometry.attributes.position,uv=geometry.attributes.uv,index=geometry.index;
  const target=new THREE.Vector2(Number(u),Number(v));
  const triangleCount=index?index.count/3:pos.count/3;
  for(let tri=0;tri<triangleCount;tri++){
    const ia=index?index.getX(tri*3):tri*3,ib=index?index.getX(tri*3+1):tri*3+1,ic=index?index.getX(tri*3+2):tri*3+2;
    const ua=new THREE.Vector2().fromBufferAttribute(uv,ia),ub=new THREE.Vector2().fromBufferAttribute(uv,ib),uc=new THREE.Vector2().fromBufferAttribute(uv,ic);
    const v0=ub.clone().sub(ua),v1=uc.clone().sub(ua),v2=target.clone().sub(ua);
    const d00=v0.dot(v0),d01=v0.dot(v1),d11=v1.dot(v1),d20=v2.dot(v0),d21=v2.dot(v1),denom=d00*d11-d01*d01;
    if(Math.abs(denom)<1e-12)continue;
    const b=(d11*d20-d01*d21)/denom,c=(d00*d21-d01*d20)/denom,a=1-b-c;
    if(a<-.0008||b<-.0008||c<-.0008)continue;
    const pa=new THREE.Vector3().fromBufferAttribute(pos,ia),pb=new THREE.Vector3().fromBufferAttribute(pos,ib),pc=new THREE.Vector3().fromBufferAttribute(pos,ic);
    const localPoint=pa.clone().multiplyScalar(a).add(pb.clone().multiplyScalar(b)).add(pc.clone().multiplyScalar(c));
    const localNormal=pb.clone().sub(pa).cross(pc.clone().sub(pa)).normalize();
    const worldNormal=localNormal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)).normalize();
    return {object:mesh,uv:target.clone(),point:mesh.localToWorld(localPoint.clone()),face:{normal:worldNormal}};
  }
  return null;
}
function studioMigrateLegacyStoneAndZardoziDecals(){
  if(!shoe3DGroup)return;
  shoe3DGroup.updateMatrixWorld(true);
  const legacy=(designState.decos||[]).filter(d=>d&&d.layer_type==='uv_decal'&&['stones','zardouzi','zardozi'].includes(d.category));
  legacy.forEach(record=>{
    const mesh=studioResolveMeshPath(record.mesh_path)||studioFindMeshByName(record.mesh_name);
    if(!mesh)return;
    const hit=studioFindSurfaceHitFromUV(mesh,record.u,record.v);
    if(!hit)return;
    const asset=VAYELLE_DESIGN_ASSETS.find(a=>a.asset_id===record.asset_id)||{
      asset_id:record.asset_id,asset_name:record.asset_name,category:record.category,
      physical_style:studioPhysicalStyleFor(record),default_radius:record.radius||.015,
      setting_color:record.setting_color||'#B89A60',render_type:'physical_detail',finish:record.finish
    };
    const migrated=studioCreatePhysicalDetail(mesh,hit,asset,{
      id:record.id,source_2d_id:record.source_2d_id||record.id,radius:asset.default_radius||record.radius||.015,
      tint:record.tint,setting_color:asset.setting_color||record.setting_color,visible:record.visible!==false,
      canvas_state:record.canvas_state
    });
    if(migrated){migrated.created_from_legacy_uv_decal=true;}
  });
}
function restore3DSurfaceDecals() {
  if(!shoe3DGroup) return;
  // Upgrade older saved Stone/Zardozi UV decals to the newer physical renderer when their UV can be resolved.
  studioMigrateLegacyStoneAndZardoziDecals();
  // Saved records contain stable mesh paths and UV coordinates from the same GLB configuration.
  (designState.decos||[]).filter(d=>d.layer_type==='uv_decal' && d.visible!==false && String(d.product_id)===String(designState.shoe_id)).forEach(d=>{
    const mesh=studioResolveMeshPath(d.mesh_path) || studioFindMeshByName(d.mesh_name);
    const asset=VAYELLE_DESIGN_ASSETS.find(a=>a.asset_id===d.asset_id)||(d.image_data?{asset_id:d.asset_id,asset_name:d.asset_name,category:d.category,image_path:d.image_data}:null);
    if(mesh && asset && mesh.geometry.attributes.uv) {studioEnsureUVOverlay(mesh);studioRedrawUVOverlay(mesh);}
  });
  studioRestorePhysicalDetails();
}
function studioCameraForAngle(key, rect) {
  if(!camera3D || !shoe3DGroup) return null;
  const box=new THREE.Box3().setFromObject(shoe3DGroup), center=box.getCenter(new THREE.Vector3()), size=box.getSize(new THREE.Vector3());
  const maxDim=Math.max(size.x,size.y,size.z,.1), dist=maxDim*2.55;
  const cfgPos=activeVayelleCfg&&activeVayelleCfg.cameraPos?activeVayelleCfg.cameraPos:[3,2,5];
  const diag=new THREE.Vector3(cfgPos[0],cfgPos[1],cfgPos[2]).normalize();
  const heelDir=activeVayelleCfg?Number(activeVayelleCfg.heelDirection||activeVayelleCfg.heelDirectionX||1):1;
  const axisZ=!!(activeVayelleCfg&&activeVayelleCfg.soleAxis==='z');
  let dir=diag, up=new THREE.Vector3(0,1,0);
  if(key==='side') dir=axisZ?new THREE.Vector3(1,.25,0):new THREE.Vector3(0,.25,1);
  if(key==='toe') dir=axisZ?new THREE.Vector3(0,.16,-heelDir):new THREE.Vector3(-heelDir,.16,0);
  if(key==='heel') dir=axisZ?new THREE.Vector3(0,.16,heelDir):new THREE.Vector3(heelDir,.16,0);
  if(key==='top'){dir=new THREE.Vector3(0,1,0);up.set(0,0,-1);}
  if(key==='outsole'){dir=new THREE.Vector3(0,-1,0);up.set(0,0,1);}
  const saved={position:camera3D.position.clone(),up:camera3D.up.clone(),target:controls3D?controls3D.target.clone():center.clone(),aspect:camera3D.aspect};
  camera3D.up.copy(up);camera3D.position.copy(center).add(dir.normalize().multiplyScalar(dist));camera3D.lookAt(center);
  if(rect) camera3D.aspect=rect.width/rect.height;
  camera3D.updateProjectionMatrix();
  return {center:center,saved:saved,restore:function(){camera3D.position.copy(saved.position);camera3D.up.copy(saved.up);camera3D.aspect=saved.aspect;camera3D.lookAt(saved.target);camera3D.updateProjectionMatrix();if(controls3D){controls3D.target.copy(saved.target);controls3D.update();}}};
}
function studioRaycastAt(clientX,clientY,rect,useSelectedAngle) {
  if(!studio3DModelReady || !shoe3DGroup || !camera3D) return null;
  const cameraState=useSelectedAngle?studioCameraForAngle(studioActiveAngle,rect):null;
  const ndc=new THREE.Vector2(((clientX-rect.left)/rect.width)*2-1,-((clientY-rect.top)/rect.height)*2+1);
  const ray=new THREE.Raycaster();ray.setFromCamera(ndc,camera3D);
  const hits=ray.intersectObject(shoe3DGroup,true).filter(hit=>{if(!hit.object||!hit.object.isMesh||!hit.object.visible||!hit.object.geometry||!hit.object.geometry.attributes.uv||(hit.object.userData&&hit.object.userData.vayelleDecalOverlay))return false;let node=hit.object;while(node&&node!==shoe3DGroup){if(!node.visible||(node.userData&&(node.userData.vayellePhysicalDetailId||node.userData.vayelle3DDeco||node.userData.vayelleTransientHighlight)))return false;node=node.parent;}return true;});
  let hit=null;
  for(const candidate of hits){const name=(candidate.object.name||'').toLowerCase();if(/sole|outsole|insole|lining|shadow|floor|ground/.test(name))continue;hit=candidate;break;}
  const currentCamera=cameraState;
  if(currentCamera) currentCamera.restore();
  return hit;
}
function studioRaycastForPhysical3D(clientX,clientY,rect,useSelectedAngle) {
  if(!studio3DModelReady || !shoe3DGroup || !camera3D || !rect || !rect.width || !rect.height) return null;
  const cameraState=useSelectedAngle?studioCameraForAngle(studioActiveAngle,rect):null;
  const ndc=new THREE.Vector2(((clientX-rect.left)/rect.width)*2-1,-((clientY-rect.top)/rect.height)*2+1);
  const ray=new THREE.Raycaster();ray.setFromCamera(ndc,camera3D);
  const hits=ray.intersectObject(shoe3DGroup,true).filter(hit=>{
    if(!hit.object||!hit.object.isMesh||!hit.object.visible)return false;
    let node=hit.object;
    while(node&&node!==shoe3DGroup){
      const ud=node.userData||{};
      if(ud.vayelleDecalOverlay||ud.vayellePhysicalDetailId||ud.vayelle3DDeco||ud.vayelleTransientHighlight)return false;
      node=node.parent;
    }
    return true;
  });
  let hit=hits.find(h=>!/sole|outsole|insole|lining|shadow|floor|ground/i.test(h.object.name||''))||hits[0]||null;
  if(cameraState)cameraState.restore();
  return hit;
}
function studioScreenToCanvasPoint(ndc) {return {x:Math.max(0,Math.min(canvas.getWidth(),(ndc.x+1)*.5*canvas.getWidth())),y:Math.max(0,Math.min(canvas.getHeight(),(1-ndc.y)*.5*canvas.getHeight()))};}
function studioDisposePhysicalDetail(recordId) {
  if(!shoe3DGroup) return;
  shoe3DGroup.traverse(parent=>{
    const matches=parent.children.filter(child=>child.userData && child.userData.vayellePhysicalDetailId===recordId);
    matches.forEach(group=>{parent.remove(group);group.traverse(obj=>{if(obj.geometry)obj.geometry.dispose();if(obj.material){const mats=Array.isArray(obj.material)?obj.material:[obj.material];mats.forEach(m=>m&&m.dispose&&m.dispose());}});});
  });
}
function studioStableRandom(seedText){
  let seed=2166136261;
  const value=String(seedText||'vayelle');
  for(let i=0;i<value.length;i++){seed^=value.charCodeAt(i);seed=Math.imul(seed,16777619);}
  return function(){seed+=0x6D2B79F5;let t=seed;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
function studioPhysicalStyleFor(record){
  if(record&&record.physical_style)return record.physical_style;
  const id=record&&record.asset_id;
  const styles={
    'crystal':'crystal-cluster','stone-rhinestone':'pave','stone-border':'pave-border','stone-teardrop':'teardrop-halo',
    'crystal-flower':'crystal-flower','diamond-star':'diamond-star','goldflower':'zardozi-flower',
    'zardozi-paisley':'zardozi-paisley','zardozi-bloom':'zardozi-bloom','zardozi-border':'zardozi-border',
    'zardozi-leaf':'zardozi-leaf','crest':'zardozi-crest'
  };
  return styles[id]||'';
}
function studioIsPhysicalDetailAsset(asset){
  if(!asset)return false;
  // Reference-derived PNG panels and textile surfaces are UV-mapped decals even
  // when their visual category is pearls/stones/zardozi. Explicit metadata wins.
  if(asset.render_type==='uv_decal')return false;
  if(asset.render_type==='physical_detail'||asset.layer_type==='physical_detail')return true;
  return ['pearls','stones','metalwork','zardouzi','zardozi'].includes(asset.category);
}
function studioStonePointLayout(style,radius,random){
  const points=[];
  const add=(x,y,size)=>points.push({x:x*radius,y:y*radius,size:size*radius});
  if(style==='pave'||style==='pave-border'){
    if(style==='pave-border'){
      for(let i=0;i<29;i++){
        const x=-2.75+i*.196, curve=.19*Math.sin((i/28)*Math.PI*2);
        for(let row=0;row<2;row++)add(x+(random()-.5)*.035,curve+(row-.5)*.43,.155+random()*.035);
      }
      for(let i=0;i<20;i++)add(-2.45+i*.258,.19*Math.sin((i/19)*Math.PI*2)+.68,.13+random()*.025);
    }else{
      // Dense pavé field inspired by the close-set stones on the supplied sandal strap.
      for(let row=0;row<8;row++)for(let col=0;col<15;col++){
        const x=(col-7)*.405+(row%2?.20:0)+(random()-.5)*.045;
        const y=(row-3.5)*.405+(random()-.5)*.04;
        if((x/2.95)**2+(y/1.72)**2<=1.04)add(x,y,.158+random()*.045);
      }
    }
  }else if(style==='teardrop-halo'){
    add(0,.12,.47);
    for(let i=0;i<23;i++){
      const a=(Math.PI*2*i)/23;
      const rx=1.05, ry=1.72;
      add(Math.cos(a)*rx,Math.sin(a)*ry-.05,.145+random()*.025);
    }
    for(let i=0;i<8;i++)add((random()-.5)*.8,.15+(random()-.5)*1.0,.12+random()*.03);
  }else if(style==='crystal-flower'){
    add(0,0,.42);
    for(let i=0;i<8;i++){const a=Math.PI*2*i/8;add(Math.cos(a)*.9,Math.sin(a)*.9,.30+random()*.035);}
    for(let i=0;i<16;i++){const a=Math.PI*2*i/16;add(Math.cos(a)*1.42,Math.sin(a)*1.42,.115+random()*.025);}
  }else if(style==='diamond-star'){
    add(0,0,.48);
    for(let arm=0;arm<8;arm++){
      const a=arm*Math.PI/4;
      for(let step=1;step<=3;step++)add(Math.cos(a)*step*.52,Math.sin(a)*step*.52,.20-step*.025);
    }
  }else{
    // Smaller mixed-cut cluster, with one central stone and supporting cuts.
    [[0,0,.43],[-.68,-.22,.27],[.68,-.22,.27],[-.48,.54,.22],[.48,.54,.22],[0,-.78,.20],[0,.98,.17]].forEach(pt=>add(pt[0],pt[1],pt[2]));
    for(let i=0;i<12;i++){const a=Math.PI*2*i/12;add(Math.cos(a)*1.48,Math.sin(a)*1.05,.12+random()*.025);}
  }
  return points;
}
function studioBuildStonePaveDetail(group,record,radius){
  const style=studioPhysicalStyleFor(record)||'pave';
  const random=studioStableRandom((record.id||'stone')+':'+style);
  const points=studioStonePointLayout(style,radius,random);
  if(!points.length)return;
  const settingColor=new THREE.Color(record.setting_color||0xb6a17a);
  const seatMat=new THREE.MeshStandardMaterial({color:settingColor,metalness:.86,roughness:.28});
  const seats=new THREE.InstancedMesh(new THREE.CylinderGeometry(.82,.98,.16,10,1),seatMat,points.length);
  seats.name='VAYELLE_PAVE_SETTINGS';
  const gemMat=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:.025,roughness:.115,clearcoat:1,clearcoatRoughness:.045,ior:1.72,reflectivity:.94,envMapIntensity:1.05});
  const gems=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),gemMat,points.length);
  gems.name='VAYELLE_PAVE_CRYSTALS';
  const holder=new THREE.Object3D();
  const palette=record.tint?[record.tint]:['#F7FBFF','#E4EDF7','#FFF7E4','#D4DFEC','#FBF4DF','#EEF4FA'];
  points.forEach((pt,index)=>{
    const size=pt.size;
    holder.position.set(pt.x,pt.y,size*.10);
    holder.rotation.set(Math.PI/2,0,random()*Math.PI);
    holder.scale.set(size*1.10,size*.15,size*1.10);
    holder.updateMatrix();seats.setMatrixAt(index,holder.matrix);

    holder.position.set(pt.x,pt.y,size*.79);
    holder.rotation.set((random()-.5)*.42,(random()-.5)*.42,random()*Math.PI);
    holder.scale.set(size*.98,size*.91,size*.66);
    holder.updateMatrix();gems.setMatrixAt(index,holder.matrix);
    if(gems.setColorAt)gems.setColorAt(index,new THREE.Color(palette[index%palette.length]));
  });
  seats.instanceMatrix.needsUpdate=true;gems.instanceMatrix.needsUpdate=true;
  if(seats.computeBoundingSphere)seats.computeBoundingSphere();if(gems.computeBoundingSphere)gems.computeBoundingSphere();
  seats.castShadow=true;seats.receiveShadow=true;gems.castShadow=true;gems.receiveShadow=true;
  group.add(seats);group.add(gems);
  // A restrained, irregular halo of micro-reflections avoids the synthetic five-gem look.
  const glintMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.5,depthWrite:false});
  const glintGeo=new THREE.SphereGeometry(radius*.035,6,5);
  const glintCount=Math.min(18,points.length);
  const glints=new THREE.InstancedMesh(glintGeo,glintMat,glintCount);
  for(let i=0;i<glintCount;i++){
    const pt=points[Math.floor(random()*points.length)];
    holder.position.set(pt.x-radius*.08,pt.y+radius*.10,pt.size*1.43);holder.rotation.set(0,0,random()*Math.PI);holder.scale.setScalar(.6+random()*.7);holder.updateMatrix();glints.setMatrixAt(i,holder.matrix);
  }
  glints.instanceMatrix.needsUpdate=true;group.add(glints);
}
function studioBuildZardoziDetail(group,record,radius){
  const style=studioPhysicalStyleFor(record)||'zardozi-flower';
  const darkGold=new THREE.MeshStandardMaterial({color:0x76501f,metalness:.68,roughness:.42});
  const goldThread=new THREE.MeshStandardMaterial({color:0xc18b35,metalness:.9,roughness:.255});
  const brightThread=new THREE.MeshStandardMaterial({color:0xf2d58e,metalness:.82,roughness:.19});
  const beadMaterial=new THREE.MeshPhysicalMaterial({color:0xe2bd70,metalness:.72,roughness:.24,clearcoat:.72,clearcoatRoughness:.15});
  const random=studioStableRandom((record.id||'zardozi')+':'+style);
  const beadPoints=[],sequinPoints=[];
  function addThreadPath(raw,closed=false,beadDensity=1){
    const pts=raw.map(p=>new THREE.Vector3(p[0]*radius,p[1]*radius,radius*.035));
    if(pts.length<2)return;
    const curve=new THREE.CatmullRomCurve3(pts,closed,'centripetal',.5);
    const segments=Math.max(20,pts.length*10);
    const shadow=new THREE.Mesh(new THREE.TubeGeometry(curve,segments,radius*.092,6,closed),darkGold);
    shadow.position.z=-radius*.012;shadow.castShadow=true;shadow.receiveShadow=true;group.add(shadow);
    const cord=new THREE.Mesh(new THREE.TubeGeometry(curve,segments,radius*.067,7,closed),goldThread);
    cord.position.z=radius*.042;cord.castShadow=true;cord.receiveShadow=true;group.add(cord);
    const glint=new THREE.Mesh(new THREE.TubeGeometry(curve,segments,radius*.021,5,closed),brightThread);
    glint.position.set(-radius*.018,radius*.018,radius*.088);group.add(glint);
    const count=Math.max(7,Math.min(34,Math.floor(curve.getLength()/(radius*.68))*beadDensity));
    for(let i=0;i<count;i++){
      const t=(i+.35)/count;const point=curve.getPoint(t);
      beadPoints.push({x:point.x,y:point.y,z:radius*.145,scale:.72+random()*.48});
      if(i%2===0)sequinPoints.push({x:point.x+(random()-.5)*radius*.08,y:point.y+(random()-.5)*radius*.08,z:radius*.112,scale:.72+random()*.52,rot:random()*Math.PI});
    }
  }
  function rotatePoints(points,angle,ox=0,oy=0){const c=Math.cos(angle),s=Math.sin(angle);return points.map(p=>[ox+p[0]*c-p[1]*s,oy+p[0]*s+p[1]*c]);}
  function addFlower(petalCount=8,scale=1){
    for(let i=0;i<petalCount;i++){
      const a=i*Math.PI*2/petalCount;
      const petal=rotatePoints([[.12,0],[.42,.25],[.94,.31],[1.28,.02],[.94,-.27],[.42,-.21]],a);
      addThreadPath(petal,true,1);
      const vein=rotatePoints([[.25,0],[.58,.015],[1.05,.01]],a);
      addThreadPath(vein,false,1);
    }
    addThreadPath([[.18,0],[.35,.08],[.47,0],[.35,-.08]],true,1);
    for(let i=0;i<12;i++){const a=i*Math.PI/6;beadPoints.push({x:Math.cos(a)*radius*.34,y:Math.sin(a)*radius*.34,z:radius*.19,scale:1.18});}
  }
  if(style==='zardozi-paisley'){
    addThreadPath([[0,-2.05],[-1.05,-1.9],[-1.72,-1.05],[-1.76,.12],[-1.0,1.45],[.35,2.02],[1.55,1.22],[1.50,.12],[.72,-.48],[.12,-.92]],true,1);
    addThreadPath([[.12,-1.35],[.82,-.98],[1.06,-.15],[.42,.63],[-.47,1.02],[-.94,.42],[-.48,-.05],[.25,.12],[.53,.55]],false,1);
    addThreadPath([[-.55,-.92],[-.05,-.6],[.30,-.22]],false,1);
  }else if(style==='zardozi-border'){
    addThreadPath([[-2.85,-.58],[-1.4,-.58],[0,-.58],[1.4,-.58],[2.85,-.58]],false,1);
    addThreadPath([[-2.85,.58],[-1.4,.58],[0,.58],[1.4,.58],[2.85,.58]],false,1);
    for(let i=0;i<9;i++){
      const x=-2.55+i*.64;
      addThreadPath([[x-.25,-.48],[x-.38,0],[x,.50],[x+.38,0],[x+.25,-.48]],false,1);
      addThreadPath([[x-.12,-.15],[x,.18],[x+.12,-.15]],false,1);
    }
  }else if(style==='zardozi-leaf'){
    for(const side of [-1,1]){
      const ox=side*.66;
      const outline=[[ox,0],[ox+side*.4,-.55],[ox+side*1.38,-.73],[ox+side*1.62,0],[ox+side*1.38,.73],[ox+side*.4,.55]];
      addThreadPath(outline,true,1);
      addThreadPath([[ox,0],[ox+side*.55,-.02],[ox+side*1.46,0]],false,1);
      addThreadPath([[ox+side*.53,-.02],[ox+side*.8,-.36]],false,1);
      addThreadPath([[ox+side*.86,0],[ox+side*1.13,.34]],false,1);
    }
    addThreadPath([[-.3,0],[0,.05],[.3,0]],false,1);
  }else if(style==='zardozi-crest'){
    addThreadPath([[0,-2.05],[1.55,-1.65],[1.5,.58],[.82,1.62],[0,2.12],[-.82,1.62],[-1.5,.58],[-1.55,-1.65]],true,1);
    addThreadPath([[0,-1.56],[1.05,-1.22],[.98,.42],[0,1.45],[-.98,.42],[-1.05,-1.22]],true,1);
    addFlower(6,.8);
    addThreadPath([[-1.3,-.55],[-.72,-.25],[-.42,.18]],false,1);
    addThreadPath([[1.3,-.55],[.72,-.25],[.42,.18]],false,1);
  }else{
    addFlower(style==='zardozi-bloom'?10:8,1);
  }
  // Tiny seed beads and flat sequins are instanced for a dense embroidered finish without hundreds of draw calls.
  if(beadPoints.length){
    const beadMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),beadMaterial,beadPoints.length);
    const holder=new THREE.Object3D();beadPoints.forEach((pt,i)=>{holder.position.set(pt.x,pt.y,pt.z);holder.rotation.set(random()*.25,random()*.25,random()*Math.PI);holder.scale.setScalar(radius*.066*pt.scale);holder.updateMatrix();beadMesh.setMatrixAt(i,holder.matrix);});
    beadMesh.instanceMatrix.needsUpdate=true;if(beadMesh.computeBoundingSphere)beadMesh.computeBoundingSphere();beadMesh.castShadow=true;group.add(beadMesh);
  }
  if(sequinPoints.length){
    const sequinMat=new THREE.MeshStandardMaterial({color:0xd7ad5d,metalness:.88,roughness:.23,side:THREE.DoubleSide});
    const sequinMesh=new THREE.InstancedMesh(new THREE.CircleGeometry(1,10),sequinMat,sequinPoints.length);
    const holder=new THREE.Object3D();sequinPoints.forEach((pt,i)=>{holder.position.set(pt.x,pt.y,pt.z);holder.rotation.set(0,0,pt.rot);holder.scale.set(radius*.105*pt.scale,radius*.105*pt.scale,1);holder.updateMatrix();sequinMesh.setMatrixAt(i,holder.matrix);});
    sequinMesh.instanceMatrix.needsUpdate=true;if(sequinMesh.computeBoundingSphere)sequinMesh.computeBoundingSphere();group.add(sequinMesh);
  }
  // A small central metal bead anchors the couched embroidery visually to the shoe fabric.
  const center=new THREE.Mesh(new THREE.SphereGeometry(radius*.16,12,8),beadMaterial);center.position.set(0,0,radius*.18);center.scale.z=.68;center.castShadow=true;group.add(center);
}
function studioBuildPhysicalDetailGroup(record){
  const group=new THREE.Group();
  const radius=Number(record.radius)||.011;
  group.userData.vayellePhysicalDetailId=record.id;
  group.userData.vayelleAssetId=record.asset_id;
  group.name='VAYELLE_DECORATION_'+String(record.id||'item');
  if(record.category==='pearls'){
    // A compact string of individually rounded pearl beads with soft nacre highlights.
    const offsets=[[0,0],[-1.45,0],[1.45,0],[0,1.45],[0,-1.45]];
    offsets.forEach((pt,index)=>{
      const bead=new THREE.Mesh(new THREE.SphereGeometry(radius*(index===0?1.08:.88),24,16),new THREE.MeshPhysicalMaterial({color:record.tint||0xf5eee0,roughness:.2,metalness:.015,clearcoat:.9,clearcoatRoughness:.1,ior:1.44}));
      bead.position.set(pt[0]*radius,pt[1]*radius,radius*.55);bead.castShadow=true;bead.receiveShadow=true;group.add(bead);
      const highlight=new THREE.Mesh(new THREE.SphereGeometry(radius*.12,10,8),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.43,depthWrite:false}));
      highlight.position.set(bead.position.x-radius*.22,bead.position.y+radius*.22,radius*1.22);group.add(highlight);
    });
  }else if(record.category==='stones'){
    studioBuildStonePaveDetail(group,record,radius);
  }else if(record.category==='zardouzi'||record.category==='zardozi'){
    studioBuildZardoziDetail(group,record,radius);
  }else if(record.category==='metalwork'){
    const gold=new THREE.MeshStandardMaterial({color:record.setting_color||0xc58a22,metalness:.95,roughness:.2});
    const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(-3.1*radius,-.45*radius,0),new THREE.Vector3(-2.1*radius,.18*radius,0),new THREE.Vector3(-.7*radius,.55*radius,0),new THREE.Vector3(.7*radius,.55*radius,0),new THREE.Vector3(2.1*radius,.18*radius,0),new THREE.Vector3(3.1*radius,-.45*radius,0)]);
    const rail=new THREE.Mesh(new THREE.TubeGeometry(curve,40,radius*.12,8,false),gold);rail.castShadow=true;rail.receiveShadow=true;group.add(rail);
    const points=[];for(let i=0;i<5;i++){const x=(i-2)*1.35;points.push([x,(Math.abs(x)<1?.53:.12)]);}
    const gemGeo=new THREE.OctahedronGeometry(radius*.43,1),gemMat=new THREE.MeshPhysicalMaterial({color:record.tint||0xe3eaf1,metalness:.04,roughness:.105,clearcoat:1,clearcoatRoughness:.025,ior:1.72});
    points.forEach((pt,index)=>{const cup=new THREE.Mesh(new THREE.CylinderGeometry(radius*.46,radius*.52,radius*.13,16),gold.clone());cup.rotation.x=Math.PI/2;cup.position.set(pt[0]*radius,pt[1]*radius,radius*.08);cup.castShadow=true;group.add(cup);const gem=new THREE.Mesh(gemGeo,gemMat.clone());gem.position.set(pt[0]*radius,pt[1]*radius,radius*.25);gem.rotation.set(.15,index*.38,.2);gem.castShadow=true;group.add(gem);});
  }else{
    // Fallback for existing physical assets: small, mounted faceted stones rather than flat icons.
    studioBuildStonePaveDetail(group,record,radius);
  }
  if(!studioContactShadowTexture){
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=128;shadowCanvas.height=128;
    const shadowCtx=shadowCanvas.getContext('2d');const gradient=shadowCtx.createRadialGradient(64,64,5,64,64,62);
    gradient.addColorStop(0,'rgba(5,8,14,.23)');gradient.addColorStop(.42,'rgba(5,8,14,.10)');gradient.addColorStop(1,'rgba(5,8,14,0)');
    shadowCtx.fillStyle=gradient;shadowCtx.fillRect(0,0,128,128);studioContactShadowTexture=new THREE.CanvasTexture(shadowCanvas);
  }
  const footprint=record.category==='stones'?6.5:(record.category==='zardouzi'||record.category==='zardozi'?6.0:7.2);
  const contact=new THREE.Mesh(new THREE.PlaneGeometry(radius*footprint,radius*footprint*.68),new THREE.MeshBasicMaterial({map:studioContactShadowTexture,transparent:true,depthWrite:false,depthTest:true,opacity:.42,polygonOffset:true,polygonOffsetFactor:-3}));
  contact.position.set(0,0,radius*.025);contact.name='VAYELLE_DECORATION_CONTACT';group.add(contact);
  return group;
}
let studioContactShadowTexture=null;
function studioCreatePhysicalDetail(mesh,hit,asset,options={}) {
  if(!mesh||!hit||!hit.face||!mesh.geometry||!mesh.geometry.attributes||!mesh.geometry.attributes.uv)return null;
  const id=options.id||('detail-'+Date.now()+'-'+Math.random().toString(36).slice(2,7));
  studioDisposePhysicalDetail(id);
  const localPoint=mesh.worldToLocal(hit.point.clone());
  const worldNormal=hit.face.normal.clone().transformDirection(mesh.matrixWorld).normalize();
  const localNormal=mesh.worldToLocal(hit.point.clone().add(worldNormal)).sub(localPoint).normalize();
  const normal=localNormal.lengthSq()?localNormal.normalize():new THREE.Vector3(0,0,1);
  const radius=Number(options.radius)||.011;
  const record={id,asset_id:asset.asset_id,asset_name:asset.asset_name,category:asset.category,layer_type:'physical_detail',product_id:designState.shoe_id,mesh_name:mesh.name||'',mesh_path:studioMeshPath(mesh),u:Number(hit.uv.x),v:Number(hit.uv.y),local_position:[localPoint.x,localPoint.y,localPoint.z],local_normal:[normal.x,normal.y,normal.z],radius,tint:options.tint||null,setting_color:options.setting_color||null,visible:options.visible!==false,source_2d_id:options.source_2d_id||id,canvas_state:options.canvas_state||null,finish:asset.finish||null,physical_style:asset.physical_style||studioPhysicalStyleFor(asset)||null,render_type:asset.render_type||'physical_detail',license_source:asset.license_source};
  const group=studioBuildPhysicalDetailGroup(record);group.position.copy(localPoint);group.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);mesh.add(group);
  const existing=(designState.decos||[]).findIndex(d=>d.id===id);if(existing>=0)designState.decos[existing]=record;else{designState.decos=designState.decos||[];designState.decos.push(record);}
  return record;
}
function studioApplyPhysicalDetailVisibility(){
  if(!shoe3DGroup)return;
  shoe3DGroup.traverse(obj=>{if(obj.userData&&obj.userData.vayellePhysicalDetailId){const record=(designState.decos||[]).find(d=>d.id===obj.userData.vayellePhysicalDetailId);obj.visible=!!(record&&record.visible!==false);if(record&&record.tint)obj.traverse(child=>{if(child.isMesh&&child.material&&child.material.color)child.material.color.set(record.tint).convertSRGBToLinear();});}});
}
function studioRestorePhysicalDetails(){
  if(!shoe3DGroup)return;
  (designState.decos||[]).filter(d=>d.layer_type==='physical_detail'&&String(d.product_id)===String(designState.shoe_id)&&Array.isArray(d.local_position)).forEach(record=>{
    const mesh=studioResolveMeshPath(record.mesh_path)||studioFindMeshByName(record.mesh_name);if(!mesh)return;studioDisposePhysicalDetail(record.id);
    const group=studioBuildPhysicalDetailGroup(record);group.position.fromArray(record.local_position);const n=new THREE.Vector3().fromArray(record.local_normal||[0,0,1]).normalize();group.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),n);mesh.add(group);group.visible=record.visible!==false;
  });
}
async function studioPlaceAssetAtHit(asset,hit,source2dId,screenNdc,placementId) {
  if(!hit || !asset) return null;
  const mesh=hit.object, uv=hit.uv;
  if(!uv || !mesh.geometry.attributes.uv) return null;
  let record;
  if(studioIsPhysicalDetailAsset(asset)) record=studioCreatePhysicalDetail(mesh,hit,asset,{id:placementId,source_2d_id:source2dId,setting_color:asset.setting_color,radius:asset.default_radius});
  else if(asset.category==='text'){
    const img=await studioLoadDesignImage(asset);
    const textSize=Number(asset.textSize)||44;
    const widthU=Math.max(.08,Math.min(.26,.16*textSize/44));
    const heightV=widthU*(img.naturalHeight||1)/(img.naturalWidth||1);
    const orient=studioComputeUprightUVRotation(hit);
    record=await studioCreateUVDecal(mesh,asset,uv,{id:placementId,source_2d_id:source2dId,width_u:widthU,height_v:heightV,rotation:orient.rotation,flip_x:orient.flipX});
  }
  else record=await studioCreateUVDecal(mesh,asset,uv,{id:placementId,source_2d_id:source2dId,width_u:Number(asset.default_width_u)||.16,height_v:Number(asset.default_height_v)||.12,finish:asset.finish||null,render_type:asset.render_type||'uv_decal'});
  if(record) {
    const hint=document.getElementById('designPlacementHint');if(hint) hint.textContent='Placed '+asset.asset_name+' on '+(mesh.name||'shoe surface')+'. It follows the shoe mesh UV mapping in 3D and all five product angles.';
    refreshDesignLayerList();refreshStudioAngleGallery();update3DLink();
  }
  return record;
}
async function studioSyncFabricAssetTo3D(obj) {
  if(!obj || !obj.assetId || !studio3DModelReady || studioSurfacePlacementBusy) return;
  const asset=VAYELLE_DESIGN_ASSETS.find(a=>a.asset_id===obj.assetId);if(!asset) return;
  const rect={left:0,top:0,width:canvas.getWidth(),height:canvas.getHeight()};
  const objectCenter=(typeof obj.getCenterPoint==='function')?obj.getCenterPoint():{x:Number(obj.left)||0,y:Number(obj.top)||0};
  const x=objectCenter.x;
  const y=objectCenter.y;
  const ndc={x:(x/rect.width)*2-1,y:1-(y/rect.height)*2};
  const cameraState=studioCameraForAngle(studioActiveAngle,{width:rect.width,height:rect.height});
  const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(ndc.x,ndc.y),camera3D);
  const hits=ray.intersectObject(shoe3DGroup,true).filter(h=>h.object.isMesh&&h.uv&&!(h.object.userData&&h.object.userData.vayelleDecalOverlay));
  let hit=hits.find(h=>!/(sole|outsole|insole|lining|shadow|floor|ground)/i.test(h.object.name||''));
  if(cameraState) cameraState.restore();
  if(!hit){
    const previous=(designState.decos||[]).find(d=>(d.id===obj.assetPlacementId||d.source_2d_id===obj.assetPlacementId)&&d.canvas_state);
    if(previous&&previous.canvas_state){obj.set(previous.canvas_state);obj.setCoords();canvas.renderAll();}
    return false;
  }
  obj.assetPlacementId=obj.assetPlacementId||('placement-'+Date.now()+'-'+Math.random().toString(36).slice(2,6));
  const canvasState={left:obj.left,top:obj.top,scaleX:obj.scaleX,scaleY:obj.scaleY,angle:obj.angle||0};
  const widthU=Math.max(.035,Math.min(.22,((obj.width||64)*(obj.scaleX||1)/canvas.getWidth())*.95));
  const img=await studioLoadDesignImage(asset); const heightV=Math.max(.025,Math.min(.45,((obj.height||64)*(obj.scaleY||1)/canvas.getHeight())*.95));
  if(studioIsPhysicalDetailAsset(asset)) {
    studioCreatePhysicalDetail(hit.object,hit,asset,{id:obj.assetPlacementId,visible:obj.visible!==false,source_2d_id:obj.assetPlacementId,tint:obj.tintColor||null,setting_color:asset.setting_color,radius:asset.default_radius,canvas_state:canvasState});
  } else {
    await studioCreateUVDecal(hit.object,asset,hit.uv,{id:obj.assetPlacementId,width_u:widthU,height_v:heightV,rotation:obj.angle||0,visible:obj.visible!==false,tint:obj.tintColor||null,source_2d_id:obj.assetPlacementId,canvas_state:canvasState});
  }
  studioRefreshAllUVOverlays();
  refreshStudioAngleGallery();refreshDesignLayerList();update3DLink();
  return true;
}
let studioFabricSyncTimer=null;
function queueFabricUVSync(obj){if(!obj||!obj.assetId)return;if(studioFabricSyncTimer)clearTimeout(studioFabricSyncTimer);studioFabricSyncTimer=setTimeout(async()=>{const ready=await studioWaitForModelReady();if(!ready){setDesignPlacementHint('This artwork is not synchronized yet because the shoe model could not load.',true);return;}const ok=await studioSyncFabricAssetTo3D(obj);if(!ok)setDesignPlacementHint('This artwork is still only on the 2D canvas. Move its center onto a visible, UV-supported shoe panel to attach it to the product.',true);},180);}
async function studioWaitForModelReady(timeoutMs=25000) {
  if (studio3DModelReady && shoe3DGroup) return true;
  try { if (!is3DInitialized) initStudio3D(); }
  catch (error) {
    console.error('[VAYELLE] Could not initialize 3D placement:', error);
    return false;
  }
  const start = Date.now();
  while (!studio3DModelReady && Date.now() - start < timeoutMs) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return !!(studio3DModelReady && shoe3DGroup);
}
function setDesignPlacementHint(message, isError=false) {
  const candidates=[
    document.getElementById('designPlacementHint'),
    document.getElementById('studioTextStatus'),
    document.getElementById('studio3DPlacementHint')
  ];
  let hint=candidates.find(function(element){return element&&element.getClientRects().length;});
  if (!hint && typeof isStudioLive3DOpen === 'function' && isStudioLive3DOpen()) {
    hint = document.getElementById('studio3DPlacementHint');
  }
  if (!hint) return;
  hint.textContent=message;
  hint.style.display='block';
  hint.style.color=isError?'#a22d27':'#555';
  hint.style.background=isError?'#fff0ef':'rgba(255,255,255,.92)';
}
function studioFindPlacementRecord(id){return (designState.decos||[]).find(d=>d.id===id||d.source_2d_id===id)||null;}
function studioFindPlacementGroup(id){let found=null;if(!shoe3DGroup)return null;shoe3DGroup.traverse(node=>{if(!found&&node.userData&&node.userData.vayellePhysicalDetailId===id)found=node;});return found;}
function studioClear3DSelectionVisual(){
  if(!shoe3DGroup)return;
  shoe3DGroup.traverse(parent=>{(parent.children||[]).slice().forEach(child=>{if(child.name==='VAYELLE_SELECTION_RING'){parent.remove(child);if(child.geometry)child.geometry.dispose();if(child.material)child.material.dispose();}});});
}
function studioApply3DSelectionVisual(record){
  studioClear3DSelectionVisual();
  if(!record||!shoe3DGroup)return;
  if(record.layer_type==='physical_detail'){
    const group=studioFindPlacementGroup(record.id);if(group){const radius=Number(record.radius)||.011;const isStone=record.category==='stones';const isZardozi=record.category==='zardouzi'||record.category==='zardozi';const footprint=isStone?3.55:(isZardozi?2.95:2.05);const ring=new THREE.Mesh(new THREE.RingGeometry(radius*(footprint-.14),radius*footprint,48),new THREE.MeshBasicMaterial({color:0xd4af37,transparent:true,opacity:.82,side:THREE.DoubleSide,depthWrite:false}));ring.name='VAYELLE_SELECTION_RING';ring.position.z=radius*(isStone?.36:(isZardozi?.25:.82));group.add(ring);}
  }else studioRefreshAllUVOverlays();
}
function studioSelectPlacementIn2D(placementId,worldHit){
  const record=studioFindPlacementRecord(placementId);if(!record)return;
  studioSelected3DPlacementId=record.id;
  const sourceId=record.source_2d_id||record.id;
  let obj=canvas.getObjects().find(o=>o.assetPlacementId===record.id||o.assetPlacementId===sourceId);
  if(obj){canvas.setActiveObject(obj);canvas.renderAll();refreshDesignLayerList();studioApply3DSelectionVisual(record);return;}
  const asset=VAYELLE_DESIGN_ASSETS.find(a=>a.asset_id===record.asset_id)||(record.image_data?{asset_id:record.asset_id,asset_name:record.asset_name,category:record.category,image_path:record.image_data,textContent:record.text_meta&&record.text_meta.content,textFont:record.text_meta&&record.text_meta.font,textSize:record.text_meta&&record.text_meta.size,textColor:record.text_meta&&record.text_meta.color,textFinish:record.text_meta&&record.text_meta.finish}:null);
  if(!asset)return;
  let point={x:canvas.getWidth()/2,y:canvas.getHeight()/2};
  if(worldHit&&worldHit.point&&camera3D){const ndc=worldHit.point.clone().project(camera3D);point=studioScreenToCanvasPoint({x:ndc.x,y:ndc.y});}
  else if(record.canvas_state) point={x:Number(record.canvas_state.left)||point.x,y:Number(record.canvas_state.top)||point.y};
  addDesignAssetTo2D(asset,point,{skipSync:true,placementId:record.id,selectAfter:true});
  studioApply3DSelectionVisual(record);
}
function studioFindAppliedDecorationAt(clientX,clientY,rect){
  if(!shoe3DGroup||!camera3D)return null;
  const ndc=new THREE.Vector2(((clientX-rect.left)/rect.width)*2-1,-((clientY-rect.top)/rect.height)*2+1);
  const ray=new THREE.Raycaster();ray.setFromCamera(ndc,camera3D);
  const allHits=ray.intersectObject(shoe3DGroup,true);
  for(const candidate of allHits){
    let node=candidate.object;
    while(node&&node!==shoe3DGroup){const id=node.userData&&node.userData.vayellePhysicalDetailId;if(id){const record=studioFindPlacementRecord(id);if(record&&record.layer_type==='physical_detail')return {record,hit:candidate};}node=node.parent;}
  }
  const surfaceHit=studioRaycastAt(clientX,clientY,rect,false);if(!surfaceHit||!surfaceHit.uv)return null;
  const pathKey=JSON.stringify(studioMeshPath(surfaceHit.object));
  let best=null,bestScore=Infinity;
  (designState.decos||[]).filter(d=>d.layer_type==='uv_decal'&&d.visible!==false&&JSON.stringify(d.mesh_path)===pathKey).slice().reverse().forEach(record=>{
    let du=Math.abs(Number(surfaceHit.uv.x)-Number(record.u||0));du=Math.min(du,Math.abs(1-du));
    let dv=Math.abs(Number(surfaceHit.uv.y)-Number(record.v||0));
    const halfW=Math.max(.018,(Number(record.width_u)||.12)*.62),halfH=Math.max(.018,(Number(record.height_v)||.12)*.62);
    const score=(du/halfW)**2+(dv/halfH)**2;
    if(score<1.45&&score<bestScore){best=record;bestScore=score;}
  });
  return best?{record:best,hit:surfaceHit}:null;
}
function studioUpdateCanvasCounterpart(record,hit){
  if(!record||!hit||!hit.point||!camera3D)return;
  const ndc=hit.point.clone().project(camera3D);const point=studioScreenToCanvasPoint({x:ndc.x,y:ndc.y});
  const obj=canvas.getObjects().find(o=>o.assetPlacementId===record.id||o.assetPlacementId===record.source_2d_id);
  if(obj){obj.set({left:point.x,top:point.y});obj.setCoords();canvas.renderAll();record.canvas_state={left:obj.left,top:obj.top,scaleX:obj.scaleX,scaleY:obj.scaleY,angle:obj.angle||0};}
}
function studioMovePlacementToHit(record,hit){
  if(!record||!hit||!hit.object||!hit.uv)return false;
  const mesh=hit.object;
  if(record.layer_type==='physical_detail'){
    const asset=VAYELLE_DESIGN_ASSETS.find(a=>a.asset_id===record.asset_id)||(record.image_data?{asset_id:record.asset_id,asset_name:record.asset_name,category:record.category,image_path:record.image_data,textContent:record.text_meta&&record.text_meta.content,textFont:record.text_meta&&record.text_meta.font,textSize:record.text_meta&&record.text_meta.size,textColor:record.text_meta&&record.text_meta.color,textFinish:record.text_meta&&record.text_meta.finish}:null);
    if(!asset)return false;
    const next=studioCreatePhysicalDetail(mesh,hit,asset,{id:record.id,source_2d_id:record.source_2d_id||record.id,radius:record.radius,tint:record.tint,setting_color:record.setting_color,visible:record.visible!==false,canvas_state:record.canvas_state});
    if(!next)return false;
    record=next;
  }else{
    record.mesh_name=mesh.name||'';record.mesh_path=studioMeshPath(mesh);record.u=Number(hit.uv.x);record.v=Number(hit.uv.y);
    studioRefreshAllUVOverlays();
  }
  studioUpdateCanvasCounterpart(record,hit);
  studioApply3DSelectionVisual(record);
  refreshDesignLayerList();update3DLink();
  return true;
}
function setupDesignLibraryDrop(){
  const wrap=document.getElementById('studioDesignCanvasWrap');if(wrap&&!wrap._dropHooked){wrap._dropHooked=true;
    wrap.addEventListener('dragover',e=>{if(selectedDesignAsset||selectedCraft3DItem){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
    wrap.addEventListener('drop',e=>{
      const rawId=e.dataTransfer?e.dataTransfer.getData('text/plain'):'';
      if(rawId&&rawId.indexOf('craft3d:')===0||selectedCraft3DItem){
        e.preventDefault();
        const cid=rawId.indexOf('craft3d:')===0?rawId.slice(8):(selectedCraft3DItem&&selectedCraft3DItem.id);
        const item=findStudio3DCraftItem(cid);if(!item)return;
        const pt=canvas.getPointer(e);
        selectedCraft3DItem=null;
        addStudio3DCraftItem(item.id,{canvasPoint:pt});
        return;
      }
      if(!selectedDesignAsset)return;e.preventDefault();const pt=canvas.getPointer(e);addDesignAssetTo2D(selectedDesignAsset,pt);
    });
  }
  const productStage=document.getElementById('studioProductDropStage');if(productStage&&!productStage._dropHooked){productStage._dropHooked=true;
    productStage.addEventListener('click',async e=>{
      if(!selectedDesignAsset)return;
      setDesignPlacementHint('Placing '+selectedDesignAsset.asset_name+' onto the shoe…');
      if(!(await studioWaitForModelReady())){setDesignPlacementHint('The 3D model could not be loaded. Please try again.',true);return;}
      const rect=productStage.getBoundingClientRect();const hit=studioRaycastAt(e.clientX,e.clientY,rect,true);
      if(hit){
        const ndc={x:((e.clientX-rect.left)/rect.width)*2-1,y:1-((e.clientY-rect.top)/rect.height)*2};
        const assetToPlace=selectedDesignAsset;
        const record=await studioPlaceAssetAtHit(assetToPlace,hit,null,ndc);
        if(!record){setDesignPlacementHint('This shoe surface does not support this item. Try another upper area.',true);return;}
        addDesignAssetTo2D(assetToPlace,studioScreenToCanvasPoint(ndc),{skipSync:true,placementId:record.id});
        studioSelected3DPlacementId=record.id;
        selectedDesignAsset=null;
        renderStudio3DDecoControls(null);
        setDesignPlacementHint('Placed '+assetToPlace.asset_name+'. Adjust Scale, Rotate, or Color below the shoe views.');
      }else setDesignPlacementHint('Click directly on the visible shoe surface, not the background.',true);
    });
    productStage.addEventListener('dragover',e=>{if(selectedDesignAsset||selectedCraft3DItem){e.preventDefault();e.dataTransfer.dropEffect='copy';productStage.classList.add('design-drop-target');}});
    productStage.addEventListener('dragleave',()=>productStage.classList.remove('design-drop-target'));
    productStage.addEventListener('drop',async e=>{
      e.preventDefault();productStage.classList.remove('design-drop-target');
      const id=e.dataTransfer.getData('text/plain');
      if((id&&id.indexOf('craft3d:')===0)||selectedCraft3DItem){
        const cid=id.indexOf('craft3d:')===0?id.slice(8):(selectedCraft3DItem&&selectedCraft3DItem.id);
        const item=findStudio3DCraftItem(cid);selectedCraft3DItem=null;if(!item)return;
        setDesignPlacementHint('Sculpting '+item.name+' onto the shoe surface…');
        if(!(await studioWaitForModelReady())){setDesignPlacementHint('The 3D model could not be loaded. Please try again.',true);return;}
        const rect=productStage.getBoundingClientRect();
        const hit=studioRaycastForPhysical3D(e.clientX,e.clientY,rect,true);
        if(hit){
          const ndc={x:((e.clientX-rect.left)/rect.width)*2-1,y:1-((e.clientY-rect.top)/rect.height)*2};
          await addStudio3DCraftItem(item.id,{hit:hit,canvasPoint:studioScreenToCanvasPoint(ndc)});
        }else setDesignPlacementHint('Drop directly on the visible shoe surface, not the background.',true);
        return;
      }
      const asset=VAYELLE_DESIGN_ASSETS.find(a=>a.asset_id===id)||selectedDesignAsset;if(!asset)return;
      setDesignPlacementHint('Loading the selected shoe model for surface placement…');
      if(!(await studioWaitForModelReady())){setDesignPlacementHint('The 3D model could not be loaded. Please switch to Live 3D and try again.',true);return;}
      const rect=productStage.getBoundingClientRect();const hit=studioRaycastAt(e.clientX,e.clientY,rect,true);
      if(hit){const ndc={x:((e.clientX-rect.left)/rect.width)*2-1,y:1-((e.clientY-rect.top)/rect.height)*2};const record=await studioPlaceAssetAtHit(asset,hit,null,ndc);
        if(!record){setDesignPlacementHint('This shoe surface does not support this decoration. Try another upper or panel area.',true);return;}
        addDesignAssetTo2D(asset,studioScreenToCanvasPoint(ndc),{skipSync:true,placementId:record.id});
        setDesignPlacementHint('Placed '+asset.asset_name+'. Click the applied item on the 3D shoe to select and move it.');
      }else setDesignPlacementHint('Drop directly on the visible shoe surface, not the background.',true);
    });
  }
}
function studio3DFindsPhysical3DAt(clientX,clientY,rect){
  if(!studio3DDecos||!camera3D||!rect||!rect.width||!rect.height)return null;
  const instances=studio3DDecos.getInstances();
  if(!instances.length)return null;
  const meshes=[];
  instances.forEach(inst=>{
    if(!inst.visible||!inst.group)return;
    inst.group.traverse(o=>{if(o.isMesh&&!(o.userData&&o.userData.vayelleTransientHighlight))meshes.push(o);});
  });
  if(!meshes.length)return null;
  const ndc=new THREE.Vector2(((clientX-rect.left)/rect.width)*2-1,-((clientY-rect.top)/rect.height)*2+1);
  const ray=new THREE.Raycaster();ray.setFromCamera(ndc,camera3D);
  const hits=ray.intersectObjects(meshes,false);
  return hits.length?hits[0]:null;
}
function setup3DDesignPlacement(){
  const el=document.getElementById('studio3dCanvas');if(!el||el._vayelleDecoHooked)return;el._vayelleDecoHooked=true;
  el.addEventListener('dragover',e=>{if(selectedDesignAsset||selectedCraft3DItem){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
  el.addEventListener('drop',async e=>{
    e.preventDefault();const id=e.dataTransfer.getData('text/plain');
    if((id&&id.indexOf('craft3d:')===0)||selectedCraft3DItem){
      const cid=id.indexOf('craft3d:')===0?id.slice(8):(selectedCraft3DItem&&selectedCraft3DItem.id);
      const item=findStudio3DCraftItem(cid);selectedCraft3DItem=null;if(!item)return;
      setDesignPlacementHint('Sculpting '+item.name+' onto the 3D shoe…');
      if(!(await studioWaitForModelReady())){setDesignPlacementHint('The 3D model is not ready. Please try again.',true);return;}
      const rect=el.getBoundingClientRect();
      const hit=studioRaycastForPhysical3D(e.clientX,e.clientY,rect,false);
      if(hit){
        const projected=hit.point.clone().project(camera3D);
        await addStudio3DCraftItem(item.id,{hit:hit,canvasPoint:studioScreenToCanvasPoint({x:projected.x,y:projected.y})});
      }else setDesignPlacementHint('Drop on the actual shoe surface, not the background.',true);
      return;
    }
    const asset=VAYELLE_DESIGN_ASSETS.find(a=>a.asset_id===id)||selectedDesignAsset;if(!asset)return;
    setDesignPlacementHint('Checking the shoe surface…');
    if(!(await studioWaitForModelReady())){setDesignPlacementHint('The 3D model is not ready. Please try again.',true);return;}
    const rect=el.getBoundingClientRect();const hit=studioRaycastAt(e.clientX,e.clientY,rect,false);
    if(hit){const projected=hit.point.clone().project(camera3D);const ndc={x:projected.x,y:projected.y};const record=await studioPlaceAssetAtHit(asset,hit,null,ndc);
      if(!record){setDesignPlacementHint('This mesh cannot accept the selected design.',true);return;}
      addDesignAssetTo2D(asset,studioScreenToCanvasPoint(ndc),{skipSync:true,placementId:record.id});setDesignPlacementHint('Attached '+asset.asset_name+'. Click it on the shoe to select and reposition it.');
    }else setDesignPlacementHint('Drop on the actual shoe surface, not the background.',true);
  });
  let _clickPlaceStart = null;
  el.addEventListener('pointerdown',function(e){
    if(e.button===0 && window._uvRepositionMode){
      _clickPlaceStart = { x: e.clientX, y: e.clientY };
      e.stopImmediatePropagation();
      return;
    }
    if(e.button===0 && selectedDesignAsset){
      _clickPlaceStart = { x: e.clientX, y: e.clientY };
      return;
    }
    _clickPlaceStart = null;
    if(e.button!==0||selectedDesignAsset||selectedCraft3DItem||studio3DPlacementDrag)return;
    if(studio3DDecos&&studio3DDecos.isPlaceModeActive())return;
    const rect=el.getBoundingClientRect();
    if(studio3DFindsPhysical3DAt(e.clientX,e.clientY,rect))return;
    const found=studioFindAppliedDecorationAt(e.clientX,e.clientY,rect);
    if(!found){if(canvas&&canvas.getActiveObject())canvas.discardActiveObject();studioSelected3DPlacementId=null;studioClear3DSelectionVisual();renderStudio3DDecoControls(null);if(shoe3DGroup)studioRefreshAllUVOverlays();return;}
    e.preventDefault();e.stopImmediatePropagation();
    studio3DPointerMoved=false;studio3DPlacementDrag={pointerId:e.pointerId,recordId:found.record.id,controlsEnabled:controls3D?controls3D.enabled:true};
    if(controls3D)controls3D.enabled=false;
    if(el.setPointerCapture)el.setPointerCapture(e.pointerId);
    studioSelected3DPlacementId=found.record.id;studioSelectPlacementIn2D(found.record.id,found.hit);
    renderStudio3DDecoControls(null);
    setDesignPlacementHint('Selected '+(found.record.asset_name||'item')+'. Drag on the shoe to move, or use controls below.');
  },true);
  el.addEventListener('pointerup',async function(e){
    if(_clickPlaceStart && e.button===0 && window._uvRepositionMode){
      const moved = Math.hypot(e.clientX - _clickPlaceStart.x, e.clientY - _clickPlaceStart.y);
      _clickPlaceStart = null;
      e.stopImmediatePropagation();
      if(moved > 6) return;
      const uvRec = getSelectedUVDecalRecord();
      if(!uvRec){ window._uvRepositionMode = false; el.style.cursor = ''; return; }
      const rect=el.getBoundingClientRect();const hit=studioRaycastAt(e.clientX,e.clientY,rect,false);
      if(hit){
        const orient=studioComputeUprightUVRotation(hit);
        uvRec.mesh_name=hit.object.name||'';
        uvRec.mesh_path=studioMeshPath(hit.object);
        uvRec.u=Number(hit.uv.x);
        uvRec.v=Number(hit.uv.y);
        uvRec._baseOrientRotation = orient.rotation;
        uvRec.rotation = orient.rotation + (Number(uvRec.rotation_offset) || 0);
        uvRec.flip_x=orient.flipX;
        window._uvRepositionMode = false;
        el.style.cursor = '';
        const banner=document.getElementById('studio3DPlaceBanner');
        if(banner) banner.classList.remove('visible');
        studioRefreshAllUVOverlays();
        refreshStudioAngleGallery();
        renderStudio3DDecoControls(null);
      }
      return;
    }
    if(!_clickPlaceStart || e.button!==0 || !selectedDesignAsset) return;
    const moved = Math.hypot(e.clientX - _clickPlaceStart.x, e.clientY - _clickPlaceStart.y);
    _clickPlaceStart = null;
    if(moved > 6) return;
    if(!(await studioWaitForModelReady())) return;
    const rect=el.getBoundingClientRect();const hit=studioRaycastAt(e.clientX,e.clientY,rect,false);
    if(hit){
      const projected=hit.point.clone().project(camera3D);const ndc={x:projected.x,y:projected.y};
      const assetToPlace=selectedDesignAsset;
      const record=await studioPlaceAssetAtHit(assetToPlace,hit,null,ndc);
      if(!record){setDesignPlacementHint('This mesh cannot accept the selected item.',true);return;}
      addDesignAssetTo2D(assetToPlace,studioScreenToCanvasPoint(ndc),{skipSync:true,placementId:record.id});
      studioSelected3DPlacementId=record.id;
      selectedDesignAsset=null;
      renderStudio3DDecoControls(null);
      setDesignPlacementHint('Placed '+assetToPlace.asset_name+'. Adjust Scale, Rotate, or Color below the shoe views.');
    }
  });
  el.addEventListener('pointermove',function(e){
    if(!studio3DPlacementDrag||studio3DPlacementDrag.pointerId!==e.pointerId)return;
    e.preventDefault();e.stopImmediatePropagation();
    const rect=el.getBoundingClientRect();const hit=studioRaycastAt(e.clientX,e.clientY,rect,false);if(!hit)return;
    const record=studioFindPlacementRecord(studio3DPlacementDrag.recordId);if(!record)return;
    if(studioMovePlacementToHit(record,hit))studio3DPointerMoved=true;
  },true);
  const finishDrag=function(e){
    if(!studio3DPlacementDrag|| (e&&studio3DPlacementDrag.pointerId!==e.pointerId))return;
    const state=studio3DPlacementDrag;studio3DPlacementDrag=null;
    if(controls3D){controls3D.enabled=state.controlsEnabled;controls3D.update();}
    if(e&&el.releasePointerCapture&&el.hasPointerCapture&&el.hasPointerCapture(e.pointerId)){try{el.releasePointerCapture(e.pointerId);}catch(_){} }
    if(studio3DPointerMoved){saveSnapshot();refreshDesignLayerList();update3DLink();setTimeout(()=>{studio3DPointerMoved=false;},0);}
  };
  el.addEventListener('pointerup',finishDrag,true);el.addEventListener('pointercancel',finishDrag,true);
  el.addEventListener('click',async function(e){
    if(studio3DPointerMoved){studio3DPointerMoved=false;return;}
    if(!selectedDesignAsset && studioActiveWorkspaceTab==='peel-paint' && studioPeelPaintController && studioPeelPaintController.isSupported() && shoe3DGroup && camera3D && e.detail===1){
      const rect=el.getBoundingClientRect();
      const ndc=new THREE.Vector2(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);
      const ray=new THREE.Raycaster();ray.setFromCamera(ndc,camera3D);
      const hits=ray.intersectObject(shoe3DGroup,true).filter(h=>h.object&&h.object.visible!==false);
      for(let i=0;i<hits.length;i++){
        const pid=studioPeelPaintController.pickPanelFromObject(hits[i].object);
        if(pid){selectStudioPeelPaintPanel(pid);break;}
      }
      return;
    }
    if(!selectedDesignAsset||e.detail!==1)return;
    if(!(await studioWaitForModelReady())){setDesignPlacementHint('The 3D model is not ready. Please try again.',true);return;}
    const rect=el.getBoundingClientRect();const hit=studioRaycastAt(e.clientX,e.clientY,rect,false);
    if(hit){const projected=hit.point.clone().project(camera3D);const ndc={x:projected.x,y:projected.y};const asset=selectedDesignAsset;const record=await studioPlaceAssetAtHit(asset,hit,null,ndc);
      if(record){addDesignAssetTo2D(asset,studioScreenToCanvasPoint(ndc),{skipSync:true,placementId:record.id});setDesignPlacementHint('Attached '+asset.asset_name+'. It is deselected and can be selected again by clicking it on the 3D shoe.');}
    }
  });
}
function studioRemoveUVDecal(recordId) {
  studioDisposePhysicalDetail(recordId);
  designState.decos=(designState.decos||[]).filter(d=>d.id!==recordId);
  if(studioSelected3DPlacementId===recordId){studioSelected3DPlacementId=null;studioClear3DSelectionVisual();if(canvas&&canvas.getActiveObject()&&canvas.getActiveObject().assetPlacementId===recordId){canvas.discardActiveObject();canvas.renderAll();}}
  studioRefreshAllUVOverlays();refreshStudioAngleGallery();refreshDesignLayerList();update3DLink();
}
function studioSetUVDecalVisibility(recordId,visible) {
  const d=(designState.decos||[]).find(x=>x.id===recordId);if(!d)return;d.visible=visible;
  const linked=canvas&&canvas.getObjects().find(o=>o.assetPlacementId===d.id||o.assetPlacementId===d.source_2d_id);if(linked){linked.visible=visible;linked.layerHidden=!visible;canvas.renderAll();}
  studioRefreshAllUVOverlays();refreshStudioAngleGallery();refreshDesignLayerList();update3DLink();
}
function addDeco(emoji) {
  const text = new fabric.Text(emoji, {
    left: 200 + Math.random() * 80,
    top: 130 + Math.random() * 60,
    fontSize: 32,
    selectable: true
  });
  canvas.add(text);
  designState.decos.push(emoji);
  calcPrice();
}

async function addText() {
  const input=document.getElementById('studioTextInput');
  const status=document.getElementById('studioTextStatus');
  const button=document.getElementById('studioAddTextButton');
  const value=input?input.value.trim():'';
  if(!value){if(status)status.textContent='Enter some text before adding it.';if(input)input.focus();return;}
  if(status)status.textContent='Preparing your text…';
  if(button)button.disabled=true;
  try{
    const fontSize=Number(document.getElementById('studioTextSize').value)||44;
    await document.fonts.load(fontSize*2+'px "'+selectedStudioTextFont+'"');
    selectedDesignAsset=studioGetCurrentTextAsset();
    if(typeof VayelleCanvasEditor!=='undefined'&&VayelleCanvasEditor.isOpen&&VayelleCanvasEditor.isOpen()){
      VayelleCanvasEditor.addDecorationAsset(selectedDesignAsset);
      if(status)status.textContent='Text added to the 2D Canvas. Drag, resize, or rotate it freely.';
    }else{
      if(status)status.textContent='Text is ready. Drag the sample onto the shoe. Choose Print, Embroidery, or Heat Transfer for its finish.';
    }
  }catch(error){
    console.error('[VAYELLE] Could not add custom text:',error);
    if(status)status.textContent=error&&error.message?error.message:'Could not add text. Please try again.';
  }finally{
    if(button)button.disabled=false;
  }
}

function clearDecos() {
  canvas.getObjects().filter(o => !o._isShoeBase).forEach(o => canvas.remove(o));
  designState.decos = [];
  _handoffDecosParsed = [];
  if (studio3DDecos) studio3DDecos.clearAll(true);
  if (typeof renderStudio3DDecoControls === 'function') renderStudio3DDecoControls(null);
  if (typeof VayelleState !== 'undefined') VayelleState.setDecos([]);
  if (typeof VayelleDecoSync !== 'undefined') {
    VayelleDecoSync.saveDraft(designState.shoe_id, activeDesignId, []);
  }
  studioSelected3DPlacementId=null;studioClearPendingDesignAsset(null);studioClear3DSelectionVisual();
  studioRefreshAllUVOverlays();
  refreshDesignLayerList();
  refreshStudioAngleGallery();
  calcPrice();
  update3DLink(activeDesignId);
  saveSnapshot();
}

function bringForward() { const o = canvas.getActiveObject(); if(o) canvas.bringForward(o); }
function sendBackward() { const o = canvas.getActiveObject(); if(o) canvas.sendBackward(o); }

// ── Price Calculation API ───────────────────────────────────────────────────
async function calcPrice() {
  const decoCount = canvas.getObjects().filter(o => !o._isShoeBase).length;
  try {
    const r = await fetch('/api/price/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shoe_id: designState.shoe_id,
        base_price: designState.base_price,
        material: designState.material,
        sole: designState.sole,
        deco_count: decoCount
      })
    });
    const d = await r.json();
    if (r.ok && d.success && d.total_price) {
      if (typeof d.material_cost === 'number') designState.material_cost = d.material_cost;
      if (typeof d.sole_cost === 'number') designState.sole_cost = d.sole_cost;
      const priceDisplay=document.getElementById('priceDisplay');
      if(priceDisplay) priceDisplay.textContent=d.formatted;
      designState.estimated_price = d.total_price;
      const summary=document.getElementById('studioSummaryPrice');if(summary){summary.textContent=d.formatted;summary.dataset.liveCalculated='1';}
      syncStudioWorkspaceProductHeader(designState.shoe_name,d.formatted);
    }
  } catch(e) {
    console.warn('Price calc failed', e);
  }
}

// ── Design Persistence (Save & Restore) ──────────────────────────────────────
function captureStudioDesignThumbnail() {
  try {
    if (studioAiConceptMode && typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.exportReferenceDataUrl) {
      const refUrl = VayelleCanvasEditor.exportReferenceDataUrl(640, 440);
      if (refUrl && refUrl.startsWith('data:image/')) return refUrl;
    }
    if (studio3DModelReady && renderer3D && scene3D && shoe3DGroup && shoe3DGroup.children.length && typeof THREE !== 'undefined') {
      const W = 900, H = 580;
      const OUT_W = 800, OUT_H = 520;
      const prevBg = scene3D.background;
      const prevClearColor = new THREE.Color();
      if (typeof renderer3D.getClearColor === 'function') renderer3D.getClearColor(prevClearColor);
      const prevClearAlpha = (typeof renderer3D.getClearAlpha === 'function') ? renderer3D.getClearAlpha() : 1;
      const prevTarget = (typeof renderer3D.getRenderTarget === 'function') ? renderer3D.getRenderTarget() : null;
      const prevHighlight = (typeof studioPeelPaintController !== 'undefined' && studioPeelPaintController && studioPeelPaintController._opts)
        ? studioPeelPaintController._opts.highlightEnabled
        : null;
      const hiddenHelpers = [];
      let rt = null;

      try {
        // Temporarily hide scene-level ground/grid/gizmo helpers not inside shoe3DGroup
        scene3D.children.forEach(function(child) {
          if (!child || child === shoe3DGroup || child.isLight) return;
          const cname = String(child.name || '').toLowerCase();
          if (child.isGridHelper || child.isAxesHelper || cname.includes('shadow') || cname.includes('ground') || cname.includes('floor') || cname.includes('gizmo')) {
            if (child.visible) {
              hiddenHelpers.push(child);
              child.visible = false;
            }
          }
        });
        if (prevHighlight !== null && studioPeelPaintController) {
          studioPeelPaintController._opts.highlightEnabled = false;
          if (typeof studioPeelPaintController._refreshHighlights === 'function') {
            studioPeelPaintController._refreshHighlights();
          }
        }

        shoe3DGroup.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(shoe3DGroup);
        if (isFinite(bounds.min.x) && isFinite(bounds.max.x)) {
          const center = bounds.getCenter(new THREE.Vector3());
          const size = bounds.getSize(new THREE.Vector3());
          const horizSpan = Math.max(size.x, size.z, 0.1);
          const vertSpan = Math.max(size.y, 0.1);
          const fovRad = THREE.MathUtils.degToRad(28);
          const aspect = W / H;
          const distV = (vertSpan * 0.58) / Math.tan(fovRad / 2);
          const distH = (horizSpan * 0.58) / (Math.tan(fovRad / 2) * aspect);
          const distance = Math.max(distV, distH) * 1.18;

          const snapCam = new THREE.PerspectiveCamera(28, aspect, 0.05, 50);
          const axisZ = !!(activeVayelleCfg && activeVayelleCfg.soleAxis === 'z');
          const sideDir = axisZ ? new THREE.Vector3(1, 0.10, 0).normalize() : new THREE.Vector3(0, 0.10, 1).normalize();
          snapCam.up.set(0, 1, 0);
          snapCam.position.copy(center).add(sideDir.multiplyScalar(distance));
          snapCam.lookAt(center);
          snapCam.updateProjectionMatrix();

          rt = new THREE.WebGLRenderTarget(W, H, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            depthBuffer: true
          });
          if (rt.texture) rt.texture.encoding = THREE.sRGBEncoding;

          scene3D.background = null;
          renderer3D.setClearColor(0x000000, 0);
          renderer3D.setRenderTarget(rt);
          renderer3D.clear(true, true, true);
          renderer3D.render(scene3D, snapCam);

          const pixels = new Uint8Array(W * H * 4);
          renderer3D.readRenderTargetPixels(rt, 0, 0, W, H, pixels);

          // Copy flipped pixels into an offscreen source canvas and detect non-transparent bounds
          const srcCanvas = document.createElement('canvas');
          srcCanvas.width = W;
          srcCanvas.height = H;
          const srcCtx = srcCanvas.getContext('2d');
          const imgData = srcCtx.createImageData(W, H);
          const rowBytes = W * 4;
          let minX = W, minY = H, maxX = -1, maxY = -1;
          for (let y = 0; y < H; y++) {
            const srcStart = (H - 1 - y) * rowBytes;
            const dstStart = y * rowBytes;
            imgData.data.set(pixels.subarray(srcStart, srcStart + rowBytes), dstStart);
            for (let x = 0; x < W; x++) {
              const a = pixels[srcStart + x * 4 + 3];
              if (a > 16) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX > minX && maxY > minY) {
            srcCtx.putImageData(imgData, 0, 0);
            const cropW = maxX - minX + 1;
            const cropH = maxY - minY + 1;
            const outCanvas = document.createElement('canvas');
            outCanvas.width = OUT_W;
            outCanvas.height = OUT_H;
            const outCtx = outCanvas.getContext('2d');
            outCtx.clearRect(0, 0, OUT_W, OUT_H);
            const scale = Math.min((OUT_W * 0.84) / cropW, (OUT_H * 0.78) / cropH);
            const drawW = Math.round(cropW * scale);
            const drawH = Math.round(cropH * scale);
            const dx = Math.round((OUT_W - drawW) / 2);
            const dy = Math.round(OUT_H - Math.round(OUT_H * 0.08) - drawH);
            outCtx.drawImage(srcCanvas, minX, minY, cropW, cropH, dx, dy, drawW, drawH);
            const pngUrl = outCanvas.toDataURL('image/png');
            if (pngUrl && pngUrl.startsWith('data:image/png')) return pngUrl;
          }
        }
      } finally {
        if (rt) rt.dispose();
        hiddenHelpers.forEach(function(h) { h.visible = true; });
        if (prevHighlight !== null && studioPeelPaintController) {
          studioPeelPaintController._opts.highlightEnabled = prevHighlight;
          if (typeof studioPeelPaintController._refreshHighlights === 'function') {
            studioPeelPaintController._refreshHighlights();
          }
        }
        scene3D.background = prevBg;
        renderer3D.setClearColor(prevClearColor, prevClearAlpha);
        renderer3D.setRenderTarget(prevTarget || null);
        if (camera3D) renderer3D.render(scene3D, camera3D);
      }
    }
    if (typeof studioAngleImages !== 'undefined' && studioAngleImages) {
      const angleImg = studioAngleImages.side || studioAngleImages[studioActiveAngle];
      if (angleImg && angleImg.startsWith('data:image/')) return angleImg;
    }
    if (studio3DModelReady && renderer3D && scene3D && camera3D && renderer3D.domElement) {
      const prevBg2 = scene3D.background;
      const prevClear2 = new THREE.Color();
      renderer3D.getClearColor(prevClear2);
      const prevAlpha2 = renderer3D.getClearAlpha();
      scene3D.background = null;
      renderer3D.setClearColor(0x000000, 0);
      renderer3D.render(scene3D, camera3D);
      const glUrl = renderer3D.domElement.toDataURL('image/png');
      scene3D.background = prevBg2;
      renderer3D.setClearColor(prevClear2, prevAlpha2);
      renderer3D.render(scene3D, camera3D);
      if (glUrl && glUrl.startsWith('data:image/')) return glUrl;
    }
    if (typeof canvas !== 'undefined' && canvas && typeof canvas.toDataURL === 'function') {
      const cUrl = canvas.toDataURL({ format: 'png' });
      if (cUrl && cUrl.startsWith('data:image/')) return cUrl;
    }
  } catch (err) {
    console.warn('[VAYELLE] Thumbnail capture skipped:', err);
  }
  return null;
}

async function saveDesign() {
  const name = document.getElementById('designName').value.trim() || 'My Custom ' + designState.shoe_name;

  // Build component_colors from studio3dMatLookup keys if available, else from legacyMap
  const urlP      = new URLSearchParams(window.location.search);
  const urlShoeId = urlP.get('shoe_id') || designState.shoe_id || '';
  const vayCfg    = (typeof vayelleGetConfig === 'function') ? (activeVayelleCfg || vayelleGetConfig(activeProductModelConfigId())) : null;
  let componentColors = {};
  if (designState.component_colors) {
    componentColors = Object.assign({}, designState.component_colors);
  } else if (vayCfg && studio3dMatLookup) {
    // Build from current compColors tracker
    if (typeof _studioCompColors !== 'undefined') componentColors = Object.assign({}, _studioCompColors);
  } else if (vayCfg) {
    // Build from legacyMap + designState.colors
    Object.keys(vayCfg.legacyMap || {}).forEach(function(lk) {
      const ck = vayCfg.legacyMap[lk];
      if (ck && designState.colors[lk]) componentColors[ck] = designState.colors[lk];
    });
  }

  if (studio3DDecos && studio3DModelReady) {
    reconcilePhysical3DDecosFromEngine();
  }

  const previewImage = captureStudioDesignThumbnail();
  const payload = {
    design_id: activeDesignId || null,
    design_name: name,
    shoe_id: designState.shoe_id,
    shoe_name: designState.shoe_name,
    component_colors: componentColors,
    design_state: {
      colors: designState.colors,
      component_colors: componentColors,
      component_gradients: Object.assign({}, designState.component_gradients || {}),
      material: designState.material,
      sole: designState.sole,
      fabric_json: canvas.toJSON(STUDIO_FABRIC_EXPORT_PROPS),
      decos: designState.decos,
      peel_off: Object.assign({}, designState.peel_off || {}),
      paint_art: Object.assign({}, designState.paint_art || {}),
      model_config_id: vayCfg ? (activeProductModelConfigId() || null) : null,
      model_version: '1.0',
      schema: 'vayelle_v1'
    },
    component_gradients: Object.assign({}, designState.component_gradients || {}),
    estimated_price: designState.estimated_price || designState.base_price,
    preview_image: previewImage,
    transparent_preview: Boolean(previewImage && previewImage.startsWith('data:image/png')),
  };

  try {
    const r = await fetch('/api/designs/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const d = await r.json();
    const msg = document.getElementById('saveMsg');
    if (d.success) {
      activeDesignId = d.design_id || activeDesignId;
      saveStudioDecoDraft();
      if (typeof VayellePeelPaint !== 'undefined') {
        VayellePeelPaint.saveDraft(designState.shoe_id, activeDesignId, { peel_off: designState.peel_off || {}, paint_art: designState.paint_art || {} });
      }
      msg.textContent = '✓ Design saved successfully! ID: ' + (d.design_id || '');
      msg.style.display = 'block';
      msg.style.background = '#d1fae5';
      msg.style.color = '#065f46';
      update3DLink(d.design_id);
      setTimeout(() => msg.style.display = 'none', 4000);
    } else {
      msg.textContent = d.error || 'Save failed. Please sign in first.';
      msg.style.background = '#fee2e2';
      msg.style.color = '#991b1b';
      msg.style.display = 'block';
      setTimeout(() => { msg.style.display = 'none'; }, 4000);
    }
  } catch(e) {
    console.error('Save error', e);
  }
}

// ── Colorblind Simulation ───────────────────────────────────────────────────
const CB_FILTERS = {
  none: '',
  protanopia: 'url(#cb-protanopia)',
  deuteranopia: 'url(#cb-deuteranopia)',
  tritanopia: 'url(#cb-tritanopia)',
  achromatopsia: 'grayscale(100%)'
};
function applyCBFilter(mode) {
  document.getElementById('fabricCanvas').style.filter = CB_FILTERS[mode] || '';
  const c3D = document.getElementById('studio3dCanvas');
  if (c3D) c3D.style.filter = CB_FILTERS[mode] || '';
}

let _studioPropPicker = null;
let _studioTabPicker = null;

function studioBuildFullPickerPayload() {
  const SWATCHES = allowedPalette.length ? allowedPalette : ['#FAF8F4', '#242321', '#C96337', '#747966', '#D4B996', '#365D89'];
  const componentsList = [];
  const currentColors = {};
  if (activeVayelleCfg && activeVayelleCfg.components) {
    Object.keys(activeVayelleCfg.components).forEach(function(key) {
      const def = activeVayelleCfg.components[key];
      let val = (designState.component_colors && designState.component_colors[key]) || null;
      if (!val && activeVayelleCfg.legacyMap) {
        Object.keys(activeVayelleCfg.legacyMap).forEach(function(lk) {
          if (activeVayelleCfg.legacyMap[lk] === key && designState.colors && designState.colors[lk]) {
            val = designState.colors[lk];
          }
        });
      }
      val = val || def.default || '#FFFFFF';
      componentsList.push({ key: key, label: def.label || key, color: val });
      currentColors[key] = val;
    });
  } else {
    const legacyDefs = [
      { key: 'upper', label: 'Upper' },
      { key: 'toe', label: 'Toe' },
      { key: 'heel', label: 'Heel' },
      { key: 'sole', label: 'Sole' },
      { key: 'laces', label: 'Laces' },
      { key: 'stripe', label: 'Stripe' }
    ];
    legacyDefs.forEach(function(d) {
      const val = (designState.colors && designState.colors[d.key]) || '#FFFFFF';
      componentsList.push({ key: d.key, label: d.label, color: val });
      currentColors[d.key] = val;
    });
  }
  const badgeEl = document.getElementById('vyPropsModeBadge');
  if (badgeEl) {
    const isWhole = Boolean(activeVayelleCfg && activeVayelleCfg.singleSurface) || componentsList.length <= 1;
    badgeEl.textContent = isWhole ? 'Whole-Shoe Tint' : (componentsList.length + ' Editable Parts');
  }
  return { componentsList: componentsList, currentColors: currentColors, quickSwatches: SWATCHES };
}

function studioComputeUprightUVRotation(hit) {
  try {
    if (!hit || !hit.face || !hit.object || !hit.object.geometry) return { rotation: 0, flipX: false };
    const geom = hit.object.geometry;
    const posAttr = geom.attributes.position;
    const uvAttr = geom.attributes.uv;
    if (!posAttr || !uvAttr) return { rotation: 0, flipX: false };
    const a = hit.face.a, b = hit.face.b, c = hit.face.c;
    const p0 = new THREE.Vector3().fromBufferAttribute(posAttr, a).applyMatrix4(hit.object.matrixWorld);
    const p1 = new THREE.Vector3().fromBufferAttribute(posAttr, b).applyMatrix4(hit.object.matrixWorld);
    const p2 = new THREE.Vector3().fromBufferAttribute(posAttr, c).applyMatrix4(hit.object.matrixWorld);
    const uv0 = new THREE.Vector2().fromBufferAttribute(uvAttr, a);
    const uv1 = new THREE.Vector2().fromBufferAttribute(uvAttr, b);
    const uv2 = new THREE.Vector2().fromBufferAttribute(uvAttr, c);
    const dp1 = p1.clone().sub(p0), dp2 = p2.clone().sub(p0);
    const faceN = new THREE.Vector3().crossVectors(dp1, dp2).normalize();
    const du1 = uv1.x - uv0.x, dv1 = uv1.y - uv0.y;
    const du2 = uv2.x - uv0.x, dv2 = uv2.y - uv0.y;
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-8) return { rotation: 0, flipX: false };
    const invDet = 1 / det;
    const dPdu = dp1.clone().multiplyScalar(dv2).addScaledVector(dp2, -dv1).multiplyScalar(invDet);
    const dPdv = dp2.clone().multiplyScalar(du1).addScaledVector(dp1, -du2).multiplyScalar(invDet);
    // Because canvas V increases downward (flipped from 3D +V), unflipped UV satisfies (dPdu x (-dPdv)) . faceN > 0
    const handedness = new THREE.Vector3().crossVectors(dPdu, dPdv.clone().negate()).dot(faceN);
    const flipX = handedness < 0;
    const up = new THREE.Vector3(0, 1, 0);
    const uy = dPdu.dot(up), vy = dPdv.dot(up);
    if (Math.hypot(uy, vy) < 1e-6) return { rotation: 0, flipX: flipX };
    const desiredRad = Math.atan2(uy, -vy);
    let rotDeg = Math.round((-desiredRad * 180) / Math.PI);
    if (flipX) rotDeg = -rotDeg;
    return { rotation: rotDeg, flipX: flipX };
  } catch (e) { return { rotation: 0, flipX: false }; }
}

function _studioHandlePickerChange(key, hex, meta) {
  designState.component_gradients = designState.component_gradients || {};
  if (meta && meta.mode === 'gradient' && meta.colorA && meta.colorB) {
    designState.component_gradients[key] = { colorA: meta.colorA, colorB: meta.colorB };
  } else {
    delete designState.component_gradients[key];
  }
  if (activeVayelleCfg && activeVayelleCfg.components && activeVayelleCfg.components[key]) {
    onStudioCompColorChange(key, hex);
  } else {
    setPartColor(key, hex);
  }
  persistStudioLiveColorState();
}

function studioInitFullColorPickers() {
  if (typeof VayelleStudioColorPicker === 'undefined') return;
  const propMount = document.getElementById('vyFullColorPickerMount');
  const tabMount = document.getElementById('vyColorsTabPickerMount');
  if (propMount && !_studioPropPicker) {
    _studioPropPicker = VayelleStudioColorPicker.create(propMount, { onChange: _studioHandlePickerChange });
  }
  if (tabMount && !_studioTabPicker) {
    _studioTabPicker = VayelleStudioColorPicker.create(tabMount, { onChange: _studioHandlePickerChange });
  }
  studioSyncFullColorPickers(null, null, true);
}

function studioSyncFullColorPickers(activeKey, activeHex, fullRebuild) {
  if (typeof VayelleStudioColorPicker === 'undefined') return;
  const pickers = [_studioPropPicker, _studioTabPicker].filter(Boolean);
  if (!pickers.length) return;
  if (fullRebuild || !activeKey) {
    const payload = studioBuildFullPickerPayload();
    pickers.forEach(function(p) {
      p.setData(payload.componentsList, payload.currentColors, payload.quickSwatches, activeKey || undefined);
    });
    return;
  }
  if (activeHex) {
    pickers.forEach(function(p) {
      p.syncColor(activeKey, activeHex);
    });
  }
}

function studioSyncQuickMaterialButtons() {
  const matBtns = Array.from(document.querySelectorAll('#materialSection .material-btn'));
  ['vyQuickMatMount', 'vyTabMatMount'].forEach(function(id) {
    const mount = document.getElementById(id);
    if (!mount) return;
    if (!matBtns.length) {
      mount.innerHTML = '<span style="font-size:.72rem;color:#5C5750;">No finishes configured.</span>';
      return;
    }
    const maxItems = id === 'vyQuickMatMount' ? 6 : matBtns.length;
    mount.innerHTML = '';
    matBtns.slice(0, maxItems).forEach(function(srcBtn) {
      const mid = srcBtn.dataset.mid;
      const isAvail = srcBtn.dataset.available !== 'false';
      const clone = document.createElement('button');
      clone.type = 'button';
      clone.className = 'vy-quick-mat-chip' + (designState.material === mid ? ' active' : '');
      clone.dataset.mid = mid;
      clone.disabled = !isAvail;
      clone.textContent = srcBtn.textContent.replace(/\s+/g, ' ').trim();
      clone.onclick = function() { studioSelectMaterial(mid); };
      mount.appendChild(clone);
    });
  });
}

function isStudioSoleProfileAvailable() {
  const rawGender = String((typeof SERVER_SHOE !== 'undefined' && SERVER_SHOE && (SERVER_SHOE.gender || SERVER_SHOE.audience_category)) || '').trim().toLowerCase();
  if (rawGender === 'women' || rawGender === 'woman' || rawGender === 'female' || rawGender === 'ladies') {
    return false;
  }
  if (typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.resolveShoeProfile === 'function') {
    const prof = VayelleDecoSync.resolveShoeProfile(typeof SERVER_SHOE !== 'undefined' ? SERVER_SHOE : null, activeVayelleCfg);
    if (prof && String(prof.gender || '').toLowerCase() === 'women') return false;
  }
  const soleConfigured = !activeVayelleCfg || activeVayelleCfg.supportsSoleProfile !== false;
  if (!soleConfigured) return false;
  if (studio3DModelReady) return studio3dSoleMeshes.length > 0;
  return true;
}

function studioSyncQuickSoleButtons() {
  const soleBtns = Array.from(document.querySelectorAll('#soleSection .material-btn'));
  const soleAvailable = isStudioSoleProfileAvailable();
  ['vyQuickSoleMount', 'vyTabSoleMount'].forEach(function(id) {
    const mount = document.getElementById(id);
    if (!mount) return;
    if (!soleAvailable) {
      mount.innerHTML = '<span class="vy-sole-unavailable-note" style="font-size:.76rem;color:#78716C;font-weight:500;">No sole profile available</span>';
      return;
    }
    if (!soleBtns.length) {
      mount.innerHTML = '<span style="font-size:.71rem;color:#5C5750;">No sole options available.</span>';
      return;
    }
    mount.innerHTML = '';
    soleBtns.forEach(function(srcBtn) {
      const sid = srcBtn.dataset.sid;
      const isAvail = srcBtn.dataset.available !== 'false';
      const clone = document.createElement('button');
      clone.type = 'button';
      clone.className = 'vy-quick-mat-chip' + (designState.sole === sid ? ' active' : '');
      clone.dataset.sid = sid;
      clone.disabled = !isAvail;
      clone.textContent = srcBtn.textContent.replace(/\s+/g, ' ').trim();
      clone.onclick = function() { studioSelectSole(sid); };
      mount.appendChild(clone);
    });
  });
}

function buildStudioComponentPanel() {
  const prodEl = document.getElementById('productColorControls');
  const legEl  = document.getElementById('legacyColorControls');
  const soleWrap = document.getElementById('soleOptionsWrap');
  const soleNote = document.getElementById('soleDisabledNote');
  const materialSection = document.getElementById('materialSection');
  const quickMatBlock = document.getElementById('vyQuickMatBlock');

  if (materialSection) {
    materialSection.style.display = activeVayelleCfg && activeVayelleCfg.supportsSurfaceMaterial === false ? 'none' : '';
  }
  if (quickMatBlock) {
    quickMatBlock.style.display = activeVayelleCfg && activeVayelleCfg.supportsSurfaceMaterial === false ? 'none' : '';
  }
  const soleAvailable = isStudioSoleProfileAvailable();
  const soleConfigured = !activeVayelleCfg || activeVayelleCfg.supportsSoleProfile !== false;
  const soleActuallyMapped = soleAvailable && soleConfigured && studio3DModelReady && studio3dSoleMeshes.length > 0;
  const soleUnavailable = !soleAvailable || !soleConfigured || (studio3DModelReady && studio3dSoleMeshes.length === 0);
  if (soleWrap) soleWrap.style.display = soleUnavailable ? 'none' : 'block';
  if (soleNote) {
    soleNote.style.display = soleActuallyMapped ? 'none' : 'block';
    soleNote.textContent = soleUnavailable
      ? 'No sole profile available'
      : 'Checking this shoe model for a separate editable outsole…';
  }
  studioSyncQuickSoleButtons();
  if (!activeVayelleCfg || !activeVayelleCfg.components || !prodEl) {
    if (legEl) legEl.style.display = 'block';
    studioSyncQuickMaterialButtons();
    studioSyncQuickSoleButtons();
    studioSyncFullColorPickers(null, null, true);
    return;
  }
  if (legEl) legEl.style.display = 'none';

  const SWATCHES = allowedPalette.length ? allowedPalette : ['#FAF8F4', '#242321', '#C96337', '#747966'];
  let html = '';
  Object.keys(activeVayelleCfg.components).forEach(function(key) {
    const def = activeVayelleCfg.components[key];
    const val = (designState.component_colors && designState.component_colors[key]) || def.default || '#FFFFFF';
    html += `<div class="color-row">
      <label data-comp-label="${key}" title="${key}">${def.label}</label>
      <input type="color" data-studio-comp="${key}" value="${val}" oninput="onStudioCompColorChange(this.dataset.studioComp, this.value)" onchange="onStudioCompColorChange(this.dataset.studioComp, this.value)">
      <input type="text" class="form-control vy-comp-hex-mini" data-studio-comp-hex="${key}" value="${String(val).toUpperCase()}" maxlength="7" aria-label="${def.label} HEX color" onchange="onStudioCompColorChange('${key}', this.value)">
      <div class="quick-swatches">
        ${SWATCHES.map((sw,index) => `<button type="button" class="swatch-dot" style="background:${sw};" onclick="onStudioCompColorChange('${key}','${sw}')" title="Preset ${index+1}: ${sw}" aria-label="Preset ${index+1}: ${sw}"></button>`).join('')}
      </div>
    </div>`;
  });
  prodEl.innerHTML = html;
  studioSyncQuickMaterialButtons();
  studioSyncQuickSoleButtons();
  studioSyncFullColorPickers(null, null, true);
}

window.onStudioCompColorChange = function(key, hex) {
  const norm = (typeof VayelleStudioColorPicker !== 'undefined' && VayelleStudioColorPicker.normalizeHex)
    ? VayelleStudioColorPicker.normalizeHex(hex)
    : (/^#[0-9A-F]{6}$/i.test(String(hex || '').trim()) ? String(hex).trim().toUpperCase() : null);
  if (!norm) return;
  if (!designState.component_colors) designState.component_colors = {};
  designState.component_colors[key] = norm;
  if (typeof _studioCompColors !== 'undefined') _studioCompColors[key] = norm;

  const inp = document.querySelector(`input[data-studio-comp="${key}"]`);
  if (inp) inp.value = norm;
  const hexInp = document.querySelector(`input[data-studio-comp-hex="${key}"]`);
  if (hexInp) hexInp.value = norm;

  // Sync back to legacy color keys if mapped
  if (activeVayelleCfg && activeVayelleCfg.legacyMap) {
    Object.keys(activeVayelleCfg.legacyMap).forEach(function(lk) {
      if (activeVayelleCfg.legacyMap[lk] === key) {
        designState.colors[lk] = norm;
        const legInp = document.getElementById('col-' + lk);
        if (legInp) legInp.value = norm;
      }
    });
  }

  renderShoe2D();
  if (is3DInitialized) update3DModelColors();
  if (typeof studioSyncCanvasEditorColorsUI === 'function') studioSyncCanvasEditorColorsUI();
  studioSyncFullColorPickers(key, norm);
  const keyLow = String(key || '').toLowerCase();
  if (!keyLow.includes('sole') && !keyLow.includes('lace') && !keyLow.includes('eyelet')) {
    syncStudioPrimaryColorToAiConcept(norm);
  }
  renderStudioSummarySwatches();
  persistStudioLiveColorState();
  calcPrice();
  update3DLink();
  if (typeof syncStudioURLState === 'function') syncStudioURLState();
};

let _studioUrlSyncTimer = null;
function syncStudioURLState() {
  clearTimeout(_studioUrlSyncTimer);
  _studioUrlSyncTimer = setTimeout(() => {
    try {
      const u = new URL(window.location.href);
      if (designState.shoe_id) u.searchParams.set('shoe_id', designState.shoe_id);
      if (designState.material) u.searchParams.set('material', designState.material);
      if (designState.sole) u.searchParams.set('sole_style', designState.sole);
      if (allowedPalette.length) u.searchParams.set('palette', allowedPalette.join(','));
      const c = designState.colors || {};
      ['upper', 'sole', 'toe', 'heel', 'laces', 'stripe'].forEach(k => {
        if (c[k]) u.searchParams.set(k, c[k]);
      });
      if (designState.component_colors && typeof designState.component_colors === 'object') {
        Object.keys(designState.component_colors).forEach(k => {
          if (designState.component_colors[k]) u.searchParams.set('comp_' + k, designState.component_colors[k]);
        });
      }
      window.history.replaceState({}, '', u.toString());
    } catch (e) {}
  }, 120);
}

function isStudioLive3DOpen() {
  const c3d = document.getElementById('container3D');
  return Boolean(c3d && c3d.style.display !== 'none');
}

function isStudio2DProductOpen() {
  const c2d = document.getElementById('container2D');
  return Boolean(c2d && c2d.style.display !== 'none' && !isStudioLive3DOpen());
}

function applyAiUpperColorTo3D(hex, soleHex) {
  if (!hex) return;
  const cleanSole = soleHex || (SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.secondary_color) || designState.colors.sole || '#18181B';
  designState.colors.upper = hex;
  designState.colors.heel = hex;
  designState.colors.sole = cleanSole;
  const colUpper = document.getElementById('col-upper');
  if (colUpper) colUpper.value = hex;
  const colHeel = document.getElementById('col-heel');
  if (colHeel) colHeel.value = hex;
  if (activeVayelleCfg && activeVayelleCfg.components) {
    if (!designState.component_colors) designState.component_colors = {};
    Object.keys(activeVayelleCfg.components).forEach(function(key) {
      const low = String(key).toLowerCase();
      let targetHex = hex;
      if (low.includes('insole') || low.includes('inner_base') || low.includes('cushion')) {
        targetHex = '#E7B39C';
      } else if (low.includes('lining') || low.includes('inner_side') || low.includes('inner')) {
        targetHex = '#E7D8C9';
      } else if (low.includes('sole') || low.includes('outsole') || low.includes('midsole') || low.includes('toppiece') || low.includes('top piece')) {
        targetHex = cleanSole;
      } else if (low.includes('lace') || low.includes('eyelet') || low.includes('hardware') || low.includes('metal') || low.includes('grill') || low.includes('tag') || low.includes('stripe') || low.includes('stitch')) {
        targetHex = (SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.accent_color) || designState.colors.stripe || '#D4AF37';
      }
      designState.component_colors[key] = targetHex;
      if (typeof _studioCompColors !== 'undefined') _studioCompColors[key] = targetHex;
      const inp = document.querySelector(`input[data-studio-comp="${key}"]`);
      if (inp) inp.value = targetHex;
    });
  }
  if (is3DInitialized) update3DModelColors();
  renderStudioSummarySwatches();
  update3DLink();
}

function syncStudioPrimaryColorToAiConcept(hex) {
  if (!studioAiConceptMode || !hex || typeof VayelleCanvasEditor === 'undefined' || !VayelleCanvasEditor.setAiTintColor) return;
  const picker = document.getElementById('aiConceptTintColor');
  const slider = document.getElementById('aiConceptTintStrength');
  if (picker && /^#[0-9A-F]{6}$/i.test(hex)) picker.value = hex;
  let pct = slider ? Number(slider.value) : 0;
  if (!pct || pct <= 0) {
    pct = 80;
    if (slider) slider.value = '80';
  }
  VayelleCanvasEditor.setAiTintColor(hex, pct / 100);
  update3DLink();
}

window.updateAiConceptTint = function(hex, strengthRatio) {
  if (!SERVER_AI_CONCEPT) return;
  studioAiConceptMode = true;
  if (!isStudioLive3DOpen() && !isStudio2DProductOpen() && typeof switchStudioMode === 'function') {
    switchStudioMode('canvas');
  }
  const picker = document.getElementById('aiConceptTintColor');
  const slider = document.getElementById('aiConceptTintStrength');
  const cleanHex = hex || (picker ? picker.value : (SERVER_AI_CONCEPT.primary_color || '#192841'));
  const ratio = (strengthRatio !== undefined && strengthRatio !== null) ? Number(strengthRatio) : ((slider ? Number(slider.value) : 80) / 100);
  if (picker && /^#[0-9A-F]{6}$/i.test(cleanHex)) picker.value = cleanHex;
  if (slider) slider.value = String(Math.round(ratio * 100));
  if (typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.setAiConceptImage) {
    if (!VayelleCanvasEditor.isAiConceptMode || !VayelleCanvasEditor.isAiConceptMode()) {
      VayelleCanvasEditor.setAiConceptImage(SERVER_AI_CONCEPT.image_url, { tintHex: cleanHex, tintStrength: ratio });
    } else {
      VayelleCanvasEditor.setAiTintColor(cleanHex, ratio);
    }
  }
  applyAiUpperColorTo3D(cleanHex);
};

window.onAiTintPickerChange = function(fromColorInput) {
  const picker = document.getElementById('aiConceptTintColor');
  const slider = document.getElementById('aiConceptTintStrength');
  if (!picker || !slider) return;
  let pct = Number(slider.value);
  if ((fromColorInput || document.activeElement === picker) && pct <= 0) {
    pct = 80;
    slider.value = '80';
  }
  updateAiConceptTint(picker.value, pct / 100);
};

window.resetAiConceptEdits = function() {
  if (!SERVER_AI_CONCEPT) return;
  studioAiConceptMode = true;
  const orig = SERVER_AI_CONCEPT.original_image_url || SERVER_AI_CONCEPT.image_url;
  SERVER_AI_CONCEPT.image_url = orig;
  const sidebarThumb = document.getElementById('studioAiSidebarThumb');
  if (sidebarThumb) sidebarThumb.src = orig;
  const picker = document.getElementById('aiConceptTintColor');
  const slider = document.getElementById('aiConceptTintStrength');
  if (picker && SERVER_AI_CONCEPT.primary_color) picker.value = SERVER_AI_CONCEPT.primary_color;
  if (slider) slider.value = '0';
  if (typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.resetAiTint) {
    VayelleCanvasEditor.setAiConceptImage(orig, { tintHex: null, tintStrength: 0, replaceOriginal: true });
  }
  applyAiUpperColorTo3D(SERVER_AI_CONCEPT.primary_color || '#192841', SERVER_AI_CONCEPT.secondary_color || '#18181B');
};

window.toggleStudioAiConceptMode = function() {
  if (!SERVER_AI_CONCEPT) return;
  studioAiConceptMode = !studioAiConceptMode;
  const toggleBtn = document.getElementById('studioAiModeToggleBtn');
  const angleThumbs = document.getElementById('studioAngleThumbs');
  const ceThumbs = document.getElementById('canvasEditorThumbs');
  if (studioAiConceptMode) {
    if (toggleBtn) toggleBtn.textContent = 'Switch to 3D Base Model';
    if (angleThumbs) angleThumbs.style.display = 'none';
    if (ceThumbs) ceThumbs.style.display = 'none';
    designState.shoe_name = SERVER_AI_CONCEPT.title || designState.shoe_name;
    document.getElementById('shoeTitle').textContent = designState.shoe_name;
    refreshStudioProductSummary();
    if (typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.setAiConceptImage) {
      VayelleCanvasEditor.setAiConceptImage(SERVER_AI_CONCEPT.image_url, { tintHex: null, tintStrength: 0 });
    }
    switchStudioMode('canvas');
  } else {
    if (toggleBtn) toggleBtn.textContent = 'Back to Selected AI Shoe';
    if (angleThumbs) angleThumbs.style.display = '';
    if (ceThumbs) ceThumbs.style.display = '';
    designState.shoe_name = (SERVER_SHOE && (SERVER_SHOE.shoe_name || SERVER_SHOE.name)) || designState.shoe_name;
    document.getElementById('shoeTitle').textContent = designState.shoe_name;
    refreshStudioProductSummary();
    if (typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.clearAiConceptImage) {
      VayelleCanvasEditor.clearAiConceptImage();
    }
    switchStudioMode('2d');
    if (typeof refreshStudioAngleGallery === 'function') refreshStudioAngleGallery();
  }
};

window.submitAiConceptModification = async function() {
  if (!SERVER_AI_CONCEPT) return;
  const input = document.getElementById('aiModifyPromptInput');
  const btn = document.getElementById('aiModifyApplyBtn');
  const statusEl = document.getElementById('aiModifyStatus');
  const instruction = (input && input.value ? input.value.trim() : '');
  if (!instruction) {
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.style.background = '#fee2e2';
      statusEl.style.color = '#b91c1c';
      statusEl.textContent = 'Type how you want to modify this shoe first.';
    }
    return;
  }
  if (btn) btn.disabled = true;
  if (statusEl) {
    statusEl.style.display = 'block';
    statusEl.style.background = '#eff6ff';
    statusEl.style.color = '#1d4ed8';
    statusEl.textContent = 'Editing your selected AI shoe… please wait…';
  }
  try {
    const r = await fetch('/api/outfit/modify-concept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ concept_id: SERVER_AI_CONCEPT.id, instruction })
    });
    const d = await r.json().catch(() => null);
    if (btn) btn.disabled = false;
    if (!r.ok || !d || !d.success || !d.concept || !d.concept.image_url) {
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.style.background = '#fee2e2';
        statusEl.style.color = '#b91c1c';
        statusEl.textContent = (d && d.error) || 'Could not modify the selected shoe.';
      }
      return;
    }
    SERVER_AI_CONCEPT.original_image_url = SERVER_AI_CONCEPT.original_image_url || SERVER_AI_CONCEPT.image_url;
    SERVER_AI_CONCEPT.image_url = d.concept.image_url;
    const sidebarThumb = document.getElementById('studioAiSidebarThumb');
    if (sidebarThumb) sidebarThumb.src = d.concept.image_url;
    const slider = document.getElementById('aiConceptTintStrength');
    if (slider) slider.value = '0';
    studioAiConceptMode = true;
    if (typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.setAiConceptImage) {
      VayelleCanvasEditor.setAiConceptImage(d.concept.image_url, { tintHex: null, tintStrength: 0 });
    }
    if (!isStudioLive3DOpen() && !isStudio2DProductOpen()) {
      switchStudioMode('canvas');
    }
    update3DLink();
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.style.background = '#f0fdf4';
      statusEl.style.color = '#15803d';
      statusEl.textContent = '✓ Updated your selected shoe.';
    }
  } catch (err) {
    if (btn) btn.disabled = false;
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.style.background = '#fee2e2';
      statusEl.style.color = '#b91c1c';
      statusEl.textContent = 'Network error while modifying the shoe.';
    }
    console.error(err);
  }
};

window.applyStudioAiConceptColors = function(conceptObj) {
  const c = conceptObj || SERVER_AI_CONCEPT;
  if (!c) return;
  const p = c.primary_color || '#192841';
  const s = c.secondary_color || '#18181B';
  const a = c.accent_color || '#D4AF37';
  const legacyMap = { upper: p, toe: p, heel: p, sole: s, laces: a, stripe: a };
  Object.keys(legacyMap).forEach(function(k) {
    designState.colors[k] = legacyMap[k];
    const el = document.getElementById('col-' + k);
    if (el) el.value = legacyMap[k];
  });
  if (activeVayelleCfg && activeVayelleCfg.components) {
    if (!designState.component_colors) designState.component_colors = {};
    Object.keys(activeVayelleCfg.components).forEach(function(key) {
      const low = String(key).toLowerCase();
      let targetHex = p;
      if (low.includes('sole') || low.includes('outsole') || low.includes('midsole') || low.includes('toppiece')) {
        targetHex = s;
      } else if (low.includes('lace') || low.includes('eyelet') || low.includes('hardware') || low.includes('grill') || low.includes('tag') || low.includes('stripe') || low.includes('stitch')) {
        targetHex = a;
      }
      designState.component_colors[key] = targetHex;
      if (typeof _studioCompColors !== 'undefined') _studioCompColors[key] = targetHex;
      const inp = document.querySelector(`input[data-studio-comp="${key}"]`);
      if (inp) inp.value = targetHex;
    });
  }
  if (studioAiConceptMode && !conceptObj) {
    updateAiConceptTint(p, 0.80);
  }
  renderShoe2D();
  if (is3DInitialized) update3DModelColors();
  if (typeof studioSyncCanvasEditorColorsUI === 'function') studioSyncCanvasEditorColorsUI();
  renderStudioSummarySwatches();
  persistStudioLiveColorState();
  calcPrice();
  update3DLink();
  if (typeof syncStudioURLState === 'function') syncStudioURLState();
};

window.placeAiConceptOnCanvas = function() {
  if (!SERVER_AI_CONCEPT || !SERVER_AI_CONCEPT.image_url) return;
  studioAiConceptMode = true;
  if (typeof switchStudioMode === 'function') {
    try { switchStudioMode('canvas'); } catch (e) {}
  }
  if (typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.setAiConceptImage) {
    VayelleCanvasEditor.setAiConceptImage(SERVER_AI_CONCEPT.image_url, { tintHex: null, tintStrength: 0 });
  }
};

window.applyAiConceptZardouzi = function() {
  if (!SERVER_AI_CONCEPT) return;
  const inLive3D = isStudioLive3DOpen();
  const in2DProd = isStudio2DProductOpen();

  // Always add matching 2D decoration to Canvas (also keeps 2D Product View synced)
  if (typeof VAYELLE_DESIGN_ASSETS !== 'undefined') {
    const preferred = Array.isArray(SERVER_AI_CONCEPT.recommended_decos) ? SERVER_AI_CONCEPT.recommended_decos : [];
    let asset = null;
    for (const id of preferred) {
      asset = VAYELLE_DESIGN_ASSETS.find(a => a.asset_id === id);
      if (asset) break;
    }
    if (!asset) {
      asset = VAYELLE_DESIGN_ASSETS.find(a => String(a.category || '').toLowerCase() === 'zardouzi');
    }
    if (asset && typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.addDecorationAsset) {
      if (studioAiConceptMode && SERVER_AI_CONCEPT.image_url && (!VayelleCanvasEditor.isAiConceptMode || !VayelleCanvasEditor.isAiConceptMode())) {
        VayelleCanvasEditor.setAiConceptImage(SERVER_AI_CONCEPT.image_url, { tintHex: null, tintStrength: 0 });
      }
      VayelleCanvasEditor.addDecorationAsset(asset);
    }
  }

  // When user is in Live 3D, stay in Live 3D and place a raised 3D Zardouzi/crystal craft emblem directly on the shoe
  if (inLive3D) {
    const pickAndPlace3D = function() {
      const candidates = ['zardozi_paisley', 'zardozi_medallion', 'zardozi_border', 'crystal_heel_wing_3d', 'rhinestone_cluster', 'pearl_rosette'];
      let found = null;
      for (const cid of candidates) {
        found = findStudio3DCraftItem(cid);
        if (found) break;
      }
      if (!found && Array.isArray(studio3DCraftManifest) && studio3DCraftManifest.length) {
        found = studio3DCraftManifest.find(i => /zardozi|crystal|rhinestone|pearl/i.test(String(i.category || '') + ' ' + String(i.name || ''))) || studio3DCraftManifest[0];
      }
      if (found && typeof addStudio3DCraftItem === 'function') {
        addStudio3DCraftItem(found.id);
      }
    };
    if (Array.isArray(studio3DCraftManifest) && studio3DCraftManifest.length) {
      pickAndPlace3D();
    } else if (typeof fetchStudio3DCraftManifest === 'function') {
      fetchStudio3DCraftManifest().then(pickAndPlace3D);
    }
    return;
  }

  if (!in2DProd && typeof switchStudioMode === 'function') {
    try { switchStudioMode('canvas'); } catch (e) {}
  }
};

// ── Gender-Based Shop Shoe Browser (Men / Women / Unisex) ────────────────────
let activeStudioGenderTab = 'Unisex';

function _normalizeStudioGender(rawGender) {
  const g = String(rawGender || '').trim().toLowerCase();
  if (g === 'men' || g === 'man' || g === 'male') return 'Men';
  if (g === 'women' || g === 'woman' || g === 'female') return 'Women';
  return 'Unisex';
}

function _isWholeShoeCatalogItem(shoe) {
  if (!shoe) return false;
  if (String(shoe.customization_mode || '').toLowerCase() === 'whole-shoe') return true;
  if (typeof vayelleGetConfig === 'function') {
    const cfg = vayelleGetConfig(shoe.model_config_id || shoe.shoe_id || shoe._id);
    if (cfg && cfg.singleSurface) return true;
  }
  return false;
}

window.selectStudioGenderCategory = function(gender) {
  activeStudioGenderTab = String(gender || '').trim().toLowerCase() === 'all' ? 'All' : _normalizeStudioGender(gender);
  document.querySelectorAll('#studioGenderTabs [data-gender-tab]').forEach(btn => {
    const isActive = btn.dataset.genderTab === activeStudioGenderTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
  renderStudioShoeBrowser();
};

function syncStudioShoeBrowserSelection(shoeId) {
  const current = CATALOG_SHOES.find(s => String(s._id) === String(shoeId) || String(s.shoe_id || '') === String(shoeId));
  if (current && activeStudioGenderTab !== 'All') {
    activeStudioGenderTab = _normalizeStudioGender(current.gender);
    document.querySelectorAll('#studioGenderTabs [data-gender-tab]').forEach(btn => {
      const isActive = btn.dataset.genderTab === activeStudioGenderTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
  }
  renderStudioShoeBrowser();
}

function renderStudioShoeBrowser() {
  const listEl = document.getElementById('studioShoeBrowserList');
  if (!listEl) return;
  const query = String((document.getElementById('studioShoeSearch') || {}).value || '').trim().toLowerCase();

  // Deduplicate by _id and count per gender
  const seen = new Set();
  const counts = { All: 0, Men: 0, Women: 0, Unisex: 0 };
  const deduped = [];
  CATALOG_SHOES.forEach(s => {
    const id = String(s._id || s.shoe_id || '');
    if (!id || seen.has(id)) return;
    seen.add(id);
    const g = _normalizeStudioGender(s.gender);
    counts.All += 1;
    counts[g] += 1;
    deduped.push({ shoe: s, id: id, gender: g });
  });

  document.querySelectorAll('#studioGenderTabs [data-gender-tab]').forEach(btn => {
    const g = btn.dataset.genderTab;
    btn.textContent = g === 'All' ? `All` : `${g}`;
    btn.title = `${g} (${counts[g] || 0})`;
  });

  const filtered = deduped.filter(entry => {
    if (activeStudioGenderTab !== 'All' && entry.gender !== activeStudioGenderTab) return false;
    if (!query) return true;
    const name = String(entry.shoe.shoe_name || entry.shoe.name || '').toLowerCase();
    return name.includes(query);
  });

  if (!filtered.length) {
    listEl.innerHTML = '<div style="grid-column:1/-1;font-size:.74rem;color:var(--text-muted);padding:10px 4px;">No shoes match this filter.</div>';
    return;
  }

  const activeId = String(designState.shoe_id || '');
  listEl.innerHTML = filtered.map(entry => {
    const s = entry.shoe;
    const name = String(s.shoe_name || s.name || entry.id);
    const thumb = s.showroom_preview || s.image_url || s.cloudinary_url || '/static/images/shoe-white.jpg';
    const isSelected = entry.id === activeId || String(s.shoe_id || '') === activeId;
    const modeLabel = _isWholeShoeCatalogItem(s) ? 'Whole' : 'Multi-Part';
    return `<button type="button" class="vy-shoe-tile${isSelected ? ' active' : ''}" onclick="switchStudioProduct('${entry.id.replace(/'/g, "\\'")}')">
      <span class="vy-shoe-tile-check" aria-hidden="true">✓</span>
      <span class="vy-shoe-tile-img"><img src="${thumb}" alt="${name}" loading="lazy"></span>
      <span class="vy-shoe-tile-name">${name}</span>
      <span class="vy-shoe-tile-meta">${modeLabel} · ৳${Number(s.base_price || 2500).toLocaleString('en-BD')}</span>
    </button>`;
  }).join('');
}

function initStudioShoeBrowser() {
  const initialGender = SERVER_SHOE ? _normalizeStudioGender(SERVER_SHOE.gender) : 'Unisex';
  activeStudioGenderTab = initialGender;
  syncStudioShoeBrowserSelection(designState.shoe_id);
}

// ── Page Initialization ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Read URL parameters if coming from Explore or Color Studio
  const urlP = new URLSearchParams(window.location.search);
  const urlColorKeys = new Set();
  ['upper', 'sole', 'toe', 'heel', 'laces', 'stripe'].forEach(k => {
    const val = urlP.get(k);
    if (val) {
      designState.colors[k] = val;
      const el = document.getElementById('col-' + k);
      if (el) el.value = val;
      // Color Studio supplies legacy part HEX values even though Flask also
      // builds an initial SERVER_DESIGN object. Always bridge those values to
      // the active model's actual component keys.
      if (activeVayelleCfg && activeVayelleCfg.legacyMap && activeVayelleCfg.legacyMap[k]) {
        if (!designState.component_colors) designState.component_colors = {};
        designState.component_colors[activeVayelleCfg.legacyMap[k]] = val;
        urlColorKeys.add(k);
      }
    }
  });
  urlP.forEach((val, key) => {
    if (key.startsWith('comp_')) {
      if (!designState.component_colors) designState.component_colors = {};
      designState.component_colors[key.slice(5)] = val;
    }
  });

  const urlMat = urlP.get('material');
  designState.material = getFirstSelectableMaterialSlug(urlMat || designState.material);
  const initMatOpt = getStudioMaterialOption(designState.material);
  designState.material_cost = initMatOpt ? Number(initMatOpt.extra_cost || 0) : 0;

  const urlSole = urlP.get('sole_style'); // `sole` is reserved for the legacy sole HEX color.
  designState.sole = getFirstSelectableSoleSlug(urlSole || designState.sole);
  const initSoleOpt = getStudioSoleOption(designState.sole);
  designState.sole_cost = initSoleOpt ? Number(initSoleOpt.extra_cost || 0) : 0;

  // Sync designState.colors from restored component_colors if applicable
  if (activeVayelleCfg && activeVayelleCfg.legacyMap && designState.component_colors) {
    Object.keys(activeVayelleCfg.legacyMap).forEach(function(lk) {
      const ck = activeVayelleCfg.legacyMap[lk];
      if (ck && designState.component_colors[ck] && !urlColorKeys.has(lk)) {
        designState.colors[lk] = designState.component_colors[ck];
      }
    });
  }
  if (SERVER_AI_CONCEPT && !urlP.get('design_id')) {
    designState.colors.upper = SERVER_AI_CONCEPT.primary_color || designState.colors.upper;
    designState.colors.sole = SERVER_AI_CONCEPT.secondary_color || designState.colors.sole;
  }

  // Restore active UI states
  const c = designState.colors;
  if (c.upper) document.getElementById('col-upper').value = c.upper;
  if (c.toe)   document.getElementById('col-toe').value   = c.toe;
  if (c.heel)  document.getElementById('col-heel').value  = c.heel;
  if (c.sole)  document.getElementById('col-sole').value  = c.sole;
  if (c.laces) document.getElementById('col-laces').value = c.laces;
  if (c.stripe)document.getElementById('col-stripe').value= c.stripe;

  buildStudioComponentPanel();
  if (typeof studioInitFullColorPickers === 'function') studioInitFullColorPickers();
  if (typeof renderStudio3DCraftPanel === 'function') renderStudio3DCraftPanel();
  if (typeof renderStudioPeelPaintPanel === 'function') renderStudioPeelPaintPanel();
  refreshStudioProductSummary();
  if (typeof initStudioShoeBrowser === 'function') initStudioShoeBrowser();
  if (typeof studioSyncQuickMaterialButtons === 'function') studioSyncQuickMaterialButtons();
  if (typeof studioSyncQuickSoleButtons === 'function') studioSyncQuickSoleButtons();

  document.querySelectorAll('#materialSection .material-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mid === designState.material);
  });
  document.querySelectorAll('#soleSection .material-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.sid === designState.sole);
  });

  // Restore saved decorations if fabric_json exists
  if (SERVER_DESIGN && SERVER_DESIGN.design_state && SERVER_DESIGN.design_state.fabric_json) {
    isHistorizing = true;
    canvas.loadFromJSON(SERVER_DESIGN.design_state.fabric_json, () => {
      canvas.renderAll();
      isHistorizing = false;
      canvas.getObjects().filter(o=>o.assetId).forEach(o=>{if(!o.assetPlacementId)o.assetPlacementId='placement-restored-'+Math.random().toString(36).slice(2,8);});
      const physRecords = (designState.decos || []).filter(d => d && d.layer_type === 'physical_3d');
      syncPhysical3DRecordsToFabric(physRecords);
      saveSnapshot();
      restore3DSurfaceDecals();
      refreshDesignLayerList();
    });
  } else {
    renderShoe2D();
    const physRecords = (designState.decos || []).filter(d => d && d.layer_type === 'physical_3d');
    syncPhysical3DRecordsToFabric(physRecords);
  }

  calcPrice();
  if (studioAiConceptMode && SERVER_AI_CONCEPT) {
    const urlUpperHex = urlP.get('upper') || SERVER_AI_CONCEPT.primary_color || '#192841';
    const urlSoleHex = urlP.get('sole') || SERVER_AI_CONCEPT.secondary_color || '#18181B';
    applyAiUpperColorTo3D(urlUpperHex, urlSoleHex);
    const paramTint = Number(urlP.get('tint_strength') || 0);
    const primaryUpper = String(SERVER_AI_CONCEPT.primary_color || '').toUpperCase();
    const incomingUpper = String(urlUpperHex || '').toUpperCase();
    const shouldInitTint = paramTint > 0 || (urlP.get('upper') && primaryUpper && incomingUpper !== primaryUpper);
    const initRatio = shouldInitTint ? (paramTint > 0 ? Math.min(1, paramTint / 100) : 0.80) : 0;
    const initTintHex = shouldInitTint ? urlUpperHex : null;
    if (shouldInitTint) {
      const picker = document.getElementById('aiConceptTintColor');
      const slider = document.getElementById('aiConceptTintStrength');
      if (picker && /^#[0-9A-F]{6}$/i.test(urlUpperHex)) picker.value = urlUpperHex;
      if (slider) slider.value = String(Math.round(initRatio * 100));
    }
    if (SERVER_AI_CONCEPT.image_url && typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.setAiConceptImage) {
      VayelleCanvasEditor.setAiConceptImage(SERVER_AI_CONCEPT.image_url, { tintHex: initTintHex, tintStrength: initRatio, replaceOriginal: true });
    }
    update3DLink(SERVER_DESIGN ? SERVER_DESIGN._id : null);
    if (typeof switchStudioMode === 'function') {
      switchStudioMode(window.location.hash === '#live3d' ? '3d' : 'canvas');
    }
  } else {
    update3DLink(SERVER_DESIGN ? SERVER_DESIGN._id : null);
    switchStudioGalleryTab('product');
    if (typeof switchStudioMode === 'function') {
      switchStudioMode('3d');
    }
  }
  fetchStudio3DCraftManifest();
  // Restore full Design Studio state (colors, charms, 3D decorations, text, decals) when returning from Painting Studio
  try {
    const rawRoundtrip = sessionStorage.getItem('vayelle_studio_roundtrip_state');
    const urlP_rt = new URLSearchParams(window.location.search);
    const hasReturnPaint = Boolean(urlP_rt.get('paint_id') || urlP_rt.get('from_paint') || urlP_rt.get('from_viewer'));
    const curShoeId = String((designState && designState.shoe_id) || (typeof SERVER_SHOE !== 'undefined' && SERVER_SHOE && (SERVER_SHOE._id || SERVER_SHOE.shoe_id)) || '');
    const curCfgId = String((typeof activeProductModelConfigId === 'function' ? activeProductModelConfigId() : '') || (activeVayelleCfg && (activeVayelleCfg.configId || activeVayelleCfg.id)) || '');
    if (hasReturnPaint) {
      let rt = null;
      if (rawRoundtrip) {
        try { rt = JSON.parse(rawRoundtrip); } catch (e) {}
      }
      if (!rt) {
        rt = loadStudioLiveColorState(curShoeId, curCfgId);
      }
      const rtShoeMatch = rt && (!rt.shoe_id || String(rt.shoe_id) === curShoeId || (rt.model_config_id && (String(rt.model_config_id) === curShoeId || String(rt.model_config_id) === curCfgId)));
      if (rt && rtShoeMatch) {
        if (rawRoundtrip && urlP_rt.get('paint_id')) sessionStorage.removeItem('vayelle_studio_roundtrip_state');
        if (rt.colors && typeof rt.colors === 'object') {
          designState.colors = Object.assign({}, designState.colors || {}, rt.colors);
          ['upper', 'toe', 'heel', 'sole', 'laces', 'stripe'].forEach(k => {
            const el = document.getElementById('col-' + k);
            if (el && designState.colors[k] && /^#[0-9a-f]{6}$/i.test(designState.colors[k])) el.value = designState.colors[k];
          });
        }
        if (rt.component_colors && typeof rt.component_colors === 'object') {
          designState.component_colors = Object.assign({}, designState.component_colors || {}, rt.component_colors);
          if (typeof _studioCompColors !== 'undefined') Object.assign(_studioCompColors, rt.component_colors);
          // Also sync legacyMap colors back to designState.colors & inputs if rt.colors wasn't set
          if (activeVayelleCfg && activeVayelleCfg.legacyMap) {
            Object.keys(activeVayelleCfg.legacyMap).forEach(lk => {
              const ck = activeVayelleCfg.legacyMap[lk];
              const v = ck && rt.component_colors[ck];
              if (v && /^#[0-9a-f]{6}$/i.test(v)) {
                designState.colors[lk] = v;
                const el = document.getElementById('col-' + lk);
                if (el) el.value = v;
              }
            });
          }
        }
        if (rt.component_gradients && typeof rt.component_gradients === 'object') {
          designState.component_gradients = Object.assign({}, rt.component_gradients);
        }
        if (rt.color) designState.color = rt.color;
        if (rt.sole_color) designState.sole_color = rt.sole_color;
        if (rt.laces_color) designState.laces_color = rt.laces_color;
        if (rt.material) designState.material = rt.material;
        if (rt.sole) designState.sole = rt.sole;
        if (rt.peel_off && typeof rt.peel_off === 'object' && Object.keys(rt.peel_off).length) {
          designState.peel_off = Object.assign({}, rt.peel_off);
        }
        if (rt.paint_art && typeof rt.paint_art === 'object' && Object.keys(rt.paint_art).length) {
          designState.paint_art = Object.assign({}, rt.paint_art);
        }
        if ((rt.peel_off && Object.keys(rt.peel_off).length) || (rt.paint_art && Object.keys(rt.paint_art).length)) {
          if (typeof VayellePeelPaint !== 'undefined' && typeof VayellePeelPaint.saveDraft === 'function') {
            VayellePeelPaint.saveDraft(designState.shoe_id, activeDesignId, {
              peel_off: designState.peel_off || {},
              paint_art: designState.paint_art || {}
            });
          }
          const _applyRestoredPeelPaint = () => {
            if (typeof studioPeelPaintController !== 'undefined' && studioPeelPaintController) {
              studioPeelPaintController.setState({
                peel_off: designState.peel_off || {},
                paint_art: designState.paint_art || {}
              });
              if (typeof renderStudioPeelPaintPanel === 'function') renderStudioPeelPaintPanel();
            } else {
              setTimeout(_applyRestoredPeelPaint, 250);
            }
          };
          setTimeout(_applyRestoredPeelPaint, 300);
        }
        if (Array.isArray(rt.decos) && rt.decos.length) {
          designState.decos = rt.decos;
          window._pendingRestoredRoundtripDecos = rt.decos;
        }
        // Always re-apply restored colors, links, and (if present) decos once the 3D model is ready
        const _applyRestoredState = () => {
          if (typeof studio3DModelReady !== 'undefined' && studio3DModelReady) {
            if (Array.isArray(rt.decos) && rt.decos.length) {
              if (typeof studioHydratePhysical3DDecos === 'function') studioHydratePhysical3DDecos(rt.decos);
              if (typeof studioRefreshAllUVOverlays === 'function') studioRefreshAllUVOverlays();
              if (typeof refreshDesignLayerList === 'function') refreshDesignLayerList();
            }
            if (typeof update3DModelColors === 'function') update3DModelColors();
            if (typeof calcPrice === 'function') calcPrice();
            if (typeof update3DLink === 'function') update3DLink(activeDesignId);
          } else {
            setTimeout(_applyRestoredState, 250);
          }
        };
        setTimeout(_applyRestoredState, 300);
        if (typeof update3DLink === 'function') update3DLink(activeDesignId);
      }
    }
  } catch (rtErr) {
    console.warn('[Studio] Could not restore roundtrip state:', rtErr);
  }
  const initialPaintId = new URLSearchParams(window.location.search).get('paint_id') || (designState && designState.paint_id) || '';
  if (initialPaintId && typeof switchStudioMode === 'function') {
    switchStudioMode('3d');
  }
  if (PEEL_OFF_WORKSPACE) {
    const ppTabBtn = document.querySelector('[data-studio-tab="peel-paint"]');
    if (ppTabBtn) studioWorkspaceTab('peel-paint', ppTabBtn);
    if (typeof switchStudioMode === 'function') {
      switchStudioMode('3d');
    }
  }
});

// ── Unified 3D Craft & Brand Logos Catalog + Bidirectional 2D ↔ 3D Sync ──────
let studio3DCraftManifest = [];
let studio3DCraftCategory = 'all';
let studio3DCraftShowAll = false;
let selectedCraft3DItem = null;
let _isSyncingPhysical3DFrom3D = false;
let _isHydratingStudio3D = false;
let _studioPhysical3DFabricTimer = null;
const _loadingPhysical3DFabricIds = new Set();

function findStudio3DCraftItem(itemId) {
  if (!itemId) return null;
  const fromLocal = studio3DCraftManifest.find(i => i.id === itemId);
  if (fromLocal) return fromLocal;
  if (studio3DDecos && typeof studio3DDecos.findManifestItem === 'function') {
    return studio3DDecos.findManifestItem(itemId);
  }
  return null;
}

function fetchStudio3DCraftManifest() {
  if (studio3DCraftManifest.length) {
    renderStudio3DCraftPanel();
    return Promise.resolve(studio3DCraftManifest);
  }
  return fetch('/static/models/decorations/manifest.json', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(data => {
      const list = Array.isArray(data) ? data : (Array.isArray(data && data.decorations) ? data.decorations : []);
      studio3DCraftManifest = list;
      renderStudio3DCraftPanel();
      return list;
    })
    .catch(err => {
      console.warn('[VAYELLE Studio] Could not load 3D craft manifest:', err);
      if (studio3DDecos && typeof studio3DDecos.getManifest === 'function') {
        studio3DCraftManifest = studio3DDecos.getManifest();
        renderStudio3DCraftPanel();
      }
      return studio3DCraftManifest;
    });
}

function getStudioShoeProfile() {
  const product = (typeof getActiveCatalogProduct === 'function' ? getActiveCatalogProduct() : null) || SERVER_SHOE || {};
  if (typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.resolveShoeProfile === 'function') {
    return VayelleDecoSync.resolveShoeProfile(product, activeVayelleCfg);
  }
  return { profileKey: 'unisex_sneakers', label: 'Unisex Sneakers', gender: 'Unisex', category: 'Sneakers' };
}

function toggleStudio3DCraftShowAll(checked) {
  studio3DCraftShowAll = Boolean(checked);
  renderStudio3DCraftPanel();
}

function filterStudio3DCraftCategory(cat) {
  studio3DCraftCategory = cat || 'all';
  renderStudio3DCraftPanel();
}

function renderStudio3DCraftPanel() {
  const grid = document.getElementById('studio3DCraftGrid');
  const catsRow = document.getElementById('studio3DCraftCats');
  const badge = document.getElementById('studio3DCraftProfileBadge');
  if (!grid) return;

  const profile = getStudioShoeProfile();
  if (badge) {
    badge.textContent = studio3DCraftShowAll ? 'All Styles' : ('Curated: ' + profile.label);
  }

  const compatible = (typeof VayelleDecoSync !== 'undefined')
    ? VayelleDecoSync.filterManifest(studio3DCraftManifest, profile, studio3DCraftShowAll)
    : studio3DCraftManifest.slice();

  const catLabels = {
    all: 'All',
    charms: 'Charms',
    animation: 'Animation',
    logos: 'Logos',
    patterns: 'Patterns',
    floral: 'Floral',
    embroidery: 'Embroidery',
    pearls: 'Pearls',
    zardozi: 'Zardozi',
    rhinestones: 'Gems',
    bows: 'Bows',
    fur: 'Fur',
    formal: 'Formal'
  };
  const catIcons = {
    all: '✨',
    charms: '🔗',
    animation: '🎬',
    logos: '🏷',
    patterns: '◫',
    floral: '✿',
    embroidery: '🧵',
    pearls: '○',
    zardozi: '♛',
    rhinestones: '◆',
    bows: '⋈',
    fur: '☁',
    formal: '✦'
  };
  const catOrder = ['all', 'charms', 'animation', 'logos', 'patterns', 'floral', 'embroidery', 'pearls', 'zardozi', 'rhinestones', 'bows', 'fur', 'formal'];
  const foundSet = new Set(['all']);
  compatible.forEach(item => {
    if (item && item.category) foundSet.add(item.category);
  });
  const availCats = catOrder.filter(c => foundSet.has(c)).concat([...foundSet].filter(c => !catOrder.includes(c)));
  if (!availCats.includes(studio3DCraftCategory)) studio3DCraftCategory = 'all';

  if (catsRow) {
    catsRow.innerHTML = '';
    availCats.forEach(cat => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'design-category-btn vy-craft-chip' + (cat === studio3DCraftCategory ? ' active' : '');
      b.dataset.craftCat = cat;
      const ico = catIcons[cat] ? catIcons[cat] + ' ' : '';
      b.textContent = ico + (catLabels[cat] || (cat.charAt(0).toUpperCase() + cat.slice(1)));
      b.onclick = () => filterStudio3DCraftCategory(cat);
      catsRow.appendChild(b);
    });
  }

  const visibleItems = studio3DCraftCategory === 'all'
    ? compatible
    : compatible.filter(item => item.category === studio3DCraftCategory);

  grid.innerHTML = '';
  if (!visibleItems.length) {
    grid.innerHTML = '<div style="font-size:.75rem;color:#64748B;grid-column:1/-1;padding:12px 0;">No items match this filter. Toggle <strong>Show All</strong> to browse everything.</div>';
    return;
  }

  visibleItems.forEach(item => {
    const card = document.createElement('div');
    card.className = 'craft-3d-card vy-craft-tile';
    card.draggable = true;
    card.title = item.description || item.name;
    const thumbUrl = item.preview_2d_url || item.svg_url || '';

    const thumb = document.createElement('div');
    thumb.className = 'craft-3d-thumb vy-craft-tile-thumb';
    const img = document.createElement('img');
    img.src = thumbUrl;
    img.alt = item.name;
    img.loading = 'lazy';
    thumb.appendChild(img);

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'craft-3d-add-btn vy-craft-fab';
    addBtn.textContent = '+';
    addBtn.setAttribute('aria-label', 'Add ' + item.name);
    addBtn.addEventListener('click', e => {
      e.stopPropagation();
      addStudio3DCraftItem(item.id);
    });
    thumb.appendChild(addBtn);

    const nameEl = document.createElement('span');
    nameEl.className = 'craft-3d-name vy-craft-tile-name';
    nameEl.textContent = item.name;

    card.addEventListener('dragstart', e => {
      selectedCraft3DItem = item;
      selectedDesignAsset = null;
      document.querySelectorAll('#designAssetsGrid .design-asset-card.selected').forEach(c => c.classList.remove('selected'));
      if (e.dataTransfer) {
        e.dataTransfer.setData('text/plain', 'craft3d:' + item.id);
        e.dataTransfer.effectAllowed = 'copy';
      }
      setDesignPlacementHint('Dragging ' + item.name + '. Drop directly on the shoe in Product View, Live 3D, or Canvas.');
    });
    card.addEventListener('dragend', () => { selectedCraft3DItem = null; });
    card.addEventListener('click', () => addStudio3DCraftItem(item.id));

    card.append(thumb, nameEl);
    grid.appendChild(card);
  });
}

function saveStudioDecoDraft() {
  if (typeof VayelleDecoSync === 'undefined') return;
  if (!activeDesignId) return;
  VayelleDecoSync.saveDraft(designState.shoe_id, activeDesignId, designState.decos || []);
}

function reconcilePhysical3DDecosFromEngine() {
  if (!studio3DDecos) return [];
  const phys3D = studio3DDecos.serializeRecords(designState.shoe_id);
  const nonPhys3D = (designState.decos || []).filter(d => d && d.layer_type !== 'physical_3d');
  designState.decos = nonPhys3D.concat(phys3D);
  if (typeof VayelleState !== 'undefined') VayelleState.setDecos(designState.decos);
  return phys3D;
}

function project3DRecordToCanvasPoint(rec) {
  const cw = (canvas && canvas.getWidth()) || 560;
  const ch = (canvas && canvas.getHeight()) || 380;
  const fallback = { x: cw * 0.5, y: ch * 0.48 };
  if (!rec || !shoe3DGroup || !camera3D) return fallback;

  let worldPt = null;
  if (studio3DDecos && typeof studio3DDecos._findInstanceById === 'function') {
    const inst = studio3DDecos._findInstanceById(rec.id);
    if (inst && inst.targetMesh && inst.localAnchor) {
      inst.targetMesh.updateMatrixWorld(true);
      worldPt = inst.localAnchor.clone().applyMatrix4(inst.targetMesh.matrixWorld);
    }
  }
  if (!worldPt && rec.target_mesh && Array.isArray(rec.local_anchor) && rec.local_anchor.length >= 3) {
    const mesh = studioFindMeshByName(rec.target_mesh);
    if (mesh) {
      mesh.updateMatrixWorld(true);
      worldPt = new THREE.Vector3(Number(rec.local_anchor[0]) || 0, Number(rec.local_anchor[1]) || 0, Number(rec.local_anchor[2]) || 0).applyMatrix4(mesh.matrixWorld);
    }
  }
  if (!worldPt) return fallback;

  const camState = studioCameraForAngle(studioActiveAngle || 'side', { width: cw, height: ch });
  const ndc = worldPt.clone().project(camera3D);
  if (camState) camState.restore();
  return {
    x: Math.max(40, Math.min(cw - 40, (ndc.x + 1) * 0.5 * cw)),
    y: Math.max(40, Math.min(ch - 40, (1 - ndc.y) * 0.5 * ch))
  };
}

function applyFabricTintFilter(obj, hex) {
  if (!obj) return;
  obj.filters = [];
  if (hex && typeof fabric !== 'undefined' && fabric.Image && fabric.Image.filters && fabric.Image.filters.BlendColor) {
    obj.filters.push(new fabric.Image.filters.BlendColor({ color: hex, mode: 'tint', alpha: 0.78 }));
  }
  if (typeof obj.applyFilters === 'function') obj.applyFilters();
  obj.set('tintColor', hex || null);
}

function syncPhysical3DRecordsToFabric(records, pointOverrideById, forceReprojectIds) {
  if (!canvas) return;
  const list = Array.isArray(records) ? records : [];
  const activeIds = new Set(list.map(r => r.id));

  _isSyncingPhysical3DFrom3D = true;
  try {
    canvas.getObjects()
      .filter(o => o.layerType === 'physical_3d' && (!o.decoRecordId || !activeIds.has(o.decoRecordId)))
      .forEach(o => canvas.remove(o));

    list.forEach(rec => {
      if (!rec || !rec.id) return;
      if (rec.product_id && designState.shoe_id && String(rec.product_id) !== String(designState.shoe_id)) return;

      const existing = canvas.getObjects().find(o => o.layerType === 'physical_3d' && o.decoRecordId === rec.id);
      const item = findStudio3DCraftItem(rec.item_id || rec.asset_id);
      const imgUrl = (item && (item.preview_2d_url || item.svg_url)) || ('/static/designs/previews_3d/' + (rec.item_id || rec.asset_id) + '.png');
      const relScale = Number(rec.scale) || 1.0;
      const rot = Number(rec.rotation) || 0;
      const vis = rec.visible !== false;

      if (existing) {
        const baseScale = existing.baseScale2D || Math.max(0.08, Math.min(1.2, 72 / Math.max(1, existing.width || 72)));
        existing.baseScale2D = baseScale;
        const updates = {
          scaleX: baseScale * relScale,
          scaleY: baseScale * relScale,
          angle: rot,
          visible: vis,
          layerHidden: !vis
        };
        if (forceReprojectIds && forceReprojectIds.has(rec.id)) {
          const projected = project3DRecordToCanvasPoint(rec);
          updates.left = projected.x;
          updates.top = projected.y;
          rec.canvas_state = { left: projected.x, top: projected.y, scaleX: updates.scaleX, scaleY: updates.scaleY, angle: rot };
          if (studio3DDecos) studio3DDecos.setCanvasStateForId(rec.id, rec.canvas_state);
        } else if (rec.canvas_state && Number.isFinite(Number(rec.canvas_state.left)) && Number.isFinite(Number(rec.canvas_state.top))) {
          updates.left = Number(rec.canvas_state.left);
          updates.top = Number(rec.canvas_state.top);
        }
        existing.set(updates);
        if ((existing.tintColor || null) !== (rec.tint || null)) {
          applyFabricTintFilter(existing, rec.tint || null);
        }
        existing.setCoords();
        return;
      }

      if (_loadingPhysical3DFabricIds.has(rec.id)) return;
      _loadingPhysical3DFabricIds.add(rec.id);

      fabric.Image.fromURL(imgUrl, function(img) {
        _loadingPhysical3DFabricIds.delete(rec.id);
        if (!img || !canvas) return;
        const stillActive = (designState.decos || []).some(d => d && d.layer_type === 'physical_3d' && d.id === rec.id);
        if (!stillActive) return;
        if (canvas.getObjects().some(o => o.layerType === 'physical_3d' && o.decoRecordId === rec.id)) return;

        const baseScale = Math.max(0.08, Math.min(1.2, 72 / Math.max(1, img.width || 1)));
        const pt = (pointOverrideById && pointOverrideById[rec.id])
          || (rec.canvas_state && Number.isFinite(Number(rec.canvas_state.left)) && Number.isFinite(Number(rec.canvas_state.top))
              ? { x: Number(rec.canvas_state.left), y: Number(rec.canvas_state.top) }
              : project3DRecordToCanvasPoint(rec));

        img.set({
          left: pt.x,
          top: pt.y,
          originX: 'center',
          originY: 'center',
          scaleX: baseScale * relScale,
          scaleY: baseScale * relScale,
          angle: rot,
          visible: vis,
          layerHidden: !vis,
          cornerColor: '#b88b43',
          borderColor: '#b88b43',
          transparentCorners: false,
          selectable: true,
          evented: true,
          objectCaching: false,
          shadow: new fabric.Shadow({ color: 'rgba(15,23,42,.18)', blur: 4, offsetX: 1, offsetY: 2 }),
          layerType: 'physical_3d',
          decoRecordId: rec.id,
          itemId: rec.item_id || rec.asset_id,
          layerName: rec.name || (item && item.name) || '3D Craft',
          tintColor: rec.tint || null,
          baseScale2D: baseScale
        });
        if (rec.tint) applyFabricTintFilter(img, rec.tint);
        img.setCoords();

        isHistorizing = true;
        canvas.add(img);
        isHistorizing = false;
        canvas.renderAll();

        if (!rec.canvas_state && studio3DModelReady && shoe3DGroup && studio3DDecos) {
          const cs = { left: img.left, top: img.top, scaleX: img.scaleX, scaleY: img.scaleY, angle: img.angle || 0 };
          rec.canvas_state = cs;
          studio3DDecos.setCanvasStateForId(rec.id, cs);
          saveStudioDecoDraft();
        }
        refreshDesignLayerList();
        calcPrice();
      }, { crossOrigin: 'anonymous' });
    });

    canvas.renderAll();
  } finally {
    _isSyncingPhysical3DFrom3D = false;
  }
}

async function addStudio3DCraftItem(itemId, options) {
  options = options || {};
  const item = findStudio3DCraftItem(itemId);
  if (!item) return null;

  const recordId = options.id || ('deco3d_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
  const ready = await studioWaitForModelReady();
  if (!ready || !studio3DDecos) {
    setDesignPlacementHint('3D shoe model is not ready yet for ' + item.name + '.', true);
    return null;
  }

  try {
    let inst = null;
    const placeOpts = {
      id: recordId,
      productId: designState.shoe_id,
      canvasState: options.canvasPoint ? { left: options.canvasPoint.x, top: options.canvasPoint.y } : null,
      select: true,
      silent: true
    };
    if (options.hit && options.hit.object && options.hit.point) {
      const wn = new THREE.Vector3(0, 0, 1);
      if (options.hit.face && options.hit.face.normal) {
        wn.copy(options.hit.face.normal).transformDirection(options.hit.object.matrixWorld).normalize();
      }
      if (camera3D) {
        const toCam = camera3D.position.clone().sub(options.hit.point);
        if (wn.dot(toCam) < 0) wn.negate();
      }
      inst = await studio3DDecos.placeDecorationAtHit(item, options.hit.object, options.hit.point, wn, 'custom', placeOpts);
    } else {
      let targetZone = options.zone || item.default_zone || 'outer_side';
      if (options.canvasPoint && !options.hit) {
        const cw = (canvas && canvas.getWidth()) || 560;
        const ch = (canvas && canvas.getHeight()) || 380;
        const hit = studioRaycastForPhysical3D(options.canvasPoint.x, options.canvasPoint.y, { left: 0, top: 0, width: cw, height: ch }, true);
        if (hit) {
          const wn = new THREE.Vector3(0, 0, 1);
          if (hit.face && hit.face.normal) wn.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
          inst = await studio3DDecos.placeDecorationAtHit(item, hit.object, hit.point, wn, 'custom', placeOpts);
        }
      }
      if (!inst) {
        try {
          inst = await studio3DDecos.placeOnZone(item, targetZone, placeOpts);
        } catch (zoneErr) {
          if (targetZone !== 'toe_box') {
            console.warn('[VAYELLE Studio] Retrying 3D craft placement on toe_box after zone miss:', targetZone, zoneErr);
            inst = await studio3DDecos.placeOnZone(item, 'toe_box', placeOpts);
          } else {
            throw zoneErr;
          }
        }
      }
    }

    const physRecords = reconcilePhysical3DDecosFromEngine();
    const overrideMap = {};
    if (options.canvasPoint) overrideMap[recordId] = options.canvasPoint;
    syncPhysical3DRecordsToFabric(physRecords, overrideMap);
    saveStudioDecoDraft();
    renderStudio3DDecoControls(studio3DDecos.getSelectedInstance());
    refreshDesignLayerList();
    refreshStudioAngleGallery();
    calcPrice();
    saveSnapshot();
    update3DLink(activeDesignId);
    setDesignPlacementHint('Added ' + item.name + ' in 2D and 3D.');
    return inst;
  } catch (err) {
    console.warn('[VAYELLE Studio] Failed to place 3D craft item:', err);
    setDesignPlacementHint('Could not place ' + item.name + ' on this shoe surface.', true);
    return null;
  }
}

function queuePhysical3DFabricSync(obj, syncPosition) {
  if (!obj || obj.layerType !== 'physical_3d' || !obj.decoRecordId) return;
  if (_studioPhysical3DFabricTimer) clearTimeout(_studioPhysical3DFabricTimer);
  _studioPhysical3DFabricTimer = setTimeout(() => {
    studioSyncPhysical3DFabricTo3D(obj, syncPosition);
  }, 140);
}

function studioSyncPhysical3DFabricTo3D(obj, syncPosition) {
  if (!obj || !obj.decoRecordId || !studio3DDecos || !studio3DModelReady) return;
  const baseScale = obj.baseScale2D || Math.max(0.08, Math.min(1.2, 72 / Math.max(1, obj.width || 72)));
  obj.baseScale2D = baseScale;
  const relScale = Math.max(0.35, Math.min(2.5, (Number(obj.scaleX) || baseScale) / baseScale));
  let rot = Number(obj.angle) || 0;
  while (rot > 180) rot -= 360;
  while (rot < -180) rot += 360;
  const cs = {
    left: obj.left,
    top: obj.top,
    scaleX: obj.scaleX,
    scaleY: obj.scaleY,
    angle: rot,
    width: obj.width,
    height: obj.height
  };
  const patch = {
    scale: relScale,
    rotation: rot,
    tint: obj.tintColor || null,
    visible: obj.visible !== false,
    canvas_state: cs,
    silent: true
  };

  if (syncPosition && shoe3DGroup && camera3D && canvas) {
    const center = (typeof obj.getCenterPoint === 'function') ? obj.getCenterPoint() : { x: Number(obj.left) || 0, y: Number(obj.top) || 0 };
    const cw = canvas.getWidth() || 560;
    const ch = canvas.getHeight() || 380;
    const hit = studioRaycastForPhysical3D(center.x, center.y, { left: 0, top: 0, width: cw, height: ch }, true);
    if (hit && hit.object && hit.point) {
      hit.object.updateMatrixWorld(true);
      const wn = new THREE.Vector3(0, 0, 1);
      if (hit.face && hit.face.normal) {
        wn.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
      }
      const inv = new THREE.Matrix4().copy(hit.object.matrixWorld).invert();
      const lAnchor = hit.point.clone().applyMatrix4(inv);
      const lNorm = hit.point.clone().add(wn).applyMatrix4(inv).sub(lAnchor).normalize();
      patch.target_mesh = hit.object.name || null;
      patch.local_anchor = [lAnchor.x, lAnchor.y, lAnchor.z];
      patch.local_normal = [lNorm.x, lNorm.y, lNorm.z];
      patch.zone = 'custom';
    }
  }

  studio3DDecos.updateById(obj.decoRecordId, patch);
  reconcilePhysical3DDecosFromEngine();
  saveStudioDecoDraft();
  renderStudio3DDecoControls(studio3DDecos.getSelectedInstance());
  refreshDesignLayerList();
  refreshStudioAngleGallery();
  update3DLink(activeDesignId);
}

function onStudio3DDecosSelected(selected) {
  renderStudio3DDecoControls(selected);
  if (_isHydratingStudio3D || !canvas) return;
  _isSyncingPhysical3DFrom3D = true;
  try {
    if (selected) {
      const obj = canvas.getObjects().find(o => o.layerType === 'physical_3d' && o.decoRecordId === selected.id);
      if (obj && canvas.getActiveObject() !== obj) {
        canvas.setActiveObject(obj);
        canvas.renderAll();
      }
    } else {
      const active = canvas.getActiveObject();
      if (active && active.layerType === 'physical_3d') {
        canvas.discardActiveObject();
        canvas.renderAll();
      }
    }
    refreshDesignLayerList();
  } finally {
    _isSyncingPhysical3DFrom3D = false;
  }
}

function onStudio3DDecosInstancesChanged(instances, selected) {
  if (_isHydratingStudio3D) return;
  const prevById = {};
  (designState.decos || []).forEach(d => {
    if (d && d.layer_type === 'physical_3d') prevById[d.id] = d;
  });
  const physRecords = reconcilePhysical3DDecosFromEngine();
  const forceReprojectIds = new Set();
  physRecords.forEach(rec => {
    const prev = prevById[rec.id];
    if (prev && Array.isArray(prev.local_anchor) && Array.isArray(rec.local_anchor)) {
      const moved = Math.abs(prev.local_anchor[0] - rec.local_anchor[0]) > 1e-4
        || Math.abs(prev.local_anchor[1] - rec.local_anchor[1]) > 1e-4
        || Math.abs(prev.local_anchor[2] - rec.local_anchor[2]) > 1e-4
        || prev.zone !== rec.zone;
      if (moved) forceReprojectIds.add(rec.id);
    }
  });
  syncPhysical3DRecordsToFabric(physRecords, null, forceReprojectIds);
  saveStudioDecoDraft();
  renderStudio3DDecoControls(selected);
  refreshDesignLayerList();
  refreshStudioAngleGallery();
  calcPrice();
  saveSnapshot();
  update3DLink(activeDesignId);
}

function studioHydratePhysical3DDecos(overrideDecos) {
  if (!studio3DDecos || !shoe3DGroup) return Promise.resolve([]);
  _isHydratingStudio3D = true;
  const sourceList = Array.isArray(overrideDecos) ? overrideDecos : (designState.decos || []);
  const _allowDecoDraft = Boolean(activeDesignId || _initUrlP.has('decos'));
  const draft = (typeof VayelleDecoSync !== 'undefined' && !Array.isArray(overrideDecos) && _allowDecoDraft)
    ? VayelleDecoSync.loadDraft(designState.shoe_id, activeDesignId)
    : [];
  const merged = (typeof VayelleDecoSync !== 'undefined' && !Array.isArray(overrideDecos))
    ? VayelleDecoSync.mergeDecos(_handoffDecosParsed, sourceList, draft, designState.shoe_id, { preferDraftOverSaved: _initUrlP.has('decos') })
    : sourceList.slice();

  designState.decos = merged;
  if (typeof VayelleState !== 'undefined') VayelleState.setDecos(merged);

  studio3DDecos.setShoeRoot(shoe3DGroup, activeVayelleCfg || null, designState.shoe_id || '');
  const physRecords = merged.filter(d => d && d.layer_type === 'physical_3d');
  const needsProjectIds = new Set(physRecords.filter(r => !r.canvas_state).map(r => r.id));
  return studio3DDecos.hydrateRecords(physRecords, { productId: designState.shoe_id, silent: true })
    .then(() => {
      const synced = reconcilePhysical3DDecosFromEngine();
      syncPhysical3DRecordsToFabric(synced, null, needsProjectIds);
      saveStudioDecoDraft();
      renderStudio3DDecoControls(studio3DDecos.getSelectedInstance());
      refreshDesignLayerList();
      refreshStudioAngleGallery();
      calcPrice();
      update3DLink(activeDesignId);
      return synced;
    })
    .finally(() => {
      _isHydratingStudio3D = false;
    });
}

function onStudio3DShoeRootReady() {
  if (shoe3DGroup) {
    shoe3DGroup.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(shoe3DGroup);
    if (!b.isEmpty()) {
      if (studio3DShadowCatcher) studio3DShadowCatcher.position.y = b.min.y - 0.055;
      if (studio3DContactShadowCtrl) {
        studio3DContactShadowCtrl.fitToObject(shoe3DGroup, 0.04);
      } else if (studio3DContactShadow) {
        const bSize = b.getSize(new THREE.Vector3());
        const bCenter = b.getCenter(new THREE.Vector3());
        studio3DContactShadow.position.set(bCenter.x, b.min.y - 0.002, bCenter.z);
        studio3DContactShadow.scale.set(Math.max(bSize.x * 1.25, 0.55), Math.max(bSize.z * 1.45, 0.55), 1);
      }
    }
  }
  updateStudio3DZoomLimits();
  if (typeof attachStudioPeelPaintController === 'function') {
    attachStudioPeelPaintController();
  }
  const urlPaintId = new URLSearchParams(window.location.search).get('paint_id') || (designState && designState.paint_id) || '';
  if (urlPaintId && typeof update3DModelColors === 'function') {
    update3DModelColors();
  }
  if (urlPaintId && typeof applyStudioPaintedTextures === 'function') {
    applyStudioPaintedTextures(urlPaintId);
  }
  studioHydratePhysical3DDecos();
}

function ensureStudioMeshUVs(mesh) {
  const geom = mesh && mesh.geometry;
  if (!geom || !geom.attributes || !geom.attributes.position) return;
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  let hasValidUV = !!(uv && uv.count === pos.count);
  if (hasValidUV) {
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    const step = Math.max(1, Math.floor(uv.count / 64));
    for (let i = 0; i < uv.count; i += step) {
      const u = uv.getX(i), v = uv.getY(i);
      if (u < minU) minU = u; if (u > maxU) maxU = u;
      if (v < minV) minV = v; if (v > maxV) maxV = v;
    }
    if ((maxU - minU) < 1e-4 && (maxV - minV) < 1e-4) hasValidUV = false;
  }
  if (hasValidUV) return;
  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  const sx = Math.max(1e-4, bb.max.x - bb.min.x);
  const sy = Math.max(1e-4, bb.max.y - bb.min.y);
  const uvArr = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvArr[i * 2] = (pos.getX(i) - bb.min.x) / sx;
    uvArr[i * 2 + 1] = 1.0 - (pos.getY(i) - bb.min.y) / sy;
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
}

function _psHasTiledUVs(geom) {
  const uv = geom && geom.attributes && geom.attributes.uv;
  const pos = geom && geom.attributes && geom.attributes.position;
  if (!uv || !pos || uv.count === 0 || uv.count !== pos.count) return true;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    if (!isFinite(u) || !isFinite(v) || u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) {
      return true;
    }
  }
  // Detect mirrored or overlapping UV islands so painted strokes stay strictly on the painted side
  const index = geom.index;
  const triCount = Math.floor((index ? index.count : pos.count) / 3);
  if (triCount > 0) {
    geom.computeBoundingBox();
    const bb = geom.boundingBox;
    const diag = bb ? bb.max.distanceTo(bb.min) : 1.0;
    const distThreshSq = Math.pow(Math.max(1e-4, diag * 0.10), 2);
    const GRID = 64;
    const nxMap = new Float32Array(GRID * GRID), nyMap = new Float32Array(GRID * GRID), nzMap = new Float32Array(GRID * GRID);
    const cxMap = new Float32Array(GRID * GRID), cyMap = new Float32Array(GRID * GRID), czMap = new Float32Array(GRID * GRID);
    const seen = new Uint8Array(GRID * GRID);
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
    let overlaps = 0, sampled = 0;
    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      p0.fromBufferAttribute(pos, i0); p1.fromBufferAttribute(pos, i1); p2.fromBufferAttribute(pos, i2);
      e1.subVectors(p1, p0); e2.subVectors(p2, p0); fn.crossVectors(e1, e2);
      const len = fn.length(); if (len < 1e-8) continue;
      fn.divideScalar(len);
      const tx = (p0.x + p1.x + p2.x) / 3, ty = (p0.y + p1.y + p2.y) / 3, tz = (p0.z + p1.z + p2.z) / 3;
      const cu = (uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3;
      const cv = (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3;
      const gx = Math.max(0, Math.min(GRID - 1, Math.floor(cu * GRID)));
      const gy = Math.max(0, Math.min(GRID - 1, Math.floor(cv * GRID)));
      const cell = gy * GRID + gx;
      sampled++;
      if (seen[cell]) {
        const dot = nxMap[cell] * fn.x + nyMap[cell] * fn.y + nzMap[cell] * fn.z;
        const dx = cxMap[cell] - tx, dy = cyMap[cell] - ty, dz = czMap[cell] - tz;
        if (dot < 0.5 || (dx * dx + dy * dy + dz * dz) > distThreshSq) overlaps++;
      } else {
        seen[cell] = 1;
        nxMap[cell] = fn.x; nyMap[cell] = fn.y; nzMap[cell] = fn.z;
        cxMap[cell] = tx; cyMap[cell] = ty; czMap[cell] = tz;
      }
    }
    if (sampled > 10 && (overlaps / sampled) > 0.003) return true;
  }
  return false;
}

function _psApplyBox3x2UVs(mesh) {
  let geom = mesh && mesh.geometry;
  if (!geom || !geom.attributes || !geom.attributes.position) return false;
  if (geom.index) {
    geom = geom.toNonIndexed();
    mesh.geometry = geom;
  }
  const pos = geom.attributes.position;
  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  const sx = Math.max(1e-4, bb.max.x - bb.min.x);
  const sy = Math.max(1e-4, bb.max.y - bb.min.y);
  const sz = Math.max(1e-4, bb.max.z - bb.min.z);

  const uvArr = new Float32Array(pos.count * 2);
  const cellW = 1 / 3;
  const cellH = 1 / 2;
  const padX = cellW * 0.04;
  const padY = cellH * 0.04;
  const innerW = cellW - padX * 2;
  const innerH = cellH - padY * 2;

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();

  function projectVertex(vi, col, row, uVal, vVal) {
    const cu = Math.max(0, Math.min(1, uVal));
    const cv = Math.max(0, Math.min(1, vVal));
    uvArr[vi * 2] = col * cellW + padX + cu * innerW;
    uvArr[vi * 2 + 1] = row * cellH + padY + cv * innerH;
  }

  for (let i = 0; i + 2 < pos.count; i += 3) {
    p0.fromBufferAttribute(pos, i);
    p1.fromBufferAttribute(pos, i + 1);
    p2.fromBufferAttribute(pos, i + 2);
    e1.subVectors(p1, p0);
    e2.subVectors(p2, p0);
    n.crossVectors(e1, e2);

    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);

    for (let k = 0; k < 3; k++) {
      const vi = i + k;
      const x = pos.getX(vi);
      const y = pos.getY(vi);
      const z = pos.getZ(vi);
      if (ay >= ax && ay >= az) {
        const colY = n.y >= 0 ? 2 : 0;
        const rowY = n.y >= 0 ? 0 : 1;
        projectVertex(vi, colY, rowY, (x - bb.min.x) / sx, (z - bb.min.z) / sz);
      } else if (ax >= ay && ax >= az) {
        const colX = n.x >= 0 ? 0 : 1;
        projectVertex(vi, colX, 0, (z - bb.min.z) / sz, 1.0 - (y - bb.min.y) / sy);
      } else {
        const colZ = n.z >= 0 ? 1 : 2;
        projectVertex(vi, colZ, 1, (x - bb.min.x) / sx, 1.0 - (y - bb.min.y) / sy);
      }
    }
  }

  geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geom.attributes.uv.needsUpdate = true;
  return true;
}

function _studioApplyLinearTintHex(ctx, w, h, hexStr) {
  const hClean = String(hexStr || '#FFFFFF').replace('#', '').trim();
  const full = hClean.length === 3 ? hClean[0]+hClean[0]+hClean[1]+hClean[1]+hClean[2]+hClean[2] : hClean;
  if (!/^[0-9a-f]{6}$/i.test(full) || /^ffffff$/i.test(full)) return;
  const n = parseInt(full, 16);
  const s2l = v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const l2s = c => { c = Math.max(0, Math.min(1, c)); const v = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; return Math.max(0, Math.min(255, Math.round(v * 255))); };
  const tr = s2l((n >> 16) & 255), tg = s2l((n >> 8) & 255), tb = s2l(n & 255);
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      d[i]     = l2s(s2l(d[i])     * tr);
      d[i + 1] = l2s(s2l(d[i + 1]) * tg);
      d[i + 2] = l2s(s2l(d[i + 2]) * tb);
    }
    ctx.putImageData(imgData, 0, 0);
  } catch (e) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#' + full;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function applyStudioPaintedTextures(paintId) {
  if (!paintId || !shoe3DGroup || typeof THREE === 'undefined') return Promise.resolve();
  window._studioPaintedTexturesPromise = fetch('/api/paint-studio/load/' + encodeURIComponent(paintId))
    .then(r => r.json())
    .then(res => {
      if (!res || !res.success || !res.textures) return;
      if (designState) designState.paint_id = res.paint_id;
      const texMap = res.textures;
      const keys = Object.keys(texMap);
      if (!keys.length) return;

      // Collect base meshes BEFORE attaching any overlay children so traverse() never re-visits them
      const targetMeshes = [];
      shoe3DGroup.traverse(obj => {
        if (!obj.isMesh || (obj.userData && obj.userData._isPaintOverlay) || /shadow|floor|ground/i.test(obj.name || '')) return;
        targetMeshes.push(obj);
      });

      let meshIdx = 0;
      const seenKeys = {};
      const imgPromises = [];
      targetMeshes.forEach(obj => {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (!mat) return;
        const curIdx = meshIdx++;
        const rawKey = (obj.name || mat.name || ('part_' + curIdx)).trim();
        let paintKey = rawKey;
        if (seenKeys[paintKey]) paintKey = paintKey + '_' + curIdx;
        seenKeys[paintKey] = true;

        const keyA = (obj.name || '').trim();
        const keyB = (mat.name || '').trim();
        const keyC = 'part_' + curIdx;
        const texUrl = texMap[paintKey] || texMap[keyA] || texMap[keyB] || texMap[keyC] || texMap[keyA + '_' + curIdx] || texMap[keyB + '_' + curIdx];
        if (!texUrl) return;

        if (!obj._vayelleCloned) {
          const prevOrigMaps = (Array.isArray(obj.material) ? obj.material : [obj.material]).map(m =>
            (m && m.userData && m.userData._vayelleOrigMap && m.userData._vayelleOrigMap.isTexture)
              ? m.userData._vayelleOrigMap
              : null
          );
          obj.material = Array.isArray(obj.material)
            ? obj.material.map((m, idx) => {
                if (!m) return m;
                const c = m.clone();
                if (prevOrigMaps[idx]) { c.userData._vayelleOrigMap = prevOrigMaps[idx]; c.userData._vayelleOrigMapSaved = true; }
                return c;
              })
            : (function() {
                const c = obj.material.clone();
                if (prevOrigMaps[0]) { c.userData._vayelleOrigMap = prevOrigMaps[0]; c.userData._vayelleOrigMapSaved = true; }
                return c;
              })();
          obj._vayelleCloned = true;
        }
        const targetMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const hasOrigMap = Boolean(targetMat.map && targetMat.map.isTexture && !(targetMat.userData && targetMat.userData._vayelleHasPaintedTex));
        const hasPeelPaintArt = Boolean(targetMat.userData && targetMat.userData.vayellePaintActive);
        const hasVertexGradient = Boolean(targetMat.vertexColors && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color);
        const isTiledTextured = hasOrigMap && _psHasTiledUVs(obj.geometry);
        const useOverlay = isTiledTextured || hasPeelPaintArt || hasVertexGradient;

        // Remove any previous paint overlay mesh on this base mesh
        if (obj.children && obj.children.length) {
          for (let ci = obj.children.length - 1; ci >= 0; ci--) {
            if (obj.children[ci].userData && obj.children[ci].userData._isPaintOverlay) {
              obj.remove(obj.children[ci]);
            }
          }
        }

        imgPromises.push(new Promise(resolve => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            if (useOverlay) {
              // Keep tiled textured meshes (e.g. Sneaker B33 Dior Oblique monogram & stitches) AND Peel-off Paint Art panels 100% untouched!
              // Mount a transparent 3x2 box-projected overlay mesh matching Painting Studio pixel-for-pixel.
              if (targetMat.map && !hasPeelPaintArt) {
                targetMat.map.wrapS = THREE.RepeatWrapping;
                targetMat.map.wrapT = THREE.RepeatWrapping;
                targetMat.map.needsUpdate = true;
              }
              const overlayGeom = obj.geometry.clone();
              const ovTex = new THREE.Texture(img);
              ovTex.flipY = false;
              ovTex.encoding = THREE.sRGBEncoding;
              ovTex.wrapS = THREE.ClampToEdgeWrapping;
              ovTex.wrapT = THREE.ClampToEdgeWrapping;
              ovTex.needsUpdate = true;
              const overlayMat = new THREE.MeshStandardMaterial({
                map: ovTex,
                transparent: true,
                depthWrite: false,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -2,
                roughness: 0.55,
                metalness: 0.04,
                side: targetMat.side !== undefined ? targetMat.side : THREE.FrontSide
              });
              const overlayMesh = new THREE.Mesh(overlayGeom, overlayMat);
              overlayMesh.name = paintKey + '__paint_overlay';
              overlayMesh.renderOrder = 2;
              overlayMesh.userData._isPaintOverlay = true;
              _psApplyBox3x2UVs(overlayMesh);
              obj.add(overlayMesh);
              targetMat.userData = Object.assign({}, targetMat.userData || {}, {
                _vayellePaintOverlayImg: texUrl
              });
              if (typeof studio3DNeedsRender !== 'undefined') studio3DNeedsRender = true;
              resolve();
              return;
            }

            if (!hasOrigMap) {
              // Untextured solid meshes use the exact same 3x2 box-projected UV layout as Painting Studio
              _psApplyBox3x2UVs(obj);
            } else {
              ensureStudioMeshUVs(obj);
            }

            const size = 1024;
            const canvasEl = document.createElement('canvas');
            canvasEl.width = size;
            canvasEl.height = size;
            const ctx = canvasEl.getContext('2d');
            const baseHexSrgb = (targetMat.color && typeof targetMat.color.clone === 'function')
              ? '#' + targetMat.color.clone().convertLinearToSRGB().getHexString()
              : '#FFFFFF';
            if (targetMat.map && targetMat.map.isTexture && targetMat.map.image && !(targetMat.userData && targetMat.userData._vayelleHasPaintedTex)) {
              try { ctx.drawImage(targetMat.map.image, 0, 0, size, size); } catch (e) {}
              _studioApplyLinearTintHex(ctx, size, size, baseHexSrgb);
            } else if (targetMat.userData && targetMat.userData._vayelleOrigMap && targetMat.userData._vayelleOrigMap.isTexture && targetMat.userData._vayelleOrigMap.image) {
              try { ctx.drawImage(targetMat.userData._vayelleOrigMap.image, 0, 0, size, size); } catch (e) {}
              _studioApplyLinearTintHex(ctx, size, size, baseHexSrgb);
            } else if (targetMat.color) {
              ctx.fillStyle = baseHexSrgb;
              ctx.fillRect(0, 0, size, size);
            }
            ctx.drawImage(img, 0, 0, size, size);
            const compTex = new THREE.CanvasTexture(canvasEl);
            compTex.flipY = false;
            compTex.encoding = THREE.sRGBEncoding;
            compTex.wrapS = hasOrigMap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
            compTex.wrapT = hasOrigMap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
            compTex.needsUpdate = true;
            if (!targetMat.userData._vayelleOrigMapSaved) {
              targetMat.userData._vayelleOrigMap = targetMat.map || null;
              targetMat.userData._vayelleOrigMapSaved = true;
            }
            targetMat.map = compTex;
            if (targetMat.color) targetMat.color.setHex(0xFFFFFF);
            targetMat.userData = Object.assign({}, targetMat.userData || {}, {
              _vayellePaintOverlayImg: texUrl,
              _vayellePaintImgEl: img,
              _vayelleHasPaintedTex: true
            });
            targetMat.needsUpdate = true;
            if (typeof studio3DNeedsRender !== 'undefined') studio3DNeedsRender = true;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = texUrl + '?t=' + Date.now();
        }));
      });
      return Promise.all(imgPromises).then(() => {
        refreshStudioAngleGallery();
      });
    })
    .catch(err => console.warn('[VAYELLE Studio] Could not apply painted textures:', err));
  return window._studioPaintedTexturesPromise;
}

function getSelectedUVDecalRecord() {
  if (!studioSelected3DPlacementId || !designState || !Array.isArray(designState.decos)) return null;
  return designState.decos.find(d => d && d.id === studioSelected3DPlacementId && d.layer_type === 'uv_decal') || null;
}

function renderStudio3DDecoControls(inst) {
  const bar = document.getElementById('studio3DDecoControls');
  if (!bar) return;
  const uvRec = !inst ? getSelectedUVDecalRecord() : null;
  if (!inst && !uvRec) {
    bar.style.display = 'none';
    return;
  }
  bar.style.display = 'flex';
  const isUV = Boolean(uvRec);
  const zoneSel = document.getElementById('studio3DDecoZoneSelect');
  const moveBtn = document.getElementById('studio3DMoveBtn');
  const dupBtn = document.getElementById('studio3DDupBtn');
  if (zoneSel) zoneSel.style.display = '';
  if (moveBtn) {
    moveBtn.style.display = '';
    if (isUV) moveBtn.classList.toggle('is-active', Boolean(window._uvRepositionMode));
  }
  if (dupBtn) dupBtn.style.display = '';

  if (uvRec) {
    if (!uvRec._baseWidthU) uvRec._baseWidthU = Number(uvRec.width_u) || 0.14;
    if (!uvRec._baseHeightV) uvRec._baseHeightV = Number(uvRec.height_v) || 0.08;
    const curScale = Math.max(0.4, Math.min(2.4, (Number(uvRec.width_u) || uvRec._baseWidthU) / Math.max(0.01, uvRec._baseWidthU)));
    const nameEl = document.getElementById('studio3DDecoName');
    if (nameEl) nameEl.textContent = uvRec.asset_name || 'Text';
    const zoneEl = document.getElementById('studio3DDecoZone');
    if (zoneEl) zoneEl.textContent = (uvRec.mesh_name || 'shoe surface').replace(/_/g, ' ');
    const scaleSl = document.getElementById('studio3DScaleSlider');
    const scaleVal = document.getElementById('studio3DScaleVal');
    if (scaleSl) scaleSl.value = curScale;
    if (scaleVal) scaleVal.textContent = curScale.toFixed(2) + '×';
    const rotSl = document.getElementById('studio3DRotSlider');
    const rotVal = document.getElementById('studio3DRotVal');
    const rotDeg = Math.round(Number(uvRec.rotation) || 0);
    if (rotSl) rotSl.value = rotDeg;
    if (rotVal) rotVal.textContent = rotDeg + '°';
    const visBtn = document.getElementById('studio3DVisBtn');
    if (visBtn) visBtn.textContent = uvRec.visible !== false ? 'Hide' : 'Show';
    const activeColorHex = normalizeStudio3DHex(uvRec.tint) || normalizeStudio3DHex(uvRec.text_meta && uvRec.text_meta.color) || '#202020';
    const hasGrad = Boolean(uvRec.gradient && uvRec.gradient.color1 && uvRec.gradient.color2);
    const solidBtn = document.getElementById('studio3DModeSolidBtn');
    const gradBtn = document.getElementById('studio3DModeGradBtn');
    const solidPane = document.getElementById('studio3DSolidColorPane');
    const gradPane = document.getElementById('studio3DGradColorPane');
    if (solidBtn) solidBtn.classList.toggle('active', !hasGrad);
    if (gradBtn) gradBtn.classList.toggle('active', hasGrad);
    if (solidPane) solidPane.style.display = hasGrad ? 'none' : 'inline-flex';
    if (gradPane) gradPane.style.display = hasGrad ? 'inline-flex' : 'none';
    const g1 = document.getElementById('studio3DGradColor1');
    const g2 = document.getElementById('studio3DGradColor2');
    const gp = document.getElementById('studio3DGradPreview');
    if (hasGrad && g1 && g2) { g1.value = uvRec.gradient.color1; g2.value = uvRec.gradient.color2; }
    if (gp && g1 && g2) gp.style.background = 'linear-gradient(90deg, ' + g1.value + ', ' + g2.value + ')';
    const colorPicker = document.getElementById('studio3DDecoColorPicker');
    const hexInput = document.getElementById('studio3DDecoColorHex');
    const customBtn = document.getElementById('studio3DCustomColorBtn');
    if (colorPicker) colorPicker.value = activeColorHex;
    if (customBtn) customBtn.classList.toggle('active', !hasGrad && Boolean(uvRec.tint));
    if (hexInput && document.activeElement !== hexInput) hexInput.value = activeColorHex;
    return;
  }
  const nameEl = document.getElementById('studio3DDecoName');
  if (nameEl) nameEl.textContent = inst.name || '3D Decoration';
  const zoneEl = document.getElementById('studio3DDecoZone');
  if (zoneEl) zoneEl.textContent = (inst.zone || 'custom').replace(/_/g, ' ');
  if (zoneSel && inst.zone) {
    if ([...zoneSel.options].some(o => o.value === inst.zone)) zoneSel.value = inst.zone;
  }
  const scaleSl = document.getElementById('studio3DScaleSlider');
  const scaleVal = document.getElementById('studio3DScaleVal');
  if (scaleSl) scaleSl.value = Number(inst.scale) || 1;
  if (scaleVal) scaleVal.textContent = (Number(inst.scale) || 1).toFixed(2) + '×';
  const rotSl = document.getElementById('studio3DRotSlider');
  const rotVal = document.getElementById('studio3DRotVal');
  if (rotSl) rotSl.value = Math.round(Number(inst.rotationDeg) || 0);
  if (rotVal) rotVal.textContent = Math.round(Number(inst.rotationDeg) || 0) + '°';
  const visBtn = document.getElementById('studio3DVisBtn');
  if (visBtn) visBtn.textContent = inst.visible !== false ? 'Hide' : 'Show';
  if (moveBtn && studio3DDecos) moveBtn.classList.toggle('is-active', Boolean(studio3DDecos._repositionMode));

  const dots = document.getElementById('studio3DFinishDots');
  let activeColorHex = '#D4AF37';
  if (dots && studio3DDecos && typeof studio3DDecos.getFinishes === 'function') {
    const finishes = studio3DDecos.getFinishes();
    dots.innerHTML = '';
    finishes.forEach(f => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isPresetActive = !inst.tint && f.id === inst.finish;
      if (isPresetActive && f.color) activeColorHex = f.color;
      btn.className = 'studio-3d-finish-dot' + (isPresetActive ? ' active' : '');
      btn.style.background = f.swatch;
      btn.title = f.label;
      btn.setAttribute('aria-label', 'Finish: ' + f.label);
      btn.onclick = () => studio3DSetDecoFinish(f.id);
      dots.appendChild(btn);
    });
  }
  const normalizedTint = normalizeStudio3DHex(inst.tint);
  if (normalizedTint) activeColorHex = normalizedTint;
  const colorPicker = document.getElementById('studio3DDecoColorPicker');
  const hexInput = document.getElementById('studio3DDecoColorHex');
  const customBtn = document.getElementById('studio3DCustomColorBtn');
  if (colorPicker) colorPicker.value = activeColorHex;
  if (customBtn) customBtn.classList.toggle('active', Boolean(normalizedTint));
  if (hexInput && document.activeElement !== hexInput) hexInput.value = activeColorHex;
}

function normalizeStudio3DHex(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return ('#' + cleaned[0] + cleaned[0] + cleaned[1] + cleaned[1] + cleaned[2] + cleaned[2]).toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return ('#' + cleaned).toUpperCase();
  }
  return null;
}

window.studio3DSetDecoScale = function(val) {
  const v = Number(val) || 1;
  const lbl = document.getElementById('studio3DScaleVal');
  if (lbl) lbl.textContent = v.toFixed(2) + '×';
  const uvRec = getSelectedUVDecalRecord();
  if (uvRec) {
    uvRec._baseWidthU = uvRec._baseWidthU || Number(uvRec.width_u) || 0.14;
    uvRec._baseHeightV = uvRec._baseHeightV || Number(uvRec.height_v) || 0.08;
    uvRec.width_u = uvRec._baseWidthU * v;
    uvRec.height_v = uvRec._baseHeightV * v;
    studioRefreshAllUVOverlays();
    refreshStudioAngleGallery();
    return;
  }
  if (studio3DDecos) studio3DDecos.setSelectedScale(v);
};
window.studio3DSetDecoRotation = function(val) {
  const v = Number(val) || 0;
  const lbl = document.getElementById('studio3DRotVal');
  if (lbl) lbl.textContent = Math.round(v) + '°';
  const uvRec = getSelectedUVDecalRecord();
  if (uvRec) {
    uvRec.rotation = v;
    uvRec.rotation_offset = v - (Number(uvRec._baseOrientRotation) || 0);
    // Redraw target mesh immediately for responsive smooth rotation
    const targetPath = JSON.stringify(uvRec.mesh_path || []);
    let targetMesh = null;
    if (typeof shoe3DGroup !== 'undefined' && shoe3DGroup) {
      shoe3DGroup.traverse(m => {
        if (!targetMesh && m.isMesh && m.userData && m.userData.vayelleUVOverlay && JSON.stringify(studioMeshPath(m)) === targetPath) {
          targetMesh = m;
        }
      });
    }
    if (targetMesh) studioRedrawUVOverlay(targetMesh);
    else studioRefreshAllUVOverlays();
    if (window._uvRotGalleryTimer) clearTimeout(window._uvRotGalleryTimer);
    window._uvRotGalleryTimer = setTimeout(() => { refreshStudioAngleGallery(); }, 90);
    return;
  }
  if (studio3DDecos) studio3DDecos.setSelectedRotation(v);
};
window.studio3DSetDecoColorMode = function(mode) {
  const isGrad = mode === 'gradient';
  const solidBtn = document.getElementById('studio3DModeSolidBtn');
  const gradBtn = document.getElementById('studio3DModeGradBtn');
  const solidPane = document.getElementById('studio3DSolidColorPane');
  const gradPane = document.getElementById('studio3DGradColorPane');
  if (solidBtn) solidBtn.classList.toggle('active', !isGrad);
  if (gradBtn) gradBtn.classList.toggle('active', isGrad);
  if (solidPane) solidPane.style.display = isGrad ? 'none' : 'inline-flex';
  if (gradPane) gradPane.style.display = isGrad ? 'inline-flex' : 'none';
  if (isGrad) {
    studio3DSetDecoGradient();
  } else {
    const picker = document.getElementById('studio3DDecoColorPicker');
    studio3DSetDecoColor(picker ? picker.value : '#202020');
  }
};
window.studio3DSetDecoGradient = function() {
  const g1 = document.getElementById('studio3DGradColor1');
  const g2 = document.getElementById('studio3DGradColor2');
  const gp = document.getElementById('studio3DGradPreview');
  const c1 = normalizeStudio3DHex(g1 ? g1.value : '#C96337') || '#C96337';
  const c2 = normalizeStudio3DHex(g2 ? g2.value : '#242321') || '#242321';
  if (gp) gp.style.background = 'linear-gradient(90deg, ' + c1 + ', ' + c2 + ')';
  const uvRec = getSelectedUVDecalRecord();
  if (uvRec) {
    uvRec.gradient = { color1: c1, color2: c2 };
    uvRec.tint = null;
    if (uvRec.text_meta) uvRec.text_meta.color = c1;
    studioRefreshAllUVOverlays();
    if (window._uvGradGalleryTimer) clearTimeout(window._uvGradGalleryTimer);
    window._uvGradGalleryTimer = setTimeout(() => { refreshStudioAngleGallery(); }, 90);
    return;
  }
  if (studio3DDecos) {
    const sel = studio3DDecos.getSelectedInstance();
    if (sel) studio3DDecos.updateById(sel.id, { finish: 'original', tint: c1 });
  }
};
window.studio3DSetDecoFinish = function(finishId) {
  const uvRec = getSelectedUVDecalRecord();
  if (uvRec && studio3DDecos && typeof studio3DDecos.getFinishes === 'function') {
    const f = studio3DDecos.getFinishes().find(x => x.id === finishId);
    if (f && f.color) studio3DSetDecoColor(f.color);
    return;
  }
  if (!studio3DDecos) return;
  const sel = studio3DDecos.getSelectedInstance();
  if (sel) {
    studio3DDecos.updateById(sel.id, { finish: finishId, tint: null });
  } else {
    studio3DDecos.setSelectedFinish(finishId);
  }
};
window.studio3DSetDecoColor = function(hex) {
  const norm = normalizeStudio3DHex(hex);
  if (!norm) return;
  const uvRec = getSelectedUVDecalRecord();
  if (uvRec) {
    uvRec.gradient = null;
    uvRec.tint = norm;
    if (uvRec.text_meta) uvRec.text_meta.color = norm;
    const hexInput = document.getElementById('studio3DDecoColorHex');
    if (hexInput && document.activeElement !== hexInput) hexInput.value = norm;
    studioRefreshAllUVOverlays();
    refreshStudioAngleGallery();
    renderStudio3DDecoControls(null);
    return;
  }
  if (!studio3DDecos) return;
  const sel = studio3DDecos.getSelectedInstance();
  if (!sel) return;
  studio3DDecos.updateById(sel.id, { finish: 'original', tint: norm });
  const hexInput = document.getElementById('studio3DDecoColorHex');
  if (hexInput && document.activeElement !== hexInput) hexInput.value = norm;
};
window.studio3DOnDecoHexInput = function(val) {
  const cleaned = String(val || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    studio3DSetDecoColor('#' + cleaned);
  }
};
window.studio3DOnDecoHexBlur = function(val) {
  const norm = normalizeStudio3DHex(val);
  if (norm) {
    studio3DSetDecoColor(norm);
    const hexInput = document.getElementById('studio3DDecoColorHex');
    if (hexInput) hexInput.value = norm;
    return;
  }
  const sel = studio3DDecos ? studio3DDecos.getSelectedInstance() : null;
  if (sel) renderStudio3DDecoControls(sel);
};
window.studio3DSelectZone = function(zoneId) {
  const uvRec = getSelectedUVDecalRecord();
  if (uvRec) {
    const zoneRegexMap = {
      outer_side: /side|quarter|outer|panel|upper|body/i,
      inner_side: /inner|medial|side|quarter|panel|upper/i,
      toe_box: /toe|vamp|front/i,
      heel_counter: /heel|back|rear|counter/i,
      heel: /heel|back|rear|counter/i,
      tongue: /tongue/i,
      laces: /lace|tongue|eyestay/i,
      midsole_trim: /sole|midsole|welt/i
    };
    const rx = zoneRegexMap[zoneId] || /upper|side|body/i;
    let targetMesh = null;
    let fallbackMesh = null;
    if (typeof shoe3DGroup !== 'undefined' && shoe3DGroup) {
      shoe3DGroup.traverse(m => {
        if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.uv) return;
        if (!fallbackMesh) fallbackMesh = m;
        if (!targetMesh && rx.test(String(m.name || ''))) targetMesh = m;
      });
    }
    const chosen = targetMesh || fallbackMesh;
    if (chosen) {
      uvRec.mesh_name = chosen.name || zoneId;
      uvRec.mesh_path = studioMeshPath(chosen);
      uvRec.zone = zoneId;
      uvRec.u = zoneId === 'inner_side' ? 0.65 : (zoneId === 'toe_box' ? 0.5 : 0.45);
      uvRec.v = zoneId === 'midsole_trim' ? 0.8 : 0.5;
      studioRefreshAllUVOverlays();
      refreshStudioAngleGallery();
      renderStudio3DDecoControls(null);
    }
    return;
  }
  if (!studio3DDecos) return;
  const sel = studio3DDecos.getSelectedInstance();
  if (sel) studio3DDecos.updateById(sel.id, { zone: zoneId });
};
window.studio3DToggleDecoVis = function() {
  const uvRec = getSelectedUVDecalRecord();
  if (uvRec) {
    uvRec.visible = uvRec.visible === false;
    studioRefreshAllUVOverlays();
    refreshStudioAngleGallery();
    renderStudio3DDecoControls(null);
    return;
  }
  if (studio3DDecos) studio3DDecos.toggleSelectedVisibility();
};
window.studio3DToggleReposition = function() {
  const uvRec = getSelectedUVDecalRecord();
  if (uvRec) {
    window._uvRepositionMode = !window._uvRepositionMode;
    const banner = document.getElementById('studio3DPlaceBanner');
    const bannerTxt = document.getElementById('studio3DPlaceBannerText');
    const canvasEl = document.getElementById('studio3dCanvas');
    if (banner) banner.classList.toggle('visible', Boolean(window._uvRepositionMode));
    if (bannerTxt) bannerTxt.textContent = 'Click on the shoe to move ' + (uvRec.asset_name || 'Text');
    if (canvasEl) canvasEl.style.cursor = window._uvRepositionMode ? 'crosshair' : '';
    renderStudio3DDecoControls(null);
    return;
  }
  if (studio3DDecos) studio3DDecos.setRepositionMode(!studio3DDecos._repositionMode);
};
window.studio3DCancelReposition = function() {
  if (window._uvRepositionMode) {
    window._uvRepositionMode = false;
    const banner = document.getElementById('studio3DPlaceBanner');
    const canvasEl = document.getElementById('studio3dCanvas');
    if (banner) banner.classList.remove('visible');
    if (canvasEl) canvasEl.style.cursor = '';
    renderStudio3DDecoControls(null);
  }
  if (studio3DDecos) studio3DDecos.cancelPlaceMode();
};
window.studio3DDuplicateSelectedDeco = function() {
  const uvRec = getSelectedUVDecalRecord();
  if (uvRec) {
    const copy = JSON.parse(JSON.stringify(uvRec));
    copy.id = 'decal-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    copy.u = Math.max(0.08, Math.min(0.92, (Number(uvRec.u) || 0.5) + 0.05));
    copy.v = Math.max(0.08, Math.min(0.92, (Number(uvRec.v) || 0.5) + 0.05));
    designState.decos = designState.decos || [];
    designState.decos.push(copy);
    studioSelected3DPlacementId = copy.id;
    studioRefreshAllUVOverlays();
    refreshDesignLayerList();
    refreshStudioAngleGallery();
    renderStudio3DDecoControls(null);
    calcPrice();
    update3DLink();
    return;
  }
  if (!studio3DDecos) return;
  const sel = studio3DDecos.getSelectedInstance();
  if (!sel || !sel.itemId) return;
  if (typeof studio3DDecos.placeOnZone === 'function') {
    studio3DDecos.placeOnZone(sel.itemId, sel.zone || 'outer_side', {
      scale: sel.scale || 1,
      rotationDeg: (Number(sel.rotationDeg) || 0) + 18,
      finish: sel.finish || 'original',
      tint: sel.tint || null
    });
  }
};
window.studio3DRemoveSelectedDeco = function() {
  const uvRec = getSelectedUVDecalRecord();
  if (uvRec) {
    designState.decos = (designState.decos || []).filter(d => d && d.id !== uvRec.id);
    if (canvas) {
      canvas.getObjects().filter(o => o.assetPlacementId === uvRec.id).forEach(o => canvas.remove(o));
      canvas.renderAll();
    }
    studioSelected3DPlacementId = null;
    studioRefreshAllUVOverlays();
    refreshDesignLayerList();
    refreshStudioAngleGallery();
    renderStudio3DDecoControls(null);
    calcPrice();
    update3DLink();
    return;
  }
  if (!studio3DDecos) return;
  const sel = studio3DDecos.getSelectedInstance();
  if (sel) removePhysical3DDeco(sel.id);
};

function removePhysical3DDeco(recordId) {
  if (!recordId) return;
  if (studio3DDecos) studio3DDecos.removeById(recordId);
  designState.decos = (designState.decos || []).filter(d => d && d.id !== recordId);
  if (canvas) {
    canvas.getObjects().filter(o => o.layerType === 'physical_3d' && o.decoRecordId === recordId).forEach(o => canvas.remove(o));
    canvas.discardActiveObject();
    canvas.renderAll();
  }
  if (typeof VayelleState !== 'undefined') VayelleState.setDecos(designState.decos);
  saveStudioDecoDraft();
  renderStudio3DDecoControls(studio3DDecos ? studio3DDecos.getSelectedInstance() : null);
  refreshDesignLayerList();
  refreshStudioAngleGallery();
  calcPrice();
  saveSnapshot();
  update3DLink(activeDesignId);
}

window.applySavedDesign = function(savedDesign) {
  if (!savedDesign || !savedDesign.design_state) return;
  const ds = savedDesign.design_state;
  if (savedDesign._id) activeDesignId = String(savedDesign._id);
  if (savedDesign.shoe_id) designState.shoe_id = savedDesign.shoe_id;
  if (ds.colors) Object.assign(designState.colors, ds.colors);
  if (ds.component_colors) designState.component_colors = Object.assign({}, ds.component_colors);
  if (ds.material) designState.material = ds.material;
  if (ds.sole) designState.sole = ds.sole;
  designState.decos = Array.isArray(ds.decos) ? ds.decos.slice() : [];
  designState.peel_off = (ds.peel_off && typeof ds.peel_off === 'object') ? Object.assign({}, ds.peel_off) : {};
  designState.paint_art = (ds.paint_art && typeof ds.paint_art === 'object') ? Object.assign({}, ds.paint_art) : {};
  if (typeof studioPeelPaintController !== 'undefined' && studioPeelPaintController) {
    studioPeelPaintController.setState({ peel_off: designState.peel_off, paint_art: designState.paint_art });
  }
  if (typeof VayellePeelPaint !== 'undefined') {
    VayellePeelPaint.saveDraft(designState.shoe_id, activeDesignId, { peel_off: designState.peel_off, paint_art: designState.paint_art });
  }
  if (savedDesign.estimated_price) designState.estimated_price = savedDesign.estimated_price;
  if (savedDesign.design_name && document.getElementById('designName')) {
    document.getElementById('designName').value = savedDesign.design_name;
  }
  const restoreFinish = () => {
    restore3DSurfaceDecals();
    studioHydratePhysical3DDecos(designState.decos);
    update3DModelColors();
    buildStudioComponentPanel();
    renderStudio3DCraftPanel();
    if (typeof renderStudioPeelPaintPanel === 'function') renderStudioPeelPaintPanel();
    refreshDesignLayerList();
    calcPrice();
    update3DLink(activeDesignId);
  };
  if (ds.fabric_json) {
    isHistorizing = true;
    canvas.loadFromJSON(ds.fabric_json, () => {
      canvas.renderAll();
      isHistorizing = false;
      saveSnapshot();
      restoreFinish();
    });
  } else {
    canvas.getObjects().filter(o => !o._isShoeBase).forEach(o => canvas.remove(o));
    renderShoe2D();
    restoreFinish();
  }
};

window.addEventListener('storage', function(e) {
  if (!e || !e.key) return;
  if (typeof VayelleDecoSync !== 'undefined') {
    const expected = VayelleDecoSync.getStorageKey(designState.shoe_id, activeDesignId);
    if (e.key === expected && studio3DModelReady) {
      studioHydratePhysical3DDecos();
    }
  }
  if (typeof VayellePeelPaint !== 'undefined' && e.key.indexOf(VayellePeelPaint.STORAGE_PREFIX) === 0) {
    const synced = VayellePeelPaint.loadDraft(designState.shoe_id, activeDesignId);
    designState.peel_off = Object.assign({}, synced.peel_off || {});
    designState.paint_art = Object.assign({}, synced.paint_art || {});
    if (studioPeelPaintController) {
      studioPeelPaintController.setState({ peel_off: designState.peel_off, paint_art: designState.paint_art });
    }
    renderStudioPeelPaintPanel();
    if (studio3DModelReady) refreshStudioAngleGallery();
    update3DLink(activeDesignId);
  }
});

// ── PEEL-OFF & PAINT ART STUDIO Controller & UI ────────────────────────────
let studioPeelPaintMode = 'peel_off';
let studioPeelPaintSelectedPanel = null;
var studioPeelPaintController = (typeof VayellePeelPaint !== 'undefined')
  ? new VayellePeelPaint.Controller({
      highlightEnabled: false,
      onMaterialCloned: function(oldMat, newMat) {
        if (!studio3dMatLookup) return;
        Object.keys(studio3dMatLookup).forEach(function(k) {
          const list = studio3dMatLookup[k];
          if (Array.isArray(list) && list.indexOf(oldMat) !== -1 && list.indexOf(newMat) === -1) {
            list.push(newMat);
          }
        });
      },
      onTextureApplied: function() {
        refreshStudioAngleGallery();
        if (typeof VayellePeelPaint !== 'undefined') VayellePeelPaint.refreshCompareModalIfOpen();
      }
    })
  : null;

function attachStudioPeelPaintController() {
  if (!studioPeelPaintController || !shoe3DGroup) return;
  const cfgId = (typeof activeProductModelConfigId === 'function') ? activeProductModelConfigId() : '';
  const cfg = studioPeelPaintController.attachModel(shoe3DGroup, designState.shoe_id, cfgId);
  if (cfg) {
    studioPeelPaintController._opts.highlightEnabled = (studioActiveWorkspaceTab === 'peel-paint');
    studioPeelPaintController.setState({
      peel_off: designState.peel_off || {},
      paint_art: designState.paint_art || {}
    });
    if (studioPeelPaintSelectedPanel && cfg.panels.some(p => p.id === studioPeelPaintSelectedPanel)) {
      studioPeelPaintController.selectPanel(studioPeelPaintSelectedPanel);
    } else if (cfg.panels.length) {
      studioPeelPaintSelectedPanel = cfg.panels[0].id;
      studioPeelPaintController.selectPanel(studioPeelPaintSelectedPanel);
    }
  } else {
    studioPeelPaintSelectedPanel = null;
  }
  renderStudioPeelPaintPanel();
}

function _commitStudioPeelPaintState() {
  if (!studioPeelPaintController || typeof VayellePeelPaint === 'undefined') return;
  const st = studioPeelPaintController.getState();
  designState.peel_off = Object.assign({}, st.peel_off);
  designState.paint_art = Object.assign({}, st.paint_art);
  VayellePeelPaint.saveDraft(designState.shoe_id, activeDesignId, st);
  renderStudioPeelPaintPanel();
  refreshStudioAngleGallery();
  saveSnapshot();
  update3DLink(activeDesignId);
  VayellePeelPaint.refreshCompareModalIfOpen();
}

window.setStudioPeelPaintMode = function(mode) {
  studioPeelPaintMode = (mode === 'paint_art') ? 'paint_art' : 'peel_off';
  renderStudioPeelPaintPanel();
};

window.selectStudioPeelPaintPanel = function(panelId) {
  studioPeelPaintSelectedPanel = panelId;
  if (studioPeelPaintController) {
    studioPeelPaintController._opts.highlightEnabled = (studioActiveWorkspaceTab === 'peel-paint');
    studioPeelPaintController.selectPanel(panelId);
  }
  renderStudioPeelPaintPanel();
};

window.applyStudioPeelPaintDesign = function(designId) {
  if (!studioPeelPaintController) return;
  const cfg = studioPeelPaintController.getConfig() || (typeof VayellePeelPaint !== 'undefined' ? VayellePeelPaint.resolveSupportedConfig(designState.shoe_id, activeProductModelConfigId()) : null);
  if (!cfg) return;
  if (!studioPeelPaintSelectedPanel && cfg.panels.length) {
    studioPeelPaintSelectedPanel = cfg.panels[0].id;
  }
  if (!studioPeelPaintSelectedPanel) return;
  if (studioPeelPaintMode === 'peel_off') {
    studioPeelPaintController.applyPeelOff(studioPeelPaintSelectedPanel, designId);
  } else {
    studioPeelPaintController.applyPaintArt(studioPeelPaintSelectedPanel, designId);
  }
  _commitStudioPeelPaintState();
};

window.removeStudioPeelPaintFromSelectedPanel = function() {
  if (!studioPeelPaintController || !studioPeelPaintSelectedPanel) return;
  if (studioPeelPaintMode === 'peel_off') {
    studioPeelPaintController.applyPeelOff(studioPeelPaintSelectedPanel, null);
  } else {
    studioPeelPaintController.applyPaintArt(studioPeelPaintSelectedPanel, null);
  }
  _commitStudioPeelPaintState();
};

window.clearAllStudioPeelPaint = function() {
  if (!studioPeelPaintController) return;
  studioPeelPaintController.clearAll();
  _commitStudioPeelPaintState();
};

window.openStudioPeelPaintCompare = function() {
  if (typeof VayellePeelPaint === 'undefined') return;
  if (!studio3DModelReady) {
    initStudio3D();
  }
  const shoeName = designState.shoe_name || (activeVayelleCfg && activeVayelleCfg.displayName) || 'Sneaker';
  VayellePeelPaint.openCompareModal({
    renderer: renderer3D,
    scene: scene3D,
    camera: camera3D,
    modelGroup: shoe3DGroup,
    controller: studioPeelPaintController,
    shoeConfig: activeVayelleCfg,
    shoeName: shoeName
  });
};

function renderStudioPeelPaintPanel() {
  if (typeof VayellePeelPaint === 'undefined') return;
  const shoeRow = document.getElementById('studioPeelPaintShoeSelectRow');
  const unsupBox = document.getElementById('studioPeelPaintUnsupported');
  const supBox = document.getElementById('studioPeelPaintSupported');
  if (!shoeRow || !unsupBox || !supBox) return;

  const cfgId = (typeof activeProductModelConfigId === 'function') ? activeProductModelConfigId() : '';
  const activeCfg = VayellePeelPaint.resolveSupportedConfig(designState.shoe_id, cfgId);

  // Render the 4 compatible sneaker switcher buttons
  shoeRow.innerHTML = '';
  VayellePeelPaint.getSupportedList().forEach(function(item) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isActive = Boolean(activeCfg && activeCfg.id === item.id);
    btn.className = 'vy-pp-sneaker-btn' + (isActive ? ' active' : '');
    btn.innerHTML = '<img src="' + item.previewImage + '" alt="' + item.displayName + '"><span>' + item.displayName + '</span>';
    btn.onclick = function() {
      if (PEEL_OFF_WORKSPACE) {
        window.location.href = '/peel-off/' + encodeURIComponent(item.id);
      } else if (typeof window.switchStudioProduct === 'function') {
        window.switchStudioProduct(item.id);
      }
    };
    shoeRow.appendChild(btn);
  });

  if (!activeCfg) {
    unsupBox.style.display = 'block';
    supBox.style.display = 'none';
    return;
  }

  unsupBox.style.display = 'none';
  supBox.style.display = 'block';

  // Mode buttons & note
  const peelBtn = document.getElementById('studioPeelModeBtn');
  const paintBtn = document.getElementById('studioPaintModeBtn');
  const modeNote = document.getElementById('studioPeelPaintModeNote');
  if (peelBtn) peelBtn.classList.toggle('active', studioPeelPaintMode === 'peel_off');
  if (paintBtn) paintBtn.classList.toggle('active', studioPeelPaintMode === 'paint_art');
  if (modeNote) {
    modeNote.innerHTML = (studioPeelPaintMode === 'peel_off')
      ? '<strong>Peel-off Material:</strong> Adds a separate curved decorative material skin with realistic edge thickness onto the selected panel.'
      : '<strong>Paint Art:</strong> Applies illustrated &amp; artistic artwork directly onto the shoe panel surface following its UV geometry.';
  }

  // Selected panel fallback
  if (!studioPeelPaintSelectedPanel || !activeCfg.panels.some(p => p.id === studioPeelPaintSelectedPanel)) {
    studioPeelPaintSelectedPanel = activeCfg.panels[0].id;
  }

  const st = studioPeelPaintController ? studioPeelPaintController.getState() : {
    peel_off: designState.peel_off || {},
    paint_art: designState.paint_art || {}
  };
  const activeMap = studioPeelPaintMode === 'peel_off' ? st.peel_off : st.paint_art;

  // Render panel chips
  const panelsEl = document.getElementById('studioPeelPaintPanels');
  if (panelsEl) {
    panelsEl.innerHTML = '';
    activeCfg.panels.forEach(function(panel) {
      const chip = document.createElement('button');
      chip.type = 'button';
      const hasAny = Boolean(st.peel_off[panel.id] || st.paint_art[panel.id]);
      chip.className = 'vy-pp-panel-chip' + (panel.id === studioPeelPaintSelectedPanel ? ' active' : '') + (hasAny ? ' has-design' : '');
      chip.dataset.panelId = panel.id;
      chip.innerHTML = '<span class="vy-pp-panel-dot"></span><span>' + panel.label + '</span>';
      chip.onclick = function() { selectStudioPeelPaintPanel(panel.id); };
      panelsEl.appendChild(chip);
    });
  }

  // Render design cards
  const gridEl = document.getElementById('studioPeelPaintDesignGrid');
  const list = studioPeelPaintMode === 'peel_off' ? VayellePeelPaint.PEEL_OFF_DESIGNS : VayellePeelPaint.PAINT_ART_DESIGNS;
  const currentApplied = activeMap[studioPeelPaintSelectedPanel] || null;
  if (gridEl) {
    gridEl.innerHTML = '';
    list.forEach(function(design) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'vy-pp-card' + (currentApplied === design.id ? ' active' : '');
      card.dataset.designId = design.id;
      card.innerHTML =
        '<div class="vy-pp-card-thumb"><img src="' + design.thumbUrl + '" alt="' + design.name + '" loading="lazy"></div>' +
        '<span class="vy-pp-card-style">' + design.style + '</span>' +
        '<span class="vy-pp-card-name">' + design.name + '</span>';
      card.onclick = function() { applyStudioPeelPaintDesign(design.id); };
      gridEl.appendChild(card);
    });
  }

  // Active layers summary
  const summaryEl = document.getElementById('studioPeelPaintAppliedSummary');
  if (summaryEl) {
    const rows = [];
    activeCfg.panels.forEach(function(p) {
      if (st.peel_off[p.id]) {
        const d = VayellePeelPaint.PEEL_OFF_DESIGNS.find(x => x.id === st.peel_off[p.id]);
        rows.push('<div class="vy-pp-applied-row"><span><strong>' + p.label + '</strong> · Peel-off: ' + (d ? d.name : st.peel_off[p.id]) + '</span><button type="button" class="vy-pp-btn is-danger" style="padding:2px 7px;font-size:.66rem;" onclick="studioPeelPaintController.applyPeelOff(\'' + p.id + '\',null);_commitStudioPeelPaintState();">Remove</button></div>');
      }
      if (st.paint_art[p.id]) {
        const d2 = VayellePeelPaint.PAINT_ART_DESIGNS.find(x => x.id === st.paint_art[p.id]);
        rows.push('<div class="vy-pp-applied-row"><span><strong>' + p.label + '</strong> · Paint Art: ' + (d2 ? d2.name : st.paint_art[p.id]) + '</span><button type="button" class="vy-pp-btn is-danger" style="padding:2px 7px;font-size:.66rem;" onclick="studioPeelPaintController.applyPaintArt(\'' + p.id + '\',null);_commitStudioPeelPaintState();">Remove</button></div>');
      }
    });
    summaryEl.innerHTML = rows.length ? rows.join('') : '<span>No Peel-off or Paint Art layers applied yet.</span>';
  }
}

renderStudioPeelPaintPanel();

renderDesignCategoryButtons();
setupDesignLibraryDrop();
setup3DDesignPlacement();
setupStudioTextDragSource();

function _waitForStudio3DReady(timeoutMs) {
  return new Promise(function(resolve, reject) {
    try {
      if (!is3DInitialized && typeof initStudio3D === 'function') initStudio3D();
    } catch (e) { /* continue */ }
    if (studio3DModelReady && shoe3DGroup && renderer3D) {
      resolve();
      return;
    }
    var start = Date.now();
    var timer = setInterval(function() {
      if (studio3DModelReady && shoe3DGroup && renderer3D) {
        clearInterval(timer);
        resolve();
        return;
      }
      if (Date.now() - start >= (timeoutMs || 6000)) {
        clearInterval(timer);
        reject(new Error('3D shoe model is still loading. Please try again in a moment.'));
      }
    }, 80);
  });
}

function openStudioAiPreview() {
  if (typeof VayelleAiPreview === 'undefined') return;
  var activeProduct = (typeof getActiveCatalogProduct === 'function')
    ? getActiveCatalogProduct()
    : (SERVER_SHOE || {});
  var productInfo = Object.assign({}, activeProduct || {}, {
    shoe_name: designState.shoe_name || (activeProduct && (activeProduct.shoe_name || activeProduct.name)) || 'VAYELLE Shoe',
    model_config_id: (typeof activeProductModelConfigId === 'function' ? activeProductModelConfigId() : '') || (activeProduct && activeProduct.model_config_id) || '',
  });
  var summary = {
    colors: Object.assign({}, designState.colors || {}),
    component_colors: Object.assign({}, designState.component_colors || {}),
    material: designState.material || 'mesh',
    sole: designState.sole || 'flat',
    decorations: Array.isArray(designState.decos) ? designState.decos.slice() : [],
    peel_off: Object.assign({}, designState.peel_off || {}),
    paint_art: Object.assign({}, designState.paint_art || {}),
    paint_id: (designState && designState.paint_id) || new URLSearchParams(window.location.search).get('paint_id') || '',
    has_custom_paint: Boolean((designState && designState.paint_id) || new URLSearchParams(window.location.search).get('paint_id')),
  };
  if (studioAiConceptMode && SERVER_AI_CONCEPT && typeof VayelleCanvasEditor !== 'undefined' && VayelleCanvasEditor.exportReferenceDataUrl) {
    var aiRefDataUrl = VayelleCanvasEditor.exportReferenceDataUrl(480, 360);
    if (aiRefDataUrl) {
      VayelleAiPreview.open({
        product: {
          shoe_name: SERVER_AI_CONCEPT.title || designState.shoe_name || 'AI Shoe Concept',
          category: SERVER_AI_CONCEPT.style_label || productInfo.category || 'Footwear',
          gender: SERVER_AI_CONCEPT.target_gender || productInfo.gender || 'Unisex',
        },
        customizationSummary: summary,
        referenceDataUrl: aiRefDataUrl,
      });
      return;
    }
  }
  _waitForStudio3DReady(6000)
    .then(function() {
      return window._studioPaintedTexturesPromise || Promise.resolve();
    })
    .then(function() {
      VayelleAiPreview.open({
        product: productInfo,
        customizationSummary: summary,
        getCaptureContext: function() {
          return {
            renderer: renderer3D,
            scene: scene3D,
            camera: camera3D,
            controls: controls3D,
            shoeRoot: shoe3DGroup,
            cfg: activeVayelleCfg,
            modelConfigId: productInfo.model_config_id,
            peelPaintController: (typeof studioPeelPaintController !== 'undefined') ? studioPeelPaintController : null,
            shadowCatcher: (typeof studio3DShadowCatcher !== 'undefined') ? studio3DShadowCatcher : null,
          };
        },
      });
    })
    .catch(function(err) {
      VayelleAiPreview.open({
        product: productInfo,
        customizationSummary: summary,
        getCaptureContext: function() { throw err; },
      });
    });
}


// ── Send current designed shoe from Design Studio -> Painting Studio ─────────
function openStudioInPaintStudio(linkEl, isPeelOff) {
  try {
    const ds = (typeof designState !== 'undefined' && designState) ? designState : {};
    const shoeId = String(ds.shoe_id || (typeof SERVER_SHOE !== 'undefined' && SERVER_SHOE && (SERVER_SHOE._id || SERVER_SHOE.shoe_id)) || '');
    const dsColors = (ds.colors && typeof ds.colors === 'object') ? ds.colors : {};
    const rawColors = Object.assign(
      {},
      dsColors,
      (typeof _studioCompColors !== 'undefined' && _studioCompColors) ? _studioCompColors : {},
      (ds.component_colors && typeof ds.component_colors === 'object') ? ds.component_colors : {},
      (ds.componentColors && typeof ds.componentColors === 'object') ? ds.componentColors : {}
    );
    // Map legacy colors into config component keys if not already explicitly set
    if (typeof activeVayelleCfg !== 'undefined' && activeVayelleCfg && activeVayelleCfg.legacyMap) {
      Object.keys(activeVayelleCfg.legacyMap).forEach(function(lk) {
        const ck = activeVayelleCfg.legacyMap[lk];
        if (ck && !rawColors[ck] && dsColors[lk]) rawColors[ck] = dsColors[lk];
      });
    }
    // Always include primary Design Studio color fields so colors never come across empty
    if (!rawColors.upper && (ds.color || ds.upper_color || dsColors.upper)) rawColors.upper = ds.color || ds.upper_color || dsColors.upper;
    if (!rawColors.sole && (ds.sole_color || dsColors.sole)) rawColors.sole = ds.sole_color || dsColors.sole;
    if (!rawColors.laces && (ds.laces_color || dsColors.laces)) rawColors.laces = ds.laces_color || dsColors.laces;
    if (!rawColors.tongue && (ds.tongue_color || dsColors.tongue)) rawColors.tongue = ds.tongue_color || dsColors.tongue;
    if (!rawColors.lining && (ds.lining_color || dsColors.lining)) rawColors.lining = ds.lining_color || dsColors.lining;
    if (!rawColors.heel && (ds.heel_color || dsColors.heel)) rawColors.heel = ds.heel_color || dsColors.heel;
    persistStudioLiveColorState();

    const params = new URLSearchParams();
    if (shoeId) params.set('shoe_id', shoeId);
    const urlParams = new URLSearchParams(window.location.search || '');
    const activePaintId = window._studioActivePaintId || urlParams.get('paint_id') || ds.paint_id || '';
    if (activePaintId) params.set('paint_id', activePaintId);
    if (isPeelOff) {
      params.set('from', 'peel_off');
      if (shoeId) params.set('peel_shoe', shoeId);
    } else {
      params.set('from', 'design_studio');
    }
    try {
      sessionStorage.setItem('vayelle_studio_to_paint_colors', JSON.stringify({
        shoe_id: shoeId,
        colors: rawColors,
        gradients: (ds.component_gradients && typeof ds.component_gradients === 'object') ? Object.assign({}, ds.component_gradients) : {},
        material: ds.material || '',
        sole: ds.sole || ''
      }));
      // Save full Design Studio state (both UV decals/text AND physical 3D charms/chains/decos)
      const physRecords = (typeof studio3DDecos !== 'undefined' && studio3DDecos && typeof studio3DDecos.serializeRecords === 'function')
        ? studio3DDecos.serializeRecords(shoeId)
        : [];
      const uvRecords = Array.isArray(ds.decos) ? ds.decos.filter(d => d && d.layer_type === 'uv_decal') : [];
      const mergedDecos = [];
      const seenIds = new Set();
      physRecords.concat(Array.isArray(ds.decos) ? ds.decos : [], uvRecords).forEach(rec => {
        if (!rec) return;
        const rid = rec.id || (rec.item_id + '_' + mergedDecos.length);
        if (seenIds.has(rid)) return;
        seenIds.add(rid);
        mergedDecos.push(rec);
      });
      const _activeCfgId = (typeof activeProductModelConfigId === 'function' ? activeProductModelConfigId() : '') || (typeof activeVayelleCfg !== 'undefined' && activeVayelleCfg && (activeVayelleCfg.configId || activeVayelleCfg.id)) || '';
      const _ppLiveState = (typeof studioPeelPaintController !== 'undefined' && studioPeelPaintController && typeof studioPeelPaintController.getState === 'function')
        ? studioPeelPaintController.getState()
        : {};
      const _ppPeel = Object.assign({}, (ds.peel_off && typeof ds.peel_off === 'object') ? ds.peel_off : {}, (_ppLiveState.peel_off && typeof _ppLiveState.peel_off === 'object') ? _ppLiveState.peel_off : {});
      const _ppPaint = Object.assign({}, (ds.paint_art && typeof ds.paint_art === 'object') ? ds.paint_art : {}, (_ppLiveState.paint_art && typeof _ppLiveState.paint_art === 'object') ? _ppLiveState.paint_art : {});
      sessionStorage.setItem('vayelle_studio_roundtrip_state', JSON.stringify({
        shoe_id: shoeId,
        model_config_id: _activeCfgId,
        colors: (ds.colors && typeof ds.colors === 'object') ? Object.assign({}, ds.colors) : {},
        component_colors: rawColors,
        component_gradients: (ds.component_gradients && typeof ds.component_gradients === 'object') ? Object.assign({}, ds.component_gradients) : {},
        color: ds.color || (ds.colors && ds.colors.upper) || '',
        sole_color: ds.sole_color || (ds.colors && ds.colors.sole) || '',
        laces_color: ds.laces_color || (ds.colors && ds.colors.laces) || '',
        material: ds.material || '',
        sole: ds.sole || '',
        peel_off: _ppPeel,
        paint_art: _ppPaint,
        decos: mergedDecos
      }));
    } catch (e) { /* ignore storage quota */ }
    const targetUrl = '/paint-studio?' + params.toString();
    if (linkEl && linkEl.setAttribute) linkEl.setAttribute('href', targetUrl);
    window.location.href = targetUrl;
    return false;
  } catch (err) {
    console.warn('[Studio -> Paint Studio] Fallback navigation:', err);
    return true;
  }
}
window.openStudioInPaintStudio = openStudioInPaintStudio;

// Also preserve live colors/gradients when navigating via top navbar "Painting Studio" link from Design Studio
document.addEventListener('click', function(evt) {
  const link = evt.target && evt.target.closest ? evt.target.closest('a[href*="/paint-studio"]') : null;
  if (!link || evt.defaultPrevented || evt.metaKey || evt.ctrlKey || evt.shiftKey || evt.altKey || evt.button === 1) return;
  if (link.hasAttribute('onclick')) return;
  const href = link.getAttribute('href') || '';
  if (!href.startsWith('/paint-studio')) return;
  evt.preventDefault();
  openStudioInPaintStudio(link, false);
});
