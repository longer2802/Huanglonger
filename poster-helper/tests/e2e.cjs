// 海報小幫手自動測試：node tests/e2e.cjs <網址> [libs 資料夾（本機沒有 CDN 時用）] [截圖資料夾]
const { chromium } = require('playwright');
const [base = 'http://localhost:4192/', libs, shots] = process.argv.slice(2);
const fs = require('fs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/onnx|ort/.test(m.text())) errs.push(m.text()); });
  if (libs) {
    await p.route('https://cdn.jsdelivr.net/**', r => {
      const u = r.request().url();
      const f = u.includes('fabric') ? `${libs}/fabric-5.3.0/package/dist/fabric.min.js` : u.includes('jspdf') ? `${libs}/jspdf-2.5.1/package/dist/jspdf.umd.min.js` : u.includes('qrcode-generator') ? `${libs}/qrcode-generator-1.4.4/package/qrcode.js` : null;
      return f ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.fulfill({ body: '', contentType: 'application/javascript' });
    });
  }
  // 本機測試伺服器沒有 vercel.json 的轉接，這裡照 vercel.json 模擬（由測試程式代為上網拿，不受 BLOCK 影響）
  if (/localhost|127\.0\.0\.1/.test(base)) {
    const rw = JSON.parse(fs.readFileSync(__dirname + '/../vercel.json', 'utf8')).rewrites;
    await p.route(u => rw.some(x => u.pathname.startsWith(x.source.replace('/:path*', '/'))), async r => {
      const u = new URL(r.request().url());
      const x = rw.find(x => u.pathname.startsWith(x.source.replace('/:path*', '/')));
      const to = x.destination.replace('/:path*', '') + u.pathname.slice(x.source.replace('/:path*', '').length) + u.search;
      r.fulfill({ response: await r.fetch({ url: to }) });
    });
  }
  // 本機沒有 Vercel 伺服器函式：/api/… 用假資料（金鑰只在 Vercel 上，測試不需要）
  const apiCalls = [];
  if (/localhost|127\.0\.0\.1/.test(base) && !process.env.NOAPI) {
    const jpg = fs.readFileSync(__dirname + '/../src/tpl/food-02.jpg');
    const jpg2 = fs.readFileSync(__dirname + '/../src/tpl/shop-05.jpg');
    await p.route(u => u.pathname.startsWith('/api/'), r => {
      const u = new URL(r.request().url());
      apiCalls.push(u.pathname + u.search);
      const json = o => r.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
      if (u.pathname === '/api/status') return json({ pexels: false, unsplash: true, pixabay: true });
      if (u.pathname === '/api/search') {
        const q = u.searchParams.get('q'), page = +u.searchParams.get('page') || 1;
        const items = Array.from({ length: 24 }, (_, i) => i % 2
          ? { id: 'unsplash-' + i, source: 'Unsplash', author: '測試作者' + i, thumb: base + 'tpl/shop-05.jpg', full: base + 'tpl/shop-05.jpg?' + page + '-' + i, proxy: false, dl: 'https://api.unsplash.com/photos/x' + i + '/download' }
          : { id: 'pexels-' + i, source: 'Pixabay', author: '攝影師' + i, thumb: 'https://cdn.pixabay.com/t' + i + '.jpg', full: 'https://cdn.pixabay.com/f' + page + '-' + i + '.jpg', proxy: true });
        return json({ items, en: /[\u4e00-\u9fff]/.test(q) ? 'coffee' : q, q });
      }
      if (u.pathname === '/api/img') return r.fulfill({ contentType: 'image/jpeg', body: /f\d+-[02468]|t[02468]/.test(u.searchParams.get('u')) ? jpg : jpg2 });
      if (u.pathname === '/api/unsplash-download') return json({ ok: true });
      if (u.pathname === '/api/colors') return json({ colors: ['#2a9d8f', '#e9c46a', '#264653', '#f4a261', '#e76f51'] });
      return r.fulfill({ status: 404, body: '' });
    });
  }
  // BLOCK=1：模擬手機網路擋掉外部素材網站（直連 api.iconify.design / api.dicebear.com 都失敗）
  if (process.env.BLOCK) await p.route(/https:\/\/api\.(iconify\.design|dicebear\.com)\//, r => r.abort('failed'));
  const shot = async n => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); };
  await p.goto(base, { waitUntil: 'networkidle' });
  await p.click('#btn-new');
  await p.click('#btn-start');
  await p.waitForTimeout(800);
  ok(await p.isVisible('#v-editor'), '進入編輯器');

  // 文字：現成風格
  await p.click('.tools [data-sheet=text]');
  await p.waitForTimeout(2500);
  const styles = await p.$$eval('#text-styles button', bs => bs.length);
  ok(styles >= 10, `現成文字風格 ${styles} 個`);
  ok(await p.evaluate(() => document.fonts.check("16px 'pv-Huninn'", '可愛')), '風格預覽字體已載入（粉圓）');
  await shot('01-text-sheet');
  await p.click('#text-styles [data-t=cute]');
  await p.waitForTimeout(2500);
  let o = await p.evaluate(() => { const o = App.Editor.getCanvas().getActiveObject(); return { f: o.fontFamily, t: o.text }; });
  ok(o.f === 'Huninn', '加入可愛圓體文字');
  ok(await p.evaluate(() => document.fonts.check("400 40px 'Huninn'", '可愛標題')), '粉圓體整套字體已下載');

  // 換字體
  await p.click('#p-ff');
  await p.waitForTimeout(2000);
  const zh = await p.$$eval('#ft-list button', bs => bs.length);
  ok(zh === 11, `中文字體 ${zh} 款`);
  await shot('02-font-sheet');
  await p.click('#ft-list [data-f="LXGW WenKai TC"]');
  await p.waitForTimeout(2500);
  o = await p.evaluate(() => { const o = App.Editor.getCanvas().getActiveObject(); return { f: o.fontFamily, w: o.fontWeight }; });
  ok(o.f === 'LXGW WenKai TC' && [300, 400, 700].includes(Number(o.w)), `換成霞鶩文楷，粗細 ${o.w}`);
  ok((await p.$$eval('#p-fw option', x => x.map(y => y.value))).join() === '300,400,700', '粗細只列出這字體有的');
  await p.click('#ft-tabs [data-g=ja]');
  await p.click('#ft-list [data-f="Dela Gothic One"]');
  await p.waitForTimeout(2500);
  o = await p.evaluate(() => App.Editor.getCanvas().getActiveObject().fontFamily);
  ok(o === '"Dela Gothic One", "PH Heavy TC"', '日系粗體字帶特粗黑體備用');
  await p.click('#ft-tabs [data-g=en]');
  const en = await p.$$eval('#ft-list button', bs => bs.length);
  ok(en === 19, `英文字體 ${en} 款`);
  await p.click('#sheet-font [data-close]');

  // 全部字體都載得到
  const bad = await p.evaluate(async () => {
    const out = [];
    for (const x of App.Fonts.LIST) {
      await App.Fonts.ensure(x.f);
      const t = x.g === 'en' ? 'SALE 123' : '海報優惠';
      await document.fonts.load(`${x.w[0]} 40px "${x.f}"`, t);
      if (!document.fonts.check(`${x.w[0]} 40px "${x.f}"`, t)) out.push(x.f);
    }
    return out;
  });
  ok(bad.length === 0, '34 款字體都能下載使用' + (bad.length ? '：' + bad.join(',') : ''));

  // 素材：每一個都要能放進畫布、能換色
  const r = await p.evaluate(async () => {
    const c = App.Editor.getCanvas(), bad = [], nocolor = [];
    for (const a of App.Assets.ALL) {
      const o = await App.Editor.addAsset(a.id);
      if (!o || !(o.width > 0 || o.height > 0)) { bad.push(a.id); continue; }
      const parts = o.type === 'group' ? o.getObjects() : [o];
      if (!parts.some(x => x.rf || x.rs)) nocolor.push(a.id);
      if (parts.some(x => (x.fill || '').toString().toLowerCase() === '#010203' || (x.stroke || '').toString().toLowerCase() === '#010203')) bad.push(a.id + '(記號色沒換掉)');
      c.remove(o);
    }
    return { n: App.Assets.ALL.length, bad, nocolor };
  });
  ok(r.n >= 330, `素材 ${r.n} 個`);
  ok(r.bad.length === 0, '每個素材都能放進海報' + (r.bad.length ? '：' + r.bad.join(',') : ''));
  ok(r.nocolor.length === 0, '每個素材都能換色' + (r.nocolor.length ? '：' + r.nocolor.join(',') : ''));

  // 素材面板：分類、搜尋、加入、換色、復原
  await p.click('.tools [data-sheet=shape]');
  await p.waitForTimeout(400);
  await shot('03-assets-shapes');
  await p.click('#as-tabs [data-k="as:標籤徽章"]');
  await shot('04-assets-badges');
  await p.fill('#as-q', '咖啡');
  await p.waitForSelector('#as-wait', { state: 'detached', timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(800);
  const found = await p.$$eval('#as-grid button', bs => bs.map(b => b.dataset.id || b.dataset.st));
  ok(found.includes('i-coffee'), '搜尋「咖啡」找到咖啡圖示');
  ok(found.includes('fluent-emoji-flat:hot-beverage'), '搜尋「咖啡」也找到可愛咖啡貼圖');
  ok(found.some(x => /^(noto|fxemoji|flat-color-icons|fluent-emoji-flat):/.test(x || '') && x !== 'fluent-emoji-flat:hot-beverage'), '搜尋「咖啡」有線上 Iconify 結果：' + found.filter(x => /:/.test(x || '')).length + ' 個');
  await p.fill('#as-q', '');
  await p.waitForTimeout(500);
  await p.click('#as-tabs [data-k="as:圖示・餐飲"]');
  await shot('05-assets-icons');
  await p.click('#as-grid [data-id="i-coffee"]');
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => App.Editor.getCanvas().getActiveObject()?.an === '咖啡'), '加入咖啡圖示');
  await p.evaluate(() => { const i = document.querySelector('#p-color'); i.value = '#2a9d8f'; i.dispatchEvent(new Event('input')); });
  ok(await p.evaluate(() => { const o = App.Editor.getCanvas().getActiveObject(); return o.ac === '#2a9d8f' && (o.type === 'group' ? o.getObjects() : [o]).every(x => !x.rs || x.stroke === '#2a9d8f'); }), '素材換色');
  await p.click('.tools [data-sheet=shape]');
  await p.click('#as-tabs [data-k="as:對話框"]');
  await p.click('#as-grid [data-id="b-round"]');
  await p.waitForTimeout(400);
  await p.click('.tools [data-sheet=shape]');
  await p.click('#as-tabs [data-k="as:標籤徽章"]');
  await p.click('#as-grid [data-id="t-burst"]');
  await p.waitForTimeout(400);
  await p.click('.tools [data-sheet=shape]');
  await p.click('#as-tabs [data-k="as:裝飾"]');
  await p.click('#as-grid [data-id="d-sparkles"]');
  await p.waitForTimeout(400);
  await p.click('.tools [data-sheet=layer]');
  const layers = await p.$$eval('#layer-list .layer span', x => x.map(y => y.textContent));
  ok(layers.includes('素材：爆炸徽章') && layers.includes('素材：咖啡'), '圖層顯示素材名稱');
  await p.click('#sheet-layer [data-close]');
  const before = await p.evaluate(() => App.Editor.getCanvas().getObjects().length);
  await p.click('#btn-undo');
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => App.Editor.getCanvas().getObjects().length) === before - 1, '復原');
  await p.click('#btn-redo');
  await p.waitForTimeout(500);
  // 復原後素材還能換色（記號有存進去）
  ok(await p.evaluate(() => App.Editor.getCanvas().getObjects().filter(o => o.kind === 'asset').every(o => (o.type === 'group' ? o.getObjects() : [o]).some(x => x.rf || x.rs))), '復原／重做後素材仍可換色');
  await p.evaluate(() => App.Editor.getCanvas().discardActiveObject().renderAll());
  await shot('06-canvas');

  // 可愛貼圖（Iconify）
  await p.click('.tools [data-sheet=shape]');
  await p.click('#as-tabs [data-k="st:動物"]');
  await p.waitForTimeout(1500);
  const imgsOk = await p.$$eval('#as-grid img', xs => xs.length && xs.slice(0, 8).every(i => i.complete && i.naturalWidth > 0));
  ok(imgsOk, '可愛貼圖預覽圖都有載入');
  await shot('08-stickers');
  await p.click('#as-grid [data-st="fluent-emoji-flat:cat-face"]');
  await p.waitForTimeout(1500);
  ok(await p.evaluate(() => { const o = App.Editor.getCanvas().getActiveObject(); return o && o.kind === 'sticker' && o.an === '貓'; }), '加入貓咪貼圖');
  // 頭像人物（DiceBear）
  await p.click('.tools [data-sheet=shape]');
  await p.click('#as-tabs [data-k="avatar"]');
  await p.click('#as-styles [data-s="notionists"]');
  await p.waitForTimeout(2500);
  ok(await p.$$eval('#as-grid img', xs => xs.length === 16 && xs.slice(0, 4).every(i => i.complete && i.naturalWidth > 0)), '頭像人物 16 個都有載入');
  await shot('09-avatars');
  await p.click('#as-grid [data-av]');
  await p.waitForTimeout(1500);
  ok(await p.evaluate(() => App.Editor.getCanvas().getActiveObject()?.kind === 'sticker'), '加入頭像人物');
  // 每個 DiceBear 風格都能用
  const styleBad = await p.evaluate(async () => {
    const bad = [];
    for (const x of App.Online.AVATAR_STYLES) { try { await App.Online.avatarData(x.s, 'test'); } catch (e) { bad.push(x.s); } }
    return bad;
  });
  ok(styleBad.length === 0, '7 種頭像風格都能下載' + (styleBad.length ? '：' + styleBad.join(',') : ''));
  // 加照片：用程式畫一張測試照片
  const photo = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 800, 600); gr.addColorStop(0, '#2a9d8f'); gr.addColorStop(1, '#e9c46a'); g.fillStyle = gr; g.fillRect(0, 0, 800, 600); g.fillStyle = '#fff'; g.beginPath(); g.arc(400, 300, 120, 0, 7); g.fill(); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; });
  const file = { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo, 'base64') };
  await p.click('.tools [data-sheet=image]');
  await p.setInputFiles('#im-file', file);
  await p.waitForSelector('#im-work:not([hidden])');
  await p.click('#im-put');
  await p.waitForTimeout(800);
  ok(await p.evaluate(() => App.Editor.getCanvas().getActiveObject()?.kind === 'photo'), '加照片（不去背）放進海報');
  await p.click('.tools [data-sheet=image]');
  await p.click('#im-bg');
  await p.waitForTimeout(800);
  ok(await p.evaluate(() => { const o = App.Editor.getCanvas().getObjects()[1]; return o.id === 'bgphoto' && !o.selectable && Math.round(o.getScaledWidth()) >= Math.round(App.Editor.dims().W); }), '照片當整張背景，鋪滿且在最底層');
  await p.click('.tools [data-sheet=layer]');
  ok(!(await p.$$eval('#layer-list .layer span', x => x.map(y => y.textContent).join())).includes('bgphoto'), '圖層清單不列出背景照片');
  await p.click('#sheet-layer [data-close]');
  await p.evaluate(() => App.Editor.getCanvas().discardActiveObject().renderAll());
  await shot('10-bgphoto');
  await p.click('.tools [data-sheet=bg]');
  ok(await p.isVisible('#bg-photo-del'), '背景面板出現「拿掉背景照片」');
  await shot('11-bg-sheet');
  // 透明背景
  await p.click('#bg-clear');
  await p.waitForTimeout(400);
  ok(await p.evaluate(() => App.Editor.isTransparent() && !App.Editor.hasBgImage()), '背景改成透明（背景照片一起拿掉）');
  ok(await p.evaluate(() => document.querySelector('#canvasWrap').classList.contains('see-through')), '畫布顯示透明格子');
  await shot('12-transparent');
  const alpha = async fmt => p.evaluate(async fmt => {
    const r = await App.Exporter.make(fmt, 72);
    const bmp = await createImageBitmap(r.blob);
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    return Array.from(g.getImageData(2, 2, 1, 1).data);
  }, fmt);
  const pngPx = await alpha('png');
  ok(pngPx[3] === 0, `PNG 角落是透明的（alpha=${pngPx[3]}）`);
  const jpgPx = await alpha('jpg');
  ok(jpgPx[0] > 245 && jpgPx[1] > 245 && jpgPx[2] > 245, `JPG 透明處變白底（${jpgPx.slice(0, 3)}）`);
  await p.click('#sheet-bg [data-close]');
  await p.click('#btn-export');
  ok(await p.$eval('#ex-fmt .on', b => b.dataset.f) === 'png', '透明背景時匯出自動選 PNG');
  ok((await p.textContent('#ex-info')).includes('透明'), '匯出說明提到透明');
  await p.click('#sheet-export [data-close]');
  await p.click('#btn-undo');
  await p.waitForTimeout(500);
  await p.click('#btn-redo');
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => App.Editor.isTransparent()), '復原／重做後透明背景還在');

  // 存檔後重開
  await p.click('#btn-home');
  await p.waitForTimeout(800);
  await p.click('.draft');
  await p.waitForTimeout(3000);
  const re = await p.evaluate(() => App.Editor.getCanvas().getObjects().map(o => o.kind === 'asset' ? 'asset' : o.type));
  console.log('重開物件', JSON.stringify(re));
  ok(re.filter(x => x === 'asset').length === 4 && re.includes('i-text') && re.filter(x => x === 'image').length >= 3, '草稿重開，素材、貼圖、照片和文字都在');
  ok(await p.evaluate(() => App.Editor.isTransparent()), '草稿重開後還是透明背景');
  ok(await p.evaluate(() => document.fonts.check('400 40px "Dela Gothic One"', '可愛標題')), '重開後自動載入用到的字體');

  // 匯出
  await p.click('#btn-export');
  await p.click('#ex-fmt [data-f=png]');
  await p.click('#ex-go');
  await p.waitForSelector('#ex-result:not([hidden])', { timeout: 30000 });
  ok(/\.png/.test(await p.textContent('#ex-name')), '匯出 PNG：' + (await p.textContent('#ex-name')));
  if (shots) {
    const data = await p.evaluate(async () => {
      const blob = App.ex.last.blob; const buf = await blob.arrayBuffer();
      let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s);
    });
    fs.writeFileSync(`${shots}/07-export.png`, Buffer.from(data, 'base64'));
  }
  // 範本
  await p.click('#sheet-export [data-close]');
  await p.click('#btn-home');
  await p.waitForTimeout(800);
  await p.click('#btn-tpl');
  ok(await p.isVisible('#v-tpl'), '打開範本頁');
  const tabs = await p.$$eval('#tpl-tabs button', bs => bs.map(b => b.textContent));
  ok(tabs.join(',') === '餐飲30,電商商品30,活動30,名片15', '範本分類與數量：' + tabs.join(','));
  await p.waitForTimeout(1500);
  ok(await p.$$eval('#tpl-grid img', xs => xs.length === 30 && xs.slice(0, 6).every(i => i.complete && i.naturalWidth > 0)), '餐飲範本縮圖有載入');
  await shot('20-templates');
  await p.click('#tpl-grid [data-id="food-01"]');
  await p.waitForFunction(() => App.Editor.getCanvas().getObjects().length > 8, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  const tinfo = await p.evaluate(() => {
    const os = App.Editor.getCanvas().getObjects();
    const items = App.Templates.find('food-01').build().items;
    return { n: os.length - 1, want: items.length, kinds: os.map(o => o.kind), name: App.Editor.getName(), hist: App.Editor.canUndo() };
  });
  ok(tinfo.n === tinfo.want, `範本物件都有放進去（${tinfo.n}/${tinfo.want}）`);
  ok(tinfo.kinds.includes('sticker') && tinfo.kinds.includes('asset') && tinfo.kinds.includes('text'), '範本有文字、素材、貼圖');
  ok(tinfo.name === '招牌牛肉堡' && !tinfo.hist, '範本名稱正確、沒有多餘的復原紀錄');
  ok(await p.evaluate(() => document.fonts.check('400 40px "Dela Gothic One"', '招牌牛肉堡')), '範本用到的字體已載入');
  await shot('21-template-editor');
  // 換照片：選商品貼圖 → 換照片 → 不去背直接換
  const before2 = await p.evaluate(() => { const c = App.Editor.getCanvas(); const o = c.getObjects().find(o => o.kind === 'sticker'); App.Editor.select(o); const r = o.getCenterPoint(); return { x: r.x, y: r.y, i: c.getObjects().indexOf(o) }; });
  ok(await p.isVisible('#p-swap'), '選貼圖時出現「換照片」');
  ok(await p.$$eval('#props .btns button:not([hidden])', bs => bs.every(b => getComputedStyle(b).color !== 'rgb(255, 255, 255)')), '下方功能列按鈕都是正常顏色（沒有反白）');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('#p-swap')]);
  ok(!!chooser, '按「換照片」直接打開手機相簿');
  await chooser.setFiles(file);
  await p.waitForTimeout(1200);
  const after2 = await p.evaluate(() => { const c = App.Editor.getCanvas(); const o = c.getActiveObject(); const r = o.getCenterPoint(); return { k: o.kind, x: r.x, y: r.y, i: c.getObjects().indexOf(o) }; });
  ok(after2.k === 'photo' && Math.abs(after2.x - before2.x) < 1 && Math.abs(after2.y - before2.y) < 1 && after2.i === before2.i, '換成照片，位置和圖層不變');
  // 名片：含出血
  await p.click('#btn-home');
  await p.waitForTimeout(800);
  await p.click('#btn-tpl');
  await p.click('#tpl-tabs [data-c="card"]');
  ok(await p.$$eval('#tpl-grid button', bs => bs.length) === 15, '名片範本 15 款');
  await p.click('#tpl-grid [data-id="card-01"]');
  await p.waitForFunction(() => App.Editor.getCanvas().getObjects().length > 8, null, { timeout: 30000 });
  await p.waitForTimeout(1000);
  ok(await p.evaluate(() => { const d = App.Editor.getDoc(); return d.w === 90 && d.h === 54 && d.bleed === 3; }), '名片 90×54mm、出血 3mm');
  // 左邊色塊延伸到出血
  ok(await p.evaluate(() => { const o = App.Editor.getCanvas().getObjects().find(o => o.kind === 'rect'); return o.getBoundingRect(true).left <= 0.5; }), '貼邊色塊延伸到出血');
  await shot('22-card');
  // ---------- 進階範本 ----------
  await p.click('#btn-home');
  await p.waitForTimeout(800);
  await p.click('#btn-tpl');
  await p.click('#tpl-level [data-l="pro"]');
  const ptabs = await p.$$eval('#tpl-tabs button', bs => bs.map(b => b.textContent));
  ok(ptabs.join(',') === '餐飲30,電商30,活動30,名片15', '進階範本分類與數量：' + ptabs.join(','));
  await p.click('#tpl-tabs [data-c="food"]');
  await p.waitForTimeout(1200);
  ok(await p.$$eval('#tpl-grid button', bs => bs.length === 30 && bs.every(b => b.querySelector('.pro-badge') && b.querySelector('.pro-badge').textContent === '進階')), '進階範本卡片有「進階」標籤');
  ok(await p.$$eval('#tpl-grid img', xs => xs.every(i => i.complete && i.naturalWidth > 0)), '進階範本縮圖有載入');
  await shot('30-pro-list');
  await p.click('#tpl-grid [data-id="pro-food-01"]');
  await p.waitForFunction(() => App.Editor.getDoc() && App.Editor.getDoc().pro && App.Editor.getCanvas().getObjects().length > 10, null, { timeout: 30000 });
  await p.waitForFunction(() => App.Editor.placeholders().length === 0, null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(800);
  const pf = await p.evaluate(() => {
    const d = App.Editor.getDoc(), c = App.Editor.getCanvas(), os = c.getObjects();
    const ph = os.find(o => o.kind === 'photo' && o.lid);
    return { w: d.w, h: d.h, size: d.pro.size, texts: os.filter(App.Editor.isText).map(o => o.text), ph: ph && ph.ph, credit: ph && ph.credit, tool: !document.querySelector('#tool-pro').hidden, qr: os.some(o => o.kind === 'qr') };
  });
  ok(pf.w === 1080 && pf.h === 1350 && pf.size === 'ig45', '進階範本預設 IG 1080×1350');
  ok(pf.texts.includes('芒果綿綿冰') && pf.texts.includes('$129'), '範例文字是真的繁中內容');
  ok(pf.tool, '進階範本會出現「版型」工具');
  ok(pf.ph === false && /Pixabay|Unsplash/.test(pf.credit || ''), '圖庫有金鑰時自動配照片，並記下出處：' + pf.credit);
  ok(pf.qr, '有 QR Code');
  await shot('31-pro-editor');
  // 換一張
  const nx = await p.evaluate(async () => {
    const c = App.Editor.getCanvas(); const o = c.getObjects().find(o => o.kind === 'photo' && o.lid);
    App.Editor.select(o);
    return { src: o.getSrc(), ki: o.ki, i: c.getObjects().indexOf(o), w: o.getScaledWidth(), h: o.getScaledHeight() };
  });
  ok(await p.isVisible('#p-next') && await p.isVisible('#p-stock'), '選照片時有「換一張」「圖庫找圖」');
  ok(await p.isVisible('#p-credit') && /照片來源/.test(await p.textContent('#p-credit')), '屬性列顯示照片出處（不放在海報上）');
  await p.click('#p-next');
  await p.waitForTimeout(1200);
  const nx2 = await p.evaluate(() => { const c = App.Editor.getCanvas(); const o = c.getActiveObject(); return { src: o.getSrc(), ki: o.ki, i: c.getObjects().indexOf(o), w: o.getScaledWidth(), h: o.getScaledHeight(), lid: o.lid }; });
  ok(nx2.src !== nx.src && nx2.ki === nx.ki + 1 && nx2.i === nx.i && nx2.lid, '換一張：同關鍵字換下一張，圖層不變');
  ok(Math.abs(nx2.w - nx.w) < 1 && Math.abs(nx2.h - nx.h) < 1, '換一張後照片仍填滿同一個相框');
  ok(apiCalls.some(c => c.startsWith('/api/unsplash-download')), 'Unsplash 照片使用時有通知下載（官方規定）');
  // 配色
  await p.click('#tool-pro');
  ok(await p.$$eval('#pro-pals button', bs => bs.length) >= 3, '每款至少 3 組配色');
  ok(await p.$$eval('#pro-sizes button', bs => bs.map(b => b.dataset.k).join()) === 'ig45,story,fb,a4', '可換 IG／限動／FB／A4');
  await p.click('#pro-pals [data-i="1"]');
  await p.waitForTimeout(500);
  const pc = await p.evaluate(() => {
    const t = App.Pro.find('pro-food-01'), pal = t.palettes[1], c = App.Editor.getCanvas(), os = c.getObjects();
    const title = os.find(o => o.text === '芒果綿綿冰');
    return { bg: os[0].fill === pal.bg, title: title.fill === pal.primary, n: os.filter(o => o.ct && pal[o.ct] && typeof o.fill === 'string' && o.fill !== pal[o.ct] && o.kind !== 'asset' && o.type !== 'image' && !o.fade).length };
  });
  ok(pc.bg && pc.title && pc.n === 0, '一鍵換配色：背景、標題、色塊都換了');
  await p.fill('#pro-main', '#2a9d8f');
  await p.click('#pro-main-go');
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => { const d = App.Editor.getDoc(); return d.pro.custom && d.pro.custom.primary === '#2a9d8f'; }), '用主色自動配色（The Color API）');
  // 先改標題，再換尺寸：改過的文字和照片要保留
  await p.evaluate(() => { const c = App.Editor.getCanvas(); App.Editor.select(c.getObjects().find(o => o.text === '芒果綿綿冰')); App.Editor.setText({ text: '草莓綿綿冰' }); });
  const keepSrc = await p.evaluate(() => App.Editor.getCanvas().getObjects().find(o => o.kind === 'photo' && o.lid).getSrc());
  for (const [k, w, h] of [['story', 1080, 1920], ['fb', 1200, 630], ['a4', 210, 297], ['ig45', 1080, 1350]]) {
    await p.click(`#pro-sizes [data-k="${k}"]`);
    await p.waitForFunction(k => App.Editor.getDoc().pro.size === k, k, { timeout: 20000 });
    await p.waitForTimeout(700);
    const r = await p.evaluate(() => {
      const c = App.Editor.getCanvas(), os = c.getObjects(), d = App.Editor.dims();
      const out = os.filter(o => o.id !== 'bg' && o.kind !== 'rect' && o.kind !== 'photo').filter(o => { const b = o.getBoundingRect(true, true); return b.left < -2 || b.top < -2 || b.left + b.width > d.W + 2 || b.top + b.height > d.H + 2; }).map(o => o.text || o.kind);
      return { w: App.Editor.getDoc().w, h: App.Editor.getDoc().h, t: os.some(o => o.text === '草莓綿綿冰'), src: (os.find(o => o.kind === 'photo' && o.lid) || {}).getSrc?.(), out, pal: App.Editor.getDoc().pro.custom && os[0].fill === App.Editor.getDoc().pro.custom.bg };
    });
    ok(r.w === w && r.h === h && r.t && r.src === keepSrc && r.pal, `換成 ${k}（${w}×${h}）：保留改過的文字、照片、配色`);
    ok(r.out.length === 0, `${k} 版面沒有東西超出畫面` + (r.out.length ? '：' + r.out.join('、') : ''));
    await shot('32-pro-' + k);
  }
  await p.click('#sheet-pro [data-close]');
  // 匯出 PNG 2 倍
  await p.click('#btn-export');
  ok(await p.isVisible('#ex-scale-box'), 'IG 尺寸可選匯出倍率');
  await p.click('#ex-fmt [data-f=png]');
  await p.click('#ex-scale [data-s="2"]');
  await p.click('#ex-go');
  await p.waitForSelector('#ex-result:not([hidden])', { timeout: 30000 });
  const e2 = await p.evaluate(() => ({ w: App.ex.last.outW, h: App.ex.last.outH, name: App.ex.last.name }));
  ok(e2.w === 2160 && e2.h === 2700 && /@2x\.png$/.test(e2.name), 'PNG 2 倍：2160×2700 ' + e2.name);
  if (shots) fs.writeFileSync(`${shots}/33-pro-export.png`, Buffer.from(await p.evaluate(async () => { const u = new Uint8Array(await App.ex.last.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }), 'base64'));
  await p.click('#sheet-export [data-close]');
  // 圖庫面板：搜尋 → 選一張換掉選取的照片
  await p.evaluate(() => { const c = App.Editor.getCanvas(); App.Editor.select(c.getObjects().find(o => o.kind === 'photo' && o.lid)); });
  await p.click('#p-stock');
  ok(await p.isVisible('#sheet-stock') && (await p.textContent('#sheet-stock h3')) === '從照片庫換照片', '打開照片庫換照片');
  await p.fill('#sk-q', '咖啡');
  await p.click('#sk-form button');
  await p.waitForSelector('#sk-grid button', { timeout: 10000 });
  ok(await p.$$eval('#sk-grid button', bs => bs.length === 24 && /Pixabay・攝影師0/.test(bs[0].textContent)), '圖庫結果每張都有來源與作者');
  ok(/coffee/.test(await p.textContent('#sk-note')), '中文關鍵字自動翻成英文搜尋');
  await p.click('#sk-grid button[data-i="3"]');
  ok(await p.isVisible('#sk-foot') && (await p.textContent('#sk-put')) === '換上這張' && await p.isHidden('#sk-bg'), '選好照片後出現「換上這張／去背」');
  await p.click('#sk-put');
  await p.waitForTimeout(1000);
  ok(await p.evaluate(() => { const o = App.Editor.getCanvas().getActiveObject(); return !!(o && o.lid && o.credit === 'Unsplash・測試作者3'); }), '從圖庫選的照片放進相框、記下出處');
  // 照片庫：工具列入口 → 分類 → 細項 → 照片 → 放進海報／當背景／去背
  await p.evaluate(() => App.Editor.getCanvas().discardActiveObject());
  await p.click('#tool-lib');
  ok(await p.isVisible('#sheet-stock') && (await p.textContent('#sheet-stock h3')) === '照片庫', '工具列「照片庫」打開照片庫');
  ok(await p.$$eval('#sk-cats button', bs => bs.length === 9 && ['人物', '動物', '食物', '風景'].every(n => bs.some(b => b.textContent.includes(n)))), '照片庫有 9 大分類（人物、動物、食物、風景…）');
  await p.click('#sk-cats [data-c="animals"]');
  ok(await p.$$eval('#sk-subs button', bs => bs.length > 8 && bs.some(b => b.textContent.includes('貓')) && bs.some(b => b.textContent.includes('狗'))), '動物分類有細項（貓、狗…）');
  const nCalls = apiCalls.length;
  const catIdx = await p.$$eval('#sk-subs button', bs => bs.find(b => b.textContent.includes('貓')).dataset.s);
  await p.click(`#sk-subs [data-s="${catIdx}"]`);
  await p.waitForSelector('#sk-grid button[data-i]', { timeout: 10000 });
  ok(apiCalls.slice(nCalls).some(c => c.startsWith('/api/search') && /q=cat&/.test(c) && /cat=animals/.test(c)), '點「貓」會用 cat＋動物分類搜尋');
  ok(/動物／貓/.test(await p.textContent('#sk-crumb')) && await p.isHidden('#sk-subs') && await p.isVisible('#sk-back'), '顯示目前分類，可以回分類');
  ok(await p.isHidden('#sk-foot'), '還沒選照片時不顯示放進按鈕');
  await p.click('#sk-grid button[data-i="1"]');
  ok(await p.isVisible('#sk-foot') && (await p.textContent('#sk-put')) === '放進海報' && await p.isVisible('#sk-bg'), '選照片後可以放進海報、當背景、去背');
  const nObj = await p.evaluate(() => App.Editor.getCanvas().getObjects().length);
  await p.click('#sk-put'); await p.waitForTimeout(1000);
  ok(await p.evaluate(n => { const c = App.Editor.getCanvas(); const o = c.getActiveObject(); return c.getObjects().length === n + 1 && o && o.type === 'image' && o.credit === 'Unsplash・測試作者1'; }, nObj), '照片庫的照片放進海報、記下出處');
  await p.click('#tool-lib');
  ok(await p.isVisible('#sk-grid button[data-i]'), '再打開照片庫會保留剛剛的結果');
  await p.click('#sk-back');
  ok(await p.isVisible('#sk-subs') && await p.$eval('#sk-cats [data-c="animals"]', b => b.classList.contains('on')), '回分類');
  await p.click('#sk-cats [data-c="food"]');
  await p.fill('#sk-q', '柴犬'); await p.click('#sk-form button');
  await p.waitForSelector('#sk-grid button[data-i]', { timeout: 10000 });
  ok(/搜尋：柴犬/.test(await p.textContent('#sk-crumb')) && !apiCalls[apiCalls.length - 1].includes('cat='), '照片庫保有關鍵字搜尋');
  await p.click('#sk-grid button[data-i="2"]');
  await p.click('#sk-bg'); await p.waitForTimeout(1000);
  ok(await p.evaluate(() => App.Editor.hasBgImage()), '照片庫的照片可以當整張背景');
  await p.click('#tool-lib');
  await p.click('#sk-grid button[data-i="0"]');
  await p.click('#sk-cut');
  await p.waitForSelector('#sheet-photo:not([hidden]) #ph-work:not([hidden])', { timeout: 10000 });
  ok(await p.isVisible('#ph-foot'), '「去背再放」把照片送進去背面板');
  await p.click('#sheet-photo [data-close]');
  // 相框照片：從相簿換照片 → 框不動 → 拖曳移動照片、放大
  await p.evaluate(async () => { await App.Editor.fromPro('pro-shop-05', 'ig45'); });
  await p.waitForTimeout(800);
  const fr0 = await p.evaluate(() => { const c = App.Editor.getCanvas(); const o = c.getObjects().find(o => o.kind === 'photo' && o.lid && o.clipPath); App.Editor.select(o); const r = o.getCenterPoint(); return { lid: o.lid, x: r.x, y: r.y, w: o.getScaledWidth(), h: o.getScaledHeight(), clip: o.clipPath.type }; });
  const [ch2] = await Promise.all([p.waitForEvent('filechooser'), p.click('#p-swap')]);
  await ch2.setFiles(file);
  await p.waitForSelector('#p-crop-row:not([hidden])', { timeout: 5000 });
  const fr1 = await p.evaluate(() => { const o = App.Editor.getCanvas().getActiveObject(); const r = o.getCenterPoint(); return { lid: o.lid, x: r.x, y: r.y, w: o.getScaledWidth(), h: o.getScaledHeight(), clip: o.clipPath && o.clipPath.type, cx: o.cropX, cy: o.cropY, crop: App.Editor.isCropping() }; });
  ok(fr1.lid === fr0.lid && Math.abs(fr1.x - fr0.x) < 1 && Math.abs(fr1.w - fr0.w) < 1 && Math.abs(fr1.h - fr0.h) < 1 && fr1.clip === fr0.clip && fr1.crop, '換照片後相框位置、大小、形狀不變，直接進入移動照片');
  await p.$eval('#p-zoom', el => { el.value = 200; el.dispatchEvent(new Event('input', { bubbles: true })); });
  const box = await p.$eval('#cv', c => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top }; });
  const z = await p.evaluate(() => App.Editor.getZoom());
  const sx = box.x + fr0.x * z, sy = box.y + fr0.y * z;
  await p.mouse.move(sx, sy); await p.mouse.down(); await p.mouse.move(sx + 30, sy + 20, { steps: 5 }); await p.mouse.up();
  const fr2 = await p.evaluate(() => { const o = App.Editor.getCanvas().getActiveObject(); const r = o.getCenterPoint(); return { x: r.x, y: r.y, w: o.getScaledWidth(), cx: o.cropX, cy: o.cropY, zoom: App.Editor.cropZoom() }; });
  ok(Math.abs(fr2.x - fr0.x) < 1 && Math.abs(fr2.y - fr0.y) < 1 && Math.abs(fr2.w - fr0.w) < 1, '拖曳時相框不動');
  ok(Math.abs(fr2.zoom - 2) < 0.01 && (fr2.cx !== fr1.cx || fr2.cy !== fr1.cy), '照片放大 2 倍並跟著手指移動');
  await p.evaluate(() => App.Editor.getCanvas().discardActiveObject());
  await p.waitForTimeout(200);
  ok(await p.isHidden('#p-crop-row') && !(await p.evaluate(() => App.Editor.isCropping())), '點別處就離開調整');
  ok(await p.evaluate(() => App.Editor.getCanvas().getObjects().every(o => !o.lockMovementX)), '離開後沒有殘留鎖定');
  // 沒先選取，直接按住相框照片拖曳：框不動、照片跟著移動
  await p.mouse.move(sx, sy); await p.mouse.down(); await p.mouse.move(sx - 40, sy - 25, { steps: 6 }); await p.mouse.up();
  const fr3 = await p.evaluate(() => { const o = App.Editor.getCanvas().getActiveObject(); const r = o.getCenterPoint(); return { x: r.x, y: r.y, cx: o.cropX, cy: o.cropY, crop: App.Editor.isCropping() }; });
  ok(fr3.crop && Math.abs(fr3.x - fr0.x) < 1 && Math.abs(fr3.y - fr0.y) < 1 && (fr3.cx !== fr2.cx || fr3.cy !== fr2.cy), '直接按住照片拖曳就能移動裁切位置，相框不動');
  ok(await p.isVisible('#p-crop-row'), '選到相框照片就出現放大拉桿');
  ok((await p.textContent('#btn-export')) === '下載' && (await p.textContent('#btn-undo')).includes('復原') && (await p.textContent('#btn-redo')).includes('重做'), '上方按鈕：復原、重做、下載');
  // QR Code、Logo、雙面名片、名片 PDF 裁切線
  await p.click('#btn-home'); await p.waitForTimeout(800);
  await p.click('#btn-tpl'); await p.click('#tpl-level [data-l="pro"]'); await p.click('#tpl-tabs [data-c="card"]');
  await p.click('#tpl-grid [data-id="pro-card-08"]');
  await p.waitForFunction(() => App.Editor.getDoc() && App.Editor.getDoc().pro && App.Editor.getDoc().pro.side === 'front' && App.Editor.getCanvas().getObjects().length > 2, null, { timeout: 30000 });
  await p.waitForTimeout(800);
  const drafts = await p.evaluate(async () => (await App.Store.list()).map(d => d.name));
  ok(drafts.includes('雙面名片・正面') && drafts.includes('雙面名片・背面'), '雙面名片：正面、背面各存一份');
  const logo = await p.evaluate(() => { const o = App.Editor.getCanvas().getObjects().find(o => o.kind === 'logo'); App.Editor.select(o); return !!o; });
  ok(logo && (await p.textContent('#p-swap')) === '上傳 Logo', '名片有 Logo 位置，可「上傳 Logo」');
  await shot('34-pro-card');
  await p.click('#btn-export');
  await p.click('#ex-fmt [data-f=pdf]');
  ok(await p.isVisible('#ex-marks-row'), '名片 PDF 可加裁切線');
  await p.click('#ex-go');
  await p.waitForSelector('#ex-result:not([hidden])', { timeout: 30000 });
  const pdf = await p.evaluate(async () => { const t = await App.ex.last.blob.text(); const m = t.match(/MediaBox \[([^\]]+)\]/); return { marks: App.ex.last.marks, box: m && m[1] }; });
  const bx = pdf.box ? pdf.box.trim().split(/\s+/).map(Number) : [];
  ok(pdf.marks && Math.abs(bx[2] / 72 * 25.4 - 112) < 0.5 && Math.abs(bx[3] / 72 * 25.4 - 76) < 0.5, `名片 PDF：含出血 96×60mm＋裁切線留白，頁面 ${(bx[2] / 72 * 25.4).toFixed(1)}×${(bx[3] / 72 * 25.4).toFixed(1)}mm`);
  await p.click('#sheet-export [data-close]');
  await p.click('#btn-home'); await p.waitForTimeout(800);
  await p.click('#btn-tpl'); await p.click('#tpl-level [data-l="pro"]'); await p.click('#tpl-tabs [data-c="event"]');
  await p.click('#tpl-grid [data-id="pro-event-01"]');
  await p.waitForFunction(() => App.Editor.getDoc() && App.Editor.getDoc().pro && App.Editor.getCanvas().getObjects().some(o => o.kind === 'qr'), null, { timeout: 30000 });
  await p.waitForTimeout(1500); // 等範本載完（載完會取消選取）
  await p.evaluate(() => App.Editor.select(App.Editor.getCanvas().getObjects().find(o => o.kind === 'qr')));
  ok(await p.isVisible('#p-qr-row') && !(await p.isVisible('#p-swap')), '選 QR Code 時可以改連結');
  await p.fill('#p-qr', 'https://example.com/signup');
  await p.click('#p-qr-ok');
  await p.waitForTimeout(400);
  ok(await p.evaluate(() => App.Editor.getCanvas().getActiveObject().qr === 'https://example.com/signup'), 'QR Code 連結已更新');
  // 手機按鈕至少 44px
  const small = await p.$$eval('.tools button:not([hidden]), #props .prow.btns button:not([hidden]), #btn-undo, #btn-export', bs => bs.filter(b => b.offsetParent && b.getBoundingClientRect().height < 44).map(b => b.textContent.trim()));
  ok(small.length === 0, '手機按鈕高度都至少 44px' + (small.length ? '：' + small.join('、') : ''));
  await shot('35-pro-event');

  ok(errs.length === 0, '沒有錯誤訊息' + (errs.length ? '：' + errs.join(' | ') : ''));
  console.log(`\n${pass} 通過，${fail} 失敗`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
