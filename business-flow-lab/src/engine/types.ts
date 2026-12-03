/**
 * 餐飲營運流程模擬器的資料結構（第 2 版）。
 * 時間單位是「秒」（以營業開始為 0），距離單位是「公分」。
 * 流程：工作區（機具）→ 人員 → 參數 → 動態模擬 → 分析。
 */
import type { FloorLayout } from "./layout";

export type Channel = "dineIn" | "takeout" | "delivery";
export const CHANNELS: Channel[] = ["dineIn", "takeout", "delivery"];
export const CHANNEL_LABELS: Record<Channel, string> = { dineIn: "內用", takeout: "外帶", delivery: "外送" };

export type ArrivalMode = "uniform" | "random" | "burst";
export type StaffMode = "fixed" | "flex";
export type EndMode = "stopAtClose" | "finishRemaining";
export type TimeVariation = "fixed" | "triangular";

/** 流程工作站（一個步驟）。同時處理量＝工作區裡屬於這站的機具台數。 */
export interface Station {
  id: string;
  name: string;
  task: string;
  icon: string;
  /** 每張單的標準作業秒數 */
  stdSec: number;
  minSec: number;
  maxSec: number;
  /** 哪些通路的訂單會經過這站（例如包裝站只有外帶、外送） */
  channels: Record<Channel, boolean>;
  /** 積單警戒數量 */
  alertQueue: number;
}

export interface StaffMember {
  /** 唯一 ID，例如 P01 */
  id: string;
  name: string;
  /** 主要工作站；null 代表機動人員 */
  homeStationId: string | null;
  /** 附屬工作站：主要站沒事時去幫忙（依順序優先） */
  supportStationIds: string[];
  /** 自訂站位（沒事時站的位置）；沒設定就站在主要工作站的機具旁 */
  pos?: Pt;
}

/** 人員體型與行走：預設為一般成年人。 */
export interface BodySpec {
  /** 肩寬（公分），兩人中心距離小於肩寬視為碰撞 */
  shoulderCm: number;
  /** 身體前後厚度（公分），用來決定站位離機具多遠 */
  depthCm: number;
  /** 端餐行走速度（公分／秒） */
  walkCmPerSec: number;
}

export interface DemandSlot {
  start: string; // "07:00"
  end: string; // "08:00"
  /** 現場與當天線上訂單 */
  orders: number;
  /** 前一天網路預訂、這個時段取餐的單（已付款，不經過接單站） */
  preorders?: number;
}

/** 品項大類（例如主餐、飲料、點心）：每張單隨機包含哪些大類，各自在哪些工作站要做多久。 */
export interface MenuCategory {
  id: string;
  name: string;
  /** 每張單包含這類的機率（%） */
  chancePct: number;
  /** 一張單最多幾份（1～maxQty 隨機） */
  maxQty: number;
  /** 單批份數：同一站一次最多可以同時做幾份，花一批的時間（舊資料沒有時當作 1） */
  batchSize?: number;
  /** 在各工作站的製作秒數（一份）；0 或沒填＝這類不經過那站 */
  stationSec: Record<string, number>;
}

export interface OrderItem {
  catId: string;
  qty: number;
}

/** 特殊狀況：某個時間在幾分鐘內湧進一批單 */
export interface SpecialEvent {
  id: string;
  kind: "rush" | "online";
  /** 開始時間 "12:00" */
  time: string;
  count: number;
  /** 幾分鐘內全部進來（0＝同一瞬間） */
  spreadMin: number;
  /** 網路訂單湧入時是外送或外帶 */
  channel?: Channel;
}

export interface ProjectConfig {
  version: 2;
  name: string;
  openTime: string;
  closeTime: string;
  /** 目標出單時間（秒）：從接單到交給客人 */
  targetSec: number;
  seed: number;
  layout: FloorLayout;
  stations: Station[];
  staff: StaffMember[];
  staffMode: StaffMode;
  body: BodySpec;
  demand: DemandSlot[];
  slotMinutes: 30 | 60;
  arrivalMode: ArrivalMode;
  /** 舊版「瞬間爆單」設定（已改用 events，讀舊資料時自動轉換） */
  burst: { time: string; count: number };
  /** 特殊狀況（爆單、網路訂單湧入） */
  events?: SpecialEvent[];
  /** 前一天預訂單在取餐前幾分鐘開始製作 */
  preorderLeadMin?: number;
  /** 線上進單（外送平台、線上點餐自取）在取餐前幾分鐘開始製作；0＝進來就做 */
  onlineLeadMin?: number;
  /** 外帶單中線上點餐自取的比例（%）；外送一律算線上進單 */
  onlineTakeoutPct?: number;
  /** 品項大類；menuEnabled 為 true 時，路線與作業時間依單內品項決定 */
  menu?: MenuCategory[];
  menuEnabled?: boolean;
  /** 內用／外帶／外送比例（%），合計 100 */
  channelMix: Record<Channel, number>;
  timeVariation: TimeVariation;
  endMode: EndMode;
}

export interface Pt {
  x: number;
  y: number;
}

export interface StepRecord {
  /** 訂單送到這站排隊的時間；沒經過這站為 Infinity */
  arrive: number;
  /** 人員走到機具旁、開始作業的時間 */
  start: number;
  end: number;
  workSec: number;
  staffId: string;
  itemId: string;
  support: boolean;
  /** 和別張單湊成一批一起做時，帶頭那張單的 id（自己帶頭時沒有） */
  batchOf?: string;
}

/** base＝現場進單、net＝線上進單（當天）、pre＝前一天預訂、rush＝現場爆單、online＝網路訂單湧入 */
export type OrderSource = "base" | "net" | "pre" | "rush" | "online";

export interface OrderRecord {
  id: string;
  index: number;
  channel: Channel;
  /** 一般進單、前一天預訂、現場爆單、網路湧入 */
  source: OrderSource;
  /** 特殊狀況的 id（source 為 rush／online 時） */
  eventId?: string;
  arrival: number;
  /** 客人取餐時間（線上進單、前一天預訂）；送進廚房的時間＝取餐前幾分鐘 */
  pickup?: number;
  /** 單內品項（有啟用品項設定時） */
  items?: OrderItem[];
  /** 依序經過的工作站索引 */
  route: number[];
  steps: StepRecord[];
  /** 內用送到哪一桌（item id） */
  tableId: string | null;
  /** 交到客人手上（內用＝送到桌、外帶外送＝出餐完成） */
  finish: number | null;
}

/** 人員一段走路：端餐到下一站、送餐到桌、走去支援或回自己的崗位。 */
export interface StaffMove {
  staffId: string;
  start: number;
  end: number;
  path: Pt[];
  lengthCm: number;
  purpose: "carry" | "serve" | "goto" | "return";
  orderId: string | null;
}

export interface StaffWork {
  staffId: string;
  stationIndex: number;
  itemId: string;
  orderId: string;
  start: number;
  end: number;
  support: boolean;
}

export interface Collision {
  t: number;
  /** 持續秒數 */
  durationSec: number;
  at: Pt;
  staffIds: [string, string];
  /** 最近距離（公分） */
  minDistCm: number;
  kind: "collision" | "nearMiss";
}

export interface SimResult {
  config: ProjectConfig;
  closeSec: number;
  endSec: number;
  orders: OrderRecord[];
  works: StaffWork[];
  moves: StaffMove[];
  /** 每位人員的崗位位置（閒置時站的地方） */
  homes: Record<string, Pt>;
  /** 每台機具的作業站位 */
  spots: Record<string, Pt>;
  collisions: Collision[];
  anomaly: string | null;
}
