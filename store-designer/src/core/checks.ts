/**
 * 空間合理性檢查（規則式，不用雲端 AI）。
 * 門檻都可以在設定裡調整。只是空間規劃的參考，不代表符合任何法規。
 */
import { spec, isZone, isSeat, isTable } from "./catalog";
import { axes, corners, edges, pointInPoly, polyDistance, polysOverlap, segDist, type P2 } from "./geom";
import { byId, heightOverlap, mountOf, overlaps, polyOf } from "./model";
import type { Mode, Scheme, SObj } from "./types";
import { arcadeZone, walkway, isCart, cartTotalH } from "./arcade";
import { facadeOf } from "./model";

export type Level = "ok" | "warn" | "error";
export interface Issue {
  level: Level;
  title: string;
  detail: string;
  ids: string[];
  at?: P2;
}

export const DISCLAIMER = "以上為空間規劃參考值，不代表符合消防、建築、無障礙、食品衛生或其他法規，實際需求請洽相關專業人員。";

const visible = (o: SObj) => !o.hidden && !isZone(o.type);

/** 物件前方的一塊區域（開門空間、門口淨空） */
function frontZone(o: SObj, depth: number, widthScale = 1): P2[] {
  const { az } = axes(o.rot);
  return corners({ x: o.x + az[0] * (o.d / 2 + depth / 2), z: o.z + az[1] * (o.d / 2 + depth / 2), w: o.w * widthScale, d: depth, rot: o.rot });
}

export function runChecks(s: Scheme, mode: Mode = "interior"): Issue[] {
  const out: Issue[] = [];
  const poly = polyOf(s);
  const objs = s.objects.filter(visible);
  const floor = objs.filter((o) => mountOf(o) === "floor" && !o.parentId);

  // 1. 重疊
  for (let i = 0; i < objs.length; i++)
    for (let j = i + 1; j < objs.length; j++) {
      const a = objs[i];
      const b = objs[j];
      if (a.parentId === b.id || b.parentId === a.id) continue;
      const ma = mountOf(a);
      const mb = mountOf(b);
      if (ma === "opening" || mb === "opening") continue;
      if (["tent", "stringlights", "banner"].includes(a.type) || ["tent", "stringlights", "banner"].includes(b.type)) continue;
      // 椅子靠在桌子下面是正常的
      if ((isSeat(a.type) && isTable(b.type)) || (isSeat(b.type) && isTable(a.type))) continue;
      if (overlaps(a, b)) out.push({ level: "error", title: "設備重疊", detail: `「${a.name}」和「${b.name}」佔到同一個位置。`, ids: [a.id, b.id], at: [(a.x + b.x) / 2, (a.z + b.z) / 2] });
    }

  // 2. 超出空間（只有有牆面的室內）
  if (s.space.walls)
    for (const o of objs) {
      const m = mountOf(o);
      if (m === "facade" || m === "opening" || m === "wall" || ["outtable", "menuboard"].includes(o.type)) continue;
      const cs = corners(o, -0.005);
      // 騎樓／店門口的室外地面也可以擺放
      const bb = { minX: Math.min(...poly.map((p) => p[0])), maxX: Math.max(...poly.map((p) => p[0])), maxZ: Math.max(...poly.map((p) => p[1])) };
      const outside = (c: P2) => c[1] >= bb.maxZ + s.space.wall - 0.01 && c[1] <= bb.maxZ + s.space.wall + s.space.outside && c[0] >= bb.minX - 0.5 && c[0] <= bb.maxX + 0.5;
      if (cs.every(outside)) continue;
      if (cs.some((c) => !pointInPoly(c[0], c[1], poly))) out.push({ level: "error", title: "超出空間範圍", detail: `「${o.name}」有一部分在牆外。`, ids: [o.id], at: [o.x, o.z] });
    }

  // 3. 出入口被擋住
  for (const door of objs.filter((o) => ["door", "glassdoor"].includes(o.type))) {
    const zone = frontZone(door, s.checks.doorClear);
    for (const o of floor) {
      if (o.id === door.id || o.h < 0.3) continue;
      if (polysOverlap(zone, corners(o))) out.push({ level: "error", title: "出入口被擋住", detail: `「${o.name}」在「${door.name}」前方 ${Math.round(s.checks.doorClear * 100)} 公分內。`, ids: [o.id, door.id], at: [o.x, o.z] });
    }
  }

  // 4. 冰箱門開啟空間
  for (const f of floor.filter((o) => spec(o.type).door)) {
    const zone = frontZone(f, s.checks.fridgeClear, 0.95);
    if (s.space.walls && zone.some((c) => !pointInPoly(c[0], c[1], poly))) out.push({ level: "warn", title: "開門空間不足", detail: `「${f.name}」正面離牆太近，門可能打不開。`, ids: [f.id], at: [f.x, f.z] });
    for (const o of floor) {
      if (o.id === f.id || o.h < 0.3) continue;
      if (polysOverlap(zone, corners(o))) out.push({ level: "warn", title: "開門空間不足", detail: `「${f.name}」門前 ${Math.round(s.checks.fridgeClear * 100)} 公分內有「${o.name}」。`, ids: [f.id, o.id], at: [f.x, f.z] });
    }
  }

  // 5. 工作走道過窄：設備的作業面（正面；櫃台、攤車是背面）前方空間
  const solid = floor.filter((o) => spec(o.type).solid);
  const seenAisle = new Set<string>();
  for (const a of solid) {
    const back = !!spec(a.type).opBack;
    const probe = back ? { ...a, rot: a.rot + 180 } : a;
    const zone = frontZone(probe, s.checks.aisle, 0.9);
    for (const b of solid) {
      if (b.id === a.id) continue;
      const cb = corners(b);
      if (!polysOverlap(zone, cb)) continue;
      const d = polyDistance(corners(a), cb);
      const key = [a.id, b.id].sort().join("|");
      if (seenAisle.has(key) || d < 0.02 || d >= s.checks.aisle) continue;
      seenAisle.add(key);
      out.push({ level: "warn", title: "走道過窄", detail: `「${a.name}」的作業面和「${b.name}」之間只有 ${Math.round(d * 100)} 公分（設定門檻 ${Math.round(s.checks.aisle * 100)} 公分）。`, ids: [a.id, b.id], at: [(a.x + b.x) / 2, (a.z + b.z) / 2] });
    }
    // 作業面前方直接是牆
    if (s.space.walls && zone.some((c) => !pointInPoly(c[0], c[1], poly))) {
      const inner = frontZone(probe, 0.3, 0.9);
      if (inner.every((c) => pointInPoly(c[0], c[1], poly)))
        out.push({ level: "warn", title: "走道過窄", detail: `「${a.name}」作業面前方到牆面不到 ${Math.round(s.checks.aisle * 100)} 公分。`, ids: [a.id], at: [a.x, a.z] });
    }
  }

  // 6. 桌椅間距
  const tables = floor.filter((o) => isTable(o.type) && o.type !== "bar");
  for (let i = 0; i < tables.length; i++)
    for (let j = i + 1; j < tables.length; j++) {
      const d = polyDistance(corners(tables[i]), corners(tables[j]));
      if (d > 0 && d < s.checks.seatGap) out.push({ level: "warn", title: "桌子間距不足", detail: `「${tables[i].name}」和「${tables[j].name}」相距 ${Math.round(d * 100)} 公分，椅子可能拉不開。`, ids: [tables[i].id, tables[j].id], at: [(tables[i].x + tables[j].x) / 2, (tables[i].z + tables[j].z) / 2] });
    }

  // 10. 壁掛設備超出牆面、12. 招牌超出安裝範圍
  if (s.space.walls) {
    const es = edges(poly);
    for (const o of objs) {
      const m = mountOf(o);
      if (m !== "wall" && m !== "facade" && m !== "opening") continue;
      const e = es[o.props?.wall ?? -1];
      if (!e) continue;
      const t = (o.x - e.a[0]) * e.dir[0] + (o.z - e.a[1]) * e.dir[1];
      const outRange = t - o.w / 2 < -0.01 || t + o.w / 2 > e.len + 0.01;
      const tooHigh = o.y + o.h > s.space.h + (m === "facade" ? 1.2 : 0.01);
      if (outRange || tooHigh) out.push({ level: "error", title: m === "facade" ? "招牌超出安裝範圍" : "壁掛設備超出牆面", detail: `「${o.name}」${outRange ? "超出牆面寬度" : "高度超過牆高"}。`, ids: [o.id], at: [o.x, o.z] });
    }
  }

  // 11. 設備懸空／桌上型放在地上
  for (const o of objs) {
    const m = mountOf(o);
    if (m === "top" && !o.parentId) out.push({ level: "warn", title: "桌上型設備放在地上", detail: `「${o.name}」是桌上型設備，建議放到工作檯上。`, ids: [o.id], at: [o.x, o.z] });
    if (m === "floor" && !o.parentId && o.y > 0.01 && !["banner", "stringlights"].includes(o.type)) out.push({ level: "warn", title: "設備懸空", detail: `「${o.name}」離地 ${Math.round(o.y * 100)} 公分，下面沒有支撐。`, ids: [o.id], at: [o.x, o.z] });
    if (o.parentId) {
      const p = byId(s, o.parentId);
      if (p && !heightOverlap({ ...o, y: o.y - 0.02, h: o.h + 0.04 }, p)) out.push({ level: "warn", title: "設備懸空", detail: `「${o.name}」沒有貼在「${p.name}」的檯面上。`, ids: [o.id], at: [o.x, o.z] });
    }
  }

  // 12. 騎樓：行人通道、柱子、範圍、淨高、攤架尺寸參考
  const z = arcadeZone(s, mode);
  if (z) {
    const f = facadeOf(s, mode);
    const w = walkway(s, z);
    if (w.width + 1e-6 < f.walkway)
      out.push({ level: "warn", title: "騎樓行人通道不足", detail: `騎樓目前最寬的連續通道只有 ${Math.round(w.width * 100)} 公分，少於設定的 ${Math.round(f.walkway * 100)} 公分。騎樓是公共通行空間，請留通道給行人。`, ids: [], at: [(z.x0 + z.x1) / 2, (w.z0 + w.z1) / 2 || (z.z0 + z.z1) / 2] });
    const pw = f.pillarW;
    const pillarBoxes = z.pillars.map((x) => ({ x, z: z.z1 - pw / 2, w: pw, d: pw, rot: 0, y: 0, h: s.space.h }));
    for (const o of floor) {
      if (isZone(o.type)) continue;
      const cs = corners(o, -0.005);
      for (const pb of pillarBoxes)
        if (overlaps(o, pb as SObj)) {
          out.push({ level: "error", title: "與騎樓柱子重疊", detail: `「${o.name}」壓到騎樓柱子，請移開。`, ids: [o.id], at: [pb.x, pb.z] });
          break;
        }
      if (mode === "arcade") {
        const zs = cs.map((c) => c[1]);
        const xs = cs.map((c) => c[0]);
        if (Math.max(...zs) > z.z1 + 0.01 && !["flag"].includes(o.type)) out.push({ level: "error", title: "超出騎樓", detail: `「${o.name}」超出騎樓外緣，佔到人行道或馬路。`, ids: [o.id], at: [o.x, z.z1] });
        else if (Math.min(...zs) < z.z0 - 0.01) out.push({ level: "error", title: "壓到後方店面", detail: `「${o.name}」超過騎樓後緣，壓到店面牆或門口。`, ids: [o.id], at: [o.x, z.z0] });
        else if (Math.min(...xs) < z.x0 - 0.01 || Math.max(...xs) > z.x1 + 0.01) out.push({ level: "warn", title: "超出騎樓範圍", detail: `「${o.name}」超出設定的騎樓寬度，可能佔到隔壁店家的騎樓。`, ids: [o.id], at: [o.x, o.z] });
      }
      // 後方店面出入口淨空
      if (mode === "arcade" && z.door && !o.parentId && o.h > 0.05) {
        const door = { x: (z.door[0] + z.door[1]) / 2, z: z.z0 + 0.45, w: Math.max(0.9, (z.door[1] - z.door[0]) * 0.5), d: 0.9, rot: 0, y: 0, h: 2 };
        if (overlaps(o, door as SObj) && !isCart(o)) out.push({ level: "warn", title: "擋住店面出入口", detail: `「${o.name}」擋在後方店面門口前，進出可能受影響。`, ids: [o.id], at: [door.x, door.z] });
      }
    }
    for (const c of objs.filter(isCart)) {
      const th = cartTotalH(c);
      if (th > s.space.h - 0.02) out.push({ level: "error", title: "攤車比騎樓天花高", detail: `「${c.name}」含遮棚高 ${Math.round(th * 100)} 公分，騎樓淨高只有 ${Math.round(s.space.h * 100)} 公分。`, ids: [c.id], at: [c.x, c.z] });
      if (f.stallRef && (c.w > 1.5 + 1e-6 || c.d > 1.0 + 1e-6 || th > 2.0 + 1e-6))
        out.push({ level: "warn", title: "超過攤架參考尺寸", detail: `「${c.name}」${Math.round(c.w * 100)}×${Math.round(c.d * 100)}×${Math.round(th * 100)} 公分，大於臺北市攤販管理規定的飲食攤架參考（長 150×寬 100×高 200 公分）。實際規定依各縣市與核准內容為準。`, ids: [c.id], at: [c.x, c.z] });
    }
  }

  // 去除重複
  const seen = new Set<string>();
  return out.filter((i) => {
    const k = i.title + i.ids.slice().sort().join(",");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function summary(issues: Issue[]): Level {
  if (issues.some((i) => i.level === "error")) return "error";
  if (issues.some((i) => i.level === "warn")) return "warn";
  return "ok";
}

/** 擺放提醒的補充說明：不是錯誤，而是實際施工可能有落差的地方 */
export interface Note {
  title: string;
  detail: string;
  ids: string[];
}

/** 小於這個間隙（公尺）就提醒：設備實際尺寸、牆面不平、踢腳板都可能讓它放不進去 */
export const TIGHT_GAP = 0.03;

const cmTxt = (m: number) => `${Math.max(0.1, Math.round(m * 1000) / 10)}`;

export function placementNotes(s: Scheme, ids: string[]): Note[] {
  const out: Note[] = [];
  const poly = polyOf(s);
  const floor = (o: SObj) => visible(o) && mountOf(o) === "floor";
  for (const id of ids) {
    const o = byId(s, id);
    if (!o || !visible(o)) continue;
    if (o.needsCheck) out.push({ title: "高度還沒確認", detail: `「${o.name}」目前用預設高度，請在設定裡輸入實際高度。`, ids: [o.id] });
    if (!floor(o)) continue;
    const c = corners(o);
    if (s.space.walls) {
      let g = Infinity;
      for (let i = 0; i < poly.length; i++) for (const p of c) g = Math.min(g, segDist(p, poly[i], poly[(i + 1) % poly.length]));
      if (g > 0.001 && g < TIGHT_GAP) out.push({ title: "離牆太近", detail: `「${o.name}」離牆只有 ${cmTxt(g)} 公分。實際設備尺寸、牆面不平或踢腳板，可能讓它放不進去；要靠牆可以直接貼齊。`, ids: [o.id] });
    }
    for (const b of s.objects) {
      if (b.id === o.id || !floor(b) || b.parentId === o.id || o.parentId === b.id) continue;
      const g = polyDistance(c, corners(b));
      if (g > 0.001 && g < TIGHT_GAP) out.push({ title: "間隙太小", detail: `「${o.name}」和「${b.name}」只差 ${cmTxt(g)} 公分，實際尺寸有誤差時可能放不下，也不好清潔。`, ids: [o.id, b.id] });
    }
  }
  return out;
}
