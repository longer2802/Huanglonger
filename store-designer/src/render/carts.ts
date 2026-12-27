/**
 * 攤車 3D 造型（8 種款式）與騎樓周邊擺設（小冰箱、摺疊桌、塑膠椅、廣告旗、排隊欄柱、陽傘、冰桶）。
 * 全部由程式產生幾何，沒有使用外部 3D 模型。
 * 座標：攤車正面（顧客側）朝 +z，員工站在 -z 那一側。
 */
import * as THREE from "three";
import { mat, surface } from "./materials";
import { cartBase, cartStyle, canopyOf, type Canopy } from "../core/arcade";
import type { SObj } from "../core/types";
import type { BuildCtx } from "./builders";

type G = THREE.Object3D;
const own = <T extends THREE.Mesh>(m: T) => {
  m.userData.ownGeo = true;
  m.castShadow = !(m.material as THREE.MeshStandardMaterial).transparent;
  m.receiveShadow = true;
  return m;
};
const B = (g: G, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
  const me = own(new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.002), Math.max(h, 0.002), Math.max(d, 0.002)), m));
  me.position.set(x, y, z);
  g.add(me);
  return me;
};
const Bb = (g: G, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => B(g, w, h, d, m, x, y + h / 2, z);
const C = (g: G, rt: number, rb: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 16) => {
  const me = own(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m));
  me.position.set(x, y + h / 2, z);
  g.add(me);
  return me;
};
/** 輪子：輪軸沿 z（車子往 x 方向推） */
function wheel(g: G, r: number, x: number, y: number, z: number, spokes = false, woodM?: THREE.Material) {
  const tire = own(new THREE.Mesh(new THREE.TorusGeometry(r - 0.02, 0.025, 8, 28), woodM ?? RUBBER()));
  tire.position.set(x, y, z);
  g.add(tire);
  const hub = own(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 12), STEEL()));
  hub.rotation.x = Math.PI / 2;
  hub.position.set(x, y, z);
  g.add(hub);
  const n = spokes ? 10 : 5;
  for (let i = 0; i < n; i++) {
    const s = own(new THREE.Mesh(new THREE.CylinderGeometry(spokes ? 0.004 : 0.012, spokes ? 0.004 : 0.012, r * 2 - 0.06, 6), woodM ?? STEEL()));
    s.rotation.z = (i * Math.PI) / n;
    s.position.set(x, y, z);
    g.add(s);
  }
  if (!spokes && !woodM) {
    const disk = own(new THREE.Mesh(new THREE.CylinderGeometry(r - 0.04, r - 0.04, 0.03, 20), mat("paint", { color: "#3a3a3a", rough: 0.7 })));
    disk.rotation.x = Math.PI / 2;
    disk.position.set(x, y, z);
    g.add(disk);
  }
}
/** 兩點之間的細桿 */
function rod(g: G, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const len = a.distanceTo(b);
  const me = own(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), m));
  me.position.copy(a).add(b).multiplyScalar(0.5);
  me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.add(me);
  return me;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const STEEL = () => mat("steel", { color: "#d3d7da" });
const STEEL_D = () => mat("steel", { color: "#a9aeb2", rough: 0.4 });
const RUBBER = () => mat("paint", { color: "#202020", rough: 0.9 });
const BLACK = () => mat("paint", { color: "#1d1e1f", rough: 0.4 });
const GLASS = (op = 0.28) => mat("glass", { opacity: op });
const GLOW = (c = "#fff1cf", i = 1.2) => {
  const m = mat("emissive", { color: c, emissive: c, emissiveIntensity: i }) as THREE.MeshStandardMaterial;
  m.userData.glow = i;
  return m;
};
const fabric = (c: string) => {
  const m = surface("fabric", c) as THREE.MeshStandardMaterial;
  return m;
};
const woodM = (c: string, dark = false) => mat(dark ? "wood-dark" : "wood-light", { color: c });

/** 文字招牌面板（用品牌字型與 Logo，由 scene 產生貼圖） */
function signPanel(g: G, ctx: BuildCtx, o: SObj, text: string, w: number, h: number, x: number, y: number, z: number, opts: { bg?: string; fg?: string; lit?: boolean; rotY?: number; logo?: boolean } = {}) {
  const t = ctx.signTex({ ...o, type: "cart-sign", w, h, props: { style: "flat", text, bg: opts.bg, fg: opts.fg, logo: opts.logo === false ? "none" : "left", border: false, lit: opts.lit } } as SObj);
  if (!t) return;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: opts.lit ? new THREE.Color("#ffffff") : new THREE.Color("#000"), emissiveMap: opts.lit ? t : null, emissiveIntensity: opts.lit ? (ctx.night ? 0.9 : 0.35) : 0 });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  p.userData.ownGeo = p.userData.ownMat = true;
  p.position.set(x, y, z);
  if (opts.rotY) p.rotation.y = opts.rotY;
  g.add(p);
}

// ───────── 遮棚

function canopy(g: G, o: SObj, ctx: BuildCtx, kind: Canopy, w: number, d: number, top: number, color: string, sign: string) {
  const p = o.props ?? {};
  const postM = STEEL_D();
  const lightsAt = (y: number, z: number, span: number) => {
    if (!p.stringLights) return;
    const n = Math.max(4, Math.round(span / 0.25));
    for (let i = 0; i < n; i++) {
      const x = -span / 2 + (span * (i + 0.5)) / n;
      const sag = Math.sin((i / (n - 1)) * Math.PI) * 0.05;
      const b = own(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), GLOW("#ffd98a", ctx.night ? 2.2 : 0.9)));
      b.position.set(x, y - 0.06 - sag, z);
      g.add(b);
    }
  };
  const barLight = (y: number, z: number, span: number) => {
    if (p.light === false) return;
    B(g, span, 0.02, 0.03, GLOW("#fff1c9", ctx.night ? 1.6 : 0.6), 0, y, z);
    g.userData.light = { y: y - 0.1, intensity: 0.8 };
  };
  if (kind === "awning") {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.018, 0.018, top - o.h, postM, sx * (w / 2 - 0.04), o.h, sz * (d / 2 - 0.04), 8);
    const ww = w + 0.3;
    const n = Math.max(4, Math.round(ww / 0.3));
    for (let i = 0; i < n; i++) {
      const fm = fabric(i % 2 ? "#ffffff" : color);
      const x = -ww / 2 + (i + 0.5) * (ww / n);
      const strip = B(g, ww / n, 0.012, d + 0.5, fm, x, top + 0.08, 0.08);
      strip.rotation.x = 0.16;
      B(g, ww / n, 0.15, 0.01, fm, x, top - 0.07, 0.08 + (d + 0.5) / 2 - 0.02);
    }
    barLight(top - 0.02, d / 2 - 0.05, w - 0.1);
    lightsAt(top - 0.12, d / 2 + 0.3, ww);
  } else if (kind === "flat" || kind === "box") {
    // 兩根後柱懸臂平頂棚（咖啡車常見）
    for (const sx of [-1, 1]) C(g, 0.025, 0.025, top - o.h, postM, sx * (w / 2 - 0.05), o.h, -d / 2 + 0.05, 10);
    const roofM = surface("paint", color);
    Bb(g, w + 0.2, 0.06, d + 0.45, roofM, 0, top, 0.18);
    Bb(g, w + 0.2, 0.22, 0.03, roofM, 0, top - 0.16, 0.18 + (d + 0.45) / 2);
    if (sign) signPanel(g, ctx, o, sign, w * 0.8, 0.18, 0, top - 0.05, 0.18 + (d + 0.45) / 2 + 0.017, { bg: color });
    barLight(top - 0.02, d / 2 + 0.2, w - 0.1);
    lightsAt(top - 0.18, 0.18 + (d + 0.45) / 2 + 0.02, w + 0.2);
  } else if (kind === "roof") {
    // 屋台斜屋頂：四柱、屋脊沿 x、兩片斜面
    const ph = top - 0.35;
    const postW = woodM("#6b4b32", true);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) Bb(g, 0.06, ph - o.h, 0.06, postW, sx * (w / 2 - 0.05), o.h, sz * (d / 2 - 0.05));
    Bb(g, w + 0.1, 0.06, 0.06, postW, 0, ph - 0.06, d / 2 - 0.05);
    Bb(g, w + 0.1, 0.06, 0.06, postW, 0, ph - 0.06, -d / 2 + 0.05);
    const roofM = surface("paint", color);
    const half = d / 2 + 0.3;
    const rise = 0.35;
    const slope = Math.hypot(half, rise);
    for (const sz of [-1, 1]) {
      const r = B(g, w + 0.5, 0.04, slope, roofM, 0, ph + rise / 2, (sz * half) / 2);
      r.rotation.x = sz * Math.atan2(rise, half);
    }
    Bb(g, w + 0.55, 0.06, 0.08, woodM("#3d2f25", true), 0, ph + rise - 0.02, 0);
    // 暖簾（布簾掛在正面屋簷下，分成幾片）
    if (p.noren !== false) {
      const nw = w - 0.1;
      const n = Math.max(3, Math.round(nw / 0.38));
      const nc = p.norenColor || "#24364a";
      const hN = 0.42;
      const yN = ph - 0.06 - hN / 2;
      const zN = d / 2 + 0.02;
      const text = (p.norenText ?? sign ?? "").trim();
      for (let i = 0; i < n; i++) {
        const x = -nw / 2 + (nw * (i + 0.5)) / n;
        B(g, nw / n - 0.02, hN, 0.008, fabric(nc), x, yN, zN);
      }
      if (text) signPanel(g, ctx, o, text, nw * 0.92, hN * 0.8, 0, yN, zN + 0.006, { bg: nc, fg: "#ffffff", logo: false });
    }
    // 燈籠
    if (p.lantern !== false) {
      for (const sx of [-1, 1]) {
        const l = own(new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), GLOW("#e2553f", ctx.night ? 1.8 : 0.55)));
        l.scale.y = 1.25;
        l.position.set(sx * (w / 2 + 0.05), ph - 0.25, d / 2 + 0.05);
        g.add(l);
        B(g, 0.01, 0.12, 0.01, BLACK(), sx * (w / 2 + 0.05), ph - 0.07, d / 2 + 0.05);
      }
      g.userData.light = { y: ph - 0.3, intensity: 0.7 };
    }
    lightsAt(ph - 0.06, d / 2 + 0.25, w + 0.4);
  } else if (kind === "signbox") {
    // 白鐵攤常見：四根細柱撐起頂部燈箱招牌
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.016, 0.016, top - 0.35 - o.h, STEEL(), sx * (w / 2 - 0.03), o.h, sz * (d / 2 - 0.03), 8);
    Bb(g, w + 0.1, 0.35, d * 0.55, STEEL(), 0, top - 0.35, 0);
    const txt = sign || "招牌";
    signPanel(g, ctx, o, txt, w, 0.3, 0, top - 0.175, (d * 0.55) / 2 + 0.003, { bg: color, lit: true });
    signPanel(g, ctx, o, txt, w, 0.3, 0, top - 0.175, -(d * 0.55) / 2 - 0.003, { bg: color, lit: true, rotY: Math.PI });
    barLight(top - 0.37, 0, w - 0.1);
    lightsAt(top - 0.35, d / 2, w);
  } else if (kind === "umbrella") {
    umbrella(g, ctx, color, Math.max(0.9, Math.min(1.3, w * 0.7)), top, w / 2 - 0.12, -d / 2 + 0.1, o.h - 0.25);
    lightsAt(top - 0.4, d / 2 + 0.15, w);
  }
}

/** 陽傘：x,z 為傘桿位置；y0 為傘桿起點高度 */
function umbrella(g: G, ctx: BuildCtx, color: string, r: number, top: number, x: number, z: number, y0 = 0) {
  C(g, 0.017, 0.017, top - y0, STEEL_D(), x, y0, z, 8);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const cone = own(new THREE.Mesh(new THREE.ConeGeometry(r, 0.32, 2, 1, true, (i * Math.PI * 2) / n, (Math.PI * 2) / n), fabric(i % 2 ? "#ffffff" : color)));
    (cone.material as THREE.Material).side = THREE.DoubleSide;
    cone.position.set(x, top - 0.12, z);
    g.add(cone);
  }
  // 傘緣垂邊
  const val = own(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r * 0.98, 0.07, n, 1, true), fabric(color)));
  (val.material as THREE.Material).side = THREE.DoubleSide;
  val.position.set(x, top - 0.31, z);
  g.add(val);
  C(g, 0.03, 0.03, 0.06, STEEL(), x, top + 0.02, z, 8);
  void ctx;
}

// ───────── 攤車本體

export function buildCart(o: SObj, ctx: BuildCtx): THREE.Group {
  const g = new THREE.Group();
  const p = o.props ?? {};
  const st = cartStyle(p.style);
  const kind: Canopy = canopyOf(o);
  const { w, d, h } = o;
  const top = Math.max(h + 0.6, p.topH ?? st.topH);
  const bodyM = surface(o.material || st.material, o.color || ctx.brand.primary);
  const trimM = surface("paint", o.color2 || st.color2 || "#efe5d1");
  const cColor = p.canopyColor || st.canopyColor || ctx.brand.secondary;
  const sign = (p.signText ?? ctx.brand.nameZh ?? "").trim();
  const topM = p.topMat === "steel" ? STEEL() : p.topMat === "stone" ? mat("marble", { color: "#e8e4dc" }) : woodM(ctx.style.woodColor);
  const wn = p.wheels ?? st.wheels;
  const frontSign = (y: number, ww = w * 0.72, hh = 0.26, z = d / 2 + 0.012) => {
    if (sign && p.bodySign !== false) signPanel(g, ctx, o, sign, ww, hh, 0, y, z);
  };
  const style = cartBase(p.style);

  if (style === "yatai") {
    const wr = 0.3;
    const base = 0.32;
    const wM = woodM(o.color || "#a87b52");
    Bb(g, w, h - base - 0.05, d, wM, 0, base, 0);
    // 直向木條
    const n = Math.round(w / 0.12);
    for (let i = 0; i <= n; i++) Bb(g, 0.025, h - base - 0.1, 0.01, woodM(o.color2 || "#3d2f25", true), -w / 2 + (w * i) / n, base + 0.02, d / 2 + 0.006);
    Bb(g, w + 0.16, 0.05, d + 0.14, topM, 0, h - 0.05, 0.03);
    // 大木輪＋拉桿
    if (wn > 0) for (const sz of [-1, 1]) wheel(g, wr, 0, wr, sz * (d / 2 + 0.04), true, woodM("#5a3f2a", true));
    for (const sz of [-1, 1]) rod(g, V(-w / 2, base + 0.05, sz * (d / 2 - 0.05)), V(-w / 2 - 0.7, 0.55, sz * (d / 2 - 0.05)), 0.022, woodM("#5a3f2a", true));
    Bb(g, 0.05, 0.4, 0.05, woodM("#5a3f2a", true), w / 2 - 0.1, 0, 0);
    // 前方木長凳
    if (p.bench !== false) {
      Bb(g, w * 0.85, 0.04, 0.28, woodM(o.color || "#a87b52"), 0, 0.42, d / 2 + 0.45);
      for (const sx of [-1, 1]) Bb(g, 0.05, 0.42, 0.22, woodM("#5a3f2a", true), sx * (w * 0.85 / 2 - 0.08), 0, d / 2 + 0.45);
    }
  } else if (style === "tricycle" || style === "bike") {
    // 前方餐箱、後方腳踏車
    const boxW = style === "bike" ? w * 0.48 : w * 0.58;
    const bx = w / 2 - boxW / 2;
    const wr = style === "bike" ? 0.22 : 0.25;
    const base = wr * 2 + 0.05;
    Bb(g, boxW, h - base - 0.04, d, bodyM, bx, base, 0);
    Bb(g, boxW + 0.06, 0.04, d + 0.06, style === "bike" ? STEEL() : topM, bx, h - 0.04, 0);
    if (style === "bike") {
      // 冰品掀蓋（兩片）
      for (const sx of [-1, 1]) Bb(g, boxW / 2 - 0.04, 0.03, d - 0.08, STEEL(), bx + (sx * boxW) / 4, h, 0);
    } else Bb(g, boxW, 0.03, d, trimM, bx, base, 0);
    // 箱底支架與前輪
    for (const sz of [-1, 1]) wheel(g, wr, bx, wr, sz * (d / 2 - 0.06), false);
    Bb(g, boxW * 0.8, 0.04, 0.04, STEEL_D(), bx, wr, 0);
    // 腳踏車車架
    const rx = -w / 2 + 0.32;
    const rr = 0.3;
    wheel(g, rr, rx, rr, 0, true);
    const fm = mat("paint", { color: p.frameColor || "#2f3432", rough: 0.4, metal: 0.3 });
    const seat = V(rx + 0.28, 0.85, 0);
    const crank = V(rx + 0.42, 0.3, 0);
    const head = V(bx - boxW / 2 - 0.02, 0.85, 0);
    rod(g, V(rx, rr, 0), crank, 0.018, fm);
    rod(g, V(rx, rr, 0), seat, 0.016, fm);
    rod(g, crank, seat, 0.02, fm);
    rod(g, crank, V(bx - boxW / 2, base, 0), 0.022, fm);
    rod(g, seat, head, 0.02, fm);
    rod(g, head, V(bx - boxW / 2, base + 0.1, 0), 0.02, fm);
    Bb(g, 0.24, 0.05, 0.12, BLACK(), seat.x, seat.y, 0);
    rod(g, V(head.x, head.y, -0.25), V(head.x, head.y, 0.25), 0.014, fm);
    C(g, 0.07, 0.07, 0.02, STEEL(), crank.x, crank.y - 0.01, 0.04, 14).rotation.x = Math.PI / 2;
    // 招牌貼在餐箱正面
    if (sign && p.bodySign !== false) signPanel(g, ctx, o, sign, boxW * 0.8, Math.min(0.26, (h - base) * 0.5), bx, base + (h - base) * 0.55, d / 2 + 0.012);
    if (kind === "umbrella") {
      umbrella(g, ctx, cColor, Math.max(0.8, boxW * 1.05), top, bx, -d / 2 + 0.06, h - 0.2);
      return g;
    }
    if (kind !== "none") {
      // 遮棚只蓋在餐箱上方
      const sub = new THREE.Group();
      sub.position.x = bx;
      canopy(sub, { ...o, w: boxW }, ctx, kind, boxW, d, top, cColor, kind === "awning" ? "" : sign);
      if (sub.userData.light) g.userData.light = sub.userData.light;
      g.add(sub);
    }
    return g;
  } else if (style === "kiosk") {
    // 封閉式售貨亭：前方窗口，上方掀蓋
    const wr = 0.14;
    const base = wr * 2 + 0.02;
    const H = top - base;
    const T = 0.04;
    Bb(g, w, h - base, d, bodyM, 0, base, 0);
    Bb(g, w, H, T, bodyM, 0, base, -d / 2 + T / 2);
    for (const sx of [-1, 1]) Bb(g, T, H, d, bodyM, sx * (w / 2 - T / 2), base, 0);
    const winTop = base + H - 0.32;
    Bb(g, w, base + H - winTop, T, bodyM, 0, winTop, d / 2 - T / 2);
    Bb(g, w + 0.08, 0.06, d + 0.08, surface("paint", cColor), 0, base + H, 0);
    // 窗口檯面（向外延伸）
    Bb(g, w - 0.1, 0.04, 0.3, topM, 0, h - 0.04, d / 2 + 0.1);
    // 掀蓋
    const flap = B(g, w - 0.04, 0.03, 0.62, surface("paint", cColor), 0, winTop + 0.12, d / 2 + 0.28);
    flap.rotation.x = -0.32;
    if (sign) signPanel(g, ctx, o, sign, w * 0.8, 0.22, 0, winTop + 0.16, d / 2 + 0.002);
    frontSign(base + (h - base) * 0.5, w * 0.7, 0.22, d / 2 + 0.012);
    if (wn > 0) for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) for (const sz of [-1, 1]) wheel(g, wr, x, wr, sz * (d / 2 - 0.08));
    if (p.light !== false) {
      B(g, w - 0.2, 0.02, 0.03, GLOW("#fff1c9", ctx.night ? 1.6 : 0.6), 0, winTop - 0.04, d / 2 - 0.1);
      g.userData.light = { y: winTop - 0.1, intensity: 0.8 };
    }
    return g;
  } else if (style === "crate") {
    // 木箱堆疊吧台
    const cw = w / 3;
    const ch = (h - 0.05) / 2;
    const cM = woodM(o.color || "#c49a6c");
    const sM = woodM("#8a6440", true);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 2; j++) {
        const x = -w / 2 + cw * (i + 0.5);
        const y = j * ch;
        Bb(g, cw - 0.02, ch - 0.02, d, cM, x, y + 0.01, 0);
        for (let k = 0; k < 3; k++) Bb(g, cw - 0.03, 0.02, 0.01, sM, x, y + 0.04 + k * ((ch - 0.06) / 2.2), d / 2 + 0.005);
      }
    Bb(g, w + 0.12, 0.05, d + 0.1, topM, 0, h - 0.05, 0.02);
    frontSign(h * 0.5, w * 0.6, 0.24, d / 2 + 0.02);
    if (kind === "umbrella") {
      umbrella(g, ctx, cColor, 1.2, top, -w / 2 + 0.1, -d / 2 - 0.25, 0);
      C(g, 0.18, 0.2, 0.12, mat("concrete", { color: "#666" }), -w / 2 + 0.1, 0, -d / 2 - 0.25, 16);
      return g;
    }
  } else if (style === "steel") {
    const wr = 0.11;
    const base = wr * 2 + 0.06;
    const sM = STEEL();
    Bb(g, w, h - base, d, sM, 0, base, 0);
    // 白鐵面板分格
    for (let i = 1; i < 3; i++) Bb(g, 0.015, h - base - 0.06, 0.008, STEEL_D(), -w / 2 + (w * i) / 3, base + 0.03, d / 2 + 0.004);
    Bb(g, w + 0.06, 0.03, d + 0.06, STEEL_D(), 0, h - 0.03, 0);
    // 品牌色腰帶與下緣：白鐵車體才不會跟背景的灰白色混在一起
    if (p.band !== false) {
      const bandM = surface("paint", p.bandColor || ctx.brand.primary);
      Bb(g, w + 0.012, 0.07, d + 0.012, bandM, 0, h - 0.11, 0);
      Bb(g, w + 0.012, 0.06, d + 0.012, bandM, 0, base, 0);
    }
    // 玻璃展示櫃（後半部）
    if (p.glass !== false) {
      const gw = w - 0.1;
      const gd = d * 0.45;
      const gh = 0.38;
      const gz = -d / 2 + gd / 2 + 0.04;
      for (const sx of [-1, 1]) B(g, 0.006, gh, gd, GLASS(0.35), (sx * gw) / 2, h + gh / 2, gz);
      B(g, gw, gh, 0.006, GLASS(0.35), 0, h + gh / 2, gz + gd / 2);
      B(g, gw, 0.006, gd, GLASS(0.35), 0, h + gh, gz);
      for (const sx of [-1, 1]) Bb(g, 0.02, gh, 0.02, STEEL_D(), (sx * gw) / 2, h, gz + gd / 2);
    }
    if (sign && p.bodySign !== false) signPanel(g, ctx, o, sign, w * 0.6, 0.22, 0, base + (h - base) * 0.55, d / 2 + 0.01, { bg: o.color2 && o.color2 !== "#efe5d1" ? o.color2 : ctx.brand.primary });
    if (wn > 0) for (const x of [-w / 2 + 0.15, w / 2 - 0.15]) for (const sz of [-1, 1]) wheel(g, wr, x, wr, sz * (d / 2 - 0.08));
    // 推把（員工側）
    rod(g, V(-w / 2 + 0.05, h * 0.82, -d / 2 - 0.16), V(w / 2 - 0.05, h * 0.82, -d / 2 - 0.16), 0.014, STEEL_D());
    for (const sx of [-1, 1]) rod(g, V(sx * (w / 2 - 0.05), h * 0.82, -d / 2 - 0.16), V(sx * (w / 2 - 0.05), h * 0.82, -d / 2), 0.012, STEEL_D());
  } else if (style === "coffee") {
    const wr = 0.13;
    const base = wr * 2 + 0.04;
    const r = Math.min(0.12, d / 4);
    // 圓角車身：中間方塊＋兩端圓柱
    Bb(g, w - r * 2, h - base - 0.05, d, bodyM, 0, base, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, r, r, h - base - 0.05, bodyM, sx * (w / 2 - r), base, sz * (d / 2 - r), 16);
    for (const sx of [-1, 1]) Bb(g, r * 2, h - base - 0.05, d - r * 2, bodyM, sx * (w / 2 - r), base, 0);
    Bb(g, w - 0.02, 0.16, d + 0.005, surface("paint", o.color2 || st.color2 || "#3b3530"), 0, base, 0);
    Bb(g, w + 0.1, 0.05, d + 0.12, topM, 0, h - 0.05, 0.03);
    frontSign(base + (h - base) * 0.58);
    if (wn > 0) for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) for (const sz of [-1, 1]) wheel(g, wr, x, wr, sz * (d / 2 - 0.06));
  } else {
    // 經典推車
    const wr = 0.16;
    const base = wr + 0.06;
    Bb(g, w, h - base - 0.05, d, bodyM, 0, base, 0);
    Bb(g, w + 0.02, 0.05, d + 0.02, trimM, 0, base, 0);
    Bb(g, w + 0.12, 0.05, d + 0.1, topM, 0, h - 0.05, 0.02);
    for (let i = 0; i < 2; i++) B(g, w - 0.1, 0.02, 0.01, trimM, 0, base + 0.1 + i * (h - base - 0.2), d / 2 + 0.004);
    for (const sx of [-1, 1]) {
      B(g, w / 2 - 0.1, h - base - 0.2, 0.015, surface("paint", "#f4f0e6"), (sx * w) / 4, base + (h - base) / 2, -d / 2 - 0.006);
      B(g, 0.12, 0.02, 0.03, BLACK(), (sx * w) / 4, base + (h - base) * 0.72, -d / 2 - 0.02);
    }
    frontSign(base + (h - base) * 0.5);
    const wx = wn >= 4 ? [-w / 2 + 0.3, w / 2 - 0.3] : wn > 0 ? [0] : [];
    for (const x of wx) for (const sz of [-1, 1]) wheel(g, wr, x, wr, sz * (d / 2 - 0.08));
    rod(g, V(-w / 2 - 0.22, h * 0.8, -d * 0.35), V(-w / 2 - 0.22, h * 0.8, d * 0.35), 0.02, STEEL_D());
    for (const sz of [-1, 1]) rod(g, V(-w / 2 - 0.22, h * 0.8, sz * d * 0.35), V(-w / 2, h * 0.8, sz * d * 0.35), 0.016, STEEL_D());
  }
  if (kind !== "none") canopy(g, o, ctx, kind, w, d, top, cColor, kind === "signbox" || kind === "flat" || kind === "box" || kind === "roof" ? sign : "");
  return g;
}

// ───────── 騎樓周邊擺設

export function buildMiniFridge(o: SObj, ctx: BuildCtx) {
  const g = new THREE.Group();
  const { w, d, h } = o;
  const bodyM = surface(o.material || "paint", o.color || "#f3f3f1");
  Bb(g, w, 0.06, d - 0.04, BLACK(), 0, 0, 0);
  Bb(g, w, h - 0.06, d, bodyM, 0, 0.06, 0);
  // 玻璃門＋飲料
  B(g, w - 0.08, h - 0.26, 0.012, GLASS(0.3), 0, 0.06 + (h - 0.26) / 2 + 0.04, d / 2 + 0.006);
  const rows = Math.max(2, Math.round((h - 0.3) / 0.22));
  const cols = Math.max(2, Math.round((w - 0.1) / 0.09));
  const colors = ["#d94f3d", "#3c8d5a", "#f0b84a", "#2f6fb0", "#e9e2d0"];
  for (let r = 0; r < rows; r++) {
    Bb(g, w - 0.1, 0.01, d - 0.12, STEEL_D(), 0, 0.1 + r * ((h - 0.3) / rows), 0);
    for (let c = 0; c < cols; c++) C(g, 0.028, 0.028, 0.15, mat("paint", { color: colors[(r + c) % colors.length], rough: 0.4 }), -(w - 0.12) / 2 + ((w - 0.12) * (c + 0.5)) / cols, 0.11 + r * ((h - 0.3) / rows), d / 2 - 0.1, 10);
  }
  // 頂部燈箱
  B(g, w - 0.04, 0.12, 0.012, GLOW("#ffffff", ctx.night ? 1.2 : 0.5), 0, h - 0.09, d / 2 + 0.007);
  Bb(g, 0.025, h * 0.5, 0.03, STEEL_D(), w / 2 - 0.06, h * 0.3, d / 2 + 0.02);
  return g;
}

export function buildFoldTable(o: SObj, ctx: BuildCtx) {
  const g = new THREE.Group();
  const { w, d, h } = o;
  const topMat = surface(o.material || "paint", o.color || "#f1efe9");
  Bb(g, w, 0.03, d, topMat, 0, h - 0.03, 0);
  Bb(g, w - 0.04, 0.04, 0.02, STEEL_D(), 0, h - 0.07, d / 2 - 0.03);
  Bb(g, w - 0.04, 0.04, 0.02, STEEL_D(), 0, h - 0.07, -d / 2 + 0.03);
  for (const sx of [-1, 1]) {
    rod(g, V(sx * (w / 2 - 0.08), h - 0.05, -d / 2 + 0.06), V(sx * (w / 2 - 0.08), 0, d / 2 - 0.06), 0.012, STEEL_D());
    rod(g, V(sx * (w / 2 - 0.08), h - 0.05, d / 2 - 0.06), V(sx * (w / 2 - 0.08), 0, -d / 2 + 0.06), 0.012, STEEL_D());
  }
  void ctx;
  return g;
}

export function buildPlasticStool(o: SObj, ctx: BuildCtx) {
  const g = new THREE.Group();
  const { w, d, h } = o;
  const m = surface("paint", o.color || "#d8443a");
  const seat = C(g, w / 2, w / 2, 0.035, m, 0, h - 0.035, 0, 20);
  seat.scale.z = d / w;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) rod(g, V(sx * (w / 2 - 0.05), h - 0.03, sz * (d / 2 - 0.05)), V(sx * (w / 2 + 0.01), 0, sz * (d / 2 + 0.01)), 0.018, m);
  const ring = own(new THREE.Mesh(new THREE.TorusGeometry(w / 2 - 0.02, 0.012, 6, 20), m));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = h * 0.35;
  g.add(ring);
  void ctx;
  return g;
}

export function buildFlag(o: SObj, ctx: BuildCtx) {
  const g = new THREE.Group();
  const { w, h } = o;
  const c = o.color || ctx.brand.primary;
  C(g, 0.2, 0.22, 0.12, mat("paint", { color: "#333", rough: 0.8 }), 0, 0, 0, 16);
  C(g, 0.012, 0.012, h - 0.12, mat("paint", { color: "#ddd" }), 0, 0.12, 0, 8);
  // 直立旗（羽毛旗形狀：上寬下窄）
  const fw = Math.max(0.35, w * 0.8);
  const fh = h - 0.55;
  const fm = fabric(c);
  (fm as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  B(g, fw, fh, 0.005, fm, fw / 2 + 0.015, 0.5 + fh / 2, 0);
  const text = (o.props?.text ?? ctx.brand.nameZh ?? "").trim();
  if (text) {
    signPanel(g, ctx, o, text, fw * 0.9, fh * 0.92, fw / 2 + 0.015, 0.5 + fh / 2, 0.004, { bg: c, logo: false });
    signPanel(g, ctx, o, text, fw * 0.9, fh * 0.92, fw / 2 + 0.015, 0.5 + fh / 2, -0.004, { bg: c, logo: false, rotY: Math.PI });
  }
  return g;
}

export function buildQueue(o: SObj, ctx: BuildCtx) {
  const g = new THREE.Group();
  const { w, h } = o;
  const posts = Math.max(2, Math.round(w / 0.8) + 1);
  const rope = fabric(o.color || ctx.brand.primary);
  for (let i = 0; i < posts; i++) {
    const x = -w / 2 + (w * i) / (posts - 1);
    C(g, 0.16, 0.17, 0.03, STEEL_D(), x, 0, 0, 16);
    C(g, 0.025, 0.025, h - 0.03, STEEL(), x, 0.03, 0, 10);
    C(g, 0.035, 0.035, 0.04, STEEL(), x, h - 0.02, 0, 10);
    if (i < posts - 1) {
      const x2 = -w / 2 + (w * (i + 1)) / (posts - 1);
      for (let k = 0; k < 6; k++) {
        const t0 = k / 6;
        const t1 = (k + 1) / 6;
        const sag = (t: number) => Math.sin(t * Math.PI) * 0.12;
        rod(g, V(x + (x2 - x) * t0, h - 0.08 - sag(t0), 0), V(x + (x2 - x) * t1, h - 0.08 - sag(t1), 0), 0.018, rope);
      }
    }
  }
  return g;
}

export function buildUmbrellaStand(o: SObj, ctx: BuildCtx) {
  const g = new THREE.Group();
  C(g, 0.22, 0.25, 0.12, mat("concrete", { color: "#6a6a6a" }), 0, 0, 0, 16);
  umbrella(g, ctx, o.color || ctx.brand.secondary, Math.max(o.w, o.d) / 2, o.h, 0, 0, 0.12);
  return g;
}

export function buildCooler(o: SObj, ctx: BuildCtx) {
  const g = new THREE.Group();
  const { w, d, h } = o;
  const c = o.color || "#2f7fbf";
  Bb(g, w, h - 0.08, d, surface("paint", c), 0, 0, 0);
  Bb(g, w + 0.02, 0.08, d + 0.02, surface("paint", "#f4f4f2"), 0, h - 0.08, 0);
  for (const sx of [-1, 1]) Bb(g, 0.04, 0.03, d * 0.5, BLACK(), sx * (w / 2 + 0.01), h - 0.15, 0);
  void ctx;
  return g;
}

/** 鐵捲門（嵌在牆上的開口）：拉起時只看到上方捲箱；拉下時是整片橫向肋條 */
export function buildShutter(o: SObj, ctx: BuildCtx) {
  const g = new THREE.Group();
  const { w, h } = o;
  const t = Math.max(o.d, 0.1);
  const c = o.color || "#b9bcbb";
  const frameM = mat("paint", { color: "#3a3d3c", rough: 0.5 });
  // 兩側導軌
  for (const sx of [-1, 1]) Bb(g, 0.06, h, 0.08, frameM, sx * (w / 2 - 0.03), 0, -t / 2 - 0.02);
  // 捲箱（外側）
  Bb(g, w + 0.06, 0.3, 0.3, mat("metal-matte", { color: c, rough: 0.45 }), 0, h - 0.3, -t / 2 - 0.12);
  const open = o.props?.open !== false;
  const drop = open ? 0.12 : h - 0.3;
  if (drop > 0.02) {
    const sM = mat("metal-matte", { color: c, rough: 0.45 });
    Bb(g, w - 0.08, drop, 0.025, sM, 0, h - 0.3 - drop, -t / 2 - 0.02);
    const ribs = Math.floor(drop / 0.09);
    const ribM = mat("metal-matte", { color: "#8f9392", rough: 0.5 });
    for (let i = 1; i < ribs; i++) Bb(g, w - 0.08, 0.012, 0.012, ribM, 0, h - 0.3 - i * 0.09, -t / 2 - 0.04);
    Bb(g, w - 0.08, 0.05, 0.05, frameM, 0, h - 0.3 - drop, -t / 2 - 0.03);
  }
  void ctx;
  return g;
}
