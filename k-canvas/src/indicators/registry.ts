// 指標定義：參數、顏色、主圖或副圖
import type { Bar } from "../data/types";
import * as C from "./calc";

export interface IndicatorConfig {
  id: string;
  type: string;
  params: number[];
  colors: string[];
  visible: boolean;
}

export interface Output {
  lines: { name: string; data: C.Series; color: string; style?: "line" | "dash" | "dot"; width?: number; shift?: number }[];
  hist?: { name: string; data: C.Series; colorPos: string; colorNeg: string };
  bands?: { upper: C.Series; lower: C.Series; color: string }[];
  markers?: { i: number; text: string; color: string; above: boolean }[];
  levels?: number[]; // 副圖參考線（例如 RSI 30/70）
  note?: string;
}

export interface IndicatorDef {
  type: string;
  name: string;
  pane: "main" | "sub";
  params: { name: string; def: number; min: number; max: number; step?: number }[];
  colors: string[];
  compute: (b: Bar[], p: number[], col: string[]) => Output;
  note?: string;
}

const MA_COLORS = ["#F59E0B", "#38BDF8", "#A78BFA", "#22C55E", "#F472B6", "#94A3B8"];
const line = (name: string, data: C.Series, color: string, o: Partial<Output["lines"][0]> = {}) => ({ name, data, color, ...o });

export const INDICATORS: IndicatorDef[] = [
  {
    type: "MA", name: "移動平均線 MA", pane: "main",
    params: [5, 10, 20, 60, 120, 240].map((d, i) => ({ name: `MA${i + 1}`, def: d, min: 0, max: 600 })),
    colors: MA_COLORS,
    compute: (b, p, c) => ({ lines: p.map((n, i) => (n > 0 ? line(`MA${n}`, C.sma(C.closes(b), n), c[i]) : null)).filter(Boolean) as Output["lines"] }),
  },
  {
    type: "EMA", name: "指數移動平均 EMA", pane: "main",
    params: [12, 26].map((d, i) => ({ name: `EMA${i + 1}`, def: d, min: 0, max: 600 })),
    colors: ["#F97316", "#06B6D4"],
    compute: (b, p, c) => ({ lines: p.map((n, i) => (n > 0 ? line(`EMA${n}`, C.ema(C.closes(b), n), c[i]) : null)).filter(Boolean) as Output["lines"] }),
  },
  {
    type: "WMA", name: "加權移動平均 WMA", pane: "main", params: [{ name: "期數", def: 20, min: 2, max: 400 }], colors: ["#E879F9"],
    compute: (b, p, c) => ({ lines: [line(`WMA${p[0]}`, C.wma(C.closes(b), p[0]), c[0])] }),
  },
  {
    type: "BOLL", name: "布林通道 Bollinger Bands", pane: "main",
    params: [{ name: "期數", def: 20, min: 2, max: 200 }, { name: "標準差倍數", def: 2, min: 0.5, max: 5, step: 0.1 }, { name: "顯示收斂擴張標記", def: 1, min: 0, max: 1 }],
    colors: ["#38BDF8", "#94A3B8", "#38BDF8"],
    compute: (b, p, c) => {
      const r = C.boll(b, p[0], p[1]);
      const markers: Output["markers"] = [];
      if (p[2]) {
        const st = C.bollState(r.width);
        // 只標示：收斂開始，以及收斂後 20 根內第一次擴張（避免畫面過度雜亂）
        let prev: string | null = null, lastSq = -999, lastMk = -999;
        st.forEach((s, i) => {
          if (s === "squeeze" && prev !== "squeeze" && i - lastMk > 10) { markers.push({ i, text: "收斂", color: "#FBBF24", above: false }); lastMk = i; }
          if (s === "squeeze") lastSq = i;
          if (s === "expand" && i - lastSq <= 20 && lastSq > lastMk - 1) { markers.push({ i, text: "擴張", color: "#38BDF8", above: true }); lastSq = -999; lastMk = i; }
          prev = s;
        });
      }
      return { lines: [line("上軌", r.up, c[0]), line("中軌", r.mid, c[1], { style: "dash" }), line("下軌", r.dn, c[2])], bands: [{ upper: r.up, lower: r.dn, color: c[0] }], markers, note: "布林通道為依收盤價計算的數學指標（母體標準差）" };
    },
  },
  {
    type: "VWAP", name: "VWAP（日K估算）", pane: "main", params: [], colors: ["#FB923C"],
    compute: (b, _p, c) => ({ lines: [line("VWAP", C.anchoredVwap(b, 0), c[0])] }),
    note: "只有日K資料，以每日典型價格×成交量自載入起點累積估算，不是盤中真實 VWAP",
  },
  {
    type: "AVWAP", name: "錨定 VWAP（日K估算）", pane: "main", params: [{ name: "錨點：倒數第幾根", def: 60, min: 1, max: 5000 }], colors: ["#FDBA74"],
    compute: (b, p, c) => ({ lines: [line("AVWAP", C.anchoredVwap(b, Math.max(0, b.length - p[0])), c[0])] }),
    note: "以日K典型價格估算，不是盤中真實 VWAP",
  },
  {
    type: "SAR", name: "拋物線 SAR", pane: "main", params: [{ name: "加速", def: 0.02, min: 0.005, max: 0.2, step: 0.005 }, { name: "上限", def: 0.2, min: 0.05, max: 1, step: 0.05 }], colors: ["#F472B6"],
    compute: (b, p, c) => ({ lines: [line("SAR", C.psar(b, p[0], p[1]), c[0], { style: "dot", width: 1 })] }),
  },
  {
    type: "ST", name: "Supertrend", pane: "main", params: [{ name: "ATR 期數", def: 10, min: 2, max: 100 }, { name: "倍數", def: 3, min: 0.5, max: 10, step: 0.5 }], colors: ["#22C55E"],
    compute: (b, p, c) => ({ lines: [line("Supertrend", C.supertrend(b, p[0], p[1]).line, c[0])] }),
  },
  {
    type: "ICHI", name: "一目均衡表", pane: "main", params: [{ name: "轉換線", def: 9, min: 2, max: 100 }, { name: "基準線", def: 26, min: 2, max: 200 }, { name: "先行帶B", def: 52, min: 2, max: 300 }], colors: ["#38BDF8", "#EF4444", "#22C55E", "#F97316"],
    compute: (b, p, c) => {
      const r = C.ichimoku(b, p[0], p[1], p[2]);
      return { lines: [line("轉換線", r.tenkan, c[0]), line("基準線", r.kijun, c[1]), line("先行帶A", r.spanA, c[2], { shift: r.shift, width: 1 }), line("先行帶B", r.spanB, c[3], { shift: r.shift, width: 1 })], note: "先行帶已向右位移，延伸到未來區域" };
    },
  },
  {
    type: "KC", name: "肯特納通道 Keltner", pane: "main", params: [{ name: "EMA 期數", def: 20, min: 2, max: 200 }, { name: "ATR 倍數", def: 2, min: 0.5, max: 5, step: 0.5 }], colors: ["#2DD4BF"],
    compute: (b, p, c) => { const r = C.keltner(b, p[0], p[1]); return { lines: [line("上緣", r.up, c[0]), line("中線", r.mid, c[0], { style: "dash" }), line("下緣", r.dn, c[0])] }; },
  },
  {
    type: "DC", name: "唐奇安通道 Donchian", pane: "main", params: [{ name: "期數", def: 20, min: 2, max: 300 }], colors: ["#A3E635"],
    compute: (b, p, c) => { const r = C.donchian(b, p[0]); return { lines: [line("上緣", r.up, c[0]), line("中線", r.mid, c[0], { style: "dash" }), line("下緣", r.dn, c[0])] }; },
  },
  {
    type: "ENV", name: "包絡線 Envelope", pane: "main", params: [{ name: "期數", def: 20, min: 2, max: 300 }, { name: "百分比", def: 5, min: 0.5, max: 30, step: 0.5 }], colors: ["#C4B5FD"],
    compute: (b, p, c) => { const r = C.envelope(b, p[0], p[1]); return { lines: [line("上緣", r.up, c[0]), line("中線", r.mid, c[0], { style: "dash" }), line("下緣", r.dn, c[0])] }; },
  },
  {
    type: "ZZ", name: "ZigZag", pane: "main", params: [{ name: "轉折幅度 %", def: 5, min: 1, max: 50 }], colors: ["#FDE047"],
    compute: (b, p, c) => {
      const pts = C.zigzag(b, p[0]);
      const data: C.Series = new Array(b.length).fill(null);
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1], z = pts[k];
        for (let i = a.i; i <= z.i; i++) data[i] = a.price + ((z.price - a.price) * (i - a.i)) / Math.max(1, z.i - a.i);
      }
      return { lines: [line("ZigZag", data, c[0])], note: "最後一段尚未確認，會隨新行情改變" };
    },
  },
  {
    type: "PIVOT", name: "樞軸點 Pivot", pane: "main", params: [], colors: ["#FBBF24", "#EF5350", "#26A69A"],
    compute: (b, _p, c) => {
      const pv = C.pivots(b);
      const g = (k: "P" | "R1" | "S1" | "R2" | "S2") => pv.map((x) => (x ? x[k] : null));
      return { lines: [line("P", g("P"), c[0], { style: "dot", width: 1 }), line("R1", g("R1"), c[1], { style: "dot", width: 1 }), line("S1", g("S1"), c[2], { style: "dot", width: 1 })], note: "以前一根K棒的高低收計算" };
    },
  },
  // ───── 副圖
  {
    type: "VOL", name: "成交量 VOL＋均量", pane: "sub", params: [{ name: "均量1", def: 5, min: 0, max: 200 }, { name: "均量2", def: 20, min: 0, max: 200 }], colors: ["#F59E0B", "#38BDF8"],
    compute: (b, p, c) => ({ hist: { name: "成交量(張)", data: b.map((x) => x.volume / 1000), colorPos: "", colorNeg: "" }, lines: p.map((n, i) => (n > 0 ? line(`MV${n}`, C.sma(b.map((x) => x.volume / 1000), n), c[i]) : null)).filter(Boolean) as Output["lines"] }),
  },
  {
    type: "MACD", name: "MACD", pane: "sub", params: [{ name: "快線", def: 12, min: 2, max: 100 }, { name: "慢線", def: 26, min: 2, max: 200 }, { name: "訊號", def: 9, min: 2, max: 100 }], colors: ["#F59E0B", "#38BDF8"],
    compute: (b, p, c) => { const r = C.macd(b, p[0], p[1], p[2]); return { lines: [line("DIF", r.dif, c[0]), line("MACD", r.dea, c[1])], hist: { name: "OSC", data: r.hist, colorPos: "#EF5350", colorNeg: "#26A69A" }, levels: [0] }; },
  },
  {
    type: "KD", name: "KD", pane: "sub", params: [{ name: "RSV", def: 9, min: 2, max: 100 }, { name: "K", def: 3, min: 1, max: 20 }, { name: "D", def: 3, min: 1, max: 20 }], colors: ["#F59E0B", "#38BDF8"],
    compute: (b, p, c) => { const r = C.kd(b, p[0], p[1], p[2]); return { lines: [line("K", r.K, c[0]), line("D", r.D, c[1])], levels: [20, 50, 80] }; },
  },
  {
    type: "KDJ", name: "KDJ", pane: "sub", params: [{ name: "RSV", def: 9, min: 2, max: 100 }, { name: "K", def: 3, min: 1, max: 20 }, { name: "D", def: 3, min: 1, max: 20 }], colors: ["#F59E0B", "#38BDF8", "#E879F9"],
    compute: (b, p, c) => { const r = C.kd(b, p[0], p[1], p[2]); return { lines: [line("K", r.K, c[0]), line("D", r.D, c[1]), line("J", r.J, c[2])], levels: [0, 100] }; },
  },
  {
    type: "RSI", name: "RSI", pane: "sub", params: [{ name: "RSI1", def: 6, min: 0, max: 100 }, { name: "RSI2", def: 12, min: 0, max: 100 }, { name: "RSI3", def: 14, min: 0, max: 100 }], colors: ["#F59E0B", "#38BDF8", "#A78BFA"],
    compute: (b, p, c) => ({ lines: p.map((n, i) => (n > 0 ? line(`RSI${n}`, C.rsi(b, n), c[i]) : null)).filter(Boolean) as Output["lines"], levels: [30, 50, 70] }),
  },
  {
    type: "BIAS", name: "乖離率 BIAS", pane: "sub", params: [{ name: "BIAS1", def: 6, min: 0, max: 200 }, { name: "BIAS2", def: 12, min: 0, max: 200 }, { name: "BIAS3", def: 24, min: 0, max: 200 }], colors: ["#F59E0B", "#38BDF8", "#A78BFA"],
    compute: (b, p, c) => ({ lines: p.map((n, i) => (n > 0 ? line(`BIAS${n}`, C.bias(b, n), c[i]) : null)).filter(Boolean) as Output["lines"], levels: [0] }),
  },
  { type: "OBV", name: "OBV 能量潮", pane: "sub", params: [], colors: ["#38BDF8"], compute: (b, _p, c) => ({ lines: [line("OBV(張)", C.obv(b).map((x) => (x == null ? null : x / 1000)), c[0])] }) },
  { type: "ATR", name: "ATR 真實波幅", pane: "sub", params: [{ name: "期數", def: 14, min: 2, max: 200 }], colors: ["#F472B6"], compute: (b, p, c) => ({ lines: [line(`ATR${p[0]}`, C.atr(b, p[0]), c[0])] }) },
  {
    type: "DMI", name: "DMI＋ADX", pane: "sub", params: [{ name: "期數", def: 14, min: 2, max: 100 }], colors: ["#EF5350", "#26A69A", "#F59E0B"],
    compute: (b, p, c) => { const r = C.dmi(b, p[0]); return { lines: [line("+DI", r.pdi, c[0]), line("-DI", r.mdi, c[1]), line("ADX", r.adx, c[2])] }; },
  },
  { type: "CCI", name: "CCI", pane: "sub", params: [{ name: "期數", def: 20, min: 2, max: 200 }], colors: ["#22D3EE"], compute: (b, p, c) => ({ lines: [line(`CCI${p[0]}`, C.cci(b, p[0]), c[0])], levels: [-100, 0, 100] }) },
  { type: "MFI", name: "MFI 資金流量", pane: "sub", params: [{ name: "期數", def: 14, min: 2, max: 100 }], colors: ["#A3E635"], compute: (b, p, c) => ({ lines: [line(`MFI${p[0]}`, C.mfi(b, p[0]), c[0])], levels: [20, 80] }) },
  { type: "ROC", name: "ROC 變動率", pane: "sub", params: [{ name: "期數", def: 12, min: 1, max: 200 }], colors: ["#FB923C"], compute: (b, p, c) => ({ lines: [line(`ROC${p[0]}`, C.roc(b, p[0]), c[0])], levels: [0] }) },
  { type: "WR", name: "威廉指標 %R", pane: "sub", params: [{ name: "期數", def: 14, min: 2, max: 200 }], colors: ["#E879F9"], compute: (b, p, c) => ({ lines: [line(`%R${p[0]}`, C.willr(b, p[0]), c[0])], levels: [-80, -20] }) },
  { type: "CMF", name: "CMF 蔡金資金流", pane: "sub", params: [{ name: "期數", def: 20, min: 2, max: 200 }], colors: ["#2DD4BF"], compute: (b, p, c) => ({ lines: [line(`CMF${p[0]}`, C.cmf(b, p[0]), c[0])], levels: [0] }) },
  {
    type: "SRSI", name: "Stochastic RSI", pane: "sub", params: [{ name: "RSI", def: 14, min: 2, max: 100 }, { name: "K", def: 3, min: 1, max: 20 }, { name: "D", def: 3, min: 1, max: 20 }], colors: ["#F59E0B", "#38BDF8"],
    compute: (b, p, c) => { const r = C.stochRsi(b, p[0], p[1], p[2]); return { lines: [line("K", r.K, c[0]), line("D", r.D, c[1])], levels: [20, 80] }; },
  },
  { type: "BBW", name: "布林帶寬 BBW", pane: "sub", params: [{ name: "期數", def: 20, min: 2, max: 200 }, { name: "倍數", def: 2, min: 0.5, max: 5, step: 0.1 }], colors: ["#38BDF8"], compute: (b, p, c) => ({ lines: [line("帶寬", C.boll(b, p[0], p[1]).width, c[0])] }) },
  { type: "BBP", name: "布林 %B", pane: "sub", params: [{ name: "期數", def: 20, min: 2, max: 200 }, { name: "倍數", def: 2, min: 0.5, max: 5, step: 0.1 }], colors: ["#38BDF8"], compute: (b, p, c) => ({ lines: [line("%B", C.boll(b, p[0], p[1]).pctB, c[0])], levels: [0, 0.5, 1] }) },
];

export const defOf = (t: string) => INDICATORS.find((d) => d.type === t);

let n = 0;
export function newIndicator(type: string): IndicatorConfig {
  const d = defOf(type)!;
  return { id: `${type}-${Date.now().toString(36)}-${n++}`, type, params: d.params.map((p) => p.def), colors: [...d.colors], visible: true };
}

export const DEFAULT_INDICATORS = (): IndicatorConfig[] => {
  const ma = newIndicator("MA");
  ma.params = [5, 10, 20, 60, 0, 0];
  return [ma, newIndicator("VOL")];
};
