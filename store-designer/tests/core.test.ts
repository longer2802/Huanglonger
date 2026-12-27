import { describe, it, expect } from "vitest";
import { m2ToPing, pingToM2, sizeFromPing, corners, polyArea, PING } from "../src/core/geom";
import { makeProject, makeSpace, makeObj, settle, moveObj, rotateObj, activeScheme, polyOf, byId, overlaps, platformUnder, defaultBrand } from "../src/core/model";
import { ARCADE_LAYOUTS, CART_STYLES, CART_CATS, cartBase, applyArcadeLayout, applyCartStyle, arcadeZone, canopyOf, cartTotalH, fitChildren, walkway } from "../src/core/arcade";
import { runChecks, placementNotes } from "../src/core/checks";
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
    const is = runChecks(s);
    expect(is.some((i) => i.title === "設備重疊" && i.level === "error")).toBe(true);
  });
  it("設備堵住門口時顯示錯誤", () => {
    const { s } = blank();
    const door = add(s, "door", 1, 8);
    expect(door.rot).toBe(180);
    add(s, "rack", 1, 7.6);
    const is = runChecks(s);
    expect(is.some((i) => i.title === "出入口被擋住")).toBe(true);
  });
  it("示範早餐店沒有錯誤等級的警示", () => {
    const p = demoShop(IMG);
    const s = activeScheme(p);
    const is = runChecks(s);
    expect(is.filter((i) => i.level === "error")).toEqual([]);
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

describe("騎樓攤車", () => {
  const brand = { ...defaultBrand(), nameZh: "測試" };
  const arcade = () => {
    const p = makeProject("arcade", "早餐攤車", "騎樓", makeSpace(6, 3.6, 3.2, false));
    return p.schemes[0];
  };
  it("空騎樓的通道＝騎樓深度扣掉柱子", () => {
    const s = arcade();
    const z = arcadeZone(s, "arcade")!;
    const w = walkway(s, z);
    expect(w.width).toBeCloseTo(3.6 - 0.5, 5);
    expect(z.pillars.length).toBeGreaterThanOrEqual(2);
  });
  it("四種擺設範本都不產生重疊、通道足夠", () => {
    for (const k of ARCADE_LAYOUTS.map((l) => l.key)) {
      const s = arcade();
      applyArcadeLayout(s, "arcade", k, brand);
      const iss = runChecks(s, "arcade");
      expect(iss.filter((i) => i.level === "error"), k).toEqual([]);
      expect(iss.some((i) => i.title === "騎樓行人通道不足"), k).toBe(false);
      expect(s.objects.filter((o) => o.type === "cart").length).toBe(1);
    }
  });
  it("把桌子放在騎樓中間 → 通道不足；陽傘只算傘桿", () => {
    const s = arcade();
    const t = makeObj("foldtable", 3, 1.55, { d: 1.0 });
    s.objects.push(t);
    expect(runChecks(s, "arcade").some((i) => i.title === "騎樓行人通道不足")).toBe(true);
    s.objects.length = 0;
    s.objects.push(makeObj("umbrella", 3, 1.8));
    expect(runChecks(s, "arcade").some((i) => i.title === "騎樓行人通道不足")).toBe(false);
  });
  it("壓到柱子、超出騎樓外緣都會報錯", () => {
    const s = arcade();
    const z = arcadeZone(s, "arcade")!;
    const c = makeObj("cart", z.pillars[0] + 0.5, 3.4);
    applyCartStyle(c, "classic", brand);
    s.objects.push(c);
    const titles = runChecks(s, "arcade").map((i) => i.title);
    expect(titles).toContain("與騎樓柱子重疊");
    expect(titles).toContain("超出騎樓");
  });
  it("21 種攤車款式：尺寸與整體高度；攤架尺寸參考只在開啟時提醒", () => {
    expect(CART_STYLES.length).toBe(21);
    const s = arcade();
    const c = makeObj("cart", 3, 1.2);
    s.objects.push(c);
    for (const st of CART_STYLES) {
      applyCartStyle(c, st.key, brand);
      expect([c.w, c.d, c.h]).toEqual([st.w, st.d, st.h]);
      expect(cartTotalH(c)).toBeCloseTo(st.canopy === "none" ? st.h : st.topH, 5);
    }
    applyCartStyle(c, "classic", brand);
    expect(runChecks(s, "arcade").some((i) => i.title === "超過攤架參考尺寸")).toBe(false);
    s.facade!.stallRef = true;
    expect(runChecks(s, "arcade").some((i) => i.title === "超過攤架參考尺寸")).toBe(true);
    applyCartStyle(c, "steel", brand);
    expect(runChecks(s, "arcade").some((i) => i.title === "超過攤架參考尺寸")).toBe(false);
  });
  it("攤車太高會碰到騎樓天花", () => {
    const s = arcade();
    s.space.h = 2.2;
    const c = makeObj("cart", 3, 1.2);
    applyCartStyle(c, "yatai", brand);
    s.objects.push(c);
    expect(runChecks(s, "arcade").some((i) => i.title === "攤車比騎樓天花高")).toBe(true);
  });
  it("換款式後檯面設備跟著新的檯面高度，換回來位置還原", () => {
    const s = arcade();
    const c = makeObj("cart", 3, 1.2);
    applyCartStyle(c, "classic", brand);
    s.objects.push(c);
    const g = makeObj("griddle", 3.4, 1.2);
    s.objects.push(g);
    settle(s, g);
    expect(g.parentId).toBe(c.id);
    const x0 = g.x;
    for (const k of ["bike", "classic"]) {
      const old = { w: c.w, d: c.d };
      applyCartStyle(c, k, brand);
      fitChildren(s, c, old);
      expect(g.y).toBeCloseTo(c.h, 5);
    }
    expect(g.x).toBeCloseTo(x0, 5);
  });
  it("舊資料的 canopy=true 仍可讀取", () => {
    const c = makeObj("cart", 0, 0, { props: { canopy: true } });
    expect(canopyOf(c)).toBe("awning");
    expect(canopyOf(makeObj("cart", 0, 0, { props: { canopy: false } }))).toBe("none");
  });
});

describe("擺放提醒：實際尺寸可能有落差", () => {
  it("離牆 1～3 公分會提醒；貼齊牆面不提醒", () => {
    const { s } = blank(4, 8);
    const f = add(s, "fridge", 2, 4);
    f.x = f.w / 2 + 0.02;
    expect(placementNotes(s, [f.id]).map((n) => n.title)).toContain("離牆太近");
    f.x = f.w / 2;
    expect(placementNotes(s, [f.id]).some((n) => n.title === "離牆太近")).toBe(false);
  });
  it("兩件設備之間只差 2 公分會提醒；差 10 公分不提醒", () => {
    const { s } = blank(4, 8);
    const a = add(s, "fridge", 1.5, 4);
    const b = add(s, "fridge", 1.5 + a.w + 0.02, 4);
    const n = placementNotes(s, [b.id]).filter((x) => x.title === "間隙太小");
    expect(n.length).toBe(1);
    expect(n[0].detail).toContain("2 公分");
    b.x = 1.5 + a.w + 0.1;
    expect(placementNotes(s, [b.id]).some((x) => x.title === "間隙太小")).toBe(false);
  });
  it("高度未確認的物件會提醒", () => {
    const { s } = blank(4, 8);
    const f = add(s, "fridge", 2, 4, { needsCheck: true });
    expect(placementNotes(s, [f.id]).map((n) => n.title)).toContain("高度還沒確認");
  });
});

describe("正面設計的新素材", () => {
  it("門牌、外牆燈會貼到店面正面外牆；腳踏墊放在地上", () => {
    const { s } = blank(4, 8);
    const dp = add(s, "doorplate", 1, 8.3);
    const lp = add(s, "outlamp", 2, 8.3);
    const mat = add(s, "doormat", 1, 8.5);
    expect(dp.props?.wall).toBeDefined();
    expect(lp.props?.wall).toBe(dp.props?.wall);
    expect(dp.z).toBeGreaterThan(8);
    expect(mat.y).toBe(0);
  });
});

describe("攤車款式分類", () => {
  it("每一款都有分類、3D 車體存在、key 不重複", () => {
    const bases = new Set(CART_STYLES.filter((c) => !c.base).map((c) => c.key));
    const cats = new Set(CART_CATS.map(([k]) => k));
    expect(new Set(CART_STYLES.map((c) => c.key)).size).toBe(CART_STYLES.length);
    for (const c of CART_STYLES) {
      expect(cats.has(c.cat)).toBe(true);
      expect(bases.has(cartBase(c.key))).toBe(true);
    }
    for (const [k] of CART_CATS) expect(CART_STYLES.filter((c) => c.cat === k).length).toBeGreaterThanOrEqual(2);
  });
});
