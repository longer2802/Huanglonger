// 檢查進階範本每段文字，在它用的字體裡有沒有缺字：node tools/check-glyphs.cjs
// 做法：向 Google Fonts 拿字體 CSS，每個字都要落在某個 @font-face 的 unicode-range 裡（CJK 字體依實際有的字切檔）。
const fs = require('fs');
global.window = {};
const Pro = new Function(fs.readFileSync(__dirname + '/../src/js/pro.js', 'utf8') + ';return Pro;')();
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const ranges = {};
async function rangesOf(fam, w) {
  const k = fam + w;
  if (ranges[k]) return ranges[k];
  const u = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fam).replace(/%20/g, '+')}:wght@${w}&display=swap`;
  const css = await (await fetch(u, { headers: { 'User-Agent': UA } })).text();
  const out = [];
  for (const m of css.matchAll(/unicode-range:\s*([^;]+);/g)) for (const part of m[1].split(',')) {
    const r = part.trim().replace('U+', '');
    const [a, b] = r.includes('-') ? r.split('-') : [r, r];
    if (a.includes('?')) { out.push([parseInt(a.replace(/\?/g, '0'), 16), parseInt(a.replace(/\?/g, 'f'), 16)]); continue; }
    out.push([parseInt(a, 16), parseInt(b, 16)]);
  }
  if (!out.length && /font-face/.test(css)) out.push([0, 0x10ffff]);
  return (ranges[k] = out);
}
const WEIGHTS = { 'Noto Sans TC': [400, 700, 900], 'Noto Serif TC': [400, 700, 900] };
(async () => {
  const bad = [];
  let n = 0;
  for (const t of Pro.LIST) {
    const ls = [...t.layers, ...(t.back ? t.back.layers : [])].filter(l => l.type === 'text');
    for (const l of ls) {
      const fam = l.font || 'Noto Sans TC';
      let w = l.weight || 400;
      const r = await rangesOf(fam, w).catch(() => []);
      const use = r.length ? r : await rangesOf(fam, 400);
      for (const ch of l.text.replace(/\s/g, '')) {
        n++;
        const cp = ch.codePointAt(0);
        if (!use.some(([a, b]) => cp >= a && cp <= b)) bad.push(`${t.id}「${l.text.replace(/\n/g, ' ')}」${fam} ${w} 缺：${ch}`);
      }
    }
  }
  // 英文字體只拿來打英文數字：中文字會缺，列出來看是不是設計上故意的
  console.log(`檢查 ${n} 個字`);
  console.log(bad.length ? bad.join('\n') : '沒有缺字');
  process.exit(bad.length ? 1 : 0);
})();
