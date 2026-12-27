// 顏色工具：把太淡的品牌色自動加深，讓攤車、招牌在 3D 和正面設計裡看得清楚

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslToHex(h: number, s: number, l: number) {
  if (s === 0) return toHex(l * 255, l * 255, l * 255);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return toHex(f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255);
}

/** 相對亮度（WCAG） */
export function luminance(hex: string) {
  const c = hexToRgb(hex);
  if (!c) return 0.5;
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** 顏色是否太淡（接近白色、奶油色、淺粉彩） */
export function isPale(hex: string) {
  const c = hexToRgb(hex);
  if (!c) return false;
  return rgbToHsl(...c)[2] > 0.7;
}

/**
 * 把太淡的顏色加深成同色相、飽和一點的顏色。
 * 例：淡黃 #f1e3a2 → 芥末黃；淺粉 → 莓果色；接近白／灰的顏色保持中性，只壓暗。
 */
export function bold(hex: string) {
  const c = hexToRgb(hex);
  if (!c) return hex;
  const [h, s, l] = rgbToHsl(...c);
  if (l <= 0.7) return hex;
  if (s < 0.12) return hslToHex(h, s, 0.38); // 近白、淺灰 → 深灰
  // 黃色系在同樣亮度下看起來比較亮，壓暗得少一點才不會變成土黃
  const yellow = h > 0.1 && h < 0.19;
  return hslToHex(h, Math.max(s, yellow ? 0.78 : 0.62), yellow ? 0.5 : 0.44);
}

/** 在底色上看得清楚的文字顏色：優先用指定色，對比不夠就換成白或深色 */
export function readableOn(bg: string, preferred?: string) {
  if (preferred && contrast(bg, preferred) >= 3) return preferred;
  return contrast(bg, "#ffffff") >= contrast(bg, "#1f1d1a") ? "#ffffff" : "#1f1d1a";
}

/** 品牌主色、輔助色太淡時自動加深（文字色另外依底色處理） */
export function boldBrand<T extends { primary: string; secondary: string }>(b: T): T {
  if (!isPale(b.primary) && !isPale(b.secondary)) return b;
  return { ...b, primary: bold(b.primary), secondary: bold(b.secondary) };
}
