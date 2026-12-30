// 模擬K棒元件與組合範本（只放在「模擬K棒」圖層，不會改動真實行情）
export interface SimC { o: number; h: number; l: number; c: number } // 以「單位波幅 u」表示，相對前一根收盤

const k = (o: number, c: number, h: number, l: number): SimC => ({ o, c, h: Math.max(h, o, c), l: Math.min(l, o, c) });

export const SIM_SINGLE: { key: string; name: string; c: SimC }[] = [
  { key: "longred", name: "長紅K", c: k(0, 3, 3.2, -0.2) },
  { key: "longblack", name: "長黑K", c: k(0, -3, 0.2, -3.2) },
  { key: "smallred", name: "小紅K", c: k(0, 0.8, 1.1, -0.3) },
  { key: "smallblack", name: "小黑K", c: k(0, -0.8, 0.3, -1.1) },
  { key: "doji", name: "十字線", c: k(0, 0, 1, -1) },
  { key: "gravestone", name: "墓碑十字", c: k(0, 0, 2, 0) },
  { key: "dragonfly", name: "蜻蜓十字", c: k(0, 0, 0, -2) },
  { key: "hammer", name: "錘子線", c: k(0, 0.4, 0.5, -1.8) },
  { key: "invhammer", name: "倒錘線", c: k(0, 0.4, 1.8, -0.1) },
  { key: "hanging", name: "吊人線", c: k(0, -0.4, 0.1, -1.8) },
  { key: "shooting", name: "流星線", c: k(0, -0.4, 1.8, -0.5) },
  { key: "spinning", name: "紡錘線", c: k(0, 0.3, 1.2, -1.0) },
  { key: "marubozu", name: "光頭光腳K", c: k(0, 2.5, 2.5, 0) },
  { key: "longupper", name: "長上影線", c: k(0, 0.5, 2.6, -0.2) },
  { key: "longlower", name: "長下影線", c: k(0, -0.5, 0.2, -2.6) },
];

export const SIM_COMBO: { key: string; name: string; cs: SimC[] }[] = [
  { key: "bullengulf", name: "多頭吞噬", cs: [k(0, -1, 0.2, -1.2), k(-1.2, 0.4, 0.6, -1.3)] },
  { key: "bearengulf", name: "空頭吞噬", cs: [k(0, 1, 1.2, -0.2), k(1.2, -0.4, 1.3, -0.6)] },
  { key: "morning", name: "晨星", cs: [k(0, -2.2, 0.1, -2.4), k(-0.4, -0.2, 0.2, -0.8), k(0, 1.8, 2, -0.1)] },
  { key: "evening", name: "夜星", cs: [k(0, 2.2, 2.4, -0.1), k(0.4, 0.2, 0.8, -0.2), k(0, -1.8, 0.1, -2)] },
  { key: "3soldiers", name: "紅三兵", cs: [k(0, 1.2, 1.4, -0.1), k(-0.3, 1.1, 1.3, -0.4), k(-0.3, 1.2, 1.4, -0.4)] },
  { key: "3crows", name: "黑三兵", cs: [k(0, -1.2, 0.1, -1.4), k(0.3, -1.1, 0.4, -1.3), k(0.3, -1.2, 0.4, -1.4)] },
  { key: "bullharami", name: "多方孕育線", cs: [k(0, -2.4, 0.1, -2.6), k(0.9, 0.5, 1.1, -0.1)] },
  { key: "bearharami", name: "空方孕育線", cs: [k(0, 2.4, 2.6, -0.1), k(-0.9, -0.5, 0.1, -1.1)] },
  { key: "darkcloud", name: "烏雲罩頂", cs: [k(0, 2.2, 2.4, -0.1), k(0.6, -1.5, 0.7, -1.6)] },
  { key: "piercing", name: "貫穿線", cs: [k(0, -2.2, 0.1, -2.4), k(-0.6, 1.5, 1.6, -0.7)] },
  { key: "rising3", name: "上升三法", cs: [k(0, 2.4, 2.6, -0.1), k(0, -0.5, 0.2, -0.7), k(0, -0.4, 0.2, -0.6), k(0, -0.4, 0.1, -0.6), k(0, 2.6, 2.8, -0.1)] },
  { key: "falling3", name: "下降三法", cs: [k(0, -2.4, 0.1, -2.6), k(0, 0.5, 0.7, -0.2), k(0, 0.4, 0.6, -0.2), k(0, 0.4, 0.6, -0.1), k(0, -2.6, 0.1, -2.8)] },
  { key: "tweezerb", name: "雙針探底", cs: [k(0, -0.3, 0.3, -2.2), k(-0.3, 0.3, 0.5, -1.9)] },
  { key: "tweezert", name: "雙針探頂", cs: [k(0, 0.3, 2.2, -0.3), k(0.3, -0.3, 1.9, -0.5)] },
  { key: "gapup", name: "跳空缺口", cs: [k(0, 1, 1.2, -0.1), k(1.8, 2.6, 2.9, 1.6)] },
];
