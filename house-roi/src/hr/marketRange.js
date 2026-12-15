// 自訂交易期間：依「交易年月」抓取內政部實價登錄所需季別並統計（瀏覽器端，不上傳）
import { COUNTY_CODE, seasonLabel, moiSeasonUrl, parseMoiRecords, statsFromRecords } from "./market.js";

const isMoiCsv = (text) => text.replace(/^\uFEFF/, "").startsWith("鄉鎮市區"); // 尚未發布的季別會回傳 HTML 訊息頁

// 官方季檔是依「登記日期」分季，交易後通常 1～2 個月內登記，所以會多抓結束月份之後 1 季。
export const MOI_FIRST_SEASON = "101S4"; // 官方開放資料最早季別
export const RANGE_MIN = "2012-08";
export const RANGE_MAX_MONTHS = 36;
export const seasonOf = (ym) => { const [y, m] = ym.split("-").map(Number); return `${y - 1911}S${Math.floor((m - 1) / 3) + 1}`; };
export const nextSeason = (s) => { const m = /^(\d+)S(\d)$/.exec(s); const y = +m[1], q = +m[2]; return q === 4 ? `${y + 1}S1` : `${y}S${q + 1}`; };
const sKey = (s) => { const m = /^(\d+)S(\d)$/.exec(s); return +m[1] * 10 + +m[2]; };
export const monthsBetween = (a, b) => { const [y1, m1] = a.split("-").map(Number), [y2, m2] = b.split("-").map(Number); return (y2 - y1) * 12 + (m2 - m1) + 1; };
const ymOK = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s || "");
const lastDay = (ym) => { const [y, m] = ym.split("-").map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`; };

export function validateRange(from, to, today = new Date()) {
  const now = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  if (!ymOK(from) || !ymOK(to)) return "請選擇開始與結束的年份與月份";
  if (from > to) return "開始月份不能晚於結束月份";
  if (from < RANGE_MIN) return "內政部開放資料最早只到 2012 年 8 月";
  if (to > now) return "結束月份不能晚於本月";
  if (monthsBetween(from, to) > RANGE_MAX_MONTHS) return `期間最長 ${RANGE_MAX_MONTHS} 個月（避免手機下載過多資料）`;
  return null;
}
export function seasonsForRange(from, to, lag = 1) {
  let s = seasonOf(from);
  if (sKey(s) < sKey(MOI_FIRST_SEASON)) s = MOI_FIRST_SEASON;
  let end = seasonOf(to);
  for (let i = 0; i < lag; i++) end = nextSeason(end);
  const out = [];
  while (sKey(s) <= sKey(end)) { out.push(s); s = nextSeason(s); }
  return out;
}

export async function fetchCountyRange(county, { from, to, fetchImpl = (u) => globalThis.fetch(u), today = new Date(), onProgress } = {}) {
  if (!COUNTY_CODE[county]) return { ok: false, reason: "不支援的縣市" };
  const bad = validateRange(from, to, today);
  if (bad) return { ok: false, reason: bad };
  const want = seasonsForRange(from, to);
  const got = [], missing = [];
  const log = { total: 0, special: 0, landOnly: 0, dup: 0, invalid: 0, kept: 0, crossDup: 0, outOfRange: 0 };
  const byId = new Map();
  try {
    for (let i = 0; i < want.length; i++) {
      const s = want[i];
      onProgress?.(`下載 ${seasonLabel(s)}（${i + 1}／${want.length}）`);
      const res = await fetchImpl(moiSeasonUrl(county, s));
      const text = res.ok ? await res.text() : "";
      if (!isMoiCsv(text)) { missing.push(s); continue; }
      const r = parseMoiRecords(text);
      if (!r.ok) return r;
      got.push(s);
      for (const k of ["total", "special", "landOnly", "dup", "invalid"]) log[k] += r.log[k];
      for (const x of r.recs) { if (byId.has(x.id)) log.crossDup++; byId.set(x.id, x); }
    }
  } catch (e) { return { ok: false, reason: "無法連線到內政部實價登錄網站：" + (e?.message || e) }; }
  if (!got.length) return { ok: false, reason: "所選期間的資料內政部尚未發布" };
  const lo = `${from}-01`, hi = lastDay(to);
  const recs = [...byId.values()].filter((x) => { const ok = x.date >= lo && x.date <= hi; if (!ok) log.outOfRange++; return ok; });
  log.kept = recs.length;
  const dataEnd = recs.reduce((m, x) => (x.date > m ? x.date : m), "");
  const stats = statsFromRecords(recs, { county, source: `內政部買賣實價登錄 交易期間 ${from}～${to}（線上取得）` });
  return { ok: true, from, to, seasons: got, missing, log, stats, dataEnd, fetchedAt: new Date().toISOString() };
}
