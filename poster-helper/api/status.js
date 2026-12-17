// 哪些素材來源已設定金鑰（只回傳 true/false，不會回傳金鑰本身）
const { send } = require('./_lib');
module.exports = (req, res) => send(res, 200, {
  pexels: !!process.env.PEXELS_API_KEY, unsplash: !!process.env.UNSPLASH_ACCESS_KEY, pixabay: !!process.env.PIXABAY_API_KEY,
}, 60);
