// 進階範本：JSON 圖層結構（背景、照片框、色塊、圖示、文字、QR Code、Logo），每款 3～5 組配色，可切換尺寸自動重排。
// 設計座標：海報類 1080×1350（IG 4:5），名片 900×540（90×54mm 完成尺寸）。x、y 是物件中心。
// zone 分區：head 標題區、hero 主視覺、body 內容、foot 底部、full 滿版（背景、滿版照片、遮罩）。
// 換尺寸時：直式海報依寬度縮放，多出來的高度平均分配給各區；橫式（FB）主視覺放左邊、文字區疊在右邊。
const Pro = (() => {
  const SIZES = {
    ig45: { label: 'IG 貼文', sub: '1080×1350', unit: 'px', w: 1080, h: 1350 },
    story: { label: 'IG 限動', sub: '1080×1920', unit: 'px', w: 1080, h: 1920 },
    fb: { label: 'FB 貼文', sub: '1200×630', unit: 'px', w: 1200, h: 630 },
    a4: { label: 'A4 海報', sub: '210×297mm', unit: 'mm', w: 210, h: 297 },
    card: { label: '名片', sub: '90×54mm＋出血', unit: 'mm', w: 90, h: 54, bleed: 3 },
  };
  const POSTER_SIZES = ['ig45', 'story', 'fb', 'a4'];
  const F = {
    hei: 'Noto Sans TC', serif: 'Noto Serif TC', chei: 'Chiron Hei HK', ground: 'Chiron GoRound TC', sung: 'Chiron Sung HK',
    kai: 'LXGW WenKai TC', cute: 'Huninn', iansui: 'Iansui', mont: 'Montserrat', bebas: 'Bebas Neue', anton: 'Anton',
    playfair: 'Playfair Display', pacifico: 'Pacifico',
  };
  // 圖層建構
  const T = (zone, text, x, y, size, o = {}) => ({ type: 'text', zone, text, x, y, size, ...o });
  const R = (zone, x, y, w, h, color, o = {}) => ({ type: 'shape', shape: 'rect', zone, x, y, w, h, color, ...o });
  const O = (zone, x, y, d, color, o = {}) => ({ type: 'shape', shape: 'circle', zone, x, y, w: d, h: d, color, ...o });
  const P = (zone, x, y, w, h, kw, fb, o = {}) => ({ type: 'photo', zone, x, y, w, h, kw, fb, ...o });
  const I = (zone, id, x, y, s, color, o = {}) => ({ type: 'icon', zone, id, x, y, s, color, ...o });
  const S = (zone, name, x, y, s, o = {}) => ({ type: 'sticker', zone, name, x, y, s, ...o });
  const Q = (zone, x, y, s, o = {}) => ({ type: 'qr', zone, x, y, s, url: 'https://example.com', ...o });
  const L = (zone, x, y, s, o = {}) => ({ type: 'logo', zone, x, y, s, ...o });
  const pal = (name, bg, primary, accent, text, soft, light = '#ffffff') => ({ name, bg, primary, accent, text, soft, light });
  const SH = { color: 'rgba(0,0,0,0.35)', blur: 18, x: 0, y: 6 };
  const SOFT = { color: 'rgba(0,0,0,0.12)', blur: 24, x: 0, y: 8 };
  const row = (zone, icon, text, x, y, size, color = 'text', icolor = 'primary', o = {}) => [
    I(zone, icon, x, y, size * 1.2, icolor), T(zone, text, x + size * 1.1, y, size, { align: 'left', color, ...o }),
  ];

  const W = [
    // ================= 餐飲 =================
    { id: 'pro-food-01', cat: 'food', name: '新品上市', size: 'ig45',
      palettes: [pal('芒果黃', '#fffaf0', '#e85d04', '#ffba08', '#3d2600', '#ffe8c2'), pal('莓果粉', '#fff5f7', '#d6336c', '#ff8fab', '#4a1028', '#ffd6e0'), pal('抹茶綠', '#f5faf3', '#2d6a4f', '#95d5b2', '#1b3a2b', '#d8f3dc'), pal('夜幕藍', '#f3f6fb', '#1d3557', '#e63946', '#14213d', '#dbe6f4')],
      bg: { fill: 'bg' },
      layers: [
        P('hero', 540, 450, 1080, 900, 'mango shaved ice', 'shaved-ice', { grow: true }),
        R('hero', 540, 905, 1300, 130, 'bg', { angle: -4, land: false }),
        T('head', 'NEW ARRIVAL', 70, 100, 34, { font: F.mont, weight: 700, color: 'light', sp: 400, align: 'left', shadow: SH }),
        T('head', '夏日限定', 70, 175, 72, { font: F.chei, weight: 900, color: 'light', align: 'left', shadow: SH }),
        O('hero', 900, 720, 240, 'accent', { shadow: SOFT }),
        T('hero', '嚐鮮價', 900, 660, 32, { weight: 900, color: 'text' }),
        T('hero', '$129', 900, 735, 92, { font: F.bebas, color: 'text', role: 'price' }),
        T('body', '芒果綿綿冰', 540, 990, 120, { font: F.chei, weight: 900, color: 'primary', role: 'title', maxW: 960 }),
        T('body', '愛文芒果 × 手工煉乳 × 綿綿冰', 540, 1090, 42, { color: 'text', role: 'sub', maxW: 940 }),
        T('body', '6/1－8/31 全店供應', 540, 1150, 34, { color: 'text', op: 0.7 }),
        R('foot', 540, 1290, 1080, 120, 'primary'),
        T('foot', '小島冰菓室｜台中市西區範例路 12 號', 70, 1290, 34, { align: 'left', color: 'light', weight: 700, maxW: 800 }),
        Q('foot', 990, 1290, 96),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 0, 1080, 940], body: [0, 940, 1080, 260], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-food-02', cat: 'food', name: '套餐價目', size: 'ig45',
      palettes: [pal('經典紅', '#fbf6ef', '#c1121f', '#f4a261', '#2b1d14', '#f3e3d3'), pal('木質棕', '#f7f1e8', '#7f5539', '#ddb892', '#2b2118', '#ede0d4'), pal('海軍藍', '#f2f5f9', '#1d3557', '#f4a261', '#14213d', '#dde6f0')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'SET MENU', 540, 85, 34, { font: F.mont, weight: 700, color: 'accent', sp: 500 }),
        T('head', '超值套餐', 540, 165, 96, { font: F.serif, weight: 900, color: 'text', role: 'title' }),
        R('head', 540, 232, 120, 6, 'accent'),
        ...[['A', '經典牛肉堡套餐', '牛肉堡＋薯條＋紅茶', '$189', 'burger meal', 'hamburger'],
          ['B', '酥脆炸雞套餐', '雞腿 2 隻＋玉米濃湯＋可樂', '$219', 'fried chicken', 'poultry-leg'],
          ['C', '雙人分享餐', '雙堡＋大薯＋雞塊＋飲料 2 杯', '$399', 'fast food', 'french-fries']].flatMap(([k, n, d, p, kw, fb], i) => {
          const y = 370 + i * 200;
          return [
            R('hero', 540, y, 960, 172, 'light', { radius: 28, shadow: SOFT }),
            P('hero', 170, y, 136, 136, kw, fb, { mask: 'circle' }),
            T('hero', `${k}｜${n}`, 270, y - 32, 44, { align: 'left', font: F.chei, weight: 900, color: 'text', maxW: 520 }),
            T('hero', d, 270, y + 30, 30, { align: 'left', color: 'text', op: 0.7, maxW: 500 }),
            T('hero', p, 990, y, 64, { align: 'right', font: F.bebas, color: 'primary', role: 'price' }),
          ];
        }),
        R('body', 540, 1000, 720, 104, 'primary', { radius: 52 }),
        T('body', '加 $30 飲料升級大杯', 540, 1000, 42, { weight: 900, color: 'light', role: 'button' }),
        T('body', '套餐皆附沾醬一份，內用外帶同價', 540, 1110, 32, { color: 'text', op: 0.7 }),
        I('foot', 'i-clock', 300, 1270, 40, 'primary'),
        T('foot', '好食堂｜營業 11:00－21:00', 340, 1270, 34, { align: 'left', color: 'text', weight: 700 }),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 650], body: [0, 910, 1080, 260], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-food-03', cat: 'food', name: '早餐店菜單', size: 'ig45',
      palettes: [pal('晨光黃', '#fff6d8', '#e76f00', '#2a9d8f', '#3a2a10', '#ffe7a8'), pal('奶油白', '#fffdf7', '#b5651d', '#6b8f71', '#3b2a1e', '#f3e6cf'), pal('薄荷綠', '#effaf5', '#1f7a5c', '#f4a261', '#163a2e', '#cfeee0')],
      bg: { fill: 'bg' },
      layers: [
        S('head', 'cooking', 150, 140, 170),
        T('head', '早安！', 270, 95, 52, { align: 'left', font: F.ground, weight: 900, color: 'primary' }),
        T('head', '晨間早餐店', 270, 180, 92, { align: 'left', font: F.ground, weight: 900, color: 'text', role: 'title' }),
        ...[['蛋餅', 270, [['原味蛋餅', 30], ['招牌蛋餅', 45], ['起司蛋餅', 40], ['鮪魚蛋餅', 45], ['玉米蛋餅', 40]]],
          ['吐司・漢堡', 810, [['火腿蛋吐司', 35], ['肉鬆蛋吐司', 35], ['豬排蛋吐司', 55], ['卡啦雞腿堡', 65], ['培根蛋堡', 50]]]].flatMap(([h, cx, items]) => [
          R('hero', cx, 320, 300, 72, 'primary', { radius: 36 }),
          T('hero', h, cx, 320, 38, { font: F.ground, weight: 900, color: 'light' }),
          ...items.flatMap(([n, p], i) => {
            const y = 415 + i * 78;
            return [
              T('hero', n, cx - 230, y, 38, { align: 'left', weight: 700, color: 'text' }),
              T('hero', '$' + p, cx + 230, y, 40, { align: 'right', font: F.bebas, color: 'primary' }),
              R('hero', cx, y + 33, 460, 2, 'text', { op: 0.15 }),
            ];
          }),
        ]),
        R('body', 540, 860, 300, 72, 'accent', { radius: 36 }),
        T('body', '飲料', 540, 860, 38, { font: F.ground, weight: 900, color: 'light' }),
        T('body', '紅茶 20｜奶茶 25｜豆漿 25｜鮮奶茶 40｜美式 45', 540, 950, 36, { color: 'text', weight: 700, maxW: 980 }),
        T('body', '大杯 +10 元・內用請先點餐', 540, 1020, 32, { color: 'text', op: 0.7 }),
        R('foot', 540, 1290, 1080, 120, 'primary'),
        T('foot', '營業 06:00－12:30｜週一公休｜電話 04-0000-0000', 540, 1290, 32, { color: 'light', weight: 700, maxW: 980 }),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 560], body: [0, 820, 1080, 260], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-food-04', cat: 'food', name: '限時優惠', size: 'ig45',
      palettes: [pal('咖啡金', '#1f1a17', '#c8553d', '#ffd166', '#120d0a', '#3a2e27'), pal('莓紅', '#22121a', '#e63946', '#ffb4a2', '#140a0f', '#3a1f2b'), pal('湖水綠', '#0f2421', '#2a9d8f', '#e9c46a', '#081412', '#1f3d39')],
      bg: { fill: 'bg' },
      layers: [
        P('full', 540, 675, 1080, 1350, 'iced latte', 'hot-beverage'),
        R('full', 540, 675, 1080, 1350, 'text', { op: 0.55 }),
        T('head', 'LIMITED TIME', 540, 140, 38, { font: F.mont, weight: 700, color: 'accent', sp: 500 }),
        T('hero', '第二杯', 540, 430, 150, { font: F.chei, weight: 900, color: 'light', shadow: SH }),
        T('hero', '半價', 540, 650, 270, { font: F.chei, weight: 900, color: 'accent', shadow: SH, role: 'title' }),
        T('body', '全品項咖啡・茶飲適用', 540, 940, 48, { weight: 700, color: 'light' }),
        R('body', 540, 1060, 560, 100, 'accent', { radius: 50 }),
        T('body', '只到 6/30（日）', 540, 1060, 46, { weight: 900, color: 'text', role: 'button' }),
        T('foot', '日日咖啡｜台北市範例路 88 號', 540, 1270, 32, { color: 'light', op: 0.9 }),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 620], body: [0, 880, 1080, 300], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-food-05', cat: 'food', name: '節慶活動', size: 'ig45',
      palettes: [pal('月夜藍', '#1d3557', '#1d3557', '#f4c95d', '#0b1320', '#2a4a7a'), pal('柿子紅', '#7f1d1d', '#7f1d1d', '#fbbf24', '#2b0a0a', '#9b2c2c'), pal('森林綠', '#1b4332', '#1b4332', '#f2cc8f', '#081c15', '#2d6a4f')],
      bg: { fill: 'primary', grad: 'text' },
      layers: [
        O('head', 860, 170, 250, 'accent', { op: 0.95, shadow: { color: 'rgba(255,220,120,0.6)', blur: 60, x: 0, y: 0 } }),
        T('head', '中秋節限定', 70, 110, 46, { align: 'left', font: F.iansui, color: 'accent' }),
        T('head', '烤肉派對組', 70, 205, 104, { align: 'left', font: F.sung, weight: 900, color: 'light', role: 'title', maxW: 680 }),
        P('hero', 540, 590, 760, 600, 'barbecue grill', 'cut-of-meat', { mask: 'arch', stroke: { color: 'accent', width: 8 } }),
        S('hero', 'moon-cake', 210, 820, 170),
        S('hero', 'red-paper-lantern', 890, 420, 150),
        T('body', '牛小排・松阪豬・雞腿串・烤時蔬', 540, 960, 42, { color: 'light', maxW: 980 }),
        T('body', '4 人份 $1,280', 540, 1055, 84, { font: F.chei, weight: 900, color: 'accent', role: 'price' }),
        T('body', '9/10 前預訂享 9 折', 540, 1140, 36, { color: 'light', op: 0.85 }),
        T('foot', '預訂專線 0000-000-000｜可宅配', 540, 1280, 34, { color: 'light', weight: 700 }),
      ],
      zones: { head: [0, 0, 1080, 290], hero: [0, 290, 1080, 600], body: [0, 890, 1080, 300], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-food-06', cat: 'food', name: '開幕', size: 'ig45',
      palettes: [pal('喜氣紅', '#fff8f0', '#d62828', '#fcbf49', '#2b1a12', '#ffe5cc'), pal('清新綠', '#f4faf4', '#2a9d8f', '#f4a261', '#1d2d2b', '#d8efe9'), pal('質感黑', '#f5f3ef', '#1f1f1f', '#c9a55c', '#111111', '#e7e2d8')],
      bg: { fill: 'bg' },
      layers: [
        S('head', 'party-popper', 140, 150, 160),
        S('head', 'confetti-ball', 940, 150, 140),
        T('head', 'GRAND OPENING', 540, 95, 40, { font: F.mont, weight: 700, color: 'primary', sp: 300 }),
        T('head', '盛大開幕', 540, 195, 120, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        P('hero', 540, 565, 900, 560, 'cafe interior', 'house', { mask: 'round', radius: 40, shadow: SOFT }),
        O('hero', 880, 330, 230, 'primary', { shadow: SOFT }),
        T('hero', '全品項\n8 折', 880, 330, 54, { font: F.chei, weight: 900, color: 'light', lh: 1.05 }),
        T('body', '2027.3.1（一）起連續三天', 540, 955, 52, { font: F.chei, weight: 900, color: 'primary' }),
        T('body', '開幕前 100 名送限量帆布袋', 540, 1035, 40, { color: 'text' }),
        I('foot', 'i-map-pin', 80, 1270, 44, 'primary'),
        T('foot', '台北市大安區範例路 100 號', 115, 1270, 36, { align: 'left', color: 'text', weight: 700, maxW: 700 }),
        Q('foot', 975, 1265, 130),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 600], body: [0, 870, 1080, 320], foot: [0, 1190, 1080, 160] } },

    { id: 'pro-food-07', cat: 'food', name: '外送', size: 'ig45',
      palettes: [pal('活力橘', '#f77f00', '#f77f00', '#fcbf49', '#2b1600', '#ffd8a8'), pal('外送綠', '#2a9d8f', '#2a9d8f', '#e9c46a', '#0f2f2b', '#bfe6df'), pal('莓果紫', '#6a4c9c', '#6a4c9c', '#ffd166', '#21143a', '#d9cdee')],
      bg: { fill: 'primary' },
      layers: [
        T('head', '外送到府', 70, 140, 120, { align: 'left', font: F.chei, weight: 900, color: 'light', role: 'title' }),
        T('head', 'DELIVERY', 75, 235, 42, { align: 'left', font: F.mont, weight: 700, color: 'accent', sp: 400 }),
        S('head', 'delivery-truck', 900, 170, 210),
        P('hero', 540, 590, 560, 560, 'bento box', 'bento-box', { mask: 'circle', stroke: { color: 'light', width: 14 } }),
        O('hero', 850, 780, 230, 'accent', { shadow: SOFT }),
        T('hero', '滿 $300\n免運', 850, 780, 50, { font: F.chei, weight: 900, color: 'text', lh: 1.05 }),
        R('body', 310, 990, 420, 110, 'light', { radius: 55 }),
        I('body', 'i-phone', 165, 990, 50, 'primary'),
        T('body', '電話訂購', 340, 990, 44, { font: F.chei, weight: 900, color: 'primary', role: 'button' }),
        R('body', 770, 990, 420, 110, 'accent', { radius: 55 }),
        I('body', 'i-message-circle', 625, 990, 50, 'text'),
        T('body', 'LINE 點餐', 800, 990, 44, { font: F.chei, weight: 900, color: 'text', role: 'button' }),
        T('body', '0000-000-000｜LINE ID：@example', 540, 1110, 36, { color: 'light', weight: 700 }),
        T('foot', '好便當｜外送 3 公里內・11:00－14:00', 70, 1275, 32, { align: 'left', color: 'light', maxW: 760 }),
        Q('foot', 985, 1265, 130),
      ],
      zones: { head: [0, 0, 1080, 290], hero: [0, 290, 1080, 610], body: [0, 900, 1080, 290], foot: [0, 1190, 1080, 160] } },

    { id: 'pro-food-08', cat: 'food', name: '會員集點', size: 'ig45',
      palettes: [pal('咖啡棕', '#f6efe6', '#7f5539', '#e9c46a', '#2b2118', '#ead7c0'), pal('粉嫩', '#fff1f4', '#e05780', '#ffd166', '#4a1b2b', '#ffd6e0'), pal('天空藍', '#eef5fc', '#2667ff', '#ffc914', '#141b33', '#d6e4ff')],
      bg: { fill: 'bg' },
      layers: [
        T('head', '集點卡', 540, 115, 110, { font: F.ground, weight: 900, color: 'primary', role: 'title' }),
        T('head', '每消費 $100 集 1 點', 540, 210, 42, { color: 'text', weight: 700 }),
        R('hero', 540, 555, 940, 560, 'light', { radius: 40, shadow: SOFT }),
        ...Array.from({ length: 10 }, (_, i) => {
          const x = 220 + (i % 5) * 160, y = i < 5 ? 450 : 620;
          return i === 0 ? S('hero', 'hot-beverage', x, y, 110)
            : i === 4 ? O('hero', x, y, 120, 'accent', { op: 0.9 }) : O('hero', x, y, 120, 'soft', { stroke: { color: 'primary', width: 4 } });
        }),
        T('hero', '5', 860, 450, 56, { font: F.bebas, color: 'text' }),
        T('hero', '第 5 點送甜點一份・集滿 10 點送招牌飲品', 540, 770, 34, { color: 'text', maxW: 860 }),
        T('body', '加入會員再送 50 點', 70, 955, 60, { align: 'left', font: F.chei, weight: 900, color: 'primary', maxW: 640 }),
        T('body', '掃描右邊 QR Code 立即加入', 70, 1035, 36, { align: 'left', color: 'text' }),
        Q('body', 900, 1000, 190),
        R('foot', 540, 1290, 1080, 120, 'primary'),
        T('foot', '日日咖啡｜點數有效期限一年', 540, 1290, 34, { color: 'light', weight: 700 }),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 600], body: [0, 860, 1080, 300], foot: [0, 1230, 1080, 120] } },

    // ================= 電商 =================
    { id: 'pro-shop-01', cat: 'shop', name: '商品主打', size: 'ig45',
      palettes: [pal('純淨藍', '#f2f6fb', '#2b59c3', '#ff8fab', '#14213d', '#dbe6f7'), pal('奶茶棕', '#f8f2ec', '#9c6644', '#e9c46a', '#2b2118', '#eadbc8'), pal('森林綠', '#f1f7f2', '#2d6a4f', '#f4a261', '#1b3a2b', '#d8f3dc'), pal('玫瑰粉', '#fff4f6', '#c9184a', '#ffb703', '#3d0c1c', '#ffd6e0')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'BEST SELLER', 70, 100, 34, { align: 'left', font: F.mont, weight: 700, color: 'primary', sp: 400 }),
        T('head', '極淨保濕精華液', 70, 185, 86, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title', maxW: 940 }),
        O('hero', 540, 590, 620, 'soft'),
        P('hero', 540, 590, 540, 540, 'skincare serum bottle', 'lotion-bottle', { mask: 'circle' }),
        R('hero', 880, 370, 240, 80, 'accent', { radius: 40 }),
        T('hero', '熱銷 No.1', 880, 370, 34, { weight: 900, color: 'light' }),
        ...[['i-droplet', '72 小時保濕', 200], ['i-leaf', '天然植萃', 540], ['i-shield-check', '敏感肌可用', 880]].flatMap(([ic, s, x]) => [
          I('body', ic, x, 955, 64, 'primary'), T('body', s, x, 1035, 34, { weight: 700, color: 'text' }),
        ]),
        T('foot', '$1,280', 70, 1235, 100, { align: 'left', font: F.bebas, color: 'primary', role: 'price' }),
        T('foot', '原價 $1,680', 75, 1310, 30, { align: 'left', color: 'text', op: 0.6 }),
        R('foot', 850, 1260, 340, 104, 'primary', { radius: 52 }),
        T('foot', '立即購買', 850, 1260, 42, { weight: 900, color: 'light', role: 'button' }),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 640], body: [0, 900, 1080, 260], foot: [0, 1160, 1080, 190] } },

    { id: 'pro-shop-02', cat: 'shop', name: '折扣倒數', size: 'ig45',
      palettes: [pal('閃電紅', '#d00000', '#d00000', '#ffba08', '#370617', '#ffccd5'), pal('午夜紫', '#3c096c', '#5a189a', '#ff9e00', '#10002b', '#e0c3fc'), pal('黑金', '#1a1a1a', '#2b2b2b', '#e9c46a', '#0d0d0d', '#e5e5e5')],
      bg: { fill: 'primary', grad: 'text' },
      layers: [
        T('head', 'FLASH SALE', 540, 100, 42, { font: F.mont, weight: 700, color: 'accent', sp: 500 }),
        T('head', '限時 48 小時', 540, 200, 104, { font: F.chei, weight: 900, color: 'light', role: 'title' }),
        ...[['02', '天'], ['12', '時'], ['30', '分']].flatMap(([n, u], i) => {
          const x = 270 + i * 270;
          return [R('hero', x, 400, 220, 200, 'light', { radius: 24, shadow: SH }), T('hero', n, x, 395, 120, { font: F.bebas, color: 'primary' }), T('hero', u, x, 540, 36, { weight: 700, color: 'light' })];
        }),
        P('hero', 540, 760, 560, 330, 'sneakers', 'running-shoe', { mask: 'round', radius: 30 }),
        T('body', '全館 5 折起', 540, 1000, 112, { font: F.chei, weight: 900, color: 'accent', role: 'price' }),
        T('body', '結帳輸入 FLASH50 再折 $50', 540, 1105, 40, { color: 'light', weight: 700 }),
        R('foot', 540, 1255, 560, 112, 'accent', { radius: 56 }),
        T('foot', '立即搶購 →', 540, 1255, 48, { weight: 900, color: 'text', role: 'button' }),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 660], body: [0, 930, 1080, 230], foot: [0, 1170, 1080, 180] } },

    { id: 'pro-shop-03', cat: 'shop', name: '多商品組合', size: 'ig45',
      palettes: [pal('溫暖米', '#f7f3ee', '#e76f51', '#2a9d8f', '#264653', '#efe5da'), pal('冷靜灰', '#f1f3f5', '#343a40', '#fab005', '#212529', '#e1e5ea'), pal('清爽藍', '#eef6fb', '#1971c2', '#ff922b', '#102a43', '#d0e6f6')],
      bg: { fill: 'bg' },
      layers: [
        T('head', '人氣組合', 540, 115, 104, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        T('head', '三件一起買更划算', 540, 210, 42, { color: 'primary', weight: 700 }),
        ...[['帆布托特包', '$590', 'canvas tote bag', 'handbag'], ['經典棒球帽', '$490', 'baseball cap', 'billed-cap'], ['純棉短襪三入', '$290', 'cotton socks', 'socks']].flatMap(([n, p, kw, fb], i) => {
          const x = 195 + i * 345;
          return [
            R('hero', x, 560, 310, 520, 'light', { radius: 30, shadow: SOFT }),
            P('hero', x, 475, 270, 270, kw, fb, { mask: 'round', radius: 22 }),
            T('hero', n, x, 680, 36, { font: F.chei, weight: 900, color: 'text', maxW: 280 }),
            T('hero', p, x, 755, 48, { font: F.bebas, color: 'primary' }),
          ];
        }),
        T('body', '組合價', 540, 920, 44, { color: 'text', weight: 700 }),
        T('body', '$1,199', 540, 1025, 140, { font: F.bebas, color: 'primary', role: 'price' }),
        T('body', '原價 $1,370，現省 $171', 540, 1120, 34, { color: 'text', op: 0.7 }),
        R('foot', 540, 1260, 520, 104, 'primary', { radius: 52 }),
        T('foot', '加入購物車', 540, 1260, 42, { weight: 900, color: 'light', role: 'button' }),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 580], body: [0, 850, 1080, 310], foot: [0, 1180, 1080, 170] } },

    { id: 'pro-shop-04', cat: 'shop', name: '新品預購', size: 'ig45',
      palettes: [pal('科技藍', '#f4f6fa', '#1b263b', '#00b4d8', '#0d1b2a', '#dfe7f1'), pal('珊瑚橘', '#fff6f2', '#e85d04', '#023e8a', '#331a0a', '#ffe1d1'), pal('薰衣草', '#f7f4fc', '#5a189a', '#ffb703', '#240046', '#e6dcf5')],
      bg: { fill: 'bg' },
      layers: [
        R('full', 540, 430, 1080, 860, 'primary', { land: false }),
        R('full', 254, 675, 508, 1350, 'primary', { port: false }), // 橫式（FB）：深色只放左半邊照片後面
        T('head', 'PRE-ORDER', 70, 100, 38, { align: 'left', font: F.mont, weight: 700, color: 'accent', sp: 400 }),
        T('head', '新品預購中', 70, 195, 100, { align: 'left', font: F.chei, weight: 900, color: 'light', landColor: 'text', role: 'title' }),
        P('hero', 540, 580, 680, 520, 'wireless headphones', 'headphone', { mask: 'round', radius: 36, shadow: SH }),
        T('body', '無線降噪耳機 Air 2', 540, 965, 68, { font: F.chei, weight: 900, color: 'text', maxW: 980 }),
        T('body', '預購享 85 折｜加贈收納盒｜7/15 起陸續出貨', 540, 1050, 36, { color: 'text', maxW: 980 }),
        T('foot', '預購價 $2,490', 70, 1250, 68, { align: 'left', font: F.chei, weight: 900, color: 'primary', role: 'price', maxW: 600 }),
        R('foot', 860, 1250, 320, 104, 'accent', { radius: 52 }),
        T('foot', '立即預購', 860, 1250, 42, { weight: 900, color: 'light', role: 'button' }),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 610], body: [0, 880, 1080, 290], foot: [0, 1170, 1080, 180] } },

    { id: 'pro-shop-05', cat: 'shop', name: '買一送一', size: 'ig45',
      palettes: [pal('檸檬黃', '#ffe66d', '#ff6b6b', '#4ecdc4', '#292f36', '#fff3b0'), pal('薄荷', '#c7f9cc', '#2d6a4f', '#ff8fab', '#081c15', '#e9fbea'), pal('蜜桃', '#ffd6c9', '#e63946', '#1d3557', '#2b0f0f', '#ffece5')],
      bg: { fill: 'bg' },
      layers: [
        T('head', '買一送一', 540, 125, 128, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        T('head', 'BUY 1 GET 1 FREE', 540, 225, 42, { font: F.mont, weight: 700, color: 'primary', sp: 300 }),
        P('hero', 290, 560, 400, 400, 'bubble tea cup', 'bubble-tea', { mask: 'circle', stroke: { color: 'light', width: 12 } }),
        T('hero', '+', 540, 550, 140, { font: F.anton, color: 'primary' }),
        P('hero', 790, 560, 400, 400, 'bubble tea cup', 'bubble-tea', { mask: 'circle', stroke: { color: 'light', width: 12 } }),
        T('body', '鮮奶茶系列 任選', 540, 900, 70, { font: F.chei, weight: 900, color: 'text' }),
        T('body', '每週三限定・每人限購 2 組', 540, 990, 38, { color: 'text', op: 0.75 }),
        R('foot', 540, 1210, 640, 116, 'primary', { radius: 58, shadow: SOFT }),
        T('foot', '第二杯免費', 540, 1210, 52, { weight: 900, color: 'light', role: 'button' }),
        T('foot', '茶好喝・全台門市', 540, 1310, 30, { color: 'text', op: 0.7 }),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 560], body: [0, 840, 1080, 280], foot: [0, 1120, 1080, 230] } },

    { id: 'pro-shop-06', cat: 'shop', name: '免運', size: 'ig45',
      palettes: [pal('海洋藍', '#eef6ff', '#0077b6', '#ffb703', '#03045e', '#caf0f8'), pal('活力橘', '#fff4e6', '#e8590c', '#1098ad', '#341a07', '#ffe0c2'), pal('清新綠', '#effaf3', '#2b9348', '#f9c74f', '#0b2d17', '#d3f2dc')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'FREE SHIPPING', 540, 100, 38, { font: F.mont, weight: 700, color: 'primary', sp: 400 }),
        T('head', '全館免運', 540, 205, 124, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        O('hero', 540, 580, 560, 'soft'),
        S('hero', 'delivery-truck', 540, 590, 400),
        S('hero', 'package', 830, 400, 140, { angle: 12 }),
        T('body', '滿 $499 即享免運', 540, 950, 80, { font: F.chei, weight: 900, color: 'primary', role: 'price' }),
        T('body', '超商取貨・宅配到府都免運', 540, 1045, 40, { color: 'text' }),
        R('foot', 540, 1270, 1080, 160, 'primary'),
        T('foot', '活動期間 7/1－7/31｜YOUR BRAND 官方商城', 540, 1270, 36, { color: 'light', weight: 700, maxW: 980 }),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 600], body: [0, 880, 1080, 300], foot: [0, 1190, 1080, 160] } },

    { id: 'pro-shop-07', cat: 'shop', name: '評價好評', size: 'ig45',
      palettes: [pal('奶油', '#fbf7f0', '#bc6c25', '#f4a261', '#283618', '#efe3d0'), pal('柔粉', '#fff5f7', '#c9184a', '#ffb703', '#3d0c1c', '#ffe0e6'), pal('灰藍', '#f3f6f9', '#3d5a80', '#ee6c4d', '#1b263b', '#e0e8f0')],
      bg: { fill: 'bg' },
      layers: [
        ...[0, 1, 2, 3, 4].map(i => I('head', 'star5', 340 + i * 100, 110, 80, 'accent')),
        T('head', '4.9 / 5 顧客好評', 540, 215, 58, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        R('hero', 540, 560, 940, 520, 'light', { radius: 40, shadow: SOFT }),
        I('hero', 'i-quote', 160, 375, 80, 'primary'),
        T('hero', '用了一個月，\n皮膚真的變得水潤透亮！\n已經回購第三瓶了。', 540, 545, 52, { font: F.kai, weight: 700, color: 'text', lh: 1.4, maxW: 820 }),
        T('hero', '— 林小姐・台中', 540, 750, 34, { color: 'text', op: 0.7 }),
        P('body', 200, 995, 230, 230, 'skincare product', 'lotion-bottle', { mask: 'round', radius: 30 }),
        T('body', '極淨保濕精華液', 360, 955, 54, { align: 'left', font: F.chei, weight: 900, color: 'text', maxW: 660 }),
        T('body', '累積銷售 20,000＋ 瓶', 360, 1035, 38, { align: 'left', color: 'primary', weight: 700 }),
        R('foot', 540, 1265, 520, 104, 'primary', { radius: 52 }),
        T('foot', '看更多評價', 540, 1265, 42, { weight: 900, color: 'light', role: 'button' }),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 580], body: [0, 850, 1080, 330], foot: [0, 1180, 1080, 170] } },

    { id: 'pro-shop-08', cat: 'shop', name: '品牌形象', size: 'ig45',
      palettes: [pal('咖啡', '#1d1a17', '#6f4e37', '#e9c46a', '#14110f', '#d9c6b0'), pal('海岸', '#0b2027', '#40798c', '#f4d35e', '#061317', '#cfe0e5'), pal('森林', '#132a13', '#31572c', '#ecf39e', '#0a1a0a', '#d0e2c6')],
      bg: { fill: 'bg' },
      layers: [
        P('full', 540, 675, 1080, 1350, 'coffee lifestyle', 'hot-beverage'),
        R('full', 540, 1010, 1080, 680, 'text', { fade: true, land: false }),
        R('full', 780, 675, 600, 1350, 'text', { op: 0.6, port: false }),
        L('head', 540, 140, 150),
        R('body', 130, 870, 120, 6, 'accent'),
        T('body', '好好生活，', 70, 950, 100, { align: 'left', font: F.serif, weight: 900, color: 'light', role: 'title' }),
        T('body', '從一杯咖啡開始。', 70, 1070, 100, { align: 'left', font: F.serif, weight: 900, color: 'light', maxW: 940 }),
        T('foot', 'YOUR BRAND COFFEE', 70, 1255, 32, { align: 'left', font: F.mont, weight: 700, color: 'light', sp: 300 }),
        T('foot', '@yourbrand', 1010, 1255, 32, { align: 'right', font: F.mont, weight: 500, color: 'light' }),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 540], body: [0, 820, 1080, 360], foot: [0, 1180, 1080, 170] } },

    // ================= 活動 =================
    { id: 'pro-event-01', cat: 'event', name: '講座課程', size: 'ig45',
      palettes: [pal('知識藍', '#f2f5fb', '#3a5ccc', '#ffb703', '#14213d', '#dce4f7'), pal('沉穩綠', '#f1f6f3', '#1b7f5b', '#f4a261', '#10291f', '#d5ebe0'), pal('暖橘', '#fff7f0', '#e76f51', '#264653', '#2b1a12', '#ffe3d3')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'SEMINAR', 70, 95, 36, { align: 'left', font: F.mont, weight: 700, color: 'primary', sp: 400 }),
        T('head', 'AI 工具入門講座', 70, 190, 96, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title', maxW: 940 }),
        P('hero', 280, 560, 400, 400, 'speaker portrait', 'light-bulb', { mask: 'circle', stroke: { color: 'primary', width: 10 } }),
        T('hero', '講師', 540, 430, 34, { align: 'left', weight: 700, color: 'primary' }),
        T('hero', '陳志明', 540, 505, 76, { align: 'left', font: F.chei, weight: 900, color: 'text' }),
        T('hero', '數位轉型顧問\n10 年企業培訓經驗', 540, 620, 36, { align: 'left', color: 'text', op: 0.8, lh: 1.4 }),
        T('hero', '不會寫程式，也能用 AI 提升工作效率', 540, 820, 40, { weight: 700, color: 'primary', maxW: 960 }),
        ...row('body', 'i-calendar', '2027.4.18（日）14:00－16:30', 95, 945, 38),
        ...row('body', 'i-map-pin', '台北市中正區範例路 1 號 3 樓', 95, 1015, 38),
        ...row('body', 'i-ticket', '免費參加・名額 60 人', 95, 1085, 38),
        R('foot', 540, 1260, 1080, 180, 'primary'),
        T('foot', '掃描 QR Code 立即報名', 70, 1260, 46, { align: 'left', weight: 900, color: 'light', role: 'button' }),
        Q('foot', 960, 1260, 150),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 610], body: [0, 870, 1080, 300], foot: [0, 1170, 1080, 180] } },

    { id: 'pro-event-02', cat: 'event', name: '市集', size: 'ig45',
      palettes: [pal('野餐', '#fff9ec', '#e76f51', '#2a9d8f', '#3d2b1f', '#ffe8c7'), pal('春日', '#f6fbef', '#6a994e', '#f2a65a', '#233217', '#e2f1d0'), pal('糖果', '#fff3f8', '#ef476f', '#118ab2', '#3b1022', '#ffd9e6')],
      bg: { fill: 'bg' },
      layers: [
        // 三角旗串
        R('head', 540, 28, 1080, 4, 'text', { op: 0.25 }),
        ...Array.from({ length: 9 }, (_, i) => I('head', 'tri', 60 + i * 120, 70, 90, i % 2 ? 'accent' : 'primary', { angle: 180 })),
        T('head', '週末文創市集', 540, 200, 112, { font: F.ground, weight: 900, color: 'primary', role: 'title' }),
        O('hero', 540, 575, 560, 'soft'),
        S('hero', 'basket', 540, 580, 320),
        S('hero', 'sunflower', 225, 420, 140),
        S('hero', 'cupcake', 865, 420, 140),
        S('hero', 'teddy-bear', 235, 750, 130),
        S('hero', 'potted-plant', 855, 750, 130),
        T('body', '30＋ 攤手作好物｜音樂表演｜親子 DIY', 540, 930, 40, { weight: 700, color: 'text', maxW: 980 }),
        T('body', '5/18（六）－ 5/19（日）', 540, 1030, 74, { font: F.chei, weight: 900, color: 'primary' }),
        T('body', '10:00 - 18:00', 540, 1115, 50, { font: F.bebas, color: 'text', sp: 50 }),
        I('foot', 'i-map-pin', 300, 1265, 44, 'accent'),
        T('foot', '市民廣場（範例路 1 號）', 335, 1265, 36, { align: 'left', weight: 700, color: 'text' }),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 580], body: [0, 860, 1080, 320], foot: [0, 1180, 1080, 170] } },

    { id: 'pro-event-03', cat: 'event', name: '聚會小聚', size: 'ig45',
      palettes: [pal('燭光', '#fbf3e4', '#b5651d', '#e9c46a', '#3b2a1e', '#f2dfc2'), pal('酒紅', '#f9eff0', '#8d0801', '#f4a261', '#2b0a0a', '#efd3d4'), pal('墨綠', '#eef4ee', '#344e41', '#dda15e', '#1b2a20', '#d6e3d6')],
      bg: { fill: 'bg' },
      layers: [
        T('head', '好久不見，', 70, 115, 64, { align: 'left', font: F.kai, weight: 700, color: 'text' }),
        T('head', '老同學小聚', 70, 215, 112, { align: 'left', font: F.kai, weight: 700, color: 'primary', role: 'title' }),
        P('hero', 540, 580, 940, 600, 'friends dinner party', 'clinking-beer-mugs', { mask: 'round', radius: 40, shadow: SOFT }),
        T('body', '2027.6.20（六）18:30', 70, 960, 60, { align: 'left', font: F.chei, weight: 900, color: 'text' }),
        T('body', '山海小館 2 樓包廂｜每人 $600', 70, 1045, 40, { align: 'left', color: 'text', maxW: 940 }),
        R('foot', 540, 1255, 940, 110, 'soft', { radius: 26 }),
        T('foot', '6/10 前回覆是否參加 → 小美 0900-000-000', 540, 1255, 36, { color: 'primary', weight: 700, maxW: 880 }),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 600], body: [0, 880, 1080, 290], foot: [0, 1170, 1080, 180] } },

    { id: 'pro-event-04', cat: 'event', name: '工作坊', size: 'ig45',
      palettes: [pal('陶土', '#f7efe6', '#9c6644', '#d4a373', '#2b2118', '#eadbc8'), pal('靛藍', '#eef1f7', '#22577a', '#f4a261', '#0f2a3d', '#d6e0ec'), pal('鼠尾草', '#f1f4ee', '#5f7a61', '#d9a441', '#1f2b1f', '#dde6d8')],
      bg: { fill: 'bg' },
      layers: [
        P('hero', 540, 430, 1080, 860, 'pottery workshop hands', 'artist-palette', { grow: true }),
        R('head', 230, 95, 300, 80, 'light', { radius: 40 }),
        T('head', 'WORKSHOP', 230, 95, 30, { font: F.mont, weight: 700, color: 'primary', sp: 300 }),
        T('body', '手作陶藝工作坊', 70, 960, 92, { align: 'left', font: F.sung, weight: 900, color: 'text', role: 'title', maxW: 940 }),
        T('body', '從揉土到拉坯，帶走自己的第一個杯子', 70, 1055, 40, { align: 'left', color: 'text', maxW: 940 }),
        ...[['費用 $1,200', 200], ['名額 12 人', 540], ['7/6（六）14:00', 880]].flatMap(([s, x]) => [
          R('foot', x, 1220, 310, 92, 'soft', { radius: 46 }), T('foot', s, x, 1220, 34, { weight: 900, color: 'text', maxW: 280 }),
        ]),
        T('foot', '報名專線 0900-000-000', 540, 1310, 28, { color: 'text', op: 0.7 }),
      ],
      zones: { head: [0, 0, 1080, 200], hero: [0, 0, 1080, 880], body: [0, 880, 1080, 290], foot: [0, 1170, 1080, 180] } },

    { id: 'pro-event-05', cat: 'event', name: '徵才招募', size: 'ig45',
      palettes: [pal('信任藍', '#1d4ed8', '#1d4ed8', '#fde047', '#0f172a', '#dbeafe'), pal('活力橘', '#ea580c', '#ea580c', '#fef08a', '#2b1205', '#ffedd5'), pal('品牌綠', '#15803d', '#15803d', '#fde68a', '#052e16', '#dcfce7')],
      bg: { fill: 'primary' },
      layers: [
        T('head', 'WE ARE HIRING', 70, 95, 38, { align: 'left', font: F.mont, weight: 700, color: 'accent', sp: 400 }),
        T('head', '我們在找你！', 70, 195, 112, { align: 'left', font: F.chei, weight: 900, color: 'light', role: 'title' }),
        R('hero', 540, 580, 940, 600, 'light', { radius: 36, shadow: SH }),
        T('hero', '門市夥伴', 120, 350, 62, { align: 'left', font: F.chei, weight: 900, color: 'primary' }),
        T('hero', '正職・兼職', 960, 350, 34, { align: 'right', color: 'text', op: 0.7 }),
        ...['月薪 32,000 起，另有績效獎金', '週休二日・排班彈性', '新人有完整教育訓練', '員工購物享 7 折'].flatMap((s, i) => row('hero', 'i-circle-check', s, 140, 465 + i * 92, 38)),
        T('body', '不需經驗，喜歡與人互動就可以', 540, 960, 44, { weight: 700, color: 'light', maxW: 960 }),
        R('foot', 380, 1220, 600, 112, 'accent', { radius: 56 }),
        T('foot', '寄履歷 hr@example.com', 380, 1220, 40, { weight: 900, color: 'text', role: 'button', maxW: 540 }),
        Q('foot', 900, 1220, 170),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 620], body: [0, 890, 1080, 230], foot: [0, 1120, 1080, 230] } },

    { id: 'pro-event-06', cat: 'event', name: '講師介紹', size: 'ig45',
      palettes: [pal('墨黑金', '#161616', '#161616', '#d4a373', '#161616', '#2a2a2a'), pal('深藍', '#0d1b2a', '#0d1b2a', '#e0c068', '#0d1b2a', '#1b263b'), pal('酒紅', '#2b0a12', '#2b0a12', '#f2cc8f', '#2b0a12', '#4a1520')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'SPEAKER', 540, 75, 36, { font: F.mont, weight: 700, color: 'accent', sp: 500 }),
        P('hero', 540, 455, 620, 620, 'professional woman portrait', 'graduation-cap', { mask: 'circle', stroke: { color: 'accent', width: 10 } }),
        T('body', '林雅婷', 540, 875, 112, { font: F.sung, weight: 900, color: 'light', role: 'title', sp: 100 }),
        T('body', '品牌行銷顧問・暢銷書作者', 540, 975, 42, { color: 'accent', weight: 700, maxW: 960 }),
        T('body', '曾協助 100＋ 品牌打造社群策略\n著有《小店也能做品牌》', 540, 1085, 36, { color: 'light', op: 0.85, lh: 1.45, maxW: 960 }),
        R('foot', 540, 1205, 120, 4, 'accent'),
        T('foot', '5/25（六）14:00｜品牌經營實戰課', 540, 1275, 38, { color: 'light', weight: 700, maxW: 980 }),
      ],
      zones: { head: [0, 0, 1080, 130], hero: [0, 130, 1080, 660], body: [0, 790, 1080, 390], foot: [0, 1180, 1080, 170] } },

    { id: 'pro-event-07', cat: 'event', name: '報名倒數', size: 'ig45',
      palettes: [pal('陽光', '#ffd60a', '#003566', '#ffc300', '#001d3d', '#fff3b0'), pal('薄荷', '#b9fbc0', '#1b4332', '#52b788', '#081c15', '#e9fbea'), pal('珊瑚', '#ffcdb2', '#9d0208', '#e85d04', '#370617', '#ffe5d9')],
      bg: { fill: 'bg' },
      layers: [
        T('head', '報名倒數', 540, 140, 116, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        O('hero', 540, 560, 560, 'primary', { shadow: SOFT }),
        T('hero', '5', 540, 535, 420, { font: F.anton, color: 'light' }),
        T('hero', 'DAYS LEFT', 540, 745, 40, { font: F.mont, weight: 700, color: 'light', sp: 400 }),
        T('body', '2027 親子夏令營', 540, 935, 84, { font: F.chei, weight: 900, color: 'text' }),
        T('body', '7/1－7/5｜國小 1－6 年級｜名額剩 8 位', 540, 1025, 38, { color: 'text', weight: 700, maxW: 980 }),
        R('foot', 380, 1240, 580, 112, 'text', { radius: 56 }),
        T('foot', '6/15 截止，立即報名', 380, 1240, 42, { weight: 900, color: 'light', role: 'button', maxW: 520 }),
        Q('foot', 900, 1240, 170),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 590], body: [0, 860, 1080, 280], foot: [0, 1140, 1080, 210] } },

    { id: 'pro-event-08', cat: 'event', name: '活動議程', size: 'ig45',
      palettes: [pal('商務藍', '#f4f6fa', '#274c77', '#e76f51', '#14213d', '#dfe7f1'), pal('沉穩灰', '#f5f5f4', '#44403c', '#f59e0b', '#1c1917', '#e7e5e4'), pal('青綠', '#f0f8f7', '#0f766e', '#f97316', '#134e4a', '#ccfbf1')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'AGENDA', 70, 90, 36, { align: 'left', font: F.mont, weight: 700, color: 'primary', sp: 400 }),
        T('head', '品牌行銷論壇', 70, 180, 98, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title' }),
        T('head', '2027.9.12（日）・範例會議中心 201 室', 70, 262, 36, { align: 'left', color: 'text', op: 0.75 }),
        R('hero', 290, 715, 6, 690, 'primary', { op: 0.35 }),
        ...[['09:30', '報到・領取資料', '交流茶點'], ['10:00', '開場致詞', '主辦單位'], ['10:20', '主題演講：小品牌的大策略', '林雅婷 顧問'],
          ['11:30', '實戰分享：社群經營', '陳志明 執行長'], ['12:30', '午餐交流', '提供便當'], ['13:30', '圓桌座談與 Q&A', '全體講者']].flatMap(([tm, n, s], i) => {
          const y = 395 + i * 128;
          return [
            T('hero', tm, 250, y, 48, { align: 'right', font: F.bebas, color: 'primary' }),
            O('hero', 290, y, 28, 'primary'),
            T('hero', n, 340, y - 18, 40, { align: 'left', font: F.chei, weight: 900, color: 'text', maxW: 680 }),
            T('hero', s, 340, y + 32, 30, { align: 'left', color: 'text', op: 0.65 }),
          ];
        }),
        R('foot', 540, 1240, 1080, 220, 'primary'),
        T('foot', '免費入場・請先線上報名', 70, 1210, 46, { align: 'left', weight: 900, color: 'light', role: 'button' }),
        T('foot', '報名網址：example.com/forum', 70, 1280, 32, { align: 'left', color: 'light', op: 0.9 }),
        Q('foot', 955, 1240, 160),
      ],
      zones: { head: [0, 0, 1080, 310], hero: [0, 310, 1080, 820], body: [0, 1130, 1080, 0], foot: [0, 1130, 1080, 220] } },

    // ================= 名片（900×540） =================
    { id: 'pro-card-01', cat: 'card', name: '簡約商務', size: 'card',
      palettes: [pal('商務藍', '#ffffff', '#1d3557', '#e63946', '#1d1d1d', '#e8eef5'), pal('質感灰', '#fafafa', '#3f3f46', '#f59e0b', '#18181b', '#e4e4e7'), pal('森林綠', '#ffffff', '#14532d', '#ca8a04', '#14231a', '#dcfce7')],
      bg: { fill: 'bg' },
      layers: [
        R('full', 885, 270, 30, 540, 'primary'),
        T('full', '王大明', 70, 160, 66, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title' }),
        T('full', '業務經理｜SALES MANAGER', 70, 228, 24, { align: 'left', color: 'primary', weight: 700, sp: 50 }),
        R('full', 110, 275, 80, 5, 'accent'),
        ...row('full', 'i-phone', '0900-000-000', 85, 350, 26),
        ...row('full', 'i-mail', 'daming@example.com', 85, 400, 26),
        ...row('full', 'i-map-pin', '台北市信義區範例路 100 號', 85, 450, 26),
        L('full', 760, 140, 130),
        T('full', '好公司股份有限公司', 830, 470, 22, { align: 'right', weight: 700, color: 'primary' }),
      ] },

    { id: 'pro-card-02', cat: 'card', name: '文青手作', size: 'card',
      palettes: [pal('米白', '#f6f1e7', '#6b705c', '#cb997e', '#3a3a2e', '#e8e0cf'), pal('淺粉', '#fbf1ee', '#b56576', '#e5989b', '#3d2a2e', '#f2dcd7'), pal('淡藍', '#eef3f5', '#4a6fa5', '#c3a995', '#22303c', '#d8e3ea')],
      bg: { fill: 'bg' },
      layers: [
        I('full', 'd-branch', 770, 140, 230, 'primary', { op: 0.6, angle: 20 }),
        T('full', '小森手作', 75, 110, 32, { align: 'left', font: F.kai, weight: 700, color: 'primary', sp: 200 }),
        T('full', '林小森', 75, 240, 74, { align: 'left', font: F.kai, weight: 700, color: 'text', role: 'title' }),
        T('full', '手作皮革・客製刻字', 75, 315, 28, { align: 'left', font: F.kai, color: 'text', op: 0.8 }),
        R('full', 450, 385, 760, 2, 'text', { op: 0.3 }),
        T('full', '0900-000-000｜IG @xiaosen.craft', 75, 445, 26, { align: 'left', font: F.kai, color: 'text' }),
      ] },

    { id: 'pro-card-03', cat: 'card', name: '科技感', size: 'card',
      palettes: [pal('深夜藍', '#0b132b', '#1c2541', '#5bc0be', '#0b132b', '#3a506b'), pal('極黑', '#111111', '#222222', '#a3e635', '#111111', '#333333'), pal('電紫', '#1a1033', '#2d1b69', '#f472b6', '#1a1033', '#3b2a7a')],
      bg: { fill: 'bg' },
      layers: [
        O('full', 800, 110, 300, 'bg', { op: 0, stroke: { color: 'accent', width: 2 }, opStroke: 0.35 }),
        O('full', 850, 150, 180, 'bg', { op: 0, stroke: { color: 'accent', width: 2 }, opStroke: 0.35 }),
        T('full', 'ALEX CHEN', 70, 140, 32, { align: 'left', font: F.mont, weight: 700, color: 'accent', sp: 300 }),
        T('full', '陳柏宇', 70, 215, 64, { align: 'left', font: F.chei, weight: 900, color: 'light', role: 'title' }),
        T('full', '全端工程師 / Full-Stack Developer', 70, 280, 24, { align: 'left', color: 'light', op: 0.8 }),
        ...row('full', 'i-mail', 'alex@example.com', 85, 365, 24, 'light', 'accent'),
        ...row('full', 'i-link', 'github.com/example', 85, 410, 24, 'light', 'accent'),
        ...row('full', 'i-phone', '0900-000-000', 85, 455, 24, 'light', 'accent'),
        Q('full', 790, 420, 150),
      ] },

    { id: 'pro-card-04', cat: 'card', name: '餐飲老闆', size: 'card',
      palettes: [pal('拉麵紅', '#b91c1c', '#b91c1c', '#fde68a', '#3b0a0a', '#fecaca'), pal('木頭棕', '#7c4a2d', '#7c4a2d', '#fcd34d', '#2b170c', '#f3d9c4'), pal('墨綠', '#1f4d3a', '#1f4d3a', '#fbbf24', '#0d231a', '#cfe8dc')],
      bg: { fill: 'bg' },
      layers: [
        O('full', 170, 270, 240, 'light'),
        S('full', 'steaming-bowl', 170, 270, 170),
        T('full', '一碗拉麵', 330, 140, 60, { align: 'left', font: F.chei, weight: 900, color: 'light', role: 'title' }),
        T('full', '老闆　張志豪', 330, 215, 32, { align: 'left', weight: 700, color: 'light' }),
        T('full', '營業 11:30－21:00｜週二公休', 330, 280, 24, { align: 'left', color: 'light', op: 0.85 }),
        ...row('full', 'i-phone', '04-0000-0000', 345, 370, 26, 'light', 'accent'),
        ...row('full', 'i-map-pin', '台中市西區範例路 8 號', 345, 420, 26, 'light', 'accent'),
      ] },

    { id: 'pro-card-05', cat: 'card', name: '保險業務', size: 'card',
      palettes: [pal('信任藍', '#ffffff', '#0b5ed7', '#ffc107', '#1d1d1d', '#e7f0ff'), pal('穩重綠', '#ffffff', '#0f766e', '#f59e0b', '#1d1d1d', '#e0f2f1'), pal('典雅紫', '#ffffff', '#5b21b6', '#f59e0b', '#1d1d1d', '#ede9fe')],
      bg: { fill: 'bg' },
      layers: [
        R('full', 450, 60, 900, 120, 'primary'),
        I('full', 'i-shield-check', 75, 60, 52, 'light'),
        T('full', '安心人壽保險', 115, 60, 30, { align: 'left', weight: 900, color: 'light' }),
        T('full', '李佳玲', 70, 210, 64, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title' }),
        T('full', '資深理財規劃顧問', 70, 275, 26, { align: 'left', weight: 700, color: 'primary' }),
        T('full', '登錄字號：0000000000', 70, 318, 20, { align: 'left', color: 'text', op: 0.6 }),
        ...row('full', 'i-phone', '0900-000-000', 85, 395, 24),
        ...row('full', 'i-mail', 'jialing@example.com', 85, 440, 24),
        ...row('full', 'i-message-circle', 'LINE：@example', 85, 485, 24),
        Q('full', 780, 370, 170),
      ] },

    { id: 'pro-card-06', cat: 'card', name: '講師顧問', size: 'card',
      palettes: [pal('炭黑金', '#1c1c1c', '#1c1c1c', '#c9a55c', '#1c1c1c', '#2e2e2e'), pal('午夜藍', '#14213d', '#14213d', '#e5c07b', '#14213d', '#1f3158'), pal('象牙白', '#f7f3ea', '#3b3b3b', '#9c7a3c', '#1d1d1d', '#e9e2d3', '#1d1d1d')],
      bg: { fill: 'bg' },
      layers: [
        R('full', 450, 270, 840, 480, 'bg', { op: 0, stroke: { color: 'accent', width: 2 }, opStroke: 1 }),
        T('full', '黃志遠', 450, 175, 66, { font: F.sung, weight: 900, color: 'light', sp: 200, role: 'title' }),
        T('full', '企業管理顧問・專業講師', 450, 245, 26, { color: 'accent', weight: 700 }),
        R('full', 450, 295, 80, 3, 'accent'),
        T('full', '0900-000-000　|　consult@example.com', 450, 365, 22, { color: 'light', maxW: 720 }),
        T('full', 'www.example.com', 450, 415, 22, { font: F.mont, color: 'light', op: 0.8 }),
      ] },

    { id: 'pro-card-07', cat: 'card', name: '設計創作者', size: 'card',
      palettes: [pal('撞色', '#fffdf7', '#ff5d8f', '#ffd60a', '#1d1d1d', '#ffe5ec'), pal('海洋', '#f8fbff', '#0077b6', '#ffb703', '#1d1d1d', '#d9f0ff'), pal('薄荷', '#f7fffb', '#2a9d8f', '#f4a261', '#1d1d1d', '#d8f3ec')],
      bg: { fill: 'bg' },
      layers: [
        R('full', 225, 270, 450, 540, 'primary'),
        O('full', 450, 410, 200, 'accent'),
        T('full', 'Design', 70, 150, 62, { align: 'left', font: F.pacifico, color: 'light' }),
        T('full', '平面・插畫・品牌設計', 70, 235, 24, { align: 'left', color: 'light', weight: 700 }),
        T('full', '吳小晴', 590, 170, 58, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title' }),
        T('full', '視覺設計師', 590, 230, 26, { align: 'left', color: 'primary', weight: 700 }),
        ...row('full', 'i-mail', 'hello@example.com', 600, 330, 22),
        ...row('full', 'i-at-sign', 'IG @design.chin', 600, 375, 22),
        ...row('full', 'i-phone', '0900-000-000', 600, 420, 22),
      ] },

    { id: 'pro-card-08', cat: 'card', name: '雙面名片（正反面）', size: 'card',
      palettes: [pal('深藍', '#ffffff', '#1d3557', '#e9c46a', '#1d1d1d', '#e8eef5'), pal('墨綠', '#ffffff', '#264d3b', '#e9c46a', '#1d1d1d', '#e1ece5'), pal('磚紅', '#ffffff', '#9b2226', '#ee9b00', '#1d1d1d', '#f6e0de')],
      bg: { fill: 'primary' },
      layers: [
        L('full', 450, 210, 170),
        T('full', '好日子設計', 450, 365, 44, { font: F.chei, weight: 900, color: 'light', role: 'title', sp: 100 }),
        T('full', 'GOOD DAYS STUDIO', 450, 420, 20, { font: F.mont, weight: 700, color: 'accent', sp: 400 }),
      ],
      back: {
        bg: { fill: 'bg' },
        layers: [
          R('full', 15, 270, 30, 540, 'primary'),
          T('full', '周家豪', 80, 150, 60, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title' }),
          T('full', '創意總監｜CREATIVE DIRECTOR', 80, 212, 22, { align: 'left', color: 'primary', weight: 700 }),
          ...row('full', 'i-phone', '0900-000-000', 95, 320, 24),
          ...row('full', 'i-mail', 'hello@example.com', 95, 365, 24),
          ...row('full', 'i-map-pin', '台北市松山區範例路 20 號', 95, 410, 24),
          Q('full', 780, 380, 160),
        ],
      } },
  ];

  // 其他檔案（pro-food.js 等）加的範本，同一類放在一起
  for (const f of window.PRO_MORE || []) W.push(...f({ F, T, R, O, P, I, S, Q, L, pal, SH, SOFT, row }));
  const ORDER = { food: 0, shop: 1, event: 2, card: 3 };
  W.sort((a, b) => ORDER[a.cat] - ORDER[b.cat] || a.id.localeCompare(b.id));

  // ---------------- 排版：設計座標 → 畫布座標 ----------------
  const DESIGN = { poster: [1080, 1350], card: [900, 540] };
  const DEF_ZONES = { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 640], body: [0, 900, 1080, 300], foot: [0, 1200, 1080, 150] };
  // 回傳 map(layer) → { x, y, k, w, h }（畫布像素）
  function layout(tpl, dims) {
    const { W, H, b } = dims, Wt = W - 2 * b, Ht = H - 2 * b;
    const [DW, DH] = tpl.cat === 'card' ? DESIGN.card : DESIGN.poster;
    const zones = { ...DEF_ZONES, ...(tpl.zones || {}) };
    const full = l => ({ x: b + (l.x / DW) * Wt, y: b + (l.y / DH) * Ht, k: Math.min(Wt / DW, Ht / DH), w: (l.w / DW) * Wt, h: (l.h / DH) * Ht, sx: Wt / DW, sy: Ht / DH });
    if (tpl.cat === 'card') return l => { const s = Wt / DW; return { x: b + l.x * s, y: b + l.y * s, k: s, w: l.w * s, h: l.h * s }; };
    const aspect = Wt / Ht;
    const hz = zones.hero;
    const heroTop0 = hz[1] === 0; // 主視覺從最上面開始（標題壓在照片上）
    const hasGrow = tpl.layers.some(l => l.grow);
    if (aspect <= 1.05) {
      // 直式：依寬度縮放；多出的高度平均分到各區之間（限動上下也會留出系統按鈕的位置）
      // 有「滿版主視覺照片」的範本：照片吃掉大部分多出的高度
      const s = Wt / DW, e = Math.max(0, Ht - DH * s);
      const O = hasGrow ? { head: heroTop0 ? 0 : e * 0.15, hero: heroTop0 ? 0 : e * 0.15, body: e * 0.7, foot: e * 0.85 }
        : { head: e * 0.3, hero: e * 0.43, body: e * 0.57, foot: e * 0.7 };
      const heroMid = hz[1] + hz[3] / 2;
      const m = l => {
        if (l.zone === 'full') return full(l);
        if (l.grow) { // 照片框往下長，填滿主視覺區
          const top = l.y - l.h / 2, hh = l.h * s + (O.body - O.hero);
          return { x: b + l.x * s, y: b + top * s + O.hero + hh / 2, k: s, w: l.w * s, h: hh };
        }
        // 有滿版照片時，主視覺區下半部的東西跟著照片底部走
        const off = l.zone === 'hero' && hasGrow && l.y > heroMid ? O.body : O[l.zone] || 0;
        return { x: b + l.x * s, y: b + l.y * s + off, k: s, w: (l.w || 0) * s, h: (l.h || 0) * s };
      };
      m.edge = { top: b, bottom: Ht + b, left: b, right: Wt + b, DH, DW };
      return m;
    }
    // 橫式：主視覺放左邊，標題／內容／底部疊在右邊；標題壓在照片上的版型，標題也留在左邊照片上
    const pad = Ht * 0.06;
    const LB = [b + pad, b + pad, Wt * 0.46 - pad * 1.5, Ht - pad * 2];
    const RB = [b + Wt * 0.48, b + pad, Wt * 0.52 - pad, Ht - pad * 2];
    const kh = Math.min(LB[2] / hz[2], LB[3] / hz[3]);
    const stack = ['head', 'body', 'foot'].filter(z => zones[z][3] > 0 && !(z === 'head' && heroTop0 && hasGrow));
    const totalH = stack.reduce((a, z) => a + zones[z][3], 0);
    const kr = Math.min(RB[2] / DW, RB[3] / totalH);
    const ry0 = RB[1] + (RB[3] - totalH * kr) / 2;
    const zt = {};
    let acc = 0;
    for (const z of stack) { zt[z] = { k: kr, ox: RB[0] + (RB[2] - DW * kr) / 2, oy: ry0 + acc * kr - zones[z][1] * kr }; acc += zones[z][3]; }
    const growL = hasGrow ? { x: b, y: b, w: Wt * 0.47, h: Ht } : null;
    if (growL) { // 滿版照片時，主視覺的東西照照片框的比例放
      const g = tpl.layers.find(l => l.grow);
      const kx = growL.w / g.w, ky = growL.h / g.h, k = Math.min(kx, ky);
      zt.hero = { k, ox: growL.x + growL.w / 2 - g.x * kx, oy: growL.y + growL.h / 2 - g.y * ky, kx, ky };
      if (!zt.head) zt.head = { k: k * 0.85, ox: growL.x + pad * 0.3, oy: growL.y + pad * 0.3 };
    } else zt.hero = { k: kh, ox: LB[0] + (LB[2] - hz[2] * kh) / 2 - hz[0] * kh, oy: LB[1] + (LB[3] - hz[3] * kh) / 2 - hz[1] * kh };
    const m = l => {
      if (l.zone === 'full') return full(l);
      if (l.grow) return { x: growL.x + growL.w / 2, y: growL.y + growL.h / 2, k: kh, w: growL.w, h: growL.h };
      const t = zt[l.zone] || zt.body;
      const x = t.kx ? t.ox + l.x * t.kx : t.ox + l.x * t.k, y = t.ky ? t.oy + l.y * t.ky : t.oy + l.y * t.k;
      return { x, y, k: t.k, w: (l.w || 0) * t.k, h: (l.h || 0) * t.k };
    };
    m.land = true;
    return m;
  }

  // ---------------- 產生 Fabric 物件 ----------------
  const tok = (pal, c) => (c && pal[c]) || c || '#000000';
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const shadowOf = s => (s ? new fabric.Shadow({ color: s.color, blur: s.blur, offsetX: s.x, offsetY: s.y }) : null);
  function fadeFill(color, h) {
    return new fabric.Gradient({ type: 'linear', gradientUnits: 'pixels', coords: { x1: 0, y1: 0, x2: 0, y2: h }, colorStops: [{ offset: 0, color: rgba(color, 0) }, { offset: 1, color: rgba(color, 0.88) }] });
  }
  // 遮罩形狀（以物件中心為原點）
  function maskPath(mask, w, h, r) {
    if (mask === 'circle') return new fabric.Circle({ radius: Math.min(w, h) / 2, originX: 'center', originY: 'center' });
    if (mask === 'arch') {
      const rr = w / 2, top = -h / 2 + rr;
      return new fabric.Path(`M ${-w / 2} ${h / 2} L ${-w / 2} ${top} A ${rr} ${rr} 0 0 1 ${w / 2} ${top} L ${w / 2} ${h / 2} Z`, { originX: 'center', originY: 'center', left: 0, top: 0 });
    }
    return new fabric.Rect({ width: w, height: h, rx: mask === 'round' ? r : 0, ry: mask === 'round' ? r : 0, originX: 'center', originY: 'center' });
  }
  const loadEl = url => new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(new Error('圖片載入失敗')); im.src = url; });
  // 照片框的預設圖：柔和漸層＋貼圖（還沒換照片時也好看）
  async function placeholder(fb, w, h, pal) {
    const c = document.createElement('canvas');
    const k = Math.min(1, 900 / Math.max(w, h));
    c.width = Math.max(8, Math.round(w * k)); c.height = Math.max(8, Math.round(h * k));
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, c.width, c.height);
    gr.addColorStop(0, pal.soft); gr.addColorStop(1, pal.accent);
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    g.globalAlpha = 0.18; g.fillStyle = pal.light;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(c.width * ((i * 37) % 100) / 100, c.height * ((i * 61) % 100) / 100, Math.min(c.width, c.height) * 0.18, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
    const url = fb && (await Online.localIcon('fluent-emoji-flat:' + fb, 600));
    if (url) {
      const im = await loadEl(url).catch(() => null);
      if (im) { const s = Math.min(c.width, c.height) * 0.55; g.drawImage(im, (c.width - s) / 2, (c.height - s) / 2, s, s); }
    }
    return c;
  }
  // 照片放進框：等比例放大填滿、多的裁掉，套上遮罩
  function framed(el, l, m, extra = {}) {
    const fw = m.w, fh = m.h;
    const s = Math.max(fw / el.width, fh / el.height);
    const cw = fw / s, ch = fh / s;
    const img = new fabric.Image(el, {
      originX: 'center', originY: 'center', left: m.x, top: m.y, angle: l.angle || 0, opacity: l.op == null ? 1 : l.op,
      cropX: (el.width - cw) / 2, cropY: (el.height - ch) / 2, width: cw, height: ch, scaleX: s, scaleY: s,
      kind: 'photo', mask: l.mask || 'rect', mr: (l.radius || 0) / Math.max(1, l.w || 1), kw: l.kw || '', ...extra,
    });
    if (l.mask && l.mask !== 'rect') img.clipPath = maskPath(l.mask, cw, ch, ((l.radius || 0) * m.k) / s);
    if (l.stroke) { img.set({ stroke: null }); }
    if (l.shadow) img.shadow = shadowOf(l.shadow);
    return img;
  }
  function qrSVG(url, dark) {
    const q = qrcode(0, 'M');
    q.addData(unescape(encodeURIComponent(url)));
    q.make();
    const n = q.getModuleCount(), m = 2;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + m * 2} ${n + m * 2}" width="600" height="600" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="${dark}"/></svg>`;
  }
  const svgURL = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  function logoSVG(pal) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="600" height="600"><circle cx="100" cy="100" r="96" fill="${pal.light}" stroke="${pal.accent}" stroke-width="6"/><text x="100" y="118" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="52" font-weight="700" fill="${pal.primary}">LOGO</text></svg>`;
  }
  async function makeLayer(l, map, pal, ov) {
    if (map.land && l.land === false) return null;
    if (!map.land && l.port === false) return null;
    if (map.land && l.landColor) l = { ...l, color: l.landColor };
    const m = map(l);
    const common = { originX: 'center', originY: 'center', left: m.x, top: m.y, angle: l.angle || 0, opacity: l.op == null ? 1 : l.op, lid: l.lid };
    if (l.type === 'text') {
      const al = l.align || 'center';
      const o = new fabric.IText(ov.text != null ? ov.text : l.text, {
        ...common, originX: al, textAlign: al, fontFamily: ov.fontFamily || l.font || F.hei, fontWeight: ov.fontWeight || l.weight || 400,
        fontSize: Math.max(4, Math.round(l.size * m.k * 10) / 10), fill: tok(pal, l.color || 'text'), ct: l.color || 'text',
        charSpacing: l.sp || 0, lineHeight: l.lh || 1.16, editable: false, kind: 'text', role: l.role || '',
        shadow: shadowOf(l.shadow), mw: l.maxW ? l.maxW * m.k : 0,
      });
      if (l.stroke) o.set({ stroke: tok(pal, l.stroke.color), cst: l.stroke.color, strokeWidth: l.stroke.width * m.k, paintFirst: 'stroke' });
      return o;
    }
    if (l.type === 'shape') {
      const isC = l.shape === 'circle';
      const w = isC ? l.w * m.k : m.w, h = isC ? l.h * m.k : m.h;
      const opt = { ...common, fill: tok(pal, l.color), ct: l.color, strokeWidth: 0, kind: isC ? 'circle' : 'rect', shadow: shadowOf(l.shadow) };
      if (l.stroke) {
        const sc = tok(pal, l.stroke.color);
        Object.assign(opt, { stroke: l.opStroke != null && l.opStroke < 1 ? rgba(sc, l.opStroke) : sc, cst: l.stroke.color, sa: l.opStroke == null ? 1 : l.opStroke, strokeWidth: l.stroke.width * m.k });
      }
      if (l.op === 0) { opt.opacity = 1; opt.fill = 'rgba(0,0,0,0)'; opt.ct = ''; }
      let o;
      if (isC) o = new fabric.Circle({ ...opt, radius: w / 2 });
      else {
        // 碰到邊的色塊延伸到出血
        let lft = m.x - w / 2, rgt = m.x + w / 2, top = m.y - h / 2, btm = m.y + h / 2;
        const d = map.dims;
        if (!l.angle) {
          // 設計稿裡貼著上／下緣的色塊（例如底部色條），換尺寸後也貼齊邊緣
          if (map.edge && l.zone !== 'full') {
            if (l.y - l.h / 2 <= 0.5) top = Math.min(top, map.edge.top);
            if (l.y + l.h / 2 >= map.edge.DH - 0.5) btm = Math.max(btm, map.edge.bottom);
          }
          if (lft <= d.b + 0.5) lft = 0; if (rgt >= d.W - d.b - 0.5) rgt = d.W;
          if (top <= d.b + 0.5) top = 0; if (btm >= d.H - d.b - 0.5) btm = d.H;
        }
        o = new fabric.Rect({ ...opt, left: (lft + rgt) / 2, top: (top + btm) / 2, width: rgt - lft, height: btm - top, rx: (l.radius || 0) * m.k, ry: (l.radius || 0) * m.k });
        if (l.fade) { o.set({ fill: fadeFill(tok(pal, l.color), btm - top), fade: true }); }
      }
      return o;
    }
    if (l.type === 'icon') {
      const o = await Editor.makeAsset(l.id, tok(pal, l.color));
      if (!o) return null;
      const k = (l.s * m.k) / Math.max(o.width, o.height);
      o.set({ ...common, scaleX: k, scaleY: k, ct: l.color });
      return o;
    }
    if (l.type === 'sticker') {
      const url = await Online.localIcon('fluent-emoji-flat:' + l.name, 600);
      if (!url) return null;
      const el = await loadEl(url);
      const img = new fabric.Image(el, { ...common, kind: 'sticker', an: '貼圖' });
      const k = (l.s * m.k) / Math.max(el.width, el.height);
      img.set({ scaleX: k, scaleY: k });
      return img;
    }
    if (l.type === 'photo') {
      const mm = { ...m };
      if (l.mask === 'circle') { mm.w = mm.h = Math.min(m.w, m.h); }
      let el = null, ph = true, src = null;
      if (ov.src) { el = await loadEl(ov.src).catch(() => null); if (el) { ph = false; src = ov.src; } }
      if (!el) el = await placeholder(l.fb, mm.w, mm.h, pal);
      const img = framed(el, { ...l, radius: (l.radius || 0) }, mm, { lid: l.lid, ph, fb: l.fb, credit: ov.credit || '' });
      if (l.stroke) {
        // 外框：另一個圈在照片後面（照片遮罩後 stroke 會被裁掉）
        const sw = l.stroke.width * m.k;
        const ring = l.mask === 'circle'
          ? new fabric.Circle({ originX: 'center', originY: 'center', left: mm.x, top: mm.y, radius: mm.w / 2 + sw, fill: tok(pal, l.stroke.color), ct: l.stroke.color, kind: 'circle', lid: l.lid + '-ring', strokeWidth: 0 })
          : l.mask === 'arch' ? new fabric.Path(maskPath('arch', mm.w + sw * 2, mm.h + sw * 2).path, { originX: 'center', originY: 'center', left: mm.x, top: mm.y, fill: tok(pal, l.stroke.color), ct: l.stroke.color, kind: 'rect', lid: l.lid + '-ring' })
            : new fabric.Rect({ originX: 'center', originY: 'center', left: mm.x, top: mm.y, width: mm.w + sw * 2, height: mm.h + sw * 2, rx: (l.radius || 0) * m.k + sw, ry: (l.radius || 0) * m.k + sw, fill: tok(pal, l.stroke.color), ct: l.stroke.color, kind: 'rect', lid: l.lid + '-ring', strokeWidth: 0 });
        return [ring, img];
      }
      return img;
    }
    if (l.type === 'qr') {
      const url = ov.qr || l.url;
      const el = await loadEl(svgURL(qrSVG(url, tok(pal, 'text'))));
      const img = new fabric.Image(el, { ...common, kind: 'qr', qr: url, ct: 'text' });
      const k = (l.s * m.k) / el.width;
      img.set({ scaleX: k, scaleY: k });
      return img;
    }
    if (l.type === 'logo') {
      let el = null, ph = true;
      if (ov.src) { el = await loadEl(ov.src).catch(() => null); if (el) ph = false; }
      if (!el) el = await loadEl(svgURL(logoSVG(pal)));
      const img = new fabric.Image(el, { ...common, kind: 'logo', ph, an: 'Logo' });
      const k = (l.s * m.k) / Math.max(el.width, el.height);
      img.set({ scaleX: k, scaleY: k });
      return img;
    }
    return null;
  }

  // 建立整張：回傳 { bgFill, objs }
  async function build(tpl, layers, bg, sizeKey, pal, overrides = {}) {
    const spec = { ...SIZES[sizeKey], safe: true, bleed: SIZES[sizeKey].bleed || 0 };
    const d = Editor.specDims(spec);
    const map = layout(tpl, d);
    map.dims = d;
    layers.forEach((l, i) => { if (!l.lid) l.lid = 'L' + i; });
    const objs = [];
    for (const l of layers) {
      const o = await makeLayer(l, map, pal, overrides[l.lid] || {}).catch(e => { console.warn('layer', l, e); return null; });
      if (Array.isArray(o)) objs.push(...o); else if (o) objs.push(o);
    }
    return { spec, bg: { fill: bg.fill, grad: bg.grad }, objs };
  }
  // 依配色把所有物件重新上色（token 記在物件上）
  async function recolor(canvas, pal) {
    for (const o of canvas.getObjects()) {
      if (o.id === 'bg') continue;
      if (o.kind === 'qr') {
        const el = await loadEl(svgURL(qrSVG(o.qr, tok(pal, 'text'))));
        o.setElement(el); continue;
      }
      if (o.kind === 'logo' && o.ph) { o.setElement(await loadEl(svgURL(logoSVG(pal)))); continue; }
      if (o.kind === 'photo' && o.ph) {
        const w = o.getScaledWidth(), h = o.getScaledHeight();
        const el = await placeholder(o.fb, w, h, pal);
        const s = Math.max(w / el.width, h / el.height);
        const cw = w / s, ch = h / s;
        const clip = o.clipPath;
        o.setElement(el);
        o.set({ cropX: (el.width - cw) / 2, cropY: (el.height - ch) / 2, width: cw, height: ch, scaleX: s, scaleY: s });
        if (clip) { clip.set({ scaleX: 1, scaleY: 1 }); const kx = cw / (clip.width || clip.radius * 2 || cw); if (clip.type === 'circle') clip.set({ radius: Math.min(cw, ch) / 2 }); else if (clip.type === 'rect') clip.set({ width: cw, height: ch, rx: clip.rx * kx, ry: clip.ry * kx }); else clip.set({ scaleX: kx, scaleY: kx }); }
        o.dirty = true; continue;
      }
      if (o.ct && pal[o.ct]) {
        const c = pal[o.ct];
        if (o.kind === 'asset') Editor.paint(o, c);
        else if (o.fade) o.set('fill', fadeFill(c, o.height));
        else o.set('fill', c);
      }
      if (o.cst && pal[o.cst]) o.set('stroke', o.sa != null && o.sa < 1 ? rgba(pal[o.cst], o.sa) : pal[o.cst]);
      o.dirty = true;
    }
  }
  const find = id => W.find(t => t.id === id);
  const sizesFor = tpl => (tpl.cat === 'card' ? ['card'] : POSTER_SIZES);
  return { LIST: W, SIZES, POSTER_SIZES, find, sizesFor, build, recolor, layout, qrSVG, svgURL, loadEl, framed, maskPath, tok };
})();
