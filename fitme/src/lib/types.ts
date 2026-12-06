/** FitMe 資料型別（全部存在本機 IndexedDB） */

export type Preference = "fit" | "regular" | "loose";
export const PREF_LABEL: Record<Preference, string> = { fit: "合身", regular: "一般舒適", loose: "寬鬆 Oversize" };

/** 身體量測欄位 */
export type BodyKey = "height" | "weight" | "shoulder" | "chest" | "waist" | "hip" | "upperBody" | "leg" | "inseam" | "thigh" | "arm";

export interface BodyProfile {
  nickname: string;
  /** 公分／公斤；未填為 undefined */
  m: Partial<Record<BodyKey, number>>;
  /** 由照片估算、使用者已確認採用的欄位（仍標示為估算） */
  estimated: BodyKey[];
  preference: Preference;
  updatedAt: number;
}

/** 照片上的人體定位點（0～1 相對座標；圖左＝畫面左邊） */
export type LandmarkKey = "shoulderL" | "shoulderR" | "hipL" | "hipR" | "kneeL" | "kneeR" | "ankleL" | "ankleR";
export type Landmarks = Record<LandmarkKey, { x: number; y: number }>;

export interface BodyPhoto {
  blob: Blob;
  width: number;
  height: number;
  landmarks: Landmarks;
  /** auto：由人體輪廓估算；manual：使用者拖曳確認過 */
  landmarkSource: "template" | "silhouette" | "manual";
  /** 由人體輪廓找到的頭頂、腳底（0～1），用來換算估算尺寸 */
  bodyTop?: number;
  bodyBottom?: number;
}

export type Category = "tee" | "longTee" | "shirt" | "jacket" | "shorts" | "pants" | "skirt";
export const CATEGORY_LABEL: Record<Category, string> = { tee: "短袖上衣", longTee: "長袖上衣", shirt: "襯衫", jacket: "外套", shorts: "短褲", pants: "長褲", skirt: "裙裝" };
/** 第一版完整支援的類型 */
export const SUPPORTED: Category[] = ["tee", "pants"];
export const layerOf = (c: Category): "top" | "bottom" => (c === "shorts" || c === "pants" || c === "skirt" ? "bottom" : "top");

/** 尺寸表欄位 */
export type ChartKey = "shoulder" | "chest" | "waist" | "hip" | "length" | "sleeve" | "outseam" | "thigh" | "inseam";
export const CHART_LABEL: Record<ChartKey, string> = { shoulder: "肩寬", chest: "胸圍", waist: "腰圍", hip: "臀圍", length: "衣長", sleeve: "袖長", outseam: "褲長", thigh: "大腿圍", inseam: "褲內長" };
/** 圍度欄位：平量時才可乘以 2 */
export const GIRTH_KEYS: ChartKey[] = ["chest", "waist", "hip", "thigh"];

/** body＝人體適用尺寸；garmentFull＝衣服實際完整圍度；garmentFlat＝衣服平量（圍度為單邊寬度） */
export type MeasureType = "body" | "garmentFull" | "garmentFlat";
export const MEASURE_LABEL: Record<MeasureType, string> = { body: "人體適用尺寸", garmentFull: "衣服實際尺寸（完整圍度）", garmentFlat: "衣服平量尺寸（單邊寬度）" };
export type Stretch = "none" | "low" | "high";
export const STRETCH_LABEL: Record<Stretch, string> = { none: "無彈性", low: "微彈性", high: "高彈性" };
export type Cut = "slim" | "regular" | "oversize";
export const CUT_LABEL: Record<Cut, string> = { slim: "修身版", regular: "標準版", oversize: "寬鬆／落肩版" };

export interface SizeChart {
  unit: "cm" | "inch";
  measureType: MeasureType;
  stretch: Stretch;
  cut: Cut;
  columns: ChartKey[];
  /** 每列：尺寸名稱＋各欄文字（可為 "88" 或範圍 "86-90"） */
  rows: { size: string; values: Partial<Record<ChartKey, string>> }[];
  /** 使用者已確認數據與量法 */
  confirmed: boolean;
}

/** 圖層變形：以人物照片像素為座標 */
export interface LayerTransform {
  cx: number;
  cy: number;
  scale: number;
  sx: number;
  sy: number;
  rot: number;
  opacity: number;
}

/** 商品上的定位參考（商品去背圖像素座標） */
export interface GarmentAnchors {
  ax: number;
  ay: number;
  /** 參考寬度：上衣＝衣身寬；褲子＝腰頭寬 */
  refWidth: number;
  /** 參考長度：商品主體高度 */
  refHeight: number;
}

export type BuyStatus = "considering" | "want" | "bought" | "unfit";
export const BUY_LABEL: Record<BuyStatus, string> = { considering: "考慮中", want: "想購買", bought: "已購買", unfit: "不適合" };

export interface Garment {
  id: string;
  name: string;
  category: Category;
  color: string;
  size: string;
  brand: string;
  price: string;
  url: string;
  note: string;
  original: Blob;
  cutout: Blob;
  width: number;
  height: number;
  anchors: GarmentAnchors;
  chart?: SizeChart;
  recommended?: string;
  owned: boolean;
  fav?: { status: BuyStatus; preview?: Blob; savedAt: number; /** preview 是本機 AI 主機生成的影像 */ ai?: boolean };
  /** AI 生成用：商品照是平拍／去背商品照，或模特兒穿著照（V3.1） */
  photoType?: "flat-lay" | "model";
  createdAt: number;
}

/** 試衣間目前狀態 */
export interface Session {
  topId?: string;
  bottomId?: string;
  transforms: { top?: LayerTransform; bottom?: LayerTransform };
}

/** 儲存的 AI 穿搭照片（V3.1） */
export interface Look {
  id: string;
  blob: Blob;
  garmentIds: string[];
  engine: string;
  createdAt: number;
}
