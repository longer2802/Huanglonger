// 進階範本（餐飲 09～30）。圖層寫法同 pro.js：x、y 是中心，設計尺寸 1080×1350。
window.PRO_MORE = window.PRO_MORE || [];
window.PRO_MORE.push(({ F, T, R, O, P, I, S, Q, L, pal, SH, SOFT, row }) => {
  const btn = (zone, x, y, w, text, color = 'primary', tcolor = 'light', size = 42, h = 104) => [
    R(zone, x, y, w, h, color, { radius: h / 2 }), T(zone, text, x, y, size, { weight: 900, color: tcolor, role: 'button', maxW: w - 40 }),
  ];
  const bar = (text, color = 'primary', tcolor = 'light', size = 34) => [
    R('foot', 540, 1290, 1080, 120, color), T('foot', text, 540, 1290, size, { color: tcolor, weight: 700, maxW: 980 }),
  ];
  return [
    { id: 'pro-food-09', cat: 'food', name: '手搖飲新品', size: 'ig45',
      palettes: [pal('黑糖', '#fff4e6', '#8b4513', '#ffb347', '#2b1708', '#f6dcc0'), pal('芋頭紫', '#f7f0fb', '#7b4fa0', '#f5b0cb', '#2a1638', '#e6d6f2'), pal('抹茶', '#f1f8ef', '#3f7d3a', '#e9c46a', '#16301a', '#d6ead2'), pal('蜜桃', '#fff3ef', '#e2725b', '#ffd166', '#3a1a12', '#ffd9cc')],
      bg: { fill: 'bg' },
      layers: [
        R('hero', 800, 600, 520, 800, 'primary', { radius: 260 }),
        P('hero', 800, 600, 440, 720, 'bubble tea', 'bubble-tea', { mask: 'round', radius: 220 }),
        T('head', 'NEW DRINK', 70, 110, 36, { align: 'left', font: F.mont, weight: 700, color: 'primary', sp: 400 }),
        T('head', '黑糖\n珍珠鮮奶', 70, 300, 100, { align: 'left', font: F.chei, weight: 900, color: 'text', lh: 1.05, role: 'title' }),
        T('hero', '手炒黑糖・\n鮮奶直送・\nQ 彈現煮珍珠', 70, 640, 40, { align: 'left', weight: 700, color: 'text', lh: 1.5, maxW: 400 }),
        O('hero', 300, 860, 220, 'accent', { shadow: SOFT }),
        T('hero', '$65', 300, 860, 78, { font: F.bebas, color: 'text', role: 'price' }),
        T('body', '大杯 700cc・甜度冰塊可調', 540, 1100, 38, { color: 'text', op: 0.75 }),
        ...bar('茶好喝｜全台 30 家門市・外送平台同步販售'),
      ],
      zones: { head: [0, 0, 1080, 420], hero: [0, 420, 1080, 600], body: [0, 1020, 1080, 170], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-food-10', cat: 'food', name: '咖啡廳菜單', size: 'ig45',
      palettes: [pal('焦糖', '#f4ede4', '#6f4e37', '#c08552', '#2b1d14', '#e6d5c3'), pal('墨綠', '#eef2ee', '#2f4f3f', '#b08d57', '#18261f', '#d6e0d8'), pal('黑白', '#f7f7f5', '#222222', '#a3835b', '#111111', '#e5e3de')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'COFFEE MENU', 540, 100, 34, { font: F.mont, weight: 700, color: 'accent', sp: 600 }),
        T('head', '日日咖啡', 540, 190, 96, { font: F.serif, weight: 900, color: 'text', role: 'title' }),
        R('head', 540, 255, 80, 4, 'accent'),
        ...[['濃縮咖啡', 'ESPRESSO', '70'], ['美式咖啡', 'AMERICANO', '90'], ['拿鐵', 'CAFFÈ LATTE', '120'], ['卡布奇諾', 'CAPPUCCINO', '120'], ['焦糖瑪奇朵', 'CARAMEL MACCHIATO', '140'], ['手沖單品', 'POUR OVER', '160']].flatMap(([n, en, p], i) => {
          const y = 345 + i * 92;
          return [
            T('hero', n, 120, y - 10, 42, { align: 'left', font: F.serif, weight: 700, color: 'text' }),
            T('hero', en, 120, y + 30, 20, { align: 'left', font: F.mont, weight: 500, color: 'text', op: 0.55, sp: 200 }),
            T('hero', p, 960, y, 48, { align: 'right', font: F.playfair, weight: 700, color: 'primary' }),
          ];
        }),
        P('body', 540, 1020, 840, 250, 'latte art', 'hot-beverage', { mask: 'round', radius: 30 }),
        T('foot', '燕麥奶 +15・加濃縮 +20｜08:00－18:00', 540, 1280, 32, { color: 'text', op: 0.8, maxW: 980 }),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 600], body: [0, 880, 1080, 290], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-food-11', cat: 'food', name: '蛋糕預購', size: 'ig45',
      palettes: [pal('草莓奶油', '#fff6f6', '#e05a6d', '#ffd166', '#4a1d24', '#ffe0e4'), pal('巧克力', '#f6efe9', '#5c3a21', '#e9a86b', '#2b1a10', '#ead9c8'), pal('藍莓', '#f3f5fc', '#4b5bab', '#f7a072', '#1b1f3b', '#dde2f5')],
      bg: { fill: 'bg' },
      layers: [
        I('head', 'd-confetti', 900, 120, 200, 'accent', { op: 0.8 }),
        T('head', '生日蛋糕預購', 540, 120, 96, { font: F.ground, weight: 900, color: 'primary', role: 'title' }),
        T('head', '提前 3 天預訂，指定日期取貨', 540, 215, 40, { color: 'text', weight: 700 }),
        O('hero', 540, 580, 620, 'soft'),
        P('hero', 540, 580, 540, 540, 'birthday cake', 'birthday-cake', { mask: 'circle', stroke: { color: 'light', width: 14 } }),
        ...[['6 吋', '$880', 240], ['8 吋', '$1,280', 840]].flatMap(([s, p, x]) => [
          O('hero', x, 790, 200, 'primary', { shadow: SOFT }),
          T('hero', s, x, 760, 36, { weight: 900, color: 'light' }),
          T('hero', p, x, 815, 50, { font: F.bebas, color: 'light' }),
        ]),
        T('body', '草莓鮮奶油・巧克力・芋泥 三種口味', 540, 950, 42, { weight: 700, color: 'text', maxW: 980 }),
        T('body', '可加購寫字牌、蠟燭、保冷袋', 540, 1020, 36, { color: 'text', op: 0.7 }),
        ...btn('foot', 380, 1240, 560, 'LINE 預訂 @example'),
        Q('foot', 900, 1240, 170),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 620], body: [0, 890, 1080, 220], foot: [0, 1140, 1080, 210] } },

    { id: 'pro-food-12', cat: 'food', name: '今日便當', size: 'ig45',
      palettes: [pal('木盒', '#f7f0e3', '#a0522d', '#2e8b57', '#2b1d10', '#ecdcc0'), pal('和風藍', '#eef3f7', '#264653', '#e76f51', '#14232b', '#d5e2ea'), pal('元氣紅', '#fff5ef', '#c1121f', '#f4a261', '#2b0d0d', '#ffdcd0')],
      bg: { fill: 'bg' },
      layers: [
        R('head', 540, 130, 1080, 260, 'primary'),
        T('head', 'TODAY', 70, 62, 34, { align: 'left', font: F.mont, weight: 700, color: 'light', op: 0.75, sp: 400 }),
        T('head', '今日便當', 70, 170, 96, { align: 'left', font: F.chei, weight: 900, color: 'light', role: 'title' }),
        T('head', '週一～週五', 1010, 175, 40, { align: 'right', weight: 700, color: 'light', op: 0.9 }),
        ...[['一', '三杯雞腿', 'curry rice', 'poultry-leg'], ['二', '紅燒排骨', 'pork chop rice', 'cut-of-meat'], ['三', '鹽烤鯖魚', 'grilled fish', 'sushi'], ['四', '咖哩豬排', 'katsu curry', 'curry-rice'], ['五', '滷肉雞腿', 'braised pork rice', 'cooked-rice']].flatMap(([d, n, kw, fb], i) => {
          const cx = i < 3 ? 200 + i * 340 : 370 + (i - 3) * 340, y = i < 3 ? 470 : 820;
          return [
            P('hero', cx, y - 40, 300, 220, kw, fb, { mask: 'round', radius: 24 }),
            O('hero', cx - 130, y - 140, 84, 'accent'),
            T('hero', d, cx - 130, y - 140, 40, { font: F.chei, weight: 900, color: 'light' }),
            T('hero', n, cx, y + 110, 40, { font: F.chei, weight: 900, color: 'text', maxW: 300 }),
          ];
        }),
        T('body', '每份 $110・附三樣配菜＋例湯', 540, 1080, 48, { font: F.chei, weight: 900, color: 'primary', role: 'price' }),
        ...bar('10 份以上可外送｜訂購 02-0000-0000', 'text'),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 760], body: [0, 1020, 1080, 170], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-food-13', cat: 'food', name: '火鍋吃到飽', size: 'ig45',
      palettes: [pal('麻辣紅', '#2a0a0a', '#b3001b', '#ffc93c', '#140404', '#4a1414'), pal('暗金', '#1a1a1a', '#3a2e1f', '#e0b354', '#0d0d0d', '#2e2a22'), pal('昆布綠', '#0f2420', '#1f5f4a', '#f2c14e', '#07120f', '#1f3a33')],
      bg: { fill: 'bg' },
      layers: [
        P('hero', 540, 420, 1080, 840, 'hot pot', 'steaming-bowl', { grow: true }),
        R('hero', 540, 600, 1080, 480, 'bg', { fade: true }),
        T('head', 'ALL YOU CAN EAT', 540, 110, 40, { font: F.mont, weight: 700, color: 'accent', sp: 400, shadow: SH }),
        T('hero', '火鍋吃到飽', 540, 700, 130, { font: F.chei, weight: 900, color: 'light', shadow: SH, role: 'title' }),
        T('body', '平日午餐', 280, 930, 40, { weight: 700, color: 'light', op: 0.85 }),
        T('body', '$599', 280, 1020, 120, { font: F.bebas, color: 'accent', role: 'price' }),
        R('body', 540, 975, 4, 170, 'light', { op: 0.3 }),
        T('body', '假日晚餐', 800, 930, 40, { weight: 700, color: 'light', op: 0.85 }),
        T('body', '$699', 800, 1020, 120, { font: F.bebas, color: 'accent' }),
        T('foot', '用餐 100 分鐘・另收 10% 服務費・兒童半價', 540, 1220, 34, { color: 'light', op: 0.85, maxW: 980 }),
        T('foot', '訂位 02-0000-0000', 540, 1290, 40, { weight: 900, color: 'light' }),
      ],
      zones: { head: [0, 0, 1080, 220], hero: [0, 0, 1080, 860], body: [0, 860, 1080, 300], foot: [0, 1160, 1080, 190] } },

    { id: 'pro-food-14', cat: 'food', name: '燒肉套餐', size: 'ig45',
      palettes: [pal('炭火', '#141414', '#e85d04', '#ffba08', '#0a0a0a', '#2a2a2a'), pal('和牛紅', '#1b0d0d', '#9d0208', '#f48c06', '#0d0505', '#3a1a1a'), pal('墨藍', '#0b1320', '#1b4965', '#f4a261', '#050a12', '#1c2a3a')],
      bg: { fill: 'bg' },
      layers: [
        T('head', '炭火燒肉', 70, 120, 112, { align: 'left', font: F.sung, weight: 900, color: 'light', role: 'title' }),
        T('head', 'YAKINIKU', 75, 215, 40, { align: 'left', font: F.mont, weight: 700, color: 'primary', sp: 600 }),
        P('hero', 540, 560, 960, 560, 'yakiniku grill', 'cut-of-meat', { mask: 'round', radius: 20 }),
        R('hero', 880, 330, 260, 260, 'primary', { angle: 45, shadow: SH }),
        T('hero', '雙人\n套餐', 880, 330, 52, { font: F.chei, weight: 900, color: 'light', lh: 1.05 }),
        ...[['極上牛五花', '翼板・牛舌'], ['松阪豬', '雞腿・海鮮拼盤'], ['時蔬', '白飯・味噌湯']].flatMap(([a, b], i) => {
          const x = 200 + i * 340;
          return [T('body', a, x, 935, 40, { font: F.chei, weight: 900, color: 'accent', maxW: 320 }), T('body', b, x, 990, 30, { color: 'light', op: 0.75, maxW: 320 })];
        }),
        T('body', '$1,680 / 2 人', 540, 1095, 72, { font: F.chei, weight: 900, color: 'light', role: 'price' }),
        R('foot', 540, 1260, 1080, 2, 'primary', { op: 0.6 }),
        T('foot', '燒肉亭｜每日 17:00－24:00｜訂位 0000-000-000', 540, 1300, 32, { color: 'light', op: 0.8, maxW: 980 }),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 600], body: [0, 860, 1080, 320], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-food-15', cat: 'food', name: '早午餐拼貼', size: 'ig45',
      palettes: [pal('日光', '#fffaf0', '#f4a261', '#2a9d8f', '#3a2b1a', '#fde7c8'), pal('莓果', '#fff5f8', '#d6336c', '#5c940d', '#3a1020', '#ffdbe6'), pal('天空', '#f3f8fc', '#3a86ff', '#ffbe0b', '#10213a', '#d9e8fb')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'Brunch Time', 540, 100, 64, { font: F.pacifico, color: 'primary' }),
        T('head', '週末早午餐', 540, 205, 96, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        P('hero', 300, 470, 440, 380, 'pancakes', 'pancakes', { mask: 'round', radius: 30 }),
        P('hero', 780, 470, 440, 380, 'eggs benedict', 'cooking', { mask: 'round', radius: 30 }),
        P('hero', 300, 870, 440, 380, 'avocado toast', 'avocado', { mask: 'round', radius: 30 }),
        P('hero', 780, 870, 440, 380, 'fruit smoothie bowl', 'strawberry', { mask: 'round', radius: 30 }),
        O('hero', 540, 670, 220, 'primary', { shadow: SH }),
        T('hero', '套餐\n$320', 540, 670, 52, { font: F.chei, weight: 900, color: 'light', lh: 1.05 }),
        T('body', '主餐任選＋咖啡或茶・週六日 09:00－15:00', 540, 1150, 38, { weight: 700, color: 'text', maxW: 980 }),
        ...bar('早安食堂｜台北市範例路 6 號', 'primary'),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 820], body: [0, 1090, 1080, 130], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-food-16', cat: 'food', name: '麵包出爐時間', size: 'ig45',
      palettes: [pal('小麥', '#fbf5ea', '#b5651d', '#7a5c3e', '#2e1f10', '#f1e2c8'), pal('奶油藍', '#f3f6f8', '#3d5a80', '#e0a458', '#1b263b', '#dde6ee'), pal('可可', '#f5eee9', '#4e342e', '#c49a6c', '#21150f', '#e6d6ca')],
      bg: { fill: 'bg' },
      layers: [
        P('hero', 540, 330, 1080, 660, 'bakery bread', 'bread', { grow: true }),
        R('head', 260, 90, 380, 90, 'light', { radius: 45 }),
        T('head', 'FRESH BAKED', 260, 90, 30, { font: F.mont, weight: 700, color: 'primary', sp: 300 }),
        T('body', '今日出爐時間', 70, 740, 84, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title' }),
        ...[['07:30', '可頌・肉桂捲'], ['10:00', '吐司・菠蘿麵包'], ['13:00', '歐式麵包・貝果'], ['16:00', '蛋塔・司康']].flatMap(([tm, s], i) => {
          const y = 850 + i * 80;
          return [
            T('body', tm, 70, y, 52, { align: 'left', font: F.bebas, color: 'primary' }),
            R('body', 225, y, 30, 4, 'accent'),
            T('body', s, 260, y, 40, { align: 'left', weight: 700, color: 'text', maxW: 760 }),
          ];
        }),
        ...bar('小麥麵包坊｜售完為止・可電話預留', 'primary'),
      ],
      zones: { head: [0, 0, 1080, 200], hero: [0, 0, 1080, 670], body: [0, 670, 1080, 560], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-food-17', cat: 'food', name: '調酒 Happy Hour', size: 'ig45',
      palettes: [pal('霓虹粉', '#120c24', '#ff2e88', '#00e5ff', '#07040f', '#2a1f4a'), pal('琥珀', '#151015', '#ff8c42', '#ffd166', '#0a070a', '#30242a'), pal('青檸', '#0b1a16', '#00c896', '#f9f871', '#050d0b', '#1a332b')],
      bg: { fill: 'bg' },
      layers: [
        O('hero', 540, 560, 620, 'bg', { op: 0, stroke: { color: 'primary', width: 10 }, opStroke: 1, shadow: { color: 'rgba(255,46,136,0.8)', blur: 40, x: 0, y: 0 } }),
        P('hero', 540, 560, 560, 560, 'cocktail bar', 'tropical-drink', { mask: 'circle' }),
        T('head', 'HAPPY', 540, 110, 120, { font: F.anton, color: 'primary', sp: 200, shadow: { color: 'rgba(255,46,136,0.7)', blur: 30, x: 0, y: 0 } }),
        T('head', 'HOUR', 540, 215, 80, { font: F.anton, color: 'accent', sp: 600 }),
        T('body', '每天 18:00－20:00', 540, 935, 56, { font: F.chei, weight: 900, color: 'light' }),
        T('body', '指定調酒 第二杯 $1', 540, 1030, 72, { font: F.chei, weight: 900, color: 'accent', role: 'title' }),
        T('foot', '未滿 18 歲請勿飲酒・飲酒過量有害健康', 540, 1210, 28, { color: 'light', op: 0.6 }),
        T('foot', 'BAR NIGHT｜台北市範例路 99 號 B1', 540, 1280, 34, { font: F.mont, weight: 700, color: 'light' }),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 600], body: [0, 870, 1080, 280], foot: [0, 1150, 1080, 200] } },

    { id: 'pro-food-18', cat: 'food', name: '健康餐盒', size: 'ig45',
      palettes: [pal('酪梨', '#f4f9ee', '#4c8c2b', '#f6bd60', '#1d2f13', '#dcedc8'), pal('鮭魚', '#fff6f2', '#e76f51', '#2a9d8f', '#2b1610', '#ffe2d6'), pal('海鹽', '#f1f7f8', '#1d7874', '#ee964b', '#0f2a2a', '#d3eaea')],
      bg: { fill: 'bg' },
      layers: [
        T('head', 'HEALTHY BOX', 70, 95, 34, { align: 'left', font: F.mont, weight: 700, color: 'primary', sp: 400 }),
        T('head', '低卡健康餐盒', 70, 185, 92, { align: 'left', font: F.chei, weight: 900, color: 'text', role: 'title', maxW: 940 }),
        P('hero', 400, 580, 640, 600, 'healthy salad bowl', 'green-salad', { mask: 'round', radius: 320 }),
        ...[['熱量', '450 kcal'], ['蛋白質', '35 g'], ['膳食纖維', '12 g']].flatMap(([k, v], i) => {
          const y = 410 + i * 170;
          return [
            R('hero', 880, y, 260, 140, 'light', { radius: 24, shadow: SOFT }),
            T('hero', k, 880, y - 30, 30, { weight: 700, color: 'text', op: 0.7 }),
            T('hero', v, 880, y + 22, 48, { font: F.bebas, color: 'primary' }),
          ];
        }),
        T('body', '舒肥雞胸・糙米・時蔬・溫泉蛋', 70, 960, 44, { align: 'left', weight: 700, color: 'text', maxW: 940 }),
        T('body', '一盒 $150，訂 10 盒送 1 盒', 70, 1040, 56, { align: 'left', font: F.chei, weight: 900, color: 'primary', role: 'price', maxW: 940 }),
        ...bar('週一～週五 外送辦公室｜LINE @example', 'primary'),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 640], body: [0, 900, 1080, 300], foot: [0, 1230, 1080, 120] } },

    { id: 'pro-food-19', cat: 'food', name: '夜市小吃', size: 'ig45',
      palettes: [pal('夜市', '#1c1340', '#ff6b35', '#ffd23f', '#0d0820', '#3b2e6e'), pal('紅燈籠', '#3b0d0c', '#e63946', '#ffd166', '#1c0505', '#5c1a18'), pal('藍夜', '#0b2545', '#13c4a3', '#ffd23f', '#051326', '#1d3e66')],
      bg: { fill: 'bg' },
      layers: [
        ...Array.from({ length: 7 }, (_, i) => S('head', 'red-paper-lantern', 90 + i * 150, 60, 90)),
        T('head', '銅板美食', 540, 205, 120, { font: F.chei, weight: 900, color: 'accent', role: 'title', stroke: { color: 'primary', width: 6 } }),
        ...[['雞排', '$80', 'fried chicken', 'poultry-leg'], ['蚵仔煎', '$70', 'oyster omelette', 'oyster'], ['大腸包小腸', '$65', 'taiwanese sausage', 'hot-dog'], ['珍奶', '$50', 'bubble tea', 'bubble-tea']].flatMap(([n, p, kw, fb], i) => {
          const x = i % 2 ? 790 : 290, y = i < 2 ? 470 : 800;
          return [
            R('hero', x, y, 460, 300, 'light', { radius: 28 }),
            P('hero', x - 90, y, 230, 230, kw, fb, { mask: 'circle' }),
            T('hero', n, x + 120, y - 40, 40, { font: F.chei, weight: 900, color: 'text', maxW: 200 }),
            T('hero', p, x + 120, y + 40, 64, { font: F.bebas, color: 'primary' }),
          ];
        }),
        T('body', '每晚 17:00 開賣・現點現做', 540, 1065, 44, { weight: 700, color: 'light' }),
        T('foot', '士林夜市 範例攤位 25 號', 540, 1270, 40, { font: F.chei, weight: 900, color: 'accent' }),
      ],
      zones: { head: [0, 0, 1080, 290], hero: [0, 290, 1080, 680], body: [0, 970, 1080, 190], foot: [0, 1180, 1080, 170] } },

    { id: 'pro-food-20', cat: 'food', name: '拉麵職人', size: 'ig45',
      palettes: [pal('豚骨', '#f3ece1', '#1f1f1f', '#c1121f', '#111111', '#e2d7c5'), pal('醬油', '#2b1d14', '#f3ece1', '#e09f3e', '#f3ece1', '#3e2b1f', '#2b1d14'), pal('味噌', '#f6e7cb', '#7f4f24', '#bc4749', '#2b1a0a', '#ead2a8')],
      bg: { fill: 'bg' },
      layers: [
        P('hero', 690, 600, 780, 1000, 'ramen bowl', 'steaming-bowl', { mask: 'round', radius: 10 }),
        T('head', '濃厚豚骨', 130, 430, 120, { font: F.sung, weight: 900, color: 'primary', role: 'title', angle: 90 }),
        R('head', 260, 160, 80, 220, 'accent'),
        T('head', '新登場', 260, 160, 40, { font: F.sung, weight: 900, color: 'light', angle: 90 }),
        T('body', '熬煮 18 小時的白湯，配上炙燒叉燒', 70, 1160, 40, { align: 'left', font: F.sung, weight: 700, color: 'text', maxW: 940 }),
        T('foot', '一碗 $260', 70, 1265, 68, { align: 'left', font: F.sung, weight: 900, color: 'accent', role: 'price' }),
        T('foot', 'RAMEN SHOP', 1010, 1265, 32, { align: 'right', font: F.mont, weight: 700, color: 'text', sp: 300 }),
      ],
      zones: { head: [0, 0, 300, 1100], hero: [300, 100, 780, 1000], body: [0, 1110, 1080, 100], foot: [0, 1210, 1080, 140] } },

    { id: 'pro-food-21', cat: 'food', name: '母親節套餐', size: 'ig45',
      palettes: [pal('康乃馨', '#fff1f3', '#d63a5a', '#f9c74f', '#3d0f1a', '#ffd6de'), pal('香檳', '#faf6ef', '#9a6b4a', '#d4a373', '#2e2117', '#efe3d2'), pal('薰衣草', '#f7f3fc', '#7b5ea7', '#f2a7c3', '#2a1d3a', '#e7defa')],
      bg: { fill: 'bg' },
      layers: [
        I('head', 'd-branch', 120, 140, 220, 'accent', { op: 0.7, angle: -20 }),
        I('head', 'd-branch', 960, 140, 220, 'accent', { op: 0.7, angle: 110 }),
        T('head', "Mother's Day", 540, 95, 52, { font: F.pacifico, color: 'primary' }),
        T('head', '謝謝媽媽', 540, 200, 112, { font: F.serif, weight: 900, color: 'text', role: 'title' }),
        P('hero', 540, 580, 700, 560, 'elegant dinner table', 'rose', { mask: 'arch', stroke: { color: 'primary', width: 8 } }),
        S('hero', 'bouquet', 860, 790, 170),
        T('body', '四人份精緻套餐 $3,280', 540, 955, 64, { font: F.serif, weight: 900, color: 'primary', role: 'price' }),
        T('body', '5/1－5/12 用餐，媽媽送康乃馨一朵', 540, 1040, 40, { color: 'text' }),
        ...btn('foot', 540, 1240, 560, '線上訂位'),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 610], body: [0, 880, 1080, 290], foot: [0, 1170, 1080, 180] } },

    { id: 'pro-food-22', cat: 'food', name: '店休公告', size: 'ig45',
      palettes: [pal('柔和米', '#f6f1e9', '#5e503f', '#c9a227', '#22201c', '#e9e0d1'), pal('清爽藍', '#eef4fa', '#335c81', '#f4a261', '#14243a', '#d8e5f1'), pal('嫩綠', '#f2f8ef', '#4f772d', '#f6bd60', '#1f2d14', '#dcebd2')],
      bg: { fill: 'bg' },
      layers: [
        R('hero', 540, 660, 860, 780, 'light', { radius: 40, shadow: SOFT }),
        T('head', 'NOTICE', 540, 110, 40, { font: F.mont, weight: 700, color: 'accent', sp: 600 }),
        T('head', '公休公告', 540, 210, 108, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        I('hero', 'i-calendar-days', 540, 330, 110, 'primary'),
        T('hero', '2/9（一）－ 2/14（六）', 540, 460, 64, { font: F.chei, weight: 900, color: 'primary' }),
        R('hero', 540, 540, 600, 3, 'text', { op: 0.15 }),
        T('hero', '春節期間店休，\n2/15（日）起照常營業。\n\n休假期間 LINE 訊息\n將於開店後依序回覆。', 540, 760, 42, { color: 'text', lh: 1.5, maxW: 760 }),
        T('body', '祝大家新年快樂、萬事如意！', 540, 1120, 46, { font: F.kai, weight: 700, color: 'text' }),
        T('foot', '日日咖啡 敬上', 540, 1270, 36, { color: 'text', op: 0.7 }),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 800], body: [0, 1060, 1080, 140], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-food-23', cat: 'food', name: '年菜預購', size: 'ig45',
      palettes: [pal('中國紅', '#a4161a', '#a4161a', '#f2c14e', '#3b0507', '#c42a2f'), pal('墨金', '#1b1b1b', '#1b1b1b', '#d4af37', '#0a0a0a', '#2e2e2e'), pal('朱紫', '#5a1846', '#5a1846', '#f6c453', '#24071b', '#7a2a62')],
      bg: { fill: 'primary', grad: 'text' },
      layers: [
        S('head', 'red-envelope', 130, 120, 140, { angle: -12 }),
        S('head', 'firecracker', 960, 120, 140, { angle: 12 }),
        T('head', '年菜預購', 540, 130, 120, { font: F.sung, weight: 900, color: 'accent', role: 'title' }),
        T('head', '團圓好味・宅配到府', 540, 230, 42, { font: F.sung, weight: 700, color: 'light' }),
        P('hero', 540, 580, 880, 560, 'chinese new year feast', 'fish-cake-with-swirl', { mask: 'round', radius: 30, stroke: { color: 'accent', width: 6 } }),
        ...[['佛跳牆', 210], ['紅燒蹄膀', 540], ['烏魚子', 870]].flatMap(([s, x]) => [
          R('body', x, 950, 280, 80, 'bg', { op: 0, stroke: { color: 'accent', width: 3 }, opStroke: 1, radius: 40 }), T('body', s, x, 950, 38, { font: F.sung, weight: 900, color: 'light' }),
        ]),
        T('body', '六菜一湯 $3,888', 540, 1065, 70, { font: F.sung, weight: 900, color: 'accent', role: 'price' }),
        T('foot', '1/20 前預訂享 95 折・冷凍宅配', 540, 1210, 36, { color: 'light', weight: 700 }),
        T('foot', '訂購專線 0800-000-000', 540, 1285, 40, { font: F.sung, weight: 900, color: 'accent' }),
      ],
      zones: { head: [0, 0, 1080, 280], hero: [0, 280, 1080, 600], body: [0, 880, 1080, 260], foot: [0, 1150, 1080, 200] } },

    { id: 'pro-food-24', cat: 'food', name: '外帶自取優惠', size: 'ig45',
      palettes: [pal('番茄紅', '#ffefe6', '#e63946', '#1d3557', '#2b0e10', '#ffd4c2'), pal('芥末黃', '#fff8db', '#e09f3e', '#335c67', '#2b2108', '#fde9a9'), pal('橄欖', '#f3f5e9', '#606c38', '#dda15e', '#283618', '#e2e6cc')],
      bg: { fill: 'bg' },
      layers: [
        R('full', 540, 675, 1080, 1350, 'primary', { op: 0.08 }),
        T('head', 'TAKE OUT', 540, 105, 44, { font: F.anton, color: 'primary', sp: 400 }),
        T('head', '外帶自取', 540, 200, 108, { font: F.chei, weight: 900, color: 'text', role: 'title' }),
        R('hero', 540, 560, 900, 520, 'primary', { radius: 40, shadow: SOFT }),
        R('hero', 540, 560, 840, 460, 'bg', { op: 0, stroke: { color: 'light', width: 4 }, opStroke: 0.6, radius: 30 }),
        T('hero', '全品項', 540, 410, 56, { font: F.chei, weight: 900, color: 'light' }),
        T('hero', '9', 470, 590, 260, { font: F.anton, color: 'accent' }),
        T('hero', '折', 660, 630, 110, { font: F.chei, weight: 900, color: 'light' }),
        S('hero', 'bento-box', 870, 760, 150),
        S('hero', 'shopping-bags', 200, 760, 150),
        T('body', '線上點餐、到店自取，免排隊！', 540, 925, 46, { weight: 700, color: 'text' }),
        T('body', '不可與其他優惠併用', 540, 995, 32, { color: 'text', op: 0.6 }),
        ...btn('foot', 380, 1215, 560, '立即線上點餐'),
        Q('foot', 900, 1215, 170),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 600], body: [0, 870, 1080, 230], foot: [0, 1100, 1080, 250] } },

    { id: 'pro-food-25', cat: 'food', name: '主廚推薦', size: 'ig45',
      palettes: [pal('經典黑', '#f5f1ea', '#1d1d1d', '#b08d57', '#111111', '#e7e0d3'), pal('勃根地', '#f7efef', '#6d1a36', '#d4a373', '#2b0a16', '#ecd9de'), pal('鼠尾草', '#f1f4ef', '#3f5e4b', '#c08552', '#18261d', '#dbe4d8')],
      bg: { fill: 'bg' },
      layers: [
        T('head', "CHEF'S RECOMMENDATION", 540, 95, 34, { font: F.playfair, weight: 700, color: 'accent', sp: 300 }),
        T('head', '主廚推薦套餐', 540, 190, 96, { font: F.serif, weight: 900, color: 'text', role: 'title' }),
        R('hero', 540, 470, 960, 360, 'primary', { radius: 30 }),
        P('hero', 240, 470, 280, 280, 'chef portrait', 'cook', { mask: 'circle', stroke: { color: 'accent', width: 8 } }),
        T('hero', '主廚 李奕凡', 430, 410, 54, { align: 'left', font: F.serif, weight: 900, color: 'light' }),
        T('hero', '法式料理 15 年・米其林餐廳經歷', 430, 490, 32, { align: 'left', color: 'accent', maxW: 560 }),
        T('hero', '「用在地食材，做一桌好菜。」', 430, 555, 32, { align: 'left', font: F.kai, color: 'light', op: 0.9, maxW: 560 }),
        ...[['前菜', '煙燻鮭魚塔塔'], ['湯品', '松露野菇濃湯'], ['主菜', '香煎干貝佐白酒醬'], ['甜點', '焦糖烤布蕾']].flatMap(([k, v], i) => {
          const x = i % 2 ? 790 : 290, y = i < 2 ? 760 : 900;
          return [
            T('hero', k, x, y - 30, 30, { font: F.serif, weight: 700, color: 'accent', sp: 300 }),
            T('hero', v, x, y + 20, 44, { font: F.serif, weight: 700, color: 'text', maxW: 440 }),
          ];
        }),
        R('body', 540, 1020, 120, 3, 'accent'),
        T('body', '$1,880 / 位', 540, 1100, 80, { font: F.playfair, weight: 700, color: 'primary', role: 'price' }),
        T('foot', '需提前一天預約・每日限量 10 席', 540, 1265, 34, { color: 'text', op: 0.75 }),
      ],
      zones: { head: [0, 0, 1080, 260], hero: [0, 260, 1080, 720], body: [0, 980, 1080, 200], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-food-26', cat: 'food', name: '草莓季', size: 'ig45',
      palettes: [pal('草莓紅', '#fff0f0', '#e63946', '#2d6a4f', '#3a0d10', '#ffd1d1'), pal('牛奶粉', '#fff7f9', '#f2668b', '#80b918', '#3a1520', '#ffe0e9'), pal('奶油黃', '#fffbea', '#e85d04', '#2b9348', '#2b1a05', '#fff0b3')],
      bg: { fill: 'bg' },
      layers: [
        ...[[120, 120, 120, -20], [960, 100, 100, 25], [90, 1100, 110, 15], [990, 1150, 130, -10]].map(([x, y, s, a]) => S('full', 'strawberry', x, y, s, { angle: a, op: 0.9 })),
        T('head', 'STRAWBERRY SEASON', 540, 105, 36, { font: F.mont, weight: 700, color: 'accent', sp: 300 }),
        T('head', '草莓季限定', 540, 205, 112, { font: F.ground, weight: 900, color: 'primary', role: 'title' }),
        P('hero', 540, 600, 760, 640, 'strawberry dessert', 'strawberry', { mask: 'round', radius: 380 }),
        R('hero', 830, 360, 250, 90, 'accent', { radius: 45, angle: 8 }),
        T('hero', '期間限定', 830, 360, 40, { font: F.ground, weight: 900, color: 'light', angle: 8 }),
        T('body', '草莓千層・草莓大福・草莓牛奶', 540, 990, 44, { weight: 700, color: 'text', maxW: 980 }),
        T('body', '12 月－3 月 每日限量', 540, 1065, 56, { font: F.ground, weight: 900, color: 'primary' }),
        T('foot', '甜點日和｜台中市範例路 23 號', 540, 1270, 34, { color: 'text', op: 0.8 }),
      ],
      zones: { head: [0, 0, 1080, 270], hero: [0, 270, 1080, 660], body: [0, 930, 1080, 230], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-food-27', cat: 'food', name: '披薩買大送小', size: 'ig45',
      palettes: [pal('義式紅', '#c1121f', '#c1121f', '#fdf0d5', '#3a0508', '#e04a52'), pal('羅勒綠', '#2d6a4f', '#2d6a4f', '#fefae0', '#0f2a1d', '#40916c'), pal('起司黃', '#f6aa1c', '#f6aa1c', '#621708', '#3a1c02', '#ffc94d', '#621708')],
      bg: { fill: 'primary' },
      layers: [
        T('head', '買大送小', 70, 130, 120, { align: 'left', font: F.chei, weight: 900, color: 'accent', role: 'title' }),
        T('head', 'PIZZA DAY', 75, 235, 44, { align: 'left', font: F.anton, color: 'light', sp: 300 }),
        P('hero', 620, 630, 760, 760, 'pizza', 'pizza', { mask: 'circle', stroke: { color: 'accent', width: 16 } }),
        P('hero', 210, 760, 300, 300, 'pizza slice', 'pizza', { mask: 'circle', stroke: { color: 'accent', width: 10 } }),
        I('hero', 't-burst', 870, 340, 260, 'accent'),
        T('hero', '每週二', 870, 340, 44, { font: F.chei, weight: 900, color: 'text' }),
        T('body', '點 12 吋披薩，送 6 吋瑪格麗特', 540, 1110, 46, { weight: 900, color: 'light', maxW: 980 }),
        R('foot', 540, 1260, 1080, 180, 'accent'),
        T('foot', '外送專線 0800-000-000', 70, 1260, 46, { align: 'left', font: F.chei, weight: 900, color: 'text', maxW: 720 }),
        Q('foot', 960, 1260, 140),
      ],
      zones: { head: [0, 0, 1080, 290], hero: [0, 290, 1080, 750], body: [0, 1040, 1080, 130], foot: [0, 1170, 1080, 180] } },

    { id: 'pro-food-28', cat: 'food', name: '夏日冰品', size: 'ig45',
      palettes: [pal('海洋', '#e0f4ff', '#0077b6', '#ff8fab', '#03264a', '#b8e2fa'), pal('西瓜', '#eafff0', '#e63946', '#2b9348', '#2b0e10', '#c9f5d6'), pal('檸檬', '#fffbe0', '#f59f00', '#00a6a6', '#332500', '#fff0a6')],
      bg: { fill: 'bg' },
      layers: [
        I('full', 'd-waves', 540, 1250, 1300, 'primary', { op: 0.15 }),
        S('head', 'sun-with-face', 950, 130, 190),
        T('head', '夏天就是要', 70, 110, 56, { align: 'left', font: F.ground, weight: 900, color: 'text' }),
        T('head', '吃冰！', 70, 220, 130, { align: 'left', font: F.ground, weight: 900, color: 'primary', role: 'title' }),
        ...[['芒果牛奶冰', '$120', 'mango shaved ice', 'mango'], ['草莓煉乳冰', '$130', 'strawberry shaved ice', 'strawberry'], ['抹茶紅豆冰', '$110', 'matcha shaved ice', 'shaved-ice']].flatMap(([n, p, kw, fb], i) => {
          const x = 195 + i * 345;
          return [
            P('hero', x, 520, 300, 400, kw, fb, { mask: 'arch', stroke: { color: 'light', width: 10 } }),
            T('hero', n, x, 780, 38, { font: F.ground, weight: 900, color: 'text', maxW: 320 }),
            T('hero', p, x, 840, 52, { font: F.bebas, color: 'primary' }),
          ];
        }),
        T('body', '加點配料每樣 +$15・內用冰塊無限續', 540, 975, 40, { weight: 700, color: 'text', maxW: 980 }),
        ...btn('foot', 540, 1200, 600, '最新菜單看這裡', 'primary'),
      ],
      zones: { head: [0, 0, 1080, 310], hero: [0, 310, 1080, 580], body: [0, 900, 1080, 170], foot: [0, 1100, 1080, 250] } },

    { id: 'pro-food-29', cat: 'food', name: '打卡送小菜', size: 'ig45',
      palettes: [pal('IG 漸層', '#fff4f0', '#d62976', '#feda75', '#2b0f1d', '#ffe0ea'), pal('清新', '#f1fbf8', '#00a884', '#ffcc00', '#0d2b22', '#d2f3ea'), pal('暖陽', '#fff8ec', '#ef6c00', '#5c6bc0', '#2b1700', '#ffe3bf')],
      bg: { fill: 'bg' },
      layers: [
        T('head', '打卡送小菜', 540, 140, 120, { font: F.chei, weight: 900, color: 'primary', role: 'title' }),
        T('head', '跟著 3 步驟，好吃再加碼！', 540, 240, 44, { weight: 700, color: 'text' }),
        ...[['1', 'i-camera', '拍下你的餐點'], ['2', 'i-at-sign', '上傳 IG 並標記 @example'], ['3', 'i-smartphone', '給店員看，送小菜一份']].flatMap(([n, ic, s], i) => {
          const y = 410 + i * 190;
          return [
            R('hero', 540, y, 940, 160, 'light', { radius: 30, shadow: SOFT }),
            O('hero', 150, y, 110, 'primary'),
            T('hero', n, 150, y, 64, { font: F.bebas, color: 'light' }),
            I('hero', ic, 270, y, 64, 'primary'),
            T('hero', s, 330, y, 44, { align: 'left', font: F.chei, weight: 900, color: 'text', maxW: 640 }),
          ];
        }),
        P('body', 540, 1020, 900, 230, 'restaurant table food', 'fork-and-knife-with-plate', { mask: 'round', radius: 30 }),
        T('foot', '每桌限一次・活動至 12/31', 540, 1270, 34, { color: 'text', op: 0.7 }),
      ],
      zones: { head: [0, 0, 1080, 300], hero: [0, 300, 1080, 600], body: [0, 900, 1080, 260], foot: [0, 1200, 1080, 150] } },

    { id: 'pro-food-30', cat: 'food', name: '外燴包場', size: 'ig45',
      palettes: [pal('宴會金', '#1a1a1a', '#1a1a1a', '#d4af37', '#0d0d0d', '#2b2b2b'), pal('海軍藍', '#0f1e36', '#0f1e36', '#e8c07d', '#070f1c', '#1d3150'), pal('奶白', '#f8f4ec', '#3b3b3b', '#a67c52', '#1d1d1d', '#ebe3d4', '#1d1d1d')],
      bg: { fill: 'bg' },
      layers: [
        P('full', 540, 675, 1080, 1350, 'banquet catering', 'fork-and-knife-with-plate'),
        R('full', 540, 675, 1080, 1350, 'bg', { op: 0.72 }),
        R('hero', 540, 640, 900, 900, 'bg', { op: 0, stroke: { color: 'accent', width: 3 }, opStroke: 1 }),
        T('head', 'CATERING', 540, 300, 40, { font: F.playfair, weight: 700, color: 'accent', sp: 600 }),
        T('hero', '外燴・包場', 540, 420, 112, { font: F.serif, weight: 900, color: 'light', landColor: 'light', role: 'title' }),
        R('hero', 540, 510, 100, 3, 'accent'),
        T('hero', '公司尾牙｜婚宴｜生日派對\n開幕茶會｜家庭聚餐', 540, 640, 44, { font: F.serif, weight: 700, color: 'light', lh: 1.6, maxW: 780 }),
        T('hero', '20 人起・餐點客製・可到府服務', 540, 830, 36, { color: 'accent' }),
        T('body', '來電洽詢 02-0000-0000', 540, 1170, 50, { font: F.serif, weight: 900, color: 'light' }),
        T('foot', 'www.example.com', 540, 1250, 32, { font: F.mont, color: 'light', op: 0.8 }),
      ],
      zones: { head: [0, 200, 1080, 160], hero: [0, 360, 1080, 600], body: [0, 1110, 1080, 110], foot: [0, 1220, 1080, 130] } },
  ];
});
