// 海報小幫手自動測試：node tests/e2e.cjs <網址> [libs 資料夾（本機沒有 CDN 時用）] [截圖資料夾]
const { chromium } = require('playwright');
const [base = 'http://localhost:4192/', libs, shots] = process.argv.slice(2);
const fs = require('fs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/onnx|ort/.test(m.text())) errs.push(m.text()); });
  if (libs) {
    await p.route('https://cdn.jsdelivr.net/**', r => {
      const u = r.request().url();
      const f = u.includes('fabric') ? `${libs}/fabric-5.3.0/package/dist/fabric.min.js` : u.includes('jspdf') ? `${libs}/jspdf-2.5.1/package/dist/jspdf.umd.min.js` : null;
      return f ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.fulfill({ body: '', contentType: 'application/javascript' });
    });
  }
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
  await p.click('#as-tabs [data-g="標籤徽章"]');
  await shot('04-assets-badges');
  await p.fill('#as-q', '咖啡');
  const found = await p.$$eval('#as-grid button', bs => bs.map(b => b.dataset.id));
  ok(found.includes('i-coffee'), '搜尋「咖啡」找到咖啡圖示');
  await p.fill('#as-q', '');
  await p.click('#as-tabs [data-g="圖示・餐飲"]');
  await shot('05-assets-icons');
  await p.click('#as-grid [data-id="i-coffee"]');
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => App.Editor.getCanvas().getActiveObject()?.an === '咖啡'), '加入咖啡圖示');
  await p.evaluate(() => { const i = document.querySelector('#p-color'); i.value = '#2a9d8f'; i.dispatchEvent(new Event('input')); });
  ok(await p.evaluate(() => { const o = App.Editor.getCanvas().getActiveObject(); return o.ac === '#2a9d8f' && (o.type === 'group' ? o.getObjects() : [o]).every(x => !x.rs || x.stroke === '#2a9d8f'); }), '素材換色');
  await p.click('.tools [data-sheet=shape]');
  await p.click('#as-tabs [data-g="對話框"]');
  await p.click('#as-grid [data-id="b-round"]');
  await p.waitForTimeout(400);
  await p.click('.tools [data-sheet=shape]');
  await p.click('#as-tabs [data-g="標籤徽章"]');
  await p.click('#as-grid [data-id="t-burst"]');
  await p.waitForTimeout(400);
  await p.click('.tools [data-sheet=shape]');
  await p.click('#as-tabs [data-g="裝飾"]');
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

  // 存檔後重開
  await p.click('#btn-home');
  await p.waitForTimeout(800);
  await p.click('.draft');
  await p.waitForTimeout(3000);
  const re = await p.evaluate(() => App.Editor.getCanvas().getObjects().map(o => o.kind === 'asset' ? 'asset' : o.type));
  console.log('重開物件', JSON.stringify(re));
  ok(re.filter(x => x === 'asset').length === 4 && re.includes('i-text'), '草稿重開，素材和文字都在');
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
  ok(errs.length === 0, '沒有錯誤訊息' + (errs.length ? '：' + errs.join(' | ') : ''));
  console.log(`\n${pass} 通過，${fail} 失敗`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
