// 自動儲存（編輯後約 1 秒）、手動儲存、版本、圖庫操作
import { db, uid, type AnalysisDoc, type VersionDoc } from "../store/db";
import { get, set, toast, useApp } from "../store/app";
import { chartRef } from "../chart/ChartView";

let timer: ReturnType<typeof setTimeout> | null = null;
let pending = false;
let lastDirty = 0;

export function docFromState(): AnalysisDoc | null {
  const s = get();
  if (!s.stock || !s.bars.length) return null;
  const last = s.bars[s.bars.length - 1];
  const view = chartRef.current?.chart.timeScale().getVisibleLogicalRange();
  return {
    id: s.docId ?? uid(), market: s.stock.market, code: s.stock.code, name: s.stock.name, tf: s.tf, title: s.title || `${s.stock.code} ${s.stock.name}`,
    createdAt: Date.now(), updatedAt: Date.now(), cutoffDate: last.time, cutoffPrice: last.close,
    view: view ? { from: view.from as number, to: view.to as number } : undefined,
    indicators: s.indicators, drawings: s.drawings, layers: s.layers, note: s.note, pattern: s.pattern, direction: s.direction,
    watchPrice: s.watchPrice, targetPrice: s.targetPrice, stopPrice: s.stopPrice, horizon: s.horizon, tags: s.tags, fav: false, chartType: s.chartType,
  };
}

export async function saveNow(opts: { thumb?: boolean } = {}): Promise<boolean> {
  if (timer) { clearTimeout(timer); timer = null; }
  pending = false;
  const s = get();
  if (s.replay?.on) return false; // 回放練習中不覆蓋分析圖
  const d = docFromState();
  if (!d) return false;
  set({ saveState: "saving" });
  try {
    const old = s.docId ? await db.analyses.get(s.docId) : undefined;
    if (old) {
      d.createdAt = old.createdAt;
      d.fav = old.fav;
      d.thumb = old.thumb;
      d.cutoffDate = s.replay ? old.cutoffDate : d.cutoffDate;
    }
    if (opts.thumb || !d.thumb) {
      try { d.thumb = chartRef.current?.snapshot(360); } catch {}
    }
    await db.analyses.put(d);
    // 寫入後再讀一次，確認真的存進去了
    const check = await db.analyses.get(d.id);
    if (!check || check.updatedAt !== d.updatedAt) throw new Error("寫入後讀取不到資料");
    set({ docId: d.id, saveState: "saved", saveError: "" });
    return true;
  } catch (e) {
    const msg = (e as Error)?.name === "QuotaExceededError" ? "裝置儲存空間不足" : (e as Error)?.message || "未知錯誤";
    set({ saveState: "error", saveError: msg });
    toast(`儲存失敗：${msg}。資料仍在畫面上，請匯出 JSON 備份`, "error");
    return false;
  }
}

export async function flushSave() {
  if (pending) await saveNow();
}

/** 監聽變更，延遲 1 秒自動儲存 */
export function startAutosave() {
  useApp.subscribe((s) => {
    if (s.dirty === lastDirty) return;
    lastDirty = s.dirty;
    if (!s.stock || s.replay?.on) return;
    pending = true;
    set({ saveState: "idle" });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => saveNow(), 1000);
  });
  const flush = () => {
    if (pending) void saveNow();
  };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
  window.addEventListener("beforeunload", (e) => {
    if (pending) {
      void saveNow();
      e.preventDefault();
    }
  });
}

/** 正式提交判斷：保存不可覆寫的原始版本 */
export async function commitJudgement(label = "正式提交的判斷"): Promise<VersionDoc | null> {
  const ok = await saveNow({ thumb: true });
  if (!ok) return null;
  const s = get();
  const d = await db.analyses.get(s.docId!);
  if (!d) return null;
  const v: VersionDoc = { id: uid(), analysisId: d.id, createdAt: Date.now(), committed: true, label, snapshot: structuredClone(d) };
  await db.versions.add(v);
  toast("已提交判斷，原始版本已鎖定保存", "ok");
  return v;
}

export async function saveVersion(label: string) {
  const ok = await saveNow({ thumb: true });
  if (!ok) return;
  const d = await db.analyses.get(get().docId!);
  if (!d) return;
  await db.versions.add({ id: uid(), analysisId: d.id, createdAt: Date.now(), committed: false, label, snapshot: structuredClone(d) });
  toast("已建立版本", "ok");
}
