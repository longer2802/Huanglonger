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

const TEXT_PRESETS = {
  title: { label: '大標題', text: '輸入大標題', weight: 900, size: 0.09 },
  sub: { label: '副標題', text: '輸入副標題', weight: 700, size: 0.055 },
  body: { label: '內文', text: '輸入內文說明', weight: 400, size: 0.034 },
  price: { label: '價格標', text: '$ 輸入價格', weight: 900, size: 0.075, fill: '#d62828' },
};

function sizeText(doc) {
  return doc.unit === 'mm' ? `${doc.w}×${doc.h}mm` : `${doc.w}×${doc.h}px`;
}
