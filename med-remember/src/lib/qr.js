// 精簡 QR Code 產生器（byte 模式、錯誤更正 M、版本 1–10），供邀請碼 QR 使用，不依賴外部服務
const ECC_M = [[10, 1], [16, 1], [26, 1], [18, 2], [24, 2], [16, 4], [18, 4], [22, 2, 2], [22, 3, 2], [26, 4, 1]];
// 每版本：[每塊 ECC 碼數, 第一組塊數, 第二組塊數(可選)]；資料總碼數如下
const DATA_M = [16, 28, 44, 64, 86, 108, 124, 154, 182, 216];
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const EXP = new Array(512), LOG = new Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function rsGen(n) { let g = [1]; for (let i = 0; i < n; i++) { const ng = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= mul(g[j], EXP[i]); } g = ng; } return g; }
function rsRem(data, n) { const g = rsGen(n); const r = new Array(n).fill(0); for (const d of data) { const f = d ^ r.shift(); r.push(0); for (let i = 0; i < n; i++) r[i] ^= mul(g[i + 1], f); } return r; }

export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 0;
  while (v < 10 && 4 + (v < 9 ? 8 : 16) + bytes.length * 8 > DATA_M[v] * 8) v++;
  if (v >= 10) throw new Error("內容太長");
  const ver = v + 1, size = ver * 4 + 17, cap = DATA_M[v];
  const bits = [];
  const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, cap * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let p = 0; data.length < cap; p++) data.push(p % 2 ? 0x11 : 0xec);
  const [eccLen, g1, g2 = 0] = ECC_M[v];
  const nBlocks = g1 + g2, short = Math.floor(cap / nBlocks);
  const blocks = [];
  for (let b = 0, o = 0; b < nBlocks; b++) { const len = short + (b >= nBlocks - (cap % nBlocks) ? 1 : 0); blocks.push(data.slice(o, o + len)); o += len; }
  const eccs = blocks.map((b) => rsRem(b, eccLen));
  const out = [];
  for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < eccLen; i++) for (const e of eccs) out.push(e[i]);

  const m = Array.from({ length: size }, () => new Array(size).fill(null));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, val) => { m[y][x] = val; fn[y][x] = true; };
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= size || y >= size) continue; const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4); } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  for (let i = 8; i < size - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  const al = ALIGN[v];
  for (const ax of al) for (const ay of al) { if ((ax === 6 && ay === 6) || (ax === 6 && ay === al.at(-1)) || (ax === al.at(-1) && ay === 6)) continue; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
  const drawFormat = (mask) => {
    const d = (0 << 3) | mask; // M = 00
    let r = d << 10; for (let i = 14; i >= 10; i--) if ((r >>> i) & 1) r ^= 0x537 << (i - 10);
    const f = ((d << 10) | r) ^ 0x5412;
    const b = (i) => ((f >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, b(i));
    set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, b(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, b(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, b(i));
    set(8, size - 8, true);
  };
  if (ver >= 7) {
    let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const vb = (ver << 12) | r;
    for (let i = 0; i < 18; i++) { const bit = ((vb >>> i) & 1) === 1; const a = size - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, bit); set(b, a, bit); }
  }
  drawFormat(0);
  const allBits = [];
  out.forEach((c) => { for (let i = 7; i >= 0; i--) allBits.push((c >>> i) & 1); });
  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
      if (!fn[y][x]) { m[y][x] = k < allBits.length ? allBits[k] === 1 : false; k++; }
    }
  }
  const masks = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
  let best = null, bestScore = Infinity;
  for (let mk = 0; mk < 8; mk++) {
    const t = m.map((row, y) => row.map((c, x) => (fn[y][x] ? c : c !== masks[mk](x, y))));
    const saveM = m.map((r) => r.slice());
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) m[y][x] = t[y][x];
    drawFormat(mk);
    const score = penalty(m, size);
    if (score < bestScore) { bestScore = score; best = m.map((r) => r.slice()); }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) m[y][x] = saveM[y][x];
  }
  return best;
}
function penalty(m, n) {
  let s = 0;
  for (let y = 0; y < n; y++) for (let run = 1, x = 1; x <= n; x++) { if (x < n && m[y][x] === m[y][x - 1]) run++; else { if (run >= 5) s += run - 2; run = 1; } }
  for (let x = 0; x < n; x++) for (let run = 1, y = 1; y <= n; y++) { if (y < n && m[y][x] === m[y - 1][x]) run++; else { if (run >= 5) s += run - 2; run = 1; } }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) s += 3; }
  let dark = 0; m.forEach((r) => r.forEach((c) => (dark += c ? 1 : 0)));
  s += Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
  return s;
}
export function qrSvg(text, scale = 6) {
  const m = qrMatrix(text), n = m.length, q = 4, S = (n + q * 2) * scale;
  let d = "";
  m.forEach((row, y) => row.forEach((c, x) => { if (c) d += `M${(x + q) * scale},${(y + q) * scale}h${scale}v${scale}h-${scale}z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" role="img" aria-label="邀請 QR Code"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
