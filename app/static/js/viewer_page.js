(function(){
  /* ── Server & URL Bootstrap ── */
  const _bootstrap = window.VAYELLE_VIEWER_BOOTSTRAP || {};
  const TRANSFER   = (_bootstrap.transfer_payload && typeof _bootstrap.transfer_payload === 'object') ? _bootstrap.transfer_payload : null;
  const params     = new URLSearchParams(window.location.search);
  let designId     = params.get('design_id') || (TRANSFER && TRANSFER.design_id) || _bootstrap.design_id || '';
  const shoeId     = params.get('shoe_id')   || (TRANSFER && TRANSFER.shoe_id)   || _bootstrap.shoe_id || 'vayelle-runner';
  const IS_LOGGED_IN = Boolean(_bootstrap.user);
  const IS_SIMPLE_MODE = Boolean(_bootstrap.simple_mode) || params.get('mode') === 'simple' || Boolean(TRANSFER && TRANSFER.mode === 'simple');
  const PEEL_OFF_WORKSPACE = Boolean(_bootstrap.peel_off_workspace) || params.get('workspace') === 'peel_off' || params.get('tab') === 'peel_paint' || Boolean(params.get('peel_paint')) || Boolean(TRANSFER && (TRANSFER.workspace === 'peel_off' || TRANSFER.tab === 'peel_paint'));
  function syncViewerPeelPaintChromeVisibility(hasSavedPeelPaint) {
    const show = !IS_SIMPLE_MODE && (PEEL_OFF_WORKSPACE || Boolean(hasSavedPeelPaint));
    const railBtn = document.getElementById('viewerPeelPaintRailBtn');
    const cmpBtn = document.getElementById('btn-compare-before-after');
    if (railBtn) railBtn.style.display = show ? '' : 'none';
    if (cmpBtn) cmpBtn.style.display = show ? '' : 'none';
  }
  syncViewerPeelPaintChromeVisibility(false);
  const SERVER_SHOE = _bootstrap.shoe || null;
  const SERVER_AI_CONCEPT = _bootstrap.ai_concept || null;
  const SERVER_MATERIALS = Array.isArray(_bootstrap.materials) ? _bootstrap.materials : [];
  const SERVER_SOLES = Array.isArray(_bootstrap.soles) ? _bootstrap.soles : [];
  const VIEWER_DESIGN_ASSETS = new Map((Array.isArray(_bootstrap.deco_assets) ? _bootstrap.deco_assets : []).map(a => [a.asset_id, a.image_path]));

  const modelConfigId = (TRANSFER && TRANSFER.model_config_id) || params.get('model_config_id') || (SERVER_SHOE && (SERVER_SHOE.model_config_id || SERVER_SHOE.shoe_id)) || shoeId;
  const _rawPaletteList = (TRANSFER && Array.isArray(TRANSFER.palette) && TRANSFER.palette.length)
    ? TRANSFER.palette
    : (params.get('palette') || '').split(',');
  const allowedPalette = _rawPaletteList.map(v=>String(v).trim().toUpperCase()).filter(v=>/^#[0-9A-F]{6}$/.test(v)).slice(0,10);

  let viewerDecos = [];
  if (TRANSFER && Array.isArray(TRANSFER.decos)) {
    viewerDecos = TRANSFER.decos.slice();
  } else {
    try { const raw = params.get('decos'); if (raw) viewerDecos = JSON.parse(raw); } catch(e) { console.warn('Invalid decos param', e); }
  }

  let viewerPeelPaintState = { peel_off: {}, paint_art: {} };
  if (typeof VayellePeelPaint !== 'undefined') {
    const transferPP = {
      peel_off: (TRANSFER && TRANSFER.peel_off && typeof TRANSFER.peel_off === 'object') ? TRANSFER.peel_off : {},
      paint_art: (TRANSFER && TRANSFER.paint_art && typeof TRANSFER.paint_art === 'object') ? TRANSFER.paint_art : {}
    };
    const hasTransferPP = Object.keys(transferPP.peel_off).length || Object.keys(transferPP.paint_art).length;
    let urlPP = { peel_off: {}, paint_art: {} };
    try {
      const rawPP = params.get('peel_paint');
      if (rawPP) urlPP = VayellePeelPaint.decodeURLParam(rawPP);
    } catch (e) {}
    const draftPP = (PEEL_OFF_WORKSPACE || designId || params.has('draft')) ? VayellePeelPaint.loadDraft(shoeId, designId) : { peel_off: {}, paint_art: {} };
    const hasUrlPP = Object.keys(urlPP.peel_off).length || Object.keys(urlPP.paint_art).length;
    const hasDraftPP = Object.keys(draftPP.peel_off).length || Object.keys(draftPP.paint_art).length;
    viewerPeelPaintState = hasTransferPP ? transferPP : (hasUrlPP ? urlPP : (hasDraftPP ? draftPP : { peel_off: {}, paint_art: {} }));
    if (typeof VayelleState !== 'undefined') {
      if (typeof VayelleState.setPeelOff === 'function') VayelleState.setPeelOff(viewerPeelPaintState.peel_off);
      if (typeof VayelleState.setPaintArt === 'function') VayelleState.setPaintArt(viewerPeelPaintState.paint_art);
    }
  }

  let matParam = ((TRANSFER && TRANSFER.material) || params.get('material') || 'mesh').toLowerCase();
  let soleParam = ((TRANSFER && TRANSFER.sole_style) || params.get('sole_style') || 'flat').toLowerCase();
  let activePartKey = null;
  let attachedSoleSlug = null;
  let activeEnvId = 'clean_atelier';
  let navMode = 'rotate';
  let activeStudioTab = null;
  let viewerPeelPaintController = null;

  /* ── Config Lookup ── */
  function buildViewerDynamicConfig(product) {
    if (!product || !product.component_mapping || !product.component_mapping.categories) return null;
    const modelUrl = product.model_url || (product.cloudinary_model && product.cloudinary_model.secure_url) || (product.model && product.model.path) || product.model_path || '';
    if (!modelUrl) return null;
    const cats = product.component_mapping.categories;
    const components = {};
    const legacyMap = {};
    Object.keys(cats).forEach(catKey => {
      const def = cats[catKey];
      if (!def || (!(def.meshes && def.meshes.length) && !(def.materials && def.materials.length))) return;
      components[catKey] = {
        label: def.label || catKey,
        identifyBy: 'dynamic',
        matchNames: Array.isArray(def.materials) ? def.materials : [],
        meshNames: Array.isArray(def.meshes) ? def.meshes : [],
        default: '#FFFFFF'
      };
      if (['upper', 'sole', 'laces', 'heel'].includes(catKey)) legacyMap[catKey] = catKey;
    });
    if (!Object.keys(components).length) return null;
    return {
      displayName: product.shoe_name || product.name || 'Custom 3D Shoe',
      category: product.category || 'sneakers',
      modelPath: modelUrl,
      draco: true,
      supportsSoleProfile: Boolean(components.sole),
      components: components,
      legacyMap: legacyMap,
      _isDynamicMapped: true
    };
  }

  const baseVayelleConfig = (typeof vayelleGetConfig === 'function') ? vayelleGetConfig(modelConfigId) : null;
  const serverModelUrl = (SERVER_SHOE && (SERVER_SHOE.model_url || (SERVER_SHOE.cloudinary_model && SERVER_SHOE.cloudinary_model.secure_url))) || '';
  const isPeelPaintLocal = (typeof VayellePeelPaint !== 'undefined' && VayellePeelPaint.isSupported(shoeId, modelConfigId));
  const vayelleConfig = baseVayelleConfig
    ? ((serverModelUrl && /^https?:\/\//i.test(serverModelUrl) && !isPeelPaintLocal)
        ? Object.assign({}, baseVayelleConfig, { _remoteModelPath: serverModelUrl })
        : baseVayelleConfig)
    : buildViewerDynamicConfig(SERVER_SHOE);

  const viewerShoeProfile = (typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.resolveShoeProfile === 'function')
    ? VayelleDecoSync.resolveShoeProfile(SERVER_SHOE, vayelleConfig)
    : { profileKey: 'unisex_sneakers', label: 'Unisex Sneakers', gender: 'Unisex', category: 'Sneakers' };
  let showAllDecos = false;

  function mergeViewerDecos(urlList, savedList, preferDraftOverSaved) {
    const allowViewerDraft = Boolean(designId || params.has('decos') || params.has('draft') || TRANSFER);
    const draftList = (allowViewerDraft && typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.loadDraft === 'function')
      ? VayelleDecoSync.loadDraft(shoeId, designId) : [];
    if (typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.mergeDecos === 'function') {
      return VayelleDecoSync.mergeDecos(urlList || [], savedList || [], draftList, shoeId, { preferDraftOverSaved: Boolean(preferDraftOverSaved) });
    }
    return Array.isArray(savedList) && savedList.length ? savedList.slice() : (Array.isArray(urlList) ? urlList.slice() : []);
  }
  viewerDecos = mergeViewerDecos(viewerDecos, [], false);
  if (TRANSFER && Array.isArray(TRANSFER.decos) && TRANSFER.decos.length && typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.saveDraft === 'function') {
    try { viewerDecos = VayelleDecoSync.saveDraft(shoeId, designId, viewerDecos); } catch (e) {}
  }

  /* ── Colors ── */
  let _liveColorSnap = null;
  try {
    const _rawLive = localStorage.getItem('vayelle_live_color_state_' + shoeId) || localStorage.getItem('vayelle_live_color_state_latest');
    if (_rawLive) {
      const _cand = JSON.parse(_rawLive);
      if (_cand && (String(_cand.shoe_id) === String(shoeId) || (modelConfigId && String(_cand.model_config_id) === String(modelConfigId)))) {
        _liveColorSnap = _cand;
      }
    }
  } catch (e) {}
  const HAS_LIVE_TRANSFER_COLORS = Boolean(
    TRANSFER && (
      (TRANSFER.component_colors && Object.keys(TRANSFER.component_colors).length) ||
      (TRANSFER.component_gradients && Object.keys(TRANSFER.component_gradients).length)
    )
  );
  const _tc = (TRANSFER && TRANSFER.colors && typeof TRANSFER.colors === 'object') ? TRANSFER.colors : ((_liveColorSnap && _liveColorSnap.colors) || {});
  const legacyColors = {
    upper : _tc.upper  || params.get('upper')  || '#E55B3C',
    sole  : _tc.sole   || params.get('sole')   || '#1A1A1A',
    toe   : _tc.toe    || params.get('toe')    || '#FFFFFF',
    heel  : _tc.heel   || params.get('heel')   || '#1A1A1A',
    laces : _tc.laces  || params.get('laces')  || '#FFFFFF',
    stripe: _tc.stripe || params.get('stripe') || '#E55B3C'
  };

  let compColors = {};
  if (vayelleConfig) {
    Object.keys(vayelleConfig.components).forEach(k => {
      compColors[k] = allowedPalette.length ? allowedPalette[Object.keys(vayelleConfig.components).indexOf(k)%allowedPalette.length] : (vayelleConfig.components[k].default || '#FFFFFF');
    });
    if (vayelleConfig.legacyMap) {
      Object.keys(vayelleConfig.legacyMap).forEach(lk => {
        const ck = vayelleConfig.legacyMap[lk];
        if (legacyColors[lk] && ck) compColors[ck] = legacyColors[lk];
      });
    }
    if (!HAS_LIVE_TRANSFER_COLORS && _liveColorSnap && _liveColorSnap.component_colors && typeof _liveColorSnap.component_colors === 'object') {
      Object.keys(_liveColorSnap.component_colors).forEach(k => {
        if (_liveColorSnap.component_colors[k]) compColors[k] = _liveColorSnap.component_colors[k];
      });
    }
    if (TRANSFER && TRANSFER.component_colors && typeof TRANSFER.component_colors === 'object') {
      Object.keys(TRANSFER.component_colors).forEach(k => {
        if (TRANSFER.component_colors[k]) compColors[k] = TRANSFER.component_colors[k];
      });
    }
    params.forEach((val, key) => {
      if (key.startsWith('comp_')) compColors[key.slice(5)] = val;
    });
    if (SERVER_AI_CONCEPT) {
      Object.keys(compColors).forEach(k => {
        if (params.has('comp_' + k) || (TRANSFER && TRANSFER.component_colors && TRANSFER.component_colors[k])) return;
        const low = String(k).toLowerCase();
        if (low.includes('insole') || low.includes('inner_base') || low.includes('cushion')) {
          compColors[k] = '#E7B39C';
        } else if (low.includes('lining') || low.includes('inner_side') || low.includes('inner')) {
          compColors[k] = '#E7D8C9';
        }
      });
    }
    if (typeof VayelleState !== 'undefined') {
      VayelleState.setProductId(shoeId);
      VayelleState.deserialize({ productId: shoeId, componentColors: compColors, material: matParam, sole: soleParam, decos: viewerDecos });
    }
  } else if (typeof VayelleState !== 'undefined') {
    VayelleState.setProductId(shoeId);
    VayelleState.setDecos(viewerDecos);
  }

  /* ── Three.js Core Setup ── */
  const container = document.getElementById('viewer-container');
  const canvas    = document.getElementById('three-canvas');
  let W = container.clientWidth || 720, H = container.clientHeight || 540;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, W / H, 0.01, 100);
  camera.position.set(2.4, 1.15, 3.25);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  let controls = null, autoRotate = true, wireframe = false;
  if (typeof THREE.OrbitControls !== 'undefined') {
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping   = true;
    controls.dampingFactor   = 0.08;
    controls.enablePan       = true;
    controls.screenSpacePanning = true;
    controls.autoRotate      = autoRotate;
    controls.autoRotateSpeed = 1.1;
    controls.minDistance     = 0.7;
    controls.maxDistance     = 14;
    controls.target.set(0, 0.05, 0);
  }
  if (typeof updateAutoRotateBtn === 'function') updateAutoRotateBtn();

  /* ── Environments & Stage ── */
  if (typeof Vayelle3DEnvironments !== 'undefined') {
    Vayelle3DEnvironments.init({
      scene, renderer, container,
      initialPreset: activeEnvId,
      onChange: (preset) => {
        activeEnvId = preset.id;
        renderEnvironmentsUI();
      }
    });
  }

  if (typeof Vayelle3DMaterials !== 'undefined') {
    Vayelle3DMaterials.init(renderer);
  }

  /* ── History Manager ── */
  let isApplyingHistory = false;
  function captureSnapshot() {
    return {
      compColors: Object.assign({}, compColors),
      legacyColors: Object.assign({}, legacyColors),
      material: matParam,
      sole: soleParam,
      attachedSole: attachedSoleSlug,
      partMaterials: (typeof Vayelle3DMaterials !== 'undefined') ? Vayelle3DMaterials.getPartOverrides() : {},
      environment: activeEnvId,
      peelOff: Object.assign({}, (viewerPeelPaintState && viewerPeelPaintState.peel_off) || {}),
      paintArt: Object.assign({}, (viewerPeelPaintState && viewerPeelPaintState.paint_art) || {})
    };
  }
  function pushHistory() {
    if (isApplyingHistory || typeof Vayelle3DHistory === 'undefined') return;
    Vayelle3DHistory.push(captureSnapshot());
  }
  function applyHistorySnapshot(snap) {
    if (!snap) return;
    isApplyingHistory = true;
    try {
      Object.assign(compColors, snap.compColors || {});
      Object.assign(legacyColors, snap.legacyColors || {});
      matParam = snap.material || 'mesh';
      soleParam = snap.sole || 'flat';
      applyVayelleColors(compColors);
      if (typeof Vayelle3DMaterials !== 'undefined') {
        Vayelle3DMaterials.setPartOverrides(snap.partMaterials || {});
        Vayelle3DMaterials.applyGlobalMaterial(matParam, matLookup, typeof VayelleAssembly !== 'undefined' ? VayelleAssembly : null, false);
        Object.keys(snap.partMaterials || {}).forEach(pk => {
          Vayelle3DMaterials.applyToComponent(pk, matLookup, snap.partMaterials[pk], typeof VayelleAssembly !== 'undefined' ? VayelleAssembly : null);
        });
      }
      if (typeof Vayelle3DEnvironments !== 'undefined' && snap.environment) {
        Vayelle3DEnvironments.setEnvironment(snap.environment);
      }
      if (typeof Vayelle3DSoles !== 'undefined') {
        attachedSoleSlug = snap.attachedSole || null;
        if (snap.attachedSole) {
          Vayelle3DSoles.confirmAttachment(snap.attachedSole, true).then(() => {
            renderSolesCollectionUI();
            updateTargetHUD();
            updateDesignSummaryUI();
          });
        } else {
          Vayelle3DSoles.detachSole(true);
        }
      }
      viewerPeelPaintState = {
        peel_off: Object.assign({}, snap.peelOff || {}),
        paint_art: Object.assign({}, snap.paintArt || {})
      };
      if (typeof viewerPeelPaintController !== 'undefined' && viewerPeelPaintController) {
        viewerPeelPaintController.setState(viewerPeelPaintState);
      }
      if (typeof VayellePeelPaint !== 'undefined') {
        VayellePeelPaint.saveDraft(shoeId, designId, viewerPeelPaintState);
      }
      if (typeof renderViewerPeelPaintUI === 'function') renderViewerPeelPaintUI();
      applyViewerSoleProfile();
      refreshAllControlsUI();
      syncViewerCustomizationLinks();
    } finally {
      isApplyingHistory = false;
    }
  }
  if (typeof Vayelle3DHistory !== 'undefined') {
    Vayelle3DHistory.init({
      onChange: (st) => {
        const u = document.getElementById('undoBtn');
        const r = document.getElementById('redoBtn');
        if (u) u.disabled = !st.canUndo;
        if (r) r.disabled = !st.canRedo;
      }
    });
  }
  window.performUndo = () => {
    if (typeof Vayelle3DHistory !== 'undefined') applyHistorySnapshot(Vayelle3DHistory.undo());
  };
  window.performRedo = () => {
    if (typeof Vayelle3DHistory !== 'undefined') applyHistorySnapshot(Vayelle3DHistory.redo());
  };

  /* ── Add-On Price Summary & Design Dock ── */
  function getMongoOption(list, slug) {
    return (list || []).find(item => String(item.slug || '').toLowerCase() === String(slug || '').toLowerCase()) || null;
  }
  function updateDesignSummaryUI() {
    const matDoc = getMongoOption(SERVER_MATERIALS, matParam);
    const activeSoleSlug = attachedSoleSlug || soleParam;
    const soleDoc = getMongoOption(SERVER_SOLES, activeSoleSlug);
    const extra = Number(matDoc ? matDoc.extra_cost : 0) + Number(soleDoc ? soleDoc.extra_cost : 0);

    const costEl = document.getElementById('addonCostValue');
    if (costEl) costEl.textContent = '+৳' + Math.round(extra);

    const metaEl = document.getElementById('dock-design-meta');
    if (metaEl) {
      const mName = (matDoc && matDoc.name) || matParam;
      const sName = (soleDoc && soleDoc.name) || activeSoleSlug;
      metaEl.textContent = mName + ' · ' + sName + (attachedSoleSlug ? ' (3D)' : '');
    }
  }

  /* ── GLB & Decal State ── */
  let glbGroup = null, fallbackGroup = null, matLookup = {}, viewerSoleMeshes = [];
  const viewerDecalOverlays = [], viewerDecalImageCache = {};
  function threeColor(h){ return new THREE.Color(String(h).startsWith('#') ? h : '#' + h); }
  function hexInt(h){ return parseInt(String(h).replace('#', ''), 16); }

  function viewerResolveDecalMesh(record) {
    if(!glbGroup) return null;
    const path=Array.isArray(record.mesh_path)?record.mesh_path.slice():[];
    if(path.length && (!path[0].name || path[0].name===glbGroup.name)) path.shift();
    let node=glbGroup;
    for(const entry of path){let next=node.children[entry.index];if(!next||(entry.name&&next.name!==entry.name))next=node.children.find(child=>child.name===entry.name);if(!next){node=null;break;}node=next;}
    if(node&&node.isMesh)return node;
    let match=null;glbGroup.traverse(obj=>{if(!match&&obj.isMesh&&obj.name===record.mesh_name)match=obj;});return match;
  }
  function viewerLoadDesignImage(assetId){
    if(viewerDecalImageCache[assetId])return Promise.resolve(viewerDecalImageCache[assetId]);
    return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{viewerDecalImageCache[assetId]=image;resolve(image);};image.onerror=reject;image.src=VIEWER_DESIGN_ASSETS.get(assetId)||('/static/designs/'+assetId+'.svg');});
  }
  function viewerClearDecalOverlays(){
    viewerDecalOverlays.splice(0).forEach(overlay=>{if(overlay.parent)overlay.parent.remove(overlay);if(overlay.material){const mats=Array.isArray(overlay.material)?overlay.material:[overlay.material];mats.forEach(m=>{if(m.map)m.map.dispose();m.dispose();});}});
  }
  async function viewerApplyUVDecals(){
    if(!glbGroup||!THREE)return;
    viewerClearDecalOverlays();
    const records=(viewerDecos||[]).filter(d=>d&&d.layer_type==='uv_decal'&&d.visible!==false&&(!d.product_id||String(d.product_id)===String(shoeId))&&VIEWER_DESIGN_ASSETS.has(d.asset_id));
    const byMesh=new Map();
    records.forEach(record=>{const mesh=viewerResolveDecalMesh(record);if(!mesh||!mesh.geometry||!mesh.geometry.attributes||!mesh.geometry.attributes.uv)return;if(!byMesh.has(mesh))byMesh.set(mesh,[]);byMesh.get(mesh).push(record);});
    for(const [mesh,meshRecords] of byMesh.entries()){
      const size=1024,paint=document.createElement('canvas');paint.width=paint.height=size;const ctx=paint.getContext('2d');ctx.clearRect(0,0,size,size);
      for(const record of meshRecords){
        try{
          const image=await viewerLoadDesignImage(record.asset_id);const u=Math.max(0,Math.min(1,Number(record.u)||0)),v=Math.max(0,Math.min(1,Number(record.v)||0));
          const w=Math.max(.025,Math.min(.45,Number(record.width_u)||.12))*size;const h=Math.max(.025,Math.min(.45,Number(record.height_v)||.12))*size;
          ctx.save();ctx.translate(u*size,v*size);ctx.rotate(-(Number(record.rotation)||0)*Math.PI/180);
          if(record.tint){const tmp=document.createElement('canvas');tmp.width=image.naturalWidth||128;tmp.height=image.naturalHeight||128;const t=tmp.getContext('2d');t.drawImage(image,0,0,tmp.width,tmp.height);t.globalCompositeOperation='source-in';t.fillStyle=record.tint;t.fillRect(0,0,tmp.width,tmp.height);ctx.drawImage(tmp,-w/2,-h/2,w,h);}
          else ctx.drawImage(image,-w/2,-h/2,w,h);
          ctx.restore();
        }catch(error){console.warn('[VAYELLE Viewer] Could not load decal',record.asset_id,error);}
      }
      const texture=new THREE.CanvasTexture(paint);texture.flipY=false;texture.encoding=THREE.sRGBEncoding;texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.needsUpdate=true;
      const original=Array.isArray(mesh.material)?mesh.material:[mesh.material];const overlayMat=new THREE.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.002,depthWrite:false,depthTest:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,toneMapped:false});
      const mats=Array.isArray(mesh.material)?original.map(()=>overlayMat):overlayMat;const overlay=new THREE.Mesh(mesh.geometry,mats);overlay.name='VAYELLE_VIEWER_UV_DECAL_'+(mesh.name||'mesh');overlay.position.copy(mesh.position);overlay.quaternion.copy(mesh.quaternion);overlay.scale.copy(mesh.scale);overlay.visible=mesh.visible;overlay.renderOrder=(mesh.renderOrder||0)+2;overlay.frustumCulled=false;overlay.userData.vayelleDecalOverlay=true;mesh.parent.add(overlay);viewerDecalOverlays.push(overlay);
    }
    updateLegacyDecoNote();
  }

  function viewerClearPhysicalDetails(){
    if(!glbGroup)return;
    glbGroup.traverse(parent=>{const matches=parent.children.filter(child=>child.userData&&child.userData.vayelleViewerPhysicalDetail);matches.forEach(group=>{parent.remove(group);group.traverse(obj=>{if(obj.geometry)obj.geometry.dispose();if(obj.material){const mats=Array.isArray(obj.material)?obj.material:[obj.material];mats.forEach(m=>m&&m.dispose&&m.dispose());}});});});
  }
  function viewerApplyPhysicalDetails(){
    if(!glbGroup||!THREE)return;
    viewerClearPhysicalDetails();
    (viewerDecos||[]).filter(d=>d&&d.layer_type==='physical_detail'&&d.visible!==false&&(!d.product_id||String(d.product_id)===String(shoeId))&&Array.isArray(d.local_position)).forEach(record=>{
      const mesh=viewerResolveDecalMesh(record);if(!mesh)return;
      const group=new THREE.Group();group.position.fromArray(record.local_position);const normal=new THREE.Vector3().fromArray(record.local_normal||[0,0,1]).normalize();group.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);group.userData.vayelleViewerPhysicalDetail=true;
      const radius=Number(record.radius)||.011;
      if(record.category==='pearls'){
        [[0,0],[-1.55,0],[1.55,0],[0,1.55],[0,-1.55],[-1.1,1.1],[1.1,-1.1]].forEach((pt,idx)=>{const mat=new THREE.MeshPhysicalMaterial({color:record.tint||0xf5eee0,roughness:.19,metalness:.06,clearcoat:.95,clearcoatRoughness:.12});const bead=new THREE.Mesh(new THREE.SphereGeometry(radius*(idx===0?1.12:1),16,12),mat);bead.position.set(pt[0]*radius,pt[1]*radius,radius*.42);bead.castShadow=true;group.add(bead);});
      }else{
        [[0,0],[-1.7,0],[1.7,0],[0,1.7],[0,-1.7]].forEach((pt,idx)=>{const mat=new THREE.MeshPhysicalMaterial({color:record.tint||0xd8e9f4,roughness:.13,metalness:.16,clearcoat:1,clearcoatRoughness:.08});const gem=new THREE.Mesh(new THREE.OctahedronGeometry(radius*(idx===0?1.25:1),0),mat);gem.position.set(pt[0]*radius,pt[1]*radius,radius*.42);gem.castShadow=true;group.add(gem);});
      }
      mesh.add(group);group.visible=record.visible!==false;
    });
    updateLegacyDecoNote();
  }
  function updateLegacyDecoNote() {
    const el = document.getElementById('studio-legacy-deco-note');
    if (!el) return;
    const count = (viewerDecos || []).filter(d => d && d.layer_type !== 'physical_3d' && d.visible !== false).length;
    el.style.display = count > 0 ? 'block' : 'none';
    if (count > 0) el.textContent = count + ' Studio 2D/bead embellishment(s) synced.';
  }

  /* ── Apply Colors & Profiles ── */
  let viewerGradients = {};
  if (TRANSFER && TRANSFER.component_gradients && typeof TRANSFER.component_gradients === 'object') {
    viewerGradients = Object.assign({}, TRANSFER.component_gradients);
  } else {
    try {
      const rawGrad = params.get('gradients');
      if (rawGrad) {
        const parsedGrad = JSON.parse(rawGrad);
        if (parsedGrad && typeof parsedGrad === 'object') viewerGradients = parsedGrad;
      } else if (_liveColorSnap && _liveColorSnap.component_gradients && typeof _liveColorSnap.component_gradients === 'object') {
        viewerGradients = Object.assign({}, _liveColorSnap.component_gradients);
      }
    } catch (e) {}
  }

  function applyViewerVertexGradient(obj, colorA, colorB) {
    if (!obj || !obj.geometry || !obj.geometry.attributes || !obj.geometry.attributes.position) return false;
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
    return true;
  }

  function _resolveViewerMatLookup(key) {
    if (matLookup[key]) return { key, mats: matLookup[key] };
    if (vayelleConfig && vayelleConfig.legacyMap && vayelleConfig.legacyMap[key]) {
      const mapped = vayelleConfig.legacyMap[key];
      if (matLookup[mapped]) return { key: mapped, mats: matLookup[mapped] };
    }
    const low = String(key || '').toLowerCase();
    const foundKey = Object.keys(matLookup).find(mk => mk.toLowerCase() === low);
    return foundKey ? { key: foundKey, mats: matLookup[foundKey] } : null;
  }

  function applyViewerComponentGradients(gradMap, group) {
    const targetGroup = group || glbGroup;
    if (!gradMap || !Object.keys(gradMap).length || !targetGroup) return;
    Object.keys(gradMap).forEach(key => {
      const gs = gradMap[key];
      if (!gs || !gs.colorA || !gs.colorB) return;
      const resolved = _resolveViewerMatLookup(key);
      if (!resolved || !resolved.mats || !resolved.mats.length) return;
      const isSole = resolved.key.toLowerCase() === 'sole';
      targetGroup.traverse(obj => {
        if (!obj.isMesh || !obj.geometry) return;
        const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
        if (mList.some(m => resolved.mats.indexOf(m) !== -1)) {
          applyViewerVertexGradient(obj, gs.colorA, gs.colorB);
        }
      });
      resolved.mats.forEach(m => {
        if (!m) return;
        if (!m.userData._vayelleOrigMapSaved) {
          m.userData._vayelleOrigMap = m.map || null;
          m.userData._vayelleOrigMapSaved = true;
        }
        if (isSole) m.map = null;
        else if (m.userData._vayelleOrigMap !== undefined) m.map = m.userData._vayelleOrigMap;
        m.vertexColors = true;
        if (m.color) m.color.setHex(0xFFFFFF);
        m.needsUpdate = true;
      });
    });
  }

  function applyVayelleColors(colors) {
    Object.keys(colors || {}).forEach(key => {
      const mats = matLookup[key];
      if (!mats) return;
      const gs = viewerGradients && viewerGradients[key];
      if (gs && gs.colorA && gs.colorB) {
        return; // Gradient takes priority over solid color for this component
      }
      const c = new THREE.Color(colors[key]);
      const isSole = key.toLowerCase() === 'sole';
      mats.forEach(m => {
        if (m && m.color) {
          if (!m.userData._vayelleOrigMapSaved) {
            m.userData._vayelleOrigMap = m.map || null;
            m.userData._vayelleOrigMapSaved = true;
          }
          if (isSole) m.map = null;
          else if (m.userData._vayelleOrigMap !== undefined) m.map = m.userData._vayelleOrigMap;
          m.vertexColors = false;
          m.color.set(c).convertSRGBToLinear();
          m.needsUpdate = true;
        }
      });
    });
    if (viewerGradients && Object.keys(viewerGradients).length) {
      applyViewerComponentGradients(viewerGradients, glbGroup);
    }
    const soleHex = (colors && (colors.Sole || colors.sole)) || legacyColors.sole;
    if (soleHex && typeof Vayelle3DSoles !== 'undefined') {
      Vayelle3DSoles.applySoleColor(soleHex);
    }
    if (typeof VayelleAssembly !== 'undefined') {
      const sel = VayelleAssembly.getSelectedPart();
      if (sel && sel.componentKey && colors[sel.componentKey] && sel.mesh) {
        const c2 = new THREE.Color(colors[sel.componentKey]);
        const ms = Array.isArray(sel.mesh.material) ? sel.mesh.material : [sel.mesh.material];
        ms.forEach(m => { if (m && m.color) { m.color.set(c2).convertSRGBToLinear(); m.needsUpdate = true; } });
      }
    }
    if (typeof viewerPeelPaintController !== 'undefined' && viewerPeelPaintController) {
      viewerPeelPaintController.notifyBaseColorChanged();
      viewerPeelPaintController.syncToModel();
    }
  }

  function applyViewerMaterialProfile() {
    if (typeof Vayelle3DMaterials === 'undefined') return;
    Vayelle3DMaterials.applyGlobalMaterial(
      matParam,
      matLookup,
      typeof VayelleAssembly !== 'undefined' ? VayelleAssembly : null,
      false
    );
  }

  function applyViewerSoleProfile() {
    if (!vayelleConfig || vayelleConfig.supportsSoleProfile === false || !viewerSoleMeshes.length) return;
    if (attachedSoleSlug) return; // physical 3D sole active instead
    const profiles = {
      flat: { heel: 1.00, toe: 1.00 },
      platform: { heel: 1.34, toe: 1.34 },
      chunky: { heel: 1.52, toe: 1.46 },
      runner: { heel: 1.24, toe: 1.10 },
      wedge: { heel: 1.56, toe: 1.04 }
    };
    const profile = profiles[soleParam || 'flat'] || profiles.flat;
    const heelDirection = Number(vayelleConfig.heelDirection || vayelleConfig.heelDirectionX || 1);
    viewerSoleMeshes.forEach(mesh => {
      const base = mesh.userData.vayelleSoleBasePositions;
      const bounds = mesh.userData.vayelleSoleBounds;
      const attribute = mesh.geometry && mesh.geometry.attributes.position;
      if (!base || !bounds || !attribute) return;
      const output = attribute.array;
      const axisIndex = Number(mesh.userData.vayelleSoleAxisIndex || 0);
      const span = Math.max(0.0001, bounds.maxAxis - bounds.minAxis);
      for (let i = 0; i < base.length; i += 3) {
        const along = base[i + axisIndex], y = base[i + 1];
        const t = Math.max(0, Math.min(1, (along - bounds.minAxis) / span));
        const heelT = heelDirection > 0 ? t : 1 - t;
        const factor = profile.toe + (profile.heel - profile.toe) * heelT;
        output[i] = base[i];
        output[i + 1] = bounds.topY - (bounds.topY - y) * factor;
        output[i + 2] = base[i + 2];
      }
      attribute.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingBox();
      mesh.geometry.computeBoundingSphere();
    });
  }

  /* ── Active Part Selection & HUD ── */
  function updateTargetHUD() {
    const labelMap = (vayelleConfig && vayelleConfig.components) || {};
    const activeLabel = activePartKey
      ? ((labelMap[activePartKey] && labelMap[activePartKey].label) || activePartKey)
      : 'All Upper Parts';

    const matLbl = document.getElementById('mat-target-label');
    const texLbl = document.getElementById('tex-target-label');
    const clrBtn = document.getElementById('mat-clear-part-btn');
    const hudTxt = document.getElementById('stage-hud-status');
    if (matLbl) matLbl.textContent = activeLabel;
    if (texLbl) texLbl.textContent = activeLabel;
    if (clrBtn) clrBtn.style.display = activePartKey ? 'inline-block' : 'none';
    if (hudTxt) {
      let msg = activePartKey ? ('Selected Part: ' + activeLabel) : 'Click any shoe part to target edits';
      if (attachedSoleSlug) msg += ' · 3D Sole: ' + attachedSoleSlug;
      hudTxt.textContent = msg;
    }

    document.querySelectorAll('#parts-quick-grid .vy-part-chip').forEach(el => {
      el.classList.toggle('active', el.dataset.comp === activePartKey);
    });
    document.querySelectorAll('#comp-controls .comp-item-card').forEach(el => {
      el.classList.toggle('is-selected', el.dataset.compCard === activePartKey);
    });
  }

  window.selectActivePart = function(compKey) {
    activePartKey = compKey || null;
    if (typeof VayelleAssembly !== 'undefined') {
      if (activePartKey) {
        const match = VayelleAssembly.getParts().find(p => p.componentKey === activePartKey);
        if (match && (!VayelleAssembly.getSelectedPart() || VayelleAssembly.getSelectedPart().id !== match.id)) {
          VayelleAssembly.selectPart(match.id);
        }
      } else {
        VayelleAssembly.deselect();
      }
    }
    updateTargetHUD();
    renderMaterialsUI();
    renderTexturesUI();
  };

  /* ── Render Materials, Parts, Textures, Environments, Soles UI ── */
  function renderMaterialsUI() {
    const grid = document.getElementById('mat-catalog-grid');
    if (!grid || typeof Vayelle3DMaterials === 'undefined') return;
    const defs = Vayelle3DMaterials.getMaterialDefs();
    const list = (SERVER_MATERIALS && SERVER_MATERIALS.length) ? SERVER_MATERIALS : Object.values(defs);

    const activePartMat = (activePartKey && Vayelle3DMaterials.getPartOverrides()[activePartKey])
      ? Vayelle3DMaterials.getPartOverrides()[activePartKey].material : matParam;

    grid.innerHTML = list.map(m => {
      const slug = String(m.slug || 'mesh').toLowerCase();
      const def = defs[slug] || defs.mesh;
      const avail = m.available !== false && m.active !== false;
      const cost = Number(m.extra_cost || 0);
      const isSel = activePartMat === slug;
      return `<button type="button" class="vy-mat-card ${isSel ? 'active' : ''} ${!avail ? 'is-unavailable' : ''}"
                ${!avail ? 'disabled' : ''} onclick="onSelectMaterial('${slug}')">
        <span class="vy-mat-orb" style="background:${def.swatch};"></span>
        <span class="vy-mat-name">${m.name || def.label}</span>
        <span class="vy-mat-cost">${!avail ? 'Unavailable' : (cost > 0 ? '+৳' + Math.round(cost) : 'Included')}</span>
      </button>`;
    }).join('');
  }

  function renderPartsQuickGrid() {
    const wrap = document.getElementById('parts-quick-grid');
    if (!wrap) return;
    const comps = (vayelleConfig && vayelleConfig.components) ? vayelleConfig.components : null;
    if (comps && Object.keys(comps).length) {
      wrap.innerHTML = Object.keys(comps).map(k => {
        const def = comps[k];
        const col = compColors[k] || def.default || '#FFFFFF';
        return `<button type="button" class="vy-part-chip ${activePartKey === k ? 'active' : ''}" data-comp="${k}" onclick="selectActivePart('${k}')">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${def.label}</span>
          <span class="vy-part-dot" style="background:${col};"></span>
        </button>`;
      }).join('');
      return;
    }
    const asmParts = (typeof VayelleAssembly !== 'undefined') ? VayelleAssembly.getParts() : [];
    if (!asmParts.length) {
      wrap.innerHTML = '<div style="font-size:.73rem;color:#64748B;grid-column:1/-1;">Single fused mesh model. Use Colors or 3D Decos.</div>';
      return;
    }
    wrap.innerHTML = asmParts.map(p => `<button type="button" class="vy-part-chip" onclick="VayelleAssembly.selectPart('${p.id}')">
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${p.label}</span>
      <span class="vy-part-dot" style="background:#94A3B8;"></span>
    </button>`).join('');
  }

  window.onSelectMaterial = function(slug) {
    if (typeof Vayelle3DMaterials === 'undefined') return;
    if (activePartKey && matLookup[activePartKey]) {
      Vayelle3DMaterials.applyToComponent(activePartKey, matLookup, { material: slug }, typeof VayelleAssembly !== 'undefined' ? VayelleAssembly : null);
    } else {
      matParam = slug;
      if (typeof VayelleState !== 'undefined' && typeof VayelleState.setMaterial === 'function') VayelleState.setMaterial(slug);
      Vayelle3DMaterials.applyGlobalMaterial(slug, matLookup, typeof VayelleAssembly !== 'undefined' ? VayelleAssembly : null, false);
    }
    pushHistory();
    renderMaterialsUI();
    updateDesignSummaryUI();
    syncViewerCustomizationLinks();
  };

  function renderTexturesUI() {
    const grid = document.getElementById('tex-catalog-grid');
    if (!grid || typeof Vayelle3DMaterials === 'undefined') return;
    const finishes = Vayelle3DMaterials.getFinishTextures();
    const overrides = Vayelle3DMaterials.getPartOverrides();
    const activeTex = (activePartKey && overrides[activePartKey]) ? overrides[activePartKey].texture : null;

    grid.innerHTML = finishes.map(f => `<button type="button" class="vy-tex-card ${activeTex === f.id ? 'active' : ''}" onclick="onSelectTextureFinish('${f.id}')">
      <span class="vy-tex-swatch" style="background:${f.swatch};"></span>
      <span>
        <strong style="display:block;font-size:.76rem;color:#0F172A;">${f.label}</strong>
        <small style="display:block;font-size:.64rem;color:#64748B;line-height:1.3;">${f.desc}</small>
      </span>
    </button>`).join('');
  }

  window.onSelectTextureFinish = function(finishId) {
    if (typeof Vayelle3DMaterials === 'undefined') return;
    const asm = typeof VayelleAssembly !== 'undefined' ? VayelleAssembly : null;
    if (activePartKey && matLookup[activePartKey]) {
      Vayelle3DMaterials.applyToComponent(activePartKey, matLookup, { texture: finishId }, asm);
    } else {
      // Apply only to primary non-hardware/non-sole components
      Object.keys(matLookup).forEach(k => {
        if (!/(sole|lace|stitch|ring|hook|insole|lining|inside|tag)/i.test(k)) {
          Vayelle3DMaterials.applyToComponent(k, matLookup, { texture: finishId }, asm);
        }
      });
    }
    pushHistory();
    renderTexturesUI();
  };

  function renderEnvironmentsUI() {
    if (typeof Vayelle3DEnvironments === 'undefined') return;
    const presets = Vayelle3DEnvironments.getPresets();
    const curId = Vayelle3DEnvironments.getCurrentId();
    const curPreset = presets.find(p => p.id === curId) || presets[0];

    const dockLbl = document.getElementById('dock-env-label');
    if (dockLbl) dockLbl.textContent = curPreset.name;

    const strip = document.getElementById('bottom-env-strip');
    if (strip) {
      strip.innerHTML = presets.map(p => `<button type="button" class="vy-env-chip ${p.id === curId ? 'active' : ''}" onclick="selectStudioEnv('${p.id}')">
        <span class="vy-env-swatch" style="background:${p.swatch};"></span>
        <span>${p.name.split(' ')[0]}</span>
      </button>`).join('');
    }

    const drawerList = document.getElementById('env-drawer-list');
    if (drawerList) {
      drawerList.innerHTML = presets.map(p => `<button type="button" class="vy-tex-card ${p.id === curId ? 'active' : ''}" onclick="selectStudioEnv('${p.id}')">
        <span class="vy-tex-swatch" style="background:${p.swatch};"></span>
        <span>
          <strong style="display:block;font-size:.76rem;color:#0F172A;">${p.name}</strong>
          <small style="display:block;font-size:.64rem;color:#64748B;">${p.kicker}</small>
        </span>
      </button>`).join('');
    }
  }

  window.selectStudioEnv = function(presetId) {
    if (typeof Vayelle3DEnvironments !== 'undefined') {
      Vayelle3DEnvironments.setEnvironment(presetId);
      pushHistory();
    }
  };

  /* ── Interactive 3D Soles Collection & Drag/Drop ── */
  let draggingSoleSlug = null;

  function renderSolesCollectionUI() {
    const grid = document.getElementById('sole-catalog-grid');
    const note = document.getElementById('sole-compat-note');
    const detachBtn = document.getElementById('sole-detach-btn');
    if (!grid || typeof Vayelle3DSoles === 'undefined') return;

    const analysis = Vayelle3DSoles.getAnalysis();
    if (note) {
      if (analysis.canSwap) {
        note.className = 'vy-sole-compat-note is-compatible';
        note.textContent = 'Compatible · Drag any 3D sole onto shoe or click Preview to snap & merge.';
      } else {
        note.className = 'vy-sole-compat-note is-incompatible';
        note.textContent = analysis.incompatReason || '3D sole swapping unavailable on this model.';
      }
    }
    if (detachBtn) {
      detachBtn.style.display = analysis.attachedSlug ? 'block' : 'none';
    }

    const soles = Vayelle3DSoles.getCatalog();
    if (!soles.length) {
      grid.innerHTML = '<div style="font-size:.73rem;color:#64748B;">No 3D soles configured.</div>';
      return;
    }

    grid.innerHTML = soles.map(s => {
      const compat = Vayelle3DSoles.checkCompatibility(s.slug);
      const isAttached = analysis.attachedSlug === s.slug;
      const isActiveProfile = soleParam === s.slug && !analysis.attachedSlug;
      const costText = !s.available ? 'Unavailable' : (s.extra_cost > 0 ? '+৳' + Math.round(s.extra_cost) : 'Included');
      return `<div class="vy-sole-card ${(isAttached || isActiveProfile) ? 'active' : ''} ${(!compat.compatible || !s.available) ? 'is-disabled' : ''}"
                   draggable="${compat.compatible && s.available ? 'true' : 'false'}"
                   data-sole-slug="${s.slug}">
        <div class="vy-sole-thumb">
          <img src="${s.preview_url}" alt="${s.name}" loading="lazy">
        </div>
        <div class="vy-sole-meta">
          <strong>${s.name}</strong>
          <span>${costText}</span>
        </div>
        <div class="vy-sole-desc">${s.description || '3D physical sole geometry.'}</div>
        <div class="vy-sole-card-actions">
          <button type="button" ${(!compat.compatible || !s.available) ? 'disabled' : ''} onclick="preview3DSole('${s.slug}')">${isAttached ? 'Re-align' : 'Preview'}</button>
          <button type="button" class="is-primary" ${(!compat.compatible || !s.available) ? 'disabled' : ''} onclick="quickAttach3DSole('${s.slug}')">${isAttached ? 'Attached' : 'Attach'}</button>
        </div>
      </div>`;
    }).join('');

    grid.querySelectorAll('.vy-sole-card[draggable="true"]').forEach(card => {
      card.addEventListener('dragstart', e => {
        draggingSoleSlug = card.dataset.soleSlug;
        if (e.dataTransfer) {
          e.dataTransfer.setData('text/plain', draggingSoleSlug);
          e.dataTransfer.effectAllowed = 'copy';
        }
        Vayelle3DSoles.startPreview(draggingSoleSlug, { x: 0.4, y: -0.25, z: 0.3 });
      });
      card.addEventListener('dragend', () => {
        draggingSoleSlug = null;
        container.classList.remove('is-drag-over');
      });
    });
  }

  container.addEventListener('dragover', e => {
    if (!draggingSoleSlug) return;
    e.preventDefault();
    container.classList.add('is-drag-over');
    if (typeof Vayelle3DSoles !== 'undefined') {
      Vayelle3DSoles.updateDragPointer(e.clientX, e.clientY);
    }
  });
  container.addEventListener('dragleave', () => container.classList.remove('is-drag-over'));
  container.addEventListener('drop', e => {
    e.preventDefault();
    container.classList.remove('is-drag-over');
    const slug = draggingSoleSlug || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
    draggingSoleSlug = null;
    if (!slug || typeof Vayelle3DSoles === 'undefined') return;
    Vayelle3DSoles.updateDragPointer(e.clientX, e.clientY);
    Vayelle3DSoles.confirmAttachment(slug);
  });

  window.preview3DSole = function(slug) {
    if (typeof Vayelle3DSoles === 'undefined') return;
    Vayelle3DSoles.startPreview(slug);
  };
  window.quickAttach3DSole = function(slug) {
    if (typeof Vayelle3DSoles === 'undefined') return;
    Vayelle3DSoles.confirmAttachment(slug);
  };
  window.confirmSoleAttachment = function() {
    if (typeof Vayelle3DSoles === 'undefined') return;
    Vayelle3DSoles.confirmAttachment();
  };
  window.cancelSolePreview = function() {
    if (typeof Vayelle3DSoles === 'undefined') return;
    Vayelle3DSoles.cancelPreview();
  };
  window.detachAttachedSole = function() {
    if (typeof Vayelle3DSoles === 'undefined') return;
    Vayelle3DSoles.detachSole();
  };

  if (typeof Vayelle3DSoles !== 'undefined') {
    Vayelle3DSoles.init({
      scene, camera, renderer, controls,
      assembly: typeof VayelleAssembly !== 'undefined' ? VayelleAssembly : null,
      environments: typeof Vayelle3DEnvironments !== 'undefined' ? Vayelle3DEnvironments : null,
      mongoSoles: SERVER_SOLES,
      onReady: () => renderSolesCollectionUI(),
      onAnalysis: () => renderSolesCollectionUI(),
      onPreviewChange: (st) => {
        const pill = document.getElementById('sole-merge-pill');
        const title = document.getElementById('sole-merge-title');
        const sub = document.getElementById('sole-merge-sub');
        const kicker = document.getElementById('sole-merge-kicker');
        if (!pill) return;
        if (st && st.active && st.item) {
          pill.classList.add('is-visible');
          if (title) title.textContent = st.item.name;
          if (kicker) kicker.textContent = st.snapped ? 'Snapped to Shoe Seam' : 'Drag Closer to Snap';
          if (sub) sub.textContent = st.snapped ? 'Ready to merge onto shoe upper.' : 'Move pointer over shoe sole to snap.';
        } else {
          pill.classList.remove('is-visible');
        }
      },
      onAttached: (slug) => {
        attachedSoleSlug = slug;
        soleParam = slug;
        if (typeof VayelleState !== 'undefined' && typeof VayelleState.setSole === 'function') VayelleState.setSole(slug);
        pushHistory();
        renderSolesCollectionUI();
        updateTargetHUD();
        updateDesignSummaryUI();
        syncViewerCustomizationLinks();
      },
      onDetached: () => {
        attachedSoleSlug = null;
        pushHistory();
        renderSolesCollectionUI();
        updateTargetHUD();
        updateDesignSummaryUI();
        syncViewerCustomizationLinks();
      },
      onStatus: (msg, tone) => {
        const note = document.getElementById('sole-compat-note');
        if (note && msg) {
          note.className = 'vy-sole-compat-note ' + (tone === 'warn' ? 'is-incompatible' : 'is-compatible');
          note.textContent = msg;
        }
      }
    });
  }

  /* ── Component Color Panel ── */
  function buildCompPanel(cfg) {
    const ctrl = document.getElementById('comp-controls');
    if (!ctrl || !cfg) return;
    const SWATCHES = allowedPalette.length ? allowedPalette : ['#FFFFFF','#1A1A1A','#E55B3C','#2563EB','#10B981','#F59E0B','#8B4E6B','#D4B996'];
    ctrl.innerHTML = Object.keys(cfg.components).map(key => {
      const def = cfg.components[key];
      const val = compColors[key] || def.default || '#FFFFFF';
      return `<div class="comp-item-card" data-comp-card="${key}">
        <div class="comp-row">
          <label title="${key}" onclick="selectActivePart('${key}')">${def.label}</label>
          <div class="comp-mini-actions">
            <button type="button" class="mini-icon-btn" title="Show/Hide" onclick="toggleCompGroupVisibility('${key}', this)">Hide</button>
            <button type="button" class="mini-icon-btn" title="Isolate" onclick="isolateCompGroup('${key}')">Iso</button>
          </div>
          ${allowedPalette.length ? '' : `<input type="color" value="${val}" data-comp="${key}"
            oninput="onCompColorChange(this.dataset.comp, this.value)"
            onchange="onCompColorChange(this.dataset.comp, this.value)" />`}
        </div>
        <div class="comp-swatches">
          ${SWATCHES.map(sw => `<span class="comp-swatch" style="background:${sw};"
            onclick="onCompColorChange('${key}','${sw}')" title="${sw}"></span>`).join('')}
        </div>
      </div>`;
    }).join('');
    if (cfg.brandingNote || cfg.notes) {
      const noteEl = document.getElementById('comp-panel-note');
      if (noteEl) {
        noteEl.textContent = (cfg.brandingNote || '') + (cfg.notes ? ' — ' + cfg.notes : '');
        noteEl.style.display = 'block';
      }
    }
  }

  window.onCompColorChange = function(key, hex) {
    if (allowedPalette.length && !allowedPalette.includes(String(hex).toUpperCase())) return;
    compColors[key] = hex;
    if (vayelleConfig && vayelleConfig.legacyMap) {
      Object.keys(vayelleConfig.legacyMap).forEach(lk => { if (vayelleConfig.legacyMap[lk] === key) legacyColors[lk] = hex; });
    }
    if (typeof VayelleState !== 'undefined') VayelleState.setColor(key, hex);
    applyVayelleColors({ [key]: hex });
    const inp = document.querySelector(`input[data-comp="${key}"]`);
    if (inp) inp.value = hex;
    renderPartsQuickGrid();
    pushHistory();
    syncViewerCustomizationLinks();
  };

  window.toggleCompGroupVisibility = function(key, btn) {
    if (typeof VayelleAssembly === 'undefined') return;
    const matches = VayelleAssembly.getParts().filter(p => p.componentKey === key);
    if (!matches.length) return;
    const nextVis = !matches.every(p => p.visible);
    matches.forEach(p => VayelleAssembly.setPartVisible(p.id, nextVis));
    if (btn) btn.classList.toggle('is-active', !nextVis);
  };
  window.isolateCompGroup = function(key) {
    if (typeof VayelleAssembly === 'undefined') return;
    const match = VayelleAssembly.getParts().find(p => p.componentKey === key);
    if (match) VayelleAssembly.isolatePart(match.id);
  };

  /* ── Decorations & Assembly Initialization ── */
  let activeDecoCategory = 'all', decoPlacementMode = 'click', activeQuickZone = 'outer_side', armedDecoItemId = null;

  if (typeof Vayelle3DDecos !== 'undefined') {
    Vayelle3DDecos.init({
      scene, camera, renderer, controls,
      assembly: typeof VayelleAssembly !== 'undefined' ? VayelleAssembly : null,
      onManifestLoaded: () => renderDecoCatalog(),
      onInstancesChange: (list, sel) => {
        const physicalRecords = (typeof Vayelle3DDecos.serializeRecords === 'function') ? Vayelle3DDecos.serializeRecords(shoeId) : [];
        const nonPhysical = (viewerDecos || []).filter(d => d && d.layer_type !== 'physical_3d');
        const combined = nonPhysical.concat(physicalRecords);
        viewerDecos = (typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.saveDraft === 'function')
          ? VayelleDecoSync.saveDraft(shoeId, designId, combined) : combined;
        if (typeof VayelleState !== 'undefined' && typeof VayelleState.setDecos === 'function') VayelleState.setDecos(viewerDecos);
        syncViewerCustomizationLinks();
        updateLegacyDecoNote();
        renderAppliedDecos(list, sel);
        renderDecoInspector(sel);
      },
      onSelect: (sel) => { renderAppliedDecos(Vayelle3DDecos.getInstances(), sel); renderDecoInspector(sel); },
      onPlaceModeChange: (state) => {
        const banner = document.getElementById('viewer-place-banner');
        const txt = document.getElementById('viewer-place-banner-text');
        if (state.mode === 'place' && state.item) {
          armedDecoItemId = state.item.id;
          if (banner && txt) { txt.textContent = 'Click anywhere on the shoe to place ' + state.item.name; banner.style.display = 'flex'; }
          if (controls) { autoRotate = false; controls.autoRotate = false; updateAutoRotateBtn(); }
        } else if (state.mode === 'reposition') {
          armedDecoItemId = null;
          if (banner && txt) { txt.textContent = 'Click a new point on the shoe to move decoration'; banner.style.display = 'flex'; }
        } else {
          armedDecoItemId = null;
          if (banner) banner.style.display = 'none';
        }
        renderDecoCatalog();
        renderDecoInspector(Vayelle3DDecos.getSelectedInstance());
      },
      onStatus: (msg) => {
        const el = document.getElementById('deco-status-line');
        if (el) el.textContent = msg || '';
      }
    });
  }

  if (typeof VayelleAssembly !== 'undefined') {
    VayelleAssembly.init({
      scene, camera, renderer, controls,
      canSelectOnClick: (e) => {
        if (typeof activeStudioTab !== 'undefined' && activeStudioTab === 'peel_paint') return false;
        if (typeof Vayelle3DDecos !== 'undefined') {
          if (Vayelle3DDecos.isPlaceModeActive()) return false;
          if (Vayelle3DDecos.wasEventConsumed(e)) return false;
        }
        return true;
      },
      onSelect: (part) => {
        renderAssemblyInspector(part);
        if (part && part.componentKey) {
          activePartKey = part.componentKey;
          updateTargetHUD();
          renderMaterialsUI();
          renderTexturesUI();
        }
      },
      onPartsChange: (parts) => {
        renderAssemblyParts(parts);
        renderAssemblyInspector(VayelleAssembly.getSelectedPart());
        renderPartsQuickGrid();
      },
      onExplodeChange: (factor) => {
        const pct = Math.round(factor * 100);
        const sl = document.getElementById('asm-explode-slider');
        const lbl = document.getElementById('asm-explode-pct');
        const btn = document.getElementById('asm-explode-btn');
        if (sl) sl.value = pct;
        if (lbl) lbl.textContent = pct + '%';
        if (btn) {
          btn.classList.toggle('is-exploded', factor > 0.45);
          btn.textContent = factor > 0.45 ? 'Assemble Shoe' : 'Explode Shoe';
        }
        if (typeof Vayelle3DSoles !== 'undefined') Vayelle3DSoles.applyExplodeOffset(factor);
      }
    });
  }

  function hydrateViewerDecorations(savedDecos) {
    viewerDecos = mergeViewerDecos(viewerDecos, Array.isArray(savedDecos) ? savedDecos : [], false);
    if (typeof VayelleState !== 'undefined' && typeof VayelleState.setDecos === 'function') VayelleState.setDecos(viewerDecos);
    viewerApplyUVDecals();
    viewerApplyPhysicalDetails();
    updateLegacyDecoNote();
    syncViewerCustomizationLinks();
    if (typeof Vayelle3DDecos !== 'undefined' && typeof Vayelle3DDecos.hydrateRecords === 'function' && (glbGroup || fallbackGroup)) {
      const physicalRecords = (viewerDecos || []).filter(d => d && d.layer_type === 'physical_3d');
      Vayelle3DDecos.hydrateRecords(physicalRecords, { productId: shoeId, silent: true }).then(() => {
        const curSel = Vayelle3DDecos.getSelectedInstance();
        renderAppliedDecos(Vayelle3DDecos.getInstances(), curSel);
        renderDecoInspector(curSel);
      }).catch(err => console.warn('[VAYELLE Viewer] Deco hydration error:', err));
    }
  }

  function frameModelInStage(group, cfg) {
    if (!group) return;
    group.updateMatrixWorld(true);
    if (typeof Vayelle3DEnvironments !== 'undefined') Vayelle3DEnvironments.snapStageToModel(group);
    const info = (typeof VayelleAssembly !== 'undefined' && VayelleAssembly._shoeInfo) ? VayelleAssembly._shoeInfo : null;
    if (info) {
      const center = info.center.clone();
      const D = Math.max(info.maxDim || 2.5, 1.5);
      const pos = center.clone()
        .addScaledVector(info.toeDir, D * 0.96)
        .addScaledVector(info.latVec, D * 1.16)
        .addScaledVector(new THREE.Vector3(0, 1, 0), D * 0.56);
      camera.position.copy(pos);
      if (controls) { controls.target.copy(center); controls.update(); }
      return;
    }
    const box = new THREE.Box3().setFromObject(group);
    if (!box.isEmpty()) {
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const D = Math.max(size.x, size.y, size.z, 1.5);
      camera.position.set(center.x + D * 0.96, center.y + D * 0.56, center.z + D * 1.16);
      if (controls) { controls.target.copy(center); controls.update(); }
    }
  }

  function onModelReady(group, cfg) {
    try { if (typeof VayelleAssembly !== 'undefined') VayelleAssembly.indexModel(group, cfg || null); } catch (e) { console.error('[VAYELLE 3D] Assembly index error:', e); }
    try { frameModelInStage(group, cfg); } catch (e) { console.error('[VAYELLE 3D] Frame error:', e); }
    try { if (typeof Vayelle3DDecos !== 'undefined') Vayelle3DDecos.setTargetModel(group, cfg || null, shoeId); } catch (e) { console.error('[VAYELLE 3D] Decos target error:', e); }
    try {
      if (typeof Vayelle3DSoles !== 'undefined') {
        Vayelle3DSoles.analyzeShoe(group, cfg || null, SERVER_SHOE, (typeof VayelleAssembly !== 'undefined') ? VayelleAssembly._shoeInfo : null);
      }
    } catch (e) { console.error('[VAYELLE 3D] Soles analyze error:', e); }
    try {
      if (typeof attachViewerPeelPaintController === 'function') {
        attachViewerPeelPaintController(group);
      }
    } catch (e) { console.error('[VAYELLE 3D] Peel-paint attach error:', e); }
    try {
      const vpPaintId = (TRANSFER && TRANSFER.paint_id) || new URLSearchParams(window.location.search).get('paint_id') || '';
      if (viewerGradients && Object.keys(viewerGradients).length) {
        applyViewerComponentGradients(viewerGradients, group);
      }
      if (vpPaintId) applyViewerPaintedTextures(vpPaintId, group);
    } catch (e) { console.error('[VAYELLE 3D] Painted texture apply error:', e); }
    try { hydrateViewerDecorations(null); } catch (e) { console.error('[VAYELLE 3D] Deco hydrate error:', e); }
    try { refreshAllControlsUI(); } catch (e) { console.error('[VAYELLE 3D] UI refresh error:', e); }
    try { pushHistory(); } catch (e) { console.error('[VAYELLE 3D] History push error:', e); }
  }

  /* ── Load VAYELLE GLB ── */
  function loadVayelleGLB(cfg, onDone, onErr) {
    const loader = (typeof createVayelleGLTFLoader === 'function') ? createVayelleGLTFLoader() : new THREE.GLTFLoader();
    const overlay = document.getElementById('loading-overlay');
    const badge   = document.getElementById('model-badge');

    const startLoad = () => loader.load(
      cfg.modelPath,
      function(gltf) {
        const group = gltf.scene;
        const hidden = cfg.hiddenNodes || [];
        matLookup = {};
        viewerSoleMeshes = [];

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

          Object.keys(cfg.components).forEach(key => {
            const def = cfg.components[key];
            let matchedSoleMesh = false;
            mats.forEach((m, i) => {
              if (!m) return;
              const materialNames = Array.isArray(def.matchNames) && def.matchNames.length ? def.matchNames : [key];
              const meshNames = Array.isArray(def.meshNames) ? def.meshNames : [];
              const match = (def.identifyBy === 'material' && materialNames.indexOf(m.name) !== -1) ||
                            (def.identifyBy === 'node' && obj.name === key) ||
                            (def.identifyBy === 'dynamic' && (meshNames.indexOf(obj.name) !== -1 || (m.name && def.matchNames && def.matchNames.indexOf(m.name) !== -1)));
              if (match) {
                const cl = m.clone();
                if (Array.isArray(obj.material)) obj.material[i] = cl;
                else obj.material = cl;
                if (!matLookup[key]) matLookup[key] = [];
                matLookup[key].push(cl);
                if (key.toLowerCase() === 'sole') matchedSoleMesh = true;
              }
            });
            if (key.toLowerCase() === 'sole' && def.identifyBy === 'node' && obj.name === key) matchedSoleMesh = true;
            if (matchedSoleMesh && obj.geometry && !obj.userData.vayelleSoleBasePositions) {
              obj.geometry = obj.geometry.clone();
              const position = obj.geometry.attributes.position;
              if (position) {
                const base = new Float32Array(position.array);
                const axisIndex = cfg.soleAxis === 'z' ? 2 : 0;
                let minAxis = Infinity, maxAxis = -Infinity, topY = -Infinity;
                for (let vi = 0; vi < base.length; vi += 3) {
                  minAxis = Math.min(minAxis, base[vi + axisIndex]);
                  maxAxis = Math.max(maxAxis, base[vi + axisIndex]);
                  topY = Math.max(topY, base[vi + 1]);
                }
                obj.userData.vayelleSoleBasePositions = base;
                obj.userData.vayelleSoleAxisIndex = axisIndex;
                obj.userData.vayelleSoleBounds = { minAxis, maxAxis, topY };
                viewerSoleMeshes.push(obj);
              }
            }
          });
        });

        const box    = new THREE.Box3().setFromObject(group);
        const center = box.getCenter(new THREE.Vector3());
        const size   = box.getSize(new THREE.Vector3());
        const sc     = 2.6 / Math.max(size.x, size.y, size.z, 0.001);
        group.scale.setScalar(sc);
        group.position.sub(center.multiplyScalar(sc));

        applyVayelleColors(compColors);
        scene.add(group);
        glbGroup = group;
        try {
          applyViewerMaterialProfile();
          applyViewerSoleProfile();
          onModelReady(group, cfg);
        } finally {
          if (overlay) overlay.style.display = 'none';
          if (badge)   badge.textContent = (cfg.displayName || 'Shoe') + ' · Full 3D Studio';
        }
        if (onDone) onDone(group);
      },
      function(xhr) {
        if (overlay && xhr.total) {
          const pct = Math.round(xhr.loaded / xhr.total * 100);
          const lbl = document.getElementById('load-label-text');
          if (lbl) lbl.textContent = 'Loading ' + (cfg.displayName || 'model') + '... ' + pct + '%';
        }
      },
      function(err) {
        const fallbackPath = cfg._localModelPath || cfg._remoteModelPath;
        if (fallbackPath && cfg.modelPath !== fallbackPath) {
          loadVayelleGLB(Object.assign({}, cfg, { modelPath: fallbackPath }), onDone, onErr);
          return;
        }
        console.error('[VAYELLE 3D] GLB load error:', err);
        if (overlay) overlay.style.display = 'none';
        if (onErr) onErr(err);
        else buildFallbackShoe();
      }
    );
    if (typeof whenVayelleDecodersReady === 'function') whenVayelleDecodersReady().then(startLoad);
    else startLoad();
  }

  function loadLegacyGLB() {
    if (typeof THREE.GLTFLoader === 'undefined') { buildFallbackShoe(); return; }
    const loader = (typeof createVayelleGLTFLoader === 'function') ? createVayelleGLTFLoader() : new THREE.GLTFLoader();
    const overlay = document.getElementById('loading-overlay');
    const startLegacy = () => loader.load('/static/models/customizer_shoe.glb',
      function(gltf) {
        glbGroup = gltf.scene;
        glbGroup.scale.set(1.4, 1.4, 1.4);
        glbGroup.position.set(0, -0.25, 0);
        glbGroup.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        applyLegacyColors(glbGroup, legacyColors);
        scene.add(glbGroup);
        onModelReady(glbGroup, null);
        if (overlay) overlay.style.display = 'none';
        document.getElementById('model-badge').textContent = '3D Studio · Sneaker';
        if (designId) fetchAndApplyDesign();
      },
      undefined,
      function() { buildFallbackShoe(); if (overlay) overlay.style.display = 'none'; }
    );
    if (typeof whenVayelleDecodersReady === 'function') whenVayelleDecodersReady().then(startLegacy);
    else startLegacy();
  }

  function loadManagerUploadedGLB(modelPath) {
    const overlay = document.getElementById('loading-overlay');
    const badge = document.getElementById('model-badge');
    const loader = (typeof createVayelleGLTFLoader === 'function') ? createVayelleGLTFLoader() : new THREE.GLTFLoader();
    const startManagerLoad = () => loader.load(modelPath, function(gltf) {
      glbGroup = gltf.scene;
      let meshCount = 0;
      glbGroup.traverse(obj => {
        if (!obj.isMesh) return;
        meshCount += 1;
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (Array.isArray(obj.material)) obj.material = obj.material.map(m => m ? m.clone() : m);
        else if (obj.material) obj.material = obj.material.clone();
      });
      const bounds = new THREE.Box3().setFromObject(glbGroup);
      if (!meshCount || bounds.isEmpty()) {
        if (overlay) overlay.style.display = 'none';
        document.getElementById('error-msg').textContent = 'This uploaded GLB has no visible 3D mesh.';
        document.getElementById('error-overlay').style.display = 'flex';
        return;
      }
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      const scale = 2.6 / Math.max(size.x, size.y, size.z, 0.0001);
      glbGroup.scale.setScalar(scale);
      glbGroup.position.sub(center.multiplyScalar(scale));
      scene.add(glbGroup);
      applyLegacyColors(glbGroup, legacyColors);
      onModelReady(glbGroup, null);
      if (overlay) overlay.style.display = 'none';
      if (badge) badge.textContent = 'Full 3D · Custom GLB';
      const note = document.getElementById('comp-controls');
      if (note) note.innerHTML = '<div style="font-size:.76rem;color:#64748B;line-height:1.5;">Manager-uploaded 3D model. Use Assembly or 3D Decos for customization.</div>';
      if (designId) fetchAndApplyDesign();
    }, undefined, function(err) {
      console.error('[VAYELLE Viewer] Manager GLB load failed:', err);
      if (overlay) overlay.style.display = 'none';
      document.getElementById('error-overlay').style.display = 'flex';
    });
    if (typeof whenVayelleDecodersReady === 'function') whenVayelleDecodersReady().then(startManagerLoad);
    else startManagerLoad();
  }

  function applyLegacyColors(group, colors) {
    group.traverse(o => {
      if (!o.isMesh || !o.material) return;
      if (!o._vayelleCloned) { o.material = o.material.clone(); o._vayelleCloned = true; }
      const name = (o.name||'').toLowerCase(), mat = (o.material.name||'').toLowerCase();
      if (name.includes('side')||name.includes('plane_1')||mat.includes('upper')) o.material.color.set(threeColor(colors.upper)).convertSRGBToLinear();
      else if (name.includes('front')||mat.includes('sidedesign')) o.material.color.set(threeColor(colors.toe)).convertSRGBToLinear();
      else if (name.includes('back')||name.includes('middle_back')||mat.includes('bottumback')) o.material.color.set(threeColor(colors.heel)).convertSRGBToLinear();
      else if (name.includes('bottum')||name.includes('cube002')||mat.includes('sole')) o.material.color.set(threeColor(colors.sole)).convertSRGBToLinear();
      else if (name.includes('lace')||name.includes('ring')||mat.includes('upper.002')) o.material.color.set(threeColor(colors.laces)).convertSRGBToLinear();
      else if (name.includes('logo')||name.includes('stitch')||mat.includes('brick')) o.material.color.set(threeColor(colors.stripe)).convertSRGBToLinear();
      o.material.needsUpdate = true;
    });
  }

  function buildFallbackShoe() {
    fallbackGroup = new THREE.Group();
    const soleMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 0.88), new THREE.MeshStandardMaterial({ color: hexInt(legacyColors.sole), roughness: 0.75 }));
    soleMesh.name = 'Outsole'; soleMesh.position.set(0, -0.3, 0); soleMesh.castShadow = true;
    fallbackGroup.add(soleMesh);
    const upperMesh = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.68, 0.78), new THREE.MeshStandardMaterial({ color: hexInt(legacyColors.upper), roughness: 0.45 }));
    upperMesh.name = 'Upper_Body'; upperMesh.position.set(-0.1, 0.1, 0); upperMesh.castShadow = true;
    fallbackGroup.add(upperMesh);
    fallbackGroup.position.y = 0.08;
    scene.add(fallbackGroup);
    onModelReady(fallbackGroup, null);
    document.getElementById('model-badge').textContent = '3D Preview (Geometric)';
  }

  /* ── Save & Hydrate Design ── */
  function fetchAndApplyDesign() {
    if (!designId) return;
    fetch('/api/designs/' + designId).then(r => r.json()).then(d => {
      const ds = (d.design || d).design_state || (d.design || d);
      if (ds && ds.material) matParam = ds.material;
      if (ds && (ds.sole || ds.sole_style)) soleParam = ds.sole || ds.sole_style;
      if (ds && ds.environment && typeof Vayelle3DEnvironments !== 'undefined') {
        Vayelle3DEnvironments.setEnvironment(ds.environment, true);
      }
      if (!HAS_LIVE_TRANSFER_COLORS && ds && ds.component_gradients && typeof ds.component_gradients === 'object') {
        viewerGradients = Object.assign({}, viewerGradients, ds.component_gradients);
      }
      if (!HAS_LIVE_TRANSFER_COLORS && ds && ds.component_colors && Object.keys(matLookup).length) {
        Object.assign(compColors, ds.component_colors);
        applyVayelleColors(compColors);
        Object.keys(compColors).forEach(k => {
          const inp = document.querySelector(`input[data-comp="${k}"]`);
          if (inp) inp.value = compColors[k];
        });
      } else if (!HAS_LIVE_TRANSFER_COLORS && ds && ds.colors) {
        Object.assign(legacyColors, ds.colors);
        if (glbGroup) applyLegacyColors(glbGroup, legacyColors);
      }
      if (viewerGradients && Object.keys(viewerGradients).length && glbGroup) {
        applyViewerComponentGradients(viewerGradients, glbGroup);
      }
      if (glbGroup) {
        applyViewerMaterialProfile();
        if (ds && ds.part_materials && typeof Vayelle3DMaterials !== 'undefined') {
          Vayelle3DMaterials.setPartOverrides(ds.part_materials);
          Object.keys(ds.part_materials).forEach(pk => {
            Vayelle3DMaterials.applyToComponent(pk, matLookup, ds.part_materials[pk], typeof VayelleAssembly !== 'undefined' ? VayelleAssembly : null);
          });
        }
        applyViewerSoleProfile();
        if (ds && ds.attached_sole && typeof Vayelle3DSoles !== 'undefined') {
          Vayelle3DSoles.confirmAttachment(ds.attached_sole);
        }
      }
      hydrateViewerDecorations(ds && Array.isArray(ds.decos) ? ds.decos : []);
      if (ds && (ds.peel_off || ds.paint_art) && typeof VayellePeelPaint !== 'undefined') {
        viewerPeelPaintState = VayellePeelPaint.normalizeState({ peel_off: ds.peel_off, paint_art: ds.paint_art });
        VayellePeelPaint.saveDraft(shoeId, designId, viewerPeelPaintState);
        if (typeof viewerPeelPaintController !== 'undefined' && viewerPeelPaintController) {
          viewerPeelPaintController.setState(viewerPeelPaintState);
        }
        const restoredCount = Object.keys(viewerPeelPaintState.peel_off || {}).length + Object.keys(viewerPeelPaintState.paint_art || {}).length;
        syncViewerPeelPaintChromeVisibility(restoredCount > 0);
        if (typeof renderViewerPeelPaintUI === 'function') renderViewerPeelPaintUI();
      }
      refreshAllControlsUI();
      pushHistory();
    }).catch(() => {});
  }

  let saveStatusTimer = null;
  function showViewerSaveStatus(html, tone) {
    const el = document.getElementById('viewerSaveStatus');
    if (!el) return;
    if (saveStatusTimer) clearTimeout(saveStatusTimer);
    el.className = 'viewer-save-status is-' + (tone || 'success');
    el.innerHTML = html;
    el.style.display = 'inline-flex';
    saveStatusTimer = setTimeout(() => { el.style.display = 'none'; }, 5500);
  }

  window.saveViewerDesign = async function() {
    if (!IS_LOGGED_IN) {
      const nextUrl = encodeURIComponent(window.location.pathname + window.location.search);
      showViewerSaveStatus('Please <a href="/login?next=' + nextUrl + '">sign in</a> to save.', 'warn');
      return;
    }
    const btn = document.getElementById('viewerSaveDesignBtn');
    const origText = btn ? btn.textContent : 'Save Design';
    if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
    const shoeName = (SERVER_SHOE && (SERVER_SHOE.shoe_name || SERVER_SHOE.name)) || (vayelleConfig && vayelleConfig.displayName) || 'VAYELLE Shoe';
    const partOverrides = (typeof Vayelle3DMaterials !== 'undefined') ? Vayelle3DMaterials.getPartOverrides() : {};
    const payload = {
      design_id: designId || null,
      design_name: shoeName + ' Custom 3D',
      shoe_id: shoeId || (SERVER_SHOE && (SERVER_SHOE._id || SERVER_SHOE.shoe_id)) || '',
      shoe_name: shoeName,
      component_colors: Object.assign({}, compColors),
      component_gradients: Object.assign({}, viewerGradients || {}),
      design_state: {
        component_colors: Object.assign({}, compColors),
        component_gradients: Object.assign({}, viewerGradients || {}),
        colors: Object.assign({}, legacyColors),
        material: matParam,
        sole: attachedSoleSlug || soleParam,
        attached_sole: attachedSoleSlug || null,
        part_materials: partOverrides,
        environment: activeEnvId,
        decos: Array.isArray(viewerDecos) ? viewerDecos.slice() : [],
        peel_off: Object.assign({}, (viewerPeelPaintState && viewerPeelPaintState.peel_off) || {}),
        paint_art: Object.assign({}, (viewerPeelPaintState && viewerPeelPaintState.paint_art) || {}),
        model_config_id: vayelleConfig ? modelConfigId : null,
        model_version: '1.0',
        schema: 'vayelle_v1'
      }
    };
    try {
      const resp = await fetch('/api/designs/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (resp.redirected || resp.status === 401 || ct.indexOf('application/json') === -1) {
        const nextUrl = encodeURIComponent(window.location.pathname + window.location.search);
        showViewerSaveStatus('Please <a href="/login?next=' + nextUrl + '">sign in</a> to save.', 'warn');
        return;
      }
      const data = await resp.json();
      if (data && data.success) {
        if (data.design_id) {
          designId = data.design_id;
          if (typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.saveDraft === 'function') {
            viewerDecos = VayelleDecoSync.saveDraft(shoeId, designId, viewerDecos);
          }
          if (typeof VayellePeelPaint !== 'undefined') {
            VayellePeelPaint.saveDraft(shoeId, designId, viewerPeelPaintState);
          }
          syncViewerCustomizationLinks();
        }
        showViewerSaveStatus('Design saved' + (data.design_id ? ' (' + String(data.design_id).slice(-6) + ')' : '!'), 'success');
      } else {
        showViewerSaveStatus((data && data.error) || 'Could not save design.', 'error');
      }
    } catch (err) {
      console.error('[VAYELLE Viewer] Save error:', err);
      showViewerSaveStatus('Network error while saving.', 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = origText; }
    }
  };

  /* ── Cross-View URL & Nav Synchronization ── */
  const backBtn = document.getElementById('backToStudioBtn');
  const mode2dBtn = document.getElementById('mode2dStudioBtn');
  const mode3dBtn = document.getElementById('modeNormal3dBtn');
  const colorBtn = document.getElementById('viewerColorStudioBtn');

  function syncViewerCustomizationLinks() {
    const q = new URLSearchParams(window.location.search);
    if (shoeId) q.set('shoe_id', shoeId);
    if (modelConfigId) q.set('model_config_id', modelConfigId);
    if (allowedPalette.length) q.set('palette', allowedPalette.join(','));
    q.delete('decos');
    q.delete('gradients');
    q.delete('layers');
    q.delete('peel_paint');
    if (typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.saveDraft === 'function' && viewerDecos.length) {
      try { VayelleDecoSync.saveDraft(shoeId, designId, viewerDecos); } catch (e) {}
    }
    if (typeof VayellePeelPaint !== 'undefined' && typeof VayellePeelPaint.saveDraft === 'function') {
      try { VayellePeelPaint.saveDraft(shoeId, designId, viewerPeelPaintState); } catch (e) {}
    }
    if (PEEL_OFF_WORKSPACE) {
      q.set('workspace', 'peel_off');
    }
    if (designId) q.set('design_id', designId);
    else q.delete('design_id');
    if (SERVER_AI_CONCEPT && SERVER_AI_CONCEPT.id) {
      q.set('concept_id', SERVER_AI_CONCEPT.id);
      const upperVal = String(legacyColors.upper || '').toUpperCase();
      const origPrimary = String(SERVER_AI_CONCEPT.primary_color || '').toUpperCase();
      if (upperVal && origPrimary && upperVal !== origPrimary) {
        q.set('tint_strength', '80');
      }
    }
    q.set('material', matParam);
    q.set('sole_style', attachedSoleSlug || soleParam);
    try {
      const liveSnap = {
        shoe_id: shoeId,
        model_config_id: modelConfigId || shoeId,
        design_id: designId || '',
        colors: Object.assign({}, legacyColors),
        component_colors: Object.assign({}, compColors),
        component_gradients: Object.assign({}, viewerGradients || {}),
        material: matParam,
        sole: attachedSoleSlug || soleParam,
        updated_at: Date.now()
      };
      const liveJson = JSON.stringify(liveSnap);
      localStorage.setItem('vayelle_live_color_state_' + shoeId, liveJson);
      localStorage.setItem('vayelle_live_color_state_latest', liveJson);
    } catch (e) {}

    const qs = q.toString();
    window.history.replaceState({}, '', window.location.pathname + '?' + qs);

    const studioQ = new URLSearchParams(q);
    studioQ.delete('transfer_id');
    studioQ.delete('mode');
    studioQ.set('from_viewer', '1');
    Object.entries(legacyColors).forEach(([k, v]) => { if (v) studioQ.set(k, v); });
    Object.entries(compColors).forEach(([k, v]) => { if (v) studioQ.set('comp_' + k, v); });
    const studioQs = studioQ.toString();
    const studioBase = PEEL_OFF_WORKSPACE ? ('/peel-off/' + encodeURIComponent(shoeId || 'vayelle-runner')) : '/studio';
    if (backBtn) backBtn.href = studioBase + '?' + studioQs;
    if (mode2dBtn) mode2dBtn.href = studioBase + '?' + studioQs;
    if (mode3dBtn) mode3dBtn.href = studioBase + '?' + studioQs + '#live3d';

    const cp = new URLSearchParams();
    if (shoeId) cp.set('shoe_id', shoeId);
    if (legacyColors.upper) cp.set('hex', legacyColors.upper.replace('#', ''));
    if (colorBtn) colorBtn.href = '/colors?' + cp.toString();
  }
  syncViewerCustomizationLinks();

  /* ── UI Tabs, Drawers, Decos, Assembly & Camera Presets ── */
  const TAB_TITLES = {
    materials: 'Materials & Parts',
    colors: 'Component Colors',
    textures: 'Tactile Finishes',
    decos: '3D Craft & Logos',
    assembly: 'Assembly Inspector',
    environment: 'Studio Environments',
    peel_paint: 'PEEL-OFF & PAINT ART STUDIO'
  };

  window.switchStudioTab = function(tabName) {
    const leftDrawer = document.getElementById('comp-panel');
    if (leftDrawer && !leftDrawer.classList.contains('is-collapsed') && activeStudioTab === tabName) {
      leftDrawer.classList.add('is-collapsed');
      activeStudioTab = null;
      document.querySelectorAll('.vy-rail-btn[data-tab]').forEach(b => b.classList.remove('active'));
      return;
    }
    activeStudioTab = tabName || 'materials';
    if (leftDrawer) leftDrawer.classList.remove('is-collapsed');
    if (window.innerWidth <= 900) {
      const rd = document.getElementById('right-soles-drawer');
      if (rd) rd.classList.add('is-collapsed');
    }
    document.querySelectorAll('.vy-rail-btn[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
    document.querySelectorAll('#comp-panel .vy-drawer-body').forEach(p => p.classList.toggle('active', p.id === 'tab-' + tabName));
    const t = document.getElementById('left-drawer-title');
    if (t) t.textContent = TAB_TITLES[tabName] || 'Customize';
    if (tabName !== 'decos' && typeof Vayelle3DDecos !== 'undefined' && Vayelle3DDecos.isPlaceModeActive()) {
      Vayelle3DDecos.cancelPlaceMode();
    }
    if (typeof viewerPeelPaintController !== 'undefined' && viewerPeelPaintController) {
      viewerPeelPaintController._opts.highlightEnabled = (activeStudioTab === 'peel_paint');
      viewerPeelPaintController._refreshHighlights();
    }
    if (tabName === 'peel_paint' && typeof renderViewerPeelPaintUI === 'function') {
      renderViewerPeelPaintUI();
    }
  };
  window.toggleLeftDrawer = function() {
    const d = document.getElementById('comp-panel');
    if (!d) return;
    const willCollapse = !d.classList.contains('is-collapsed');
    d.classList.toggle('is-collapsed', willCollapse);
    if (willCollapse) {
      activeStudioTab = null;
      document.querySelectorAll('.vy-rail-btn[data-tab]').forEach(b => b.classList.remove('active'));
    }
  };
  window.toggleRightSolesDrawer = function() {
    const d = document.getElementById('right-soles-drawer');
    if (!d) return;
    const willOpen = d.classList.contains('is-collapsed');
    d.classList.toggle('is-collapsed');
    if (willOpen && window.innerWidth <= 900) {
      const ld = document.getElementById('comp-panel');
      if (ld) ld.classList.add('is-collapsed');
      activeStudioTab = null;
      document.querySelectorAll('.vy-rail-btn[data-tab]').forEach(b => b.classList.remove('active'));
    }
  };
  window.toggleDrawersFocus = function() {
    const ld = document.getElementById('comp-panel');
    const rd = document.getElementById('right-soles-drawer');
    const anyOpen = (ld && !ld.classList.contains('is-collapsed')) || (rd && !rd.classList.contains('is-collapsed'));
    if (ld) ld.classList.toggle('is-collapsed', anyOpen);
    if (rd) rd.classList.toggle('is-collapsed', anyOpen);
    const btn = document.getElementById('btn-expand-stage');
    if (btn) btn.classList.toggle('is-active', anyOpen);
  };

  function renderAssemblyParts(parts) {
    const list = document.getElementById('asm-parts-list');
    if (!list) return;
    if (!parts || !parts.length) { list.innerHTML = '<div style="color:#64748B;font-size:.75rem;">No inspectable meshes found.</div>'; return; }
    const sel = VayelleAssembly.getSelectedPart(), selId = sel ? sel.id : null;
    list.innerHTML = parts.map(p => {
      const isSel = p.id === selId, isHidden = !p.visible;
      return `<div class="asm-part-row ${isSel ? 'selected' : ''} ${isHidden ? 'is-hidden' : ''}" onclick="VayelleAssembly.selectPart('${p.id}')">
        <span class="asm-part-name" title="${p.name}">${p.label}</span>
        <button type="button" class="mini-icon-btn ${isHidden ? 'is-active' : ''}" onclick="event.stopPropagation(); VayelleAssembly.togglePartVisibility('${p.id}')">${isHidden ? 'Show' : 'Hide'}</button>
        <button type="button" class="mini-icon-btn ${VayelleAssembly._isolatedId === p.id ? 'is-active' : ''}" onclick="event.stopPropagation(); VayelleAssembly.isolatePart('${p.id}')">Iso</button>
      </div>`;
    }).join('');
  }
  function renderAssemblyInspector(part) {
    const box = document.getElementById('asm-inspector');
    renderAssemblyParts(VayelleAssembly.getParts());
    if (!box) return;
    if (!part) { box.style.display = 'none'; return; }
    box.style.display = 'flex';
    document.getElementById('asm-sel-name').textContent = part.label;
    document.getElementById('asm-sel-badge').textContent = part.componentKey || 'Mesh';
    const visBtn = document.getElementById('asm-sel-vis-btn');
    if (visBtn) visBtn.textContent = part.visible ? 'Hide' : 'Show';
    const isoBtn = document.getElementById('asm-sel-iso-btn');
    if (isoBtn) { const iso = VayelleAssembly._isolatedId === part.id; isoBtn.textContent = iso ? 'Show All' : 'Isolate'; isoBtn.classList.toggle('is-active', iso); }
    ['x','y','z'].forEach(ax => {
      const o = Number(part.manualOffset[ax] || 0), r = Number(part.manualRotation[ax] || 0);
      document.getElementById('asm-off-' + ax).value = o; document.getElementById('asm-off-' + ax + '-val').textContent = o.toFixed(2);
      document.getElementById('asm-rot-' + ax).value = r; document.getElementById('asm-rot-' + ax + '-val').textContent = Math.round(r) + '°';
    });
  }

  window.toggleAssemblyExplode = function() { if (typeof VayelleAssembly !== 'undefined') VayelleAssembly.toggleExplode(); };
  window.onExplodeSliderInput = function(val) { if (typeof VayelleAssembly !== 'undefined') VayelleAssembly.setExplode(Number(val) / 100); };
  window.assemblyShowAll = function() { if (typeof VayelleAssembly !== 'undefined') VayelleAssembly.showAllParts(); };
  window.assemblyResetAll = function() { if (typeof VayelleAssembly !== 'undefined') VayelleAssembly.resetAll(true); };
  window.assemblyToggleSelectedVis = function() { const p = VayelleAssembly.getSelectedPart(); if (p) VayelleAssembly.togglePartVisibility(p.id); };
  window.assemblyIsolateSelected = function() { const p = VayelleAssembly.getSelectedPart(); if (p) VayelleAssembly.isolatePart(p.id); };
  window.assemblyResetSelected = function() { const p = VayelleAssembly.getSelectedPart(); if (p) { VayelleAssembly.resetPart(p.id); renderAssemblyInspector(p); } };
  window.assemblyMoveSelected = function(axis, val) { const p = VayelleAssembly.getSelectedPart(); if (!p) return; VayelleAssembly.setPartOffset(p.id, axis, Number(val)); document.getElementById('asm-off-' + axis + '-val').textContent = Number(val).toFixed(2); };
  window.assemblyRotateSelected = function(axis, val) { const p = VayelleAssembly.getSelectedPart(); if (!p) return; VayelleAssembly.setPartRotation(p.id, axis, Number(val)); document.getElementById('asm-rot-' + axis + '-val').textContent = Math.round(Number(val)) + '°'; };

  /* ── 3D Craft Library UI ── */
  const DECO_CATEGORY_DEFS = [
    { id: 'all', label: 'All' }, { id: 'floral', label: 'Floral' }, { id: 'fur', label: 'Fur' }, { id: 'zardozi', label: 'Zardozi' }, { id: 'embroidery', label: 'Embroidery' },
    { id: 'rhinestones', label: 'Rhinestones' }, { id: 'pearls', label: 'Pearls' }, { id: 'bows', label: 'Bows' },
    { id: 'formal', label: 'Formal' }, { id: 'logos', label: 'Logos' }, { id: 'patterns', label: 'Patterns' }
  ];
  function escDecoHtml(str) { return String(str == null ? '' : str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function updateDecoCompatibilityBadge() {
    const badge = document.getElementById('deco-compat-badge');
    if (!badge) return;
    const label = (viewerShoeProfile && viewerShoeProfile.label) ? viewerShoeProfile.label : 'Shoe';
    badge.textContent = showAllDecos ? ('All styles (' + label + ')') : ('Curated for: ' + label);
  }
  function initDecoUIStatic() {
    updateDecoCompatibilityBadge();
    if (typeof Vayelle3DDecos === 'undefined') return;
    const zoneWrap = document.getElementById('deco-zone-chips');
    if (zoneWrap) zoneWrap.innerHTML = Vayelle3DDecos.getZones().map(z => `<button type="button" class="zone-chip ${z.id === activeQuickZone ? 'active' : ''}" onclick="selectDecoQuickZone('${z.id}', this)">${z.label}</button>`).join('');
    const finishWrap = document.getElementById('deco-finish-grid');
    if (finishWrap) finishWrap.innerHTML = Vayelle3DDecos.getFinishes().map(f => `<button type="button" class="finish-pill" data-finish="${f.id}" onclick="setDecoFinish('${f.id}')"><span class="finish-dot" style="background:${f.swatch};"></span><span>${f.label}</span></button>`).join('');
    renderDecoCatalog();
  }
  function renderDecoCatalog() {
    updateDecoCompatibilityBadge();
    const grid = document.getElementById('deco-catalog-grid'), chipsWrap = document.getElementById('deco-cat-chips');
    if (!grid || typeof Vayelle3DDecos === 'undefined') return;
    const all = Vayelle3DDecos.getManifest();
    const compatible = (typeof VayelleDecoSync !== 'undefined' && typeof VayelleDecoSync.filterManifest === 'function')
      ? VayelleDecoSync.filterManifest(all, viewerShoeProfile, showAllDecos) : all;
    const presentCats = new Set(compatible.map(it => it && it.category).filter(Boolean));
    if (activeDecoCategory !== 'all' && !presentCats.has(activeDecoCategory)) activeDecoCategory = 'all';
    if (chipsWrap) {
      chipsWrap.innerHTML = DECO_CATEGORY_DEFS.filter(c => c.id === 'all' || presentCats.has(c.id)).map(c =>
        `<button type="button" class="cat-chip ${activeDecoCategory === c.id ? 'active' : ''}" data-cat="${c.id}" onclick="filterDecoCategory('${c.id}', this)">${c.label}</button>`
      ).join('');
    }
    const items = compatible.filter(it => activeDecoCategory === 'all' || it.category === activeDecoCategory);
    if (!items.length) { grid.innerHTML = '<div style="font-size:.74rem;color:#64748B;grid-column:1/-1;">No matching decorations.</div>'; return; }
    grid.innerHTML = items.map(item => `
      <button type="button" class="deco-card ${armedDecoItemId === item.id ? 'is-arming' : ''}" onclick="onDecoCatalogClick('${escDecoHtml(item.id)}')">
        ${item.preview_2d_url ? `<div class="deco-card-thumb"><img src="${escDecoHtml(item.preview_2d_url)}" alt="${escDecoHtml(item.name)}" loading="lazy"></div>` : ''}
        <span class="deco-card-cat">${escDecoHtml(item.category)}</span>
        <span class="deco-card-name">${escDecoHtml(item.name)}</span>
        <span class="deco-card-desc">${escDecoHtml(item.description || '3D relief')}</span>
      </button>`).join('');
  }
  window.toggleShowAllDecos = function(checked) { showAllDecos = Boolean(checked); renderDecoCatalog(); };
  function renderDecoInspector(inst) {
    const box = document.getElementById('deco-inspector'); if (!box) return;
    if (!inst) { box.style.display = 'none'; return; }
    box.style.display = 'flex';
    document.getElementById('deco-sel-name').textContent = inst.name;
    document.getElementById('deco-sel-zone').textContent = (inst.zone || 'custom').replace(/_/g, ' ');
    document.getElementById('deco-scale-slider').value = inst.scale;
    document.getElementById('deco-scale-val').textContent = Number(inst.scale).toFixed(2) + 'x';
    document.getElementById('deco-rot-slider').value = inst.rotationDeg;
    document.getElementById('deco-rot-val').textContent = Math.round(inst.rotationDeg) + ' deg';
    const visBtn = document.getElementById('deco-vis-btn'); if (visBtn) visBtn.textContent = inst.visible ? 'Hide' : 'Show';
    const repoBtn = document.getElementById('deco-reposition-btn'); if (repoBtn) repoBtn.classList.toggle('is-active', Boolean(Vayelle3DDecos._repositionMode));
    document.querySelectorAll('#deco-finish-grid .finish-pill').forEach(p => p.classList.toggle('active', p.dataset.finish === inst.finish));
  }
  function renderAppliedDecos(list, sel) {
    const wrap = document.getElementById('deco-applied-list'); if (!wrap) return;
    if (!list || !list.length) { wrap.innerHTML = '<div style="font-size:.73rem;color:#64748B;">No physical 3D embellishments placed yet.</div>'; return; }
    const selId = sel ? sel.id : null;
    wrap.innerHTML = list.map(inst => `<div class="applied-deco-row ${inst.id === selId ? 'selected' : ''}" onclick="Vayelle3DDecos.selectInstance('${inst.id}')">
      <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${inst.name}</span>
      <button type="button" class="mini-icon-btn ${!inst.visible ? 'is-active' : ''}" onclick="event.stopPropagation(); Vayelle3DDecos.toggleInstanceVisibility('${inst.id}')">${inst.visible ? 'Hide' : 'Show'}</button>
      <button type="button" class="mini-icon-btn" style="color:#B42318;" onclick="event.stopPropagation(); Vayelle3DDecos.deleteInstance('${inst.id}')">X</button>
    </div>`).join('');
  }
  window.setDecoPlacementMode = function(m) {
    decoPlacementMode = m;
    document.getElementById('deco-mode-click').classList.toggle('active', m === 'click');
    document.getElementById('deco-mode-zone').classList.toggle('active', m === 'zone');
    document.getElementById('deco-zone-wrap').style.display = m === 'zone' ? 'block' : 'none';
    if (m === 'zone' && typeof Vayelle3DDecos !== 'undefined') Vayelle3DDecos.cancelPlaceMode();
  };
  window.selectDecoQuickZone = function(zid, btn) { activeQuickZone = zid; document.querySelectorAll('#deco-zone-chips .zone-chip').forEach(c => c.classList.remove('active')); if (btn) btn.classList.add('active'); };
  window.filterDecoCategory = function(cat, btn) { activeDecoCategory = cat; document.querySelectorAll('#deco-cat-chips .cat-chip').forEach(c => c.classList.remove('active')); if (btn) btn.classList.add('active'); renderDecoCatalog(); };
  window.onDecoCatalogClick = function(id) {
    if (typeof Vayelle3DDecos === 'undefined') return;
    if (decoPlacementMode === 'zone') Vayelle3DDecos.placeOnZone(id, activeQuickZone).catch(e => console.warn(e));
    else { if (armedDecoItemId === id) Vayelle3DDecos.cancelPlaceMode(); else Vayelle3DDecos.enterPlaceMode(id); }
  };
  window.cancelDecoPlaceMode = () => { if (typeof Vayelle3DDecos !== 'undefined') Vayelle3DDecos.cancelPlaceMode(); };
  window.toggleDecoReposition = () => { if (typeof Vayelle3DDecos !== 'undefined') Vayelle3DDecos.setRepositionMode(!Vayelle3DDecos._repositionMode); };
  window.nudgeSelectedDeco = (du, dv) => { if (typeof Vayelle3DDecos !== 'undefined') Vayelle3DDecos.nudgeSelected(du, dv); };
  window.onDecoScaleInput = (v) => { document.getElementById('deco-scale-val').textContent = Number(v).toFixed(2) + 'x'; if (typeof Vayelle3DDecos !== 'undefined') Vayelle3DDecos.setSelectedScale(Number(v)); };
  window.onDecoRotateInput = (v) => { document.getElementById('deco-rot-val').textContent = Math.round(Number(v)) + ' deg'; if (typeof Vayelle3DDecos !== 'undefined') Vayelle3DDecos.setSelectedRotation(Number(v)); };
  window.setDecoFinish = (id) => { if (typeof Vayelle3DDecos !== 'undefined') Vayelle3DDecos.setSelectedFinish(id); };
  window.toggleSelectedDecoVis = () => { const i = Vayelle3DDecos.getSelectedInstance(); if (i) Vayelle3DDecos.toggleInstanceVisibility(i.id); };
  window.deleteSelectedDeco = () => { const i = Vayelle3DDecos.getSelectedInstance(); if (i) Vayelle3DDecos.deleteInstance(i.id); };

  /* ── Camera Controls (Rotate / Reset / Presets) ── */
  function updateAutoRotateBtn() {
    const btn = document.getElementById('btn-autorotate');
    if (!btn) return;
    btn.classList.toggle('is-active', Boolean(autoRotate));
    btn.setAttribute('aria-pressed', autoRotate ? 'true' : 'false');
    btn.textContent = autoRotate ? 'Auto Rotate: On' : 'Auto Rotate: Off';
  }
  window.setNavigationMode = function(mode) {
    navMode = mode;
    const rotBtn = document.getElementById('nav-mode-rotate');
    const panBtn = document.getElementById('nav-mode-pan');
    if (rotBtn) rotBtn.classList.toggle('active', mode === 'rotate');
    if (panBtn) panBtn.classList.toggle('active', mode === 'pan');
    if (controls && typeof THREE.MOUSE !== 'undefined') {
      controls.mouseButtons.LEFT = (mode === 'pan') ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    }
  };
  window.zoomCamera = function(factor) {
    if (!controls) return;
    const offset = camera.position.clone().sub(controls.target);
    const nextDist = Math.max(controls.minDistance || 0.7, Math.min(controls.maxDistance || 14, offset.length() * factor));
    offset.setLength(nextDist);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  };
  window.resetCamera = function() {
    frameModelInStage(glbGroup || fallbackGroup, vayelleConfig);
  };
  window.setCameraPreset = function(preset, btn) {
    document.querySelectorAll('.vy-camera-dock .cam-preset-btn[onclick*="setCameraPreset"]').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    if (controls && autoRotate) { autoRotate = false; controls.autoRotate = false; updateAutoRotateBtn(); }
    const info = (typeof VayelleAssembly !== 'undefined' && VayelleAssembly._shoeInfo) ? VayelleAssembly._shoeInfo : null;
    const center = info ? info.center.clone() : new THREE.Vector3(0, 0.05, 0);
    const D = info ? info.maxDim : 2.6;
    const toe = info ? info.toeDir.clone() : new THREE.Vector3(1, 0, 0);
    const lat = info ? info.latVec.clone() : new THREE.Vector3(0, 0, 1);
    const up  = new THREE.Vector3(0, 1, 0);
    let pos = center.clone(), target = center.clone();
    if (preset === 'hero') pos.addScaledVector(toe, D * 0.96).addScaledVector(lat, D * 1.16).addScaledVector(up, D * 0.56);
    else if (preset === 'side') pos.addScaledVector(lat, D * 1.50).addScaledVector(up, D * 0.18);
    else if (preset === 'toe') { target.addScaledVector(toe, D * 0.25); pos.addScaledVector(toe, D * 1.05).addScaledVector(lat, D * 0.45).addScaledVector(up, D * 0.52); }
    else if (preset === 'heel') { target.addScaledVector(toe, -D * 0.22); pos.addScaledVector(toe, -D * 1.15).addScaledVector(lat, D * 0.42).addScaledVector(up, D * 0.42); }
    else if (preset === 'top') pos.addScaledVector(up, D * 1.62).addScaledVector(lat, D * 0.08);
    camera.position.copy(pos);
    if (controls) { controls.target.copy(target); controls.update(); }
  };
  window.resetColors = function() {
    if (!vayelleConfig) return;
    Object.keys(vayelleConfig.components).forEach(k => {
      const def = vayelleConfig.components[k].default || '#FFFFFF';
      compColors[k] = def;
      const inp = document.querySelector(`input[data-comp="${k}"]`);
      if (inp) inp.value = def;
    });
    if (typeof VayelleState !== 'undefined') VayelleState.deserialize({ productId: shoeId, componentColors: compColors, material: matParam, sole: soleParam });
    applyVayelleColors(compColors);
    renderPartsQuickGrid();
    pushHistory();
    syncViewerCustomizationLinks();
  };
  window.toggleWireframe = function() {
    wireframe = !wireframe;
    const grp = glbGroup || fallbackGroup;
    if (grp) grp.traverse(o => {
      if (o.isMesh && !(o.userData && (o.userData.vayelle3DDeco || o.userData.vayelleTransientHighlight))) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m) m.wireframe = wireframe; });
      }
    });
    const btn = document.getElementById('btn-wireframe');
    if (btn) btn.classList.toggle('is-active', wireframe);
  };
  window.toggleAutoRotate = function() {
    autoRotate = !autoRotate;
    if (controls) controls.autoRotate = autoRotate;
    updateAutoRotateBtn();
  };

  function refreshAllControlsUI() {
    renderMaterialsUI();
    renderTexturesUI();
    renderPartsQuickGrid();
    renderSolesCollectionUI();
    renderEnvironmentsUI();
    updateTargetHUD();
    updateDesignSummaryUI();
  }

  /* ── Render Loop & Resize ── */
  (function animate() {
    requestAnimationFrame(animate);
    if (controls) controls.update();
    if (typeof Vayelle3DEnvironments !== 'undefined') {
      if (typeof Vayelle3DEnvironments.updateCameraElevation === 'function') {
        Vayelle3DEnvironments.updateCameraElevation(camera.position.y, controls ? controls.target.y : 0);
      }
      if (typeof Vayelle3DEnvironments.updateContactShadow === 'function') {
        Vayelle3DEnvironments.updateContactShadow(renderer, scene);
      }
    }
    renderer.render(scene, camera);
  })();
  function handleStageResize() {
    W = container.clientWidth; H = container.clientHeight;
    if (!W || !H) return;
    camera.aspect = W / H; camera.updateProjectionMatrix();
    renderer.setSize(W, H, false);
  }
  window.addEventListener('resize', handleStageResize);
  if (typeof ResizeObserver !== 'undefined') {
    const stageRO = new ResizeObserver(() => handleStageResize());
    stageRO.observe(container);
  }

  /* ── Keyboard Undo/Redo Shortcuts ── */
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); window.performUndo(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); window.performRedo(); }
  });

  /* ── Peel-off & Paint Art Studio Controller ── */
  let viewerPeelPaintMode = 'peel_off';
  let viewerPeelPaintSelectedPanel = null;
  viewerPeelPaintController = (typeof VayellePeelPaint !== 'undefined')
    ? new VayellePeelPaint.Controller({
        highlightEnabled: false,
        onMaterialCloned: function(oldMat, newMat) {
          Object.keys(matLookup).forEach(function(k) {
            const list = matLookup[k];
            if (Array.isArray(list) && list.indexOf(oldMat) !== -1 && list.indexOf(newMat) === -1) {
              list.push(newMat);
            }
          });
        },
        onTextureApplied: function() {
          if (typeof VayellePeelPaint !== 'undefined') VayellePeelPaint.refreshCompareModalIfOpen();
        }
      })
    : null;

  function ensureViewerMeshUVs(mesh) {
    const geom = mesh && mesh.geometry;
    if (!geom || !geom.attributes || !geom.attributes.position) return;
    const pos = geom.attributes.position;
    if (geom.attributes.uv && geom.attributes.uv.count === pos.count) return;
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

  function _vpHasTiledUVs(geom) {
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

  function _vpApplyBox3x2UVs(mesh) {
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
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      for (let k = 0; k < 3; k++) {
        const vi = i + k;
        const x = pos.getX(vi), y = pos.getY(vi), z = pos.getZ(vi);
        if (ay >= ax && ay >= az) {
          projectVertex(vi, n.y >= 0 ? 2 : 0, n.y >= 0 ? 0 : 1, (x - bb.min.x) / sx, (z - bb.min.z) / sz);
        } else if (ax >= ay && ax >= az) {
          projectVertex(vi, n.x >= 0 ? 0 : 1, 0, (z - bb.min.z) / sz, 1.0 - (y - bb.min.y) / sy);
        } else {
          projectVertex(vi, n.z >= 0 ? 1 : 2, 1, (x - bb.min.x) / sx, 1.0 - (y - bb.min.y) / sy);
        }
      }
    }
    geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    geom.attributes.uv.needsUpdate = true;
    return true;
  }

  function applyViewerPaintedTextures(paintId, group) {
    if (!paintId || !group || typeof THREE === 'undefined') return;
    fetch('/api/paint-studio/load/' + encodeURIComponent(paintId))
      .then(r => r.json())
      .then(res => {
        if (!res || !res.success || !res.textures) return;
        const texMap = res.textures;
        if (!Object.keys(texMap).length) return;

        // Collect base meshes BEFORE adding any overlay children so traverse() never re-visits them
        const targetMeshes = [];
        group.traverse(obj => {
          if (!obj.isMesh || (obj.userData && obj.userData._isPaintOverlay) || (obj.name && obj.name.indexOf('PEEL_OFF_') === 0) || /shadow|floor|ground/i.test(obj.name || '')) return;
          targetMeshes.push(obj);
        });

        let meshIdx = 0;
        const seenKeys = {};
        targetMeshes.forEach(obj => {
          const mat0 = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (!mat0) return;
          const curIdx = meshIdx++;
          const rawKey = (obj.name || mat0.name || ('part_' + curIdx)).trim();
          let paintKey = rawKey;
          if (seenKeys[paintKey]) paintKey = paintKey + '_' + curIdx;
          seenKeys[paintKey] = true;
          const keyA = (obj.name || '').trim();
          const keyB = (mat0.name || '').trim();
          const keyC = 'part_' + curIdx;
          const texUrl = texMap[paintKey] || texMap[keyA] || texMap[keyB] || texMap[keyC] || texMap[keyA + '_' + curIdx] || texMap[keyB + '_' + curIdx];
          if (!texUrl) return;

          if (!obj._vayelleCloned) {
            obj.material = Array.isArray(obj.material)
              ? obj.material.map(m => (m ? m.clone() : m))
              : obj.material.clone();
            obj._vayelleCloned = true;
          }
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          const hasOrigMap = Boolean(mat.map && !(mat.userData && mat.userData._vayelleHasPaintedTex));
          const hasPeelPaintArt = Boolean(mat.userData && mat.userData.vayellePaintActive);
          const useOverlay = (hasOrigMap && _vpHasTiledUVs(obj.geometry)) || hasPeelPaintArt;

          // Remove any previous paint overlay mesh on this base mesh
          if (obj.children && obj.children.length) {
            for (let ci = obj.children.length - 1; ci >= 0; ci--) {
              if (obj.children[ci].userData && obj.children[ci].userData._isPaintOverlay) {
                obj.remove(obj.children[ci]);
              }
            }
          }

          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            if (useOverlay) {
              if (mat.map && !hasPeelPaintArt) {
                mat.map.wrapS = THREE.RepeatWrapping;
                mat.map.wrapT = THREE.RepeatWrapping;
                mat.map.needsUpdate = true;
              }
              const ovGeom = obj.geometry.clone();
              const ovTex = new THREE.Texture(img);
              ovTex.flipY = false;
              ovTex.encoding = THREE.sRGBEncoding;
              ovTex.wrapS = THREE.ClampToEdgeWrapping;
              ovTex.wrapT = THREE.ClampToEdgeWrapping;
              ovTex.needsUpdate = true;
              const ovMat = new THREE.MeshStandardMaterial({
                map: ovTex,
                transparent: true,
                depthWrite: false,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -2,
                roughness: 0.72,
                metalness: 0.02,
                side: mat.side !== undefined ? mat.side : THREE.FrontSide
              });
              const ovMesh = new THREE.Mesh(ovGeom, ovMat);
              ovMesh.name = paintKey + '__paint_overlay';
              ovMesh.renderOrder = 3;
              ovMesh.userData._isPaintOverlay = true;
              _vpApplyBox3x2UVs(ovMesh);
              obj.add(ovMesh);
              return;
            }

            if (!hasOrigMap) {
              _vpApplyBox3x2UVs(obj);
            } else {
              ensureViewerMeshUVs(obj);
            }
            const size = 1024;
            const canvasEl = document.createElement('canvas');
            canvasEl.width = size;
            canvasEl.height = size;
            const ctx = canvasEl.getContext('2d');
            const baseHexSrgb = (mat.color && typeof mat.color.clone === 'function')
              ? '#' + mat.color.clone().convertLinearToSRGB().getHexString()
              : '#FFFFFF';
            if (mat.map && mat.map.image) {
              try { ctx.drawImage(mat.map.image, 0, 0, size, size); } catch (e) {}
              if (!/^#ffffff$/i.test(baseHexSrgb)) {
                const n = parseInt(baseHexSrgb.slice(1), 16);
                const s2l = v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
                const l2s = c => { c = Math.max(0, Math.min(1, c)); const v = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; return Math.max(0, Math.min(255, Math.round(v * 255))); };
                const tr = s2l((n >> 16) & 255), tg = s2l((n >> 8) & 255), tb = s2l(n & 255);
                try {
                  const imgData = ctx.getImageData(0, 0, size, size);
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
                  ctx.fillStyle = baseHexSrgb;
                  ctx.fillRect(0, 0, size, size);
                  ctx.restore();
                }
              }
            } else if (mat.color) {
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
            mat.map = compTex;
            if (mat.color) mat.color.setHex(0xFFFFFF);
            if (typeof mat.roughness === 'number') mat.roughness = 0.76;
            if (typeof mat.metalness === 'number') mat.metalness = 0.02;
            mat.userData = Object.assign({}, mat.userData || {}, {
              _vayellePaintOverlayImg: texUrl,
              _vayelleHasPaintedTex: true
            });
            mat.needsUpdate = true;
          };
          img.src = texUrl + '?t=' + Date.now();
        });
      })
      .catch(err => console.warn('[VAYELLE 3D] Could not apply painted textures:', err));
  }

  function attachViewerPeelPaintController(group) {
    if (!viewerPeelPaintController || !group) return;
    const cfg = viewerPeelPaintController.attachModel(group, shoeId, modelConfigId);
    if (cfg) {
      viewerPeelPaintController._opts.highlightEnabled = (activeStudioTab === 'peel_paint');
      viewerPeelPaintController.setState(viewerPeelPaintState);
      if (viewerPeelPaintSelectedPanel && cfg.panels.some(p => p.id === viewerPeelPaintSelectedPanel)) {
        viewerPeelPaintController.selectPanel(viewerPeelPaintSelectedPanel);
      } else if (cfg.panels.length) {
        viewerPeelPaintSelectedPanel = cfg.panels[0].id;
        viewerPeelPaintController.selectPanel(viewerPeelPaintSelectedPanel);
      }
    } else {
      viewerPeelPaintSelectedPanel = null;
    }
    renderViewerPeelPaintUI();
  }

  function _commitViewerPeelPaintState() {
    if (!viewerPeelPaintController || typeof VayellePeelPaint === 'undefined') return;
    viewerPeelPaintState = viewerPeelPaintController.getState();
    VayellePeelPaint.saveDraft(shoeId, designId, viewerPeelPaintState);
    renderViewerPeelPaintUI();
    pushHistory();
    syncViewerCustomizationLinks();
    VayellePeelPaint.refreshCompareModalIfOpen();
  }

  window.setViewerPeelPaintMode = function(mode) {
    viewerPeelPaintMode = (mode === 'paint_art') ? 'paint_art' : 'peel_off';
    renderViewerPeelPaintUI();
  };

  window.selectViewerPeelPaintPanel = function(panelId) {
    viewerPeelPaintSelectedPanel = panelId;
    if (viewerPeelPaintController) {
      viewerPeelPaintController._opts.highlightEnabled = (activeStudioTab === 'peel_paint');
      viewerPeelPaintController.selectPanel(panelId);
    }
    renderViewerPeelPaintUI();
  };

  window.applyViewerPeelPaintDesign = function(designSlug) {
    if (!viewerPeelPaintController) return;
    const cfg = viewerPeelPaintController.getConfig();
    if (!cfg) return;
    if (!viewerPeelPaintSelectedPanel && cfg.panels.length) viewerPeelPaintSelectedPanel = cfg.panels[0].id;
    if (!viewerPeelPaintSelectedPanel) return;
    if (viewerPeelPaintMode === 'peel_off') viewerPeelPaintController.applyPeelOff(viewerPeelPaintSelectedPanel, designSlug);
    else viewerPeelPaintController.applyPaintArt(viewerPeelPaintSelectedPanel, designSlug);
    _commitViewerPeelPaintState();
  };

  window.removeViewerPeelPaintSelectedPanel = function() {
    if (!viewerPeelPaintController || !viewerPeelPaintSelectedPanel) return;
    if (viewerPeelPaintMode === 'peel_off') viewerPeelPaintController.applyPeelOff(viewerPeelPaintSelectedPanel, null);
    else viewerPeelPaintController.applyPaintArt(viewerPeelPaintSelectedPanel, null);
    _commitViewerPeelPaintState();
  };

  window.clearAllViewerPeelPaint = function() {
    if (!viewerPeelPaintController) return;
    viewerPeelPaintController.clearAll();
    _commitViewerPeelPaintState();
  };

  window._viewerRemovePeelOrPaint = function(kind, panelId) {
    if (!viewerPeelPaintController || !panelId) return;
    if (kind === 'peel_off') viewerPeelPaintController.applyPeelOff(panelId, null);
    else viewerPeelPaintController.applyPaintArt(panelId, null);
    _commitViewerPeelPaintState();
  };

  window.openViewerPeelPaintCompare = function() {
    if (typeof VayellePeelPaint === 'undefined') return;
    const shoeName = (SERVER_SHOE && (SERVER_SHOE.shoe_name || SERVER_SHOE.name)) || (vayelleConfig && vayelleConfig.displayName) || 'Sneaker';
    VayellePeelPaint.openCompareModal({
      renderer: renderer,
      scene: scene,
      camera: camera,
      modelGroup: glbGroup || fallbackGroup,
      controller: viewerPeelPaintController,
      shoeConfig: vayelleConfig,
      shoeName: shoeName
    });
  };

  function renderViewerPeelPaintUI() {
    if (typeof VayellePeelPaint === 'undefined') return;
    const shoeGrid = document.getElementById('viewerPeelPaintShoeGrid');
    const unsupBox = document.getElementById('viewerPeelPaintUnsupported');
    const supBox = document.getElementById('viewerPeelPaintSupported');
    if (!shoeGrid || !unsupBox || !supBox) return;

    const activeCfg = VayellePeelPaint.resolveSupportedConfig(shoeId, modelConfigId);
    shoeGrid.innerHTML = '';
    VayellePeelPaint.getSupportedList().forEach(function(item) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isAct = Boolean(activeCfg && activeCfg.id === item.id);
      btn.className = 'vy-pp-sneaker-btn' + (isAct ? ' active' : '');
      btn.innerHTML = '<img src="' + item.previewImage + '" alt="' + item.displayName + '"><span>' + item.displayName + '</span>';
      btn.onclick = function() {
        window.location.href = '/viewer?shoe_id=' + encodeURIComponent(item.id) + '&model_config_id=' + encodeURIComponent(item.configId) + '&workspace=peel_off&tab=peel_paint';
      };
      shoeGrid.appendChild(btn);
    });

    if (!activeCfg) {
      unsupBox.style.display = 'block';
      supBox.style.display = 'none';
      return;
    }

    unsupBox.style.display = 'none';
    supBox.style.display = 'flex';

    const peelBtn = document.getElementById('viewerPeelModeBtn');
    const paintBtn = document.getElementById('viewerPaintModeBtn');
    const noteEl = document.getElementById('viewerPeelPaintModeNote');
    if (peelBtn) peelBtn.classList.toggle('active', viewerPeelPaintMode === 'peel_off');
    if (paintBtn) paintBtn.classList.toggle('active', viewerPeelPaintMode === 'paint_art');
    if (noteEl) {
      noteEl.innerHTML = (viewerPeelPaintMode === 'peel_off')
        ? '<strong>Peel-off Material:</strong> Adds a separate curved decorative skin with physical edge thickness onto the selected panel.'
        : '<strong>Paint Art:</strong> Applies illustrated artwork directly onto the shoe panel surface following its UV geometry.';
    }

    if (!viewerPeelPaintSelectedPanel || !activeCfg.panels.some(p => p.id === viewerPeelPaintSelectedPanel)) {
      viewerPeelPaintSelectedPanel = activeCfg.panels[0].id;
    }
    const st = viewerPeelPaintController ? viewerPeelPaintController.getState() : viewerPeelPaintState;
    const activeMap = viewerPeelPaintMode === 'peel_off' ? st.peel_off : st.paint_art;

    const panelsEl = document.getElementById('viewerPeelPaintPanels');
    if (panelsEl) {
      panelsEl.innerHTML = '';
      activeCfg.panels.forEach(function(panel) {
        const chip = document.createElement('button');
        chip.type = 'button';
        const hasAny = Boolean(st.peel_off[panel.id] || st.paint_art[panel.id]);
        chip.className = 'vy-pp-panel-chip' + (panel.id === viewerPeelPaintSelectedPanel ? ' active' : '') + (hasAny ? ' has-design' : '');
        chip.dataset.panelId = panel.id;
        chip.innerHTML = '<span class="vy-pp-panel-dot"></span><span>' + panel.label + '</span>';
        chip.onclick = function() { selectViewerPeelPaintPanel(panel.id); };
        panelsEl.appendChild(chip);
      });
    }

    const gridEl = document.getElementById('viewerPeelPaintDesignGrid');
    const list = viewerPeelPaintMode === 'peel_off' ? VayellePeelPaint.PEEL_OFF_DESIGNS : VayellePeelPaint.PAINT_ART_DESIGNS;
    const currentApplied = activeMap[viewerPeelPaintSelectedPanel] || null;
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
        card.onclick = function() { applyViewerPeelPaintDesign(design.id); };
        gridEl.appendChild(card);
      });
    }

    const appEl = document.getElementById('viewerPeelPaintAppliedList');
    if (appEl) {
      const rows = [];
      activeCfg.panels.forEach(function(p) {
        if (st.peel_off[p.id]) {
          const d = VayellePeelPaint.PEEL_OFF_DESIGNS.find(x => x.id === st.peel_off[p.id]);
          rows.push('<div class="vy-pp-applied-row"><span><strong>' + p.label + '</strong> · Peel: ' + (d ? d.name : st.peel_off[p.id]) + '</span><button type="button" class="mini-icon-btn" style="color:#B42318;" onclick="_viewerRemovePeelOrPaint(\'peel_off\',\'' + p.id + '\')">X</button></div>');
        }
        if (st.paint_art[p.id]) {
          const d2 = VayellePeelPaint.PAINT_ART_DESIGNS.find(x => x.id === st.paint_art[p.id]);
          rows.push('<div class="vy-pp-applied-row"><span><strong>' + p.label + '</strong> · Paint: ' + (d2 ? d2.name : st.paint_art[p.id]) + '</span><button type="button" class="mini-icon-btn" style="color:#B42318;" onclick="_viewerRemovePeelOrPaint(\'paint_art\',\'' + p.id + '\')">X</button></div>');
        }
      });
      appEl.innerHTML = rows.length ? rows.join('') : '<span style="font-size:.7rem;color:#64748B;">No Peel-off or Paint Art applied yet.</span>';
    }
  }

  // Click-on-shoe panel picking when Peel & Paint tab is active
  let _ppDown = null;
  canvas.addEventListener('pointerdown', function(e) {
    _ppDown = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerup', function(e) {
    if (!_ppDown || activeStudioTab !== 'peel_paint' || !viewerPeelPaintController || !viewerPeelPaintController.isSupported()) return;
    const dx = e.clientX - _ppDown.x, dy = e.clientY - _ppDown.y;
    _ppDown = null;
    if (dx * dx + dy * dy > 36) return;
    const grp = glbGroup || fallbackGroup;
    if (!grp) return;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObject(grp, true).filter(h => h.object && h.object.visible !== false);
    for (let i = 0; i < hits.length; i++) {
      const pid = viewerPeelPaintController.pickPanelFromObject(hits[i].object);
      if (pid) { selectViewerPeelPaintPanel(pid); break; }
    }
  });

  window.addEventListener('storage', function(e) {
    if (!e || !e.key || typeof VayellePeelPaint === 'undefined') return;
    if (e.key.indexOf(VayellePeelPaint.STORAGE_PREFIX) === 0) {
      viewerPeelPaintState = VayellePeelPaint.loadDraft(shoeId, designId);
      if (viewerPeelPaintController) viewerPeelPaintController.setState(viewerPeelPaintState);
      renderViewerPeelPaintUI();
      syncViewerCustomizationLinks();
    }
  });

  /* ── Boot Studio ── */
  if (window.innerWidth <= 900) {
    const rdInit = document.getElementById('right-soles-drawer');
    if (rdInit) rdInit.classList.add('is-collapsed');
  }
  initDecoUIStatic();
  renderViewerPeelPaintUI();
  const hasAnyViewerPP = (Object.keys(viewerPeelPaintState.peel_off || {}).length + Object.keys(viewerPeelPaintState.paint_art || {}).length) > 0;
  syncViewerPeelPaintChromeVisibility(hasAnyViewerPP);
  if (!IS_SIMPLE_MODE && (params.get('tab') === 'peel_paint' || (PEEL_OFF_WORKSPACE && typeof VayellePeelPaint !== 'undefined' && VayellePeelPaint.isSupported(shoeId, modelConfigId)))) {
    window.switchStudioTab('peel_paint');
  }
  refreshAllControlsUI();

  const managerModelPath = SERVER_SHOE && SERVER_SHOE.shoe_type === 'customizable' && !vayelleConfig
    ? ((SERVER_SHOE.model && SERVER_SHOE.model.path) || SERVER_SHOE.model_path || SERVER_SHOE.model_url || '') : '';
  if (managerModelPath) {
    const ctrl = document.getElementById('comp-controls');
    if (ctrl) ctrl.innerHTML = '<div style="font-size:.76rem;color:#64748B;">Loading custom uploaded model...</div>';
    loadManagerUploadedGLB(managerModelPath);
  } else if (vayelleConfig) {
    buildCompPanel(vayelleConfig);
    loadVayelleGLB(vayelleConfig,
      () => { if (designId) fetchAndApplyDesign(); },
      () => loadLegacyGLB()
    );
  } else {
    const ctrl = document.getElementById('comp-controls');
    if (ctrl) ctrl.innerHTML = '<div style="font-size:.76rem;color:#64748B;">No component config for this shoe.</div>';
    loadLegacyGLB();
  }
})();
