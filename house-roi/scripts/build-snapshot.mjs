import fs from "fs";
import { parseMoiRecords, statsFromRecords, COUNTY_CODE } from "../src/hr/market.js";
// 用法：node scripts/build-snapshot.mjs <資料夾>；資料夾內 114S4/ 115S1/ 115S2/ 115S3/ 各放內政部季資料 *_lvr_land_a.csv
// 下載：https://plvr.land.moi.gov.tw/DownloadSeason?season=115S3&fileName=a_lvr_land_a.csv（a～z 為縣市代碼）
const S = process.argv[2];
const seasons = ["114S4","115S1","115S2","115S3"];
const lines = [];
for (const [county, code] of Object.entries(COUNTY_CODE)) {
  let recs = [];
  for (const s of seasons) {
    const t = fs.readFileSync(`${S}/moi/${s}/${code}_lvr_land_a.csv`, "utf8");
    const r = parseMoiRecords(t); if (!r.ok) throw new Error(county+s+r.reason);
    recs = recs.concat(r.recs);
  }
  // dedupe by serial across seasons
  const m = new Map(); for (const x of recs) m.set(x.id, x); recs = [...m.values()];
  const st = statsFromRecords(recs, { county, recentMonths: 12 }).filter(x => x.type === "住宅" && x.unitP50 > 0);
  for (const x of st) lines.push([county, x.district, Math.round(x.unitP25/100), Math.round(x.unitP50/100), Math.round(x.unitP75/100), x.samples, Math.round(x.totalP50/10000), x.batchRecs, x.batchGroups].join(","));
}
const out = `// 內建行情快照：內政部不動產買賣實價登錄開放資料（民國 114 年第 4 季～115 年第 3 季，登記日期 114/9/11～115/9/10）
// 住宅類（電梯大樓、華廈、公寓、透天厝、獨立套房），排除特殊交易、純土地與車位價格；統計交易日期近 12 個月（與 App 內「更新最近 4 季官方資料」相同算法）。
// 欄位：縣市,行政區,單價P25,單價中位數,單價P75（每坪，單位百元）,樣本數,總價中位數（萬元）,同日同價筆數,組數
export const SNAPSHOT_PERIOD = "114S4～115S3 共 4 季合併，交易日期近 12 個月（約 2025-09～2026-09）";
export const SNAPSHOT_SEASON = "115S3";
const RAW = \`${lines.join("\n")}\`;
export const SNAPSHOT = RAW.split("\\n").map((l) => {
  const [county, district, p25, p50, p75, n, tp, br, bg] = l.split(",");
  return { county, district, unitP25: p25 * 100, unitP50: p50 * 100, unitP75: p75 * 100, samples: +n, totalP50: tp * 10000, batchRecs: +br || 0, batchGroups: +bg || 0 };
});
`;
fs.writeFileSync(new URL("../src/hr/marketData.js", import.meta.url), out);
console.log(lines.length, out.length);
console.log(lines.filter(l=>l.startsWith("臺北市")).slice(0,12).join("\n"));
