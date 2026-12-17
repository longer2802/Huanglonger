// 內建照片庫的分類：大分類 → 細項。q 是送去圖庫搜尋的英文關鍵字，cat 是 Pixabay 的分類（讓結果更準）。
// 照片本身不存在網站裡，點分類時才透過 /api/search 向 Pixabay／Unsplash 拿。
const PhotoLib = (() => {
  const C = (id, name, icon, cat, subs) => ({ id, name, icon, cat, subs: subs.map(([n, e, q]) => ({ name: n, emoji: e, q })) });
  const CATS = [
    C('people', '人物', '🧑', 'people', [
      ['女性', '👩', 'woman portrait'], ['男性', '👨', 'man portrait'], ['兒童', '🧒', 'happy children'], ['長輩', '👵', 'elderly people'],
      ['家庭', '👨‍👩‍👧', 'happy family'], ['情侶', '💑', 'couple'], ['朋友', '🧑‍🤝‍🧑', 'friends together'], ['上班族', '💼', 'business people office'],
      ['學生', '🎓', 'students studying'], ['運動', '🏃', 'people exercise'], ['廚師', '🧑‍🍳', 'chef cooking'], ['笑容', '😄', 'smiling face'],
      ['手部特寫', '🤲', 'hands close up'], ['背影', '🚶', 'person from behind'],
    ]),
    C('animals', '動物', '🐾', 'animals', [
      ['狗', '🐶', 'dog'], ['貓', '🐱', 'cat'], ['兔子', '🐰', 'rabbit'], ['鳥', '🐦', 'bird'], ['魚', '🐠', 'fish'],
      ['海洋生物', '🐬', 'sea animals'], ['野生動物', '🦁', 'wild animals'], ['農場動物', '🐄', 'farm animals'], ['蝴蝶昆蟲', '🦋', 'butterfly'],
      ['小動物', '🐹', 'hamster'], ['馬', '🐴', 'horse'], ['熊貓', '🐼', 'panda'],
    ]),
    C('food', '食物', '🍱', 'food', [
      ['咖啡', '☕', 'coffee'], ['茶飲', '🧋', 'tea drink'], ['果汁', '🧃', 'fruit juice'], ['甜點', '🍰', 'dessert'], ['蛋糕', '🎂', 'cake'],
      ['麵包', '🥐', 'bread bakery'], ['早餐', '🍳', 'breakfast'], ['漢堡', '🍔', 'burger'], ['披薩', '🍕', 'pizza'], ['義大利麵', '🍝', 'pasta'],
      ['麵食', '🍜', 'noodles'], ['米飯便當', '🍱', 'rice meal'], ['壽司', '🍣', 'sushi'], ['火鍋', '🍲', 'hot pot'], ['燒烤', '🍖', 'barbecue grill'],
      ['牛排', '🥩', 'steak'], ['海鮮', '🦐', 'seafood'], ['沙拉', '🥗', 'salad'], ['水果', '🍓', 'fresh fruit'], ['蔬菜', '🥦', 'vegetables'],
      ['冰品', '🍨', 'ice cream'], ['調酒', '🍹', 'cocktail'],
    ]),
    C('scenery', '風景', '🏞️', 'nature', [
      ['海邊', '🏖️', 'beach sea'], ['山', '⛰️', 'mountain landscape'], ['森林', '🌲', 'forest'], ['花海', '🌸', 'flower field'],
      ['櫻花', '🌸', 'cherry blossom'], ['天空雲', '☁️', 'blue sky clouds'], ['夕陽', '🌅', 'sunset'], ['星空', '🌌', 'starry night sky'],
      ['湖泊', '🏞️', 'lake'], ['瀑布河流', '🌊', 'waterfall river'], ['雪景', '❄️', 'snow landscape'], ['草原', '🌾', 'meadow grassland'],
      ['秋天楓葉', '🍁', 'autumn leaves'], ['鄉村田野', '🌄', 'countryside farmland'],
    ]),
    C('city', '城市建築', '🏙️', 'places', [
      ['城市街景', '🏙️', 'city street'], ['夜景', '🌃', 'city night lights'], ['建築', '🏛️', 'architecture building'], ['老街', '🏮', 'old street asia'],
      ['咖啡廳', '🪑', 'cafe interior'], ['餐廳', '🍽️', 'restaurant interior'], ['店面', '🏪', 'shop storefront'], ['市集', '🛍️', 'market stall'],
      ['車站交通', '🚉', 'train station'], ['公園', '🌳', 'city park'],
    ]),
    C('life', '生活', '🏡', '', [
      ['居家', '🛋️', 'cozy home interior'], ['廚房', '🍳', 'kitchen'], ['辦公桌', '💻', 'office desk workspace'], ['閱讀', '📚', 'reading book'],
      ['旅行', '🧳', 'travel'], ['購物', '🛍️', 'shopping'], ['健身', '🏋️', 'gym fitness'], ['瑜伽', '🧘', 'yoga'],
      ['盆栽植物', '🪴', 'houseplant'], ['花束', '💐', 'flower bouquet'], ['露營', '🏕️', 'camping'], ['音樂', '🎸', 'music instrument'],
    ]),
    C('product', '商品電商', '🛒', '', [
      ['美妝保養', '💄', 'cosmetics skincare'], ['服飾', '👗', 'fashion clothes'], ['鞋子', '👟', 'sneakers shoes'], ['包包', '👜', 'handbag'],
      ['飾品', '💍', 'jewelry'], ['手錶', '⌚', 'wrist watch'], ['3C 產品', '📱', 'smartphone gadget'], ['耳機', '🎧', 'headphones'],
      ['禮物包裝', '🎁', 'gift box'], ['香氛蠟燭', '🕯️', 'scented candle'], ['家飾', '🏺', 'home decor'], ['文具', '✏️', 'stationery'],
    ]),
    C('festival', '節慶活動', '🎉', '', [
      ['生日派對', '🎈', 'birthday party'], ['婚禮', '💒', 'wedding'], ['聖誕節', '🎄', 'christmas'], ['新年煙火', '🎆', 'new year fireworks'],
      ['農曆新年', '🧧', 'chinese new year red'], ['中秋節', '🥮', 'lantern festival moon'], ['情人節', '💝', 'valentine hearts'], ['萬聖節', '🎃', 'halloween'],
      ['演唱會', '🎤', 'concert crowd'], ['講座會議', '🎙️', 'conference meeting'], ['畢業', '🎓', 'graduation'], ['運動會', '🏅', 'sports event'],
    ]),
    C('texture', '背景質感', '🎨', 'backgrounds', [
      ['木紋', '🪵', 'wood texture'], ['大理石', '🪨', 'marble texture'], ['紙張', '📜', 'paper texture'], ['水彩', '🖌️', 'watercolor background'],
      ['漸層', '🌈', 'gradient background'], ['散景光點', '✨', 'bokeh lights'], ['磚牆', '🧱', 'brick wall'], ['水泥牆', '⬜', 'concrete wall texture'],
      ['布料', '🧵', 'fabric texture'], ['葉子', '🌿', 'green leaves background'], ['水面', '💧', 'water surface'], ['純色牆面', '🟫', 'minimal wall background'],
    ]),
  ];
  const find = id => CATS.find(c => c.id === id);
  return { CATS, find };
})();
