// 歷史驗證：只使用分析截止日「之後」的K棒，不使用未來資料回頭改寫當時的判斷。
import type { Bar } from "../data/types";

export type Outcome = "尚未到期" | "符合預期" | "未符合預期" | "資料不足";

export interface ReviewInput {
  cutoffDate: string;
  cutoffPrice: number;
  direction: "up" | "down" | "flat" | "";
  horizon: number; // 交易日
  target?: number;
  stop?: number;
  flatPct?: number; // 盤整判定：期末收盤在 ±flatPct% 內（預設 3%）
}

export interface ReviewResult {
  outcome: Outcome;
  reason: string;
  endDate?: string;
  endClose?: number;
  changePct?: number;
  mfePct?: number; // 最大有利變動
  maePct?: number; // 最大不利變動
  target: "達成" | "未達成" | "順序不明" | "未設定";
  stopHit: boolean;
  targetDate?: string;
  stopDate?: string;
}

export function review(inp: ReviewInput, dailyAfterAll: Bar[]): ReviewResult {
  const base: ReviewResult = { outcome: "資料不足", reason: "", target: inp.target ? "未達成" : "未設定", stopHit: false };
  if (!inp.direction) return { ...base, reason: "沒有設定預期方向" };
  if (!inp.cutoffPrice || !inp.horizon) return { ...base, reason: "沒有分析價格或驗證期限" };
  const after = dailyAfterAll.filter((b) => b.time > inp.cutoffDate);
  if (after.length < inp.horizon) return { ...base, outcome: "尚未到期", reason: `截止日後已有 ${after.length}／${inp.horizon} 個交易日` };
  const win = after.slice(0, inp.horizon);
  const end = win[win.length - 1];
  const c0 = inp.cutoffPrice;
  const up = inp.direction !== "down";
  let mfe = 0, mae = 0;
  let tHit: string | undefined, sHit: string | undefined, ambiguous = false;
  for (const b of win) {
    const hiP = ((b.high - c0) / c0) * 100, loP = ((b.low - c0) / c0) * 100;
    if (up) { mfe = Math.max(mfe, hiP); mae = Math.min(mae, loP); }
    else { mfe = Math.max(mfe, -loP); mae = Math.min(mae, -hiP); }
    if (tHit || sHit) continue;
    const tOk = inp.target != null && (up ? b.high >= inp.target : b.low <= inp.target);
    const sOk = inp.stop != null && (up ? b.low <= inp.stop : b.high >= inp.stop);
    if (tOk && sOk) { ambiguous = true; tHit = sHit = b.time; }
    else if (tOk) tHit = b.time;
    else if (sOk) sHit = b.time;
  }
  const chg = ((end.close - c0) / c0) * 100;
  const flat = inp.flatPct ?? 3;
  const okDir = inp.direction === "up" ? chg > 0 : inp.direction === "down" ? chg < 0 : Math.abs(chg) <= flat;
  return {
    outcome: okDir ? "符合預期" : "未符合預期",
    reason: inp.direction === "flat" ? `期末收盤變動 ${chg.toFixed(2)}%（盤整判定 ±${flat}%）` : `第 ${inp.horizon} 個交易日收盤相對分析價格 ${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%`,
    endDate: end.time, endClose: end.close, changePct: chg, mfePct: mfe, maePct: mae,
    target: inp.target == null ? "未設定" : ambiguous ? "順序不明" : tHit && (!sHit || tHit < sHit) ? "達成" : "未達成",
    stopHit: !!sHit && !ambiguous && (!tHit || sHit < tHit),
    targetDate: tHit, stopDate: sHit,
  };
}

export interface StatRow {
  key: string;
  n: number; // 已完成驗證（分母）
  ok: number;
  targetN: number; // 有設定目標且已完成
  targetOk: number;
}

/** 尚未到期與資料不足不計入分母 */
export function summarize(rows: { group: string; r: ReviewResult }[]) {
  const by = new Map<string, StatRow>();
  const tot: StatRow = { key: "全部", n: 0, ok: 0, targetN: 0, targetOk: 0 };
  let pending = 0, insufficient = 0, ambiguous = 0;
  for (const { group, r } of rows) {
    if (r.outcome === "尚未到期") { pending++; continue; }
    if (r.outcome === "資料不足") { insufficient++; continue; }
    for (const s of [tot, by.get(group) ?? by.set(group, { key: group, n: 0, ok: 0, targetN: 0, targetOk: 0 }).get(group)!]) {
      s.n++;
      if (r.outcome === "符合預期") s.ok++;
      if (r.target === "達成" || r.target === "未達成") { s.targetN++; if (r.target === "達成") s.targetOk++; }
    }
    if (r.target === "順序不明") ambiguous++;
  }
  return { total: tot, groups: [...by.values()].sort((a, b) => b.n - a.n), pending, insufficient, ambiguous };
}
