// Unsplash 規定：使用者選用照片時，要呼叫該照片的 download_location（計算下載次數）
const { send, fetchT } = require('./_lib');
module.exports = async (req, res) => {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  const u = String((req.query || {}).u || '');
  if (!/^https:\/\/api\.unsplash\.com\/photos\/[\w-]+\/download(\?.*)?$/.test(u)) return send(res, 400, { ok: false }, 0);
  if (!key) return send(res, 200, { ok: false, reason: 'no key' }, 0);
  try { const r = await fetchT(u, { headers: { Authorization: 'Client-ID ' + key } }); send(res, 200, { ok: r.ok }, 0); }
  catch (e) { send(res, 200, { ok: false }, 0); }
};
