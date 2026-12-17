// 把分類裡的 Fluent Emoji Flat（MIT）貼圖下載下來，放進 src/data/stickers.json，
// 這樣分類貼圖不用連到 Iconify 也能顯示（手機網路擋掉外部網站時也沒問題）。
// 用法：node tools/build-stickers.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/js/online.js', import.meta.url), 'utf8');
const Online = new Function(src + '\nreturn Online;')();
const names = [...new Set(Online.STICKERS.flatMap(([, m]) => Object.keys(m)))];
const out = {};
for (let i = 0; i < names.length; i += 60) {
  const part = names.slice(i, i + 60);
  const r = await fetch(`https://api.iconify.design/fluent-emoji-flat.json?icons=${part.join(',')}`);
  const j = await r.json();
  for (const n of part) {
    const ic = j.icons[n];
    if (ic) { out[n] = [ic.width || j.width || 16, ic.height || j.height || 16, ic.body]; continue; }
    // 別名（例如左右翻轉的手勢）：直接拿處理好的 SVG
    const svg = await (await fetch(`https://api.iconify.design/fluent-emoji-flat/${n}.svg`)).text();
    const m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"[^>]*>([\s\S]*)<\/svg>/);
    if (!m) throw new Error('找不到 ' + n);
    out[n] = [+m[1], +m[2], m[3]];
  }
}
writeFileSync(new URL('../src/data/stickers.json', import.meta.url), JSON.stringify({ license: 'Fluent Emoji Flat, Microsoft, MIT', icons: out }));
console.log(names.length, 'stickers');
