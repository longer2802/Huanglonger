// Logo：房屋輪廓＋上升趨勢線＋雷達弧線。執行時注入 favicon 與 apple-touch-icon（PNG 由 canvas 產生）。
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#173C35"/><path d="M96 262 256 122l160 140" fill="none" stroke="#C8A96B" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/><path d="M144 236v156h224V236" fill="none" stroke="#C8A96B" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/><path d="M186 350l52-50 36 26 62-70" fill="none" stroke="#fff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/><path d="M300 248h44v44" fill="none" stroke="#fff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/><path d="M372 96a64 64 0 0 1 44 44M372 56a104 104 0 0 1 84 84" fill="none" stroke="#C8A96B" stroke-width="16" stroke-linecap="round" opacity=".75"/></svg>`;
export const MARK = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(SVG);

function png(size) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d").drawImage(img, 0, 0, size, size);
      try { res(c.toDataURL("image/png")); } catch { res(null); }
    };
    img.onerror = () => res(null);
    img.src = MARK;
  });
}

function link(rel, href, sizes) {
  let el = document.querySelector(`link[rel="${rel}"]${sizes ? `[sizes="${sizes}"]` : ""}`);
  if (!el) { el = document.createElement("link"); el.rel = rel; if (sizes) el.setAttribute("sizes", sizes); document.head.appendChild(el); }
  el.href = href;
}

export async function installIcons() {
  if (typeof document === "undefined") return;
  document.querySelectorAll('link[rel~="icon"]').forEach((l) => { l.href = MARK; l.type = "image/svg+xml"; });
  if (!document.querySelector('link[rel~="icon"]')) link("icon", MARK);
  const [a, b] = await Promise.all([png(180), png(192)]);
  if (a) link("apple-touch-icon", a);
  if (b) link("icon", b, "192x192");
}
