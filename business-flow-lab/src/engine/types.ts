/**
 * 創業營運流程模擬器的資料結構。
 * 時間單位一律是「秒」，以營業開始時間為 0。
 * 第一版每張訂單是一個完整製作單位；OrderRecord 以「站別步驟」記錄，
 * 未來要擴充多產品、分單、平行製作與合流包裝時，可在 steps 加上路線與子單資訊。
 */

import type { FloorLayout } from "./layout";

export type IndustryKey = "breakfast" | "restaurant" | "drinks" | "retail" | "ecommerce" | "manufacturing" | "custom";
export type ArrivalMode = "uniform" | "random" | "burst";
export type StaffMode = "fixed" | "flex";
export type EndMode = "stopAtClose" | "finishRemaining";
export type TimeVariation = "fixed" | "triangular";

export interface Station {
  id: string;
  name: string;
  task: string;
  icon: string;
  /** 標準作業秒數（每張訂單在這站的處理時間） */
  stdSec: number;
  minSec: number;
  maxSec: number;
  /** 設備可同時處理數量（獨立作業設備數） */
  equipment: number;
  /** 每筆訂單所需人員數量 */
  staffPerOrder: number;
  /** 等候區容量，0 代表不限 */
  queueCapacity: number;
  /** 移動至下一站所需秒數 */
  moveSec: number;
  /** 積單警戒數量 */
  alertQueue: number;
}

export interface StaffMember {
  /** 唯一 ID，例如 P01 */
  id: string;
  name: string;
  /** 固定工作站；null 代表機動人員（沒有固定站） */
  homeStationId: string | null;
  /** 機動支援模式下，可以支援的其他工作站 */
  supportStationIds: string[];
}

export interface DemandSlot {
  start: string; // "06:00"
  end: string; // "07:00"
  orders: number;
}

export interface ProjectConfig {
  name: string;
  industry: IndustryKey;
  openTime: string;
  closeTime: string;
  totalStaff: number;
  avgTicket: number;
  /** 原物料成本率（%） */
  materialRate: number;
  hourlyWage: number;
  fixedDailyCost: number;
  /** 目標出單時間（秒） */
  targetSec: number;
  seed: number;
  stations: Station[];
  staff: StaffMember[];
  staffMode: StaffMode;
  demand: DemandSlot[];
  slotMinutes: 30 | 60;
  arrivalMode: ArrivalMode;
  burst: { time: string; count: number };
  timeVariation: TimeVariation;
  endMode: EndMode;
  /** 原物料成本在訂單進入這一站時認列 */
  materialStationId: string;
  /** 工作區平面配置（不影響模擬計算） */
  layout?: FloorLayout;
}

export type OrderStatus = "pending" | "waiting" | "processing" | "blocked" | "moving" | "done";

export interface StepRecord {
  /** 抵達（進入等候區）時間 */
  arrive: number;
  /** 開始作業時間 */
  start: number;
  /** 作業完成時間 */
  end: number;
  /** 離開這站的時間（下一站等候區滿時，會晚於 end，中間是阻塞時間） */
  depart: number;
  /** 作業秒數（實際抽到的） */
  workSec: number;
  /** 這站做這張單的人員 */
  staffIds: string[];
  /** 是否由機動支援人員處理 */
  support: boolean;
}

export interface OrderRecord {
  id: string;
  index: number;
  amount: number;
  arrival: number;
  steps: StepRecord[];
  /** 出單時間（最後一站完成），沒完成是 null */
  finish: number | null;
}

export interface StaffInterval {
  staffId: string;
  stationIndex: number;
  orderId: string;
  start: number;
  end: number;
  support: boolean;
}

export type SimEventType =
  | "arrival"
  | "queue"
  | "start"
  | "staff-acquire"
  | "equipment-acquire"
  | "complete-step"
  | "staff-release"
  | "equipment-release"
  | "block"
  | "unblock"
  | "move"
  | "order-complete"
  | "close"
  | "end";

export interface SimEvent {
  t: number;
  type: SimEventType;
  orderId?: string;
  station?: number;
  staffIds?: string[];
}

export interface SimResult {
  config: ProjectConfig;
  /** 營業時間長度（秒） */
  closeSec: number;
  /** 模擬實際結束時間（秒）。打烊即停止＝closeSec；完成剩餘訂單＝最後出單時間 */
  endSec: number;
  orders: OrderRecord[];
  staffIntervals: StaffInterval[];
  events: SimEvent[];
  /** 無法清空訂單時的原因 */
  anomaly: string | null;
}
