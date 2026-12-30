// 載入股票行情、切換週期、開啟／建立分析圖
import type { StockInfo, Timeframe } from "../data/types";
import { aggregate, addMonths, taipeiToday } from "../data/aggregate";
import { loadDaily } from "../data/providers";
import { get, set, toast, type Range } from "../store/app";
import { db, kvGet, kvSet, type AnalysisDoc } from "../store/db";
import { DEFAULT_LAYERS } from "../draw/types";
import { DEFAULT_INDICATORS } from "../indicators/registry";
import { flushSave, docFromState } from "./persist";
import { checkAlerts } from "./alerts";

let ctl: AbortController | null = null;

export function rangeFrom(range: Range, to: string, custom?: string): string {
  switch (range) {
    case "1M": return addMonths(to, -1);
    case "3M": return addMonths(to, -3);
    case "6M": return addMonths(to, -6);
    case "1Y": return addMonths(to, -12);
    case "3Y": return addMonths(to, -36);
    case "5Y": return addMonths(to, -60);
    case "custom": return custom || addMonths(to, -12);
  }
}

/** 指標暖機用的額外歷史（月） */
const warmup = (tf: Timeframe) => (tf === "D" ? 3 : tf === "W" ? 12 : 24);

export async function openStock(stock: StockInfo, opts: { tf?: Timeframe; range?: Range; keepDoc?: boolean } = {}) {
  await flushSave();
  const st = get();
  const tf = opts.tf ?? st.tf;
  const range = opts.range ?? st.range;
  ctl?.abort();
  ctl = new AbortController();
  const to = range === "custom" && st.customTo ? st.customTo : taipeiToday();
  const from = addMonths(rangeFrom(range, to, st.customFrom), -warmup(tf));
  set({ stock, tf, range, loading: "下載行情中…", error: "", replay: null, selected: [] });
  rememberRecent(stock);
  try {
    const r = await loadDaily(stock, from, to, st.settings.source, ctl.signal, (d, t) => set({ loading: `下載行情中… ${d}/${t} 個月` }));
    if (!r.bars.length) {
      set({ loading: "", error: `查不到 ${stock.code} ${stock.name} 的行情。${r.notes.slice(0, 2).join("；")}`, daily: [], bars: [], meta: null });
      return;
    }
    const { bars: _b, ...meta } = r;
    set({ daily: r.bars, bars: aggregate(r.bars, tf), meta, loading: "" });
    if (!opts.keepDoc) await openWorkingDoc(stock, tf);
    if (r.notes.length) toast(r.notes[0] + (r.notes.length > 1 ? ` 等 ${r.notes.length} 則說明` : ""), "info");
    checkAlerts(stock, r.bars).catch(() => {});
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
    set({ loading: "", error: (e as Error).message || "行情載入失敗" });
  }
}

export async function switchTf(tf: Timeframe) {
  const st = get();
  if (!st.stock) return set({ tf });
  await flushSave();
  set({ tf, bars: aggregate(st.daily, tf), selected: [], replay: null });
  await openWorkingDoc(st.stock, tf);
}

/** 每檔股票＋週期有一份「目前的分析圖」（最近編輯的那一份） */
async function openWorkingDoc(stock: StockInfo, tf: Timeframe) {
  let doc: AnalysisDoc | undefined;
  try {
    const list = await db.analyses.where("[market+code]").equals([stock.market, stock.code]).toArray();
    doc = list.filter((d) => d.tf === tf && !d.deletedAt).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  } catch {}
  if (doc) loadDoc(doc);
  else newDoc(stock, tf);
}

export function loadDoc(d: AnalysisDoc) {
  set({
    docId: d.id, title: d.title, drawings: d.drawings ?? [], layers: mergeLayers(d.layers), indicators: d.indicators?.length ? d.indicators : DEFAULT_INDICATORS(),
    note: d.note ?? "", pattern: d.pattern ?? "", direction: d.direction ?? "", watchPrice: d.watchPrice, targetPrice: d.targetPrice, stopPrice: d.stopPrice, horizon: d.horizon, tags: d.tags ?? [],
    past: [], future: [], selected: [], saveState: "saved", chartType: (d.chartType as any) ?? get().chartType,
  });
}

function mergeLayers(ls?: AnalysisDoc["layers"]) {
  const out = DEFAULT_LAYERS.map((l) => ({ ...l, ...(ls?.find((x) => x.id === l.id) ?? {}) }));
  for (const l of ls ?? []) if (!out.some((x) => x.id === l.id)) out.push(l);
  return out;
}

export function newDoc(stock: StockInfo, tf: Timeframe) {
  const st = get();
  set({
    docId: null, title: `${stock.code} ${stock.name}・${tf === "D" ? "日K" : tf === "W" ? "週K" : "月K"}分析`, drawings: [], layers: DEFAULT_LAYERS.map((l) => ({ ...l })),
    indicators: st.indicators.length ? st.indicators : DEFAULT_INDICATORS(), note: "", pattern: "", direction: "", watchPrice: undefined, targetPrice: undefined, stopPrice: undefined, horizon: undefined, tags: [],
    past: [], future: [], selected: [], saveState: "idle",
  });
}

async function rememberRecent(s: StockInfo) {
  const r = await kvGet<StockInfo[]>("recent", []);
  await kvSet("recent", [s, ...r.filter((x) => x.code !== s.code)].slice(0, 12));
  await kvSet("lastStock", s);
}

export async function reloadCurrent() {
  const st = get();
  if (st.stock) await openStock(st.stock, { keepDoc: true });
}

export { docFromState };
