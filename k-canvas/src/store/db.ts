// IndexedDB（Dexie）：分析圖、版本、行情快取、提醒、設定。資料只存在這台裝置。
import Dexie, { type Table } from "dexie";
import type { Bar, Market, Timeframe } from "../data/types";
import type { Drawing, Layer } from "../draw/types";
import type { IndicatorConfig } from "../indicators/registry";

export interface AnalysisDoc {
  id: string;
  market: Market;
  code: string;
  name: string;
  tf: Timeframe;
  title: string;
  createdAt: number;
  updatedAt: number;
  cutoffDate: string; // 分析當下行情截止日期
  cutoffPrice: number;
  thumb?: string; // dataURL（小縮圖）
  view?: { from: number; to: number }; // 可視邏輯範圍
  indicators: IndicatorConfig[];
  drawings: Drawing[];
  layers: Layer[];
  note: string;
  pattern: string;
  direction: "up" | "down" | "flat" | "";
  watchPrice?: number;
  targetPrice?: number;
  stopPrice?: number;
  horizon?: number; // 驗證期限（交易日）
  tags: string[];
  fav: boolean;
  deletedAt?: number; // 資源回收筒
  chartType?: string;
}

/** 正式提交的判斷：不可覆寫的版本 */
export interface VersionDoc {
  id: string;
  analysisId: string;
  createdAt: number;
  committed: boolean; // true＝正式提交的判斷（不可修改）
  label: string;
  snapshot: AnalysisDoc;
}

export interface BarCache {
  key: string; // source|market|code|month 或 source|market|code|range
  bars: Bar[];
  fetchedAt: number;
  final: boolean; // 已結束的月份
}

export interface AlertDoc {
  id: string;
  analysisId: string;
  drawingId: string;
  market: Market;
  code: string;
  name: string;
  kind: string;
  price?: number;
  price2?: number;
  createdAt: number;
  active: boolean;
  lastCheckedDate?: string;
  triggered?: { date: string; at: number; msg: string }[];
}

export interface KV {
  key: string;
  value: unknown;
}

class KDB extends Dexie {
  analyses!: Table<AnalysisDoc, string>;
  versions!: Table<VersionDoc, string>;
  bars!: Table<BarCache, string>;
  alerts!: Table<AlertDoc, string>;
  kv!: Table<KV, string>;
  constructor() {
    super("k-canvas");
    this.version(1).stores({
      analyses: "id, code, updatedAt, createdAt, fav, deletedAt, [market+code]",
      versions: "id, analysisId, createdAt",
      bars: "key, fetchedAt",
      alerts: "id, analysisId, code, active",
      kv: "key",
    });
  }
}

export const db = new KDB();

export async function kvGet<T>(key: string, def: T): Promise<T> {
  try {
    const r = await db.kv.get(key);
    return (r?.value as T) ?? def;
  } catch {
    return def;
  }
}
export async function kvSet(key: string, value: unknown) {
  await db.kv.put({ key, value });
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
