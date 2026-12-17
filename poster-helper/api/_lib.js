// 共用：快取標頭、逾時、中文關鍵字翻英文。金鑰只在伺服器端讀取（process.env），不會送到前端。
const DAY = 86400;
function send(res, code, body, cacheSec = DAY) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  // Vercel CDN 快取 24 小時（同樣的搜尋不會重複打 API，避免超過免費額度）
  res.setHeader('Cache-Control', cacheSec ? `public, s-maxage=${cacheSec}, stale-while-revalidate=3600` : 'no-store');
  res.end(JSON.stringify(body));
}
async function fetchT(url, opts = {}, ms = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ac.signal }); } finally { clearTimeout(t); }
}
async function getJSON(url, opts) {
  const r = await fetchT(url, opts);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
// 常用詞先查字典（又快又準），查不到再用免費翻譯（MyMemory，不用金鑰）
const DICT = {
  咖啡: 'coffee', 拿鐵: 'latte', 奶茶: 'milk tea', 珍珠奶茶: 'bubble tea', 茶: 'tea', 果汁: 'juice', 飲料: 'drink', 啤酒: 'beer', 紅酒: 'wine',
  早餐: 'breakfast', 早午餐: 'brunch', 蛋餅: 'egg pancake', 吐司: 'toast', 三明治: 'sandwich', 漢堡: 'burger', 薯條: 'french fries', 炸雞: 'fried chicken',
  披薩: 'pizza', 義大利麵: 'pasta', 牛排: 'steak', 拉麵: 'ramen', 麵: 'noodles', 便當: 'bento', 飯: 'rice', 壽司: 'sushi', 火鍋: 'hot pot', 燒烤: 'barbecue',
  沙拉: 'salad', 蛋糕: 'cake', 甜點: 'dessert', 麵包: 'bread', 可頌: 'croissant', 冰淇淋: 'ice cream', 刨冰: 'shaved ice', 水果: 'fruit', 草莓: 'strawberry',
  餐廳: 'restaurant', 咖啡廳: 'cafe', 美食: 'food', 外送: 'food delivery', 廚師: 'chef', 餐桌: 'dining table',
  衣服: 'clothes', 服飾: 'fashion', 洋裝: 'dress', 鞋子: 'shoes', 球鞋: 'sneakers', 包包: 'handbag', 手錶: 'watch', 首飾: 'jewelry', 化妝品: 'cosmetics',
  保養品: 'skincare', 香水: 'perfume', 耳機: 'headphones', 手機: 'smartphone', 電腦: 'laptop', 家具: 'furniture', 植物: 'plant', 盆栽: 'potted plant',
  禮物: 'gift', 購物: 'shopping', 特價: 'sale', 包裹: 'package', 寵物: 'pet', 貓: 'cat', 狗: 'dog', 嬰兒: 'baby', 玩具: 'toy',
  講座: 'seminar', 課程: 'class', 工作坊: 'workshop', 市集: 'market', 派對: 'party', 聚會: 'gathering', 音樂會: 'concert', 演講: 'speech',
  會議: 'meeting', 辦公室: 'office', 團隊: 'team', 招募: 'hiring', 學生: 'students', 老師: 'teacher', 教室: 'classroom', 書: 'books', 閱讀: 'reading',
  運動: 'sports', 跑步: 'running', 瑜伽: 'yoga', 健身: 'fitness', 旅行: 'travel', 海邊: 'beach', 山: 'mountain', 森林: 'forest', 花: 'flowers', 天空: 'sky',
  城市: 'city', 夜景: 'night city', 聖誕: 'christmas', 新年: 'new year', 中秋: 'mid autumn', 煙火: 'fireworks', 婚禮: 'wedding', 生日: 'birthday',
  背景: 'background', 紋理: 'texture', 木頭: 'wood', 大理石: 'marble', 紙: 'paper', 簡約: 'minimal', 可愛: 'cute', 插畫: 'illustration', 商務: 'business',
};
const isZh = s => /[\u3400-\u9fff]/.test(s);
async function toEnglish(q) {
  q = String(q || '').trim().slice(0, 60);
  if (!q || !isZh(q)) return q;
  if (DICT[q]) return DICT[q];
  // 每個字典詞都換掉（例如「草莓蛋糕」→ strawberry cake）
  let rest = q, out = [];
  // 長的詞先比對；結果照原本的字序排（草莓蛋糕 → strawberry cake，不是 cake strawberry）
  for (const k of Object.keys(DICT).sort((a, b) => b.length - a.length)) if (rest.includes(k)) { out.push([rest.indexOf(k), DICT[k]]); rest = rest.split(k).join('\u3000'.repeat(k.length)); }
  out = out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
  if (out.length && !isZh(rest.replace(/\u3000/g, ''))) return out.join(' ');
  try {
    const j = await getJSON(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=zh-TW|en`);
    const t = j && j.responseData && j.responseData.translatedText;
    if (t && !isZh(t) && !/MYMEMORY|QUOTA/i.test(t)) return t.toLowerCase().replace(/[^\w\s-]/g, '').trim();
  } catch (e) { /* 翻譯失敗就用字典結果 */ }
  return out.join(' ') || q;
}
module.exports = { send, fetchT, getJSON, toEnglish, DAY };
