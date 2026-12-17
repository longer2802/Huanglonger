// 線上素材：Iconify 可愛貼圖＋DiceBear 頭像人物（都要有網路）。
// 只用可免費商用、不必標示作者的組合：
//   Iconify：Fluent Emoji Flat（MIT）、Noto Emoji（Apache 2.0）、Firefox OS Emoji（Apache 2.0）、Flat Color Icons（MIT）
//   DiceBear：Lorelei、Notionists、Open Peeps、Pixel Art、Thumbs（CC0）、Avataaars、Bottts（作者聲明個人與商業免費使用）
// 需要標示作者的 CC BY 組合（Twemoji、Streamline、DiceBear 的 Adventurer 等）刻意不放。
const Online = (() => {
  const ICONIFY = 'https://api.iconify.design';
  const DICEBEAR = 'https://api.dicebear.com/9.x';
  const SETS = ['fluent-emoji-flat', 'noto', 'fxemoji', 'flat-color-icons'];

  // 貼圖分類：Fluent Emoji Flat 的圖示名稱 → 中文（中文也拿來搜尋）
  const STICKERS = [
    ['表情', { 'grinning-face-with-big-eyes': '開心', 'smiling-face-with-heart-eyes': '愛心眼', 'face-with-tears-of-joy': '笑哭', 'star-struck': '星星眼', 'partying-face': '派對', 'winking-face': '眨眼', 'smiling-face-with-sunglasses': '墨鏡 酷', 'hugging-face': '抱抱', 'thinking-face': '思考', 'pleading-face': '拜託', 'face-blowing-a-kiss': '飛吻', 'smiling-face-with-halo': '天使', 'zany-face': '搞怪', 'loudly-crying-face': '大哭', 'sleeping-face': '睡覺', 'nerd-face': '書呆子', 'cowboy-hat-face': '牛仔', 'face-savoring-food': '好吃', 'smiling-face-with-hearts': '被愛', 'shushing-face': '噓', 'exploding-head': '爆炸頭 驚訝', 'grinning-squinting-face': '大笑', 'face-screaming-in-fear': '尖叫', 'money-mouth-face': '發財', 'ghost': '幽靈', 'clown-face': '小丑', 'alien': '外星人', 'robot': '機器人' }],
    ['動物', { 'cat-face': '貓', 'dog-face': '狗', 'rabbit-face': '兔子', 'bear': '熊', 'panda': '熊貓', 'fox': '狐狸', 'koala': '無尾熊', 'tiger-face': '老虎', 'lion': '獅子', 'pig-face': '豬', 'frog': '青蛙', 'hatching-chick': '小雞', 'penguin': '企鵝', 'unicorn': '獨角獸', 'hamster': '倉鼠', 'mouse-face': '老鼠', 'monkey-face': '猴子', 'cow-face': '牛', 'owl': '貓頭鷹', 'butterfly': '蝴蝶', 'honeybee': '蜜蜂', 'turtle': '烏龜', 'dolphin': '海豚', 'spouting-whale': '鯨魚', 'octopus': '章魚', 'tropical-fish': '熱帶魚', 'paw-prints': '腳印', 'dragon-face': '龍', 'snail': '蝸牛', 'lady-beetle': '瓢蟲' }],
    ['食物', { 'hamburger': '漢堡', 'pizza': '披薩', 'french-fries': '薯條', 'hot-dog': '熱狗', 'sushi': '壽司', 'bento-box': '便當', 'steaming-bowl': '拉麵', 'dumpling': '餃子', 'rice-ball': '飯糰', 'shortcake': '蛋糕', 'birthday-cake': '生日蛋糕', 'cupcake': '杯子蛋糕', 'doughnut': '甜甜圈', 'cookie': '餅乾', 'soft-ice-cream': '冰淇淋', 'shaved-ice': '剉冰', 'lollipop': '棒棒糖', 'candy': '糖果', 'hot-beverage': '咖啡 熱飲', 'bubble-tea': '珍珠奶茶', 'tropical-drink': '果汁 飲料', 'beer-mug': '啤酒', 'strawberry': '草莓', 'watermelon': '西瓜', 'peach': '桃子', 'grapes': '葡萄', 'avocado': '酪梨', 'bread': '麵包', 'croissant': '可頌', 'pancakes': '鬆餅', 'cooked-rice': '白飯', 'fried-shrimp': '炸蝦', 'curry-rice': '咖哩飯', 'spaghetti': '義大利麵', 'green-salad': '沙拉', 'poultry-leg': '雞腿', 'cut-of-meat': '牛排 肉', 'bacon': '培根', 'cooking': '煎蛋', 'taco': '塔可', 'sandwich': '三明治', 'oden': '關東煮', 'custard': '布丁', 'honey-pot': '蜂蜜', 'cheese-wedge': '起司', 'cup-with-straw': '飲料', 'teacup-without-handle': '茶', 'tropical-drink': '果汁', 'wine-glass': '紅酒', 'cocktail-glass': '調酒', 'clinking-beer-mugs': '乾杯', 'lemon': '檸檬', 'mango': '芒果', 'cherries': '櫻桃', 'pineapple': '鳳梨', 'shrimp': '蝦', 'crab': '螃蟹', 'lobster': '龍蝦', 'oyster': '生蠔', 'dango': '糰子', 'pie': '派', 'chocolate-bar': '巧克力', 'popcorn': '爆米花', 'bagel': '貝果', 'waffle': '鬆餅格子', 'pretzel': '蝴蝶餅', 'stuffed-flatbread': '捲餅', 'bowl-with-spoon': '粥', 'fork-and-knife-with-plate': '餐盤', 'chopsticks': '筷子', 'cook': '廚師', 'hot-pepper': '辣椒', 'ear-of-corn': '玉米', 'fish-cake-with-swirl': '魚板' }],
    ['節慶', { 'party-popper': '拉炮 慶祝', 'confetti-ball': '彩球', 'balloon': '氣球', 'wrapped-gift': '禮物', 'christmas-tree': '聖誕樹', 'santa-claus': '聖誕老人', 'snowman': '雪人', 'jack-o-lantern': '南瓜 萬聖節', 'red-envelope': '紅包', 'firecracker': '鞭炮', 'fireworks': '煙火', 'sparkler': '仙女棒', 'moon-cake': '月餅 中秋', 'red-paper-lantern': '燈籠', 'trophy': '獎盃', '1st-place-medal': '金牌', 'crown': '皇冠', 'ribbon': '蝴蝶結', 'sparkles': '閃亮', 'glowing-star': '星星', 'gem-stone': '鑽石', 'love-letter': '情書', 'rose': '玫瑰', 'bouquet': '花束', 'graduation-cap': '畢業', 'musical-notes': '音樂', 'microphone': '麥克風', 'ticket': '票' }],
    ['植物天氣', { 'sun-with-face': '太陽', 'rainbow': '彩虹', 'cloud': '雲', 'snowflake': '雪花', 'cherry-blossom': '櫻花', 'sunflower': '向日葵', 'tulip': '鬱金香', 'hibiscus': '扶桑花', 'four-leaf-clover': '幸運草', 'seedling': '發芽', 'cactus': '仙人掌', 'palm-tree': '椰子樹', 'evergreen-tree': '樹', 'maple-leaf': '楓葉', 'mushroom': '香菇', 'crescent-moon': '月亮', 'star': '星', 'high-voltage': '閃電', 'fire': '火', 'droplet': '水滴', 'umbrella-with-rain-drops': '雨傘', 'sun-behind-cloud': '晴時多雲' }],
    ['生活', { 'house': '房子', 'school': '學校', 'hospital': '醫院', 'shopping-cart': '購物車', 'shopping-bags': '購物袋', 'money-bag': '錢袋', 'mobile-phone': '手機', 'laptop': '筆電', 'camera': '相機', 'books': '書', 'pencil': '鉛筆', 'backpack': '書包', 'alarm-clock': '鬧鐘', 'light-bulb': '燈泡', 'megaphone': '大聲公', 'bell': '鈴鐺', 'automobile': '汽車', 'bus': '公車', 'bicycle': '腳踏車', 'airplane': '飛機', 'rocket': '火箭', 'tent': '露營', 'beach-with-umbrella': '海灘', 'calendar': '日曆', 'round-pushpin': '地點', 'telephone-receiver': '電話', 'e-mail': '信件', 'artist-palette': '畫畫', 'scissors': '剪刀', 'basketball': '籃球', 'soccer-ball': '足球', 'person-running': '跑步', 'stethoscope': '聽診器', 'clapper-board': '電影', 'film-projector': '放映機', 'admission-tickets': '入場券', 'loudspeaker': '廣播' }],
    ['商品', { 't-shirt': 'T恤 衣服', 'dress': '洋裝', 'jeans': '牛仔褲', 'coat': '外套', 'scarf': '圍巾', 'socks': '襪子', 'billed-cap': '帽子', 'womans-hat': '女帽', 'running-shoe': '球鞋', 'high-heeled-shoe': '高跟鞋', 'hiking-boot': '靴子', 'handbag': '手提包', 'purse': '錢包', 'necktie': '領帶', 'sunglasses': '太陽眼鏡', 'watch': '手錶', 'ring': '戒指', 'lipstick': '口紅', 'nail-polish': '指甲油', 'lotion-bottle': '保養品', 'soap': '肥皂', 'toothbrush': '牙刷', 'headphone': '耳機', 'desktop-computer': '電腦', 'video-game': '遊戲機', 'television': '電視', 'teddy-bear': '泰迪熊 玩具', 'kite': '風箏', 'guitar': '吉他', 'potted-plant': '盆栽', 'candle': '蠟燭', 'framed-picture': '畫', 'teapot': '茶壺', 'baby-bottle': '奶瓶', 'basket': '籃子', 'package': '包裹', 'delivery-truck': '貨車 宅配', 'credit-card': '信用卡', 'money-with-wings': '花錢', 'label': '標籤' }],
    ['愛心手勢', { 'red-heart': '愛心', 'sparkling-heart': '閃亮愛心', 'two-hearts': '兩顆心', 'heart-with-arrow': '一箭穿心', 'growing-heart': '愛心變大', 'heart-with-ribbon': '愛心禮物', 'check-mark-button': '打勾', 'cross-mark': '叉叉', 'red-exclamation-mark': '驚嘆號', 'red-question-mark': '問號', 'hundred-points': '100分', 'thumbs-up': '讚', 'clapping-hands': '拍手', 'waving-hand': '揮手', 'ok-hand': 'OK', 'victory-hand': '耶', 'folded-hands': '拜託 謝謝', 'raising-hands': '萬歲', 'flexed-biceps': '加油', 'backhand-index-pointing-right': '指右邊', 'new-button': 'NEW', 'free-button': 'FREE 免費', 'sos-button': 'SOS', 'cool-button': 'COOL', 'up-button': 'UP', 'speech-balloon': '對話', 'collision': '碰', 'dizzy': '暈' }],
  ];

  const AVATAR_STYLES = [
    { s: 'lorelei', name: '少女插畫' },
    { s: 'notionists', name: '簡筆人物' },
    { s: 'open-peeps', name: '手繪路人' },
    { s: 'avataaars', name: '卡通人' },
    { s: 'thumbs', name: '拇指小怪' },
    { s: 'bottts', name: '機器人' },
    { s: 'pixel-art', name: '像素人' },
  ];

  // 中文 → 英文（線上搜尋用；分類裡已有的中文名稱也會自動對應）
  const DICT = { 貓: 'cat', 狗: 'dog', 兔: 'rabbit', 熊: 'bear', 鳥: 'bird', 魚: 'fish', 花: 'flower', 樹: 'tree', 葉: 'leaf', 心: 'heart', 愛: 'heart', 星: 'star', 月: 'moon', 太陽: 'sun', 雲: 'cloud', 雨: 'rain', 雪: 'snow', 火: 'fire', 水: 'water', 咖啡: 'coffee', 茶: 'tea', 蛋糕: 'cake', 麵包: 'bread', 水果: 'fruit', 蘋果: 'apple', 香蕉: 'banana', 飲料: 'drink', 酒: 'wine', 冰: 'ice', 糖: 'candy', 飯: 'rice', 麵: 'noodle', 肉: 'meat', 雞: 'chicken', 豬: 'pig', 牛: 'cow', 羊: 'sheep', 馬: 'horse', 龍: 'dragon', 蛇: 'snake', 猴: 'monkey', 虎: 'tiger', 鼠: 'mouse', 車: 'car', 書: 'book', 筆: 'pencil', 錢: 'money', 禮物: 'gift', 生日: 'birthday', 聖誕: 'christmas', 新年: 'new year', 派對: 'party', 音樂: 'music', 運動: 'sport', 球: 'ball', 學校: 'school', 家: 'house', 房: 'house', 手機: 'phone', 電話: 'phone', 電腦: 'computer', 相機: 'camera', 時鐘: 'clock', 鐘: 'clock', 笑: 'smile', 哭: 'cry', 生氣: 'angry', 嬰兒: 'baby', 寶寶: 'baby', 人: 'person', 男: 'man', 女: 'woman', 老師: 'teacher', 醫生: 'doctor', 廚師: 'cook', 海: 'ocean', 山: 'mountain', 船: 'ship', 飛機: 'airplane', 火車: 'train', 星球: 'planet', 地球: 'globe', 燈: 'light', 鑰匙: 'key', 鎖: 'lock', 帽: 'hat', 衣: 'shirt', 鞋: 'shoe', 包: 'bag', 眼鏡: 'glasses', 手: 'hand', 腳: 'foot', 眼: 'eye', 嘴: 'mouth' };

  // 有些手機網路（電信商、阻擋廣告的設定、iCloud 私密轉送）會擋掉外部網站，
  // 所以先走自己網站的轉接路徑（vercel.json 的 /x/…），失敗再直接連原網站。
  const BASES = { iconify: ['/x/iconify', ICONIFY], dicebear: ['/x/dicebear/9.x', DICEBEAR] };
  const iconPath = name => `/${name.replace(':', '/')}.svg`;
  const avatarPath = (style, seed) => `/${style}/svg?seed=${encodeURIComponent(seed)}`;
  const iconUrl = (name, i = 0) => BASES.iconify[i] + iconPath(name);
  const avatarUrl = (style, seed, i = 0) => BASES.dicebear[i] + avatarPath(style, seed);
  // <img> 第一個網址失敗時換下一個
  const imgFallback = (api, path) => `onerror="if(!this.dataset.f){this.dataset.f=1;this.src='${BASES[api][1]}'+this.dataset.p}" data-p="${path.replace(/"/g, '&quot;')}"`;
  async function get(api, path) {
    let last;
    for (const b of BASES[api]) {
      try { const r = await fetch(b + path); if (r.ok) return r; last = new Error('HTTP ' + r.status); } catch (e) { last = e; }
    }
    throw new Error('連不到素材網站，請檢查網路後再試一次');
  }

  // 分類貼圖已經存在自己網站裡（data/stickers.json），不用連外部網站
  let localP;
  const loadLocal = () => (localP ||= fetch('data/stickers.json').then(r => r.json()).then(j => j.icons).catch(e => { localP = null; throw e; }));
  const localSvg = (ic, size) => {
    const [w, h, body] = ic, ar = w / h;
    const W = size ? (ar >= 1 ? size : Math.round(size * ar)) : w, H = size ? (ar >= 1 ? Math.round(size / ar) : size) : h;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
  };
  const toData = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  async function localIcon(name, size) {
    const [prefix, n] = name.split(':');
    if (prefix !== 'fluent-emoji-flat') return null;
    const icons = await loadLocal().catch(() => null);
    return icons && icons[n] ? toData(localSvg(icons[n], size)) : null;
  }

  const isZh = q => /[\u3400-\u9fff]/.test(q);
  function toEnglish(q) {
    q = q.trim();
    if (!isZh(q)) return q;
    for (const [, m] of STICKERS) for (const [k, v] of Object.entries(m)) if (v.split(' ').some(w => w === q)) return k.replace(/-/g, ' ');
    const hit = Object.keys(DICT).sort((a, b) => b.length - a.length).find(k => q.includes(k));
    return hit ? DICT[hit] : '';
  }
  // 線上搜尋（Iconify）：回傳 [{ name: 'noto:cat', label }]
  async function search(q) {
    const en = toEnglish(q);
    if (!en) return { list: [], en: '' };
    const r = await get('iconify', `/search?query=${encodeURIComponent(en)}&prefixes=${SETS.join(',')}&limit=64`);
    const j = await r.json();
    return { list: (j.icons || []).map(n => ({ name: n, label: n.split(':')[1].replace(/-/g, ' ') })), en };
  }
  // 拿 SVG 文字，設定成大尺寸，轉成圖片網址（放進畫布後放大也清楚）
  async function svgDataUrl(api, path, size = 1000) {
    const r = await get(api, path);
    const txt = await r.text();
    const doc = new DOMParser().parseFromString(txt, 'image/svg+xml');
    const svg = doc.documentElement;
    if (svg.nodeName !== 'svg') throw new Error('檔案格式不對');
    const vb = (svg.getAttribute('viewBox') || '0 0 100 100').split(/[\s,]+/).map(Number);
    const ar = vb[3] ? vb[2] / vb[3] : 1;
    svg.setAttribute('width', ar >= 1 ? size : Math.round(size * ar));
    svg.setAttribute('height', ar >= 1 ? Math.round(size / ar) : size);
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  }
  const randomSeeds = n => Array.from({ length: n }, () => Math.random().toString(36).slice(2, 9));

  // 貼圖放進海報：先用內建的，沒有再上網拿
  const stickerData = async name => (await localIcon(name, 1000)) || svgDataUrl('iconify', iconPath(name));
  const avatarData = (style, seed) => svgDataUrl('dicebear', avatarPath(style, seed));

  return { STICKERS, AVATAR_STYLES, SETS, iconUrl, avatarUrl, iconPath, avatarPath, imgFallback, loadLocal, localIcon, toEnglish, search, svgDataUrl, stickerData, avatarData, randomSeeds };
})();
