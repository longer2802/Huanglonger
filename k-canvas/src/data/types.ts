// 行情資料型別。日期一律用台北時區的交易日字串 YYYY-MM-DD。

export type Market = "TWSE" | "TPEX";
export type Timeframe = "D" | "W" | "M";

export interface Bar {
  time: string; // YYYY-MM-DD（週K、月K為該期第一個交易日）
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number; // 股數
}

export interface StockInfo {
  market: Market;
  code: string;
  name: string;
  type?: "stock" | "etf" | "other";
}

export type PriceAdjust = "raw" | "adjusted";

export interface BarsResult {
  bars: Bar[];
  source: string; // 顯示給使用者的來源名稱
  sourceKey: "twse" | "tpex" | "finmind" | "csv";
  adjust: PriceAdjust; // 目前所有線上來源都是未還原價格
  fetchedAt: number;
  notes: string[]; // 資料缺漏、停牌等說明
}

/** 可替換的行情來源介面 */
export interface MarketDataProvider {
  key: string;
  name: string;
  /** 取得日K（未還原），from/to 皆含 */
  getDaily(stock: StockInfo, from: string, to: string, signal?: AbortSignal): Promise<BarsResult>;
}
