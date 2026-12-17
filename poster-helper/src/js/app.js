// 畫面切換與按鈕串接
(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  function toast(msg, ms = 2600) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => (t.hidden = true), ms);
  }
  function show(view) {
    $$('.view').forEach(v => (v.hidden = v.id !== 'v-' + view));
    closeSheet();
    if (view === 'home') renderDrafts();
  }
  function segPick(seg, btn) { $$(seg + ' button').forEach(b => b.classList.toggle('on', b === btn)); }

  // ---------- 首頁 ----------
  async function renderDrafts() {
    const box = $('#drafts');
    let list = [];
    try { list = await Store.list(); } catch (e) { box.innerHTML = '<p class="hint">這個瀏覽器不能存草稿（可能是無痕模式）。</p>'; return; }
    if (!list.length) { box.innerHTML = '<p class="empty">還沒有草稿，按上面「開新海報」開始。</p>'; return; }
    box.innerHTML = '';
    list.forEach(d => {
      const card = document.createElement('div');
      card.className = 'draft';
      const t = new Date(d.updated);
      card.innerHTML = `<img alt="" src="${d.thumb || ''}"><div class="meta"><b></b><span>${sizeText(d.doc)}</span><span>${t.toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div><button class="del" aria-label="刪除">刪除</button>`;
      card.querySelector('b').textContent = d.name;
      card.addEventListener('click', async e => {
        if (e.target.classList.contains('del')) {
          e.stopPropagation();
          if (confirm(`確定刪除「${d.name}」？刪除後救不回來。`)) { await Store.del(d.id); renderDrafts(); toast('已刪除'); }
          return;
        }
        show('editor');
        await nextFrame();
        await Editor.open(d);
        $('#ename').value = d.name;
      });
      box.appendChild(card);
    });
  }
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

  // ---------- 開新海報 ----------
  const ns = { tab: 'print', key: 'A4', orient: 'p' };
  function renderSizes() {
    const list = $('#size-list');
    const isCustom = ns.tab === 'custom';
    $('#custom-box').hidden = !isCustom;
    list.hidden = isCustom;
    $('#row-orient').hidden = isCustom || ns.tab === 'social' && ns.key === 'ig';
    if (!isCustom) {
      const arr = SIZES[ns.tab];
      if (!arr.find(s => s.key === ns.key)) ns.key = arr[0].key;
      list.innerHTML = arr.map(s => `<button data-k="${s.key}" class="${s.key === ns.key ? 'on' : ''}"><b>${s.label}</b><span>${s.approx ? '約 ' : ''}${s.w}×${s.h}${s.px ? 'px' : 'mm'}</span></button>`).join('');
    }
    const mm = isCustom ? $('#cu').value === 'mm' : ns.tab === 'print';
    $('#row-bleed').hidden = !mm;
    $('#size-note').textContent = ns.tab === 'print' ? '四六版尺寸為常見完成尺寸，各印刷廠略有差異，送印前請跟印刷廠確認。' : '';
  }
  function buildSpec() {
    let w, h, unit;
    if (ns.tab === 'custom') {
      unit = $('#cu').value;
      w = parseFloat($('#cw').value); h = parseFloat($('#ch').value);
      const min = unit === 'mm' ? 20 : 100, max = unit === 'mm' ? 2000 : 8000;
      if (!(w >= min && h >= min && w <= max && h <= max)) { toast(`自訂尺寸請填 ${min}～${max}${unit}`); return null; }
    } else {
      const s = SIZES[ns.tab].find(x => x.key === ns.key);
      unit = s.px ? 'px' : 'mm';
      w = s.w; h = s.h;
      if (ns.orient === 'l' && w !== h) [w, h] = [h, w];
    }
    return { unit, w, h, bleed: unit === 'mm' && $('#bleed').checked ? 3 : 0, safe: $('#safe').checked };
  }
  $('#size-tabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    ns.tab = b.dataset.tab; segPick('#size-tabs', b); renderSizes();
  });
  $('#size-list').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    ns.key = b.dataset.k; renderSizes();
  });
  $('#orient').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    ns.orient = b.dataset.o; segPick('#orient', b);
  });
  $('#cu').addEventListener('change', renderSizes);
  $('#btn-new').addEventListener('click', () => { $('#pname').value = '未命名海報'; renderSizes(); show('new'); });
  $('#btn-new-back').addEventListener('click', () => show('home'));
  $('#btn-start').addEventListener('click', async () => {
    const spec = buildSpec(); if (!spec) return;
    const name = $('#pname').value.trim() || '未命名海報';
    show('editor');
    await nextFrame();
    await Editor.create(spec, name);
    $('#ename').value = name;
  });

  // ---------- 範本 ----------
  const tp = { cat: 'food' };
  function renderTemplates() {
    $('#tpl-tabs').innerHTML = Templates.CATS.map(c => `<button data-c="${c.key}" class="${c.key === tp.cat ? 'on' : ''}">${c.name}<small>${c.count}</small></button>`).join('');
    const sz = { food: 'A4 直式海報', shop: 'IG 貼文 1080×1080', event: 'A4 直式海報', card: '名片 90×54mm（含出血）' }[tp.cat];
    $('#tpl-note').textContent = `${sz}。點一下就用這個範本開新海報，文字、顏色、貼圖都能改；商品貼圖可以按「換照片」換成自己的照片。`;
    const g = $('#tpl-grid');
    g.className = 'tpl-grid ' + tp.cat;
    g.innerHTML = Templates.LIST.filter(t => t.cat === tp.cat).map(t => `<button data-id="${t.id}"><img loading="lazy" alt="" src="tpl/${t.id}.jpg"><span>${t.name}</span></button>`).join('');
  }
  $('#btn-tpl').addEventListener('click', () => { renderTemplates(); show('tpl'); });
  $('#btn-tpl-back').addEventListener('click', () => show('home'));
  $('#tpl-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tp.cat = b.dataset.c; renderTemplates(); scrollTo(0, 0); });
  $('#tpl-grid').addEventListener('click', async e => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    show('editor');
    $('#save-state').textContent = '範本載入中…';
    await nextFrame();
    try { await Editor.fromTemplate(b.dataset.id); } catch (err) { toast('範本載入失敗，請檢查網路後再試一次'); }
    $('#ename').value = Editor.getName();
    toast('點任何文字、圖案就能修改；商品圖可按「換照片」');
  });

  // ---------- 編輯器 ----------
  Editor.init();
  Editor.on('history', () => { $('#btn-undo').disabled = !Editor.canUndo(); $('#btn-redo').disabled = !Editor.canRedo(); });
  Editor.on('saving', () => ($('#save-state').textContent = '儲存中…'));
  Editor.on('saved', () => ($('#save-state').textContent = '已存'));
  Editor.on('select', renderProps);
  $('#btn-home').addEventListener('click', async () => { await Editor.close(); show('home'); });
  $('#btn-undo').addEventListener('click', () => Editor.undo());
  $('#btn-redo').addEventListener('click', () => Editor.redo());
  $('#ename').addEventListener('input', e => Editor.setName(e.target.value.trim() || '未命名海報'));

  function renderProps(o) {
    const box = $('#props');
    box.hidden = !o;
    if (!o) return;
    const txt = Editor.isText(o);
    $('#p-text-row').hidden = !txt;
    $('#p-font-row').hidden = !txt;
    $('#p-color-wrap').hidden = o.type === 'image';
    $('#p-swap').hidden = o.type !== 'image';
    $('#p-color').value = Editor.colorOf(o);
    if (txt) {
      $('#p-txt').value = o.text;
      renderFontRow(o);
      const { W, H } = Editor.dims();
      const fs = $('#p-fs');
      fs.max = Math.round(Math.min(W, H) * 0.3);
      fs.value = o.fontSize;
    }
    requestAnimationFrame(() => Editor.fit());
  }
  $('#p-txt').addEventListener('input', e => Editor.setText({ text: e.target.value || ' ' }));
  // 字體按鈕＋粗細（只列出這個字體有的粗細）
  function renderFontRow(o) {
    const x = Fonts.byFamily(o.fontFamily);
    const nm = $('#p-ff-name');
    nm.textContent = x ? x.name : Fonts.primary(o.fontFamily);
    nm.style.fontFamily = x ? `'pv-${x.f}', '${x.f}', sans-serif` : '';
    const ws = x ? x.w : [400, 700, 900];
    $('#p-fw').innerHTML = ws.map(w => `<option value="${w}">${Fonts.WEIGHT_NAME[w] || w}</option>`).join('');
    $('#p-fw').value = String(Fonts.nearestWeight(o.fontFamily, Number(o.fontWeight)));
    $('#p-fw').disabled = ws.length < 2;
  }
  $('#p-ff').addEventListener('click', () => openSheet('font'));
  const ft = { g: 'zh' };
  function renderFonts() {
    Fonts.loadPreviews();
    const o = Editor.getCanvas().getActiveObject();
    const cur = o && Editor.isText(o) ? Fonts.primary(o.fontFamily) : '';
    $('#ft-tabs').innerHTML = Fonts.GROUPS.map(g => `<button data-g="${g.g}" class="${g.g === ft.g ? 'on' : ''}">${g.name}</button>`).join('');
    $('#ft-list').innerHTML = Fonts.LIST.filter(x => x.g === ft.g).map(x =>
      `<button data-f="${x.f}" class="${x.f === cur ? 'on' : ''}"><span class="fn">${x.name}</span><span class="fs-sample" style="font-family:'pv-${x.f}','${x.f}',sans-serif">${Fonts.SAMPLE[x.g]}</span></button>`).join('');
    $('#ft-note').textContent = ft.g === 'ja' ? '日系造型字體少數繁體字（例如「咖啡」「說」）沒有，缺的字會自動用黑體／明體補上。'
      : ft.g === 'en' ? '英文字體沒有中文字；中文字會用手機內建字體顯示，建議只拿來打英文和數字。' : '這些中文字體都有完整的常用繁體字。';
  }
  $('#ft-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ft.g = b.dataset.g; renderFonts(); });
  $('#ft-list').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const o = Editor.getCanvas().getActiveObject(); if (!Editor.isText(o)) return;
    const x = Fonts.byFamily(b.dataset.f);
    Editor.setText({ fontFamily: Fonts.css(x), fontWeight: Fonts.nearestWeight(x.f, Number(o.fontWeight)) });
    renderFontRow(o);
    $$('#ft-list button').forEach(y => y.classList.toggle('on', y === b));
  });
  $('#p-fw').addEventListener('change', e => Editor.setText({ fontWeight: Number(e.target.value) }));
  $('#p-fs').addEventListener('input', e => Editor.setText({ fontSize: Number(e.target.value) }));
  $('#p-color').addEventListener('input', e => Editor.setColor(e.target.value));
  $('#props').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    if (b.dataset.act === 'swap') return startSwap();
    ({ forward: Editor.forward, backward: Editor.backward, center: Editor.center, dup: Editor.duplicate, del: Editor.remove })[b.dataset.act]();
  });

  // ---------- 下方面板 ----------
  let openSheetId = null;
  // 換照片：用「照片去背」面板選照片，可以直接換，也可以去背後再換
  const swap = { target: null };
  function startSwap() {
    const o = Editor.getCanvas().getActiveObject(); if (!o || o.type !== 'image') return;
    openSheet('photo');
    swap.target = o;
    $('#sheet-photo h3').textContent = '換照片';
    toast('選一張照片；可以直接換，也可以先一鍵去背再換');
  }
  // 換照片模式就換掉選取的圖，不然就加一張新的
  async function putPhoto(url) {
    if (swap.target) { const t = swap.target; await Editor.replaceImage(t, url); closeSheet(); toast('已換成你的照片，可拖曳、縮放'); return; }
    await Editor.addImage(url); closeSheet(); toast('已放進海報，可拖曳、用角落圓點縮放旋轉');
  }
  function openSheet(name) {
    closeSheet();
    const s = $('#sheet-' + name); if (!s) return;
    s.hidden = false; $('#backdrop').hidden = false; openSheetId = name;
    if (name === 'layer') renderLayers();
    if (name === 'font') renderFonts();
    if (name === 'text') Fonts.loadPreviews(Object.values(TEXT_PRESETS).map(p => p.label + p.text).join(''));
    if (name === 'shape') renderAssets();
    if (name === 'bg') renderBgState();
    if (name === 'image') { $('#im-work').hidden = !im.src; }
    if (name === 'export') {
      $('#ex-result').hidden = true;
      // 透明背景：自動改成 PNG（只有 PNG 能存透明）
      if (Editor.isTransparent() && ex.fmt !== 'png') { ex.fmt = 'png'; segPick('#ex-fmt', $('#ex-fmt [data-f=png]')); }
      renderExportInfo();
    }
  }
  function closeSheet() {
    if (swap.target) { swap.target = null; $('#sheet-photo h3').textContent = '照片去背'; }
    $$('.sheet').forEach(s => (s.hidden = true));
    $('#backdrop').hidden = true; openSheetId = null;
  }
  $$('.tools button').forEach(b => b.addEventListener('click', () => openSheet(b.dataset.sheet)));
  $('#btn-export').addEventListener('click', () => openSheet('export'));
  $$('[data-close]').forEach(b => b.addEventListener('click', closeSheet));
  $('#backdrop').addEventListener('click', closeSheet);

  // 文字
  const presetBtn = ([k, p]) => {
    const f = Fonts.primary(p.font || 'Noto Sans TC');
    return `<button data-t="${k}" style="font-family:'pv-${f}','${f}',sans-serif;font-weight:${p.weight};font-size:${Math.min(30, Math.max(16, Math.round(p.size * 260)))}px;color:${p.fill || '#1d1d1d'};letter-spacing:${(p.spacing || 0) / 1000}em">${p.label}</button>`;
  };
  $('#text-presets').innerHTML = Object.entries(TEXT_PRESETS).filter(([, p]) => !p.style).map(presetBtn).join('');
  $('#text-styles').innerHTML = Object.entries(TEXT_PRESETS).filter(([, p]) => p.style).map(presetBtn).join('');
  $$('#text-presets, #text-styles').forEach(box => box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    Editor.addText(b.dataset.t); closeSheet();
  }));
  // 素材庫：線上可愛貼圖（Iconify）、頭像人物（DiceBear）、自己畫的素材、線條圖示
  const TABS = [
    ...Online.STICKERS.map(([g]) => ({ key: 'st:' + g, label: g, tag: '貼圖' })),
    { key: 'avatar', label: '頭像人物', tag: '人物' },
    ...Assets.groups().map(g => ({ key: 'as:' + g, label: g.replace('圖示・', ''), tag: g.startsWith('圖示・') ? '線條圖示' : '' })),
  ];
  const as = { tab: TABS[0].key, q: '', style: Online.AVATAR_STYLES[0].s, seeds: Online.randomSeeds(16), seq: 0 };
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // 內建的分類貼圖直接用存好的圖；線上搜尋結果走轉接網址，失敗再直連
  let localIcons = null;
  const stickerSrc = name => {
    const [p, n] = name.split(':');
    if (p === 'fluent-emoji-flat' && localIcons && localIcons[n]) {
      const [w, h, body] = localIcons[n];
      return `src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`).replace(/'/g, '%27')}"`;
    }
    return `src="${Online.iconUrl(name)}" ${Online.imgFallback('iconify', Online.iconPath(name))}`;
  };
  const stickerBtn = (name, label) => `<button data-st="${esc(name)}" data-label="${esc(label)}" title="${esc(label)}"><img loading="lazy" alt="" ${stickerSrc(name)}><span>${esc(label.split(' ')[0])}</span></button>`;
  const assetBtn = a => `<button data-id="${a.id}" title="${esc(a.name)}">${Assets.svg(a, a.color)}<span>${esc(a.name.split(' ')[0])}</span></button>`;
  function renderAssets() {
    $('#as-tabs').innerHTML = TABS.map(t => `<button data-k="${t.key}" class="${!as.q && t.key === as.tab ? 'on' : ''}">${t.label}${t.tag ? `<small>${t.tag}</small>` : ''}</button>`).join('');
    $('#as-styles').hidden = true;
    const grid = $('#as-grid'), note = $('#as-note');
    if (as.q) return renderSearch();
    if (as.tab.startsWith('st:')) {
      if (!localIcons) {
        grid.innerHTML = '<p class="empty">貼圖載入中…</p>';
        Online.loadLocal().then(ic => { localIcons = ic; }).catch(() => { localIcons = {}; }).then(() => { if (as.tab.startsWith('st:') && !as.q) renderAssets(); });
        return;
      }
      const m = Online.STICKERS.find(([g]) => 'st:' + g === as.tab)[1];
      grid.innerHTML = Object.entries(m).map(([k, v]) => stickerBtn('fluent-emoji-flat:' + k, v)).join('');
      note.textContent = '彩色可愛貼圖（Fluent Emoji，MIT 授權可商用）。想找別的，在上面搜尋，例如：貓、蛋糕、聖誕、cat。';
    } else if (as.tab === 'avatar') {
      $('#as-styles').hidden = false;
      $('#as-styles').innerHTML = Online.AVATAR_STYLES.map(x => `<button data-s="${x.s}" class="${x.s === as.style ? 'on' : ''}">${x.name}</button>`).join('') + '<button data-more class="more">換一批 ↻</button>';
      grid.innerHTML = as.seeds.map(seed => `<button data-av="${seed}" title="頭像"><img loading="lazy" alt="" src="${Online.avatarUrl(as.style, seed)}" ${Online.imgFallback('dicebear', Online.avatarPath(as.style, seed))}></button>`).join('');
      note.textContent = '頭像人物由 DiceBear 產生（只選 CC0／可商用風格），每按「換一批」就是新的一組，需要網路。';
    } else {
      grid.innerHTML = Assets.ALL.filter(a => 'as:' + a.group === as.tab).map(assetBtn).join('');
      note.textContent = `內建 ${Assets.ALL.length} 個素材（不用網路）。加到海報後，點一下就能換顏色、放大縮小、旋轉。`;
    }
  }
  async function renderSearch() {
    const q = as.q, seq = ++as.seq, grid = $('#as-grid'), note = $('#as-note');
    const local = Assets.search(q);
    const localSt = [];
    Online.STICKERS.forEach(([, m]) => Object.entries(m).forEach(([k, v]) => { if (v.includes(q) || k.includes(q.toLowerCase())) localSt.push(['fluent-emoji-flat:' + k, v]); }));
    const head = localSt.map(([n, v]) => stickerBtn(n, v)).join('') + local.map(assetBtn).join('');
    grid.innerHTML = head + '<p class="empty" id="as-wait">線上搜尋中…</p>';
    note.textContent = '';
    let more = '', msg = '';
    try {
      const { list, en } = await Online.search(q);
      const seen = new Set(localSt.map(x => x[0]));
      more = list.filter(x => !seen.has(x.name)).map(x => stickerBtn(x.name, x.label)).join('');
      msg = en ? `線上貼圖用「${en}」搜尋，找到 ${list.length} 個。` : '線上貼圖找不到這個中文，換英文試試（例如 cat、cake、flower）。';
    } catch (e) { msg = '線上貼圖需要網路，目前只顯示內建素材。'; }
    if (seq !== as.seq) return;
    grid.innerHTML = (head + more) || '<p class="empty">找不到，換個字試試看（例如：咖啡、貓、箭頭、星星、cat）。</p>';
    note.textContent = msg;
  }
  $('#as-tabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    as.tab = b.dataset.k; as.q = ''; $('#as-q').value = ''; renderAssets();
    $('#as-grid').parentElement.scrollTop = 0;
  });
  $('#as-styles').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.s) as.style = b.dataset.s;
    as.seeds = Online.randomSeeds(16);
    renderAssets();
  });
  let qT;
  $('#as-q').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { as.q = e.target.value.trim(); renderAssets(); }, 350); });
  $('#as-grid').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    b.disabled = true;
    try {
      if (b.dataset.id) await Editor.addAsset(b.dataset.id);
      else if (b.dataset.st) await Editor.addSticker(await Online.stickerData(b.dataset.st), b.dataset.label.split(' ')[0]);
      else if (b.dataset.av) await Editor.addSticker(await Online.avatarData(as.style, b.dataset.av), '頭像', 0.4);
      else return;
      closeSheet();
    } catch (err) { toast(/[\u3400-\u9fff]/.test(err.message || '') ? err.message : '加不進去，請檢查網路後再試一次'); }
    finally { b.disabled = false; }
  });

  // 加照片（不去背）：放進海報，或鋪滿當背景
  const im = { src: null };
  $('#im-file').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { im.src = await Cutout.loadImage(f, 2400); im.png = /png|webp|gif/.test(f.type); } catch (err) { toast(err.message); return; }
    const c = $('#im-view'); c.width = im.src.width; c.height = im.src.height; c.getContext('2d').drawImage(im.src, 0, 0);
    $('#im-work').hidden = false;
  });
  // PNG（可能有透明的部分，例如已經去背的圖）照原樣保留透明；一般照片轉 JPG 省空間
  const photoURL = (c, png) => (png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9));
  $('#im-put').addEventListener('click', async () => { if (!im.src) return; await Editor.addImage(photoURL(im.src, im.png)); closeSheet(); toast('已放進海報，可拖曳、用角落圓點縮放旋轉'); });
  $('#im-bg').addEventListener('click', async () => { if (!im.src) return; await Editor.setBgImage(photoURL(im.src, im.png)); closeSheet(); toast('已設成整張背景；要拿掉請到「背景」'); });
  $('#bg-photo').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const c = await Cutout.loadImage(f, 2400); await Editor.setBgImage(photoURL(c, /png|webp|gif/.test(f.type))); closeSheet(); toast('已設成整張背景'); } catch (err) { toast(err.message); }
  });
  $('#bg-photo-del').addEventListener('click', () => { Editor.removeBgImage(); renderBgState(); toast('已拿掉背景照片'); });
  $('#bg-clear').addEventListener('click', () => {
    if (Editor.hasBgImage()) Editor.removeBgImage();
    Editor.setTransparent(); renderBgState(); toast('背景已改成透明；下載時請選 PNG');
  });
  function renderBgState() {
    $('#bg-photo-del').hidden = !Editor.hasBgImage();
    $('#bg-clear').classList.toggle('on', Editor.isTransparent());
    $('#canvasWrap').classList.toggle('see-through', Editor.isTransparent());
  }
  Editor.on('bg', renderBgState);

  // 背景
  const SW = ['#ffffff', '#fff8ec', '#fde2c3', '#f4a261', '#e76f51', '#d62828', '#ffd60a', '#e9c46a', '#a7c957', '#2a9d8f', '#457b9d', '#1d3557', '#6d597a', '#3d2c2e', '#1d1d1d', '#f1f1f1'];
  $('#bg-swatches').innerHTML = SW.map(c => `<button data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('');
  $('#bg-swatches').addEventListener('click', e => { const b = e.target.closest('button'); if (b) Editor.setBg(b.dataset.c); });
  $('#bg-pick').addEventListener('input', e => Editor.setBg(e.target.value));
  $('#bg-grad').addEventListener('click', () => Editor.setBgGradient($('#bg-g1').value, $('#bg-g2').value));
  // 圖層
  const KIND = { text: '文字', photo: '照片', line: '直線', dash: '虛線', rect: '矩形', round: '圓角矩形', circle: '圓形', star: '星形', tag: '標籤' };
  function renderLayers() {
    const box = $('#layer-list');
    const ls = Editor.layers();
    if (!ls.length) { box.innerHTML = '<p class="empty">畫布上還沒有東西。</p>'; return; }
    box.innerHTML = '';
    ls.forEach(o => {
      const row = document.createElement('div');
      row.className = 'layer';
      const label = Editor.isText(o) ? `文字：${o.text.slice(0, 12)}` : (o.kind === 'asset' || o.kind === 'sticker') ? `素材：${(o.an || '').split(' ')[0]}` : KIND[o.kind] || '物件';
      row.innerHTML = `<span></span><button data-a="up">上移</button><button data-a="down">下移</button>`;
      row.querySelector('span').textContent = label;
      row.addEventListener('click', e => {
        Editor.select(o);
        const a = e.target.dataset.a;
        if (a === 'up') Editor.forward();
        else if (a === 'down') Editor.backward();
        if (a) renderLayers(); else closeSheet();
      });
      box.appendChild(row);
    });
  }

  // ---------- 照片去背 ----------
  const ph = { src: null, mask: null, result: null, showOrig: false, opts: { border: 'none', borderW: 12, borderColor: '#c8553d', shrink: 1, feather: 1 } };
  function drawPreview() {
    const c = $('#ph-view');
    const img = ph.showOrig || !ph.result ? ph.src : ph.result;
    if (!img) return;
    c.width = img.width; c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    $('#ph-badge').textContent = ph.showOrig || !ph.result ? '原圖' : '去背後';
  }
  async function loadPhoto(fileOrUrl) {
    try {
      ph.src = await Cutout.loadImage(fileOrUrl);
    } catch (e) { toast(e.message); return; }
    ph.mask = null; ph.result = null; ph.showOrig = false;
    $('#ph-work').hidden = false; $('#ph-foot').hidden = false;
    $('#ph-tune').hidden = true; $('#ph-cut').hidden = false; $('#ph-put').disabled = true;
    $('#ph-status').textContent = '';
    drawPreview();
  }
  $('#ph-file').addEventListener('change', e => { const f = e.target.files[0]; if (f) loadPhoto(f); e.target.value = ''; });
  async function runCut() {
    const btn = $('#ph-cut');
    btn.disabled = true;
    try {
      if (!Cutout.isLoaded()) $('#ph-status').textContent = '第一次使用要下載去背模型（約 4.5MB），請稍候…';
      await Cutout.load();
      $('#ph-status').textContent = '去背中…';
      await nextFrame();
      const t0 = performance.now();
      ph.mask = await Cutout.predict(ph.src);
      recompose();
      $('#ph-status').textContent = `去背完成（${((performance.now() - t0) / 1000).toFixed(1)} 秒）。可加邊框、修毛邊；不滿意可換一張照片。`;
      $('#ph-tune').hidden = false; btn.hidden = true; $('#ph-put').disabled = false;
    } catch (e) {
      console.error(e);
      $('#ph-status').textContent = '去背失敗：' + (e.message || e) + '。可以按「不去背直接放」。';
    } finally { btn.disabled = false; }
  }
  $('#ph-cut').addEventListener('click', runCut);
  function recompose() {
    if (!ph.mask) return;
    ph.result = Cutout.compose(ph.src, ph.mask, ph.opts);
    drawPreview();
  }
  let rcT;
  const recomposeSoon = () => { clearTimeout(rcT); rcT = setTimeout(recompose, 80); };
  $('#ph-compare').addEventListener('click', () => {
    ph.showOrig = !ph.showOrig;
    $('#ph-compare').textContent = ph.showOrig ? '看去背後' : '看原圖（去背前）';
    drawPreview();
  });
  $('#ph-border').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    segPick('#ph-border', b);
    ph.opts.border = b.dataset.b;
    $('#ph-bw-row').hidden = ph.opts.border === 'none';
    $('#ph-bc-row').hidden = ph.opts.border !== 'color';
    if (ph.opts.border === 'color' && ph.opts.borderW > 8) { ph.opts.borderW = 5; $('#ph-bw').value = 5; }
    if (ph.opts.border === 'white' && ph.opts.borderW < 8) { ph.opts.borderW = 12; $('#ph-bw').value = 12; }
    ph.showOrig = false; recompose();
  });
  $('#ph-bw').addEventListener('input', e => { ph.opts.borderW = Number(e.target.value); recomposeSoon(); });
  $('#ph-bc').addEventListener('input', e => { ph.opts.borderColor = e.target.value; recomposeSoon(); });
  $('#ph-shrink').addEventListener('input', e => { ph.opts.shrink = Number(e.target.value); recomposeSoon(); });
  $('#ph-feather').addEventListener('input', e => { ph.opts.feather = Number(e.target.value); recomposeSoon(); });
  function imgURL(c) {
    const webp = c.toDataURL('image/webp', 0.9);
    return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png');
  }
  $('#ph-png').addEventListener('click', () => {
    if (!ph.result) return;
    ph.result.toBlob(b => { if (b) Exporter.download(b, '去背圖.png'); toast('已下載透明背景 PNG'); }, 'image/png');
  });
  $('#ph-put').addEventListener('click', async () => { if (!ph.result) return; await putPhoto(imgURL(ph.result)); });
  $('#ph-raw').addEventListener('click', async () => { if (!ph.src) return; await putPhoto(ph.src.toDataURL('image/jpeg', 0.9)); });

  // ---------- 匯出 ----------
  const ex = { fmt: 'jpg', dpi: 150, last: null };
  function renderExportInfo() {
    const d = Editor.dims();
    $('#ex-dpi-box').hidden = !d.mm;
    const p = Exporter.plan(ex.dpi);
    let s = `輸出 ${p.outW}×${p.outH} 像素`;
    if (d.mm) s += `，實際尺寸 ${Math.round(p.wmm * 10) / 10}×${Math.round(p.hmm * 10) / 10}mm${Editor.getDoc().bleed ? '（含出血每邊 3mm）' : ''}`;
    s += '。';
    if (p.note) s += p.note;
    if (ex.fmt === 'pdf') s += ' PDF 為 RGB 螢幕色，送印前請印刷廠轉 CMYK 並確認出血。';
    if (Editor.isTransparent()) s += ex.fmt === 'png' ? ' 背景是透明的，下載後可以疊在別的圖片或影片上。' : ' 注意：JPG／PDF 不能存透明，背景會變成白色；要透明請選 PNG。';
    $('#ex-info').textContent = s;
  }
  $('#ex-fmt').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; segPick('#ex-fmt', b); ex.fmt = b.dataset.f; $('#ex-result').hidden = true; renderExportInfo(); });
  $('#ex-dpi').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; segPick('#ex-dpi', b); ex.dpi = Number(b.dataset.d); $('#ex-result').hidden = true; renderExportInfo(); });
  $('#ex-go').addEventListener('click', async () => {
    const btn = $('#ex-go');
    btn.disabled = true; btn.textContent = '產生中…';
    try {
      await nextFrame();
      ex.last = await Exporter.make(ex.fmt, ex.dpi);
      const sz = ex.last.blob.size;
      $('#ex-name').textContent = `${ex.last.name}（${sz < 1048576 ? Math.max(1, Math.round(sz / 1024)) + ' KB' : (sz / 1048576).toFixed(1) + ' MB'}）`;
      $('#ex-share').hidden = !Exporter.canShare(ex.last.blob, ex.last.name);
      $('#ex-result').hidden = false;
    } catch (e) { console.error(e); toast('匯出失敗：' + (e.message || e)); }
    finally { btn.disabled = false; btn.textContent = '產生檔案'; }
  });
  $('#ex-dl').addEventListener('click', () => ex.last && Exporter.download(ex.last.blob, ex.last.name));
  $('#ex-share').addEventListener('click', () => ex.last && Exporter.share(ex.last.blob, ex.last.name).catch(() => {}));

  // 字型預先載入
  if (document.fonts) ['400', '700', '900'].forEach(w => { document.fonts.load(`${w} 20px "Noto Sans TC"`, '海報'); });

  // PWA：可加到主畫面、離線開啟
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // 自動測試用的入口（不影響一般使用）
  window.App = { Templates, Editor, Cutout, Exporter, Store, Fonts, Assets, Online, loadPhoto, runCut, openSheet, closeSheet, show, ph, ex };
  show('home');
})();
