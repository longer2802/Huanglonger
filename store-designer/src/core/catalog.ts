/**
 * 設備模型庫（尺寸是常見參考尺寸，放進場景後都可以修改）。
 * 3D 造型由 render/builders.ts 用程式化幾何建出來，不用下載外部模型。
 */
import type { Mount } from "./types";

export interface CatItem {
  type: string;
  name: string;
  cat: string;
  w: number;
  d: number;
  h: number;
  mount: Mount;
  /** 平台：上面可以放桌上型設備（工作檯、櫃台…） */
  platform?: boolean;
  color?: string;
  color2?: string;
  /** 掛牆／吊掛物件預設離地高度 */
  y?: number;
  /** 搜尋用關鍵字 */
  kw?: string;
  /** 只在某些模式顯示 */
  modes?: string[];
  /** 座位數（多方案比較用） */
  seats?: number;
  /** 屬於大型、固定的設備 */
  solid?: boolean;
  /** 有門片，需要開門空間（空間檢查用） */
  door?: boolean;
  /** 有正面可以貼圖（燈箱、背板…） */
  surface?: boolean;
  /** 員工站在背面操作（正面朝顧客），例如收銀台、攤車 */
  opBack?: boolean;
}

export const CATEGORIES = ["廚房設備", "營業設備", "室內家具", "裝潢物件", "攤車與市集", "區域"] as const;

const S = "#c9ced1"; // 不鏽鋼
export const CATALOG: CatItem[] = [
  // ── 廚房設備
  { type: "griddle", name: "煎台", cat: "廚房設備", w: 0.75, d: 0.55, h: 0.26, mount: "top", color: S, kw: "鐵板 煎板" },
  { type: "griddle-floor", name: "落地煎台", cat: "廚房設備", w: 0.9, d: 0.7, h: 0.85, mount: "floor", color: S, solid: true, kw: "鐵板" },
  { type: "stove2", name: "雙口瓦斯爐", cat: "廚房設備", w: 0.8, d: 0.7, h: 0.8, mount: "floor", color: S, solid: true, kw: "爐台 快炒" },
  { type: "fryer", name: "炸爐", cat: "廚房設備", w: 0.4, d: 0.6, h: 0.9, mount: "floor", color: S, solid: true, kw: "油炸" },
  { type: "oven", name: "烤箱", cat: "廚房設備", w: 0.6, d: 0.55, h: 0.45, mount: "top", color: "#3b3f42", kw: "烘烤" },
  { type: "toaster", name: "烤麵包機", cat: "廚房設備", w: 0.38, d: 0.26, h: 0.22, mount: "top", color: S, kw: "吐司" },
  { type: "microwave", name: "微波爐", cat: "廚房設備", w: 0.5, d: 0.4, h: 0.3, mount: "top", color: "#e9e9e6", kw: "" },
  { type: "hood", name: "排油煙機", cat: "廚房設備", w: 1.2, d: 0.6, h: 0.5, mount: "wall", y: 1.75, color: S, kw: "抽風" },
  { type: "fridge", name: "直立式冰箱", cat: "廚房設備", w: 1.2, d: 0.7, h: 1.9, mount: "floor", color: S, solid: true, door: true, kw: "冷藏 冷凍" },
  { type: "chest", name: "臥式冰箱", cat: "廚房設備", w: 1.2, d: 0.65, h: 0.85, mount: "floor", color: "#eceeee", solid: true, kw: "冷凍櫃" },
  { type: "underfridge", name: "工作檯冰箱", cat: "廚房設備", w: 1.5, d: 0.7, h: 0.85, mount: "floor", platform: true, color: S, solid: true, door: true, kw: "檯下冰箱" },
  { type: "showcase", name: "冷藏展示櫃", cat: "廚房設備", w: 0.9, d: 0.7, h: 1.95, mount: "floor", color: "#2f3335", solid: true, door: true, kw: "飲料櫃 玻璃" },
  { type: "icemaker", name: "製冰機", cat: "廚房設備", w: 0.6, d: 0.7, h: 0.9, mount: "floor", color: S, solid: true, kw: "冰塊" },
  { type: "handsink", name: "洗手台", cat: "廚房設備", w: 0.5, d: 0.45, h: 0.85, mount: "floor", color: S, solid: true, kw: "水槽" },
  { type: "sink2", name: "雙槽洗滌台", cat: "廚房設備", w: 1.2, d: 0.6, h: 0.85, mount: "floor", color: S, solid: true, kw: "水槽 洗碗" },
  { type: "bench", name: "不鏽鋼工作檯", cat: "廚房設備", w: 1.2, d: 0.6, h: 0.85, mount: "floor", platform: true, color: S, solid: true, kw: "工作台 檯面" },
  { type: "prep", name: "備料台", cat: "廚房設備", w: 1.5, d: 0.7, h: 0.85, mount: "floor", platform: true, color: S, solid: true, kw: "工作台" },
  { type: "rack", name: "置物架", cat: "廚房設備", w: 0.9, d: 0.45, h: 1.8, mount: "floor", color: S, solid: true, kw: "層架 收納" },
  { type: "spice", name: "調味料架", cat: "廚房設備", w: 0.6, d: 0.2, h: 0.4, mount: "top", color: S, kw: "醬料" },
  { type: "coffee", name: "咖啡機", cat: "廚房設備", w: 0.6, d: 0.5, h: 0.45, mount: "top", color: "#2d2f31", kw: "義式" },
  { type: "sealer", name: "封口機", cat: "廚房設備", w: 0.35, d: 0.5, h: 0.6, mount: "top", color: "#eeeeec", kw: "飲料" },
  { type: "urn", name: "飲料桶", cat: "廚房設備", w: 0.3, d: 0.3, h: 0.45, mount: "top", color: S, kw: "茶桶 保溫" },
  { type: "cabinet", name: "收納櫃", cat: "廚房設備", w: 0.8, d: 0.45, h: 0.9, mount: "floor", platform: true, solid: true, door: true, kw: "櫃子" },
  { type: "trash", name: "垃圾桶", cat: "廚房設備", w: 0.4, d: 0.4, h: 0.7, mount: "floor", color: "#5d6b62", kw: "回收" },
  // ── 營業設備
  { type: "counter", name: "收銀台", cat: "營業設備", w: 1.4, d: 0.6, h: 1.0, mount: "floor", platform: true, solid: true, kw: "櫃台 櫃檯 點餐" , opBack: true },
  { type: "pos", name: "POS機", cat: "營業設備", w: 0.35, d: 0.3, h: 0.35, mount: "top", color: "#2b2d2f", kw: "收銀機" },
  { type: "kiosk", name: "點餐機", cat: "營業設備", w: 0.5, d: 0.4, h: 1.6, mount: "floor", color: "#f4f4f2", kw: "自助" },
  { type: "pass", name: "出餐台", cat: "營業設備", w: 1.5, d: 0.5, h: 1.0, mount: "floor", platform: true, solid: true, kw: "出餐口" , opBack: true },
  { type: "pickup", name: "取餐架", cat: "營業設備", w: 0.9, d: 0.4, h: 1.5, mount: "floor", color: "#3a3d3f", kw: "外送 取餐" },
  { type: "lightbox", name: "菜單燈箱", cat: "營業設備", w: 1.6, d: 0.08, h: 0.9, mount: "wall", y: 1.6, surface: true, kw: "菜單 價目表" },
  { type: "takeout", name: "外帶窗口", cat: "營業設備", w: 1.2, d: 0.15, h: 1.0, mount: "opening", y: 0.9, kw: "窗口" },
  { type: "display", name: "商品展示架", cat: "營業設備", w: 1.0, d: 0.4, h: 1.5, mount: "floor", solid: true, kw: "貨架" },
  // ── 室內家具
  { type: "table1", name: "單人桌", cat: "室內家具", w: 0.6, d: 0.6, h: 0.75, mount: "floor", kw: "桌子" },
  { type: "table2", name: "雙人桌", cat: "室內家具", w: 0.75, d: 0.75, h: 0.75, mount: "floor", kw: "桌子" },
  { type: "table4", name: "四人桌", cat: "室內家具", w: 1.2, d: 0.75, h: 0.75, mount: "floor", kw: "桌子" },
  { type: "longtable", name: "長桌", cat: "室內家具", w: 1.8, d: 0.75, h: 0.75, mount: "floor", kw: "桌子" },
  { type: "bar", name: "吧台", cat: "室內家具", w: 2.0, d: 0.5, h: 1.05, mount: "floor", platform: true, solid: true, kw: "高桌" , opBack: true },
  { type: "stool", name: "吧台椅", cat: "室內家具", w: 0.38, d: 0.38, h: 0.75, mount: "floor", seats: 1, kw: "高腳椅" },
  { type: "chair", name: "木椅", cat: "室內家具", w: 0.45, d: 0.45, h: 0.85, mount: "floor", seats: 1, kw: "椅子" },
  { type: "sofa", name: "沙發", cat: "室內家具", w: 1.6, d: 0.75, h: 0.8, mount: "floor", seats: 2, color: "#8aa394", kw: "卡座" },
  { type: "benchseat", name: "長椅", cat: "室內家具", w: 1.2, d: 0.4, h: 0.45, mount: "floor", seats: 2, kw: "板凳" },
  { type: "partition", name: "隔板", cat: "室內家具", w: 1.2, d: 0.05, h: 1.2, mount: "floor", kw: "屏風" },
  { type: "wallshelf", name: "層架", cat: "室內家具", w: 1.0, d: 0.25, h: 0.6, mount: "wall", y: 1.3, kw: "壁架 木架" },
  // ── 裝潢物件
  { type: "door", name: "門", cat: "裝潢物件", w: 0.9, d: 0.1, h: 2.1, mount: "opening", y: 0, kw: "出入口" },
  { type: "glassdoor", name: "玻璃門", cat: "裝潢物件", w: 1.0, d: 0.1, h: 2.2, mount: "opening", y: 0, kw: "出入口 門" },
  { type: "window", name: "窗戶", cat: "裝潢物件", w: 1.2, d: 0.1, h: 1.2, mount: "opening", y: 0.9, kw: "" },
  { type: "bigwindow", name: "落地窗", cat: "裝潢物件", w: 1.8, d: 0.1, h: 2.3, mount: "opening", y: 0.15, kw: "玻璃 窗戶" },
  { type: "glasswall", name: "玻璃隔間", cat: "裝潢物件", w: 2.0, d: 0.06, h: 2.4, mount: "floor", kw: "隔間" },
  { type: "innerwall", name: "隔間牆", cat: "裝潢物件", w: 2.0, d: 0.12, h: 2.6, mount: "floor", solid: true, kw: "牆" },
  { type: "shutter", name: "鐵捲門", cat: "裝潢物件", w: 3.0, d: 0.16, h: 2.6, mount: "opening", kw: "捲門 店面 開放" },
  { type: "pillar", name: "柱子", cat: "裝潢物件", w: 0.4, d: 0.4, h: 3.0, mount: "floor", solid: true, kw: "樑柱" },
  { type: "pendant", name: "吊燈", cat: "裝潢物件", w: 0.35, d: 0.35, h: 0.9, mount: "ceiling", kw: "燈" },
  { type: "track", name: "軌道燈", cat: "裝潢物件", w: 1.5, d: 0.1, h: 0.2, mount: "ceiling", kw: "燈" },
  { type: "walllamp", name: "壁燈", cat: "裝潢物件", w: 0.2, d: 0.2, h: 0.3, mount: "wall", y: 1.9, kw: "燈" },
  { type: "ac", name: "冷氣", cat: "裝潢物件", w: 0.9, d: 0.25, h: 0.3, mount: "wall", y: 2.4, kw: "空調" },
  { type: "clock", name: "時鐘", cat: "裝潢物件", w: 0.35, d: 0.05, h: 0.35, mount: "wall", y: 2.0, kw: "" },
  { type: "plant", name: "植栽", cat: "裝潢物件", w: 0.5, d: 0.5, h: 1.2, mount: "floor", kw: "盆栽 綠植" },
  { type: "photoframe", name: "相框", cat: "裝潢物件", w: 0.4, d: 0.03, h: 0.5, mount: "wall", y: 1.45, surface: true, kw: "照片 相片 畫框 圓形 方形" },
  { type: "painting", name: "壁畫", cat: "裝潢物件", w: 0.8, d: 0.03, h: 0.6, mount: "wall", y: 1.4, surface: true, kw: "海報 畫框" },
  { type: "curtain", name: "窗簾", cat: "裝潢物件", w: 1.4, d: 0.08, h: 1.8, mount: "wall", y: 0.4, kw: "" },
  { type: "sign", name: "店面招牌", cat: "裝潢物件", w: 3.0, d: 0.15, h: 0.8, mount: "facade", y: 2.45, kw: "看板 Logo" },
  { type: "bladesign", name: "圓形側招牌", cat: "裝潢物件", w: 0.6, d: 0.08, h: 0.6, mount: "facade", y: 2.3, kw: "側招" },
  { type: "menuboard", name: "立牌菜單", cat: "裝潢物件", w: 0.6, d: 0.5, h: 1.2, mount: "floor", surface: true, kw: "A字板 黑板" },
  { type: "awning", name: "遮雨棚", cat: "裝潢物件", w: 3.0, d: 1.0, h: 0.45, mount: "facade", y: 2.2, kw: "雨遮" },
  { type: "doorplate", name: "門牌", cat: "裝潢物件", w: 0.36, d: 0.02, h: 0.24, mount: "facade", y: 1.55, kw: "門牌 號碼 營業時間 招牌" },
  { type: "outlamp", name: "外牆燈", cat: "裝潢物件", w: 0.3, d: 0.4, h: 0.35, mount: "facade", y: 2.6, kw: "招牌燈 鵝頸燈 壁燈 燈籠" },
  { type: "doormat", name: "腳踏墊", cat: "裝潢物件", w: 0.9, d: 0.6, h: 0.015, mount: "floor", color: "#4a4038", kw: "地墊 門墊" },
  { type: "outtable", name: "戶外座位", cat: "裝潢物件", w: 0.7, d: 0.7, h: 0.75, mount: "floor", seats: 2, kw: "陽傘 戶外桌" },
  // ── 攤車與市集
  { type: "cart", name: "攤車", cat: "攤車與市集", w: 1.8, d: 0.9, h: 0.95, mount: "floor", platform: true, solid: true, kw: "攤車 餐車" , opBack: true },
  { type: "minifridge", name: "小冰箱（玻璃門）", cat: "攤車與市集", w: 0.55, d: 0.55, h: 1.0, mount: "floor", solid: true, door: true, kw: "飲料櫃 冷藏 冰箱" },
  { type: "cooler", name: "冰桶", cat: "攤車與市集", w: 0.6, d: 0.38, h: 0.42, mount: "floor", kw: "保冷箱 冰箱" },
  { type: "foldtable", name: "摺疊桌", cat: "攤車與市集", w: 0.8, d: 0.6, h: 0.7, mount: "floor", seats: 0, kw: "小桌 桌子" },
  { type: "plasticstool", name: "塑膠椅", cat: "攤車與市集", w: 0.32, d: 0.32, h: 0.45, mount: "floor", seats: 1, kw: "板凳 椅子" },
  { type: "umbrella", name: "大陽傘", cat: "攤車與市集", w: 2.0, d: 2.0, h: 2.3, mount: "floor", kw: "遮陽傘" },
  { type: "flag", name: "廣告旗", cat: "攤車與市集", w: 0.5, d: 0.4, h: 2.6, mount: "floor", kw: "旗幟 羽毛旗" },
  { type: "queue", name: "排隊欄柱", cat: "攤車與市集", w: 1.6, d: 0.35, h: 0.95, mount: "floor", kw: "伸縮欄 排隊 動線" },
  { type: "foodtruck", name: "行動餐車", cat: "攤車與市集", w: 4.2, d: 1.9, h: 2.5, mount: "floor", solid: true, kw: "餐車 貨車" },
  { type: "tent", name: "帳篷", cat: "攤車與市集", w: 3.0, d: 3.0, h: 2.6, mount: "floor", kw: "棚子 市集" },
  { type: "booth-table", name: "展示桌（含桌巾）", cat: "攤車與市集", w: 1.8, d: 0.6, h: 0.75, mount: "floor", platform: true, solid: true, surface: true, kw: "桌巾 摺疊桌" , opBack: true },
  { type: "booth-rack", name: "展示架", cat: "攤車與市集", w: 0.9, d: 0.45, h: 1.6, mount: "floor", solid: true, kw: "架子" },
  { type: "backdrop", name: "背板", cat: "攤車與市集", w: 2.8, d: 0.08, h: 2.2, mount: "floor", surface: true, kw: "背景板 輸出" },
  { type: "banner", name: "品牌布條", cat: "攤車與市集", w: 2.0, d: 0.02, h: 0.5, mount: "floor", y: 2.0, surface: true, kw: "布條 旗幟" },
  { type: "stringlights", name: "燈串", cat: "攤車與市集", w: 3.0, d: 0.05, h: 0.3, mount: "floor", y: 2.3, kw: "燈泡" },
  { type: "goods", name: "商品展示", cat: "攤車與市集", w: 0.4, d: 0.3, h: 0.25, mount: "top", kw: "商品 陳列" },
  { type: "gastank", name: "瓦斯桶（20 公斤）", cat: "攤車周邊", w: 0.32, d: 0.32, h: 0.75, mount: "floor", color: "#3f7fbf", kw: "瓦斯 鋼瓶 桶裝瓦斯" },
  { type: "gastank-s", name: "瓦斯桶（4 公斤）", cat: "攤車周邊", w: 0.24, d: 0.24, h: 0.5, mount: "floor", color: "#d9a53a", kw: "瓦斯 小鋼瓶" },
  { type: "quickstove", name: "快速爐（落地架）", cat: "攤車周邊", w: 0.45, d: 0.45, h: 0.5, mount: "floor", color: "#2b2d2f", kw: "爐子 瓦斯爐 湯鍋" },
  { type: "bucket", name: "水桶", cat: "攤車周邊", w: 0.32, d: 0.32, h: 0.38, mount: "floor", color: "#3a8ad6", kw: "水 桶子" },
  { type: "watertank", name: "儲水桶（有水龍頭）", cat: "攤車周邊", w: 0.35, d: 0.35, h: 0.5, mount: "top", color: "#5aa3e0", kw: "水 洗手 水龍頭" },
  { type: "washstand", name: "簡易洗手台（攜帶式）", cat: "攤車周邊", w: 0.45, d: 0.4, h: 0.85, mount: "floor", color: "#e9ecee", kw: "洗手 水槽" },
  { type: "basket", name: "塑膠籃（收納）", cat: "攤車周邊", w: 0.5, d: 0.35, h: 0.3, mount: "floor", color: "#d9583a", kw: "收納 籃子 菜籃" },
  { type: "cassette", name: "卡式爐", cat: "攤車周邊", w: 0.34, d: 0.28, h: 0.12, mount: "top", color: "#2b2d2f", kw: "瓦斯爐 小爐" },
  { type: "potstock", name: "湯鍋", cat: "攤車周邊", w: 0.4, d: 0.4, h: 0.3, mount: "top", color: "#c9ced2", kw: "鍋子 滷味 湯" },
  { type: "cashbox", name: "收銀區", cat: "攤車與市集", w: 0.6, d: 0.45, h: 0.75, mount: "floor", platform: true, kw: "收銀" , opBack: true },
  // ── 區域（平面圖標示用）
  { type: "zone-work", name: "工作區域", cat: "區域", w: 2.0, d: 2.0, h: 0.005, mount: "floor", color: "#c5a47e", kw: "廚房 內場" },
  { type: "zone-guest", name: "顧客區域", cat: "區域", w: 2.0, d: 2.0, h: 0.005, mount: "floor", color: "#8fb3a1", kw: "用餐 外場" },
  { type: "custom", name: "自訂設備", cat: "我的設備", w: 0.6, d: 0.6, h: 0.9, mount: "floor", kw: "" },
];

export const CAT_MAP = new Map(CATALOG.map((c) => [c.type, c]));
export const spec = (type: string): CatItem => CAT_MAP.get(type) ?? (CAT_MAP.get("custom") as CatItem);

export const isZone = (type: string) => type.startsWith("zone-");
export const isLight = (type: string) => ["pendant", "track", "walllamp", "stringlights", "outlamp"].includes(type);
export const isSeat = (type: string) => (spec(type).seats ?? 0) > 0;
export const isTable = (type: string) => ["table1", "table2", "table4", "longtable", "bar", "outtable", "booth-table"].includes(type);

export function searchCatalog(q: string, cat?: string) {
  const s = q.trim().toLowerCase();
  return CATALOG.filter((c) => c.type !== "custom" && (!cat || c.cat === cat) && (!s || c.name.includes(s) || (c.kw ?? "").includes(s) || c.type.includes(s)));
}
