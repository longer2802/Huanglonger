/**
 * 產業模板。所有數字都是示範用，可以自由修改，不代表真實店家的營運數據。
 */
import type { IndustryKey, ProjectConfig, Station, StaffMember } from "./types";

export const INDUSTRY_LABELS: Record<IndustryKey, string> = {
  breakfast: "早餐店",
  restaurant: "餐飲店",
  drinks: "飲料店",
  retail: "零售業",
  ecommerce: "電商出貨",
  manufacturing: "小型製造業",
  custom: "自訂產業",
};

export const STATION_ICONS = ["ClipboardList", "Package", "ChefHat", "ShieldCheck", "Receipt", "CupSoda", "ShoppingBag", "Truck", "Wrench", "Boxes", "Scale", "Store"] as const;

let counter = 0;
export function uid(prefix = "st") {
  counter++;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

type StationSeed = [name: string, task: string, icon: string, stdSec: number];

function makeStations(seeds: StationSeed[]): Station[] {
  return seeds.map(([name, task, icon, stdSec], i) => ({
    id: `s${i + 1}`,
    name,
    task,
    icon,
    stdSec,
    minSec: stdSec,
    maxSec: stdSec,
    equipment: 1,
    staffPerOrder: 1,
    queueCapacity: 0,
    moveSec: 0,
    alertQueue: 5,
  }));
}

/** 每站依人數產生人員，ID 依序 P01、P02…（全專案唯一）。 */
export function makeStaff(stations: Station[], perStation: number[]): StaffMember[] {
  const staff: StaffMember[] = [];
  stations.forEach((s, i) => {
    for (let k = 0; k < (perStation[i] ?? 1); k++) {
      const n = staff.length + 1;
      staff.push({ id: `P${String(n).padStart(2, "0")}`, name: `員工${n}`, homeStationId: s.id, supportStationIds: [] });
    }
  });
  return staff;
}

function base(industry: IndustryKey, name: string, seeds: StationSeed[], extra: Partial<ProjectConfig>): ProjectConfig {
  const stations = makeStations(seeds);
  const staff = makeStaff(stations, stations.map(() => 1));
  return {
    name,
    industry,
    openTime: "09:00",
    closeTime: "17:00",
    totalStaff: staff.length,
    avgTicket: 100,
    materialRate: 40,
    hourlyWage: 200,
    fixedDailyCost: 500,
    targetSec: 600,
    seed: 20261130,
    stations,
    staff,
    staffMode: "fixed",
    demand: [],
    slotMinutes: 60,
    arrivalMode: "uniform",
    burst: { time: "08:00", count: 15 },
    timeVariation: "fixed",
    endMode: "finishRemaining",
    materialStationId: stations[Math.min(1, stations.length - 1)].id,
    ...extra,
  };
}

function hourly(open: number, counts: number[]) {
  return counts.map((orders, i) => {
    const h = (x: number) => `${String(x).padStart(2, "0")}:00`;
    return { start: h(open + i), end: h(open + i + 1), orders };
  });
}

export function preset(industry: IndustryKey): ProjectConfig {
  switch (industry) {
    case "breakfast":
      return base(
        "breakfast",
        "早餐店五站示範",
        [
          ["接單與分單", "點餐、確認品項、分單", "ClipboardList", 15],
          ["原物料準備", "取料、備料", "Package", 30],
          ["餐點製作", "煎台、烤台製作餐點", "ChefHat", 90],
          ["品管與包裝", "核對餐點、包裝", "ShieldCheck", 25],
          ["結帳與出餐", "收款、交付餐點", "Receipt", 15],
        ],
        { openTime: "06:00", closeTime: "11:00", demand: hourly(6, [20, 60, 90, 40, 20]), targetSec: 600, materialStationId: "s2" },
      );
    case "restaurant":
      return base(
        "restaurant",
        "餐飲店示範",
        [
          ["點餐", "帶位、點餐", "ClipboardList", 60],
          ["備料", "取料、切配", "Package", 90],
          ["烹調", "熱炒、燉煮", "ChefHat", 240],
          ["出菜", "擺盤、送餐", "ShieldCheck", 45],
          ["結帳", "收款", "Receipt", 40],
        ],
        { openTime: "11:00", closeTime: "14:00", demand: hourly(11, [25, 45, 20]), avgTicket: 280, materialRate: 35, targetSec: 1200, fixedDailyCost: 1500, materialStationId: "s2" },
      );
    case "drinks":
      return base(
        "drinks",
        "飲料店示範",
        [
          ["點單", "點單、收款", "ClipboardList", 20],
          ["調製", "加料、搖製", "CupSoda", 45],
          ["封膜出杯", "封膜、裝袋、叫號", "ShoppingBag", 15],
        ],
        { openTime: "12:00", closeTime: "18:00", demand: hourly(12, [30, 40, 35, 45, 50, 40]), avgTicket: 65, materialRate: 30, targetSec: 300, fixedDailyCost: 800, materialStationId: "s2" },
      );
    case "retail":
      return base(
        "retail",
        "零售業示範",
        [
          ["結帳掃碼", "掃描商品", "Scale", 40],
          ["收款", "收款、發票", "Receipt", 25],
          ["包裝", "裝袋、交付", "ShoppingBag", 20],
        ],
        { openTime: "10:00", closeTime: "16:00", demand: hourly(10, [20, 30, 40, 40, 35, 25]), avgTicket: 350, materialRate: 60, targetSec: 300, fixedDailyCost: 1200, materialStationId: "s1" },
      );
    case "ecommerce":
      return base(
        "ecommerce",
        "電商出貨示範",
        [
          ["接單審核", "確認訂單", "ClipboardList", 30],
          ["揀貨", "到貨架取貨", "Boxes", 120],
          ["包裝", "裝箱、填充", "Package", 90],
          ["貼單出貨", "列印託運單", "Truck", 30],
        ],
        { openTime: "09:00", closeTime: "15:00", demand: hourly(9, [40, 30, 25, 20, 25, 30]), avgTicket: 600, materialRate: 55, targetSec: 3600, fixedDailyCost: 2000, materialStationId: "s2" },
      );
    case "manufacturing":
      return base(
        "manufacturing",
        "小型製造業示範",
        [
          ["領料", "領取原料", "Package", 120],
          ["加工", "機台加工", "Wrench", 420],
          ["組裝", "組裝零件", "Boxes", 300],
          ["檢驗", "品質檢驗", "ShieldCheck", 180],
          ["包裝入庫", "包裝、入庫", "Truck", 120],
        ],
        { openTime: "08:00", closeTime: "17:00", demand: hourly(8, [6, 6, 6, 6, 6, 6, 6, 6, 6]), avgTicket: 1500, materialRate: 45, targetSec: 7200, hourlyWage: 220, fixedDailyCost: 3000, materialStationId: "s1" },
      );
    default:
      return base("custom", "自訂專案", [["第一站", "", "ClipboardList", 60], ["第二站", "", "Package", 60], ["第三站", "", "Receipt", 60]], { demand: hourly(9, [10, 10, 10, 10, 10, 10, 10, 10]) });
  }
}

export function newStation(index: number): Station {
  return { id: uid("st"), name: `第${index + 1}站`, task: "", icon: STATION_ICONS[index % STATION_ICONS.length], stdSec: 60, minSec: 60, maxSec: 60, equipment: 1, staffPerOrder: 1, queueCapacity: 0, moveSec: 0, alertQueue: 5 };
}
