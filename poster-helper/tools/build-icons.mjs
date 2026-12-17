// 從 lucide-static（ISC 授權，可商用）產生 src/js/icons.js：只留 SVG 內部的線條，縮小檔案。
// 用法：npm pack lucide-static@0.460.0 並解壓到 ./lucide-static，再執行 node tools/build-icons.mjs [lucide 圖示資料夾]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { ICON_GROUPS } from './icon-list.mjs';
const dir = process.argv[2] || 'lucide-static/package/icons';
const out = [];
for (const [group, map] of ICON_GROUPS) {
  const items = [];
  for (const [name, label] of Object.entries(map)) {
    const file = `${dir}/${name}.svg`;
    if (!existsSync(file)) throw new Error(`找不到圖示：${name}`);
    const inner = readFileSync(file, 'utf8')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/^[\s\S]*?<svg[^>]*>/, '')
      .replace(/<\/svg>\s*$/, '')
      .replace(/\s*\n\s*/g, '')
      .replace(/ \/>/g, '/>');
    items.push([name, label, inner]);
  }
  out.push([group, items]);
}
const js = `// 由 tools/build-icons.mjs 產生，請勿手改。圖示來自 Lucide v0.460.0（ISC 授權，可商用）：https://lucide.dev\n` +
  `const ICONS = ${JSON.stringify(out)};\n`;
writeFileSync('src/js/icons.js', js);
console.log('icons', out.reduce((n, g) => n + g[1].length, 0), 'bytes', js.length);
