/**
 * 線條圖示（24×24、線寬 2、圓角端點，參考 Lucide 的風格自行繪製，非 Lucide 原始碼）。
 */
const P: Record<string, string> = {
  check2: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3"/><rect x="8" y="13" width="8" height="6" rx="1"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  plan: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h7v9M10 3v5M14 12h7"/><path d="M14 16.5h3.5V21"/><circle cx="16.5" cy="7.5" r="1.8"/>',
  cube: '<path d="M12 2.5 3.5 7v10l8.5 4.5 8.5-4.5V7z"/><path d="m3.5 7 8.5 4.5L20.5 7M12 11.5v10"/><path d="m7.8 4.8 8.5 4.5" stroke-dasharray="1.5 2"/>',
  split: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  download: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9.5 14.5 12 17l2.5-2.5"/>',
  upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
  space: '<path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h15A1.5 1.5 0 0 1 21 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/><path d="M3 10h7V3M14 21v-7h7"/><path d="M14 7h3M6 15h4" stroke-dasharray="1.5 2"/>',
  fridge: '<rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M5 9.5h14"/><path d="M8.5 5v2.2M8.5 12.5v3.5"/><path d="M8 22v-.5M16 22v-.5"/><circle cx="15" cy="5.6" r=".6" fill="currentColor"/>',
  chair: '<path d="M8 3h8a1.5 1.5 0 0 1 1.5 1.5V12h-11V4.5A1.5 1.5 0 0 1 8 3z"/><path d="M5 12h14l-1 3H6z"/><path d="M7 15l-1 6M17 15l1 6M9 7h6"/>',
  decor: '<path d="M7 21h10l-1.2-6H8.2z"/><path d="M12 15c0-4 0-6-3.5-9 3 .4 4.5 2 4.5 4.5 0-3 1.8-5.8 5-6.5-2.5 2.5-3 5-3 7.5"/><path d="M8 18h8"/>',
  brand: '<path d="M3.5 12.5 11.5 4.5H19a1.5 1.5 0 0 1 1.5 1.5v7.5l-8 8a2 2 0 0 1-2.8 0l-6.2-6.2a2 2 0 0 1 0-2.8z"/><circle cx="16" cy="9" r="1.7"/><path d="m8 14 3 3"/>',
  palette: '<path d="M12 22a10 10 0 1 1 10-10c0 3-2.5 4-5 4h-2a2 2 0 0 0-1 3.7A2 2 0 0 1 12 22z"/><circle cx="7.5" cy="11" r="1.3" fill="currentColor"/><circle cx="10" cy="6.8" r="1.3" fill="currentColor"/><circle cx="15" cy="7" r="1.3" fill="currentColor"/><circle cx="17.6" cy="11" r="1.1" fill="currentColor"/>',
  light: '<path d="M12 2v3"/><path d="M6 5h12l-2.5 6h-7z"/><path d="M9.5 11a2.5 2.5 0 0 0 5 0"/><path d="M5 15l-1.5 1.5M19 15l1.5 1.5M12 16v3M8.5 19.5 8 21M15.5 19.5 16 21"/>',
  route: '<path d="M3 16V8.5A1.5 1.5 0 0 1 4.5 7H15v9"/><path d="M15 10h3.5l2.5 3v3h-6"/><circle cx="7" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/><path d="M3 4h9"/>',
  assets: '<rect x="2.5" y="5" width="15" height="14" rx="2"/><path d="M6.5 2.5h13a2 2 0 0 1 2 2v11"/><circle cx="7.5" cy="10" r="1.6"/><path d="m17.5 15-4-4-8 8"/>',
  schemes: '<rect x="2.5" y="4" width="9" height="7" rx="1.5"/><rect x="12.5" y="13" width="9" height="7" rx="1.5"/><path d="M16.5 4h3a2 2 0 0 1 2 2v3M7.5 20h-3a2 2 0 0 1-2-2v-3"/><path d="m19.5 7.5 2 2 2-2M4.5 16.5l-2-2-2 2"/>',
  check: '<path d="M12 2.8 2.3 19.5a1 1 0 0 0 .9 1.5h17.6a1 1 0 0 0 .9-1.5z"/><path d="M12 9v5"/><circle cx="12" cy="17.2" r=".8" fill="currentColor"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16V5a2 2 0 0 1 2-2h11"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  rotr: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  rotl: '<path d="M4 12a8 8 0 1 0 2.3-5.7"/><path d="M4 4v5h5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="3.5"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',
  restart: '<path d="M4 4v6h6"/><path d="M4 10a8 8 0 1 1 2 6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  store: '<path d="M3 9.5V20a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V9.5"/><path d="M2 9.5 4 3h16l2 6.5"/><path d="M2 9.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0"/><path d="M9.5 21v-6h5v6"/>',
  grid: '<path d="M3 11 12 4l9 7"/><path d="M5 9.5V20h14V9.5"/><path d="M5 14h14M10 14v6M14 14v6"/>',
  layers: '<rect x="3" y="11" width="18" height="4" rx="1"/><path d="M5 15v6M19 15v6"/><rect x="6" y="7.5" width="6" height="3.5" rx=".8"/><path d="M14.5 11V8a1.5 1.5 0 0 1 3 0v3"/><path d="M8 5.5c0-1 1-1 1-2M10.5 5.5c0-1 1-1 1-2"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v11a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9"/>',
  walk: '<circle cx="13" cy="4" r="2"/><path d="m9 21 2-6 3 2v4M10 9l3-2 2 4 3 1M11 15l1-6-4 2-1 3"/>',
  orbit: '<circle cx="12" cy="12" r="3"/><path d="M3 12a9 4 0 0 0 18 0 9 4 0 0 0-18 0"/>',
  file: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 17-5-5-8 7"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  pin: '<path d="M12 21s-7-6.3-7-12a7 7 0 0 1 14 0c0 5.7-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  center: '<path d="M12 3v18M5 8h14v8H5z"/>',
  vcenter: '<path d="M3 12h18M8 5v14h8V5z"/>',
  fit: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 12h8M12 8v8"/>',
  chevd: '<path d="m6 9 6 6 6-6"/>',
  chevu: '<path d="m6 15 6-6 6 6"/>',
  chevl: '<path d="m15 6-6 6 6 6"/>',
  chevr: '<path d="m9 6 6 6-6 6"/>',
  dot: '<circle cx="12" cy="12" r="3"/>',
  zoomin: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4M11 8v6M8 11h6"/>',
  zoomout: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4M8 11h6"/>',
  multi: '<rect x="3" y="3" width="10" height="10" rx="1.5"/><rect x="11" y="11" width="10" height="10" rx="1.5" stroke-dasharray="3 2"/>',
  ruler: '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
};

export const icon = (name: string, size = 20, cls = "") => `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] ?? P.dot}</svg>`;

/**
 * 彩色插圖圖示（48×48），用在首頁、教學、大卡片。全部手繪 SVG，不使用外部圖庫。
 */
const A: Record<string, string> = {
  shop: `<rect x="6" y="18" width="36" height="25" rx="2" fill="#f6efe4"/><rect x="6" y="18" width="36" height="25" rx="2" fill="none" stroke="#7a4a2b" stroke-width="1.6"/>
    <path d="M4 18 8 7h32l4 11z" fill="#e0643a"/><path d="M12 7l-2 11M20 7l-1 11M28 7l1 11M36 7l2 11" stroke="#fff" stroke-width="3"/>
    <path d="M4 18c0 3 4 3 4 0 0 3 5 3 5 0 0 3 5 3 5 0 0 3 6 3 6 0 0 3 5 3 5 0 0 3 5 3 5 0 0 3 6 3 6 0" fill="#e0643a"/>
    <rect x="11" y="26" width="11" height="17" rx="1" fill="#8cc4d6" stroke="#7a4a2b" stroke-width="1.4"/><circle cx="20" cy="35" r=".9" fill="#7a4a2b"/>
    <rect x="26" y="26" width="12" height="9" rx="1" fill="#bfe2ec" stroke="#7a4a2b" stroke-width="1.4"/><path d="M28 30h8" stroke="#fff" stroke-width="1.4"/>
    <rect x="15" y="1.5" width="18" height="5" rx="1.2" fill="#315b49"/><path d="M19 4h10" stroke="#f3e2b8" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="40" cy="40" r="3.5" fill="#5a9a62"/><rect x="38.5" y="41" width="3" height="3" fill="#a0673d"/>`,
  stall: `<path d="M8 13C8 6 40 6 40 13z" fill="#f2b53b"/><path d="M14 13c0-6 4-7 10-7M24 6c6 0 10 1 10 7" stroke="#fff" stroke-width="2.6" fill="none"/>
    <path d="M7 13h34" stroke="#c9851e" stroke-width="2" stroke-linecap="round"/><path d="M11 13v14M37 13v14" stroke="#6b4a2c" stroke-width="1.8"/>
    <circle cx="16" cy="16" r="1.3" fill="#ffe08a"/><circle cx="24" cy="16.5" r="1.3" fill="#ffe08a"/><circle cx="32" cy="16" r="1.3" fill="#ffe08a"/>
    <rect x="7" y="26" width="34" height="3" rx="1" fill="#c79a63"/><rect x="9" y="29" width="30" height="11" rx="1.5" fill="#2f8f8a"/>
    <rect x="14" y="31.5" width="20" height="5" rx="1" fill="#f3efe6"/><path d="M17 34h14" stroke="#2f8f8a" stroke-width="1.3" stroke-linecap="round"/>
    <rect x="14" y="22" width="9" height="4" rx="1" fill="#3b3f42"/><path d="M27 26v-4.5a2 2 0 0 1 4 0V26" fill="#d9dde0" stroke="#7d8488" stroke-width="1"/>
    <circle cx="14" cy="42" r="3.2" fill="#2b2d2f"/><circle cx="34" cy="42" r="3.2" fill="#2b2d2f"/><circle cx="14" cy="42" r="1.2" fill="#c9ced2"/><circle cx="34" cy="42" r="1.2" fill="#c9ced2"/>`,
  arcade: `<rect x="3" y="4" width="42" height="5" rx="1" fill="#d9cdb7"/><rect x="5" y="9" width="5" height="34" fill="#e9e2d4" stroke="#b9ab92"/><rect x="38" y="9" width="5" height="34" fill="#e9e2d4" stroke="#b9ab92"/>
    <rect x="12" y="11" width="24" height="16" fill="#b9bdc0"/><path d="M12 14h24M12 17h24M12 20h24M12 23h24" stroke="#9da2a6"/>
    <path d="M14 26c0-4 20-4 20 0z" fill="#e0643a"/><rect x="15" y="31" width="18" height="8" rx="1" fill="#315b49"/><rect x="14" y="29.5" width="20" height="2" fill="#c79a63"/>
    <circle cx="18" cy="41" r="2" fill="#2b2d2f"/><circle cx="30" cy="41" r="2" fill="#2b2d2f"/><path d="M2 44h44" stroke="#8d8577" stroke-width="2"/>`,
  cart: `<path d="M6 30V14a2 2 0 0 1 2-2h22v18" fill="#f2b53b"/><path d="M30 18h7l5 6v6H30z" fill="#e0643a"/><path d="M33 20h3.5l3 4H33z" fill="#bfe2ec"/>
    <rect x="9" y="15" width="17" height="8" rx="1" fill="#fff4d6"/><path d="M11 19h13" stroke="#c9851e" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M9 12c0-4 18-4 18 0" fill="#2f8f8a"/><path d="M4 30h40" stroke="#6b4a2c" stroke-width="2" stroke-linecap="round"/>
    <circle cx="13" cy="33" r="4" fill="#2b2d2f"/><circle cx="36" cy="33" r="4" fill="#2b2d2f"/><circle cx="13" cy="33" r="1.5" fill="#c9ced2"/><circle cx="36" cy="33" r="1.5" fill="#c9ced2"/>
    <path d="M3 40h42" stroke="#cfc6b6" stroke-width="2" stroke-dasharray="4 3"/>`,
  booth: `<path d="M24 4 4 16h40z" fill="#5a67d8"/><path d="M24 4 14 16M24 4l10 12" stroke="#fff" stroke-width="2.4"/><path d="M4 16h40" stroke="#3f4ab0" stroke-width="2" stroke-linecap="round"/>
    <path d="M6 16v26M42 16v26" stroke="#6b6f80" stroke-width="1.8"/><rect x="10" y="18" width="28" height="9" rx="1" fill="#f3efe6" stroke="#c9bfa9"/><path d="M14 22.5h20" stroke="#5a67d8" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="8" y="31" width="32" height="11" rx="1" fill="#e95a8a"/><path d="M8 34h32" stroke="#fff" stroke-width="1.2" opacity=".7"/>
    <rect x="12" y="27.5" width="5" height="3.5" fill="#f2b53b"/><rect x="20" y="26.5" width="4" height="4.5" fill="#2f8f8a"/><rect x="27" y="27.5" width="6" height="3.5" fill="#e0643a"/>`,
  plan: `<rect x="5" y="5" width="38" height="38" rx="3" fill="#e8f1fb" stroke="#3b7dd8" stroke-width="1.6"/><path d="M5 18h14v25M19 5v6M27 26h16M31 26v17" stroke="#3b7dd8" stroke-width="1.6"/>
    <rect x="8" y="8" width="8" height="6" rx="1" fill="#9ec3ef"/><rect x="31" y="9" width="9" height="12" rx="1" fill="#f2b53b"/><circle cx="12" cy="32" r="3" fill="#5a9a62"/><rect x="22" y="31" width="6" height="6" rx="1" fill="#b07a45"/>
    <path d="M9 46h30" stroke="#3b7dd8" stroke-width="1.4" stroke-dasharray="2 2"/>`,
  model: `<path d="M24 4 6 14v20l18 10 18-10V14z" fill="#8a5cc7"/><path d="M24 24 6 14l18-10 18 10z" fill="#b38ae6"/><path d="M24 24v20l18-10V14z" fill="#6c42a8"/>
    <path d="M24 24 6 14M24 24l18-10M24 24v20" stroke="#fff" stroke-width="1.2" opacity=".6"/><circle cx="38" cy="8" r="3" fill="#f2b53b"/><path d="M38 2v2M38 12v2M32 8h2M42 8h2" stroke="#f2b53b" stroke-width="1.4" stroke-linecap="round"/>`,
  export: `<path d="M12 4h17l9 9v29a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#fff" stroke="#2a9d8f" stroke-width="1.8"/><path d="M29 4v9h9" fill="#cdeee9" stroke="#2a9d8f" stroke-width="1.8"/>
    <rect x="15" y="17" width="12" height="8" rx="1" fill="#f2b53b"/><path d="M15 29h18M15 33h12" stroke="#9fb3b0" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="35" cy="37" r="7" fill="#2a9d8f"/><path d="M35 33v7M32 37.5l3 3 3-3" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  gesture: `<rect x="8" y="4" width="22" height="40" rx="4" fill="#eef1f6" stroke="#5a67d8" stroke-width="1.6"/><rect x="11" y="9" width="16" height="28" rx="1.5" fill="#fff"/><rect x="14" y="14" width="8" height="6" rx="1" fill="#f2b53b" transform="rotate(-12 18 17)"/>
    <path d="M30 26c0-2 3-2 3 0v-4c0-2 3-2 3 0v2c0-2 3-2 3 0v2c0-2 3-2 3 0v7c0 5-3 9-8 9h-1c-3 0-5-2-7-5l-3-5c-1-2 2-3 3-1l1 1.5V20c0-2 3-2 3 0z" fill="#ffd9b8" stroke="#c9875a" stroke-width="1.2"/>`,
  steps: `<circle cx="10" cy="12" r="6" fill="#e0643a"/><circle cx="24" cy="24" r="6" fill="#3b7dd8"/><circle cx="38" cy="36" r="6" fill="#2a9d8f"/><path d="M14 16l6 4M28 28l6 4" stroke="#b9bdc0" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 3"/>
    <path d="M7.5 12h5M24 21.5v5M35.5 36l2 2 3.5-4" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  around: `<rect x="17" y="18" width="14" height="10" rx="1.5" fill="#2f8f8a"/><rect x="16" y="16" width="16" height="2.5" fill="#c79a63"/>
    <rect x="4" y="30" width="7" height="12" rx="3" fill="#3f7fbf"/><rect x="5.5" y="27.5" width="4" height="3" rx="1" fill="#2c5f93"/>
    <path d="M37 32h7l-1 10h-5z" fill="#3a8ad6"/><path d="M37 32c0-3 7-3 7 0" fill="none" stroke="#7d8488"/>
    <rect x="16" y="36" width="5" height="6" rx="1" fill="#d64b3c"/><rect x="27" y="36" width="5" height="6" rx="1" fill="#d64b3c"/><rect x="20" y="33" width="8" height="2" fill="#e7e1d6"/>
    <path d="M6 10c0-5 14-5 14 0z" fill="#f2b53b"/><path d="M13 10v8" stroke="#6b4a2c" stroke-width="1.4"/>`,
};

/** 彩色插圖圖示 */
export const art = (name: string, size = 48, cls = "") => `<svg class="art ${cls}" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">${A[name] ?? A.shop}</svg>`;
