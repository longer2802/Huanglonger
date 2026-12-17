// 素材搜尋代理：/api/search?type=photo|illustration&q=關鍵字&page=1[&src=pexels|unsplash|pixabay][&cat=Pixabay 分類]
// 照片：Pixabay（主要）→ Unsplash（輔助）→ Pexels（選用，有設定 PEXELS_API_KEY 才會用）；插畫：Pixabay。
// 哪個沒設定金鑰或失敗，就自動換下一個；全部都沒有就回空結果，前端改用內建素材。
const { send, getJSON, toEnglish } = require('./_lib');
const CATS = ['people', 'animals', 'food', 'nature', 'places', 'backgrounds', 'fashion', 'travel', 'buildings', 'business', 'sports', 'music', 'feelings', 'health', 'education', 'transportation', 'industry', 'computer', 'science', 'religion'];
const UTM = 'utm_source=poster_helper&utm_medium=referral';
const SOURCES = {
  async pexels(q, page) {
    const key = process.env.PEXELS_API_KEY; if (!key) return null;
    const j = await getJSON(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=24&page=${page}`, { headers: { Authorization: key } });
    return (j.photos || []).map(p => ({
      id: 'pexels-' + p.id, source: 'Pexels', license: 'Pexels License（免費商用）', w: p.width, h: p.height,
      thumb: p.src.medium, full: p.src.large2x, proxy: true, author: p.photographer, authorUrl: p.photographer_url, link: p.url, color: p.avg_color,
    }));
  },
  async unsplash(q, page) {
    const key = process.env.UNSPLASH_ACCESS_KEY; if (!key) return null;
    const j = await getJSON(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=24&page=${page}&content_filter=high`, { headers: { Authorization: 'Client-ID ' + key, 'Accept-Version': 'v1' } });
    // Unsplash 規定：直接用官方圖片網址（hotlink），使用時要觸發 download_location
    return (j.results || []).map(p => ({
      id: 'unsplash-' + p.id, source: 'Unsplash', license: 'Unsplash License（免費商用）', w: p.width, h: p.height,
      thumb: p.urls.small, full: p.urls.raw + '&w=2000&q=80&fm=jpg&fit=max', proxy: false, dl: p.links.download_location,
      author: p.user.name, authorUrl: `${p.user.links.html}?${UTM}`, link: `${p.links.html}?${UTM}`, color: p.color,
    }));
  },
  async pixabay(q, page, kind = 'photo', cat = '') {
    const key = process.env.PIXABAY_API_KEY; if (!key) return null;
    const j = await getJSON(`https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=${kind}&per_page=24&page=${page}&safesearch=true${cat ? '&category=' + cat : ''}`);
    // Pixabay 不允許長期直接連結圖片，前端一律透過 /api/img 取圖
    return (j.hits || []).map(p => ({
      id: 'pixabay-' + p.id, source: 'Pixabay', license: 'Pixabay Content License（免費商用）', w: p.imageWidth, h: p.imageHeight,
      thumb: p.webformatURL, full: p.largeImageURL, proxy: true, author: p.user, authorUrl: `https://pixabay.com/users/${p.user}-${p.user_id}/`, link: p.pageURL,
    }));
  },
};
module.exports = async (req, res) => {
  const { type = 'photo', src } = req.query || {};
  const q = String((req.query || {}).q || '').slice(0, 60);
  // 照片庫分類（只接受 Pixabay 有的分類名稱）
  const cat = CATS.includes((req.query || {}).cat) ? req.query.cat : '';
  const page = Math.min(20, Math.max(1, parseInt((req.query || {}).page, 10) || 1));
  const en = await toEnglish(q);
  if (!en) return send(res, 200, { items: [], en: '', q });
  const order = type === 'illustration' ? [['pixabay', 'illustration'], ['pixabay', 'vector']]
    : src && SOURCES[src] ? [[src]] : [['pixabay', 'photo'], ['unsplash'], ['pexels']];
  const tried = [];
  for (const [name, kind] of order) {
    try {
      const items = await SOURCES[name](en, page, kind, name === 'pixabay' ? cat : '');
      if (items === null) { tried.push(name + ':沒有金鑰'); continue; }
      if (items.length) return send(res, 200, { items, en, q, source: name, tried });
      tried.push(name + ':沒有結果');
    } catch (e) { tried.push(name + ':' + e.message); }
  }
  // 全部失敗：短暫快取，前端會改用內建素材
  send(res, 200, { items: [], en, q, tried, fallback: true }, 300);
};
