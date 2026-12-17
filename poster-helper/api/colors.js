// 配色：/api/colors?hex=c8553d&mode=analogic（The Color API，不用金鑰）
const { send, getJSON } = require('./_lib');
const MODES = ['monochrome', 'monochrome-dark', 'monochrome-light', 'analogic', 'complement', 'analogic-complement', 'triad', 'quad'];
module.exports = async (req, res) => {
  const hex = String((req.query || {}).hex || '').replace('#', '').toLowerCase();
  const mode = MODES.includes((req.query || {}).mode) ? req.query.mode : 'analogic';
  if (!/^[0-9a-f]{6}$/.test(hex)) return send(res, 400, { colors: [] }, 0);
  try {
    const j = await getJSON(`https://www.thecolorapi.com/scheme?hex=${hex}&mode=${mode}&count=5&format=json`);
    send(res, 200, { colors: (j.colors || []).map(c => c.hex.value), mode, source: 'The Color API' });
  } catch (e) { send(res, 200, { colors: [], mode, fallback: true }, 300); }
};
