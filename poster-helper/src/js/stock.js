// 免費素材庫（照片、插畫、配色）：全部透過自己網站的 /api/… 代理，金鑰只放在 Vercel 伺服器。
// 沒設定金鑰或連不上時回傳空結果，畫面改用內建素材。
const Stock = (() => {
  let statusP;
  const status = () => (statusP ||= fetch('api/status').then(r => (r.ok ? r.json() : {})).catch(() => ({})));
  const anyPhoto = async () => { const s = await status(); return !!(s.pexels || s.unsplash || s.pixabay); };
  const cache = new Map();
  async function search(type, q, page = 1, cat = '') {
    const k = `${type}|${q}|${page}|${cat}`;
    if (cache.has(k)) return cache.get(k);
    let out = { items: [], en: '' };
    try {
      const r = await fetch(`api/search?type=${type}&q=${encodeURIComponent(q)}&page=${page}${cat ? '&cat=' + cat : ''}`);
      if (r.ok) out = await r.json();
    } catch (e) { /* 沒網路 */ }
    if (out.items && out.items.length) cache.set(k, out);
    return out;
  }
  // 放進畫布用的網址：Pexels／Pixabay 走自己網站代理（同網域才能匯出），Unsplash 照規定直接用官方網址
  const imgURL = (it, big = true) => {
    const u = big ? it.full : it.thumb;
    return it.proxy ? `api/img?u=${encodeURIComponent(u)}` : u;
  };
  const thumbURL = it => (it.proxy ? `api/img?u=${encodeURIComponent(it.thumb)}` : it.thumb);
  // Unsplash：使用者選用時要通知 download_location
  const track = it => { if (it.dl) fetch(`api/unsplash-download?u=${encodeURIComponent(it.dl)}`).catch(() => {}); };
  const credit = it => `${it.source}・${it.author}`;

  // ---- 配色 ----
  const hex2hsl = h => {
    const n = parseInt(h.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let hh = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      hh *= 60; if (hh < 0) hh += 360;
    }
    return [hh, s, l];
  };
  const hsl2hex = (h, s, l) => {
    h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return '#' + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
  };
  // 依主色排成範本用的一組配色（背景、主色、強調色、文字、淺色、柔和色）
  function paletteFrom(main, others = []) {
    const [h, s, l] = hex2hsl(main);
    const acc = others.find(c => Math.abs(hex2hsl(c)[0] - h) > 25) || hsl2hex(h + 150, Math.max(0.55, s), 0.55);
    return {
      name: '自訂', bg: hsl2hex(h, Math.min(s, 0.35), 0.95), primary: main, accent: acc,
      text: hsl2hex(h, Math.min(s, 0.4), 0.14), light: '#ffffff', soft: hsl2hex(h, Math.min(s, 0.45), 0.86),
    };
  }
  async function palette(main, mode = 'analogic') {
    try {
      const r = await fetch(`api/colors?hex=${main.slice(1)}&mode=${mode}`);
      if (r.ok) { const j = await r.json(); if (j.colors && j.colors.length) return { ...paletteFrom(main, j.colors), source: 'The Color API' }; }
    } catch (e) { /* 改用本機計算 */ }
    return paletteFrom(main);
  }
  return { status, anyPhoto, search, imgURL, thumbURL, track, credit, palette, paletteFrom, hex2hsl, hsl2hex };
})();
