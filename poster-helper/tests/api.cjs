// 伺服器函式（api/）測試：node tests/api.cjs —— 用假的 fetch，不會真的連外部，也不需要真的金鑰
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
const calls = [];
let mode = 'ok';
let empty = new Set(); // 這些來源回空結果
global.fetch = async (url, opts = {}) => {
  calls.push({ url: String(url), headers: (opts && opts.headers) || {} });
  const u = new URL(url);
  const J = o => ({ ok: true, status: 200, headers: new Map([['content-type', 'application/json']]), json: async () => o });
  if (mode === 'fail') return { ok: false, status: 500, headers: new Map(), json: async () => ({}) };
  if (u.hostname === 'api.pexels.com') return J(empty.has('pexels') ? { photos: [] } : { photos: [{ id: 1, width: 10, height: 10, photographer: 'A', photographer_url: 'x', url: 'y', avg_color: '#fff', src: { medium: 'https://images.pexels.com/m.jpg', large2x: 'https://images.pexels.com/l.jpg' } }] });
  if (u.hostname === 'api.unsplash.com' && u.pathname.includes('/download')) return J({ url: 'z' });
  if (u.hostname === 'api.unsplash.com') return J(empty.has('unsplash') ? { results: [] } : { results: [{ id: 'u1', width: 1, height: 1, color: '#000', urls: { small: 's', raw: 'https://images.unsplash.com/r?ixid=1' }, links: { html: 'h', download_location: 'https://api.unsplash.com/photos/u1/download' }, user: { name: 'B', links: { html: 'p' } } }] });
  if (u.hostname === 'pixabay.com') return J(empty.has('pixabay') ? { hits: [] } : { hits: [{ id: 9, imageWidth: 1, imageHeight: 1, user: 'C', user_id: 3, pageURL: 'q', webformatURL: 'https://cdn.pixabay.com/w.jpg', largeImageURL: 'https://pixabay.com/l.jpg' }] });
  if (u.hostname === 'api.mymemory.translated.net') return J({ responseData: { translatedText: 'Night Market' } });
  if (u.hostname === 'www.thecolorapi.com') return J({ colors: [{ hex: { value: '#111111' } }, { hex: { value: '#222222' } }] });
  if (u.hostname === 'images.pexels.com') return { ok: true, status: 200, headers: new Map([['content-type', 'image/jpeg']]), arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
  return { ok: false, status: 404, headers: new Map(), json: async () => ({}) };
};
const run = (fn, query) => new Promise(res => {
  const r = { headers: {}, statusCode: 0, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { res({ code: this.statusCode, headers: this.headers, body: b, json: () => JSON.parse(b) }); } };
  Promise.resolve(fn({ query }, r));
});
(async () => {
  const search = require('../api/search'), img = require('../api/img'), colors = require('../api/colors'), status = require('../api/status'), dl = require('../api/unsplash-download');
  const { toEnglish } = require('../api/_lib');
  // 沒有金鑰：回空結果、優雅降級
  for (const k of ['PEXELS_API_KEY', 'PIXABAY_API_KEY', 'UNSPLASH_ACCESS_KEY']) delete process.env[k];
  let r = await run(status, {});
  ok(JSON.stringify(r.json()) === '{"pexels":false,"unsplash":false,"pixabay":false}', '沒有金鑰：status 全部 false');
  r = await run(search, { q: '咖啡' });
  ok(r.json().items.length === 0 && r.json().fallback && /s-maxage=300/.test(r.headers['cache-control']), '沒有金鑰：搜尋回空結果（前端改用內建素材），短暫快取');
  // 目前的設定：只有 Pixabay、Unsplash（Pexels 暫停發新金鑰）
  process.env.UNSPLASH_ACCESS_KEY = 'test-unsplash'; process.env.PIXABAY_API_KEY = 'test-pixabay';
  r = await run(status, {});
  ok(!r.json().pexels && r.json().unsplash && r.json().pixabay && !/test-/.test(r.body), 'status 只回 true/false，不含金鑰（沒有 Pexels 也正常）');
  calls.length = 0;
  r = await run(search, { q: '咖啡', type: 'photo' });
  let j = r.json();
  ok(j.source === 'pixabay' && j.en === 'coffee' && j.items[0].proxy === true && calls.some(c => /image_type=photo/.test(c.url)), '照片優先用 Pixabay，中文「咖啡」→ coffee');
  ok(/s-maxage=86400/.test(r.headers['cache-control']), '搜尋結果快取 24 小時');
  ok(!r.body.includes('test-pixabay') && !calls.some(c => /pexels/.test(c.url)), 'Pixabay 金鑰不出現在回應；沒有 Pexels 金鑰就不呼叫 Pexels');
  calls.length = 0;
  r = await run(search, { q: 'cat', type: 'photo', cat: 'animals' });
  ok(calls.some(c => /category=animals/.test(c.url) && /q=cat/.test(c.url)), '照片庫分類：Pixabay 帶 category=animals');
  calls.length = 0;
  r = await run(search, { q: 'cat', type: 'photo', cat: 'evil&key=x' });
  ok(!calls.some(c => /category=/.test(c.url)), '照片庫分類只接受 Pixabay 的分類名稱');
  empty = new Set(['pixabay']); calls.length = 0;
  r = await run(search, { q: '咖啡' });
  ok(r.json().source === 'unsplash' && r.json().items[0].proxy === false && /images\.unsplash\.com/.test(r.json().items[0].full) && r.json().items[0].dl, 'Pixabay 沒結果自動換 Unsplash（官方網址＋下載通知網址）');
  ok(calls.some(c => c.headers.Authorization === 'Client-ID test-unsplash') && !r.body.includes('test-unsplash'), 'Unsplash 金鑰只在伺服器請求標頭');
  empty = new Set(['pixabay', 'unsplash']);
  r = await run(search, { q: '咖啡' });
  ok(r.json().items.length === 0 && r.json().fallback && r.json().tried.includes('pexels:沒有金鑰'), '都沒結果、Pexels 沒金鑰：略過 Pexels，回空結果不報錯');
  // 之後補上 Pexels 金鑰：自動啟用（排在後面當選用來源）
  process.env.PEXELS_API_KEY = 'test-pexels'; calls.length = 0;
  r = await run(search, { q: '咖啡' });
  ok(r.json().source === 'pexels' && calls.some(c => c.headers.Authorization === 'test-pexels') && !r.body.includes('test-pexels'), '補上 PEXELS_API_KEY 後自動啟用 Pexels');
  empty = new Set();
  mode = 'ok';
  r = await run(search, { q: '咖啡', type: 'illustration' });
  ok(r.json().source === 'pixabay' && calls.some(c => /image_type=illustration/.test(c.url)) && !r.body.includes('test-pixabay'), '插畫用 Pixabay，金鑰不外流');
  r = await run(search, { q: '草莓蛋糕' });
  ok(r.json().en === 'strawberry cake', '字典組合翻譯：草莓蛋糕 → strawberry cake');
  ok(await toEnglish('夜市') === 'night market', '字典沒有的詞用免費翻譯：夜市 → night market');
  ok(await toEnglish('coffee') === 'coffee', '英文關鍵字直接用');
  mode = 'fail';
  r = await run(search, { q: '咖啡' });
  ok(r.json().items.length === 0 && r.json().fallback, '外部 API 全掛：回空結果不報錯');
  mode = 'ok';
  // 圖片代理只允許白名單
  r = await run(img, { u: 'https://evil.example.com/a.jpg' });
  ok(r.code === 403, '圖片代理擋掉非白名單網站');
  r = await run(img, { u: 'http://images.pexels.com/a.jpg' });
  ok(r.code === 403, '圖片代理只允許 https');
  r = await run(img, { u: 'https://images.pexels.com/a.jpg' });
  ok(r.code === 200 && r.headers['content-type'] === 'image/jpeg', '圖片代理可取 Pexels 圖片');
  // Unsplash 下載通知
  r = await run(dl, { u: 'https://evil.example.com/x' });
  ok(r.code === 400, 'Unsplash 下載通知只接受官方網址');
  calls.length = 0;
  r = await run(dl, { u: 'https://api.unsplash.com/photos/u1/download?ixid=1' });
  ok(r.json().ok && calls[0].headers.Authorization === 'Client-ID test-unsplash', 'Unsplash 下載通知帶伺服器金鑰');
  // 配色
  r = await run(colors, { hex: 'c8553d', mode: 'triad' });
  ok(r.json().colors.join() === '#111111,#222222', 'The Color API 配色');
  r = await run(colors, { hex: 'zzz' });
  ok(r.code === 400, '配色檢查色碼格式');
  console.log(`\n${pass} 通過，${fail} 失敗`);
  process.exit(fail ? 1 : 0);
})();
