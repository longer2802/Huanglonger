// 僅供自動化測試使用的模擬行情（明確標示為測試資料，不會出現在正式 App 中）
function mockMonth(code, ym) {
  const [y, m] = [Number(ym.slice(0, 4)), Number(ym.slice(4, 6))];
  let seed = Number(code.replace(/\D/g, "") || 1) + y * 13 + m * 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const rows = [];
  let p = 500 + ((y - 2020) * 12 + m) * 3;
  for (let d = 1; d <= 31; d++) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCMonth() !== m - 1 || [0, 6].includes(dt.getUTCDay())) continue;
    const o = p, c = +(p + (rnd() - 0.48) * 12).toFixed(1), h = +(Math.max(o, c) + rnd() * 5).toFixed(1), l = +(Math.min(o, c) - rnd() * 5).toFixed(1);
    p = c;
    rows.push({ time: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, open: o, high: h, low: l, close: c, volume: Math.round(rnd() * 3e7) + 5e6 });
  }
  return rows;
}
async function install(page) {
  await page.route("**/api/stocks", (r) => r.fulfill({ json: { errors: [], items: [{ market: "TWSE", code: "2330", name: "台積電" }, { market: "TWSE", code: "0050", name: "元大台灣50", type: "etf" }, { market: "TPEX", code: "6488", name: "環球晶" }] } }));
  await page.route("**/api/bars?**", (r) => {
    const u = new URL(r.request().url());
    const code = u.searchParams.get("code"), month = (u.searchParams.get("month") || "").replace("-", "");
    r.fulfill({ json: { bars: mockMonth(code, month), skipped: [] } });
  });
}
module.exports = { install, mockMonth };
