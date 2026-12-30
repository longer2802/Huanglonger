// 股票清單與搜尋。清單從 TWSE／TPEx OpenAPI 取得；取不到時只用內建的常用代號（只有代號與名稱，沒有任何價格）。
import type { StockInfo } from "./types";
import { kvGet, kvSet } from "../store/db";

export const POPULAR: StockInfo[] = [
  { market: "TWSE", code: "2330", name: "台積電" },
  { market: "TWSE", code: "2317", name: "鴻海" },
  { market: "TWSE", code: "2454", name: "聯發科" },
  { market: "TWSE", code: "2891", name: "中信金" },
  { market: "TWSE", code: "2884", name: "玉山金" },
  { market: "TWSE", code: "2882", name: "國泰金" },
  { market: "TWSE", code: "2885", name: "元大金" },
  { market: "TWSE", code: "2881", name: "富邦金" },
  { market: "TWSE", code: "0050", name: "元大台灣50", type: "etf" },
  { market: "TWSE", code: "0056", name: "元大高股息", type: "etf" },
  { market: "TWSE", code: "00878", name: "國泰永續高股息", type: "etf" },
  { market: "TPEX", code: "6488", name: "環球晶" },
  { market: "TPEX", code: "5347", name: "世界" },
  { market: "TPEX", code: "8069", name: "元太" },
];

let cache: StockInfo[] | null = null;
let listNote = "";

const etfType = (code: string): StockInfo["type"] => (/^00/.test(code) ? "etf" : /^\d{4}$/.test(code) ? "stock" : "other");

export async function loadStockList(): Promise<{ list: StockInfo[]; note: string }> {
  if (cache) return { list: cache, note: listNote };
  const saved = await kvGet<{ at: number; list: StockInfo[] } | null>("stockList", null);
  if (saved && Date.now() - saved.at < 86400000 && saved.list.length > 100) {
    cache = saved.list;
    return { list: cache, note: "" };
  }
  try {
    const r = await fetch("/api/stocks");
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? "清單無法取得");
    const list: StockInfo[] = j.items.map((x: any) => ({ market: x.market, code: x.code, name: x.name, type: etfType(x.code) }));
    cache = list;
    listNote = j.errors?.length ? j.errors.join("、") : "";
    await kvSet("stockList", { at: Date.now(), list });
  } catch (e) {
    cache = saved?.list?.length ? saved.list : POPULAR;
    listNote = saved?.list?.length ? "使用先前下載的股票清單" : "股票清單暫時無法取得，只能搜尋常用代號或直接輸入代號";
  }
  return { list: cache, note: listNote };
}

export function searchStocks(list: StockInfo[], q: string, limit = 30): StockInfo[] {
  const s = q.trim().toUpperCase();
  if (!s) return [];
  const exact: StockInfo[] = [], start: StockInfo[] = [], has: StockInfo[] = [];
  for (const x of list) {
    if (x.code === s || x.name === q.trim()) exact.push(x);
    else if (x.code.startsWith(s) || x.name.startsWith(q.trim())) start.push(x);
    else if (x.name.includes(q.trim())) has.push(x);
  }
  return [...exact, ...start, ...has].slice(0, limit);
}
