// 區域行情：行政區清單、資料來源抽象介面、官方實價登錄 CSV 匯入與統計（瀏覽器端，不上傳）
const D = `臺北市|中正區 大同區 中山區 松山區 大安區 萬華區 信義區 士林區 北投區 內湖區 南港區 文山區
新北市|板橋區 三重區 中和區 永和區 新莊區 新店區 樹林區 鶯歌區 三峽區 淡水區 汐止區 瑞芳區 土城區 蘆洲區 五股區 泰山區 林口區 深坑區 石碇區 坪林區 三芝區 石門區 八里區 平溪區 雙溪區 貢寮區 金山區 萬里區 烏來區
桃園市|桃園區 中壢區 大溪區 楊梅區 蘆竹區 大園區 龜山區 八德區 龍潭區 平鎮區 新屋區 觀音區 復興區
臺中市|中區 東區 南區 西區 北區 北屯區 西屯區 南屯區 太平區 大里區 霧峰區 烏日區 豐原區 后里區 石岡區 東勢區 和平區 新社區 潭子區 大雅區 神岡區 大肚區 沙鹿區 龍井區 梧棲區 清水區 大甲區 外埔區 大安區
臺南市|中西區 東區 南區 北區 安平區 安南區 永康區 歸仁區 新化區 左鎮區 玉井區 楠西區 南化區 仁德區 關廟區 龍崎區 官田區 麻豆區 佳里區 西港區 七股區 將軍區 學甲區 北門區 新營區 後壁區 白河區 東山區 六甲區 下營區 柳營區 鹽水區 善化區 大內區 山上區 新市區 安定區
高雄市|新興區 前金區 苓雅區 鹽埕區 鼓山區 旗津區 前鎮區 三民區 楠梓區 小港區 左營區 仁武區 大社區 岡山區 路竹區 阿蓮區 田寮區 燕巢區 橋頭區 梓官區 彌陀區 永安區 湖內區 鳳山區 大寮區 林園區 鳥松區 大樹區 旗山區 美濃區 六龜區 內門區 杉林區 甲仙區 桃源區 那瑪夏區 茂林區 茄萣區
基隆市|仁愛區 信義區 中正區 中山區 安樂區 暖暖區 七堵區
新竹市|東區 北區 香山區
嘉義市|東區 西區
新竹縣|竹北市 竹東鎮 新埔鎮 關西鎮 湖口鄉 新豐鄉 芎林鄉 橫山鄉 北埔鄉 寶山鄉 峨眉鄉 尖石鄉 五峰鄉
苗栗縣|苗栗市 頭份市 竹南鎮 後龍鎮 通霄鎮 苑裡鎮 卓蘭鎮 造橋鄉 西湖鄉 頭屋鄉 公館鄉 銅鑼鄉 三義鄉 大湖鄉 獅潭鄉 三灣鄉 南庄鄉 泰安鄉
彰化縣|彰化市 員林市 和美鎮 鹿港鎮 溪湖鎮 二林鎮 田中鎮 北斗鎮 花壇鄉 芬園鄉 大村鄉 永靖鄉 伸港鄉 線西鄉 福興鄉 秀水鄉 埔心鄉 埔鹽鄉 大城鄉 芳苑鄉 竹塘鄉 社頭鄉 二水鄉 田尾鄉 埤頭鄉 溪州鄉
南投縣|南投市 埔里鎮 草屯鎮 竹山鎮 集集鎮 名間鄉 鹿谷鄉 中寮鄉 魚池鄉 國姓鄉 水里鄉 信義鄉 仁愛鄉
雲林縣|斗六市 斗南鎮 虎尾鎮 西螺鎮 土庫鎮 北港鎮 古坑鄉 大埤鄉 莿桐鄉 林內鄉 二崙鄉 崙背鄉 麥寮鄉 東勢鄉 褒忠鄉 臺西鄉 元長鄉 四湖鄉 口湖鄉 水林鄉
嘉義縣|太保市 朴子市 布袋鎮 大林鎮 民雄鄉 溪口鄉 新港鄉 六腳鄉 東石鄉 義竹鄉 鹿草鄉 水上鄉 中埔鄉 竹崎鄉 梅山鄉 番路鄉 大埔鄉 阿里山鄉
屏東縣|屏東市 潮州鎮 東港鎮 恆春鎮 萬丹鄉 長治鄉 麟洛鄉 九如鄉 里港鄉 鹽埔鄉 高樹鄉 萬巒鄉 內埔鄉 竹田鄉 新埤鄉 枋寮鄉 新園鄉 崁頂鄉 林邊鄉 南州鄉 佳冬鄉 琉球鄉 車城鄉 滿州鄉 枋山鄉 三地門鄉 霧臺鄉 瑪家鄉 泰武鄉 來義鄉 春日鄉 獅子鄉 牡丹鄉
宜蘭縣|宜蘭市 羅東鎮 蘇澳鎮 頭城鎮 礁溪鄉 壯圍鄉 員山鄉 冬山鄉 五結鄉 三星鄉 大同鄉 南澳鄉
花蓮縣|花蓮市 鳳林鎮 玉里鎮 新城鄉 吉安鄉 壽豐鄉 光復鄉 豐濱鄉 瑞穗鄉 富里鄉 秀林鄉 萬榮鄉 卓溪鄉
臺東縣|臺東市 成功鎮 關山鎮 卑南鄉 大武鄉 太麻里鄉 東河鄉 長濱鄉 鹿野鄉 池上鄉 綠島鄉 延平鄉 海端鄉 達仁鄉 金峰鄉 蘭嶼鄉
澎湖縣|馬公市 湖西鄉 白沙鄉 西嶼鄉 望安鄉 七美鄉
金門縣|金城鎮 金湖鎮 金沙鎮 金寧鎮 烈嶼鄉 烏坵鄉
連江縣|南竿鄉 北竿鄉 莒光鄉 東引鄉`;

export const COUNTIES = Object.fromEntries(D.split("\n").map((l) => { const [c, d] = l.split("|"); return [c, d.split(" ")]; }));
export const TYPES = ["透天厝", "電梯大樓", "華廈", "公寓", "獨立套房", "分租套房", "雅房", "整層住家", "店面"];
export const normName = (s) => String(s || "").trim().replace(/台/g, "臺");

// 資料來源登錄表（抽象介面）。status: connected / manual / not_connected
export const SOURCES = [
  { id: "moi_sales", name: "內政部不動產成交案件實際資訊（買賣）", url: "https://plvr.land.moi.gov.tw/DownloadOpenData", kind: "official", status: "connected", note: "官方沒有即時查詢 API，但每季（及每 10 日）發布開放資料檔，且允許瀏覽器直接下載。本版可一鍵抓取所選縣市最近 4 季的買賣資料，合併去重後在瀏覽器內統計交易日期近 12 個月；也可匯入自行下載的 CSV。" },
  { id: "moi_rent", name: "內政部租賃實價登錄", url: "https://plvr.land.moi.gov.tw/DownloadOpenData", kind: "official", status: "manual", note: "同上下載頁之租賃資料（檔名通常以 _c 結尾），可匯入 CSV。" },
  { id: "data_gov", name: "政府資料開放平臺", url: "https://data.gov.tw/", kind: "official", status: "not_connected", note: "尚未串接；可查詢住宅及租金相關資料集。" },
  { id: "pip", name: "內政部不動產資訊平台", url: "https://pip.moi.gov.tw/", kind: "official", status: "not_connected", note: "尚未串接；提供房價、租金指數等統計。" },
  { id: "moi_rent_gis", name: "內政部租金統計地圖", url: "https://moisagis.moi.gov.tw/rent/", kind: "official", status: "not_connected", note: "尚未串接；請自行查詢後以「手動輸入」登錄。" },
  { id: "rent591", name: "591 租屋行情", url: "https://rent.591.com.tw/market/region", kind: "licensed", status: "not_connected", note: "未取得授權，不自動抓取。僅提供外部連結；591 為刊登租金，不等於實際成交租金。" },
];

// 未來取得授權後，於此新增 provider：{ id, fetchSales(q), fetchRent(q) }，回傳 MarketStat 物件
export const providers = {};
export async function queryMarket(sourceId, q) {
  const pv = providers[sourceId];
  if (!pv) return { ok: false, reason: "此資料來源尚未串接或尚未取得授權" };
  try { return { ok: true, data: await pv.fetch(q) }; } catch (e) { return { ok: false, reason: "資料來源無回應：" + (e?.message || e) }; }
}

export const MIN_SAMPLES = 10;

export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

// 民國年月日 (1130512) → 2024-05-12
export function rocDate(s) {
  const v = String(s || "").trim();
  if (!/^\d{6,7}$/.test(v)) return null;
  const y = +v.slice(0, v.length - 4) + 1911, m = v.slice(-4, -2), d = v.slice(-2);
  return `${y}-${m}-${d}`;
}

export function typeOf(buildType) {
  const b = String(buildType || "");
  if (b.includes("住宅大樓")) return "電梯大樓";
  if (b.includes("華廈")) return "華廈";
  if (b.includes("公寓")) return "公寓";
  if (b.includes("透天")) return "透天厝";
  if (b.includes("套房")) return "獨立套房";
  if (b.includes("店面")) return "店面";
  return "其他";
}

export const RESIDENTIAL = ["電梯大樓", "華廈", "公寓", "透天厝", "獨立套房"];

// 解析官方實價登錄 CSV（第一列中文欄名、第二列英文欄名）→ 清洗後的交易紀錄
export function parseMoiRecords(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) return { ok: false, reason: "檔案沒有資料" };
  const h = rows[0].map((x) => x.trim());
  const ix = (name) => h.indexOf(name);
  const isRent = ix("租賃年月日") >= 0;
  const need = isRent ? ["鄉鎮市區", "租賃年月日", "總額元"] : ["鄉鎮市區", "交易年月日", "總價元"];
  const miss = need.filter((n) => ix(n) < 0);
  if (miss.length) return { ok: false, reason: "不是官方實價登錄格式，缺少欄位：" + miss.join("、") };
  const I = {
    dist: ix("鄉鎮市區"), target: ix("交易標的"), date: ix(isRent ? "租賃年月日" : "交易年月日"), total: ix(isRent ? "總額元" : "總價元"),
    unit: ix("單價元平方公尺"), btype: ix("建物型態"), area: ix("建物總面積平方公尺") >= 0 ? ix("建物總面積平方公尺") : ix("建物移轉總面積平方公尺"),
    parkP: ix("車位總價元") >= 0 ? ix("車位總價元") : ix("車位總額元"), parkA: ix("車位移轉總面積平方公尺") >= 0 ? ix("車位移轉總面積平方公尺") : ix("車位面積平方公尺"),
    note: ix("備註"), serial: ix("編號"),
  };
  const seen = new Set();
  const log = { total: 0, header2: 0, dup: 0, special: 0, landOnly: 0, invalid: 0, kept: 0 };
  const recs = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (r === 1 && /^[A-Za-z ]+$/.test(String(row[I.dist] || "").trim())) { log.header2++; continue; }
    log.total++;
    const key = I.serial >= 0 && row[I.serial] ? row[I.serial] : row.join("|");
    if (seen.has(key)) { log.dup++; continue; }
    seen.add(key);
    const target = I.target >= 0 ? row[I.target] || "" : "";
    if (!isRent && target && !target.includes("建物")) { log.landOnly++; continue; }
    const note = I.note >= 0 ? String(row[I.note] || "").trim() : "";
    if (note && /親友|員工|特殊關係|瑕疵|急買|急賣|債權|債務|法拍|關係人|政府機關|身分/.test(note)) { log.special++; continue; }
    const total = +String(row[I.total]).replace(/,/g, "");
    const area = I.area >= 0 ? +row[I.area] : NaN;
    const parkP = I.parkP >= 0 ? +row[I.parkP] || 0 : 0, parkA = I.parkA >= 0 ? +row[I.parkA] || 0 : 0;
    const date = rocDate(row[I.date]);
    if (!(total > 0) || !date) { log.invalid++; continue; }
    let unitPing = null;
    if (area > 0) {
      const netA = area - parkA, netP = total - parkP;
      if (netA > 0 && netP > 0) unitPing = netP / (netA / 3.305785);
    }
    if (unitPing === null && I.unit >= 0 && +row[I.unit] > 0) unitPing = +row[I.unit] * 3.305785;
    recs.push({ id: key, district: normName(row[I.dist]), date, total, unitPing, type: typeOf(I.btype >= 0 ? row[I.btype] : ""), ping: area > 0 ? (area - parkA) / 3.305785 : null });
    log.kept++;
  }
  return { ok: true, isRent, log, recs };
}

// 依「行政區 × 房型」統計 P25／中位數／P75；另有「全部」與「住宅」（大樓、華廈、公寓、透天、套房）合計。
// recentMonths：只採用最近 N 個月內的交易日期（排除延遲登記的舊交易）。
export function statsFromRecords(recs0, { county = "", isRent = false, source, recentMonths = 0 } = {}) {
  let recs = recs0;
  if (recentMonths > 0 && recs.length) {
    const max = recs.reduce((m, x) => (x.date > m ? x.date : m), "");
    const d = new Date(max); d.setMonth(d.getMonth() - recentMonths);
    const min = d.toISOString().slice(0, 10);
    recs = recs.filter((x) => x.date >= min);
  }
  const groups = {};
  for (const x of recs) {
    const keys = [`${x.district}|${x.type}`, `${x.district}|全部`];
    if (RESIDENTIAL.includes(x.type)) keys.push(`${x.district}|住宅`);
    for (const k of keys) (groups[k] = groups[k] || []).push(x);
  }
  return Object.entries(groups).map(([k, list]) => {
    const [district, type] = k.split("|");
    const totals = list.map((x) => x.total).sort((a, b) => a - b);
    const units = list.map((x) => x.unitPing).filter((v) => v > 0).sort((a, b) => a - b);
    const dates = list.map((x) => x.date).sort();
    // 同一天、同總價、同坪數的多筆成交（常見於建商一次賣出多戶），可能拉動中位數
    const same = {};
    for (const x of list) { const key = `${x.date}|${x.total}|${Math.round((x.ping || 0) * 10)}`; same[key] = (same[key] || 0) + 1; }
    const batch = Object.values(same).filter((n) => n > 1);
    return {
      kind: isRent ? "rent" : "sales", county: normName(county), district, type, samples: list.length,
      totalP25: quantile(totals, 0.25), totalP50: quantile(totals, 0.5), totalP75: quantile(totals, 0.75),
      unitP25: quantile(units, 0.25), unitP50: quantile(units, 0.5), unitP75: quantile(units, 0.75),
      periodStart: dates[0], periodEnd: dates[dates.length - 1], batchRecs: batch.reduce((a, n) => a + n, 0), batchGroups: batch.length, insufficient: list.length < MIN_SAMPLES,
      source: source || (isRent ? "內政部租賃實價登錄（使用者匯入）" : "內政部買賣實價登錄（使用者匯入）"), sourceType: "official",
    };
  }).sort((a, b) => a.district.localeCompare(b.district, "zh-Hant") || a.type.localeCompare(b.type, "zh-Hant"));
}

// 匯入使用者下載的官方 CSV
export function importMoiCSV(text, county = "") {
  const r = parseMoiRecords(text);
  if (!r.ok) return r;
  return { ok: true, isRent: r.isRent, log: r.log, stats: statsFromRecords(r.recs, { county, isRent: r.isRent }), records: r.recs.length };
}

// ---------- 內政部開放資料：瀏覽器直接下載（官方伺服器允許跨網域讀取，免金鑰、免費） ----------
export const MOI_BASE = "https://plvr.land.moi.gov.tw";
export const COUNTY_CODE = { 臺北市: "a", 臺中市: "b", 基隆市: "c", 臺南市: "d", 高雄市: "e", 新北市: "f", 宜蘭縣: "g", 桃園市: "h", 嘉義市: "i", 新竹縣: "j", 苗栗縣: "k", 南投縣: "m", 彰化縣: "n", 新竹市: "o", 雲林縣: "p", 嘉義縣: "q", 屏東縣: "t", 花蓮縣: "u", 臺東縣: "v", 金門縣: "w", 澎湖縣: "x", 連江縣: "z" };

// 由今天往回列出可能已發布的季別（民國年 + S1～S4），新到舊
export function seasonCandidates(today = new Date(), n = 4) {
  let y = today.getFullYear() - 1911, q = Math.floor(today.getMonth() / 3) + 1;
  const out = [];
  for (let i = 0; i < n; i++) { out.push(`${y}S${q}`); q--; if (q === 0) { q = 4; y--; } }
  return out;
}
export const seasonLabel = (s) => { const m = /^(\d+)S(\d)$/.exec(s || ""); return m ? `民國 ${m[1]} 年第 ${m[2]} 季` : s; };
export const moiSeasonUrl = (county, season, kind = "a") => `${MOI_BASE}/DownloadSeason?season=${season}&fileName=${COUNTY_CODE[county]}_lvr_land_${kind}.csv`;

export const prevSeason = (s) => { const m = /^(\d+)S(\d)$/.exec(s); const y = +m[1], q = +m[2]; return q === 1 ? `${y - 1}S4` : `${y}S${q - 1}`; };
const isMoiCsv = (text) => text.replace(/^\uFEFF/, "").startsWith("鄉鎮市區"); // 尚未發布的季別會回傳 HTML 訊息頁

// 下載某縣市「最近 N 季（預設 4 季）已發布」的買賣資料，合併去重後統計交易日期近 12 個月。fetchImpl 可注入以便測試。
export async function fetchLatestCounty(county, { fetchImpl = (u) => globalThis.fetch(u), today = new Date(), tries = 4, seasons: want = 4, onProgress } = {}) {
  if (!COUNTY_CODE[county]) return { ok: false, reason: "不支援的縣市" };
  const get = async (season) => {
    const res = await fetchImpl(moiSeasonUrl(county, season));
    if (!res.ok) return null;
    const text = await res.text();
    return isMoiCsv(text) ? text : null;
  };
  let latest = null, texts = [];
  try {
    for (const season of seasonCandidates(today, tries)) {
      onProgress?.(`尋找最新季別：${seasonLabel(season)}`);
      const t = await get(season);
      if (t) { latest = season; texts.push([season, t]); break; }
    }
    if (!latest) return { ok: false, reason: "找不到已發布的季別資料，請稍後再試或改用 CSV 匯入" };
    let s = latest;
    for (let i = 1; i < want; i++) {
      s = prevSeason(s);
      onProgress?.(`下載 ${seasonLabel(s)}（${i + 1}／${want}）`);
      const t = await get(s);
      if (t) texts.push([s, t]);
    }
  } catch (e) { return { ok: false, reason: "無法連線到內政部實價登錄網站：" + (e?.message || e) }; }
  const log = { total: 0, special: 0, landOnly: 0, dup: 0, invalid: 0, kept: 0, crossDup: 0 };
  const byId = new Map();
  for (const [, t] of texts) {
    const r = parseMoiRecords(t);
    if (!r.ok) return r;
    for (const k of ["total", "special", "landOnly", "dup", "invalid"]) log[k] += r.log[k];
    for (const x of r.recs) { if (byId.has(x.id)) log.crossDup++; byId.set(x.id, x); }
  }
  const recs = [...byId.values()];
  log.kept = recs.length;
  const seasons = texts.map((x) => x[0]).sort();
  const label = seasons.length > 1 ? `${seasonLabel(seasons[0])}～${seasonLabel(seasons[seasons.length - 1])}（${seasons.length} 季）` : seasonLabel(seasons[0]);
  const stats = statsFromRecords(recs, { county, source: `內政部買賣實價登錄 ${label}（線上取得）`, recentMonths: 12 });
  return { ok: true, season: latest, seasons, log, stats, fetchedAt: new Date().toISOString() };
}
