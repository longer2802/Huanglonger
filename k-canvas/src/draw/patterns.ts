// 半自動技術型態：引導點選、計算頸線、型態高度、理論目標與確認／失效狀態。
// 只依明確規則判斷，不會因為圖形「看起來像」就判定成立；理論目標不代表保證。
import type { Bar } from "../data/types";
import type { Drawing } from "./types";
import type { Mapper } from "./coords";

export type PatternEval = "double-bottom" | "double-top" | "hs-top" | "hs-bottom" | "triple-top" | "triple-bottom" | "none";

export interface PatternDef {
  key: string;
  name: string;
  guide: string[];
  icon: string; // 24×24 SVG polyline 座標
  evalKind: PatternEval;
  bull: boolean | null;
}

const P = (key: string, name: string, icon: string, guide: string[], evalKind: PatternEval = "none", bull: boolean | null = null): PatternDef => ({ key, name, icon, guide, evalKind, bull });

export const PATTERNS: PatternDef[] = [
  P("wbottom", "W底", "2,5 7,19 12,9 17,19 22,4", ["點選第一個低點", "點選中間高點（頸線）", "點選第二個低點"], "double-bottom", true),
  P("mtop", "M頭", "2,19 7,5 12,15 17,5 22,20", ["點選第一個高點", "點選中間低點（頸線）", "點選第二個高點"], "double-top", false),
  P("hstop", "頭肩頂", "1,19 5,10 8,14 12,3 16,14 19,10 23,20", ["點選左肩", "點選左頸點", "點選頭部", "點選右頸點", "點選右肩"], "hs-top", false),
  P("hsbottom", "頭肩底", "1,5 5,14 8,10 12,21 16,10 19,14 23,4", ["點選左肩", "點選左頸點", "點選頭部", "點選右頸點", "點選右肩"], "hs-bottom", true),
  P("tripletop", "三重頂", "1,20 5,5 8,13 12,5 15,13 19,5 23,20", ["點選第一個頂", "點選第一個低點", "點選第二個頂", "點選第二個低點", "點選第三個頂"], "triple-top", false),
  P("triplebottom", "三重底", "1,4 5,19 8,11 12,19 15,11 19,19 23,4", ["點選第一個底", "點選第一個高點", "點選第二個底", "點選第二個高點", "點選第三個底"], "triple-bottom", true),
  P("vrev", "V型反轉", "3,4 12,20 21,4", ["點選起跌點", "點選最低點", "點選反彈點"], "none", true),
  P("invv", "倒V型反轉", "3,20 12,4 21,20", ["點選起漲點", "點選最高點", "點選回落點"], "none", false),
  P("roundbottom", "圓弧底", "2,5 6,14 12,18 18,14 22,5", ["點選左緣", "點選左側下緣", "點選底部", "點選右側下緣", "點選右緣"], "none", true),
  P("roundtop", "圓弧頂", "2,19 6,10 12,6 18,10 22,19", ["點選左緣", "點選左側上緣", "點選頂部", "點選右側上緣", "點選右緣"], "none", false),
  P("cuphandle", "杯柄型", "1,5 5,16 10,19 15,16 18,6 20,10 23,7", ["點選杯左緣", "點選杯底左側", "點選杯底", "點選杯右緣", "點選柄部低點", "點選突破點"], "none", true),
  P("asctri", "上升三角形", "2,20 22,6 M2,6 22,6", ["上緣（壓力）起點", "上緣終點", "下緣（上升支撐）起點", "下緣終點"], "none", true),
  P("desctri", "下降三角形", "2,4 22,18 M2,18 22,18", ["上緣（下降壓力）起點", "上緣終點", "下緣（支撐）起點", "下緣終點"], "none", false),
  P("symtri", "對稱三角形", "2,3 22,12 M2,21 22,12", ["上緣起點", "上緣終點", "下緣起點", "下緣終點"]),
  P("risewedge", "上升楔形", "2,14 22,3 M2,21 22,8", ["上緣起點", "上緣終點", "下緣起點", "下緣終點"], "none", false),
  P("fallwedge", "下降楔形", "2,3 22,16 M2,10 22,21", ["上緣起點", "上緣終點", "下緣起點", "下緣終點"], "none", true),
  P("broaden", "擴散喇叭型", "2,10 22,3 M2,14 22,21", ["上緣起點", "上緣終點", "下緣起點", "下緣終點"]),
  P("bullflag", "多頭旗形", "3,21 8,5 M8,5 20,9 M8,11 20,15", ["旗桿起點", "旗桿頂端", "旗面上緣終點", "旗面下緣起點", "旗面下緣終點"], "none", true),
  P("bearflag", "空頭旗形", "3,3 8,19 M8,19 20,15 M8,13 20,9", ["旗桿起點", "旗桿底端", "旗面下緣終點", "旗面上緣起點", "旗面上緣終點"], "none", false),
  P("pennant", "三角旗形", "3,21 8,5 M8,5 20,10 M8,14 20,10", ["旗桿起點", "旗桿頂端", "上緣終點", "下緣起點", "下緣終點"]),
  P("box", "箱型整理", "2,6 22,6 M2,18 22,18", ["箱頂左端", "箱頂右端", "箱底左端", "箱底右端"]),
  P("diamond", "菱形型態", "2,12 12,3 22,12 12,21 2,12", ["左端", "頂部", "右端", "底部"]),
  P("island", "島狀反轉", "2,18 8,18 M10,6 14,6 M16,18 22,18", ["左側缺口前K棒", "島狀區起點", "島狀區終點", "右側缺口後K棒"]),
];

export const patternOf = (k: string) => PATTERNS.find((p) => p.key === k);

export type PatternStatus = "手動假設" | "等待確認" | "符合確認條件" | "符合失效條件" | "資料不足";

export interface PatternParams {
  breakPct: number; // 突破幅度（%）
  confirmDays: number; // 連續幾天收盤站上／跌破
  volMult: number; // 成交量需大於 20 日均量的倍數（0＝不檢查）
  heightMode: "extreme" | "avg"; // 型態高度：頸線減最低點，或減兩底平均
}
export const DEFAULT_PARAMS: PatternParams = { breakPct: 0, confirmDays: 1, volMult: 0, heightMode: "extreme" };

export interface PatternResult {
  status: PatternStatus;
  statusDate?: string;
  neckAt: (i: number) => number; // 頸線在第 i 根的價格
  neckIdx: [number, number];
  height: number;
  target: number;
  invalid: number;
  diffPct?: number; // 兩底（兩頂）價差百分比
  diff?: number;
  formula: string;
  notes: string[];
}

export function evaluatePattern(d: Drawing, m: Mapper): PatternResult | null {
  const def = patternOf(d.meta?.pattern);
  if (!def || def.evalKind === "none") return null;
  const prm: PatternParams = { ...DEFAULT_PARAMS, ...(d.meta?.params ?? {}) };
  const I = d.pts.map((a) => m.anchorIdx(a));
  const Pp = d.pts.map((a) => a.p);
  const bars = m.bars;
  const bull = def.bull === true;
  const notes: string[] = [];
  let neckAt: (i: number) => number;
  let neckIdx: [number, number];
  let extremes: number[];
  switch (def.evalKind) {
    case "double-bottom":
    case "double-top": {
      if (I.length < 3) return null;
      const np = Pp[1];
      neckAt = () => np;
      neckIdx = [I[0], I[2]];
      extremes = [Pp[0], Pp[2]];
      break;
    }
    case "hs-top":
    case "hs-bottom": {
      if (I.length < 5) return null;
      const [a, b] = [I[1], I[3]];
      const [pa, pb] = [Pp[1], Pp[3]];
      const slope = b === a ? 0 : (pb - pa) / (b - a);
      neckAt = (i) => pa + slope * (i - a);
      neckIdx = [I[0], I[4]];
      extremes = [Pp[2]];
      if (def.evalKind === "hs-top" && !(Pp[2] > Pp[0] && Pp[2] > Pp[4])) notes.push("頭部沒有高於兩肩，請確認點選位置");
      if (def.evalKind === "hs-bottom" && !(Pp[2] < Pp[0] && Pp[2] < Pp[4])) notes.push("頭部沒有低於兩肩，請確認點選位置");
      break;
    }
    default: {
      if (I.length < 5) return null;
      const np = bull ? Math.max(Pp[1], Pp[3]) : Math.min(Pp[1], Pp[3]);
      neckAt = () => np;
      neckIdx = [I[0], I[4]];
      extremes = [Pp[0], Pp[2], Pp[4]];
    }
  }
  const lastPt = Math.max(...I);
  const neckRef = neckAt(lastPt);
  const ext = bull ? Math.min(...extremes) : Math.max(...extremes);
  const avg = extremes.reduce((a, b) => a + b, 0) / extremes.length;
  const base = prm.heightMode === "avg" ? avg : ext;
  const height = Math.abs(neckRef - base);
  const target = bull ? neckRef + height : neckRef - height;
  const formula = `型態高度＝頸線 ${neckRef.toFixed(2)} − ${prm.heightMode === "avg" ? "低（高）點平均" : bull ? "最低點" : "最高點"} ${base.toFixed(2)} 的距離 ${height.toFixed(2)}；理論目標＝頸線${bull ? "＋" : "−"}高度`;
  const r: PatternResult = { status: "等待確認", neckAt, neckIdx, height, target, invalid: ext, formula, notes };
  if (extremes.length >= 2 && (def.evalKind === "double-bottom" || def.evalKind === "double-top")) {
    r.diff = extremes[1] - extremes[0];
    r.diffPct = extremes[0] ? (r.diff / extremes[0]) * 100 : undefined;
  }
  if (I.some((i) => i < 0)) {
    r.status = "資料不足";
    notes.push("有點位落在已載入資料之前");
    return r;
  }
  if (lastPt > m.last) {
    r.status = "手動假設";
    notes.push("最後一個點位在未來區域，屬於手動假設");
    return r;
  }
  // 逐根檢查最後一點之後的收盤價
  const volMa = (j: number) => {
    if (j < 19) return null;
    let s = 0;
    for (let k = j - 19; k <= j; k++) s += bars[k].volume;
    return s / 20;
  };
  let run = 0;
  const start = Math.floor(lastPt) + 1;
  if (start > m.last) {
    notes.push("最後一點之後還沒有新的K棒");
    return r;
  }
  for (let j = start; j <= m.last; j++) {
    const b: Bar = bars[j];
    const nk = neckAt(j);
    const broke = bull ? b.close > nk * (1 + prm.breakPct / 100) : b.close < nk * (1 - prm.breakPct / 100);
    const failed = bull ? b.close < ext : b.close > ext;
    if (failed) {
      r.status = "符合失效條件";
      r.statusDate = b.time;
      notes.push(`${b.time} 收盤 ${b.close} ${bull ? "跌破" : "突破"}型態${bull ? "低點" : "高點"} ${ext}`);
      return r;
    }
    let volOk = true;
    if (prm.volMult > 0) {
      const vm = volMa(j);
      if (vm == null) {
        r.status = "資料不足";
        notes.push("計算 20 日均量的資料不足");
        return r;
      }
      volOk = b.volume >= vm * prm.volMult;
    }
    run = broke && volOk ? run + 1 : 0;
    if (run >= prm.confirmDays) {
      r.status = "符合確認條件";
      r.statusDate = b.time;
      notes.push(`${b.time} 收盤 ${b.close} ${bull ? "站上" : "跌破"}頸線${prm.confirmDays > 1 ? `（連續 ${prm.confirmDays} 天）` : ""}`);
      return r;
    }
  }
  return r;
}
