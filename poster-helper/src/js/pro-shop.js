// 進階範本（電商 09～30）。圖層寫法同 pro.js：x、y 是中心，設計尺寸 1080×1350。
window.PRO_MORE = window.PRO_MORE || [];
window.PRO_MORE.push(({ F, T, R, O, P, I, S, Q, L, pal, SH, SOFT, row }) => {
  const btn = (zone, x, y, w, text, color = 'primary', tcolor = 'light', size = 42, h = 104) => [
    R(zone, x, y, w, h, color, { radius: h / 2 }), T(zone, text, x, y, size, { weight: 900, color: tcolor, role: 'button', maxW: w - 40 }),
  ];
  const bar = (text, color = 'primary', tcolor = 'light', size = 34) => [
    R('foot', 540, 1290, 1080, 120, color), T('foot', text, 540, 1290, size, { color: tcolor, weight: 700, maxW: 980 }),
  ];
  return [
    { id: 'pro-shop-09', cat: 'shop', name: '雙 11 大促', size: 'ig45',
      palettes: [pal('購物紅', '#e5002b', '#e5002b', '#ffe14d', '#3a0009', '#ff4d6a'), pal('電光紫', '#4b0fb3', '#4b0fb3', '#00f0ff', '#14003a', '#7a3ff0'), pal('黑橘', '#111111', '#111111', '#ff7a00', '#000000', '#2b2b2b')],
      bg: { fill: 'primary', grad: 'text' },
      layers: [
        I('full', 'd-rays', 540, 560, 1500, 'accent', { op: 0.12 }),
        T('head', 'MEGA SALE', 540, 110, 46, { font: F.anton, color: 'accent', sp: 500 }),
        T('hero', '11.11', 540, 470, 300, { font: F.anton, color: 'light', shadow: SH, role: 'title' }),
        T('hero', '年度最狂購物節', 540, 700, 84, { font: F.chei, weight: 900, color: 'accent' }),
        ...[['全館', '5 折起'], ['滿千', '折 $200'], ['指定品', '買 1 送 1']].flatMap(([a, b], i) => {
          const x = 200 + i * 340;
          return [R('body', x, 960, 300, 200, 'light', { radius: 24 }), T('body', a, x, 910, 36, { weight: 700, color: 'text' }), T('body', b, x, 985, 50, { font: F.chei, weight: 900, color: 'primary', maxW: 280 })];
        }),
        ...btn('foot', 540, 1220, 620, '11/11 00:00 準時開搶', 'accent', 'text', 44, 112),
      ],
      zones: { head: [0, 0, 1080, 220], hero: [0, 220, 1080, 620], body: [0, 840, 1080, 260], foot: [0, 1120, 1080, 230] } },

    { id: 'pro-shop-10', cat: 'shop', name: '新品三大特點', size: 'ig45',
      palettes: [pal('簡約白', '#f7f7f7', '#111111', '#3a86ff', '#111111', '#e9e9e9'), pal('暖橘', '#fff7f0', '#e85d04', '#1d3557', '#2b1405', '#ffe4cc'), pal('草綠', '#f3f8f1', '#386641', '#f2a541', '#18261a', '#dcebd6')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'NEW PRODUCT', 70, 95, 34, { align: 'left', font: F.mont, weight: 700, color: 'accent', sp: 400 }),
        T('head', '隨行保溫杯 500ml', 70, 185, 86, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title', maxW: 940 }),
        P('hero', 330, 600, 520, 640, 'insulated water bottle', 'cup-with-straw', { mask: 'round', radius: 40, shadow: SOFT }),
        ...[['01', '12 小時保冰保溫'], ['02', '一鍵彈蓋單手開'], ['03', '可放進手搖杯架']].flatMap(([n, s], i) => {
          const y = 390 + i * 200;
          return [
            T('hero', n, 650, y, 80, { align: 'left', font: F.bebas, color: 'accent' }),
            T('hero', s, 650, y + 70, 38, { align: 'left', font: F.chei, weight: 900, color: 'text', maxW: 380 }),
            R('hero', 830, y + 120, 360, 2, 'text', { op: 0.15 }),
          ];
        }),
        T('foot', '$890', 70, 1225, 110, { align: 'left', font: F.bebas, color: 'primary', role: 'price' }),
        T('foot', '四色可選・終身保固', 75, 1305, 30, { align: 'left', color: 'text', op: 0.7 }),
        ...btn('foot', 850, 1250, 340, '立即購買'),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 680], body: [0, 940, 1080, 0], foot: [0, 1140, 1080, 210] } },

    { id: 'pro-shop-11', cat: 'shop', name: '尺寸規格表', size: 'ig45',
      palettes: [pal('丹寧', '#f3f6fa', '#1f3b70', '#e07a5f', '#14213d', '#dbe4f0'), pal('卡其', '#f7f3ea', '#6b5b3e', '#c1666b', '#2b2416', '#eae1cc'), pal('石墨', '#f4f4f4', '#2f2f2f', '#4ecdc4', '#151515', '#e2e2e2')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'SIZE GUIDE', 540, 95, 36, { font: F.mont, weight: 700, color: 'accent', sp: 500 }),
        T('head', '寬版棉 T 尺寸表', 540, 190, 88, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        P('hero', 540, 430, 520, 300, 'folded t-shirt', 't-shirt', { mask: 'round', radius: 30 }),
        R('hero', 540, 640, 940, 80, 'primary', { radius: 16 }),
        ...['尺寸', '肩寬', '胸寬', '衣長'].map((h, j) => T('hero', h, 190 + j * 235, 640, 36, { weight: 900, color: 'light' })),
        ...[['S', 50, 54, 68], ['M', 52, 57, 71], ['L', 54, 60, 74], ['XL', 56, 63, 77]].flatMap((r, i) => {
          const y = 730 + i * 82;
          return [
            ...(i % 2 ? [] : [R('hero', 540, y, 940, 82, 'soft')]),
            ...r.map((v, j) => T('hero', String(v), 190 + j * 235, y, 38, { font: j ? F.hei : F.mont, weight: j ? 400 : 700, color: 'text' })),
          ];
        }),
        T('body', '單位：公分，平量誤差 ±2cm', 540, 1090, 34, { color: 'text', op: 0.7 }),
        ...bar('身高 170 / 體重 65 穿 L・不確定尺寸可私訊詢問', 'primary'),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 790], body: [0, 1050, 1080, 120], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-shop-12', cat: 'shop', name: '使用前後對比', size: 'ig45',
      palettes: [pal('清潔藍', '#eef6fb', '#0466c8', '#ffb703', '#0b2545', '#d2e6f6'), pal('薄荷', '#effaf6', '#00916e', '#ff6f59', '#0a2b22', '#cdeee3'), pal('紫羅蘭', '#f5f2fb', '#6a4c93', '#ffca3a', '#21173a', '#e3daf3')],
      bg: { fill: 'bg' },
      layers: [
        T('head', '用了就知道差別', 540, 115, 88, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        T('head', '萬用去汙清潔劑', 540, 205, 46, { weight: 700, color: 'primary' }),
        P('hero', 290, 560, 440, 520, 'dirty kitchen stove', 'soap', { mask: 'round', radius: 30 }),
        P('hero', 790, 560, 440, 520, 'clean kitchen', 'sparkles', { mask: 'round', radius: 30 }),
        R('hero', 290, 340, 200, 70, 'text', { radius: 35 }), T('hero', 'BEFORE', 290, 340, 32, { font: F.mont, weight: 700, color: 'light', sp: 200 }),
        R('hero', 790, 340, 200, 70, 'accent', { radius: 35 }), T('hero', 'AFTER', 790, 340, 32, { font: F.mont, weight: 700, color: 'text', sp: 200 }),
        O('hero', 540, 560, 120, 'primary', { shadow: SH }),
        I('hero', 'i-arrow-right', 540, 560, 64, 'light'),
        T('body', '噴一下、等 3 分鐘、輕鬆擦掉', 540, 920, 50, { font: F.chei, weight: 900, color: 'text' }),
        T('body', '無毒配方・不傷手・小孩寵物安心', 540, 995, 36, { color: 'text', op: 0.75 }),
        T('foot', '$299 / 2 入', 70, 1230, 76, { align: 'left', font: F.chei, weight: 900, color: 'primary', role: 'price', maxW: 520 }),
        ...btn('foot', 850, 1230, 340, '馬上試試'),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 580], body: [0, 850, 1080, 230], foot: [0, 1130, 1080, 220] } },

    { id: 'pro-shop-13', cat: 'shop', name: '限量倒數', size: 'ig45',
      palettes: [pal('警示紅', '#1a1a1a', '#ff3b30', '#ffcc00', '#0d0d0d', '#333333'), pal('寶石藍', '#0b1d3a', '#2f80ed', '#ffd166', '#050e1d', '#1d3660'), pal('鐵灰橘', '#2b2d31', '#ff7a1a', '#f4f4f4', '#141517', '#45474c')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'LIMITED EDITION', 540, 100, 40, { font: F.mont, weight: 700, color: 'primary', sp: 500 }),
        T('head', '限量 300 組', 540, 200, 108, { font: F.chei, weight: 900, color: 'light', role: 'title' }),
        P('hero', 540, 580, 760, 560, 'limited edition sneakers', 'running-shoe', { mask: 'round', radius: 30, shadow: SH }),
        T('body', '剩餘數量', 120, 940, 38, { align: 'left', weight: 700, color: 'light' }),
        T('body', '36 / 300', 960, 940, 52, { align: 'right', font: F.bebas, color: 'accent' }),
        R('body', 540, 1010, 840, 36, 'soft', { radius: 18 }),
        R('body', 177, 1010, 114, 36, 'primary', { radius: 18 }),
        T('body', '賣完不再補貨', 540, 1090, 40, { weight: 900, color: 'primary' }),
        ...btn('foot', 540, 1240, 640, '立即搶購 $3,680', 'primary', 'light', 46, 112),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 600], body: [0, 870, 1080, 280], foot: [0, 1150, 1080, 200] } },

    { id: 'pro-shop-14', cat: 'shop', name: '滿額贈', size: 'ig45',
      palettes: [pal('蜜桃', '#fff1ec', '#e76f51', '#2a9d8f', '#3a1a12', '#ffdcd0'), pal('奶霜藍', '#eef4fb', '#3d5a80', '#ee6c4d', '#1b263b', '#d6e3f2'), pal('玫瑰金', '#fbf2ef', '#b76e79', '#c9a66b', '#3a1e22', '#f1dcd8')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'GIFT WITH PURCHASE', 540, 95, 34, { font: F.mont, weight: 700, color: 'accent', sp: 300 }),
        T('head', '買就送！', 540, 195, 120, { font: F.chei, weight: 900, color: 'primary', role: 'title' }),
        ...[['滿 $1,500', '送 旅行組', 'travel size cosmetics', 'lotion-bottle'], ['滿 $3,000', '送 化妝包', 'makeup pouch', 'purse'], ['滿 $5,000', '送 香氛蠟燭', 'scented candle', 'candle']].flatMap(([a, b, kw, fb], i) => {
          const y = 420 + i * 220;
          return [
            R('hero', 540, y, 940, 190, i === 2 ? 'primary' : 'light', { radius: 30, shadow: SOFT }),
            P('hero', 190, y, 150, 150, kw, fb, { mask: 'circle' }),
            T('hero', a, 310, y - 35, 50, { align: 'left', font: F.chei, weight: 900, color: i === 2 ? 'light' : 'primary' }),
            T('hero', b, 310, y + 35, 40, { align: 'left', weight: 700, color: i === 2 ? 'light' : 'text', maxW: 600 }),
          ];
        }),
        T('body', '贈品數量有限，送完為止', 540, 1110, 36, { color: 'text', op: 0.7 }),
        ...bar('活動期間 5/1－5/31｜官網・門市同步', 'primary'),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 780], body: [0, 1050, 1080, 130], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-shop-15', cat: 'shop', name: '優惠券', size: 'ig45',
      palettes: [pal('檸檬', '#fff9db', '#f08c00', '#2b8a3e', '#2b1d00', '#ffec99'), pal('珊瑚', '#fff0ee', '#e03131', '#1971c2', '#2b0808', '#ffc9c9'), pal('湖水', '#e6fcf5', '#0ca678', '#f76707', '#062b20', '#c3fae8')],
      bg: { fill: 'bg' },
      layers: [
        T('head', '新會員限定', 540, 120, 72, { font: F.chei, weight: 900, color: 'text' }),
        T('head', '領券現折', 540, 220, 64, { font: F.chei, weight: 900, color: 'primary', role: 'title' }),
        R('hero', 540, 600, 940, 500, 'primary', { radius: 36, shadow: SH }),
        O('hero', 70, 600, 90, 'bg'), O('hero', 1010, 600, 90, 'bg'),
        R('hero', 760, 600, 4, 400, 'light', { op: 0.6 }),
        T('hero', '$', 170, 560, 90, { font: F.anton, color: 'accent' }),
        T('hero', '200', 400, 590, 250, { font: F.anton, color: 'light' }),
        T('hero', '滿 $1,000 可用', 400, 760, 38, { weight: 700, color: 'light' }),
        T('hero', 'COUPON', 880, 600, 44, { font: F.mont, weight: 700, color: 'light', angle: 90, sp: 300 }),
        T('body', '優惠碼', 540, 945, 36, { weight: 700, color: 'text', op: 0.7 }),
        R('body', 540, 1030, 520, 100, 'light', { radius: 18, stroke: { color: 'primary', width: 4 } }),
        T('body', 'HELLO200', 540, 1030, 60, { font: F.mont, weight: 700, color: 'primary', sp: 200 }),
        T('foot', '使用期限 30 天・每人限用一次', 540, 1260, 34, { color: 'text', op: 0.7 }),
      ],
      zones: { head: [0, 0, 1080, 290], hero: [0, 290, 1080, 610], body: [0, 900, 1080, 290], foot: [0, 1190, 1080, 160] } },

    { id: 'pro-shop-16', cat: 'shop', name: '會員日', size: 'ig45',
      palettes: [pal('尊榮金', '#14110f', '#14110f', '#d4af37', '#0a0807', '#2a2420'), pal('紫晶', '#1f0f3a', '#1f0f3a', '#c8a2ff', '#0e061c', '#33205a'), pal('酒紅', '#2b0b14', '#2b0b14', '#f0c27b', '#14050a', '#4a1525')],
      bg: { fill: 'bg' },
      layers: [
        I('head', 'i-crown', 540, 95, 110, 'accent'),
        T('head', 'MEMBER DAY', 540, 200, 40, { font: F.playfair, weight: 700, color: 'accent', sp: 500 }),
        T('hero', '會員日', 540, 360, 150, { font: F.serif, weight: 900, color: 'light', role: 'title' }),
        T('hero', '每月 15 日', 540, 500, 56, { font: F.serif, weight: 700, color: 'accent' }),
        R('hero', 540, 600, 100, 3, 'accent'),
        ...[['一般會員', '9 折'], ['金卡會員', '85 折'], ['黑卡會員', '8 折＋免運']].flatMap(([a, b], i) => {
          const y = 700 + i * 110;
          return [
            T('hero', a, 220, y, 42, { align: 'left', font: F.serif, weight: 700, color: 'light' }),
            T('hero', b, 860, y, 52, { align: 'right', font: F.serif, weight: 900, color: 'accent' }),
            R('hero', 540, y + 50, 640, 1, 'accent', { op: 0.4 }),
          ];
        }),
        ...btn('foot', 540, 1150, 560, '登入查看我的等級', 'accent', 'text'),
        T('foot', '還不是會員？加入即送 $100 購物金', 540, 1265, 32, { color: 'light', op: 0.8 }),
      ],
      zones: { head: [0, 0, 1080, 240], hero: [0, 240, 1080, 820], body: [0, 1060, 1080, 0], foot: [0, 1060, 1080, 290] } },

    { id: 'pro-shop-17', cat: 'shop', name: '直播預告', size: 'ig45',
      palettes: [pal('直播紅', '#fff0f3', '#ff0050', '#00d2ff', '#2b0010', '#ffd1dc'), pal('暗夜', '#111827', '#ef4444', '#22d3ee', '#0b0f19', '#1f2937'), pal('元氣橘', '#fff5e6', '#ff6a00', '#7c3aed', '#2b1400', '#ffe0bd')],
      bg: { fill: 'bg' },
      layers: [
        R('head', 210, 95, 260, 84, 'primary', { radius: 42 }),
        O('head', 120, 95, 22, 'light'),
        T('head', 'LIVE', 225, 95, 44, { font: F.anton, color: 'light', sp: 200 }),
        T('head', '直播開箱', 70, 210, 104, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title' }),
        P('hero', 540, 590, 940, 600, 'live streaming host', 'mobile-phone', { mask: 'round', radius: 36 }),
        R('hero', 540, 840, 940, 100, 'text', { op: 0.75, port: true }),
        T('hero', '今晚 8 點・主播小安帶你逛', 540, 840, 42, { weight: 900, color: 'light', maxW: 880 }),
        ...['直播限定 下殺 3 折', '每 30 分鐘抽免單', '留言 +1 就有機會'].flatMap((s, i) => row('body', 'i-zap', s, 95, 980 + i * 64, 38, 'text', 'primary')),
        T('foot', '鎖定 FB / IG / YouTube @yourbrand', 540, 1290, 34, { weight: 700, color: 'primary' }),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 620], body: [0, 900, 1080, 300], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-shop-18', cat: 'shop', name: '節日禮盒', size: 'ig45',
      palettes: [pal('紅金', '#fdf6ec', '#b5121b', '#d4a017', '#2b0a0a', '#f5e3c7'), pal('森綠金', '#f4f6ef', '#1f4d3a', '#c9a227', '#10261c', '#e1e8d5'), pal('藏青銀', '#f3f5f9', '#1d2b4f', '#9aa5b1', '#0e1628', '#dde3ee')],
      bg: { fill: 'bg' },
      layers: [
        I('full', 'd-sparkles', 920, 200, 200, 'accent', { op: 0.7 }),
        I('full', 'd-sparkles', 150, 980, 160, 'accent', { op: 0.6 }),
        T('head', 'GIFT BOX', 540, 100, 38, { font: F.playfair, weight: 700, color: 'accent', sp: 500 }),
        T('head', '心意禮盒', 540, 205, 120, { font: F.serif, weight: 900, color: 'primary', role: 'title' }),
        P('hero', 540, 570, 720, 540, 'gift box', 'wrapped-gift', { mask: 'round', radius: 30, stroke: { color: 'accent', width: 6 } }),
        I('hero', 't-ribbon', 540, 830, 560, 'primary'),
        T('hero', '送禮自用兩相宜', 540, 820, 38, { font: F.serif, weight: 900, color: 'light' }),
        T('body', '手工果醬 3 入＋司康 6 入', 540, 1000, 46, { font: F.serif, weight: 700, color: 'text' }),
        T('body', '$1,280', 540, 1090, 84, { font: F.playfair, weight: 700, color: 'primary', role: 'price' }),
        T('foot', '企業訂購 30 盒以上享 9 折・可印賀卡', 540, 1265, 34, { color: 'text', op: 0.8 }),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 640], body: [0, 920, 1080, 220], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-shop-19', cat: 'shop', name: '穿搭 Lookbook', size: 'ig45',
      palettes: [pal('米杏', '#f3ede4', '#2b2b2b', '#b08968', '#1a1a1a', '#e5dccd'), pal('霧藍', '#eef1f4', '#2e3a4b', '#8aa0b8', '#151c26', '#dde3ea'), pal('橄欖', '#f2f1e8', '#3a3d2b', '#8d8f5a', '#1b1c12', '#e3e2d0')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'LOOKBOOK', 70, 110, 96, { align: 'left', font: F.playfair, weight: 700, color: 'text', role: 'title' }),
        T('head', '2027 秋冬新品', 75, 205, 40, { align: 'left', weight: 700, color: 'accent', sp: 100 }),
        P('hero', 330, 650, 520, 780, 'fashion model autumn outfit', 'coat', { mask: 'rect' }),
        P('hero', 810, 455, 380, 390, 'knit sweater fashion', 'scarf', { mask: 'rect' }),
        P('hero', 810, 850, 380, 390, 'fashion accessories', 'handbag', { mask: 'rect' }),
        T('body', 'LOOK 01｜羊毛大衣 $3,980・針織衫 $1,280', 70, 1120, 34, { align: 'left', color: 'text', maxW: 940 }),
        R('foot', 540, 1230, 940, 2, 'text', { op: 0.3 }),
        T('foot', 'YOUR BRAND', 70, 1285, 34, { align: 'left', font: F.mont, weight: 700, color: 'text', sp: 400 }),
        T('foot', '全系列 9 折至 10/31', 1010, 1285, 34, { align: 'right', weight: 700, color: 'accent' }),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 800], body: [0, 1060, 1080, 120], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-shop-20', cat: 'shop', name: '清倉特賣', size: 'ig45',
      palettes: [pal('黃黑', '#ffd400', '#111111', '#e10600', '#111111', '#ffe666'), pal('紅白', '#e10600', '#ffffff', '#ffd400', '#3a0000', '#ff4d4d', '#ffffff'), pal('藍黃', '#0047ab', '#ffd400', '#ffffff', '#001a40', '#2a66c4', '#111111')],
      bg: { fill: 'bg' },
      layers: [
        R('head', 540, 60, 1300, 90, 'primary', { angle: -3 }),
        T('head', 'SALE・SALE・SALE・SALE・SALE・SALE', 540, 60, 44, { font: F.anton, color: 'bg', angle: -3, sp: 100 }),
        T('hero', '清倉', 540, 320, 260, { font: F.chei, weight: 900, color: 'primary', role: 'title' }),
        T('hero', '大特賣', 540, 540, 170, { font: F.chei, weight: 900, color: 'primary' }),
        I('hero', 't-burst', 850, 690, 330, 'accent'),
        T('hero', '最低\n1 折', 850, 690, 70, { font: F.chei, weight: 900, color: 'light', lh: 1.0 }),
        P('hero', 330, 760, 460, 300, 'clearance sale rack clothes', 'shopping-bags', { mask: 'round', radius: 20 }),
        T('body', '換季出清・數量有限・售完為止', 540, 1000, 48, { weight: 900, color: 'primary' }),
        R('foot', 540, 1220, 1080, 180, 'primary'),
        T('foot', '12/26－12/31｜全門市', 540, 1220, 56, { font: F.chei, weight: 900, color: 'bg' }),
      ],
      zones: { head: [0, 0, 1080, 130], hero: [0, 130, 1080, 800], body: [0, 930, 1080, 150], foot: [0, 1130, 1080, 220] } },

    { id: 'pro-shop-21', cat: 'shop', name: '年終慶', size: 'ig45',
      palettes: [pal('華麗紅', '#7a0010', '#7a0010', '#ffcf40', '#2b0005', '#a3001a'), pal('夜藍金', '#0a1f44', '#0a1f44', '#ffd166', '#030c1f', '#173569'), pal('墨綠金', '#0f2e22', '#0f2e22', '#e9c46a', '#051510', '#1c4a38')],
      bg: { fill: 'primary', grad: 'text' },
      layers: [
        S('head', 'fireworks', 150, 240, 180),
        S('head', 'sparkles', 930, 240, 140),
        T('head', 'ANNIVERSARY SALE', 540, 110, 36, { font: F.mont, weight: 700, color: 'accent', sp: 400 }),
        T('head', '年終慶', 540, 230, 140, { font: F.sung, weight: 900, color: 'accent', role: 'title' }),
        ...[['周年慶', '滿 $3,000 送 $300'], ['加碼', '刷卡再回饋 10%'], ['限定', '福袋 $999 起']].flatMap(([a, b], i) => {
          const y = 470 + i * 170;
          return [
            R('hero', 540, y, 900, 140, 'light', { op: 0.08, radius: 70 }),
            R('hero', 220, y, 220, 100, 'accent', { radius: 50 }),
            T('hero', a, 220, y, 40, { font: F.sung, weight: 900, color: 'text' }),
            T('hero', b, 360, y, 50, { align: 'left', font: F.sung, weight: 900, color: 'light', maxW: 600 }),
          ];
        }),
        T('body', '11/1（五）－ 11/17（日）', 540, 1010, 60, { font: F.sung, weight: 900, color: 'accent' }),
        T('foot', '全台百貨專櫃・官方網路商店同步', 540, 1250, 36, { color: 'light', weight: 700 }),
      ],
      zones: { head: [0, 0, 1080, 340], hero: [0, 340, 1080, 580], body: [0, 920, 1080, 200], foot: [0, 1180, 1080, 170] } },

    { id: 'pro-shop-22', cat: 'shop', name: '新色上市', size: 'ig45',
      palettes: [pal('奶油', '#faf6f0', '#2b2b2b', '#d08c60', '#1a1a1a', '#efe6da'), pal('清灰', '#f4f5f7', '#1f2933', '#7b8794', '#111820', '#e4e7eb'), pal('嫩粉', '#fff6f7', '#3d2c2e', '#e5989b', '#1e1415', '#fbe4e6')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'NEW COLORS', 540, 100, 36, { font: F.mont, weight: 700, color: 'accent', sp: 500 }),
        T('head', '經典帆布鞋 4 款新色', 540, 195, 76, { font: F.chei, weight: 900, color: 'text', role: 'title', maxW: 980 }),
        P('hero', 540, 560, 900, 540, 'canvas sneakers', 'running-shoe', { mask: 'round', radius: 36 }),
        ...[['#e9e4d8', '燕麥白'], ['#2f3e46', '石墨黑'], ['#a3b18a', '鼠尾草'], ['#e5989b', '乾燥玫瑰']].flatMap(([c, n], i) => {
          const x = 210 + i * 220;
          return [O('body', x, 940, 120, c, { stroke: { color: 'text', width: 3 }, opStroke: 0.2, shadow: SOFT }), T('body', n, x, 1040, 34, { weight: 700, color: 'text' })];
        }),
        T('foot', '$1,690', 70, 1250, 92, { align: 'left', font: F.bebas, color: 'text', role: 'price' }),
        ...btn('foot', 850, 1250, 340, '選我的顏色', 'text'),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 600], body: [0, 860, 1080, 240], foot: [0, 1160, 1080, 190] } },

    { id: 'pro-shop-23', cat: 'shop', name: '團購價', size: 'ig45',
      palettes: [pal('團購綠', '#f0f9f0', '#2b9348', '#ffb703', '#0b2b14', '#d3efd8'), pal('團購橘', '#fff6ed', '#f3722c', '#277da1', '#2b1405', '#ffe1c7'), pal('團購藍', '#eef5ff', '#1e6fd9', '#ff9f1c', '#0b1f3a', '#d4e5ff')],
      bg: { fill: 'bg' },
      layers: [
        T('head', '揪團更便宜', 540, 120, 112, { font: F.ground, weight: 900, color: 'primary', role: 'title' }),
        T('head', '屏東愛文芒果 5 斤裝', 540, 220, 48, { weight: 700, color: 'text' }),
        P('hero', 540, 470, 900, 360, 'mango fruit', 'mango', { mask: 'round', radius: 30 }),
        ...[['1 箱', '$980', 'soft', 'text'], ['3 箱', '$890 / 箱', 'soft', 'text'], ['5 箱以上', '$820 / 箱', 'primary', 'light']].flatMap(([a, b, bgc, tc], i) => {
          const x = 200 + i * 340;
          return [
            R('body', x, 860, 300, 220, bgc, { radius: 28, shadow: i === 2 ? SH : null }),
            T('body', a, x, 800, 40, { font: F.ground, weight: 900, color: tc }),
            T('body', b, x, 880, 52, { font: F.chei, weight: 900, color: i === 2 ? 'light' : 'primary', maxW: 280 }),
            ...(i === 2 ? [T('body', '最划算', x, 935, 30, { weight: 700, color: 'accent' })] : []),
          ];
        }),
        T('body', '產地直送・壞果包退', 540, 1040, 40, { weight: 700, color: 'text' }),
        ...btn('foot', 380, 1230, 560, '+1 加入團購群組', 'primary'),
        Q('foot', 900, 1230, 170),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 400], body: [0, 690, 1080, 410], foot: [0, 1120, 1080, 230] } },

    { id: 'pro-shop-24', cat: 'shop', name: '抽獎活動', size: 'ig45',
      palettes: [pal('派對粉', '#fff0f6', '#e64980', '#fab005', '#3a0d1f', '#ffdeeb'), pal('活力藍', '#eaf4ff', '#1c7ed6', '#ff922b', '#0b2340', '#d0e6ff'), pal('螢光綠', '#111111', '#a3e635', '#f472b6', '#050505', '#262626', '#111111')],
      bg: { fill: 'bg' },
      layers: [
        S('head', 'wrapped-gift', 160, 150, 180, { angle: -10 }),
        S('head', 'party-popper', 930, 150, 160),
        T('head', 'GIVEAWAY', 540, 95, 40, { font: F.mont, weight: 700, color: 'primary', sp: 500 }),
        T('head', '抽獎送好禮', 540, 200, 100, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        P('hero', 540, 520, 600, 420, 'wireless earbuds gift', 'headphone', { mask: 'round', radius: 30, stroke: { color: 'primary', width: 8 } }),
        T('hero', '獎品：無線耳機 3 名', 540, 790, 48, { font: F.chei, weight: 900, color: 'primary' }),
        ...[['1', '追蹤 @yourbrand'], ['2', '按讚這篇貼文'], ['3', '留言標記 2 位朋友']].flatMap(([n, s], i) => {
          const x = 200 + i * 340;
          return [O('body', x, 920, 90, 'primary'), T('body', n, x, 920, 52, { font: F.bebas, color: 'light' }), T('body', s, x, 1010, 32, { weight: 700, color: 'text', maxW: 300 })];
        }),
        T('foot', '6/30 23:59 截止・7/1 直播抽出', 540, 1210, 38, { weight: 900, color: 'text' }),
        T('foot', '本活動與 Instagram 無關', 540, 1285, 28, { color: 'text', op: 0.6 }),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 570], body: [0, 840, 1080, 260], foot: [0, 1140, 1080, 210] } },

    { id: 'pro-shop-25', cat: 'shop', name: '購物須知', size: 'ig45',
      palettes: [pal('乾淨藍', '#f5f8fc', '#2f6fed', '#f9a826', '#13223d', '#e1eafb'), pal('大地', '#f7f3ec', '#8a5a44', '#6b9080', '#2b1f17', '#ebe0d0'), pal('墨黑', '#f4f4f4', '#222222', '#e63946', '#111111', '#e2e2e2')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'Q&A', 70, 100, 44, { align: 'left', font: F.anton, color: 'primary', sp: 200 }),
        T('head', '購物須知', 70, 200, 104, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title' }),
        ...[['i-truck', '出貨時間', '付款後 1－3 個工作天出貨'], ['i-package', '運費', '超商 $60・宅配 $100・滿 $999 免運'], ['i-credit-card', '付款方式', '信用卡・LINE Pay・ATM 轉帳・貨到付款'], ['i-recycle', '退換貨', '到貨 7 天內，商品未使用可退換'], ['i-message-circle', '客服時間', '週一至週五 10:00－18:00']].flatMap(([ic, a, b], i) => {
          const y = 380 + i * 160;
          return [
            O('hero', 130, y, 100, 'soft'),
            I('hero', ic, 130, y, 54, 'primary'),
            T('hero', a, 210, y - 28, 40, { align: 'left', font: F.chei, weight: 900, color: 'text' }),
            T('hero', b, 210, y + 28, 32, { align: 'left', color: 'text', op: 0.75, maxW: 800 }),
          ];
        }),
        ...bar('有任何問題，歡迎私訊 LINE @yourbrand', 'primary'),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 820], body: [0, 1100, 1080, 130], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-shop-26', cat: 'shop', name: '開學季', size: 'ig45',
      palettes: [pal('黑板綠', '#24473a', '#24473a', '#ffd166', '#0f2219', '#34624f'), pal('天藍', '#d7ecff', '#1d4e89', '#ff6b6b', '#0b2340', '#b8dcff', '#ffffff'), pal('鉛筆黃', '#ffe680', '#2b2b2b', '#e63946', '#1a1a1a', '#fff1b3')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'BACK TO SCHOOL', 540, 100, 40, { font: F.mont, weight: 700, color: 'accent', sp: 400 }),
        T('head', '開學季', 540, 210, 130, { font: F.ground, weight: 900, color: 'light', landColor: 'light', role: 'title' }),
        S('hero', 'backpack', 300, 520, 300),
        S('hero', 'pencil', 650, 440, 170, { angle: 30 }),
        S('hero', 'books', 800, 620, 220),
        S('hero', 'alarm-clock', 560, 680, 140),
        R('body', 540, 950, 940, 200, 'light', { radius: 30 }),
        T('body', '文具・書包・水壺 全面 8 折', 540, 910, 50, { font: F.ground, weight: 900, color: 'primary', maxW: 880 }),
        T('body', '學生出示學生證再送筆記本', 540, 990, 36, { weight: 700, color: 'text' }),
        T('foot', '8/15－9/15｜好文具 全門市', 540, 1260, 40, { font: F.ground, weight: 900, color: 'light' }),
      ],
      zones: { head: [0, 0, 1080, 300], hero: [0, 300, 1080, 520], body: [0, 820, 1080, 280], foot: [0, 1180, 1080, 170] } },

    { id: 'pro-shop-27', cat: 'shop', name: '寵物用品', size: 'ig45',
      palettes: [pal('奶茶', '#fbf3e8', '#b07d4f', '#5fa8a0', '#3a2716', '#f0dfc6'), pal('天空', '#eef7fd', '#4a90c2', '#ffb347', '#14324a', '#d6eaf8'), pal('莓果', '#fff2f4', '#d6577b', '#6bb3a5', '#3a1420', '#ffdbe4')],
      bg: { fill: 'bg' },
      layers: [
        ...[[120, 1100, -20], [980, 320, 25], [940, 1150, 10]].map(([x, y, a]) => I('full', 'i-paw-print', x, y, 110, 'primary', { op: 0.18, angle: a })),
        T('head', '毛孩專屬', 70, 115, 64, { align: 'left', font: F.ground, weight: 900, color: 'primary' }),
        T('head', '無穀主食罐', 70, 220, 104, { align: 'left', font: F.ground, weight: 900, color: 'text', role: 'title' }),
        P('hero', 540, 590, 640, 640, 'cute cat', 'cat-face', { mask: 'circle', stroke: { color: 'light', width: 16 } }),
        R('hero', 860, 340, 260, 90, 'accent', { radius: 45, angle: 6 }),
        T('hero', '獸醫推薦', 860, 340, 40, { font: F.ground, weight: 900, color: 'light', angle: 6 }),
        ...[['i-leaf', '無穀低敏'], ['i-droplet', '高含水量'], ['i-heart', '真肉含量 95%']].flatMap(([ic, s], i) => {
          const x = 200 + i * 340;
          return [I('body', ic, x, 975, 56, 'primary'), T('body', s, x, 1045, 36, { font: F.ground, weight: 900, color: 'text' })];
        }),
        ...bar('一箱 24 罐 $1,290・訂閱制每月自動送', 'primary'),
      ],
      zones: { head: [0, 0, 1080, 290], hero: [0, 290, 1080, 620], body: [0, 910, 1080, 200], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-shop-28', cat: 'shop', name: '3C 新品', size: 'ig45',
      palettes: [pal('太空黑', '#0a0a0f', '#1c1c24', '#7c5cff', '#050508', '#25252f'), pal('冰川藍', '#06141f', '#0f2a3d', '#38bdf8', '#020a10', '#173a52'), pal('鈦金', '#121212', '#1e1e1e', '#c9b38a', '#080808', '#2b2b2b')],
      bg: { fill: 'bg' },
      layers: [
        O('hero', 540, 600, 700, 'accent', { op: 0.25, shadow: { color: 'rgba(124,92,255,0.8)', blur: 120, x: 0, y: 0 } }),
        P('hero', 540, 600, 560, 560, 'smartwatch product dark', 'watch', { mask: 'circle' }),
        T('head', 'INTRODUCING', 540, 110, 36, { font: F.mont, weight: 500, color: 'accent', sp: 800 }),
        T('head', 'Watch X', 540, 215, 110, { font: F.mont, weight: 700, color: 'light', role: 'title' }),
        ...[['7 天', '續航'], ['5ATM', '防水'], ['1.9"', 'AMOLED']].flatMap(([a, b], i) => {
          const x = 220 + i * 320;
          return [T('body', a, x, 960, 64, { font: F.mont, weight: 700, color: 'light' }), T('body', b, x, 1030, 32, { color: 'accent', weight: 700 })];
        }),
        T('foot', '9/20 上市・預購送錶帶', 70, 1250, 40, { align: 'left', weight: 700, color: 'light', maxW: 560 }),
        ...btn('foot', 850, 1250, 340, '了解更多', 'accent', 'light'),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 620], body: [0, 900, 1080, 200], foot: [0, 1160, 1080, 190] } },

    { id: 'pro-shop-29', cat: 'shop', name: '小農直送', size: 'ig45',
      palettes: [pal('田園', '#f6f3e8', '#5b7d3a', '#d98e04', '#26321a', '#e6e9d0'), pal('紅土', '#f8efe6', '#a44a3f', '#6a994e', '#2e1a14', '#efd9c7'), pal('稻穗', '#fbf6e3', '#8a6d1f', '#3d7a5a', '#2e2510', '#f1e6bd')],
      bg: { fill: 'bg' },
      layers: [
        P('hero', 540, 380, 1080, 760, 'farm vegetables harvest', 'ear-of-corn', { grow: true }),
        R('head', 230, 90, 320, 84, 'light', { radius: 42 }),
        T('head', '產地直送', 230, 90, 40, { font: F.kai, weight: 700, color: 'primary' }),
        T('body', '當季有機蔬菜箱', 70, 850, 92, { align: 'left', font: F.kai, weight: 700, color: 'text', role: 'title', maxW: 940 }),
        T('body', '花蓮小農・無農藥・清晨採收當天出貨', 70, 945, 40, { align: 'left', font: F.kai, color: 'text', maxW: 940 }),
        ...[['小箱 3－4 人', '$480'], ['大箱 5－6 人', '$780']].flatMap(([a, b], i) => {
          const x = 290 + i * 500;
          return [R('body', x, 1070, 460, 120, 'soft', { radius: 24 }), T('body', a, x - 200, 1070, 36, { align: 'left', font: F.kai, weight: 700, color: 'text' }), T('body', b, x + 200, 1070, 56, { align: 'right', font: F.bebas, color: 'primary' })];
        }),
        ...bar('每週二、五出貨｜訂購 LINE @example', 'primary'),
      ],
      zones: { head: [0, 0, 1080, 200], hero: [0, 0, 1080, 770], body: [0, 770, 1080, 460], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-shop-30', cat: 'shop', name: '品牌故事', size: 'ig45',
      palettes: [pal('木質', '#f3ece2', '#4a3728', '#b5835a', '#231a12', '#e4d6c3'), pal('海霧', '#eef2f3', '#2c3e50', '#7f8c8d', '#151f28', '#dbe2e5'), pal('苔蘚', '#eff1ea', '#3b4a35', '#9a8c58', '#1b2318', '#dde2d2')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'OUR STORY', 540, 100, 36, { font: F.playfair, weight: 700, color: 'accent', sp: 500 }),
        T('head', '一雙手，做一件事', 540, 200, 84, { font: F.serif, weight: 900, color: 'text', role: 'title', maxW: 980 }),
        P('hero', 540, 560, 880, 520, 'craftsman hands leather workshop', 'scissors', { mask: 'rect' }),
        R('hero', 540, 560, 840, 480, 'bg', { op: 0, stroke: { color: 'light', width: 3 }, opStroke: 0.8 }),
        T('body', '2015 年，我們在台南老街開了第一間工作室。\n每一個皮件都從裁切、縫線到上蠟，\n由同一位師傅完成。', 540, 1000, 38, { font: F.serif, color: 'text', lh: 1.6, maxW: 960 }),
        L('foot', 540, 1240, 110),
        T('foot', 'YOUR BRAND LEATHER', 540, 1320, 24, { font: F.mont, weight: 700, color: 'text', sp: 400 }),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 580], body: [0, 850, 1080, 320], foot: [0, 1170, 1080, 180] } },
  ];
});
