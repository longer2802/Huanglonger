// 圖片代理：/api/img?u=<Pexels 或 Pixabay 圖片網址>（同網域才能匯出，Pixabay 也不允許直接連結）
const { fetchT, DAY } = require('./_lib');
const HOSTS = ['images.pexels.com', 'pixabay.com', 'cdn.pixabay.com'];
module.exports = async (req, res) => {
  let u;
  try { u = new URL(String((req.query || {}).u || '')); } catch (e) { res.statusCode = 400; return res.end('bad url'); }
  if (u.protocol !== 'https:' || !HOSTS.includes(u.hostname)) { res.statusCode = 403; return res.end('host not allowed'); }
  try {
    const r = await fetchT(u.href, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PosterHelper/1.0)', Accept: 'image/avif,image/webp,image/*,*/*;q=0.8' } }, 15000);
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) { res.statusCode = 502; return res.end(`upstream error ${r.status} ${type.split(';')[0]}`); }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 4.2e6) { res.statusCode = 413; return res.end('too large'); }
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', `public, max-age=${DAY}, s-maxage=${DAY * 7}`);
    res.end(buf);
  } catch (e) { res.statusCode = 504; res.end('timeout'); }
};
