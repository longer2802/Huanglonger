// 繪圖物件資料模型。圖表物件一律以「交易日期＋K棒位移＋價格」儲存，不存螢幕座標。

/** 圖表座標：以某根K棒的日期為基準，加上位移（可為小數或未來的交易序號） */
export interface Anchor {
  d: string; // 基準K棒日期 YYYY-MM-DD
  o: number; // 相對基準K棒的位移（K棒數）。未來區域＝最後已知交易日＋未來交易序號
  p: number; // 價格
}
/** 便利貼圖層：固定在畫面位置（0~1 的比例座標） */
export interface ScreenPt {
  sx: number;
  sy: number;
}

export type Dash = "solid" | "dash" | "dot";

export interface Style {
  color: string;
  width: number;
  opacity: number;
  dash: Dash;
  fill?: string; // 背景填色
  fillOpacity?: number;
  extendL?: boolean;
  extendR?: boolean;
  showPrice?: boolean;
  fontSize?: number;
}

export interface Drawing {
  id: string;
  kind: string; // 工具種類
  layer: string; // 圖層 ID
  pts: Anchor[];
  spts?: ScreenPt[]; // 便利貼
  pr?: number[]; // 筆壓（每個點）
  style: Style;
  name?: string;
  text?: string;
  locked?: boolean;
  hidden?: boolean;
  group?: string;
  meta?: Record<string, any>;
  createdAt: number;
}

export interface Layer {
  id: string;
  name: string;
  kind: "chart" | "screen";
  visible: boolean;
  locked: boolean;
}

export const DEFAULT_LAYERS: Layer[] = [
  { id: "main", name: "分析圖層", kind: "chart", visible: true, locked: false },
  { id: "future", name: "未來劇本", kind: "chart", visible: true, locked: false },
  { id: "sim", name: "模擬K棒（非真實行情）", kind: "chart", visible: true, locked: false },
  { id: "notes", name: "便利貼（固定畫面位置）", kind: "screen", visible: true, locked: false },
];
