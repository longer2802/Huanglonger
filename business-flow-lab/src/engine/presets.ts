/**
 * 餐飲業示範範本。所有數字都是示範用，可以自由修改，不代表真實店家的營運數據。
 */
import { findSpec, type FloorLayout, type LayoutItem } from "./layout";
import type { BodySpec, Channel, MenuCategory, ProjectConfig, Station, StaffMember } from "./types";

/** 工作站可選的圖示（和 components/ui.tsx 的 ICONS 一致）。 */
export const STATION_ICONS = ["ClipboardList", "Receipt", "Package", "ChefHat", "Flame", "ShoppingBag", "CupSoda", "Coffee", "Utensils", "Bike"] as const;

/** 一般成年人：肩寬 45 公分、身體厚度 25 公分、端餐行走每秒 1 公尺。 */
export const ADULT_BODY: BodySpec = { shoulderCm: 45, depthCm: 25, walkCmPerSec: 100 };

let counter = 0;
export function uid(prefix = "st") {
  counter++;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

const ALL: Record<Channel, boolean> = { dineIn: true, takeout: true, delivery: true };

function station(id: string, name: string, task: string, icon: string, std: number, min: number, max: number, channels = ALL): Station {
  return { id, name, task, icon, stdSec: std, minSec: min, maxSec: max, channels: { ...channels }, alertQueue: 5 };
}

export function newStation(index: number): Station {
  return station(uid("st"), `第${index + 1}站`, "", STATION_ICONS[index % STATION_ICONS.length], 30, 20, 45);
}

export function nextStaffId(staff: StaffMember[]) {
  let n = staff.length + 1;
  const used = new Set(staff.map((p) => p.id));
  while (used.has(`P${String(n).padStart(2, "0")}`)) n++;
  return `P${String(n).padStart(2, "0")}`;
}

function item(id: string, key: string, x: number, y: number, stationId: string | null, rot: 0 | 90 = 0, name?: string): LayoutItem {
  const s = findSpec(key)!;
  return { id, type: key, name: name ?? s.name, w: s.w, d: s.d, x, y, rot, stationId };
}

/** 早午餐店示範：8 公尺 × 6 公尺（廚房走道 120 公分），上方廚房、中間備料島、前方櫃檯與出餐檯、下方用餐區。 */
export function preset(): ProjectConfig {
  const stations = [
    station("s1", "接單結帳", "點餐、結帳、外送平台接單", "ClipboardList", 40, 25, 70),
    station("s2", "分單備料", "看單分配、備好食材", "Package", 25, 15, 40),
    station("s3", "餐點製作", "煎台、爐台製作餐點", "ChefHat", 150, 110, 210),
    station("s6", "飲料製作", "飲料吧台調製、封杯", "CupSoda", 60, 40, 90),
    station("s4", "包裝", "外帶、外送裝袋封口", "ShoppingBag", 35, 25, 50, { dineIn: false, takeout: true, delivery: true }),
    station("s5", "出餐送餐", "出餐、核對、內用送到桌", "Utensils", 15, 10, 25),
  ];
  const layout: FloorLayout = {
    widthCm: 800,
    depthCm: 600,
    aisleCm: 90,
    items: [
      item("i-fridge", "fridge2", 0, 0, null),
      item("i-griddle", "griddle", 140, 0, "s3"),
      item("i-stove", "stove", 250, 0, "s3"),
      item("i-pack", "packing", 390, 0, "s4"),
      item("i-drink", "teabar", 540, 0, "s6"),
      item("i-sink", "sink", 740, 0, null, 90),
      item("i-prep", "prep", 150, 195, "s2"),
      item("i-counter", "counter", 60, 355, "s1"),
      item("i-pass", "pass", 520, 355, "s5"),
      item("i-t1", "table4", 60, 510, null, 0, "四人桌1"),
      item("i-t2", "table4", 270, 510, null, 0, "四人桌2"),
      item("i-t3", "table4", 480, 510, null, 0, "四人桌3"),
      item("i-t4", "table2", 690, 512, null, 0, "兩人桌"),
    ],
    // 裝修：前門與照明（只標示，不擋路）
    fixtures: [
      item("f-door", "fx-door", 600, 590, null, 0, "大門"),
      item("f-l1", "fx-ceiling", 205, 120, null, 0, "廚房燈1"),
      item("f-l2", "fx-ceiling", 455, 120, null, 0, "廚房燈2"),
      item("f-l3", "fx-pendant", 300, 450, null, 0, "吊燈1"),
      item("f-l4", "fx-pendant", 520, 450, null, 0, "吊燈2"),
    ],
  };
  const staff: StaffMember[] = [
    { id: "P01", name: "櫃檯", homeStationId: "s1", supportStationIds: ["s4"] },
    { id: "P02", name: "備料", homeStationId: "s2", supportStationIds: [] },
    { id: "P03", name: "廚師A", homeStationId: "s3", supportStationIds: [] },
    { id: "P04", name: "廚師B", homeStationId: "s3", supportStationIds: [] },
    { id: "P05", name: "包裝", homeStationId: "s4", supportStationIds: [] },
    { id: "P06", name: "外場", homeStationId: "s5", supportStationIds: ["s4"] },
    { id: "P07", name: "吧台", homeStationId: "s6", supportStationIds: ["s5"] },
  ];
  return {
    version: 2,
    name: "早午餐店示範",
    openTime: "07:00",
    closeTime: "13:00",
    targetSec: 600,
    seed: 20261130,
    layout,
    stations,
    staff,
    staffMode: "fixed",
    body: { ...ADULT_BODY },
    demand: [
      { start: "07:00", end: "08:00", orders: 20 },
      { start: "08:00", end: "09:00", orders: 45 },
      { start: "09:00", end: "10:00", orders: 35 },
      { start: "10:00", end: "11:00", orders: 25 },
      { start: "11:00", end: "12:00", orders: 55, preorders: 8 },
      { start: "12:00", end: "13:00", orders: 50, preorders: 6 },
    ],
    slotMinutes: 60,
    arrivalMode: "random",
    burst: { time: "12:00", count: 15 },
    events: [{ id: "E1", kind: "online", time: "12:00", count: 12, spreadMin: 3, channel: "delivery" }],
    preorderLeadMin: 20,
    onlineLeadMin: 15,
    onlineTakeoutPct: 30,
    menuEnabled: true,
    menu: [
      { id: "m1", name: "主餐", chancePct: 85, maxQty: 2, batchSize: 1, stationSec: { s2: 20, s3: 120 } },
      { id: "m2", name: "飲料", chancePct: 60, maxQty: 2, batchSize: 1, stationSec: { s6: 60 } },
      { id: "m3", name: "點心", chancePct: 30, maxQty: 1, batchSize: 1, stationSec: { s2: 10, s3: 60 } },
    ],
    channelMix: { dineIn: 40, takeout: 40, delivery: 20 },
    timeVariation: "triangular",
    endMode: "finishRemaining",
  };
}

/** 讀舊資料時轉成新格式：舊的「瞬間爆單」進單方式轉成一筆特殊狀況 */
export function normalizeConfig(c: ProjectConfig): ProjectConfig {
  // 舊檔的品項沒有「單批份數」：當作 1
  if (c.menu?.some((m) => m.batchSize === undefined)) c = { ...c, menu: c.menu.map((m) => (m.batchSize === undefined ? { ...m, batchSize: 1 } : m)) };
  if (c.arrivalMode !== "burst") return c;
  return {
    ...c,
    arrivalMode: "uniform",
    events: [...(c.events ?? []), { id: uid("ev"), kind: "rush", time: c.burst.time, count: c.burst.count, spreadMin: 0 }],
  };
}

/** 依目前的工作站產生一份品項大類範本（主餐→製作站、飲料→飲料站…）。 */
export function defaultMenu(stations: Station[]): MenuCategory[] {
  const find = (re: RegExp) => stations.find((s) => re.test(s.name) || re.test(s.icon));
  const cook = find(/製作|廚|煎|爐|ChefHat|Flame/) ?? stations[Math.min(stations.length - 1, 1)];
  const drink = find(/飲料|吧台|咖啡|CupSoda|Coffee/);
  const prep = find(/備料|Package/);
  const sec = (pairs: [Station | undefined, number][]) => Object.fromEntries(pairs.filter(([s]) => s).map(([s, n]) => [s!.id, n]));
  return [
    { id: uid("m"), name: "主餐", chancePct: 85, maxQty: 2, batchSize: 1, stationSec: sec([[prep, 20], [cook, 120]]) },
    { id: uid("m"), name: "飲料", chancePct: 60, maxQty: 2, batchSize: 1, stationSec: sec([[drink ?? cook, 60]]) },
    { id: uid("m"), name: "點心", chancePct: 30, maxQty: 1, batchSize: 1, stationSec: sec([[cook, 60]]) },
  ];
}
