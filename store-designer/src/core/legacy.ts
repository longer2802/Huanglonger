/**
 * 與原本「餐飲營運模擬器」（business-flow-lab）的平面圖互通。
 * 原系統完全不修改：這裡只讀取它下載的平面圖檔（SVG 或 JSON），
 * 以及把 2.0 的配置轉回同樣格式，讓使用者匯入原系統繼續做營運模擬。
 * 舊格式：公分、x/y 是旋轉後佔地範圍的左上角、旋轉只有 0/90/180/270、沒有高度。
 */
import { spec } from "./catalog";
import { corners, round } from "./geom";
import { makeObj, makeProject, makeSpace, mountOf, settle, uid } from "./model";
import type { Project, SObj, Scheme } from "./types";

const TYPE_MAP: Record<string, [string, string?]> = {
  counter: ["counter"], pos: ["counter", "收銀台"], pass: ["pass"], pickup: ["pickup"], showcase: ["showcase"],
  griddle: ["griddle-floor"], stove: ["stove2"], fryer: ["fryer"], oven: ["oven"], steamer: ["custom", "蒸櫃"],
  toaster: ["toaster"], microwave: ["microwave"], sink: ["sink2"], bench: ["bench"], prep: ["prep"], packing: ["bench", "包裝台"],
  fridge1: ["fridge", "單門冰箱"], fridge2: ["fridge"], underfridge: ["underfridge"], teabar: ["bench", "飲料吧台"], coffee: ["coffee"],
  ice: ["icemaker"], shelf: ["rack"], table2: ["table2"], table4: ["table4"], table6: ["longtable"], chair: ["chair"], stool: ["stool"],
  longbench: ["benchseat"], trash: ["trash"], custom: ["custom"],
  "fx-door": ["door"], "fx-door2": ["door", "雙開門"], "fx-slide": ["glassdoor", "推拉門"], "fx-auto": ["glassdoor", "自動門"],
  "fx-window": ["window"], "fx-wall": ["innerwall"], "fx-half": ["partition"], "fx-glass": ["glasswall"], "fx-pillar": ["pillar"],
  "fx-ceiling": ["pendant", "吸頂燈"], "fx-down": ["pendant", "嵌燈"], "fx-pendant": ["pendant"], "fx-track": ["track"],
};

interface LegacyItem { id: string; type: string; name: string; w: number; d: number; h?: number; x: number; y: number; rot: number; stationId: string | null }
interface LegacyPlan { app: string; kind: string; name: string; layout: { widthCm: number; depthCm: number; aisleCm: number; items: LegacyItem[]; fixtures?: LegacyItem[] }; stations: { id: string; name: string; stdSec?: number }[] }

const META_ID = "business-flow-lab-plan";

export function parseLegacy(text: string): LegacyPlan {
  const t = text.trim();
  let data: unknown;
  if (t.startsWith("{")) data = JSON.parse(t);
  else {
    const m = t.match(new RegExp(`<metadata id="${META_ID}"><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></metadata>`));
    if (!m) throw new Error("這個檔案不是「餐飲營運模擬器」下載的平面圖（找不到工作區資料）。");
    data = JSON.parse(m[1].replace(/\]\]\]\]><!\[CDATA\[>/g, "]]>"));
  }
  const f = data as LegacyPlan;
  if (f?.app !== "business-flow-lab" || f.kind !== "floor-plan" || !f.layout || !Array.isArray(f.layout.items)) throw new Error("檔案格式不符，請選擇「餐飲營運模擬器」下載的平面圖（SVG 或 JSON）。");
  return f;
}

export const isLegacyFile = (text: string) => text.includes("business-flow-lab");

/** 舊版平面圖 → 2.0 專案。缺少高度的物件用預設值並標記「待確認」。 */
export function legacyToProject(f: LegacyPlan): { project: Project; needCheck: number } {
  const W = f.layout.widthCm / 100;
  const D = f.layout.depthCm / 100;
  const p = makeProject("interior", "自訂空白空間", `${f.name || "舊版平面圖"}（2.0 轉入）`, makeSpace(round(W), round(D), 3));
  p.importedFrom = "business-flow-lab";
  const s = p.schemes[0];
  s.checks.aisle = (f.layout.aisleCm || 90) / 100;
  if (Array.isArray(f.stations) && f.stations.length) {
    s.stations = f.stations.map((st) => ({ id: st.id, name: st.name, sec: typeof st.stdSec === "number" ? st.stdSec : null }));
    s.ops.sequence = s.stations.map((st) => st.id);
  }
  let needCheck = 0;
  const all = [...f.layout.items, ...(f.layout.fixtures ?? [])];
  // 先放平台，再放上面的設備
  const conv: SObj[] = all.map((it) => {
    const [type, rename] = TYPE_MAP[it.type] ?? ["custom"];
    const rot = ((it.rot % 360) + 360) % 360;
    const fw = rot === 90 || rot === 270 ? it.d : it.w;
    const fd = rot === 90 || rot === 270 ? it.w : it.d;
    const c = spec(type);
    const h = typeof it.h === "number" && it.h > 0 ? it.h / 100 : c.h;
    const o = makeObj(type, round((it.x + fw / 2) / 100, 3), round((it.y + fd / 2) / 100, 3), {
      name: it.name || rename || c.name,
      w: it.w / 100,
      d: it.d / 100,
      h,
      rot,
      stationId: it.stationId ?? null,
      needsCheck: !(typeof it.h === "number" && it.h > 0),
      props: { legacyId: it.id, legacyType: it.type },
    });
    if (o.needsCheck) needCheck++;
    return o;
  });
  const order = (o: SObj) => (c(o).platform ? 0 : 1);
  const c = (o: SObj) => spec(o.type);
  conv.sort((a, b) => order(a) - order(b));
  for (const o of conv) {
    s.objects.push(o);
    // 門窗留在原位，不強迫吸附（舊資料可能是室內門）
    settle(s, o, { wallSnap: mountOf(o) === "opening" ? isOnWall(s, o) : true });
  }
  return { project: p, needCheck };
}

function isOnWall(s: Scheme, o: SObj) {
  const { w, d } = s.space;
  return o.x < 0.3 || o.z < 0.3 || o.x > w - 0.3 || o.z > d - 0.3;
}

const BACK_MAP: Record<string, string> = {
  counter: "counter", pass: "pass", pickup: "pickup", showcase: "showcase", "griddle-floor": "griddle", griddle: "griddle", stove2: "stove",
  fryer: "fryer", oven: "oven", toaster: "toaster", microwave: "microwave", sink2: "sink", handsink: "sink", bench: "bench", prep: "prep",
  fridge: "fridge2", underfridge: "underfridge", coffee: "coffee", icemaker: "ice", rack: "shelf", table1: "table2", table2: "table2",
  table4: "table4", longtable: "table6", chair: "chair", stool: "stool", benchseat: "longbench", trash: "trash",
  door: "fx-door", glassdoor: "fx-slide", window: "fx-window", bigwindow: "fx-window", innerwall: "fx-wall", partition: "fx-half",
  glasswall: "fx-glass", pillar: "fx-pillar", pendant: "fx-pendant", track: "fx-track",
};

/** 2.0 方案 → 舊版平面圖 JSON（可匯入原本的餐飲營運模擬器）。只轉換地面上的設備與門窗。 */
export function schemeToLegacy(p: Project, s: Scheme) {
  const items: LegacyItem[] = [];
  const fixtures: LegacyItem[] = [];
  const skipped: string[] = [];
  for (const o of s.objects) {
    if (o.hidden || o.type.startsWith("zone-")) continue;
    const m = mountOf(o);
    if (m === "top" || m === "wall" || m === "facade") { skipped.push(o.name); continue; }
    const rot = (Math.round(o.rot / 90) * 90) % 360;
    const cs = corners({ ...o, rot });
    const x = Math.min(...cs.map((c) => c[0]));
    const z = Math.min(...cs.map((c) => c[1]));
    const t = BACK_MAP[o.type] ?? "custom";
    const it: LegacyItem = { id: o.id, type: t, name: o.name, w: Math.round(o.w * 100), d: Math.round(o.d * 100), h: Math.round(o.h * 100), x: Math.round(x * 100), y: Math.round(z * 100), rot, stationId: o.stationId ?? null };
    (t.startsWith("fx-") ? fixtures : items).push(it);
  }
  const data = {
    app: "business-flow-lab",
    kind: "floor-plan",
    version: 1,
    savedAt: new Date().toISOString(),
    name: `${p.name}－${s.name}`,
    layout: { widthCm: Math.round(s.space.w * 100), depthCm: Math.round(s.space.d * 100), aisleCm: Math.round(s.checks.aisle * 100), items, fixtures },
    stations: s.stations.map((st) => ({ id: st.id, name: st.name, task: st.name, icon: "chef-hat", stdSec: st.sec ?? 60, minSec: st.sec ?? 60, maxSec: st.sec ?? 60, channels: { dineIn: true, takeout: true, delivery: true }, alertQueue: 5 })),
  };
  return { data, skipped, id: uid("x") };
}
