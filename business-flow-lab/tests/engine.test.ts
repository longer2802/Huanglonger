import { describe, expect, it } from "vitest";
import { maxOrdersPerHour } from "../src/engine/capacity";
import { detectCollisions } from "../src/engine/collisions";
import { buildReport } from "../src/engine/metrics";
import { buildGrid, findPath } from "../src/engine/path";
import { ADULT_BODY, preset } from "../src/engine/presets";
import { checkLayout, doorSwing, rectOf, rotateItemInPlace, rotateLayoutCW } from "../src/engine/layout";
import { canJoinBatch, generateArrivals, prepare, simulate, workSeconds } from "../src/engine/simulate";
import type { ProjectConfig, StaffMove } from "../src/engine/types";
import { validateConfig } from "../src/engine/validate";

const demo = () => preset();

/** 一站、一台機具的最小場地（方便算時間）。 */
function tiny(over: Partial<ProjectConfig> = {}): ProjectConfig {
  const c = demo();
  return {
    ...c,
    stations: [{ ...c.stations[0], stdSec: 60, minSec: 60, maxSec: 60 }],
    staff: [{ id: "P01", name: "A", homeStationId: "s1", supportStationIds: [] }],
    layout: { widthCm: 400, depthCm: 300, aisleCm: 90, items: [{ id: "a", type: "counter", name: "櫃檯", w: 120, d: 60, x: 140, y: 0, rot: 0, stationId: "s1" }] },
    channelMix: { dineIn: 0, takeout: 100, delivery: 0 },
    timeVariation: "fixed",
    demand: c.demand.map(({ preorders: _p, ...d }) => d),
    events: [],
    menuEnabled: false,
    ...over,
  };
}

describe("模擬引擎（工作區＋人員走動）", () => {
  it("示範店可以直接模擬：全部出餐、沒有錯誤", () => {
    const c = demo();
    expect(validateConfig(c).errors).toEqual([]);
    const r = simulate(c);
    expect(r.anomaly).toBeNull();
    expect(r.orders.length).toBe(230 + 14 + 12);
    expect(r.orders.every((o) => o.finish !== null)).toBe(true);
    expect(r.moves.length).toBeGreaterThan(0);
  });

  it("同一組設定＋種子 → 完全相同的結果", () => {
    const a = simulate(demo());
    const b = simulate(demo());
    expect(JSON.stringify(a.orders)).toBe(JSON.stringify(b.orders));
    expect(a.collisions).toEqual(b.collisions);
  });

  it("改人員不會改變訂單序列與通路", () => {
    const c = demo();
    const d = structuredClone(c);
    d.staff.push({ id: "P07", name: "多一人", homeStationId: "s3", supportStationIds: [] });
    expect(generateArrivals(d)).toEqual(generateArrivals(c));
    expect(simulate(d).orders.map((o) => o.channel)).toEqual(simulate(c).orders.map((o) => o.channel));
  });

  it("內用不經過包裝、送到桌位；外帶外送經過包裝", () => {
    const c = demo();
    const r = simulate(c);
    const pack = c.stations.findIndex((s) => s.id === "s4");
    const last = c.stations.length - 1;
    const dine = r.orders.find((o) => o.channel === "dineIn")!;
    const take = r.orders.find((o) => o.channel === "takeout")!;
    expect(dine.route).not.toContain(pack);
    expect(take.route).toContain(pack);
    expect(dine.tableId).not.toBeNull();
    expect(r.moves.some((m) => m.purpose === "serve" && m.orderId === dine.id)).toBe(true);
    expect(dine.finish!).toBeGreaterThan(dine.steps[last].end);
    expect(take.finish).toBe(take.steps[last].end);
  });

  it("一站的同時處理量＝這站的機具台數", () => {
    const one = tiny();
    const two = tiny({
      staff: [...tiny().staff, { id: "P02", name: "B", homeStationId: "s1", supportStationIds: [] }],
      layout: { ...tiny().layout, items: [...tiny().layout.items, { id: "b", type: "counter", name: "櫃檯2", w: 120, d: 60, x: 140, y: 240, rot: 0, stationId: "s1" }] },
    });
    const arr = [0, 0, 0, 0];
    const r1 = simulate(one, { arrivals: arr });
    const r2 = simulate(two, { arrivals: arr });
    const maxConcurrent = (r: typeof r1) => Math.max(...r.orders.map((o) => r.orders.filter((x) => x.steps[0].start <= o.steps[0].start && x.steps[0].end > o.steps[0].start).length));
    expect(maxConcurrent(r1)).toBe(1);
    expect(maxConcurrent(r2)).toBe(2);
    const last = (r: typeof r1) => Math.max(...r.orders.map((o) => o.finish!));
    expect(last(r1)).toBeGreaterThan(last(r2));
  });

  it("走路時間算進出餐時間：出餐檯放得越遠，出餐越久", () => {
    const near = demo();
    const far = structuredClone(near);
    far.layout.items = far.layout.items.map((it) => (it.id === "i-pass" ? { ...it, x: 10, y: 355 } : it.id === "i-counter" ? { ...it, x: 600 } : it));
    const a = buildReport(simulate(near));
    const b = buildReport(simulate(far));
    expect(b.walkM).toBeGreaterThan(a.walkM);
  });

  it("走路路線會繞過機具，不會穿過去", () => {
    const layout = { widthCm: 400, depthCm: 300, aisleCm: 90, items: [{ id: "w", type: "custom", name: "牆", w: 40, d: 220, x: 180, y: 0, rot: 0 as const, stationId: null }] };
    const g = buildGrid(layout, ADULT_BODY);
    const p = findPath(g, { x: 60, y: 60 }, { x: 340, y: 60 });
    expect(p.blocked).toBe(false);
    // 直線 280 公分會穿過牆；繞到牆下方要走 400 公分以上
    expect(p.lengthCm).toBeGreaterThan(400);
    expect(p.points.some((q) => q.y > 220)).toBe(true);
  });

  it("碰撞偵測：兩人在窄處交錯會被記錄，距離夠遠就不會", () => {
    const mv = (id: string, a: [number, number], b: [number, number]): StaffMove => ({ staffId: id, start: 0, end: 4, path: [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }], lengthCm: 400, purpose: "carry", orderId: null });
    const homes = { A: { x: 0, y: 100 }, B: { x: 400, y: 100 } };
    const head = detectCollisions(["A", "B"], homes, [mv("A", [0, 100], [400, 100]), mv("B", [400, 100], [0, 100])], ADULT_BODY, 10);
    expect(head.some((x) => x.kind === "collision")).toBe(true);
    const apart = detectCollisions(["A", "B"], homes, [mv("A", [0, 0], [400, 0]), mv("B", [400, 200], [0, 200])], ADULT_BODY, 10);
    expect(apart).toEqual([]);
  });

  it("機動支援：自己站沒事的人會走去支援，並記錄為支援", () => {
    const c = demo();
    c.staffMode = "flex";
    c.staff = c.staff.map((p) => (p.id === "P06" ? { ...p, supportStationIds: ["s3"] } : p));
    const r = simulate(c);
    expect(r.works.some((w) => w.staffId === "P06" && w.support && w.stationIndex === 2)).toBe(true);
    expect(r.moves.some((m) => m.staffId === "P06" && m.purpose === "goto")).toBe(true);
  });

  it("打烊即停止 vs 做完剩餘的單", () => {
    const stop = simulate({ ...demo(), endMode: "stopAtClose" });
    const finish = simulate(demo());
    expect(stop.endSec).toBe(stop.closeSec);
    expect(stop.orders.some((o) => o.finish === null)).toBe(true);
    expect(finish.endSec).toBeGreaterThan(finish.closeSec);
  });

  it("最大接單量：多一台煎台＋一位廚師，接單量提高；不超過理論上限太多", () => {
    const a = demo();
    const b = structuredClone(a);
    b.layout.items.push({ id: "g2", type: "griddle", name: "煎台2", w: 90, d: 70, x: 540, y: 0, rot: 0, stationId: "s3" });
    b.staff.push({ id: "P07", name: "廚師C", homeStationId: "s3", supportStationIds: [] });
    const ca = maxOrdersPerHour(a);
    const cb = maxOrdersPerHour(b);
    expect(ca.perHour).toBeGreaterThan(30);
    expect(cb.perHour).toBeGreaterThan(ca.perHour);
    expect(ca.perHour).toBeLessThanOrEqual(Math.ceil(ca.theoretical * 1.05));
  });

  it("參數檢查：站沒有機具、人員 ID 重複、通路比例不等於 100% 都擋下", () => {
    const c = demo();
    c.layout.items = c.layout.items.filter((it) => it.stationId !== "s4");
    c.staff[1] = { ...c.staff[1], id: "P01" };
    c.channelMix = { dineIn: 50, takeout: 30, delivery: 10 };
    const v = validateConfig(c);
    expect(v.errors.some((e) => e.includes("沒有機具"))).toBe(true);
    expect(v.errors.some((e) => e.includes("重複"))).toBe(true);
    expect(v.errors.some((e) => e.includes("合計要 100%"))).toBe(true);
    expect(v.step).toBe(1);
  });

  it("人員站位不會站在機具裡", () => {
    const c = demo();
    const P = prepare(c);
    for (const p of P.homes.values()) for (const it of c.layout.items) {
      const inside = p.x > it.x && p.x < it.x + (it.rot ? it.d : it.w) && p.y > it.y && p.y < it.y + (it.rot ? it.w : it.d);
      expect(inside).toBe(false);
    }
  });

  it("旋轉場地：寬深互換、機具都還在場內、轉四次回到原樣", () => {
    const l = { ...demo().layout, aisles: [{ id: "a1", name: "走道1", x: 300, y: 100, w: 120, d: 300 }] };
    const r = rotateLayoutCW(l);
    expect([r.widthCm, r.depthCm]).toEqual([600, 800]);
    expect(checkLayout(r).issues.filter((x) => x.kind === "outside" || x.kind === "overlap")).toEqual([]);
    expect(r.aisles![0]).toMatchObject({ w: 300, d: 120 });
    expect(rotateLayoutCW(rotateLayoutCW(rotateLayoutCW(r)))).toEqual(l);
  });

  it("機具原地旋轉：中心不動、寬深互換", () => {
    const t = { id: "t", type: "table4", name: "四人桌", w: 120, d: 75, x: 100, y: 200, rot: 0 as const, stationId: null };
    const r = rotateItemInPlace(t);
    const a = rectOf(t);
    const b = rectOf(r);
    expect([b.x2 - b.x1, b.y2 - b.y1]).toEqual([75, 120]);
    expect(Math.abs((a.x1 + a.x2) / 2 - (b.x1 + b.x2) / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs((a.y1 + a.y2) / 2 - (b.y1 + b.y2) / 2)).toBeLessThanOrEqual(1);
    expect(rotateItemInPlace(r)).toMatchObject({ x: 100, y: 200, rot: 180 });
    expect(rotateItemInPlace(rotateItemInPlace(rotateItemInPlace(r)))).toMatchObject({ x: 100, y: 200, rot: 0 });
  });

  it("裝修：隔間牆會擋路（要繞過去），門開門空間被擋會提醒", () => {
    const open = { widthCm: 400, depthCm: 300, aisleCm: 90, items: [] };
    const wall = { ...open, fixtures: [{ id: "w", type: "fx-wall", name: "隔間牆", w: 12, d: 240, x: 194, y: 0, rot: 0 as const, stationId: null }] };
    const direct = findPath(buildGrid(open, ADULT_BODY), { x: 60, y: 60 }, { x: 340, y: 60 });
    const around = findPath(buildGrid(wall, ADULT_BODY), { x: 60, y: 60 }, { x: 340, y: 60 });
    expect(around.lengthCm).toBeGreaterThan(direct.lengthCm + 200);
    const door = { ...open, items: [{ id: "t", type: "table4", name: "四人桌", w: 120, d: 75, x: 150, y: 200, rot: 0 as const, stationId: null }], fixtures: [{ id: "d", type: "fx-door", name: "大門", w: 90, d: 10, x: 160, y: 290, rot: 0 as const, stationId: null }] };
    expect(checkLayout(door).issues.some((x) => x.kind === "door")).toBe(true);
    expect(checkLayout({ ...door, items: [] }).issues).toEqual([]);
  });

  it("門：0° 往上開、180° 往下開（可以超出場地）、鏡像換鉸鏈；旋轉 180° 位置不變", () => {
    const d = { id: "d", type: "fx-door", name: "門", w: 90, d: 10, x: 100, y: 590, rot: 0 as const, stationId: null };
    const up = doorSwing(d)!;
    expect(up.area.y1).toBeCloseTo(500);
    expect(up.leaves[0].hinge.x).toBe(100);
    const down = doorSwing(rotateItemInPlace(d, 180))!;
    expect(down.area.y2).toBeCloseTo(690);
    expect(rotateItemInPlace(d, 180)).toMatchObject({ x: 100, y: 590, rot: 180 });
    expect(doorSwing({ ...d, flip: true })!.leaves[0].hinge.x).toBe(190);
    // 往外開的門不算超出場地
    expect(checkLayout({ widthCm: 400, depthCm: 600, aisleCm: 90, items: [], fixtures: [{ ...d, rot: 180 }] }).issues).toEqual([]);
  });

  it("前一天預訂單：提前進場、跳過接單站、算在外帶", () => {
    const c = tiny({
      stations: [
        { ...demo().stations[0], stdSec: 30, minSec: 30, maxSec: 30 },
        { ...demo().stations[1], stdSec: 30, minSec: 30, maxSec: 30 },
      ],
      demand: [{ start: "08:00", end: "09:00", orders: 0, preorders: 6 }],
      preorderLeadMin: 15,
    });
    const arr = generateArrivals(c);
    expect(arr.length).toBe(6);
    expect(arr.every((a) => a.source === "pre" && a.channel === "takeout")).toBe(true);
    // 08:00 時段（開店後 3600 秒）提前 15 分鐘開始
    expect(Math.min(...arr.map((a) => a.t))).toBeLessThan(3600);
    const r = simulate({ ...c, layout: { ...c.layout, items: [...c.layout.items, { id: "b", type: "counter", name: "備料台", w: 120, d: 60, x: 140, y: 240, rot: 0, stationId: "s2" }] } });
    expect(r.orders.every((o) => o.source === "pre" && !o.route.includes(0))).toBe(true);
  });

  it("特殊狀況：網路湧入是外送、在指定時間的幾分鐘內進來", () => {
    const c = tiny({ demand: [{ start: "07:00", end: "08:00", orders: 0 }], events: [{ id: "E1", kind: "online", time: "07:30", count: 9, spreadMin: 3, channel: "delivery" }] });
    const arr = generateArrivals(c);
    expect(arr.length).toBe(9);
    expect(arr.every((a) => a.source === "online" && a.channel === "delivery" && a.eventId === "E1")).toBe(true);
    expect(arr.every((a) => a.t >= 1800 && a.t <= 1800 + 180)).toBe(true);
    const rush = generateArrivals(tiny({ demand: [], events: [{ id: "R", kind: "rush", time: "07:10", count: 5, spreadMin: 0 }] }));
    expect(rush.length).toBe(5);
    expect(rush.every((a) => a.source === "rush" && a.t === 600)).toBe(true);
  });

  it("人員自訂站位：沒事時站在拖曳的位置", () => {
    const c = tiny({ staff: [{ id: "P01", name: "A", homeStationId: "s1", supportStationIds: [], pos: { x: 300, y: 200 } }] });
    const h = prepare(c).homes.get("P01")!;
    expect(Math.hypot(h.x - 300, h.y - 200)).toBeLessThan(30);
  });

  it("附屬工作站：不必切換模式，主要站沒事就會去支援", () => {
    const c = demo();
    expect(c.staffMode).toBe("fixed");
    const r = simulate(c);
    expect(r.works.some((w) => w.support && (w.staffId === "P01" || w.staffId === "P06"))).toBe(true);
  });

  it("舊版瞬間爆單設定會轉成特殊狀況", async () => {
    const { normalizeConfig } = await import("../src/engine/presets");
    const old = { ...demo(), arrivalMode: "burst" as const, events: undefined };
    const n = normalizeConfig(old);
    expect(n.arrivalMode).toBe("uniform");
    expect(n.events?.[0]).toMatchObject({ kind: "rush", time: old.burst.time, count: old.burst.count });
  });

  it("品項大類：每張單隨機帶品項；有飲料才去飲料站，製作時間依品項加總", () => {
    const c = demo();
    const r = simulate(c);
    const drinkJ = c.stations.findIndex((s) => s.id === "s6");
    const cookJ = c.stations.findIndex((s) => s.id === "s3");
    expect(r.orders.every((o) => o.items && o.items.length > 0)).toBe(true);
    const withDrink = r.orders.filter((o) => o.items!.some((i) => i.catId === "m2"));
    const noDrink = r.orders.filter((o) => !o.items!.some((i) => i.catId === "m2"));
    expect(withDrink.length).toBeGreaterThan(0);
    expect(noDrink.length).toBeGreaterThan(0);
    expect(withDrink.every((o) => o.route.includes(drinkJ))).toBe(true);
    expect(noDrink.every((o) => !o.route.includes(drinkJ))).toBe(true);
    // 只有飲料的單不經過製作站
    const onlyDrink = r.orders.filter((o) => o.items!.every((i) => i.catId === "m2"));
    expect(onlyDrink.every((o) => !o.route.includes(cookJ))).toBe(true);
    // 固定時間：主餐 2 份＋點心 1 份 → 120×1.5＋60＝240 秒
    const f = { ...c, timeVariation: "fixed" as const };
    expect(workSeconds(f, 0, cookJ, [{ catId: "m1", qty: 2 }, { catId: "m3", qty: 1 }])).toBe(240);
    expect(workSeconds(f, 0, drinkJ, [{ catId: "m1", qty: 1 }])).toBe(0);
    // 品項出現比例大致符合機率
    const share = withDrink.length / r.orders.length;
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.75);
  });

  it("關閉品項大類時，每張單照各站標準時間、經過所有站", () => {
    const c = { ...demo(), menuEnabled: false };
    const r = simulate(c);
    expect(r.orders.every((o) => !o.items)).toBe(true);
    const dine = r.orders.find((o) => o.channel === "dineIn")!;
    expect(dine.route).toContain(c.stations.findIndex((s) => s.id === "s6"));
  });

  it("共用機具：兩站都能用同一台，但同一時間只有一站在用", () => {
    const base = demo();
    const c = tiny({
      stations: [
        { ...base.stations[0], stdSec: 60, minSec: 60, maxSec: 60 },
        { ...base.stations[1], stdSec: 60, minSec: 60, maxSec: 60 },
      ],
      staff: [
        { id: "P01", name: "A", homeStationId: "s1", supportStationIds: [] },
        { id: "P02", name: "B", homeStationId: "s2", supportStationIds: [] },
      ],
      layout: { widthCm: 400, depthCm: 300, aisleCm: 90, items: [{ id: "a", type: "counter", name: "工作台", w: 120, d: 60, x: 140, y: 0, rot: 0, stationId: "s1", shareStationIds: ["s2"] }] },
      demand: [{ start: "07:00", end: "08:00", orders: 20 }],
    });
    expect(validateConfig(c).errors).toEqual([]);
    const r = simulate(c);
    expect(r.anomaly).toBeNull();
    expect(r.orders.every((o) => o.finish !== null)).toBe(true);
    const ws = r.works.filter((w) => w.itemId === "a").sort((x, y) => x.start - y.start);
    expect(new Set(ws.map((w) => w.stationIndex))).toEqual(new Set([0, 1]));
    for (let k = 1; k < ws.length; k++) expect(ws[k].start).toBeGreaterThanOrEqual(ws[k - 1].end - 1e-6);
  });

  it("共用機具的增減：移除主要站會換共用站當主要站", async () => {
    const { withStation, withoutStation, itemStationIds, stationItems } = await import("../src/engine/layout");
    const it = { id: "x", type: "bench", name: "台", w: 100, d: 60, x: 0, y: 0, rot: 0 as const, stationId: "s1" };
    const both = withStation(it, "s2");
    expect(itemStationIds(both)).toEqual(["s1", "s2"]);
    expect(stationItems({ widthCm: 400, depthCm: 300, aisleCm: 90, items: [both] }, "s2").length).toBe(1);
    const only2 = withoutStation(both, "s1");
    expect(only2.stationId).toBe("s2");
    expect(only2.shareStationIds).toBeUndefined();
  });

  it("平台上放機具：不算重疊、照圖層排序，模擬照常走到機具旁作業", async () => {
    const { drawOrder, stackedOn } = await import("../src/engine/layout");
    const bench = { id: "bench", type: "bench", name: "工作台", w: 150, d: 70, x: 120, y: 0, rot: 0 as const, stationId: null };
    const toaster = { id: "toast", type: "toaster", name: "烤麵包機", w: 45, d: 40, x: 170, y: 10, rot: 0 as const, stationId: "s1" };
    const layout = { widthCm: 400, depthCm: 300, aisleCm: 90, items: [toaster, bench] };
    expect(checkLayout(layout).issues.filter((x) => x.kind === "overlap")).toEqual([]);
    expect(drawOrder(layout.items).map((x) => x.id)).toEqual(["bench", "toast"]);
    expect(stackedOn(layout.items).get("toast")).toBe("bench");
    // 指定圖層後可以反過來
    expect(drawOrder([{ ...toaster, layer: -5 }, bench]).map((x) => x.id)).toEqual(["toast", "bench"]);
    // 兩台一般機具重疊仍然要提醒
    expect(checkLayout({ ...layout, items: [toaster, { ...toaster, id: "t2" }] }).issues.some((x) => x.kind === "overlap")).toBe(true);
    const c = tiny({ layout, demand: [{ start: "07:00", end: "08:00", orders: 10 }] });
    const r = simulate(c);
    expect(r.anomaly).toBeNull();
    expect(r.orders.every((o) => o.finish !== null)).toBe(true);
    expect(r.works.every((w) => w.itemId === "toast")).toBe(true);
  });

  it("批次出餐：同品項排隊的單自動湊成一批，一批只花一批的時間", () => {
    const menu = (B?: number) => [{ id: "egg", name: "蛋餅", chancePct: 100, maxQty: 1, ...(B === undefined ? {} : { batchSize: B }), stationSec: { s1: 120 } }];
    const base = (B?: number) =>
      tiny({
        menuEnabled: true,
        menu: menu(B),
        demand: [{ start: "07:00", end: "08:00", orders: 0 }],
        events: [{ id: "R", kind: "rush", time: "07:00", count: 8, spreadMin: 0 }],
      });
    const one = simulate(base(1));
    const four = simulate(base(4));
    expect(one.works.length).toBe(8);
    // 第一張單一進來就先做（不等湊滿），後面排隊的 7 張湊成 4＋3 兩批
    expect(four.works.length).toBe(3);
    expect(four.works.every((w) => w.end - w.start === 120)).toBe(true);
    expect(four.orders.every((o) => o.finish !== null)).toBe(true);
    expect(four.orders.filter((o) => o.steps[0].batchOf).length).toBe(5);
    expect(Math.max(...four.orders.map((o) => o.finish!))).toBeLessThan(Math.max(...one.orders.map((o) => o.finish!)));
    // 舊檔沒有單批份數 → 當作 1，結果完全一樣
    const old = simulate(base(undefined));
    expect(old.orders.map((o) => o.finish)).toEqual(one.orders.map((o) => o.finish));
  });

  it("批次出餐：一張單同品項多份也照單批份數算；有其他品項要多花時間的單不會被併進來", () => {
    const c = tiny({
      menuEnabled: true,
      menu: [
        { id: "egg", name: "蛋餅", chancePct: 100, maxQty: 1, batchSize: 4, stationSec: { s1: 120 } },
        { id: "soup", name: "湯", chancePct: 0, maxQty: 1, batchSize: 1, stationSec: { s1: 60 } },
      ],
    });
    expect(workSeconds(c, 0, 0, [{ catId: "egg", qty: 3 }])).toBe(120);
    expect(workSeconds(c, 0, 0, [{ catId: "egg", qty: 5 }])).toBe(240);
    expect(canJoinBatch(c, "s1", [[{ catId: "egg", qty: 1 }]], [{ catId: "egg", qty: 2 }])).toBe(true);
    expect(canJoinBatch(c, "s1", [[{ catId: "egg", qty: 3 }]], [{ catId: "egg", qty: 2 }])).toBe(false);
    expect(canJoinBatch(c, "s1", [[{ catId: "egg", qty: 1 }]], [{ catId: "egg", qty: 1 }, { catId: "soup", qty: 1 }])).toBe(false);
  });

  it("舊專案檔：品項沒有單批份數時補成 1", async () => {
    const { normalizeConfig } = await import("../src/engine/presets");
    const c = demo();
    const old = { ...c, menu: c.menu!.map(({ batchSize: _b, ...m }) => m) };
    expect(normalizeConfig(old).menu!.every((m) => m.batchSize === 1)).toBe(true);
    expect(validateConfig(old).errors).toEqual([]);
  });

  it("品項出單分析：列出各品項的單數、出餐時間、最卡的站，並給建議", async () => {
    const { diagnose } = await import("../src/engine/diagnose");
    const c = demo();
    const r = simulate(c);
    const rep = buildReport(r);
    expect(rep.items.map((x) => x.name)).toEqual(["主餐", "飲料", "點心"]);
    for (const it of rep.items) {
      const n = r.orders.filter((o) => o.items!.some((i) => i.catId === it.id)).length;
      expect(it.orders).toBe(n);
      expect(it.portions).toBeGreaterThanOrEqual(n);
      expect(it.slowStation).not.toBeNull();
      expect(it.lateRate).toBeGreaterThanOrEqual(0);
      expect(it.lateRate).toBeLessThanOrEqual(1);
    }
    // 飲料單不經過餐點製作；主餐單最卡在餐點製作（示範店的瓶頸）
    const main = rep.items.find((x) => x.name === "主餐")!;
    expect(main.slowStation!.name).toBe("餐點製作");
    expect(main.makeStations).toContain(c.stations.findIndex((s) => s.id === "s3"));
    const f = diagnose(r, rep, null).find((x) => x.title.includes("「主餐」"));
    expect(f).toBeDefined();
    expect(f!.suggestions.join()).toContain("單批份數");
    // 關閉品項時沒有品項分析
    expect(buildReport(simulate({ ...c, menuEnabled: false })).items).toEqual([]);
  });

  it("進單類型：線上進單取餐前幾分鐘送進廚房；現場進單馬上做；外帶依比例分線上", () => {
    const d = [{ start: "08:00", end: "09:00", orders: 10 }];
    const on = generateArrivals(tiny({ demand: d, channelMix: { dineIn: 0, takeout: 0, delivery: 100 }, onlineLeadMin: 15 }));
    expect(on.every((a) => a.source === "net" && a.pickup !== undefined && Math.abs(a.pickup - a.t - 900) < 0.01)).toBe(true);
    const zero = generateArrivals(tiny({ demand: d, channelMix: { dineIn: 0, takeout: 0, delivery: 100 }, onlineLeadMin: 0 }));
    expect(zero.every((a) => a.source === "net" && a.t === a.pickup)).toBe(true);
    const walk = generateArrivals(tiny({ demand: d, channelMix: { dineIn: 100, takeout: 0, delivery: 0 }, onlineLeadMin: 15, onlineTakeoutPct: 100 }));
    expect(walk.every((a) => a.source === "base" && a.pickup === undefined)).toBe(true);
    const ta0 = generateArrivals(tiny({ demand: d, onlineTakeoutPct: 0 }));
    const ta100 = generateArrivals(tiny({ demand: d, onlineTakeoutPct: 100 }));
    expect(ta0.every((a) => a.source === "base")).toBe(true);
    expect(ta100.every((a) => a.source === "net")).toBe(true);
    // 取餐時間（客流時段）不變，只是提早送進廚房
    expect(on.map((a) => a.pickup)).toEqual(zero.map((a) => a.pickup));
  });

  it("準時判斷：線上／預訂單在取餐前做好就算準時；提早開始做可以讓取餐準時率提高", async () => {
    const { buildReport: br, dueAt } = await import("../src/engine/metrics");
    const c = tiny({
      demand: [{ start: "07:30", end: "08:00", orders: 20 }],
      channelMix: { dineIn: 0, takeout: 0, delivery: 100 },
      targetSec: 120,
    });
    const late = br(simulate({ ...c, onlineLeadMin: 0 }));
    const early = br(simulate({ ...c, onlineLeadMin: 20 }));
    const s0 = late.sources.find((x) => x.kind === "online")!;
    const s20 = early.sources.find((x) => x.kind === "online")!;
    expect(s20.onTimeRate).toBeGreaterThan(s0.onTimeRate);
    expect(s20.leadMin).toBe(20);
    const o = { arrival: 100, pickup: 1000, finish: 900 } as never;
    expect(dueAt(o, 120)).toBe(1000);
    expect(dueAt({ arrival: 100, finish: 0 } as never, 120)).toBe(220);
  });
});
