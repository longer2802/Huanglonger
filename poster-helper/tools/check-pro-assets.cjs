// 檢查進階範本用到的貼圖、預設圖、圖示名稱都存在：node tools/check-pro-assets.cjs
const fs = require('fs');
const st = require('../src/data/stickers.json').icons;
const ic = fs.readFileSync(__dirname + '/../src/js/icons.js', 'utf8');
const as = fs.readFileSync(__dirname + '/../src/js/assets.js', 'utf8');
let bad = 0;
for (const f of ['pro.js', 'pro-food.js', 'pro-shop.js', 'pro-event.js', 'pro-card.js']) {
  const p = __dirname + '/../src/js/' + f; if (!fs.existsSync(p)) continue;
  const s = fs.readFileSync(p, 'utf8');
  const names = [...s.matchAll(/S\('\w+', '([a-z0-9-]+)'/g)].map(m => m[1]).concat([...s.matchAll(/P\('\w+',[^']*'[^']*', '([a-z0-9-]+)'/g)].map(m => m[1]));
  const ids = [...s.matchAll(/I\('\w+', '([a-z0-9-]+)'/g)].map(m => m[1]).concat([...s.matchAll(/'(i-[a-z0-9-]+)'/g)].map(m => m[1])); // row() 的圖示也要查
  const b = [...new Set(names)].filter(n => !st[n]).concat([...new Set(ids)].filter(id => (id.startsWith('i-') ? !ic.includes('["' + id.slice(2) + '"') : !as.includes("['" + id + "'"))));
  if (b.length) { bad += b.length; console.log(f, '找不到：', b.join(', ')); }
}
console.log(bad ? `${bad} 個名稱有問題` : '素材名稱都正確');
process.exit(bad ? 1 : 0);
