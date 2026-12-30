// 工具定義：分類、操作方式、點選引導
import type { Style } from "./types";

export type Mode =
  | "select" | "cross" | "stroke" | "eraser"
  | "points" // 固定點數（拖曳完成 2 點；或逐點點選）
  | "poly" // 點選多點，雙擊或按「完成」結束
  | "single"; // 點一下

export interface ToolDef {
  key: string;
  name: string;
  group: "base" | "trend" | "adv" | "measure" | "pattern" | "future" | "sim";
  mode: Mode;
  n?: number; // points 模式的點數
  guide?: string[]; // 每一點的引導文字
  style?: Partial<Style>;
  layer?: string;
  wip?: boolean; // 開發中
  hint?: string;
}

const UP = "#EF5350", DN = "#26A69A", Y = "#FBBF24", B = "#38BDF8";

export const TOOLS: ToolDef[] = [
  // 基礎
  { key: "select", name: "選取", group: "base", mode: "select" },
  { key: "cross", name: "十字游標", group: "base", mode: "cross" },
  { key: "pen", name: "自由畫筆", group: "base", mode: "stroke", style: { width: 2 } },
  { key: "ppen", name: "壓感畫筆", group: "base", mode: "stroke", style: { width: 3 }, hint: "用觸控筆時依壓力改變粗細" },
  { key: "marker", name: "螢光筆", group: "base", mode: "stroke", style: { width: 14, opacity: 0.35, color: Y } },
  { key: "eraser", name: "橡皮擦", group: "base", mode: "eraser", hint: "劃過的物件會被刪除（可復原）" },
  { key: "line", name: "直線", group: "base", mode: "points", n: 2, guide: ["點選起點（或按住拖曳）", "點選終點"] },
  { key: "hline", name: "水平線", group: "base", mode: "single", guide: ["點選價格位置"], style: { extendL: true, extendR: true, showPrice: true } },
  { key: "vline", name: "垂直線", group: "base", mode: "single", guide: ["點選日期位置"] },
  { key: "ray", name: "射線", group: "base", mode: "points", n: 2, guide: ["點選起點", "點選方向"], style: { extendR: true } },
  { key: "xline", name: "雙向延伸線", group: "base", mode: "points", n: 2, guide: ["點選第一點", "點選第二點"], style: { extendL: true, extendR: true } },
  { key: "polyline", name: "折線", group: "base", mode: "poly", guide: ["依序點選轉折點，雙擊或按「完成」結束"] },
  { key: "curve", name: "曲線", group: "base", mode: "points", n: 3, guide: ["點選起點", "點選彎曲控制點", "點選終點"] },
  { key: "arrow", name: "箭頭", group: "base", mode: "points", n: 2, guide: ["點選箭尾", "點選箭頭"] },
  { key: "rect", name: "矩形", group: "base", mode: "points", n: 2, guide: ["點選一角", "點選對角"], style: { fill: B, fillOpacity: 0.12 } },
  { key: "circle", name: "圓形", group: "base", mode: "points", n: 2, guide: ["點選圓心", "點選半徑"], style: { fill: B, fillOpacity: 0.1 } },
  { key: "ellipse", name: "橢圓形", group: "base", mode: "points", n: 2, guide: ["點選一角", "點選對角"], style: { fill: B, fillOpacity: 0.1 } },
  { key: "triangle", name: "三角形", group: "base", mode: "points", n: 3, guide: ["點選第一個頂點", "第二個頂點", "第三個頂點"], style: { fill: B, fillOpacity: 0.1 } },
  { key: "polygon", name: "多邊形", group: "base", mode: "poly", guide: ["依序點選頂點，雙擊或按「完成」結束"], style: { fill: B, fillOpacity: 0.1 } },
  { key: "text", name: "文字", group: "base", mode: "single", guide: ["點選文字位置"], style: { fontSize: 14 } },
  { key: "note", name: "便利貼", group: "base", mode: "single", guide: ["點選位置（固定在畫面上，不隨圖表移動）"], layer: "notes", style: { color: "#1f2937", fill: "#FDE68A", fontSize: 13 } },
  { key: "plabel", name: "價格標籤", group: "base", mode: "single", guide: ["點選價格位置"], style: { showPrice: true } },
  { key: "dlabel", name: "日期標籤", group: "base", mode: "single", guide: ["點選日期位置"] },
  { key: "pin", name: "圖釘", group: "base", mode: "single", guide: ["點選要標記的位置"], style: { color: Y } },
  // 趨勢
  { key: "trendup", name: "上升趨勢線", group: "trend", mode: "points", n: 2, guide: ["點選第一個低點", "點選第二個較高的低點"], style: { color: UP, extendR: true } },
  { key: "trenddn", name: "下降趨勢線", group: "trend", mode: "points", n: 2, guide: ["點選第一個高點", "點選第二個較低的高點"], style: { color: DN, extendR: true } },
  { key: "channel", name: "平行通道", group: "trend", mode: "points", n: 3, guide: ["點選通道線起點", "點選通道線終點", "點選平行線經過的位置"], style: { fill: B, fillOpacity: 0.08 } },
  { key: "channelup", name: "上升通道", group: "trend", mode: "points", n: 3, guide: ["點選第一個低點", "點選第二個低點", "點選高點（決定通道寬度）"], style: { color: UP, fill: UP, fillOpacity: 0.07 } },
  { key: "channeldn", name: "下降通道", group: "trend", mode: "points", n: 3, guide: ["點選第一個高點", "點選第二個高點", "點選低點（決定通道寬度）"], style: { color: DN, fill: DN, fillOpacity: 0.07 } },
  { key: "hchannel", name: "水平通道", group: "trend", mode: "points", n: 2, guide: ["點選上緣", "點選下緣"], style: { fill: B, fillOpacity: 0.08, extendR: true } },
  { key: "regch", name: "線性回歸通道", group: "trend", mode: "points", n: 2, guide: ["點選起始K棒", "點選結束K棒"], hint: "以收盤價做最小平方法回歸，上下為 ±2 個標準差" },
  { key: "support", name: "支撐線", group: "trend", mode: "single", guide: ["點選支撐價位"], style: { color: DN, extendL: true, extendR: true, showPrice: true } },
  { key: "resist", name: "壓力線", group: "trend", mode: "single", guide: ["點選壓力價位"], style: { color: UP, extendL: true, extendR: true, showPrice: true } },
  { key: "szone", name: "支撐區", group: "trend", mode: "points", n: 2, guide: ["點選區間起點與上緣", "點選下緣"], style: { color: DN, fill: DN, fillOpacity: 0.14, extendR: true } },
  { key: "rzone", name: "壓力區", group: "trend", mode: "points", n: 2, guide: ["點選區間起點與上緣", "點選下緣"], style: { color: UP, fill: UP, fillOpacity: 0.14, extendR: true } },
  { key: "neck", name: "頸線", group: "trend", mode: "points", n: 2, guide: ["點選頸線左端", "點選頸線右端"], style: { color: Y, dash: "dash", extendR: true } },
  { key: "gap", name: "跳空缺口", group: "trend", mode: "single", guide: ["點選出現跳空的那根K棒"], style: { color: Y, fill: Y, fillOpacity: 0.16, extendR: true }, hint: "自動標出與前一根K棒之間的缺口" },
  { key: "diverge", name: "背離連線", group: "trend", mode: "points", n: 2, guide: ["點選第一個轉折", "點選第二個轉折"], style: { color: "#C084FC", dash: "dash" } },
  { key: "simch", name: "手繪模擬通道", group: "trend", mode: "points", n: 3, guide: ["點選中線起點", "點選中線終點", "點選上緣寬度"], style: { color: "#A78BFA", dash: "dash", fill: "#A78BFA", fillOpacity: 0.06 }, hint: "手動模擬，不是數學計算的布林通道" },
  // 進階
  { key: "fib", name: "斐波那契回撤", group: "adv", mode: "points", n: 2, guide: ["點選波段起點", "點選波段終點"], style: { color: "#F59E0B" } },
  { key: "fibext", name: "斐波那契延伸", group: "adv", mode: "points", n: 3, guide: ["點選波段起點", "點選波段終點", "點選回檔點"], style: { color: "#F59E0B" } },
  { key: "fibch", name: "斐波那契通道", group: "adv", mode: "points", n: 3, guide: ["點選基準線起點", "點選基準線終點", "點選通道寬度"], style: { color: "#F59E0B" } },
  { key: "fibtime", name: "斐波那契時間區", group: "adv", mode: "points", n: 2, guide: ["點選起始K棒", "點選第 1 個時間單位"], style: { color: "#F59E0B" } },
  { key: "gann", name: "江恩角度線", group: "adv", mode: "points", n: 2, guide: ["點選起點", "點選 1×1 角度經過的位置"], style: { color: "#22D3EE" } },
  { key: "pitchfork", name: "安德魯乾草叉", group: "adv", mode: "points", n: 3, guide: ["點選起點（柄）", "點選第一個轉折", "點選第二個轉折"], style: { color: "#22D3EE" } },
  { key: "elliott5", name: "艾略特 12345 波浪", group: "adv", mode: "points", n: 6, guide: ["點選起點 0", "點選第 1 波", "點選第 2 波", "點選第 3 波", "點選第 4 波", "點選第 5 波"], style: { color: "#60A5FA" } },
  { key: "elliottabc", name: "艾略特 ABC 波浪", group: "adv", mode: "points", n: 4, guide: ["點選起點", "點選 A", "點選 B", "點選 C"], style: { color: "#F472B6" } },
  // 測量
  { key: "pmeasure", name: "價差測量", group: "measure", mode: "points", n: 2, guide: ["點選起點", "點選終點"], style: { color: B } },
  { key: "pctmeasure", name: "漲跌幅測量", group: "measure", mode: "points", n: 2, guide: ["點選起點", "點選終點"], style: { color: B } },
  { key: "dmeasure", name: "交易日測量", group: "measure", mode: "points", n: 2, guide: ["點選起始K棒", "點選結束K棒"], style: { color: B } },
  { key: "ptmeasure", name: "價格時間測量", group: "measure", mode: "points", n: 2, guide: ["點選起點", "點選終點"], style: { color: B, fill: B, fillOpacity: 0.1 } },
  { key: "long", name: "多方風險報酬框", group: "measure", mode: "points", n: 3, guide: ["點選進場價", "點選目標價（同時決定期間）", "點選停損價"] },
  { key: "short", name: "空方風險報酬框", group: "measure", mode: "points", n: 3, guide: ["點選進場價", "點選目標價（同時決定期間）", "點選停損價"] },
  // 未來劇本
  { key: "bull", name: "多方劇本", group: "future", mode: "poly", guide: ["從最新K棒附近開始，依序點選預期路徑，雙擊或按「完成」結束"], style: { color: UP, dash: "dash", width: 2 }, layer: "future" },
  { key: "bear", name: "空方劇本", group: "future", mode: "poly", guide: ["從最新K棒附近開始，依序點選預期路徑，雙擊或按「完成」結束"], style: { color: DN, dash: "dash", width: 2 }, layer: "future" },
  { key: "range", name: "盤整劇本", group: "future", mode: "poly", guide: ["從最新K棒附近開始，依序點選預期路徑，雙擊或按「完成」結束"], style: { color: Y, dash: "dash", width: 2 }, layer: "future" },
  // 模擬K棒
  { key: "simbar", name: "模擬K棒", group: "sim", mode: "single", guide: ["點選要放模擬K棒的位置（價格＝收盤）"], layer: "sim" },
];

export const toolOf = (k: string) => TOOLS.find((t) => t.key === k);

export const GROUP_NAMES: Record<ToolDef["group"], string> = {
  base: "基礎工具",
  trend: "趨勢工具",
  adv: "進階工具",
  measure: "測量工具",
  pattern: "技術型態",
  future: "未來推演",
  sim: "模擬K棒",
};

export const DEFAULT_STYLE: Style = { color: "#38BDF8", width: 2, opacity: 1, dash: "solid" };

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
export const FIB_EXT = [0, 0.382, 0.618, 1, 1.272, 1.618, 2.618];
export const FIB_TIME = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
