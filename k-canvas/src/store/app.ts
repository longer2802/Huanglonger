// 全域狀態（Zustand）
import { create } from "zustand";
import type { Bar, BarsResult, StockInfo, Timeframe } from "../data/types";
import type { Drawing, Layer, Style } from "../draw/types";
import { DEFAULT_LAYERS } from "../draw/types";
import { DEFAULT_STYLE } from "../draw/tools";
import type { MagnetMode } from "../draw/coords";
import type { IndicatorConfig } from "../indicators/registry";
import { DEFAULT_INDICATORS } from "../indicators/registry";

export type ChartType = "candle" | "hollow" | "ohlc" | "line" | "ha";
export type Range = "1M" | "3M" | "6M" | "1Y" | "3Y" | "5Y" | "custom";

export interface Settings {
  theme: "dark" | "light";
  colorMode: "tw" | "us"; // 台股紅漲綠跌／美股綠漲紅跌
  penOnly: boolean; // 只有觸控筆可以畫（手指負責平移縮放）
  fingerDraw: boolean;
  magnet: MagnetMode;
  futureBars: number; // 右側未來空白區（K棒數）
  source: "auto" | "official" | "finmind";
  favTools: string[];
  showTips: boolean;
  backupRemindAt: number;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  colorMode: "tw",
  penOnly: false,
  fingerDraw: true,
  magnet: "off",
  futureBars: 30,
  source: "auto",
  favTools: ["select", "pen", "line", "hline", "trendup", "channel", "fib", "rect", "text", "eraser"],
  showTips: true,
  backupRemindAt: 0,
};

const HISTORY_MAX = 150;

interface DocState {
  docId: string | null;
  title: string;
  drawings: Drawing[];
  layers: Layer[];
  indicators: IndicatorConfig[];
  note: string;
  pattern: string;
  direction: "up" | "down" | "flat" | "";
  watchPrice?: number;
  targetPrice?: number;
  stopPrice?: number;
  horizon?: number;
  tags: string[];
}

export interface AppState extends DocState {
  stock: StockInfo | null;
  tf: Timeframe;
  range: Range;
  customFrom: string;
  customTo: string;
  daily: Bar[];
  bars: Bar[];
  meta: Omit<BarsResult, "bars"> | null;
  loading: string;
  error: string;
  chartType: ChartType;
  tool: string;
  pendingPattern: string; // 型態工具
  style: Style;
  selected: string[];
  clipboard: Drawing[];
  past: Drawing[][];
  future: Drawing[][];
  dirty: number; // 每次變更遞增（觸發自動儲存）
  saveState: "idle" | "saving" | "saved" | "error";
  saveError: string;
  settings: Settings;
  panel: "" | "props" | "layers" | "note" | "indicators" | "patterns" | "library" | "settings" | "review" | "alerts" | "sim" | "data";
  guide: string;
  scenarioHidden: Record<string, boolean>;
  replay: { on: boolean; cut: number; playing: boolean; speed: number } | null;
  immersive: boolean;
  toast: { msg: string; kind: "info" | "error" | "ok"; at: number } | null;
}

export const useApp = create<AppState>(() => ({
  stock: null,
  tf: "D",
  range: "1Y",
  customFrom: "",
  customTo: "",
  daily: [],
  bars: [],
  meta: null,
  loading: "",
  error: "",
  chartType: "candle",
  tool: "select",
  pendingPattern: "",
  style: { ...DEFAULT_STYLE },
  selected: [],
  clipboard: [],
  past: [],
  future: [],
  dirty: 0,
  saveState: "idle",
  saveError: "",
  settings: { ...DEFAULT_SETTINGS },
  panel: "",
  guide: "",
  scenarioHidden: {},
  replay: null,
  immersive: false,
  toast: null,
  docId: null,
  title: "",
  drawings: [],
  layers: DEFAULT_LAYERS.map((l) => ({ ...l })),
  indicators: DEFAULT_INDICATORS(),
  note: "",
  pattern: "",
  direction: "",
  tags: [],
}));

export const set = useApp.setState;
export const get = useApp.getState;

export function toast(msg: string, kind: "info" | "error" | "ok" = "info") {
  set({ toast: { msg, kind, at: Date.now() } });
}

/** 修改繪圖物件並記錄復原點 */
export function commit(next: Drawing[], opts: { keepFuture?: boolean } = {}) {
  const s = get();
  const past = [...s.past, s.drawings].slice(-HISTORY_MAX);
  set({ drawings: next, past, future: opts.keepFuture ? s.future : [], dirty: s.dirty + 1 });
}
export function touch() {
  set({ dirty: get().dirty + 1 });
}
export function undo() {
  const s = get();
  if (!s.past.length) return;
  const prev = s.past[s.past.length - 1];
  set({ drawings: prev, past: s.past.slice(0, -1), future: [s.drawings, ...s.future].slice(0, HISTORY_MAX), dirty: s.dirty + 1, selected: s.selected.filter((id) => prev.some((d) => d.id === id)) });
}
export function redo() {
  const s = get();
  if (!s.future.length) return;
  const nx = s.future[0];
  set({ drawings: nx, future: s.future.slice(1), past: [...s.past, s.drawings].slice(-HISTORY_MAX), dirty: s.dirty + 1 });
}
export const HISTORY_LIMIT = HISTORY_MAX;
