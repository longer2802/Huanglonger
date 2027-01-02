// 原創 App Icon：愛心 + 膠囊 + 時鐘，深松綠底、金色膠囊
export const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#1D5446"/><path d="M256 424 C 140 350 86 292 86 218 C 86 160 130 118 184 118 C 216 118 242 134 256 158 C 270 134 296 118 328 118 C 382 118 426 160 426 218 C 426 292 372 350 256 424 Z" fill="#F8F6F1"/><g transform="rotate(-38 256 250)"><rect x="166" y="212" width="180" height="76" rx="38" fill="#EAF0EC" stroke="#1D5446" stroke-width="10"/><path d="M256 212 h52 a38 38 0 0 1 0 76 h-52 z" fill="#C9A063"/><line x1="256" y1="214" x2="256" y2="286" stroke="#1D5446" stroke-width="10"/></g><circle cx="356" cy="338" r="70" fill="#F8F6F1" stroke="#1D5446" stroke-width="14"/><path d="M356 298 v42 l26 18" fill="none" stroke="#1B2824" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export default function AppIcon({ size = 48, className = "" }) {
  return <img src={`data:image/svg+xml;utf8,${encodeURIComponent(ICON_SVG)}`} width={size} height={size} alt="藥記得" className={className} />;
}
