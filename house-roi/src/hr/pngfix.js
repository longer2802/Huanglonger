// html2canvas 1.x 不支援 CSS color()／color-mix() 等新式色彩函式（Safari、Chrome 會把 color-mix 算成 color(srgb …)）。
// 匯出 PNG 前，在複製出的文件中把這些值換成 rgba()，避免「unsupported color function」錯誤。
const PROPS = ["color", "background-color", "background-image", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color", "outline-color", "text-decoration-color", "box-shadow", "text-shadow", "fill", "stroke", "caret-color", "column-rule-color"];
const NUM = "(-?[\\d.]+(?:e-?\\d+)?%?|none)";
const SRGB = new RegExp(`color\\(\\s*srgb\\s+${NUM}\\s+${NUM}\\s+${NUM}(?:\\s*\\/\\s*${NUM})?\\s*\\)`, "gi");
const ch = (v) => (v === "none" ? 0 : v.endsWith("%") ? parseFloat(v) / 100 : parseFloat(v));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function toRgba(value) {
  if (!value || !/color\(|color-mix\(|oklch\(|oklab\(|\blab\(|\blch\(/i.test(value)) return value;
  let out = value.replace(SRGB, (_, r, g, b, a) => {
    const c = [r, g, b].map((x) => Math.round(clamp(ch(x), 0, 1) * 255));
    const al = a === undefined ? 1 : clamp(ch(a), 0, 1);
    return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${+al.toFixed(3)})`;
  });
  // 其他色彩空間無法可靠換算時改為透明，避免整張圖匯出失敗
  out = out.replace(/(?:color|color-mix|oklch|oklab|lab|lch)\((?:[^()]|\([^()]*\))*\)/gi, "rgba(0, 0, 0, 0)");
  return out;
}

export function fixColorsForCanvas(doc) {
  const win = doc.defaultView;
  if (!win) return;
  for (const el of [doc.documentElement, ...doc.querySelectorAll("*")]) {
    const cs = win.getComputedStyle(el);
    for (const p of PROPS) {
      const v = cs.getPropertyValue(p);
      const n = toRgba(v);
      if (n !== v) el.style.setProperty(p, n, "important");
    }
  }
}
