// 進銷存資料結構。所有資料只存在這台裝置的瀏覽器（IndexedDB），不需要帳號密碼。

export type ID = string;
export type Category = "食材" | "耗材";
export const CATEGORIES: Category[] = ["食材", "耗材"];

export interface Location {
  id: ID;
  name: string;
  sort: number;
}

export interface Supplier {
  id: ID;
  name: string;
  phone: string;
  taxId: string;
  /** 送貨時間，例如「週一、四 上午」 */
  deliveryTime: string;
  /** 最低配送金額 */
  minOrder: number | null;
  note: string;
}

export interface Product {
  id: ID;
  name: string;
  category: Category;
  /** 單位，例如 包、箱、公斤 */
  unit: string;
  /** 目前庫存 */
  stock: number;
  /** 進貨單價 */
  price: number;
  supplierId: ID | "";
  locationId: ID | "";
  note: string;
  /** 最低警告量：庫存 ≤ 這個數字就列入低庫存 */
  minStock: number | null;
  /** 建議補到量 */
  parLevel: number | null;
  /** 叫貨包裝量（一次叫貨的倍數） */
  packSize: number | null;
  /** 最低起訂量 */
  moq: number | null;
  createdAt: string;
  updatedAt: string;
}

/** 庫存異動：in 進貨、out 銷貨（點貨扣庫存）、adjust 盤點調整 */
export type MoveType = "in" | "out" | "adjust";

export interface Movement {
  id: ID;
  /** 同一次確認的異動共用 batch，可一起復原 */
  batch: ID;
  productId: ID;
  type: MoveType;
  /** 數量：進貨為正、銷貨為正（扣庫存）、盤點為差額（可正可負） */
  qty: number;
  /** 當時的單價 */
  unitPrice: number;
  locationId: ID | "";
  /** 業務日期 YYYY-MM-DD（台北時間） */
  date: string;
  at: string;
  note: string;
}

export interface PriceChange {
  id: ID;
  productId: ID;
  date: string;
  at: string;
  oldPrice: number;
  newPrice: number;
  source: "進貨" | "修改產品";
  /** 由哪一次進貨產生（復原時一起還原） */
  batch?: ID;
}

export interface Settings {
  id: "settings";
  /** 幾天內 */
  volatilityDays: number;
  /** 價格異動幾次以上算高波動 */
  volatilityCount: number;
}

export const DEFAULT_SETTINGS: Settings = { id: "settings", volatilityDays: 30, volatilityCount: 3 };

export interface Data {
  locations: Location[];
  suppliers: Supplier[];
  products: Product[];
  movements: Movement[];
  priceChanges: PriceChange[];
  settings: Settings;
}
