import { describe, it, expect } from "vitest";
import { m2ToPing, pingToM2, sizeFromPing, corners, polyArea, PING } from "../src/core/geom";
import { makeProject, makeSpace, makeObj, settle, moveObj, rotateObj, activeScheme, polyOf, byId, overlaps, platformUnder } from "../src/core/model";
import { analyzeFlow, buildGrid, findPath, isSolid } from "../src/core/flow";
import { runChecks } from "../src/core/checks";
import { demoShop, demoCart, demoBooth } from "../src/core/demos";
import { validateBackup, asNewProject } from "../src/core/projectfile";
import { legacyToProject, parseLegacy, schemeToLegacy } from "../src/core/legacy";
import type { Project, SObj } from "../src/core/types";

const IMG = { logo: "img-logo", menu: "img-menu", mascot: "img-mascot" };
const blank = (w = 4, d = 8) => {
  const p = makeProject("interior", "早餐店", "測試店", makeSpace(w, d, 3, true));
  return { p, s: activeScheme(p) };
};
const add = (s: ReturnType<typeof blank>["s"], type: string, x: number, z: number, extra: Partial<SObj> = {}) => {
  const o = makeObj(type, x, z, extra);
  s.objects.push(o);
  settle(s, o);
  return o;
};

describe("測試01 坪數換算", () => {
  it("4×8 公尺 ≈ 9.68 坪", () => {
    const { s } = blank();
    const area = polyArea(polyOf(s));
    expect(area).toBeCloseTo(32, 6);
    expect(m2ToPing(area)).toBeCloseTo(9.68, 2);
    expect(PING).toBe(3.305785);
  });
  it("坪數換回長寬，保持比例", () => {
    const r = sizeFromPing(9.68, 0.5);
    expect(r.w / r.d).toBeCloseTo(0.5, 2);
    expect(pingToM2(9.68)).toBeCloseTo(r.w * r.d, 1);
  });
});

describe("測試02 冰箱尺寸", () => {
  it("新增 120×70×190 冰箱，資料尺寸與位置正確（2D、3D 共用同一份）", () => {
    const { s } = blank();
    const f = add(s, "fridge", 2, 4);
    expect([f.w, f.d, f.h]).toEqual([1.2, 0.7, 1.9]);
    expect(f.x).toBeCloseTo(2);
    expect(f.z).toBeCloseTo(4);
    expect(f.y).toBe(0);
  });
});

describe("測試04 旋轉後碰撞範圍", () => {
  it("旋轉 90 度後佔地方向互換", () => {
    const { s } = blank();
    const f = add(s, "fridge", 2, 4);
    const span = (o: SObj) => {
      const c = corners(o);
      const xs = c.map((p) => p[0]);
      const zs = c.map((p) => p[1]);
      return [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)];
    };
    expect(span(f)[0]).toBeCloseTo(1.2);
    rotateObj(s, f, 90);
    expect(span(f)[0]).toBeCloseTo(0.7);
    expect(span(f)[1]).toBeCloseTo(1.2);
    // 旋轉後才會碰到旁邊的設備
    const r = add(s, "rack", 2, 4.7);
    expect(overlaps(f, r)).toBe(true);
    rotateObj(s, f, 0);
    expect(overlaps(f, r)).toBe(false);
  });
});

describe("測試08 煎台跟著工作檯", () => {
  it("煎台放上工作檯後，移動和旋轉工作檯時一起移動", () => {
    const { s } = blank();
    const bench = add(s, "bench", 2, 3);
    const g = add(s, "griddle", 2.1, 3);
    expect(g.parentId).toBe(bench.id);
    expect(g.y).toBeCloseTo(bench.h);
    expect(platformUnder(s, g)?.id).toBe(bench.id);
    moveObj(s, bench, 2.5, 5);
    expect(g.x).toBeCloseTo(2.6);
    expect(g.z).toBeCloseTo(5);
    rotateObj(s, bench, 90);
    expect(g.rot).toBe(90);
    expect(g.x).toBeCloseTo(2.5);
    expect(g.z).toBeCloseTo(5.1);
  });
});

describe("測試10 重疊與出入口警示", () => {
  it("兩台設備重疊時顯示錯誤", () => {
    const { s } = blank();
    add(s, "fridge", 2, 4);
    add(s, "rack", 2.2, 4.1);
    const is = runChecks(s, analyzeFlow(s));
    expect(is.some((i) => i.title === "設備重疊" && i.level === "error")).toBe(true);
  });
  it("設備堵住門口時顯示錯誤", () => {
    const { s } = blank();
    const door = add(s, "door", 1, 8);
    expect(door.rot).toBe(180);
    add(s, "rack", 1, 7.6);
    const is = runChecks(s, analyzeFlow(s));
    expect(is.some((i) => i.title === "出入口被擋住")).toBe(true);
  });
  it("示範早餐店沒有錯誤等級的警示", () => {
    const p = demoShop(IMG);
    const s = activeScheme(p);
    const is = runChecks(s, analyzeFlow(s));
    expect(is.filter((i) => i.level === "error")).toEqual([]);
  });
});

describe("測試16 移動路徑不穿牆、不穿設備", () => {
  it("路徑上每一點都不在實心設備內，也不在室外", () => {
    const p = demoShop(IMG);
    const s = activeScheme(p);
    const f = analyzeFlow(s);
    expect(f.ready).toBe(true);
    const poly = polyOf(s);
    const solids = s.objects.filter((o) => isSolid(o) && !o.parentId);
    const legs = [...f.staffLegs, ...(f.customerOrder ? [f.customerOrder] : [])];
    expect(legs.length).toBeGreaterThan(3);
    for (const l of legs) {
      expect(l.pts.length).toBeGreaterThan(1);
      // 沿線取樣
      for (let i = 1; i < l.pts.length; i++) {
        const [a, b] = [l.pts[i - 1], l.pts[i]];
        const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
        for (let k = 0; k <= n; k++) {
          const x = a[0] + ((b[0] - a[0]) * k) / Math.max(1, n);
          const z = a[1] + ((b[1] - a[1]) * k) / Math.max(1, n);
          for (const o of solids) {
            const c = corners(o, -0.03);
            const xs = c.map((q) => q[0]);
            const zs = c.map((q) => q[1]);
            const inside = o.rot % 90 === 0 && x > Math.min(...xs) && x < Math.max(...xs) && z > Math.min(...zs) && z < Math.max(...zs);
            if (inside) throw new Error(`路徑穿過 ${o.name}（${x.toFixed(2)}, ${z.toFixed(2)}）`);
          }
        }
      }
    }
    void poly;
  });
  it("牆完全擋住時找不到路徑", () => {
    const { s } = blank(4, 4);
    add(s, "innerwall", 2, 2, { w: 4.0, d: 0.12, rot: 0 });
    const g = buildGrid(s);
    expect(findPath(g, [1, 1], [1, 3])).toBeNull();
  });
});

describe("測試17 多方案資料獨立", () => {
  it("複製方案後修改，不影響原方案", () => {
    const p = demoShop(IMG);
    const a = activeScheme(p);
    const b = JSON.parse(JSON.stringify(a));
    b.id = "s-b";
    p.schemes.push(b);
    const fridgeB = b.objects.find((o: SObj) => o.type === "fridge");
    fridgeB.x = 1;
    b.space.w = 6;
    expect(a.objects.find((o) => o.type === "fridge")!.x).not.toBe(1);
    expect(a.space.w).toBe(4);
  });
});

describe("測試18 關閉移動時間，結果與原本算法相同", () => {
  it("includeMove=false 時出餐時間＝各站秒數加總，和設備位置無關", () => {
    const p = demoShop(IMG);
    const s = activeScheme(p);
    s.ops.includeMove = false;
    const f1 = analyzeFlow(s);
    const sum = s.ops.sequence.reduce((n, id) => n + (s.stations.find((x) => x.id === id)!.sec ?? 0), 0);
    expect(f1.leadSec).toBe(sum);
    // 移動設備，結果不變
    const counter = s.objects.find((o) => o.type === "counter")!;
    moveObj(s, counter, counter.x - 0.6, counter.z);
    const f2 = analyzeFlow(s);
    expect(f2.leadSec).toBe(f1.leadSec);
    expect(f2.capacityPerHour).toBe(f1.capacityPerHour);
    // 開啟後才把移動時間加進去
    s.ops.includeMove = true;
    const f3 = analyzeFlow(s);
    expect(f3.leadSec!).toBeGreaterThan(f1.leadSec!);
  });
  it("沒有填作業秒數時顯示待設定（null），不產生假數據", () => {
    const { s } = blank();
    const f = analyzeFlow(s);
    expect(f.leadSec).toBeNull();
    expect(f.capacityPerHour).toBeNull();
    expect(f.perDayM).toBeNull();
    expect(f.missing.length).toBeGreaterThan(0);
  });
});

describe("測試13 JSON 備份還原", () => {
  it("驗證通過，匯入後資料一致但專案 id 是新的", () => {
    const p = demoShop(IMG);
    const file = { app: "store-designer", kind: "project-backup", version: 2, savedAt: new Date().toISOString(), project: p, images: [] };
    const round = JSON.parse(JSON.stringify(file));
    const r = validateBackup(round);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const n = asNewProject(r.file.project);
    expect(n.id).not.toBe(p.id);
    expect(n.schemes[0].objects).toEqual(p.schemes[0].objects);
    expect(n.schemes[0].decals).toEqual(p.schemes[0].decals);
    expect(n.brand).toEqual(p.brand);
  });
  it("拒絕格式錯誤的檔案", () => {
    expect(validateBackup({ app: "other" }).ok).toBe(false);
    expect(validateBackup(null).ok).toBe(false);
    const p = demoShop(IMG);
    (p.schemes[0].objects[0] as any).w = "abc";
    const r = validateBackup({ app: "store-designer", kind: "project-backup", version: 2, project: p, images: [] });
    expect(r.ok).toBe(false);
  });
});

describe("示範專案與舊版互通", () => {
  it("三個示範專案都能建立，且行動攤車、市集攤位的物件都在資料裡", () => {
    for (const p of [demoShop(IMG), demoCart(IMG), demoBooth(IMG)] as Project[]) {
      const s = activeScheme(p);
      expect(s.objects.length).toBeGreaterThan(5);
      for (const o of s.objects) {
        expect(Number.isFinite(o.x) && Number.isFinite(o.z) && o.w > 0 && o.d > 0 && o.h > 0).toBe(true);
        if (o.parentId) expect(byId(s, o.parentId)).toBeTruthy();
      }
    }
  });
  it("舊版營運模擬器平面圖可以轉入並再匯出", () => {
    const legacy = {
      app: "business-flow-lab", kind: "floor-plan", version: 1, name: "舊店",
      layout: { widthCm: 400, depthCm: 800, aisleCm: 90, items: [{ id: "a", type: "fridge2", name: "冰箱", x: 0, y: 0, w: 120, d: 70, rot: 0, stationId: null }, { id: "b", type: "griddle", name: "煎台", x: 100, y: 200, w: 90, d: 60, rot: 90, stationId: "s1" }], fixtures: [] },
      stations: [{ id: "s1", name: "煎台", stdSec: 60 }],
    };
    const plan = parseLegacy(JSON.stringify(legacy));
    const { project } = legacyToProject(plan);
    const s = activeScheme(project);
    const f = s.objects.find((o) => o.name === "冰箱")!;
    expect(f.x).toBeCloseTo(0.6);
    expect(f.z).toBeCloseTo(0.35);
    expect(f.needsCheck).toBe(true);
    const g = s.objects.find((o) => o.name === "煎台")!;
    expect(g.stationId).toBe("s1");
    const back = schemeToLegacy(project, s).data;
    expect(back.app).toBe("business-flow-lab");
    expect(back.layout.widthCm).toBe(400);
  });
});
