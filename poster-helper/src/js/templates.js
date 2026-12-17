// 範本：餐飲 30、電商商品 30、活動 30、名片 15。
// 全部只用海報小幫手內建的字體、素材、貼圖（都可免費商用、不必標示作者），放進海報後每樣東西都能改。
// 座標：x、y 是「完成尺寸」寬、高的比例（0～1，物件中心）；文字大小、素材大小、圓半徑是「寬度」的比例；矩形的 h 是「高度」的比例。
const Templates = (() => {
  const SIZE = {
    a4: { unit: 'mm', w: 210, h: 297, bleed: 0, safe: true },
    ig: { unit: 'px', w: 1080, h: 1080, bleed: 0, safe: true },
    card: { unit: 'mm', w: 90, h: 54, bleed: 3, safe: true },
  };
  const F = {
    hei: 'Noto Sans TC', serif: 'Noto Serif TC', round: 'Chiron GoRound TC', cute: 'Huninn', kai: 'LXGW WenKai TC',
    sung: 'Chiron Sung HK', dela: '"Dela Gothic One", "PH Heavy TC"', pop: '"Mochiy Pop One", "PH Heavy TC"',
    bebas: 'Bebas Neue', anton: 'Anton', pacifico: 'Pacifico', playfair: 'Playfair Display', mont: 'Montserrat',
    vibes: 'Great Vibes', caveat: 'Caveat', lilita: 'Lilita One', oswald: 'Oswald', fredoka: 'Fredoka',
  };
  const T = (text, x, y, size, o = {}) => ({ t: 'text', text, x, y, size, ...o });
  const R = (x, y, w, h, fill, o = {}) => ({ t: 'rect', x, y, w, h, fill, ...o });
  const C = (x, y, r, fill, o = {}) => ({ t: 'circle', x, y, r, fill, ...o });
  const A = (id, x, y, s, color, o = {}) => ({ t: 'asset', id, x, y, s, color, ...o });
  const S = (name, x, y, s, o = {}) => ({ t: 'sticker', name, x, y, s, ...o });
  const INFO = '地址：請輸入店家地址　電話：0000-000-000';

  // ---------------- 餐飲（A4 直式） ----------------
  const FOOD_P = [
    { bg: '#fff4e0', main: '#d62828', acc: '#f77f00', dark: '#3d1f12', light: '#ffffff', soft: '#ffd9a8' },
    { bg: '#eef6ea', main: '#2d6a4f', acc: '#95d5b2', dark: '#1b3a2b', light: '#ffffff', soft: '#cdebd6' },
    { bg: '#f6efe6', main: '#7f5539', acc: '#ddb892', dark: '#3b2a1e', light: '#fffaf3', soft: '#ead7c0' },
    { bg: '#fff0f3', main: '#e05780', acc: '#ffb3c6', dark: '#5a1e33', light: '#ffffff', soft: '#ffd6e0' },
    { bg: '#e8f1fb', main: '#1d4e89', acc: '#ffc93c', dark: '#10233d', light: '#ffffff', soft: '#cfe0f5' },
    { bg: '#fff8d6', main: '#f28c28', acc: '#e63946', dark: '#402510', light: '#ffffff', soft: '#ffe6a3' },
  ];
  const DARK_P = [
    { bg: '#161616', gold: '#c9a55c', text: '#f5efe3', soft: '#262626' },
    { bg: '#14213d', gold: '#e5c07b', text: '#f8f4ea', soft: '#1f3158' },
    { bg: '#1b3a2b', gold: '#d9b86c', text: '#f5f1e6', soft: '#24503a' },
  ];
  const FOOD = [
    { title: '招牌牛肉堡', sub: '雙層起司・現點現做', price: 159, shop: '好食漢堡', en: 'BURGER', st: 'hamburger' },
    { title: '手工窯烤披薩', sub: '義式薄脆餅皮・現烤上桌', price: 299, shop: '窯烤小館', en: 'PIZZA', st: 'pizza' },
    { title: '職人手沖咖啡', sub: '每日新鮮烘焙', price: 120, shop: '晨光咖啡', en: 'COFFEE', st: 'hot-beverage',
      m: [['美式咖啡', 80], ['拿鐵', 110], ['卡布奇諾', 110], ['手沖單品', 150], ['肉桂捲', 75]] },
    { title: '黑糖珍珠鮮奶', sub: '手炒黑糖・Q彈珍珠', price: 65, shop: '茶好喝', en: 'BUBBLE TEA', st: 'bubble-tea' },
    { title: '豚骨叉燒拉麵', sub: '熬煮 12 小時濃郁湯頭', price: 220, shop: '一碗拉麵', en: 'RAMEN', st: 'steaming-bowl' },
    { title: '季節草莓蛋糕', sub: '新鮮草莓・輕盈奶油', price: 180, shop: '甜點日和', en: 'CAKE', st: 'shortcake' },
    { title: '鮮蝦手作水餃', sub: '皮薄餡多・一口爆汁', price: 90, shop: '巷口餃子館', en: 'DUMPLING', st: 'dumpling' },
    { title: '日式豬排便當', sub: '酥脆豬排・附三樣配菜', price: 120, shop: '好便當', en: 'BENTO', st: 'bento-box' },
    { title: '超值分享餐', sub: '四人同樂・一次吃飽', price: 499, shop: '炸雞研究所', en: 'COMBO', st: 'poultry-leg',
      m: [['酥脆炸雞', 'poultry-leg'], ['黃金薯條', 'french-fries'], ['起司漢堡', 'hamburger'], ['冰涼可樂', 'cup-with-straw']] },
    { title: '經典美式早午餐', sub: '鬆餅・培根・炒蛋', price: 199, shop: '週末早午餐', en: 'BRUNCH', st: 'pancakes' },
    { title: '酥脆炸雞腿', sub: '外酥內嫩・現炸上桌', price: 99, shop: '炸雞研究所', en: 'CHICKEN', st: 'poultry-leg' },
    { title: '綿綿芒果冰', sub: '愛文芒果・香濃煉乳', price: 150, shop: '冰果室', en: 'MANGO ICE', st: 'shaved-ice' },
    { title: '冰品飲料單', sub: '夏日消暑首選', price: 50, shop: '冰果室', en: 'MENU', st: 'shaved-ice',
      m: [['芒果冰', 150], ['草莓牛奶冰', 140], ['紅豆牛奶冰', 90], ['檸檬愛玉', 50], ['西瓜汁', 60]] },
    { title: '濃郁咖哩飯', sub: '十種香料慢火燉煮', price: 160, shop: '咖哩屋', en: 'CURRY', st: 'curry-rice' },
    { title: '番茄肉醬麵', sub: '慢燉肉醬・手工麵條', price: 220, shop: '義麵坊', en: 'PASTA', st: 'spaghetti' },
    { title: '輕食沙拉碗', sub: '低卡高纖・每日新鮮', price: 160, shop: '綠生活', en: 'SALAD', st: 'green-salad' },
    { title: '炭烤牛排', sub: '嚴選牛肉・炭火香氣', price: 580, shop: '炭火牛排', en: 'STEAK', st: 'cut-of-meat' },
    { title: '精釀啤酒暢飲', sub: '多款生啤任你選', price: 150, shop: '微醺酒吧', en: 'BEER', st: 'beer-mug' },
    { title: '甜甜圈派對組', sub: '六款口味一次滿足', price: 250, shop: '圈圈甜甜', en: 'DONUT', st: 'doughnut',
      m: [['巧克力', 'doughnut'], ['草莓', 'strawberry'], ['抹茶', 'teacup-without-handle'], ['蜂蜜', 'honey-pot']] },
    { title: '香濃巧克力甜甜圈', sub: '每日限量供應', price: 45, shop: '圈圈甜甜', en: 'DONUT', st: 'doughnut' },
    { title: '經典熱狗堡', sub: '德式香腸・酸菜', price: 89, shop: '街角熱狗', en: 'HOT DOG', st: 'hot-dog' },
    { title: '古早味飯糰', sub: '油條・菜脯・肉鬆', price: 45, shop: '阿嬤早餐', en: 'BREAKFAST', st: 'rice-ball' },
    { title: '關東煮菜單', sub: '柴魚昆布湯頭', price: 120, shop: '關東煮小舖', en: 'ODEN', st: 'oden',
      m: [['白蘿蔔', 20], ['魚板', 25], ['玉米', 30], ['黑輪', 25], ['綜合拼盤', 120]] },
    { title: '鮮榨西瓜汁', sub: '100% 現打不加水', price: 60, shop: '夏日果汁', en: 'FRESH', st: 'watermelon' },
    { title: '焦糖烤布丁', sub: '綿密滑順・手工製作', price: 50, shop: '布丁工房', en: 'PUDDING', st: 'custard' },
    { title: '鮮蝦天婦羅', sub: '現點現炸・酥脆輕盈', price: 180, shop: '天婦羅亭', en: 'TEMPURA', st: 'fried-shrimp' },
    { title: '墨西哥塔可', sub: '莎莎醬・新鮮酪梨', price: 129, shop: '塔可小站', en: 'TACOS', st: 'taco' },
    { title: '海鮮大餐', sub: '漁港直送・鮮甜肥美', price: 899, shop: '海港餐廳', en: 'SEAFOOD', st: 'crab' },
    { title: '早午餐套餐', sub: '附飲料・平日供應', price: 220, shop: '週末早午餐', en: 'SET', st: 'pancakes',
      m: [['法式吐司', 'bread'], ['班尼迪克蛋', 'cooking'], ['鬆餅', 'pancakes'], ['拿鐵', 'hot-beverage']] },
    { title: '人氣薯條套餐', sub: '線上點餐・快速送達', price: 199, shop: '好食漢堡', en: 'DELIVERY', st: 'french-fries' },
  ];
  const FOOD_L = [
    // 1 大圓主視覺
    (c, p) => ({ bg: p.bg, items: [
      C(0.5, 0.36, 0.38, p.soft),
      T(c.en, 0.5, 0.36, 0.24, { font: F.anton, fill: p.main, op: 0.13, mw: 0.96 }),
      S(c.st, 0.5, 0.36, 0.52),
      A('d-sparkles', 0.16, 0.12, 0.14, p.acc),
      A('t-burst', 0.8, 0.17, 0.26, p.main, { angle: -10 }),
      T('$' + c.price, 0.8, 0.17, 0.075, { font: F.bebas, fill: p.light, angle: -10 }),
      T(c.title, 0.5, 0.69, 0.1, { font: F.dela, fill: p.main, mw: 0.88 }),
      T(c.sub, 0.5, 0.765, 0.045, { weight: 500, fill: p.dark, mw: 0.85 }),
      R(0.5, 0.93, 1, 0.14, p.main),
      T(c.shop, 0.5, 0.905, 0.055, { weight: 900, fill: p.light }),
      T(INFO, 0.5, 0.955, 0.028, { fill: p.light, mw: 0.9 }),
    ] }),
    // 2 上下分割
    (c, p) => ({ bg: p.light, items: [
      R(0.5, 0.29, 1, 0.58, p.main),
      T(c.en, 0.5, 0.075, 0.055, { font: F.mont, weight: 700, fill: p.light, sp: 300, mw: 0.9 }),
      C(0.5, 0.36, 0.3, p.soft),
      S(c.st, 0.5, 0.36, 0.46),
      T(c.title, 0.5, 0.665, 0.095, { font: F.serif, weight: 900, fill: p.dark, mw: 0.9 }),
      T(c.sub, 0.5, 0.735, 0.045, { fill: p.dark, mw: 0.85 }),
      R(0.5, 0.825, 0.46, 0.075, p.acc, { rx: 0.053 }),
      T('NT$ ' + c.price, 0.5, 0.825, 0.06, { weight: 900, fill: p.dark }),
      T(c.shop, 0.5, 0.92, 0.042, { weight: 700, fill: p.dark }),
      T(INFO, 0.5, 0.96, 0.026, { fill: p.dark, op: 0.7, mw: 0.9 }),
    ] }),
    // 3 菜單清單
    (c, p) => ({ bg: p.bg, items: [
      R(0.5, 0.5, 0.9, 0.935, 'rgba(0,0,0,0)', { stroke: p.dark, sw: 0.006 }),
      R(0.5, 0.5, 0.87, 0.915, 'rgba(0,0,0,0)', { stroke: p.dark, sw: 0.002 }),
      T(c.shop, 0.5, 0.085, 0.08, { font: F.kai, weight: 700, fill: p.main, mw: 0.8 }),
      T('MENU', 0.5, 0.145, 0.042, { font: F.playfair, weight: 700, fill: p.dark, sp: 400 }),
      A('l-diamond', 0.5, 0.205, 0.5, p.dark),
      S(c.st, 0.5, 0.33, 0.25),
      ...c.m.flatMap(([n, pr], i) => {
        const y = 0.46 + i * 0.075;
        return [
          T(n, 0.15, y, 0.045, { align: 'left', weight: 700, fill: p.dark }),
          T('$' + pr, 0.85, y, 0.045, { align: 'right', weight: 900, fill: p.main }),
          R(0.5, y + 0.024, 0.7, 0.0015, p.dark, { op: 0.3 }),
        ];
      }),
      T(INFO, 0.5, 0.9, 0.028, { fill: p.dark, mw: 0.78 }),
    ] }),
    // 4 限時優惠
    (c, p) => ({ bg: [p.main, p.acc], items: [
      A('d-rays', 0.5, 0.47, 1.25, p.light, { op: 0.14 }),
      T('限時優惠', 0.5, 0.11, 0.15, { font: F.dela, fill: p.light, mw: 0.9 }),
      T(c.title, 0.5, 0.2, 0.065, { weight: 900, fill: p.light, mw: 0.9 }),
      C(0.5, 0.46, 0.33, p.light),
      S(c.st, 0.5, 0.46, 0.48),
      A('t-burst2', 0.82, 0.3, 0.26, '#ffd23f', { angle: 12 }),
      T('限量', 0.82, 0.3, 0.065, { font: F.dela, fill: p.main, angle: 12 }),
      T('原價 $' + Math.round(c.price * 1.3), 0.5, 0.715, 0.045, { fill: p.light, op: 0.85 }),
      R(0.5, 0.715, 0.3, 0.003, p.light, { op: 0.85 }),
      T('特價 $' + c.price, 0.5, 0.79, 0.11, { font: F.dela, fill: p.light, mw: 0.9 }),
      T(c.shop, 0.5, 0.895, 0.05, { weight: 900, fill: p.light }),
      T('活動期間：請輸入日期', 0.5, 0.945, 0.03, { fill: p.light }),
    ] }),
    // 5 手寫溫暖
    (c, p) => ({ bg: p.bg, items: [
      A('d-branch', 0.15, 0.08, 0.3, p.main, { angle: -20, op: 0.8 }),
      A('d-branch', 0.86, 0.92, 0.3, p.main, { angle: 160, op: 0.8 }),
      T(c.shop, 0.5, 0.1, 0.05, { font: F.kai, fill: p.dark, sp: 200 }),
      A('f-circle', 0.5, 0.38, 0.62, p.main),
      C(0.5, 0.38, 0.27, p.soft),
      S(c.st, 0.5, 0.38, 0.4),
      A('l-brush', 0.5, 0.683, 0.6, p.acc, { op: 0.75 }),
      T(c.title, 0.5, 0.66, 0.1, { font: F.kai, weight: 700, fill: p.dark, mw: 0.9 }),
      T(c.sub, 0.5, 0.77, 0.045, { font: F.kai, fill: p.dark, mw: 0.85 }),
      T('$ ' + c.price, 0.5, 0.85, 0.09, { font: F.caveat, weight: 700, fill: p.main }),
      T(INFO, 0.5, 0.95, 0.028, { fill: p.dark, op: 0.7, mw: 0.9 }),
    ] }),
    // 6 新品上市
    (c, p) => ({ bg: p.light, items: [
      R(0.5, 0.44, 1.3, 0.34, p.soft, { angle: -8 }),
      T('NEW', 0.5, 0.1, 0.2, { font: F.bebas, fill: p.main, sp: 100 }),
      T('新品上市', 0.5, 0.2, 0.1, { font: F.pop, fill: p.dark, mw: 0.9 }),
      S(c.st, 0.5, 0.45, 0.52),
      S('new-button', 0.82, 0.32, 0.15, { angle: 12 }),
      T(c.title, 0.5, 0.68, 0.085, { font: F.pop, fill: p.main, mw: 0.9 }),
      T(c.sub, 0.5, 0.745, 0.042, { fill: p.dark, mw: 0.85 }),
      R(0.5, 0.83, 0.52, 0.08, p.dark, { rx: 0.02 }),
      T('嚐鮮價 $' + c.price, 0.5, 0.83, 0.055, { weight: 900, fill: p.light, mw: 0.48 }),
      T(c.shop, 0.5, 0.93, 0.04, { weight: 700, fill: p.dark }),
    ] }),
    // 7 雅緻深色
    (c, p, i) => {
      const d = DARK_P[i % DARK_P.length];
      return { bg: d.bg, items: [
        R(0.5, 0.5, 0.9, 0.935, 'rgba(0,0,0,0)', { stroke: d.gold, sw: 0.003 }),
        T(c.en, 0.5, 0.1, 0.07, { font: F.playfair, weight: 700, fill: d.gold, sp: 300, mw: 0.8 }),
        A('l-diamond', 0.5, 0.15, 0.4, d.gold),
        C(0.5, 0.4, 0.29, d.soft),
        A('f-circle', 0.5, 0.4, 0.66, d.gold),
        S(c.st, 0.5, 0.4, 0.42),
        T(c.title, 0.5, 0.67, 0.085, { font: F.serif, weight: 900, fill: d.text, mw: 0.85 }),
        T(c.sub, 0.5, 0.735, 0.04, { font: F.serif, fill: d.gold, mw: 0.8 }),
        T('NT$ ' + c.price, 0.5, 0.81, 0.065, { font: F.playfair, weight: 700, fill: d.gold }),
        T(c.shop, 0.5, 0.89, 0.045, { font: F.serif, weight: 700, fill: d.text, sp: 300 }),
        T(INFO, 0.5, 0.935, 0.026, { fill: d.text, op: 0.6, mw: 0.8 }),
      ] };
    },
    // 8 POP 熱鬧
    (c, p) => ({ bg: p.soft, items: [
      A('d-halftone', 0.88, 0.1, 0.5, p.main, { op: 0.25 }),
      A('d-dots', 0.12, 0.9, 0.35, p.main, { op: 0.25 }),
      R(0.5, 0.11, 0.74, 0.085, p.main, { rx: 0.06, angle: -3 }),
      T(c.shop, 0.5, 0.11, 0.06, { font: F.pop, fill: p.light, mw: 0.66, angle: -3 }),
      C(0.45, 0.42, 0.3, p.light),
      S(c.st, 0.45, 0.42, 0.46),
      A('b-shout', 0.8, 0.27, 0.3, p.acc),
      T('好吃！', 0.8, 0.265, 0.055, { font: F.pop, fill: p.light, angle: -6 }),
      T(c.title, 0.5, 0.68, 0.1, { font: F.dela, fill: p.dark, mw: 0.9 }),
      T(c.sub, 0.5, 0.75, 0.045, { weight: 700, fill: p.dark, mw: 0.85 }),
      R(0.5, 0.855, 0.56, 0.09, p.main, { rx: 0.064 }),
      T('只要 $' + c.price, 0.5, 0.855, 0.065, { font: F.dela, fill: p.light, mw: 0.5 }),
      T(INFO, 0.5, 0.95, 0.027, { fill: p.dark, op: 0.75, mw: 0.9 }),
    ] }),
    // 9 套餐組合（四格）
    (c, p) => ({ bg: p.bg, items: [
      T(c.shop, 0.5, 0.065, 0.045, { weight: 700, fill: p.main, sp: 200 }),
      T(c.title, 0.5, 0.14, 0.1, { font: F.dela, fill: p.dark, mw: 0.9 }),
      ...c.m.flatMap(([n, st], i) => {
        const x = i % 2 ? 0.73 : 0.27, y = i < 2 ? 0.355 : 0.615;
        return [R(x, y, 0.42, 0.23, p.light, { rx: 0.04 }), S(st, x, y - 0.025, 0.21), T(n, x, y + 0.08, 0.042, { weight: 700, fill: p.dark, mw: 0.38 })];
      }),
      A('i-plus', 0.5, 0.485, 0.07, p.main),
      R(0.5, 0.82, 0.72, 0.09, p.main, { rx: 0.064 }),
      T('套餐價 $' + c.price, 0.5, 0.82, 0.065, { font: F.dela, fill: p.light, mw: 0.66 }),
      T(INFO, 0.5, 0.92, 0.028, { fill: p.dark, mw: 0.9 }),
    ] }),
    // 10 外送／點餐
    (c, p) => ({ bg: p.main, items: [
      C(0.92, 0.06, 0.3, p.acc, { op: 0.45 }),
      C(0.06, 0.97, 0.26, p.acc, { op: 0.45 }),
      T('外送開跑', 0.5, 0.12, 0.13, { font: F.dela, fill: p.light, mw: 0.9 }),
      T('DELIVERY', 0.5, 0.195, 0.06, { font: F.bebas, fill: p.light, sp: 400, op: 0.85 }),
      C(0.5, 0.44, 0.32, p.light),
      S(c.st, 0.5, 0.44, 0.46),
      S('delivery-truck', 0.18, 0.6, 0.22),
      T(c.title, 0.5, 0.71, 0.08, { weight: 900, fill: p.light, mw: 0.9 }),
      T(c.sub + '｜$' + c.price + ' 起', 0.5, 0.775, 0.042, { fill: p.light, mw: 0.9 }),
      R(0.5, 0.875, 0.84, 0.1, p.light, { rx: 0.03 }),
      A('i-phone', 0.15, 0.875, 0.065, p.main),
      T('訂購專線 0000-000-000', 0.55, 0.875, 0.05, { weight: 900, fill: p.main, mw: 0.68 }),
      T(c.shop, 0.5, 0.96, 0.035, { weight: 700, fill: p.light }),
    ] }),
  ];

  // ---------------- 電商商品（IG 1080×1080） ----------------
  const SHOP_P = [
    { bg: '#f7f1ea', main: '#c8553d', acc: '#f2cc8f', dark: '#2b2118', light: '#ffffff', soft: '#ecdccb' },
    { bg: '#eef3f8', main: '#3a5a8c', acc: '#a9c5eb', dark: '#17253d', light: '#ffffff', soft: '#d5e2f1' },
    { bg: '#fdf0f2', main: '#d6577a', acc: '#ffc2d1', dark: '#4a1b2b', light: '#ffffff', soft: '#f9d7df' },
    { bg: '#eef5ef', main: '#3f7d5a', acc: '#b7dfc4', dark: '#1c3428', light: '#ffffff', soft: '#d6eadb' },
    { bg: '#f4f0fb', main: '#6a4c9c', acc: '#d3c4f0', dark: '#261a3d', light: '#ffffff', soft: '#e3d9f5' },
    { bg: '#fff6e0', main: '#e07a10', acc: '#ffd27f', dark: '#3a2306', light: '#ffffff', soft: '#ffe7b3' },
  ];
  const SHOP = [
    ['純棉寬鬆T恤', 't-shirt', 390, '親膚透氣', '寬鬆版型', '多色可選'],
    ['氣墊慢跑鞋', 'running-shoe', 1980, '彈力緩震', '輕量透氣', '防滑大底'],
    ['真皮手提包', 'handbag', 2680, '頭層牛皮', '大容量', '手工縫製'],
    ['絲絨霧面口紅', 'lipstick', 450, '霧面不沾杯', '長效持色', '滋潤不乾'],
    ['保濕修護乳液', 'lotion-bottle', 680, '深層保濕', '溫和無香', '敏感肌可用'],
    ['無線降噪耳機', 'headphone', 2990, '主動降噪', '續航 30 小時', '輕巧好收納'],
    ['簡約石英手錶', 'watch', 1590, '日常防水', '簡約錶盤', '真皮錶帶'],
    ['療癒室內盆栽', 'potted-plant', 520, '好照顧', '淨化空氣', '附陶瓷盆'],
    ['抱抱泰迪熊', 'teddy-bear', 880, '柔軟絨毛', '可機洗', '送禮首選'],
    ['復古太陽眼鏡', 'sunglasses', 990, '抗 UV400', '輕量鏡架', '附眼鏡盒'],
    ['碎花雪紡洋裝', 'dress', 1280, '輕盈飄逸', '修飾身形', '不易皺'],
    ['修身牛仔褲', 'jeans', 1190, '彈性布料', '修身顯瘦', '耐穿耐洗'],
    ['羊毛保暖圍巾', 'scarf', 790, '羊毛混紡', '柔軟不刺', '保暖加倍'],
    ['925 純銀戒指', 'ring', 1350, '925 純銀', '可調尺寸', '附禮盒'],
    ['手工香氛蠟燭', 'candle', 560, '天然大豆蠟', '燃燒 40 小時', '療癒香氣'],
    ['天然手工皂', 'soap', 280, '冷製工法', '溫和潔淨', '無添加'],
    ['輕量防潑水外套', 'coat', 1680, '防潑水', '輕巧好收', '防風保暖'],
    ['經典棒球帽', 'billed-cap', 590, '可調頭圍', '透氣棉質', '百搭款'],
    ['舒適機能襪', 'socks', 199, '吸濕排汗', '足弓支撐', '三雙一組'],
    ['精品咖啡豆', 'hot-beverage', 450, '新鮮烘焙', '果香明亮', '半磅裝'],
    ['高山烏龍茶', 'teacup-without-handle', 680, '台灣高山', '回甘清香', '真空包裝'],
    ['天然龍眼蜂蜜', 'honey-pot', 420, '純天然', '無添加', '台灣在地'],
    ['精品巧克力禮盒', 'chocolate-bar', 880, '比利時可可', '12 入禮盒', '送禮大方'],
    ['電競遊戲手把', 'video-game', 1490, '低延遲', '人體工學', '震動回饋'],
    ['亮彩指甲油', 'nail-polish', 250, '快乾不剝落', '亮澤顯色', '多色可選'],
    ['軟毛牙刷組', 'toothbrush', 199, '超細軟毛', '護齦設計', '四支一組'],
    ['寶寶防脹氣奶瓶', 'baby-bottle', 520, '防脹氣', '耐高溫', '安心材質'],
    ['手作陶瓷茶壺', 'teapot', 1280, '手工拉坯', '保溫佳', '附濾網'],
    ['輕旅行後背包', 'backpack', 1580, '防潑水', '多隔層', '可放筆電'],
    ['經典尖頭高跟鞋', 'high-heeled-shoe', 1890, '軟墊鞋墊', '穩定鞋跟', '久站不累'],
  ].map(([title, st, price, a, b, d]) => ({ title, st, price, pts: [a, b, d], brand: 'YOUR BRAND' }));
  const SHOP_L = [
    // 1 主圖＋價格吊牌
    (c, p) => ({ bg: p.bg, items: [
      T(c.brand, 0.07, 0.07, 0.03, { align: 'left', font: F.mont, weight: 700, fill: p.dark, sp: 300 }),
      T(c.title, 0.5, 0.16, 0.08, { weight: 900, fill: p.dark, mw: 0.86 }),
      R(0.5, 0.82, 0.62, 0.07, p.soft, { rx: 0.31 }),
      C(0.5, 0.52, 0.28, p.soft),
      S(c.st, 0.5, 0.52, 0.46),
      C(0.83, 0.79, 0.13, p.main),
      T('NT$', 0.83, 0.745, 0.03, { font: F.mont, weight: 700, fill: p.light }),
      T(String(c.price), 0.83, 0.8, 0.075, { font: F.bebas, fill: p.light, mw: 0.22 }),
    ] }),
    // 2 左文右圖
    (c, p) => ({ bg: p.light, items: [
      R(0.25, 0.5, 0.5, 1, p.main),
      T(c.brand, 0.06, 0.1, 0.028, { align: 'left', font: F.mont, weight: 700, fill: p.light, sp: 300 }),
      T(c.title, 0.06, 0.32, 0.07, { align: 'left', weight: 900, fill: p.light, mw: 0.4 }),
      T(c.pts.join('・'), 0.06, 0.42, 0.03, { align: 'left', fill: p.light, mw: 0.4 }),
      T('$' + c.price, 0.06, 0.6, 0.13, { align: 'left', font: F.bebas, fill: p.light, mw: 0.4 }),
      R(0.25, 0.82, 0.36, 0.09, p.light, { rx: 0.045 }),
      T('立即購買 →', 0.25, 0.82, 0.04, { weight: 900, fill: p.main }),
      C(0.75, 0.5, 0.22, p.soft),
      S(c.st, 0.75, 0.5, 0.36),
    ] }),
    // 3 折扣大字
    (c, p) => ({ bg: p.main, items: [
      T('SALE', 0.5, 0.15, 0.26, { font: F.anton, fill: p.light, sp: 60 }),
      T(c.title, 0.5, 0.3, 0.06, { weight: 900, fill: p.light, mw: 0.86 }),
      C(0.68, 0.6, 0.24, p.light, { op: 0.2 }),
      S(c.st, 0.68, 0.6, 0.4),
      T('-30%', 0.27, 0.6, 0.17, { font: F.anton, fill: p.acc }),
      R(0.5, 0.88, 0.7, 0.1, p.light, { rx: 0.05 }),
      T('特價 $' + c.price + '　原價 $' + Math.round(c.price / 0.7), 0.5, 0.88, 0.045, { weight: 900, fill: p.main, mw: 0.64 }),
    ] }),
    // 4 新品極簡
    (c, p) => ({ bg: p.bg, items: [
      R(0.5, 0.5, 0.88, 0.88, 'rgba(0,0,0,0)', { stroke: p.dark, sw: 0.002 }),
      T('NEW ARRIVAL', 0.5, 0.12, 0.045, { font: F.mont, weight: 500, fill: p.dark, sp: 500 }),
      C(0.5, 0.46, 0.23, p.light),
      S(c.st, 0.5, 0.46, 0.4),
      T(c.title, 0.5, 0.77, 0.06, { font: F.serif, weight: 700, fill: p.dark, mw: 0.8 }),
      T('NT$ ' + c.price, 0.5, 0.85, 0.04, { font: F.mont, weight: 500, fill: p.main, sp: 100 }),
    ] }),
    // 5 三大賣點
    (c, p) => ({ bg: p.bg, items: [
      T(c.title, 0.5, 0.12, 0.075, { weight: 900, fill: p.dark, mw: 0.88 }),
      T('三大特色', 0.5, 0.2, 0.035, { weight: 700, fill: p.main, sp: 300 }),
      C(0.28, 0.54, 0.22, p.soft),
      S(c.st, 0.28, 0.54, 0.36),
      ...c.pts.flatMap((t, i) => {
        const y = 0.42 + i * 0.12;
        return [A('i-circle-check', 0.6, y, 0.06, p.main), T(t, 0.655, y, 0.045, { align: 'left', weight: 700, fill: p.dark, mw: 0.3 })];
      }),
      R(0.5, 0.87, 0.5, 0.1, p.main, { rx: 0.05 }),
      T('$' + c.price, 0.5, 0.87, 0.065, { font: F.bebas, fill: p.light, sp: 40 }),
    ] }),
    // 6 買一送一
    (c, p) => ({ bg: p.soft, items: [
      T('買一送一', 0.5, 0.14, 0.14, { font: F.dela, fill: p.main }),
      C(0.28, 0.5, 0.18, p.light),
      S(c.st, 0.28, 0.5, 0.28),
      A('i-plus', 0.5, 0.5, 0.09, p.main),
      C(0.72, 0.5, 0.18, p.light),
      S(c.st, 0.72, 0.5, 0.28),
      T(c.title, 0.5, 0.76, 0.06, { weight: 900, fill: p.dark, mw: 0.86 }),
      T('兩件只要 $' + c.price, 0.5, 0.87, 0.07, { font: F.dela, fill: p.main, mw: 0.86 }),
    ] }),
    // 7 限時搶購（深色）
    (c, p) => ({ bg: p.dark, items: [
      A('i-zap', 0.16, 0.12, 0.09, '#ffd23f'),
      T('限時搶購', 0.55, 0.12, 0.1, { font: F.dela, fill: '#ffd23f', mw: 0.66 }),
      C(0.5, 0.47, 0.25, p.main, { op: 0.35 }),
      S(c.st, 0.5, 0.47, 0.4),
      T(c.title, 0.5, 0.74, 0.06, { weight: 900, fill: p.light, mw: 0.86 }),
      R(0.5, 0.87, 0.74, 0.1, '#ffd23f', { rx: 0.05 }),
      T('倒數 3 天｜特價 $' + c.price, 0.5, 0.87, 0.045, { weight: 900, fill: p.dark, mw: 0.68 }),
    ] }),
    // 8 全館免運
    (c, p) => ({ bg: p.bg, items: [
      S('delivery-truck', 0.2, 0.14, 0.2),
      T('全館免運', 0.6, 0.14, 0.1, { font: F.dela, fill: p.main, mw: 0.58 }),
      R(0.5, 0.52, 0.76, 0.5, p.light, { rx: 0.05 }),
      S(c.st, 0.5, 0.52, 0.38),
      T(c.title, 0.5, 0.85, 0.06, { weight: 900, fill: p.dark, mw: 0.86 }),
      T('$' + c.price + '　滿千免運費', 0.5, 0.92, 0.04, { fill: p.dark, mw: 0.86 }),
    ] }),
    // 9 花邊框可愛
    (c, p) => ({ bg: p.light, items: [
      T(c.title, 0.5, 0.1, 0.07, { font: F.pop, fill: p.main, mw: 0.88 }),
      A('f-scallop', 0.5, 0.47, 0.6, p.acc),
      C(0.5, 0.47, 0.23, p.soft),
      S(c.st, 0.5, 0.47, 0.36),
      A('d-sparkles', 0.85, 0.2, 0.14, p.main),
      A('d-sparkle', 0.15, 0.7, 0.08, p.main),
      T(c.pts.join('・'), 0.5, 0.8, 0.038, { weight: 700, fill: p.dark, mw: 0.86 }),
      T('$' + c.price, 0.5, 0.89, 0.075, { font: F.lilita, fill: p.main }),
    ] }),
    // 10 週年慶大促
    (c, p) => ({ bg: [p.main, p.dark], items: [
      A('d-confetti', 0.5, 0.17, 0.9, p.acc, { op: 0.6 }),
      T('週年慶', 0.5, 0.12, 0.12, { font: F.dela, fill: p.light }),
      T('全館 5 折起', 0.5, 0.23, 0.06, { weight: 900, fill: p.acc }),
      C(0.5, 0.54, 0.24, p.light),
      S(c.st, 0.5, 0.54, 0.34),
      S('party-popper', 0.15, 0.42, 0.14),
      S('wrapped-gift', 0.85, 0.68, 0.14),
      T(c.title, 0.5, 0.84, 0.055, { weight: 900, fill: p.light, mw: 0.86 }),
      T('$' + c.price, 0.5, 0.92, 0.05, { font: F.mont, weight: 700, fill: p.acc }),
    ] }),
  ];

  // ---------------- 活動（A4 直式） ----------------
  const EV_P = [
    { bg: '#fff7ec', main: '#e4572e', acc: '#ffc914', dark: '#29211b', light: '#ffffff', soft: '#ffe1c2' },
    { bg: '#eef4fb', main: '#2667ff', acc: '#7ae7c7', dark: '#141b33', light: '#ffffff', soft: '#d6e4ff' },
    { bg: '#f3f9f1', main: '#2a9d8f', acc: '#e9c46a', dark: '#1d2d2b', light: '#ffffff', soft: '#d3eee9' },
    { bg: '#fbf0f6', main: '#b5179e', acc: '#f9c74f', dark: '#2e0f29', light: '#ffffff', soft: '#f6d4ec' },
    { bg: '#f7f3ea', main: '#8c1c13', acc: '#d4a373', dark: '#2a1a12', light: '#fffaf0', soft: '#ead8c0' },
    { bg: '#f0f4f8', main: '#334e68', acc: '#f0b429', dark: '#102a43', light: '#ffffff', soft: '#d9e2ec' },
  ];
  const EV = [
    ['盛大開幕', 'GRAND OPENING', 'party-popper', '開幕當天全品項 8 折'],
    ['讀書分享會', 'BOOK CLUB', 'books', '一起讀一本好書'],
    ['週末手作市集', 'WEEKEND MARKET', 'basket', '30 攤手作好物等你來挖寶'],
    ['夏日音樂會', 'SUMMER CONCERT', 'musical-notes', '免費入場・歡迎攜家帶眷'],
    ['親子運動會', 'SPORTS DAY', '1st-place-medal', '親子同樂・好禮相送'],
    ['聖誕派對', 'MERRY CHRISTMAS', 'christmas-tree', '交換禮物・聖誕老人來囉', [12, 24]],
    ['新春團拜', 'HAPPY NEW YEAR', 'red-envelope', '新年快樂・好運旺旺來', [2, 6]],
    ['中秋烤肉趣', 'MOON FESTIVAL', 'moon-cake', '月圓人團圓', [9, 15]],
    ['母親節感恩茶會', "MOTHER'S DAY", 'bouquet', '謝謝妳，媽媽', [5, 9]],
    ['夥伴招募中', "WE'RE HIRING", 'megaphone', '歡迎有熱情的你加入'],
    ['攝影作品展', 'PHOTO EXHIBITION', 'camera', '免費參觀'],
    ['料理工作坊', 'COOKING CLASS', 'cook', '名額有限・請提早報名'],
    ['親子說故事', 'STORY TIME', 'teddy-bear', '適合 3～8 歲小朋友'],
    ['社區園遊會', 'FUN FAIR', 'balloon', '美食・遊戲・摸彩'],
    ['二手跳蚤市場', 'FLEA MARKET', 'label', '舊物新生・環保愛地球'],
    ['迎新晚會', 'WELCOME PARTY', 'microphone', '表演・遊戲・抽獎'],
    ['健康路跑', 'FUN RUN', 'person-running', '5K 親子組・10K 挑戰組'],
    ['畢業典禮', 'GRADUATION', 'graduation-cap', '恭喜畢業・前程似錦', [6, 12]],
    ['生日派對', 'BIRTHDAY PARTY', 'birthday-cake', '一起來慶祝吧'],
    ['年終尾牙', 'YEAR-END PARTY', 'clinking-beer-mugs', '辛苦了！大獎等你抽', [1, 22]],
    ['萬聖節派對', 'HALLOWEEN', 'jack-o-lantern', '變裝入場・不給糖就搗蛋', [10, 31]],
    ['端午節活動', 'DRAGON BOAT', 'dragon-face', '包粽子・掛香包', [6, 9]],
    ['週年慶', 'ANNIVERSARY', 'wrapped-gift', '感謝支持・好禮回饋'],
    ['健康講座', 'HEALTH TALK', 'stethoscope', '專業醫師分享・免費參加'],
    ['愛心捐血', 'BLOOD DONATION', 'red-heart', '捐血一袋・救人一命'],
    ['淨灘活動', 'BEACH CLEAN-UP', 'beach-with-umbrella', '一起守護美麗海岸'],
    ['露營同樂會', 'CAMPING', 'tent', '星空・營火・烤棉花糖'],
    ['電影欣賞夜', 'MOVIE NIGHT', 'clapper-board', '爆米花免費吃'],
    ['兒童繪畫課', 'ART CLASS', 'artist-palette', '畫材全部準備好'],
    ['跨年倒數', 'COUNTDOWN', 'fireworks', '一起迎接新的一年', [12, 31]],
  ].map(([title, en, st, sub, md], i) => {
    const [m, d] = md || [(i % 12) + 1, ((i * 7) % 27) + 1];
    const wd = '日一二三四五六'[new Date(2027, m - 1, d).getDay()];
    return { title, en, st, sub, d: `${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}`, date: `2027.${m}.${d}（${wd}）`, time: '14:00－17:00', place: '活動地點：請輸入地點' };
  });
  const EV_L = [
    // 1 大日期
    (c, p) => ({ bg: p.bg, items: [
      R(0.04, 0.5, 0.08, 1, p.main),
      T(c.en, 0.14, 0.08, 0.04, { align: 'left', font: F.mont, weight: 700, fill: p.main, sp: 300, mw: 0.8 }),
      T(c.title, 0.14, 0.18, 0.12, { align: 'left', font: F.dela, fill: p.dark, mw: 0.8 }),
      T(c.sub, 0.14, 0.26, 0.04, { align: 'left', fill: p.dark, mw: 0.8 }),
      T(c.d, 0.14, 0.42, 0.24, { align: 'left', font: F.anton, fill: p.main }),
      C(0.74, 0.6, 0.2, p.soft),
      S(c.st, 0.74, 0.6, 0.32),
      ...[['i-calendar', c.date], ['i-clock', c.time], ['i-map-pin', c.place]].flatMap(([ic, t], i) => {
        const y = 0.78 + i * 0.06;
        return [A(ic, 0.17, y, 0.05, p.main), T(t, 0.22, y, 0.04, { align: 'left', weight: 700, fill: p.dark, mw: 0.7 })];
      }),
    ] }),
    // 2 票券
    (c, p) => ({ bg: p.main, items: [
      A('d-dots', 0.12, 0.06, 0.3, p.light, { op: 0.3 }),
      R(0.5, 0.5, 0.84, 0.76, p.light, { rx: 0.04 }),
      C(0.08, 0.68, 0.04, p.main), C(0.92, 0.68, 0.04, p.main),
      T(c.en, 0.5, 0.2, 0.045, { font: F.mont, weight: 700, fill: p.main, sp: 300, mw: 0.74 }),
      T(c.title, 0.5, 0.28, 0.1, { font: F.dela, fill: p.dark, mw: 0.74 }),
      S(c.st, 0.5, 0.47, 0.28),
      R(0.5, 0.68, 0.74, 0.002, p.dark, { op: 0.35, dash: true }),
      T(c.date, 0.5, 0.735, 0.055, { weight: 900, fill: p.dark, mw: 0.74 }),
      T(c.time + '｜' + c.place, 0.5, 0.79, 0.032, { fill: p.dark, mw: 0.74 }),
      T(c.sub, 0.5, 0.94, 0.04, { weight: 700, fill: p.light, mw: 0.86 }),
    ] }),
    // 3 典雅框
    (c, p) => ({ bg: p.bg, items: [
      R(0.5, 0.5, 0.88, 0.92, 'rgba(0,0,0,0)', { stroke: p.main, sw: 0.006 }),
      R(0.5, 0.5, 0.84, 0.895, 'rgba(0,0,0,0)', { stroke: p.main, sw: 0.002 }),
      A('d-flower', 0.12, 0.08, 0.12, p.main), A('d-flower', 0.88, 0.92, 0.12, p.main),
      T(c.en.toLowerCase().replace(/(^|[\s-])\S/g, m => m.toUpperCase()), 0.5, 0.17, 0.085, { font: F.vibes, fill: p.main, mw: 0.62 }),
      T(c.title, 0.5, 0.27, 0.1, { font: F.serif, weight: 900, fill: p.dark, mw: 0.78 }),
      A('l-diamond', 0.5, 0.33, 0.4, p.main),
      S(c.st, 0.5, 0.49, 0.3),
      T(c.date, 0.5, 0.67, 0.05, { font: F.serif, weight: 700, fill: p.dark, mw: 0.78 }),
      T(c.time, 0.5, 0.72, 0.04, { font: F.serif, fill: p.dark }),
      T(c.place, 0.5, 0.765, 0.04, { font: F.serif, fill: p.dark, mw: 0.78 }),
      T(c.sub, 0.5, 0.85, 0.042, { font: F.kai, fill: p.main, mw: 0.78 }),
    ] }),
    // 4 粗體字排版
    (c, p) => ({ bg: p.dark, items: [
      T(c.en, 0.5, 0.15, 0.15, { font: F.anton, fill: p.acc, mw: 0.9 }),
      T(c.title, 0.5, 0.29, 0.11, { font: F.dela, fill: p.light, mw: 0.9 }),
      R(0.5, 0.36, 0.8, 0.003, p.light, { op: 0.5 }),
      C(0.5, 0.54, 0.2, p.light, { op: 0.92 }),
      S(c.st, 0.5, 0.54, 0.32),
      R(0.5, 0.86, 1, 0.28, p.acc),
      T(c.d, 0.5, 0.78, 0.1, { font: F.anton, fill: p.dark }),
      T(c.time + '｜' + c.place, 0.5, 0.86, 0.04, { weight: 900, fill: p.dark, mw: 0.9 }),
      T(c.sub, 0.5, 0.92, 0.035, { fill: p.dark, mw: 0.9 }),
    ] }),
    // 5 彩旗派對
    (c, p) => ({ bg: p.bg, items: [
      A('t-pennant', 0.5, 0.05, 1.05, p.main),
      A('d-confetti', 0.5, 0.3, 0.8, p.acc, { op: 0.6 }),
      T(c.title, 0.5, 0.19, 0.12, { font: F.pop, fill: p.main, mw: 0.9 }),
      T(c.en, 0.5, 0.265, 0.05, { font: F.lilita, fill: p.dark, sp: 150, mw: 0.9 }),
      C(0.5, 0.49, 0.24, p.soft),
      S(c.st, 0.5, 0.49, 0.34),
      S('balloon', 0.14, 0.44, 0.16, { angle: -10 }),
      S('party-popper', 0.86, 0.55, 0.16),
      T(c.date, 0.5, 0.73, 0.06, { font: F.pop, fill: p.dark, mw: 0.9 }),
      T(c.time + '｜' + c.place, 0.5, 0.79, 0.036, { fill: p.dark, mw: 0.9 }),
      R(0.5, 0.88, 0.76, 0.07, p.main, { rx: 0.035 }),
      T(c.sub, 0.5, 0.88, 0.038, { weight: 700, fill: p.light, mw: 0.7 }),
    ] }),
    // 6 圓章主視覺
    (c, p) => ({ bg: [p.main, p.dark], items: [
      T(c.en, 0.5, 0.08, 0.045, { font: F.mont, weight: 700, fill: p.light, sp: 400, mw: 0.9 }),
      A('t-seal', 0.5, 0.37, 0.68, p.light),
      S(c.st, 0.5, 0.37, 0.32),
      T(c.title, 0.5, 0.67, 0.11, { font: F.dela, fill: p.light, mw: 0.9 }),
      T(c.date, 0.5, 0.76, 0.05, { weight: 900, fill: p.acc, mw: 0.9 }),
      T(c.time + '｜' + c.place, 0.5, 0.81, 0.036, { fill: p.light, mw: 0.9 }),
      T(c.sub, 0.5, 0.89, 0.038, { fill: p.light, op: 0.9, mw: 0.9 }),
    ] }),
    // 7 上圖下卡片
    (c, p) => ({ bg: p.light, items: [
      R(0.5, 0.28, 1, 0.56, p.soft),
      A('d-circles', 0.86, 0.1, 0.4, p.main, { op: 0.3 }),
      A('d-sparkles', 0.15, 0.12, 0.14, p.main),
      S(c.st, 0.5, 0.28, 0.4),
      R(0.5, 0.62, 0.84, 0.17, p.main, { rx: 0.03 }),
      T(c.title, 0.5, 0.6, 0.1, { weight: 900, fill: p.light, mw: 0.78 }),
      T(c.en, 0.5, 0.665, 0.035, { font: F.mont, weight: 700, fill: p.light, sp: 300, mw: 0.78 }),
      T(c.date + '　' + c.time, 0.5, 0.78, 0.045, { weight: 900, fill: p.dark, mw: 0.86 }),
      T(c.place, 0.5, 0.835, 0.04, { fill: p.dark, mw: 0.86 }),
      T(c.sub, 0.5, 0.91, 0.04, { weight: 700, fill: p.main, mw: 0.86 }),
    ] }),
    // 8 流程表
    (c, p) => ({ bg: p.bg, items: [
      T(c.title, 0.5, 0.1, 0.1, { font: F.dela, fill: p.main, mw: 0.9 }),
      T(c.en, 0.5, 0.165, 0.04, { font: F.mont, weight: 700, fill: p.dark, sp: 300, mw: 0.9 }),
      S(c.st, 0.84, 0.27, 0.2),
      R(0.3, 0.49, 0.006, 0.36, p.main),
      ...[['14:00', '報到・領取資料'], ['14:30', '活動開場'], ['15:00', '主要活動'], ['16:30', '交流與合照']].flatMap(([t, n], i) => {
        const y = 0.33 + i * 0.105;
        return [C(0.3, y, 0.022, p.main), T(t, 0.25, y, 0.045, { align: 'right', font: F.mont, weight: 700, fill: p.main }), T(n, 0.35, y, 0.045, { align: 'left', weight: 700, fill: p.dark, mw: 0.55 })];
      }),
      R(0.5, 0.82, 0.84, 0.15, p.light, { rx: 0.03 }),
      T(c.date, 0.5, 0.79, 0.05, { weight: 900, fill: p.dark, mw: 0.8 }),
      T(c.place, 0.5, 0.845, 0.038, { fill: p.dark, mw: 0.8 }),
      T(c.sub, 0.5, 0.94, 0.036, { fill: p.main, mw: 0.9 }),
    ] }),
    // 9 極簡
    (c, p) => ({ bg: '#f2f0eb', items: [
      C(0.78, 0.22, 0.28, p.main),
      S(c.st, 0.78, 0.22, 0.3),
      T(c.title, 0.08, 0.5, 0.12, { align: 'left', weight: 900, fill: p.dark, mw: 0.84 }),
      T(c.en, 0.08, 0.575, 0.04, { align: 'left', font: F.mont, weight: 700, fill: p.main, sp: 200, mw: 0.84 }),
      R(0.5, 0.63, 0.84, 0.003, p.dark),
      T('日期　' + c.date, 0.08, 0.69, 0.04, { align: 'left', fill: p.dark }),
      T('時間　' + c.time, 0.08, 0.74, 0.04, { align: 'left', fill: p.dark }),
      T('地點　' + c.place.replace('活動地點：', ''), 0.08, 0.79, 0.04, { align: 'left', fill: p.dark, mw: 0.84 }),
      T(c.sub, 0.08, 0.9, 0.036, { align: 'left', fill: p.dark, op: 0.7, mw: 0.84 }),
    ] }),
    // 10 可愛貼圖
    (c, p) => ({ bg: p.soft, items: [
      T(c.title, 0.5, 0.12, 0.11, { font: F.cute, fill: p.main, mw: 0.9 }),
      T(c.en, 0.5, 0.19, 0.045, { font: F.fredoka, weight: 700, fill: p.dark, sp: 150, mw: 0.9 }),
      S('sparkles', 0.86, 0.3, 0.12),
      S('glowing-star', 0.13, 0.55, 0.1),
      C(0.5, 0.42, 0.26, p.light),
      S(c.st, 0.5, 0.42, 0.38),
      R(0.5, 0.78, 0.84, 0.22, p.light, { rx: 0.05 }),
      T(c.date, 0.5, 0.715, 0.055, { font: F.cute, fill: p.dark, mw: 0.78 }),
      T(c.time + '｜' + c.place, 0.5, 0.775, 0.035, { fill: p.dark, mw: 0.78 }),
      T(c.sub, 0.5, 0.835, 0.038, { font: F.cute, fill: p.main, mw: 0.78 }),
    ] }),
  ];

  // ---------------- 名片（90×54mm 橫式，含出血） ----------------
  const CARD_P = [
    { bg: '#ffffff', main: '#1d3557', acc: '#e63946', dark: '#1d1d1d', light: '#ffffff', soft: '#e8eef5' },
    { bg: '#fbf7f0', main: '#7f5539', acc: '#ddb892', dark: '#2b2118', light: '#ffffff', soft: '#efe3d3' },
    { bg: '#ffffff', main: '#2a9d8f', acc: '#e9c46a', dark: '#1d2d2b', light: '#ffffff', soft: '#dcefeb' },
    { bg: '#ffffff', main: '#d6577a', acc: '#ffc2d1', dark: '#33202a', light: '#ffffff', soft: '#fbe3ea' },
    { bg: '#ffffff', main: '#222222', acc: '#c9a55c', dark: '#1d1d1d', light: '#ffffff', soft: '#eeeeee' },
  ];
  const CARD = [
    ['王小明', '店長', '晨光咖啡', 'i-coffee'],
    ['陳美玲', '平面設計師', '好設計工作室', 'i-palette'],
    ['林大同', '不動產經紀人', '安心房屋', 'i-house'],
    ['張小芳', '美髮設計師', '髮型沙龍', 'i-scissors'],
    ['李志豪', '攝影師', '光影攝影', 'i-camera'],
    ['黃雅婷', '英文老師', '快樂學習補習班', 'i-graduation-cap'],
    ['吳建宏', '物理治療師', '健康復健診所', 'i-heart-pulse'],
    ['劉佳穎', '花藝師', '小花園花店', 'i-flower-2'],
    ['蔡宜君', '甜點師', '甜點日和', 'i-cake'],
    ['鄭冠宇', '軟體工程師', '數位科技', 'i-laptop'],
    ['許小安', '寵物美容師', '毛孩美容', 'i-paw-print'],
    ['周心怡', '瑜伽老師', '自在瑜伽', 'i-sun'],
    ['謝明哲', '保險顧問', '安心保險', 'i-hand-heart'],
    ['洪俊傑', '健身教練', '強身健身房', 'i-dumbbell'],
    ['郭佩珊', '行銷企劃', '好點子行銷', 'i-megaphone'],
  ].map(([name, role, company, icon]) => ({ name, role, company, icon, phone: '0900-000-000', mail: 'name@example.com', addr: '請輸入地址' }));
  const contact = (c, p, x, y0, step, size, fill) => [['i-phone', c.phone], ['i-mail', c.mail], ['i-map-pin', c.addr]].flatMap(([ic, t], i) => {
    const y = y0 + i * step;
    return [A(ic, x, y, size * 1.1, p.main), T(t, x + size * 1.1, y, size, { align: 'left', fill, mw: 0.45 })];
  });
  const CARD_L = [
    // 1 左色塊
    (c, p) => ({ bg: p.bg, items: [
      R(0.17, 0.5, 0.34, 1, p.main),
      A(c.icon, 0.17, 0.38, 0.14, p.light),
      T(c.company, 0.17, 0.68, 0.05, { weight: 700, fill: p.light, mw: 0.28 }),
      T(c.name, 0.42, 0.24, 0.1, { align: 'left', weight: 900, fill: p.dark }),
      T(c.role, 0.42, 0.38, 0.045, { align: 'left', fill: p.main, mw: 0.5 }),
      ...contact(c, p, 0.44, 0.6, 0.14, 0.038, p.dark),
    ] }),
    // 2 置中極簡
    (c, p) => ({ bg: p.bg, items: [
      A(c.icon, 0.5, 0.2, 0.1, p.main),
      T(c.name, 0.5, 0.43, 0.1, { font: F.serif, weight: 900, fill: p.dark, sp: 200 }),
      T(c.company + '｜' + c.role, 0.5, 0.57, 0.042, { fill: p.main, mw: 0.84 }),
      R(0.5, 0.66, 0.16, 0.006, p.acc),
      T(c.phone + '　' + c.mail, 0.5, 0.77, 0.038, { fill: p.dark, mw: 0.84 }),
      T(c.addr, 0.5, 0.87, 0.034, { fill: p.dark, op: 0.7, mw: 0.84 }),
    ] }),
    // 3 深色底
    (c, p) => ({ bg: p.main, items: [
      A(c.icon, 0.86, 0.22, 0.12, p.acc),
      T(c.company, 0.08, 0.17, 0.045, { align: 'left', fill: p.light, op: 0.85, sp: 150, mw: 0.6 }),
      T(c.name, 0.08, 0.4, 0.11, { align: 'left', weight: 900, fill: p.light }),
      T(c.role, 0.08, 0.54, 0.045, { align: 'left', fill: p.acc, mw: 0.6 }),
      R(0.5, 0.64, 0.84, 0.004, p.light, { op: 0.4 }),
      T(c.phone + '　' + c.mail, 0.08, 0.76, 0.038, { align: 'left', fill: p.light, mw: 0.84 }),
      T(c.addr, 0.08, 0.87, 0.034, { align: 'left', fill: p.light, op: 0.8, mw: 0.84 }),
    ] }),
    // 4 上下分割
    (c, p) => ({ bg: p.bg, items: [
      R(0.5, 0.18, 1, 0.36, p.main),
      A(c.icon, 0.12, 0.18, 0.08, p.light),
      T(c.company, 0.5, 0.18, 0.065, { weight: 900, fill: p.light, mw: 0.6 }),
      T(c.name, 0.5, 0.53, 0.095, { weight: 900, fill: p.dark, sp: 100 }),
      T(c.role, 0.5, 0.65, 0.042, { fill: p.main, mw: 0.8 }),
      T(c.phone + '　' + c.mail, 0.5, 0.79, 0.036, { fill: p.dark, mw: 0.86 }),
      T(c.addr, 0.5, 0.89, 0.032, { fill: p.dark, op: 0.7, mw: 0.86 }),
    ] }),
    // 5 圓形標誌
    (c, p) => ({ bg: p.soft, items: [
      C(0.2, 0.5, 0.14, p.light),
      A(c.icon, 0.2, 0.47, 0.11, p.main),
      T(c.company, 0.2, 0.64, 0.03, { weight: 700, fill: p.main, mw: 0.22 }),
      T(c.name, 0.4, 0.27, 0.1, { align: 'left', font: F.round, weight: 900, fill: p.dark }),
      T(c.role, 0.4, 0.41, 0.042, { align: 'left', fill: p.main, mw: 0.52 }),
      ...contact(c, p, 0.41, 0.6, 0.13, 0.036, p.dark),
    ] }),
  ];

  // ---------------- 組合 ----------------
  const CATS = [
    { key: 'food', name: '餐飲', size: 'a4', data: FOOD, L: FOOD_L, P: FOOD_P, label: c => c.title },
    { key: 'shop', name: '電商商品', size: 'ig', data: SHOP, L: SHOP_L, P: SHOP_P, label: c => c.title },
    { key: 'event', name: '活動', size: 'a4', data: EV, L: EV_L, P: EV_P, label: c => c.title },
    { key: 'card', name: '名片', size: 'card', data: CARD, L: CARD_L, P: CARD_P, label: c => '名片・' + c.role },
  ];
  const LIST = [];
  for (const cat of CATS) {
    cat.data.forEach((c, i) => {
      const id = `${cat.key}-${String(i + 1).padStart(2, '0')}`;
      LIST.push({ id, cat: cat.key, name: cat.label(c), build: () => {
        const li = i % cat.L.length, pi = i + Math.floor(i / cat.L.length);
        const t = cat.L[li](c, cat.P[pi % cat.P.length], Math.floor(i / cat.L.length));
        return { spec: { ...SIZE[cat.size] }, name: cat.label(c), ...t };
      } });
    });
  }
  // 文字太長時自動縮小（中日文字寬 1 字、英數字約 0.58 字）
  function emWidth(s, sp = 0) {
    return Math.max(...String(s).split('\n').map(l => [...l].reduce((w, ch) => w + (/[\u2E80-\uFFEF]/.test(ch) ? 1 : ch === ' ' ? 0.3 : 0.58), 0) * (1 + sp / 1000)));
  }
  const stickers = () => [...new Set(LIST.flatMap(t => t.build().items.filter(x => x.t === 'sticker').map(x => x.name)))];
  return { CATS: CATS.map(c => ({ key: c.key, name: c.name, count: c.data.length })), LIST, find: id => LIST.find(t => t.id === id), emWidth, stickers };
})();
