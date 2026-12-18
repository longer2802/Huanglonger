// 畫布編輯器（Fabric.js 5，MIT 授權）
const Editor = (() => {
  const PROPS = ['id', 'selectable', 'evented', 'hoverCursor', 'kind', 'ac', 'an', 'rf', 'rs',
    // 進階範本：圖層編號、配色代號（填色／描邊）、文字角色、照片關鍵字、遮罩、是否預設圖、QR 網址、出處
    'lid', 'ct', 'cst', 'sa', 'cg', 'role', 'kw', 'mask', 'ph', 'qr', 'fb', 'fade', 'credit', 'mw', 'ki'];
  const MARK = '#010203'; // 素材裡「可以換色」的部分先畫成這個顏色，載入後做記號再換成真正的顏色
  const HIST_MAX = 20;
  let canvas, doc = null, draft = null, bgRect = null, zoom = 1;
  let history = [], hIdx = -1, restoring = false, histTimer, saveTimer;
  const listeners = {};
  const on = (ev, fn) => (listeners[ev] = listeners[ev] || []).push(fn);
  const emit = (ev, ...a) => (listeners[ev] || []).forEach(f => f(...a));

  function init() {
    fabric.Object.prototype.set({
      transparentCorners: false, cornerColor: '#ffffff', cornerStrokeColor: '#c8553d',
      borderColor: '#c8553d', cornerSize: 18, touchCornerSize: 44, cornerStyle: 'circle',
      padding: 6, borderScaleFactor: 2,
    });
    canvas = new fabric.Canvas('cv', { preserveObjectStacking: true, selection: false, allowTouchScrolling: false });
    ['object:added', 'object:modified', 'object:removed'].forEach(e => canvas.on(e, onChange));
    // 相框照片：選到就直接進入「拖曳移動照片」（框固定，像繪圖軟體一樣按住拖曳調整裁切位置）
    const sel = () => {
      const o = canvas.getActiveObject();
      if (crop && o !== crop.o) cropEnd();
      if (o && !crop && isFramed(o)) cropStart(o);
      emit('select', o || null);
    };
    canvas.on('selection:created', sel);
    canvas.on('selection:updated', sel);
    canvas.on('selection:cleared', sel);
    canvas.on('object:moving', snap);
    canvas.on('mouse:up', () => drawGuides(false, false));
    // 移動相框裡的照片：手指拖曳只動照片內容，框不動
    canvas.on('mouse:down', e => {
      if (!crop && e.target && e.target === canvas.getActiveObject() && isFramed(e.target)) cropStart(e.target);
      if (crop && e.target === crop.o) crop.last = canvas.getPointer(e.e);
    });
    canvas.on('mouse:move', e => {
      if (!crop || !crop.last) return;
      const o = crop.o, p = canvas.getPointer(e.e);
      const a = -fabric.util.degreesToRadians(o.angle || 0);
      const dx = p.x - crop.last.x, dy = p.y - crop.last.y;
      const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a);
      const { nw, nh } = natural(o);
      o.set({ cropX: clampN(o.cropX - rx / o.scaleX, 0, nw - o.width), cropY: clampN(o.cropY - ry / o.scaleY, 0, nh - o.height) });
      o.dirty = true; crop.last = p; crop.moved = true; canvas.requestRenderAll();
    });
    canvas.on('mouse:up', () => { if (crop && crop.last) { crop.last = null; if (crop.moved) { crop.moved = false; commit(crop.o); } } });
    window.addEventListener('resize', () => { if (doc) fit(); });
  }

  function specDims(d) {
    const mm = d.unit === 'mm';
    const k = mm ? MM2PX : 1;
    const b = mm ? d.bleed || 0 : 0;
    return { W: (d.w + 2 * b) * k, H: (d.h + 2 * b) * k, b: b * k, k, mm };
  }
  const dims = () => specDims(doc);

  function fit() {
    const st = document.getElementById('stage');
    const { W, H } = dims();
    const aw = Math.max(100, st.clientWidth - 24), ah = Math.max(100, st.clientHeight - 24);
    zoom = Math.min(aw / W, ah / H);
    const cw = Math.floor(W * zoom), ch = Math.floor(H * zoom);
    if (cw !== canvas.getWidth() || ch !== canvas.getHeight()) canvas.setDimensions({ width: cw, height: ch });
    canvas.setViewportTransform([zoom, 0, 0, zoom, 0, 0]);
    drawGuides(false, false);
    canvas.renderAll();
  }

  function drawGuides(cx, cy) {
    const svg = document.getElementById('guides');
    if (!doc) return;
    const { W, H, b, k, mm } = dims();
    const z = zoom, w = Math.floor(W * z), h = Math.floor(H * z);
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);
    let s = '';
    if (b > 0) s += `<rect x="${b * z}" y="${b * z}" width="${(W - 2 * b) * z}" height="${(H - 2 * b) * z}" class="g-trim"/>`;
    if (doc.safe) {
      const m = b + (mm ? 5 * k : Math.min(W, H) * 0.05);
      s += `<rect x="${m * z}" y="${m * z}" width="${(W - 2 * m) * z}" height="${(H - 2 * m) * z}" class="g-safe"/>`;
    }
    if (cx) s += `<line x1="${w / 2}" y1="0" x2="${w / 2}" y2="${h}" class="g-center"/>`;
    if (cy) s += `<line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" class="g-center"/>`;
    svg.innerHTML = s;
  }

  function snap(e) {
    const o = e.target;
    const { W, H } = dims();
    const c = o.getCenterPoint();
    const th = 10 / zoom;
    let nx = c.x, ny = c.y, cx = false, cy = false;
    if (Math.abs(c.x - W / 2) < th) { nx = W / 2; cx = true; }
    if (Math.abs(c.y - H / 2) < th) { ny = H / 2; cy = true; }
    if (cx || cy) o.setPositionByOrigin(new fabric.Point(nx, ny), 'center', 'center');
    drawGuides(cx, cy);
  }

  // ---- 復原／重做＋自動存檔 ----
  function onChange() {
    if (restoring) return;
    clearTimeout(histTimer);
    histTimer = setTimeout(pushHistory, 120);
  }
  const snapshot = () => JSON.stringify(canvas.toJSON(PROPS));
  function pushHistory() {
    if (restoring || !doc) return;
    const j = snapshot();
    if (history[hIdx] === j) return;
    history = history.slice(0, hIdx + 1);
    history.push(j);
    if (history.length > HIST_MAX) history.shift();
    hIdx = history.length - 1;
    emit('history');
    scheduleSave();
  }
  const canUndo = () => hIdx > 0;
  const canRedo = () => hIdx < history.length - 1;
  function restore(j) {
    return new Promise(res => {
      restoring = true;
      canvas.discardActiveObject();
      canvas.loadFromJSON(j, () => {
        bgRect = canvas.getObjects().find(o => o.id === 'bg');
        canvas.setViewportTransform([zoom, 0, 0, zoom, 0, 0]);
        canvas.renderAll();
        clearTimeout(histTimer);
        restoring = false;
        refreshFonts();
        emit('select', null);
        emit('bg');
        res();
      });
    });
  }
  async function undo() { if (!canUndo()) return; cropEnd(); hIdx--; await restore(history[hIdx]); emit('history'); scheduleSave(); }
  async function redo() { if (!canRedo()) return; cropEnd(); hIdx++; await restore(history[hIdx]); emit('history'); scheduleSave(); }

  function scheduleSave() { clearTimeout(saveTimer); emit('saving'); saveTimer = setTimeout(saveNow, 500); }
  async function saveNow() {
    if (!doc) return;
    clearTimeout(saveTimer);
    const rec = { id: draft.id, name: draft.name, doc, json: snapshot(), thumb: thumb(), created: draft.created, updated: Date.now() };
    await Store.put(rec);
    emit('saved');
  }
  function thumb() {
    const m = 320 / Math.max(canvas.getWidth(), canvas.getHeight());
    return canvas.toDataURL({ format: isTransparent() ? 'png' : 'jpeg', quality: 0.7, multiplier: m });
  }

  // ---- 開檔 ----
  async function create(spec, name) {
    doc = spec;
    draft = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, created: Date.now() };
    canvas.discardActiveObject();
    canvas.clear();
    const { W, H } = dims();
    bgRect = new fabric.Rect({ left: 0, top: 0, width: W, height: H, fill: '#ffffff', strokeWidth: 0, id: 'bg', selectable: false, evented: false, hoverCursor: 'default' });
    restoring = true;
    canvas.add(bgRect);
    restoring = false;
    history = []; hIdx = -1;
    fit();
    pushHistory();
    await saveNow();
  }
  async function open(rec) {
    doc = rec.doc;
    draft = { id: rec.id, name: rec.name, created: rec.created };
    history = []; hIdx = -1;
    fit();
    await restore(rec.json);
    history = [snapshot()]; hIdx = 0;
    emit('history');
  }
  async function close() { cropEnd(); await saveNow(); doc = null; canvas.discardActiveObject(); canvas.clear(); }

  // ---- 加物件 ----
  function add(o) {
    const { W, H } = dims();
    o.set({ originX: 'center', originY: 'center', left: W / 2, top: H / 2 });
    canvas.add(o);
    canvas.setActiveObject(o);
    canvas.requestRenderAll();
    emit('select', o);
    return o;
  }
  const isText = o => o && (o.type === 'i-text' || o.type === 'text' || o.type === 'textbox');
  function addText(key) {
    const p = TEXT_PRESETS[key];
    const { W, H } = dims();
    const t = new fabric.IText(p.text, {
      fontFamily: p.font || 'Noto Sans TC', fontWeight: p.weight, fontSize: Math.round(Math.min(W, H) * p.size),
      fill: p.fill || '#1d1d1d', textAlign: 'center', editable: false, kind: 'text',
      charSpacing: p.spacing || 0,
    });
    add(t);
    ensureFont(t);
    return t;
  }
  function ensureFont(o) {
    if (!isText(o) || !document.fonts) return Promise.resolve();
    const fam = String(o.fontFamily);
    const decl = fam.includes('"') ? fam : `"${fam}"`;
    return Fonts.ensure(fam).then(() => document.fonts.load(`${o.fontWeight} 40px ${decl}`, o.text)).then(() => {
      fabric.util.clearFabricFontCache(o.fontFamily);
      o.initDimensions();
      o.setCoords();
      o.dirty = true;
      canvas.requestRenderAll();
    }).catch(() => {});
  }
  function refreshFonts() { canvas.getObjects().forEach(ensureFont); }

  function starPts(R, r) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r : R;
      pts.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad });
    }
    return pts;
  }
  function addShape(kind) {
    const { W, H } = dims();
    const L = Math.min(W, H) * 0.3, s = Math.max(2, Math.min(W, H) * 0.008);
    let o;
    switch (kind) {
      case 'line': o = new fabric.Line([0, 0, L, 0], { stroke: '#1d1d1d', strokeWidth: s, strokeLineCap: 'round' }); break;
      case 'dash': o = new fabric.Line([0, 0, L, 0], { stroke: '#1d1d1d', strokeWidth: s, strokeDashArray: [s * 3, s * 2] }); break;
      case 'rect': o = new fabric.Rect({ width: L, height: L * 0.6, fill: '#f4a261', strokeWidth: 0 }); break;
      case 'round': o = new fabric.Rect({ width: L, height: L * 0.6, rx: L * 0.12, ry: L * 0.12, fill: '#2a9d8f', strokeWidth: 0 }); break;
      case 'circle': o = new fabric.Circle({ radius: L / 2, fill: '#e9c46a', strokeWidth: 0 }); break;
      case 'star': o = new fabric.Polygon(starPts(L / 2, L / 4.4), { fill: '#e76f51', strokeWidth: 0 }); break;
      case 'tag': o = new fabric.Polygon([{ x: 0, y: 0 }, { x: L * 0.8, y: 0 }, { x: L, y: L * 0.2 }, { x: L * 0.8, y: L * 0.4 }, { x: 0, y: L * 0.4 }], { fill: '#d62828', strokeWidth: 0 }); break;
      default: return null;
    }
    o.set('kind', kind);
    return add(o);
  }
  // 素材庫（assets.js）的線條、形狀、圖示：SVG 轉成 Fabric 物件，記住哪些部分可以換色
  function makeAsset(id, color) {
    const a = Assets.find(id);
    if (!a) return Promise.resolve(null);
    const c = color || a.color;
    return new Promise(res => fabric.loadSVGFromString(Assets.svg(a, MARK), (objs, opts) => {
      const o = objs.length === 1 && !objs[0].type?.includes('group') ? objs[0] : fabric.util.groupSVGElements(objs, opts);
      const parts = o.type === 'group' ? o.getObjects() : [o];
      for (const p of parts) {
        const f = typeof p.fill === 'string' && p.fill.toLowerCase() === MARK;
        const st = typeof p.stroke === 'string' && p.stroke.toLowerCase() === MARK;
        p.set({ rf: f, rs: st });
      }
      o.set({ kind: 'asset', an: a.name, ac: c });
      paint(o, c);
      res(o);
    }));
  }
  async function addAsset(id, color) {
    const o = await makeAsset(id, color);
    if (!o) return null;
    const a = Assets.find(id);
    const { W, H } = dims();
    const L = Math.min(W, H) * (a.icon ? 0.22 : 0.32);
    const k = L / Math.max(o.width, o.height);
    o.set({ scaleX: k, scaleY: k });
    return add(o);
  }
  function paint(o, c) {
    const parts = o.type === 'group' ? o.getObjects() : [o];
    for (const p of parts) {
      if (p.rf) p.set('fill', c);
      if (p.rs) p.set('stroke', c);
    }
    o.set('ac', c);
    o.dirty = true;
  }
  // 線上貼圖、頭像：SVG 轉成的圖片網址；kind=sticker，不能換色（本來就是彩色的）
  function addSticker(url, name, ratio = 0.3) {
    return new Promise((res, rej) => fabric.Image.fromURL(url, img => {
      if (!img || !img.width) return rej(new Error('貼圖放不進去，請檢查網路'));
      const { W, H } = dims();
      const s = (Math.min(W, H) * ratio) / Math.max(img.width, img.height);
      img.set({ scaleX: s, scaleY: s, kind: 'sticker', an: name });
      res(add(img));
    }));
  }
  // 背景照片：鋪滿整張（等比例放大、多的裁掉），放在背景色上面、其他東西下面，不會被誤點拖走
  const bgPhoto = () => canvas.getObjects().find(o => o.id === 'bgphoto') || null;
  function setBgImage(url) {
    return new Promise((res, rej) => fabric.Image.fromURL(url, img => {
      if (!img || !img.width) return rej(new Error('照片放不進去'));
      const { W, H } = dims();
      const s = Math.max(W / img.width, H / img.height);
      img.set({ id: 'bgphoto', kind: 'bgphoto', originX: 'center', originY: 'center', left: W / 2, top: H / 2, scaleX: s, scaleY: s, selectable: false, evented: false, hoverCursor: 'default' });
      const old = bgPhoto();
      if (old) canvas.remove(old);
      canvas.insertAt(img, 1);
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      emit('select', null);
      res(img);
    }));
  }
  function removeBgImage() { const o = bgPhoto(); if (o) { canvas.remove(o); canvas.requestRenderAll(); } }
  function addImage(url) {
    return new Promise((res, rej) => fabric.Image.fromURL(url, img => {
      if (!img || !img.width) return rej(new Error('圖片放不進去'));
      const { W, H } = dims();
      const s = Math.min((W * 0.6) / img.width, (H * 0.6) / img.height);
      img.set({ scaleX: s, scaleY: s, kind: 'photo' });
      res(add(img));
    }));
  }

  // 換照片：保留位置、角度和大小（照片放進原本的範圍裡）
  // 進階範本的照片框（有 lid）：等比例填滿框、多的裁掉，保留圓角／圓形／拱形遮罩；Logo 則完整放進框內
  function replaceImage(o, url, opts = {}) {
    const { quiet, ...extra } = opts;
    return new Promise((res, rej) => fabric.Image.fromURL(url, img => {
      if (!img || !img.width) return rej(new Error('照片放不進去'));
      const bw = o.getScaledWidth(), bh = o.getScaledHeight();
      const keep = { lid: o.lid, kw: o.kw, fb: o.fb, mask: o.mask, ki: o.ki, shadow: o.shadow, credit: '' };
      if (o.lid && o.kind === 'photo') {
        const el = img.getElement();
        const s = Math.max(bw / el.width, bh / el.height), cw = bw / s, ch = bh / s;
        img.set({ cropX: (el.width - cw) / 2, cropY: (el.height - ch) / 2, width: cw, height: ch });
        let clip = null;
        const oc = o.clipPath;
        if (oc) {
          const r = oc.type === 'rect' ? (oc.rx || 0) * o.scaleX : 0;
          clip = Pro.maskPath(o.mask || (oc.type === 'circle' ? 'circle' : 'round'), cw, ch, r / s);
        }
        img.set({ left: o.left, top: o.top, originX: 'center', originY: 'center', angle: o.angle, opacity: o.opacity, scaleX: s, scaleY: s, kind: 'photo', ph: false, clipPath: clip, ...keep, ...extra });
      } else {
        const s = Math.min(bw / img.width, bh / img.height);
        img.set({ left: o.left, top: o.top, originX: o.originX, originY: o.originY, angle: o.angle, opacity: o.opacity, scaleX: s, scaleY: s, kind: o.kind === 'logo' ? 'logo' : 'photo', ...(o.lid ? { ...keep, ph: false } : {}), ...extra });
      }
      if (!o.lid) img.set({ shadow: null });
      const i = canvas.getObjects().indexOf(o);
      canvas.remove(o);
      canvas.insertAt(img, i);
      if (!quiet) select(img);
      commit(img);
      res(img);
    }, { crossOrigin: 'anonymous' }));
  }

  // ---- 範本（templates.js）：照比例擺好每個物件，之後每樣都能改 ----
  const loadImg = url => new Promise((res, rej) => fabric.Image.fromURL(url, img => (img && img.width ? res(img) : rej(new Error('圖片載入失敗')))));
  const stickerLabel = name => { for (const [, m] of Online.STICKERS) if (m[name]) return m[name].split(' ')[0]; return '貼圖'; };
  async function makeItem(it, X, Y, Wt, Ht, b) {
    const Z = v => v * Wt;
    const common = { originX: 'center', originY: 'center', left: X(it.x), top: Y(it.y), angle: it.angle || 0, opacity: it.op == null ? 1 : it.op };
    if (it.t === 'text') {
      const em = Templates.emWidth(it.text, it.sp);
      const size = Math.min(it.size, it.mw ? it.mw / em : 9);
      const al = it.align || 'center';
      return new fabric.IText(it.text, { ...common, originX: al, textAlign: al, fontFamily: it.font || 'Noto Sans TC', fontWeight: it.weight || 400, fontSize: Math.round(Z(size) * 10) / 10, fill: it.fill || '#1d1d1d', charSpacing: it.sp || 0, editable: false, kind: 'text' });
    }
    if (it.t === 'rect') {
      let l = X(it.x - it.w / 2), r = X(it.x + it.w / 2), t = Y(it.y - it.h / 2), btm = Y(it.y + it.h / 2);
      if (!it.angle) { // 碰到邊的色塊延伸到出血
        if (it.x - it.w / 2 <= 0.001) l -= b; if (it.x + it.w / 2 >= 0.999) r += b;
        if (it.y - it.h / 2 <= 0.001) t -= b; if (it.y + it.h / 2 >= 0.999) btm += b;
      }
      if (it.dash) return new fabric.Line([l, (t + btm) / 2, r, (t + btm) / 2], { stroke: it.fill, strokeWidth: Math.max(1, btm - t), strokeDashArray: [Z(0.015), Z(0.01)], opacity: common.opacity, kind: 'line' });
      const sw = it.sw ? Z(it.sw) : 0;
      return new fabric.Rect({ ...common, left: (l + r) / 2, top: (t + btm) / 2, width: r - l, height: btm - t, rx: Z(it.rx || 0), ry: Z(it.rx || 0), fill: it.fill, stroke: it.stroke || null, strokeWidth: sw, kind: 'rect' });
    }
    if (it.t === 'circle') return new fabric.Circle({ ...common, radius: Z(it.r), fill: it.fill, strokeWidth: 0, kind: 'circle' });
    if (it.t === 'asset') {
      const o = await makeAsset(it.id, it.color);
      if (!o) return null;
      const k = Z(it.s) / Math.max(o.width, o.height);
      o.set({ ...common, scaleX: k, scaleY: k });
      return o;
    }
    if (it.t === 'sticker') {
      const url = (await Online.localIcon('fluent-emoji-flat:' + it.name, 600)) || (await Online.stickerData('fluent-emoji-flat:' + it.name).catch(() => null));
      if (!url) return null;
      const img = await loadImg(url);
      const k = Z(it.s) / Math.max(img.width, img.height);
      img.set({ ...common, scaleX: k, scaleY: k, kind: 'sticker', an: stickerLabel(it.name) });
      return img;
    }
    return null;
  }
  async function fromTemplate(id) {
    const tpl = Templates.find(id).build();
    await create(tpl.spec, tpl.name);
    const { W, H, b } = dims(), Wt = W - 2 * b, Ht = H - 2 * b;
    const X = x => b + x * Wt, Y = y => b + y * Ht;
    restoring = true;
    try {
      if (Array.isArray(tpl.bg)) bgRect.set('fill', new fabric.Gradient({ type: 'linear', gradientUnits: 'pixels', coords: { x1: 0, y1: 0, x2: 0, y2: H }, colorStops: [{ offset: 0, color: tpl.bg[0] }, { offset: 1, color: tpl.bg[1] }] }));
      else bgRect.set('fill', tpl.bg);
      const objs = await Promise.all(tpl.items.map(it => makeItem(it, X, Y, Wt, Ht, b).catch(() => null)));
      objs.forEach(o => o && canvas.add(o));
      canvas.renderAll();
      await Promise.all(objs.filter(isText).map(ensureFont));
    } finally { restoring = false; }
    canvas.discardActiveObject();
    canvas.renderAll();
    emit('bg');
    history = []; hIdx = -1;
    pushHistory();
    await saveNow();
  }
  // 範本縮圖（只取完成尺寸，不含出血）
  function previewURL(maxW, fmt = 'jpeg') {
    const { W, H, b } = dims(), z = zoom;
    return canvas.toDataURL({ format: fmt, quality: 0.82, left: b * z, top: b * z, width: (W - 2 * b) * z, height: (H - 2 * b) * z, multiplier: maxW / ((W - 2 * b) * z) });
  }

  // ---- 進階範本（pro.js）：圖層結構＋配色＋尺寸切換 ----
  const proSpec = key => { const z = Pro.SIZES[key]; return { unit: z.unit, w: z.w, h: z.h, bleed: z.bleed || 0, safe: true, sizeKey: key }; };
  function bgFillFor(bg, pal) {
    const H = dims().H;
    if (bg.grad) return new fabric.Gradient({ type: 'linear', gradientUnits: 'pixels', coords: { x1: 0, y1: 0, x2: 0, y2: H }, colorStops: [{ offset: 0, color: Pro.tok(pal, bg.fill) }, { offset: 1, color: Pro.tok(pal, bg.grad) }] });
    return Pro.tok(pal, bg.fill);
  }
  // 文字太長就縮小字級，不超出設計寬度
  function shrinkText(o) {
    if (!o.mw) return;
    o.initDimensions();
    const w = o.width * (o.scaleX || 1);
    if (w > o.mw) { o.set('fontSize', Math.max(4, Math.floor((o.fontSize * o.mw * 10) / w) / 10)); o.initDimensions(); o.setCoords(); }
  }
  async function drawPro(tpl, layers, bg, sizeKey, pal, ov) {
    const built = await Pro.build(tpl, JSON.parse(JSON.stringify(layers)), bg, sizeKey, pal, ov);
    restoring = true;
    try {
      bgRect.set({ fill: bgFillFor(bg, pal), ct: bg.fill, cg: bg.grad || '' });
      built.objs.forEach(o => canvas.add(o));
      canvas.renderAll();
      await Promise.all(built.objs.filter(isText).map(ensureFont));
      built.objs.filter(isText).forEach(shrinkText);
    } finally { restoring = false; }
    canvas.discardActiveObject();
    canvas.renderAll();
    return built.objs;
  }
  // 從進階範本開新作品；雙面名片會先另存一份「背面」
  async function fromPro(id, sizeKey, palIdx = 0) {
    const tpl = Pro.find(id);
    const key = sizeKey || tpl.size;
    const pal = tpl.palettes[palIdx] || tpl.palettes[0];
    let backId = null;
    if (tpl.back) {
      await create(proSpec(key), `${tpl.name.replace(/（.*）/, '')}・背面`);
      doc.pro = { id, size: key, palette: palIdx, side: 'back' };
      await drawPro(tpl, tpl.back.layers, tpl.back.bg, key, pal, {});
      emit('bg'); history = []; hIdx = -1; pushHistory(); await saveNow();
      backId = draft.id;
    }
    await create(proSpec(key), tpl.back ? `${tpl.name.replace(/（.*）/, '')}・正面` : tpl.name);
    doc.pro = { id, size: key, palette: palIdx, side: tpl.back ? 'front' : '' };
    await drawPro(tpl, tpl.layers, tpl.bg, key, pal, {});
    emit('bg'); emit('pro');
    history = []; hIdx = -1;
    pushHistory();
    await saveNow();
    return { backId };
  }
  const proTpl = () => (doc && doc.pro ? Pro.find(doc.pro.id) : null);
  const proPal = () => { const t = proTpl(); if (!t) return null; return doc.pro.custom || t.palettes[doc.pro.palette] || t.palettes[0]; };
  async function applyPalette(idx, custom) {
    const t = proTpl(); if (!t) return;
    doc.pro.palette = idx; doc.pro.custom = custom || null;
    const pal = proPal();
    restoring = true;
    try {
      await Pro.recolor(canvas, pal);
      if (bgRect.ct) bgRect.set('fill', bgFillFor({ fill: bgRect.ct, grad: bgRect.cg }, pal));
    } finally { restoring = false; }
    canvas.renderAll();
    emit('bg');
    pushHistory();
  }
  // 換尺寸：保留使用者改過的文字、照片、Logo、QR 網址，照新尺寸重新排版
  async function resizePro(sizeKey) {
    const t = proTpl(); if (!t || doc.pro.size === sizeKey) return;
    const ov = {}, extras = [];
    const old = dims();
    for (const o of canvas.getObjects()) {
      if (o.id === 'bg') continue;
      if (!o.lid) { extras.push(o); continue; }
      if (isText(o)) ov[o.lid] = { text: o.text, fontFamily: o.fontFamily, fontWeight: o.fontWeight };
      else if ((o.kind === 'photo' || o.kind === 'logo') && !o.ph) ov[o.lid] = { src: o.getSrc(), credit: o.credit };
      else if (o.kind === 'qr') ov[o.lid] = { qr: o.qr };
    }
    const side = doc.pro.side === 'back' ? t.back : t;
    doc = { ...doc, ...proSpec(sizeKey), pro: { ...doc.pro, size: sizeKey } };
    canvas.discardActiveObject();
    restoring = true;
    canvas.getObjects().slice().forEach(o => { if (o.id !== 'bg') canvas.remove(o); });
    const { W, H } = dims();
    bgRect.set({ width: W, height: H });
    restoring = false;
    fit();
    await drawPro(t, side.layers, side.bg, sizeKey, proPal(), ov);
    // 自己加的東西：照比例放到新尺寸的相同相對位置
    const k = Math.min(W / old.W, H / old.H);
    restoring = true;
    extras.forEach(o => {
      const c = o.getCenterPoint();
      o.set({ scaleX: o.scaleX * k, scaleY: o.scaleY * k });
      if (o.id === 'bgphoto') { const s = Math.max(W / o.width, H / o.height); o.set({ scaleX: s, scaleY: s }); o.setPositionByOrigin(new fabric.Point(W / 2, H / 2), 'center', 'center'); canvas.insertAt(o, 1); }
      else { o.setPositionByOrigin(new fabric.Point((c.x / old.W) * W, (c.y / old.H) * H), 'center', 'center'); canvas.add(o); }
      o.setCoords();
    });
    restoring = false;
    canvas.renderAll();
    emit('bg'); emit('pro');
    pushHistory();
  }
  async function setQR(o, url) {
    const el = await Pro.loadEl(Pro.svgURL(Pro.qrSVG(url, Pro.tok(proPal() || {}, 'text'))));
    o.setElement(el);
    o.set('qr', url);
    commit(o);
  }
  const placeholders = () => canvas.getObjects().filter(o => o.kind === 'photo' && o.ph && o.kw);

  // ---- 選取物件的操作 ----
  const active = () => canvas.getActiveObject();
  // ---- 相框裡的照片：框固定，只調整照片位置與放大 ----
  let crop = null;
  const clampN = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
  const natural = o => { const el = o.getElement(); return { nw: el.naturalWidth || el.width, nh: el.naturalHeight || el.height }; };
  const isFramed = o => !!(o && o.type === 'image' && o.kind === 'photo' && o.lid && o.width && natural(o).nw);
  function cropStart(o) {
    if (!isFramed(o)) return false;
    if (crop) cropEnd();
    const { nw, nh } = natural(o);
    const bw = o.getScaledWidth(), bh = o.getScaledHeight();
    const r = o.clipPath && o.clipPath.type === 'rect' ? (o.clipPath.rx || 0) * o.scaleX : 0;
    crop = { o, bw, bh, r, s0: Math.max(bw / nw, bh / nh), last: null, moved: false };
    o.set({ lockMovementX: true, lockMovementY: true, hasControls: false, hoverCursor: 'move' });
    canvas.requestRenderAll(); emit('crop', true);
    return true;
  }
  const cropZoom = () => (crop ? crop.o.scaleX / crop.s0 : 1);
  function cropSet(z) {
    if (!crop) return;
    const { o, bw, bh, s0, r } = crop, { nw, nh } = natural(o);
    const s = s0 * Math.max(1, Math.min(4, z)), cw = bw / s, ch = bh / s;
    const cx = o.cropX + o.width / 2, cy = o.cropY + o.height / 2;
    o.set({ width: cw, height: ch, scaleX: s, scaleY: s, cropX: clampN(cx - cw / 2, 0, nw - cw), cropY: clampN(cy - ch / 2, 0, nh - ch) });
    if (o.clipPath) o.clipPath = Pro.maskPath(o.mask || (o.clipPath.type === 'circle' ? 'circle' : 'round'), cw, ch, r / s);
    o.dirty = true; o.setCoords(); crop.moved = true; canvas.requestRenderAll();
  }
  function cropEnd() {
    if (!crop) return;
    const { o, moved } = crop;
    crop = null;
    o.set({ lockMovementX: false, lockMovementY: false, hasControls: true, hoverCursor: null });
    canvas.requestRenderAll(); emit('crop', false);
    if (moved) commit(o);
  }

  function commit(o) { canvas.requestRenderAll(); canvas.fire('object:modified', { target: o }); }
  function setColor(c) {
    const o = active(); if (!o || o.type === 'image') return;
    if (o.kind === 'asset') paint(o, c);
    else if (o.type === 'line') o.set('stroke', c); else o.set('fill', c);
    commit(o);
  }
  function colorOf(o) {
    if (!o) return '#000000';
    const v = o.kind === 'asset' ? o.ac : o.type === 'line' ? o.stroke : o.fill;
    return typeof v === 'string' && v[0] === '#' ? v : '#000000';
  }
  function setText(props) {
    const o = active(); if (!isText(o)) return;
    o.set(props);
    o.initDimensions(); o.setCoords();
    ensureFont(o);
    commit(o);
  }
  function forward() { const o = active(); if (!o) return; canvas.bringForward(o); commit(o); }
  function backward() {
    const o = active(); if (!o) return;
    if (canvas.getObjects().indexOf(o) <= (bgPhoto() ? 2 : 1)) return; // 不能壓到背景（和背景照片）下面
    canvas.sendBackwards(o); commit(o);
  }
  function center() {
    const o = active(); if (!o) return;
    const { W } = dims();
    o.setPositionByOrigin(new fabric.Point(W / 2, o.getCenterPoint().y), 'center', 'center');
    o.setCoords(); commit(o);
  }
  function duplicate() {
    const o = active(); if (!o) return;
    o.clone(c => {
      c.set({ left: o.left + 24 / zoom, top: o.top + 24 / zoom });
      canvas.add(c);
      canvas.setActiveObject(c);
      ensureFont(c);
      canvas.requestRenderAll();
      emit('select', c);
    }, PROPS);
  }
  function remove() { const o = active(); if (!o) return; cropEnd(); canvas.remove(o); canvas.discardActiveObject(); canvas.requestRenderAll(); emit('select', null); }
  function select(o) { canvas.setActiveObject(o); canvas.requestRenderAll(); emit('select', o); }
  function layers() { return canvas.getObjects().filter(o => o.id !== 'bg' && o.id !== 'bgphoto').reverse(); }

  // ---- 背景 ----
  const CLEAR = 'rgba(0,0,0,0)';
  function setBg(c) { bgRect.set('fill', c); commit(bgRect); emit('bg'); }
  function setTransparent() { setBg(CLEAR); }
  function isTransparent() {
    if (!bgRect || bgPhoto()) return false;
    const f = bgRect.fill;
    return f === CLEAR || f === 'transparent' || f === '' || f == null;
  }
  function setBgGradient(c1, c2) {
    const { H } = dims();
    bgRect.set('fill', new fabric.Gradient({ type: 'linear', gradientUnits: 'pixels', coords: { x1: 0, y1: 0, x2: 0, y2: H }, colorStops: [{ offset: 0, color: c1 }, { offset: 1, color: c2 }] }));
    commit(bgRect);
    emit('bg');
  }

  return {
    init, on, dims, fit, create, open, close, saveNow, undo, redo, canUndo, canRedo,
    addText, addShape, addAsset, makeAsset, paint, specDims, fromPro, applyPalette, resizePro, setQR, placeholders, proTpl, proPal, replaceImage, fromTemplate, previewURL, addImage, setColor, colorOf, setText, forward, backward, center, duplicate, remove, select, layers,
    setBg, setBgGradient, setTransparent, isTransparent, setBgImage, removeBgImage, hasBgImage: () => !!bgPhoto(), addSticker, isText,
    isFramed, cropStart, cropSet, cropEnd, cropZoom, isCropping: () => !!crop,
    getCanvas: () => canvas, getDoc: () => doc, getZoom: () => zoom,
    getName: () => (draft ? draft.name : ''), setName: n => { if (draft) { draft.name = n; scheduleSave(); } },
  };
})();
