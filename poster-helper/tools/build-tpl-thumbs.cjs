// 產生範本縮圖 src/tpl/<id>.jpg：node tools/build-tpl-thumbs.cjs <網址> [libs 資料夾] [只做這些 id，逗號分隔]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [base = 'http://localhost:4192/', libs, only] = process.argv.slice(2);
const out = path.join(__dirname, '../src/tpl');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ serviceWorkers: 'block', viewport: { width: 800, height: 1000 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('pageerror', e.message));
  if (libs) {
    await p.route('https://cdn.jsdelivr.net/**', r => {
      const u = r.request().url();
      const f = u.includes('fabric') ? `${libs}/fabric-5.3.0/package/dist/fabric.min.js` : u.includes('jspdf') ? `${libs}/jspdf-2.5.1/package/dist/jspdf.umd.min.js` : u.includes('qrcode-generator') ? `${libs}/qrcode-generator-1.4.4/package/qrcode.js` : null;
      return f ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.fulfill({ body: '', contentType: 'application/javascript' });
    });
  }
  await p.goto(base, { waitUntil: 'networkidle' });
  // 只做進階：pro；只做初階：basic；或逗號分隔的 id
  const all = await p.evaluate(() => [...App.Templates.LIST.map(t => t.id), ...App.Pro.LIST.map(t => t.id)]);
  const ids = only === 'pro' ? all.filter(i => i.startsWith('pro-')) : only === 'basic' ? all.filter(i => !i.startsWith('pro-')) : only ? only.split(',') : all;
  for (const id of ids) {
    const url = await p.evaluate(async id => {
      App.show('editor');
      await new Promise(r => setTimeout(r, 50));
      if (id.startsWith('pro-')) await App.Editor.fromPro(id); else await App.Editor.fromTemplate(id);
      await document.fonts.ready;
      await new Promise(r => setTimeout(r, 400));
      App.Editor.getCanvas().renderAll();
      const w = (App.Templates.find(id) || App.Pro.find(id)).cat === 'card' ? 480 : 400;
      return App.Editor.previewURL(w);
    }, id);
    fs.writeFileSync(path.join(out, id + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
    process.stdout.write(id + ' ');
  }
  console.log('\ndone', ids.length);
  await b.close();
})();
