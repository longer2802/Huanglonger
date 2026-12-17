// 素材庫：線條、形狀、箭頭、對話框、標籤徽章、框線、裝飾。全部是本 App 自己用 SVG 畫的（沒有使用 Canva 或其他網站的素材）。
// currentColor 會換成使用者選的顏色；#fff 的部分保持白色（例如標籤上的小孔）。
const Assets = (() => {
  const r2 = n => Math.round(n * 100) / 100;
  // 星形／爆炸形：n 個尖角，外半徑 R、內半徑 r，中心 (50,50)
  function star(n, R, r, rot = -90) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = ((rot + (i * 180) / n) * Math.PI) / 180, d = i % 2 ? r : R;
      pts.push(`${r2(50 + Math.cos(a) * d)},${r2(50 + Math.sin(a) * d)}`);
    }
    return pts.join(' ');
  }
  // 正多邊形
  function poly(n, R, rot = -90) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = ((rot + (i * 360) / n) * Math.PI) / 180;
      pts.push(`${r2(50 + Math.cos(a) * R)},${r2(50 + Math.sin(a) * R)}`);
    }
    return pts.join(' ');
  }
  // 花邊圓（郵票、印章的波浪邊）
  function scallop(n, R, bump) {
    let d = '';
    for (let i = 0; i <= n; i++) {
      const a = (i * 2 * Math.PI) / n;
      const x = 50 + Math.cos(a) * R, y = 50 + Math.sin(a) * R;
      if (i === 0) { d += `M${r2(x)},${r2(y)}`; continue; }
      const m = a - Math.PI / n;
      d += `Q${r2(50 + Math.cos(m) * (R + bump))},${r2(50 + Math.sin(m) * (R + bump))} ${r2(x)},${r2(y)}`;
    }
    return d + 'Z';
  }
  // 波浪線
  function wave(x0, x1, y, amp, n) {
    const w = (x1 - x0) / n;
    let d = `M${x0},${y}`;
    for (let i = 0; i < n; i++) d += `q${r2(w / 4)},${i % 2 ? amp : -amp} ${r2(w / 2)},0t${r2(w / 2)},0`;
    return d;
  }
  function zigzag(x0, x1, y, amp, n) {
    const w = (x1 - x0) / n;
    let d = `M${x0},${y}`;
    for (let i = 0; i < n; i++) d += `L${r2(x0 + w * (i + 0.5))},${y - amp}L${r2(x0 + w * (i + 1))},${y}`;
    return d;
  }
  const F = 'fill="currentColor"';
  const S = (w = 4) => `fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
  // 點點組
  function dots(cols, rows, gap, r, x0 = 0, y0 = 0) {
    let s = '';
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) s += `<circle cx="${x0 + i * gap}" cy="${y0 + j * gap}" r="${r}"/>`;
    return `<g ${F}>${s}</g>`;
  }

  // [代號, 名稱, SVG 內容, viewBox（省略＝0 0 100 100）, 預設顏色]
  const GROUPS = [
    ['形狀', '#f4a261', [
      ['rect', '矩形', `<rect x="10" y="22" width="80" height="56" ${F}/>`],
      ['rrect', '圓角矩形', `<rect x="10" y="22" width="80" height="56" rx="12" ${F}/>`],
      ['pill', '膠囊', `<rect x="6" y="32" width="88" height="36" rx="18" ${F}/>`],
      ['square', '正方形', `<rect x="15" y="15" width="70" height="70" ${F}/>`],
      ['circle', '圓形', `<circle cx="50" cy="50" r="40" ${F}/>`],
      ['ellipse', '橢圓', `<ellipse cx="50" cy="50" rx="44" ry="28" ${F}/>`],
      ['ring', '圓環', `<circle cx="50" cy="50" r="34" fill="none" stroke="currentColor" stroke-width="12"/>`],
      ['half', '半圓', `<path d="M8,70A42,42 0 0 1 92,70Z" ${F}/>`],
      ['quarter', '四分之一圓', `<path d="M15,85V15A70,70 0 0 1 85,85Z" ${F}/>`],
      ['tri', '三角形', `<polygon points="${poly(3, 44, -90)}" ${F}/>`],
      ['rtri', '直角三角形', `<polygon points="15,15 15,85 85,85" ${F}/>`],
      ['diamond', '菱形', `<polygon points="50,6 92,50 50,94 8,50" ${F}/>`],
      ['penta', '五邊形', `<polygon points="${poly(5, 44)}" ${F}/>`],
      ['hexa', '六邊形', `<polygon points="${poly(6, 44, 0)}" ${F}/>`],
      ['octa', '八邊形', `<polygon points="${poly(8, 44, 22.5)}" ${F}/>`],
      ['star5', '星形', `<polygon points="${star(5, 46, 19)}" ${F}/>`],
      ['star6', '六角星', `<polygon points="${star(6, 46, 26)}" ${F}/>`],
      ['star4', '四角星', `<polygon points="${star(4, 46, 12)}" ${F}/>`],
      ['heart', '愛心', `<path d="M50,88C20,66 6,50 6,32 6,18 17,8 30,8c9,0 16,5 20,12 4-7 11-12 20-12 13,0 24,10 24,24 0,18-14,34-44,56Z" ${F}/>`],
      ['para', '平行四邊形', `<polygon points="25,25 95,25 75,75 5,75" ${F}/>`],
      ['trap', '梯形', `<polygon points="25,25 75,25 92,75 8,75" ${F}/>`],
      ['cross', '十字', `<polygon points="38,10 62,10 62,38 90,38 90,62 62,62 62,90 38,90 38,62 10,62 10,38 38,38" ${F}/>`],
      ['arch', '拱形', `<path d="M15,92V45A35,35 0 0 1 85,45V92Z" ${F}/>`],
      ['drop', '水滴', `<path d="M50,6C50,6 16,46 16,64a34,34 0 0 0 68,0C84,46 50,6 50,6Z" ${F}/>`],
      ['leafs', '葉片', `<path d="M10,90C10,40 40,10 90,10 90,60 60,90 10,90Z" ${F}/>`],
      ['cloud', '雲朵', `<path d="M24,78a18,18 0 0 1-2-36 24,24 0 0 1 45-10 17,17 0 0 1 22,14 16,16 0 0 1-3,32Z" ${F}/>`],
      ['blob1', '隨意形 1', `<path d="M52,8C72,6 92,20 92,44S80,90 52,92 8,78 8,52 30,10 52,8Z" ${F}/>`],
      ['blob2', '隨意形 2', `<path d="M60,10C80,14 94,34 88,56S66,94 42,90 6,70 10,46 38,6 60,10Z" ${F}/>`],
      ['blob3', '隨意形 3', `<path d="M48,6C62,6 66,22 80,26S98,52 86,68 64,94 44,92 10,82 8,60 18,30 28,18 34,6 48,6Z" ${F}/>`],
    ]],
    ['線條', '#1d1d1d', [
      ['l-solid', '直線', `<line x1="6" y1="50" x2="94" y2="50" ${S(5)}/>`],
      ['l-thick', '粗線', `<line x1="6" y1="50" x2="94" y2="50" ${S(12)}/>`],
      ['l-dash', '虛線', `<line x1="6" y1="50" x2="94" y2="50" ${S(5)} stroke-dasharray="12 9"/>`],
      ['l-dot', '點點線', `<line x1="6" y1="50" x2="94" y2="50" ${S(7)} stroke-dasharray="0 13"/>`],
      ['l-double', '雙線', `<g ${S(4)}><line x1="6" y1="44" x2="94" y2="44"/><line x1="6" y1="56" x2="94" y2="56"/></g>`],
      ['l-thickthin', '粗細雙線', `<g fill="none" stroke="currentColor"><line x1="6" y1="44" x2="94" y2="44" stroke-width="7"/><line x1="6" y1="57" x2="94" y2="57" stroke-width="2"/></g>`],
      ['l-wave', '波浪線', `<path d="${wave(6, 94, 50, 10, 6)}" ${S(5)}/>`],
      ['l-zig', '鋸齒線', `<path d="${zigzag(6, 94, 58, 16, 7)}" ${S(5)}/>`],
      ['l-curve', '弧線', `<path d="M6,70Q50,10 94,70" ${S(5)}/>`],
      ['l-diamond', '菱形分隔線', `<g ${F}><polygon points="50,40 60,50 50,60 40,50"/></g><g ${S(3)}><line x1="6" y1="50" x2="34" y2="50"/><line x1="66" y1="50" x2="94" y2="50"/></g>`],
      ['l-dots3', '三點分隔', `<g ${F}><circle cx="30" cy="50" r="6"/><circle cx="50" cy="50" r="6"/><circle cx="70" cy="50" r="6"/></g>`],
      ['l-ends', '兩端圓點線', `<line x1="14" y1="50" x2="86" y2="50" ${S(4)}/><g ${F}><circle cx="10" cy="50" r="7"/><circle cx="90" cy="50" r="7"/></g>`],
      ['l-star', '星星分隔線', `<polygon points="${star(5, 10, 4)}" ${F}/><g ${S(3)}><line x1="6" y1="50" x2="36" y2="50"/><line x1="64" y1="50" x2="94" y2="50"/></g>`],
      ['l-under', '手寫底線', `<path d="M6,60C30,50 60,48 94,52M14,68C40,60 66,60 88,62" ${S(5)}/>`],
      ['l-brush', '筆刷底線', `<path d="M4,56C20,46 60,44 96,46 98,50 97,56 94,58 60,58 24,62 6,66 2,64 2,58 4,56Z" ${F}/>`],
      ['l-loop', '捲捲線', `<path d="M6,60C16,60 20,40 30,40S38,60 30,60 22,40 40,40 50,60 60,60 66,40 58,40 50,60 70,60 80,40 94,40" ${S(4)}/>`],
    ]],
    ['箭頭', '#1d1d1d', [
      ['a-line', '箭頭', `<path d="M8,50H88M68,30l20,20-20,20" ${S(7)}/>`],
      ['a-block', '粗箭頭', `<polygon points="6,36 56,36 56,16 94,50 56,84 56,64 6,64" ${F}/>`],
      ['a-double', '雙向箭頭', `<path d="M10,50H90M28,32 10,50 28,68M72,32 90,50 72,68" ${S(7)}/>`],
      ['a-curve', '彎箭頭', `<path d="M12,80C14,40 40,22 78,26M62,12l16,14-16,14" ${S(7)}/>`],
      ['a-uturn', '迴轉箭頭', `<path d="M78,86V42a24,24 0 0 0-48,0V60M14,46l16,16 16-16" ${S(7)}/>`],
      ['a-hand', '手繪箭頭', `<path d="M8,74C26,40 54,30 86,36M70,22c6,6 12,10 16,14-6,4-10,10-14,18" ${S(5)}/>`],
      ['a-loop', '繞圈箭頭', `<path d="M8,70C30,70 46,58 46,42S30,24 26,36 40,60 60,58 86,40 90,28M76,26l14,2-2,14" ${S(5)}/>`],
      ['a-chev', '連續箭頭', `<path d="M14,26l22,24-22,24M42,26l22,24-22,24M70,26l22,24-22,24" ${S(8)}/>`],
      ['a-tri', '三角指標', `<polygon points="20,12 90,50 20,88" ${F}/>`],
      ['a-circle', '圓圈箭頭', `<circle cx="50" cy="50" r="44" ${F}/><path d="M28,50H70M54,34l16,16-16,16" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`],
      ['a-down', '向下箭頭', `<polygon points="36,6 64,6 64,52 86,52 50,94 14,52 36,52" ${F}/>`],
      ['a-thin', '細長箭頭', `<path d="M4,50H94M80,40l14,10-14,10" ${S(3)}/>`],
    ]],
    ['對話框', '#ffffff', [
      ['b-round', '圓角對話框', `<path d="M14,10H86a10,10 0 0 1 10,10V62a10,10 0 0 1-10,10H40L22,90V72H14A10,10 0 0 1 4,62V20A10,10 0 0 1 14,10Z" ${F} stroke="#1d1d1d" stroke-width="3"/>`],
      ['b-oval', '橢圓對話框', `<path d="M50,10C76,10 96,24 96,42S76,74 50,74c-6,0-12-1-17-2L14,88l6-20C10,62 4,52 4,42 4,24 24,10 50,10Z" ${F} stroke="#1d1d1d" stroke-width="3"/>`],
      ['b-think', '思考泡泡', `<path d="M26,66a16,16 0 0 1-4-31 20,20 0 0 1 32-16 18,18 0 0 1 30,8 16,16 0 0 1 4,30 16,16 0 0 1-26,10 18,18 0 0 1-30,0Z" ${F} stroke="#1d1d1d" stroke-width="3"/><circle cx="20" cy="80" r="6" ${F} stroke="#1d1d1d" stroke-width="3"/><circle cx="9" cy="92" r="4" ${F} stroke="#1d1d1d" stroke-width="3"/>`],
      ['b-shout', '大喊對話框', `<polygon points="${star(12, 47, 34, -75)}" ${F} stroke="#1d1d1d" stroke-width="3" stroke-linejoin="round"/>`],
      ['b-rect', '方形對話框', `<path d="M4,8H96V70H56L40,92V70H4Z" ${F} stroke="#1d1d1d" stroke-width="3" stroke-linejoin="round"/>`],
      ['b-solid', '實心對話框', `<path d="M16,10H84a12,12 0 0 1 12,12V58a12,12 0 0 1-12,12H44L24,90V70H16A12,12 0 0 1 4,58V22A12,12 0 0 1 16,10Z" fill="currentColor"/>`, null, '#2a9d8f'],
      ['b-side', '側邊對話框', `<path d="M24,14H88a8,8 0 0 1 8,8V78a8,8 0 0 1-8,8H24a8,8 0 0 1-8-8V58L4,50l12-8V22a8,8 0 0 1 8-8Z" ${F} stroke="#1d1d1d" stroke-width="3" stroke-linejoin="round"/>`],
      ['b-heart', '愛心對話框', `<path d="M50,78C24,60 8,46 8,30 8,18 18,8 30,8c8,0 15,4 20,11 5-7 12-11 20-11 12,0 22,10 22,22 0,16-16,30-42,48Z" ${F} stroke="#1d1d1d" stroke-width="3"/><path d="M40,72 30,92 52,80" ${F} stroke="#1d1d1d" stroke-width="3" stroke-linejoin="round"/>`],
    ]],
    ['標籤徽章', '#d62828', [
      ['t-price', '價格吊牌', `<path d="M30,14H90V86H30L6,50Z" ${F} stroke-linejoin="round"/><circle cx="26" cy="50" r="6" fill="#fff"/>`],
      ['t-tag', '標籤', `<polygon points="5,26 75,26 95,50 75,74 5,74" ${F}/>`],
      ['t-ribbon', '緞帶標題', `<path d="M2,36H20V30H80V36H98L88,50 98,64H80V70H20V64H2L12,50Z" ${F}/><path d="M20,64V70L28,64ZM80,64V70L72,64Z" fill="#000" fill-opacity=".25"/>`, '0 0 100 100'],
      ['t-banner', '橫幅', `<path d="M6,30H94L86,50 94,70H6L14,50Z" ${F}/>`],
      ['t-flag', '三角旗', `<polygon points="10,14 90,50 10,86" ${F}/>`],
      ['t-pennant', '彩旗串', `<path d="M4,16Q50,30 96,16" fill="none" stroke="currentColor" stroke-width="2"/><g ${F}><polygon points="10,18 26,22 17,48"/><polygon points="32,24 48,26 40,52"/><polygon points="54,26 70,24 62,52"/><polygon points="76,22 92,18 85,46"/></g>`],
      ['t-burst', '爆炸徽章', `<polygon points="${star(16, 48, 38)}" ${F}/>`],
      ['t-burst2', '尖刺徽章', `<polygon points="${star(10, 48, 30)}" ${F}/>`],
      ['t-seal', '花邊圓章', `<path d="${scallop(18, 40, 7)}" ${F}/>`],
      ['t-stamp', '雙圈印章', `<circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="50" cy="50" r="34" fill="none" stroke="currentColor" stroke-width="2"/>`],
      ['t-rosette', '獎章', `<path d="M34,60 24,96 40,86 48,98 52,64ZM66,60 76,96 60,86 52,98 48,64Z" ${F}/><path d="${scallop(14, 30, 5).replace(/[\d.]+,[\d.]+/g, p => { const [x, y] = p.split(',').map(Number); return `${r2(x)},${r2(y - 12)}`; })}" ${F}/><circle cx="50" cy="38" r="22" fill="#fff" fill-opacity=".35"/>`],
      ['t-ticket', '票券', `<path d="M6,24H94V40A10,10 0 0 0 94,60V76H6V60A10,10 0 0 0 6,40Z" ${F}/><line x1="70" y1="28" x2="70" y2="72" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/>`],
      ['t-bookmark', '書籤', `<polygon points="24,6 76,6 76,94 50,74 24,94" ${F}/>`],
      ['t-corner', '角落緞帶', `<polygon points="40,0 64,0 100,36 100,60" ${F}/>`],
      ['t-shield', '盾牌', `<path d="M50,6 88,18V46C88,70 70,86 50,94 30,86 12,70 12,46V18Z" ${F}/>`],
      ['t-numc', '數字圓', `<circle cx="50" cy="50" r="40" ${F}/><circle cx="50" cy="50" r="33" fill="none" stroke="#fff" stroke-width="2.5"/>`],
      ['t-label', '圓角標籤', `<rect x="4" y="30" width="92" height="40" rx="20" fill="none" stroke="currentColor" stroke-width="4"/>`],
      ['t-sticker', '貼紙', `<path d="M10,10H90V62L62,90H10Z" ${F}/><path d="M90,62 62,62 62,90Z" fill="#000" fill-opacity=".2"/>`],
    ]],
    ['框線', '#1d1d1d', [
      ['f-rect', '方框', `<rect x="6" y="6" width="88" height="88" ${S(4)}/>`],
      ['f-round', '圓角框', `<rect x="6" y="6" width="88" height="88" rx="14" ${S(4)}/>`],
      ['f-double', '雙線框', `<rect x="5" y="5" width="90" height="90" ${S(3)}/><rect x="12" y="12" width="76" height="76" ${S(1.5)}/>`],
      ['f-dash', '虛線框', `<rect x="6" y="6" width="88" height="88" rx="6" ${S(3)} stroke-dasharray="8 6"/>`],
      ['f-corner', '四角框', `<path d="M6,26V6H26M74,6H94V26M94,74V94H74M26,94H6V74" ${S(5)}/>`],
      ['f-circle', '圓框', `<circle cx="50" cy="50" r="44" ${S(4)}/>`],
      ['f-arch', '拱門框', `<path d="M12,94V44A38,38 0 0 1 88,44V94Z" ${S(4)}/>`],
      ['f-scallop', '花邊框', `<path d="${scallop(24, 42, 5)}" ${S(3)}/>`],
      ['f-polaroid', '拍立得框', `<path d="M8,4H92V96H8ZM16,12V72H84V12Z" ${F} fill-rule="evenodd"/>`, null, '#ffffff'],
      ['f-ornate', '典雅框', `<rect x="12" y="12" width="76" height="76" ${S(2)}/><g ${F}><polygon points="12,4 20,12 12,20 4,12"/><polygon points="88,4 96,12 88,20 80,12"/><polygon points="12,80 20,88 12,96 4,88"/><polygon points="88,80 96,88 88,96 80,88"/></g>`],
      ['f-brackets', '括號框', `<path d="M24,8H10V92H24M76,8H90V92H76" ${S(5)}/>`],
      ['f-stamp', '郵票框', `<path d="M8,8H92V92H8Z" fill="none" stroke="currentColor" stroke-width="6" stroke-dasharray="0 9" stroke-linecap="round"/><rect x="16" y="16" width="68" height="68" ${S(2)}/>`],
    ]],
    ['裝飾', '#e76f51', [
      ['d-sparkle', '閃光', `<path d="M50,4C54,36 64,46 96,50 64,54 54,64 50,96 46,64 36,54 4,50 36,46 46,36 50,4Z" ${F}/>`],
      ['d-sparkles', '三顆閃光', `<g ${F}><path d="M40,10C43,34 50,40 74,44 50,48 43,54 40,78 37,54 30,48 6,44 30,40 37,34 40,10Z"/><path d="M80,52C81,62 84,65 94,66 84,67 81,70 80,80 79,70 76,67 66,66 76,65 79,62 80,52Z"/><path d="M74,6C75,13 77,15 84,16 77,17 75,19 74,26 73,19 71,17 64,16 71,15 73,13 74,6Z"/></g>`],
      ['d-shine', '亮晶晶', `<g ${S(5)}><line x1="50" y1="8" x2="50" y2="30"/><line x1="50" y1="70" x2="50" y2="92"/><line x1="8" y1="50" x2="30" y2="50"/><line x1="70" y1="50" x2="92" y2="50"/><line x1="22" y1="22" x2="34" y2="34"/><line x1="66" y1="66" x2="78" y2="78"/><line x1="78" y1="22" x2="66" y2="34"/><line x1="22" y1="78" x2="34" y2="66"/></g>`],
      ['d-rays', '放射光芒', `<g ${F}>${Array.from({ length: 12 }, (_, i) => `<polygon points="50,50 ${r2(50 + 48 * Math.cos((i * 30 - 4) * Math.PI / 180))},${r2(50 + 48 * Math.sin((i * 30 - 4) * Math.PI / 180))} ${r2(50 + 48 * Math.cos((i * 30 + 4) * Math.PI / 180))},${r2(50 + 48 * Math.sin((i * 30 + 4) * Math.PI / 180))}"/>`).join('')}</g>`],
      ['d-sun', '太陽', `<circle cx="50" cy="50" r="20" ${F}/><g ${S(6)}>${Array.from({ length: 8 }, (_, i) => { const a = (i * 45 * Math.PI) / 180; return `<line x1="${r2(50 + 30 * Math.cos(a))}" y1="${r2(50 + 30 * Math.sin(a))}" x2="${r2(50 + 44 * Math.cos(a))}" y2="${r2(50 + 44 * Math.sin(a))}"/>`; }).join('')}</g>`],
      ['d-flower', '花朵', `<g ${F}>${Array.from({ length: 5 }, (_, i) => `<ellipse cx="50" cy="26" rx="14" ry="22" transform="rotate(${i * 72} 50 50)"/>`).join('')}</g><circle cx="50" cy="50" r="12" fill="#fff"/>`],
      ['d-daisy', '小雛菊', `<g ${S(5)}>${Array.from({ length: 8 }, (_, i) => `<ellipse cx="50" cy="24" rx="9" ry="18" transform="rotate(${i * 45} 50 50)"/>`).join('')}</g><circle cx="50" cy="50" r="9" ${F}/>`],
      ['d-leaf', '葉子', `<path d="M50,94C50,94 14,70 14,40 14,20 32,6 50,6 68,6 86,20 86,40 86,70 50,94 50,94Z" ${F}/><path d="M50,90V18M50,40 34,28M50,56 30,42M50,40 66,28M50,56 70,42" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`],
      ['d-branch', '枝葉', `<path d="M10,90C40,70 60,40 88,10" ${S(3)}/><g ${F}><ellipse cx="34" cy="62" rx="12" ry="5" transform="rotate(-70 34 62)"/><ellipse cx="44" cy="74" rx="12" ry="5" transform="rotate(-10 44 74)"/><ellipse cx="54" cy="40" rx="12" ry="5" transform="rotate(-70 54 40)"/><ellipse cx="66" cy="52" rx="12" ry="5" transform="rotate(-10 66 52)"/><ellipse cx="72" cy="22" rx="12" ry="5" transform="rotate(-70 72 22)"/><ellipse cx="84" cy="32" rx="12" ry="5" transform="rotate(-10 84 32)"/></g>`],
      ['d-heart-line', '愛心線條', `<path d="M50,84C24,64 10,50 10,34 10,22 20,12 32,12c8,0 14,4 18,10 4-6 10-10 18-10 12,0 22,10 22,22 0,16-14,30-40,50Z" ${S(5)}/>`],
      ['d-hearts', '小愛心群', `<g ${F}><path d="M30,60C16,50 8,43 8,34 8,27 14,22 20,22c4,0 8,2 10,6 2-4 6-6 10-6 6,0 12,5 12,12 0,9-8,16-22,26Z"/><path d="M72,44C62,37 56,32 56,25 56,20 60,16 65,16c3,0 5,2 7,4 2-2 4-4 7-4 5,0 9,4 9,9 0,7-6,12-16,19Z"/><path d="M66,90C59,85 55,81 55,76 55,73 57,70 61,70c2,0 4,1 5,3 1-2 3-3 5-3 4,0 6,3 6,6 0,5-4,9-11,14Z"/></g>`],
      ['d-confetti', '彩色紙片', `<g ${F}><rect x="12" y="18" width="10" height="5" transform="rotate(30 17 20)"/><rect x="70" y="12" width="10" height="5" transform="rotate(-25 75 14)"/><rect x="40" y="40" width="10" height="5" transform="rotate(60 45 42)"/><rect x="82" y="58" width="10" height="5" transform="rotate(15 87 60)"/><rect x="18" y="72" width="10" height="5" transform="rotate(-40 23 74)"/><circle cx="56" cy="20" r="3.5"/><circle cx="30" cy="48" r="3.5"/><circle cx="66" cy="78" r="3.5"/><circle cx="88" cy="34" r="3.5"/><circle cx="46" cy="88" r="3.5"/></g><g ${S(3)}><path d="M60,52c4-4 8,4 12,0"/><path d="M8,40c4-4 8,4 12,0"/></g>`],
      ['d-dots', '圓點格', dots(5, 5, 20, 4, 10, 10)],
      ['d-halftone', '漸層網點', `<g ${F}>${Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => `<circle cx="${10 + j * 16}" cy="${10 + i * 16}" r="${r2(1 + (i + j) * 0.65)}"/>`).join('')).join('')}</g>`],
      ['d-stripes', '斜紋', `<g ${S(6)}>${[-72, -48, -24, 0, 24, 48, 72].map(c => `<line x1="${Math.max(4, 4 + c)}" y1="${Math.max(4, 4 + c) - c}" x2="${Math.min(96, 96 + c)}" y2="${Math.min(96, 96 + c) - c}"/>`).join('')}</g>`],
      ['d-waves', '波浪紋', `<g ${S(4)}><path d="${wave(4, 96, 30, 8, 6)}"/><path d="${wave(4, 96, 50, 8, 6)}"/><path d="${wave(4, 96, 70, 8, 6)}"/></g>`],
      ['d-rainbow', '彩虹弧', `<g fill="none" stroke="currentColor" stroke-width="8"><path d="M10,80A40,40 0 0 1 90,80"/><path d="M24,80A26,26 0 0 1 76,80" opacity=".7"/><path d="M38,80A12,12 0 0 1 62,80" opacity=".45"/></g>`],
      ['d-moon', '月亮', `<path d="M64,8A42,42 0 1 0 92,70 34,34 0 1 1 64,8Z" ${F}/>`],
      ['d-cloud2', '雲朵線條', `<path d="M24,74a16,16 0 0 1-2-32 22,22 0 0 1 42-8 16,16 0 0 1 20,14 14,14 0 0 1-2,26Z" ${S(4)}/>`],
      ['d-splash', '潑墨', `<path d="M50,14c6,0 6,14 12,16s14-10 18-6-6,14-2,20 16,2 16,8-14,6-14,12 10,14 6,18-14-4-18,2-2,16-8,16-6-14-12-16-14,10-18,6 6-14 2-20-16-2-16-8 14-6 14-12-10-14-6-18 14,4 18-2S44,14 50,14Z" ${F}/>`],
      ['d-scribble', '塗鴉圈', `<path d="M70,22C50,10 16,18 12,44S36,88 62,82 92,52 80,30 46,16 30,26" ${S(4)}/>`],
      ['d-swirl', '漩渦', `<path d="M50,50c0-4 6-4 6,0 0,8-12,8-12,0 0-12 18-12 18,0 0,16-24,16-24,0 0-20 30-20 30,0 0,24-36,24-36,0" ${S(4)}/>`],
      ['d-plus', '加號點綴', `<g ${S(6)}><path d="M20,10V30M10,20H30M74,26V42M66,34H82M46,64V84M36,74H56M84,74V86M78,80H90"/></g>`],
      ['d-circles', '同心圓', `<g fill="none" stroke="currentColor" stroke-width="3"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="30"/><circle cx="50" cy="50" r="18"/><circle cx="50" cy="50" r="6" fill="currentColor"/></g>`],
    ]],
  ];

  // 圖示（Lucide）併到同一個清單，分類加上「圖示：」
  const ALL = [];
  GROUPS.forEach(([g, color, items]) => items.forEach(([id, name, body, vb, c]) =>
    ALL.push({ id, name, group: g, color: c || color, vb: vb || '0 0 100 100', body })));
  (typeof ICONS !== 'undefined' ? ICONS : []).forEach(([g, items]) => items.forEach(([id, name, body]) =>
    ALL.push({ id: 'i-' + id, name, group: '圖示・' + g, color: '#1d1d1d', vb: '0 0 24 24', body, icon: true })));

  const svg = (a, color) => {
    const attrs = a.icon ? ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' : '';
    const s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${a.vb}"${attrs}>${a.body}</svg>`;
    return color ? s.replace(/currentColor/g, color) : s;
  };
  const find = id => ALL.find(a => a.id === id) || null;
  const groups = () => [...new Set(ALL.map(a => a.group))];
  function search(q) {
    q = q.trim();
    if (!q) return [];
    return ALL.filter(a => a.name.includes(q) || a.group.includes(q));
  }
  return { ALL, svg, find, groups, search };
})();
