// 伺服器端行情代理：只轉送官方／FinMind 的公開資料並加上快取，不繞過任何存取限制。
// 來源：
//  - TWSE 臺灣證券交易所「個股日成交資訊」 https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY
//  - TPEx 證券櫃檯買賣中心「上櫃股票個股日成交資訊」 https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingStock
//  - TWSE／TPEx OpenAPI 股票清單
//  - FinMind 免費資料（未帶 token 時有每小時請求上限）
import { parseTwseStockDay, parseTpexTradingStock, parseFinMind, normalizeBars } from "../../src/data/parse";

const UA = "K-Canvas/0.1 (+chart analysis tool)";

export class UpstreamError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

async function getJson(url: string, timeoutMs = 15000): Promise<any> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: ctl.signal });
    if (r.status === 429 || r.status === 403 || r.status === 402) throw new UpstreamError(429, "資料來源暫時限制請求次數，請稍後再試");
    if (!r.ok) throw new UpstreamError(502, `資料來源回應 ${r.status}`);
    const txt = await r.text();
    try {
      return JSON.parse(txt);
    } catch {
      throw new UpstreamError(502, "資料來源回傳的不是 JSON（可能暫時無法使用或被限制）");
    }
  } catch (e) {
    if (e instanceof UpstreamError) throw e;
    throw new UpstreamError(504, "連線資料來源逾時或失敗");
  } finally {
    clearTimeout(t);
  }
}

const ym = (month: string) => month.replace(/-/g, "").slice(0, 6);

/** 一個月的上市日K */
export async function twseMonth(code: string, month: string) {
  const d = ym(month) + "01";
  const j = await getJson(`https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY?date=${d}&stockNo=${encodeURIComponent(code)}&response=json`);
  if (j?.stat && j.stat !== "OK") {
    // 例如「很抱歉，沒有符合條件的資料!」：該月無資料或代號不是上市股票
    return { bars: [], skipped: [], empty: String(j.stat) };
  }
  return { ...parseTwseStockDay(j), empty: "" };
}

/** 一個月的上櫃日K */
export async function tpexMonth(code: string, month: string) {
  const d = `${month.slice(0, 4)}/${month.slice(5, 7)}/01`;
  const j = await getJson(`https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingStock?code=${encodeURIComponent(code)}&date=${d}&response=json`);
  const r = parseTpexTradingStock(j);
  return { ...r, empty: r.bars.length ? "" : String(j?.stat ?? "無資料") };
}

export async function finmindRange(code: string, from: string, to: string, token?: string) {
  const u = new URL("https://api.finmindtrade.com/api/v4/data");
  u.searchParams.set("dataset", "TaiwanStockPrice");
  u.searchParams.set("data_id", code);
  u.searchParams.set("start_date", from);
  u.searchParams.set("end_date", to);
  const j = await getJson(u.toString() + (token ? `&token=${encodeURIComponent(token)}` : ""), 25000);
  if (j?.status && j.status !== 200) throw new UpstreamError(j.status === 402 ? 429 : 502, `FinMind：${j.msg ?? "無法取得資料"}`);
  const r = parseFinMind(j);
  return { bars: normalizeBars(r.bars), skipped: r.skipped };
}

export interface ListItem {
  market: "TWSE" | "TPEX";
  code: string;
  name: string;
  close?: number;
  date?: string;
}

/** 上市＋上櫃股票清單（含最新收盤價，作為搜尋用） */
export async function stockList(): Promise<{ items: ListItem[]; errors: string[] }> {
  const errors: string[] = [];
  const items: ListItem[] = [];
  const [a, b] = await Promise.allSettled([
    getJson("https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL", 25000),
    getJson("https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes", 25000),
  ]);
  if (a.status === "fulfilled" && Array.isArray(a.value)) {
    for (const r of a.value) if (r.Code && r.Name && isStockCode(String(r.Code).trim())) items.push({ market: "TWSE", code: String(r.Code).trim(), name: String(r.Name).trim() });
  } else errors.push("上市清單暫時無法取得");
  if (b.status === "fulfilled" && Array.isArray(b.value)) {
    for (const r of b.value) {
      const code = String(r.SecuritiesCompanyCode ?? "").trim();
      if (code && r.CompanyName && isStockCode(code)) items.push({ market: "TPEX", code, name: String(r.CompanyName).trim() });
    }
  } else errors.push("上櫃清單暫時無法取得");
  return { items, errors };
}

const ok = (body: unknown, maxAge: number) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `public, max-age=60, s-maxage=${maxAge}, stale-while-revalidate=${maxAge}` },
  });
const fail = (status: number, msg: string) =>
  new Response(JSON.stringify({ error: msg }), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

const CODE = /^[0-9A-Z]{4,6}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function thisMonthTaipei() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
}

/** GET /api/bars?source=twse|tpex&code=2330&month=2026-12  或  ?source=finmind&code=2330&from=…&to=… */
/** 只保留股票與 ETF（排除權證等 6 碼數字代號） */
export const isStockCode = (c: string) => /^\d{4}$/.test(c) || /^00\d{2,4}[A-Z]?$/.test(c);

export async function handleBars(req: Request, env: Record<string, string | undefined>): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const source = q.get("source") ?? "";
  const code = (q.get("code") ?? "").toUpperCase();
  if (!CODE.test(code)) return fail(400, "股票代號格式不正確");
  try {
    if (source === "twse" || source === "tpex") {
      const month = q.get("month") ?? "";
      if (!/^\d{4}-\d{2}$/.test(month)) return fail(400, "月份格式不正確");
      const r = source === "twse" ? await twseMonth(code, month) : await tpexMonth(code, month);
      const past = month < thisMonthTaipei();
      return ok(r, past ? 86400 * 7 : 900);
    }
    if (source === "finmind") {
      const from = q.get("from") ?? "", to = q.get("to") ?? "";
      if (!DATE.test(from) || !DATE.test(to)) return fail(400, "日期格式不正確");
      const r = await finmindRange(code, from, to, env.FINMIND_TOKEN);
      return ok(r, 900);
    }
    return fail(400, "不支援的資料來源");
  } catch (e) {
    if (e instanceof UpstreamError) return fail(e.status, e.message);
    return fail(500, "伺服器錯誤");
  }
}

export async function handleStocks(): Promise<Response> {
  try {
    const r = await stockList();
    if (!r.items.length) return fail(502, r.errors.join("、") || "清單暫時無法取得");
    return ok(r, 43200);
  } catch {
    return fail(502, "清單暫時無法取得");
  }
}
