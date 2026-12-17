// 尺寸模板（直式，單位 mm 或 px）。四六版尺寸為常見完成尺寸，各印刷廠略有差異，發印前請與印刷廠確認。
const MM2PX = 72 / 25.4; // 設計畫布：1mm = 72dpi 下的像素

const SIZES = {
  print: [
    { key: 'A5', label: 'A5', w: 148, h: 210 },
    { key: 'A4', label: 'A4', w: 210, h: 297 },
    { key: 'A3', label: 'A3', w: 297, h: 420 },
    { key: 'A2', label: 'A2', w: 420, h: 594 },
    { key: 'A1', label: 'A1', w: 594, h: 841 },
    { key: 'q1', label: '全開（四六版）', w: 760, h: 1040, approx: true },
    { key: 'q2', label: '對開', w: 520, h: 760, approx: true },
    { key: 'q4', label: '4開', w: 380, h: 520, approx: true },
    { key: 'q8', label: '8開', w: 260, h: 380, approx: true },
  ],
  social: [
    { key: 'ig', label: 'IG 貼文', w: 1080, h: 1080, px: true },
    { key: 'story', label: '限時動態', w: 1080, h: 1920, px: true },
  ],
};

// 文字樣式：基本（黑體）＋現成風格（不同字體），按一下就加到海報上
const TEXT_PRESETS = {
  title: { label: '大標題', text: '輸入大標題', weight: 900, size: 0.09 },
  sub: { label: '副標題', text: '輸入副標題', weight: 700, size: 0.055 },
  body: { label: '內文', text: '輸入內文說明', weight: 400, size: 0.034 },
  price: { label: '價格標', text: '$ 輸入價格', weight: 900, size: 0.075, fill: '#d62828' },
  cute: { label: '可愛圓體', text: '可愛標題', weight: 400, size: 0.085, font: 'Huninn', fill: '#e76f51', style: true },
  round: { label: '溫和圓黑', text: '溫和好讀的標題', weight: 900, size: 0.07, font: 'Chiron GoRound TC', fill: '#2a9d8f', style: true },
  hand: { label: '手寫楷書', text: '手寫溫暖的一句話', weight: 700, size: 0.06, font: 'LXGW WenKai TC', style: true },
  classic: { label: '典雅明體', text: '典雅的標題', weight: 900, size: 0.08, font: 'Chiron Sung HK', fill: '#3d2c2e', style: true },
  bold: { label: '超醒目', text: '限時優惠', weight: 400, size: 0.1, font: '"Dela Gothic One", "PH Heavy TC"', fill: '#d62828', style: true },
  pop: { label: 'POP 可愛', text: '新品上市', weight: 400, size: 0.09, font: '"Mochiy Pop One", "PH Heavy TC"', fill: '#f4a261', style: true },
  retro: { label: '像素復古', text: '復古遊戲風', weight: 400, size: 0.07, font: 'WDXL Lubrifont TC', fill: '#1d3557', style: true },
  sale: { label: 'SALE 英文大字', text: 'SALE', weight: 400, size: 0.16, font: 'Bebas Neue', fill: '#d62828', spacing: 80, style: true },
  open: { label: 'GRAND OPENING', text: 'GRAND OPENING', weight: 400, size: 0.07, font: 'Anton', fill: '#1d1d1d', spacing: 40, style: true },
  script: { label: 'Welcome 手寫英文', text: 'Welcome', weight: 400, size: 0.09, font: 'Pacifico', fill: '#e76f51', style: true },
  elegant: { label: 'Thank you 優雅英文', text: 'Thank you', weight: 400, size: 0.1, font: 'Great Vibes', fill: '#6d597a', style: true },
};

function sizeText(doc) {
  return doc.unit === 'mm' ? `${doc.w}×${doc.h}mm` : `${doc.w}×${doc.h}px`;
}
