/**
 * 程序化 3D 設備模型：每一種設備都有可辨識的立體造型（門片、把手、旋鈕、水龍頭、椅腳…）。
 * 座標：原點在物件底部中心，+z 是正面，+x 是右邊，尺寸照物件的 w（寬）、d（深）、h（高）。
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mat, surface } from "./materials";
import type { Brand, SObj, StyleSettings } from "../core/types";

export interface BuildCtx {
  style: StyleSettings;
  brand: Brand;
  night: boolean;
  quality: "low" | "mid" | "high";
  tex: (id: string) => THREE.Texture | null;
  signTex: (o: SObj, transparent?: boolean) => THREE.Texture | null;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
const k3 = (v: number) => Math.round(v * 1000);

function boxGeo(w: number, h: number, d: number, r: number) {
  const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const key = `b${k3(w)}|${k3(h)}|${k3(d)}|${k3(rr)}`;
  let g = geoCache.get(key);
  if (!g) {
    g = rr > 0.002 ? new RoundedBoxGeometry(w, h, d, 2, rr) : new THREE.BoxGeometry(w, h, d);
    geoCache.set(key, g);
  }
  return g;
}
function cylGeo(rt: number, rb: number, h: number, seg = 20, open = false) {
  const key = `c${k3(rt)}|${k3(rb)}|${k3(h)}|${seg}|${open}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
    geoCache.set(key, g);
  }
  return g;
}

export function clearGeoCache() {
  for (const g of geoCache.values()) g.dispose();
  geoCache.clear();
}

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const me = new THREE.Mesh(geo, m);
  me.position.set(x, y, z);
  me.castShadow = shadow && !(m as THREE.MeshStandardMaterial).transparent;
  me.receiveShadow = true;
  return me;
}

/** 方塊（以中心定位） */
const B = (g: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0) => {
  const me = mesh(boxGeo(Math.max(w, 0.002), Math.max(h, 0.002), Math.max(d, 0.002), r), m, x, y, z);
  g.add(me);
  return me;
};
/** 方塊（以底部定位） */
const Bb = (g: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0) => B(g, w, h, d, m, x, y + h / 2, z, r);
const C = (g: THREE.Object3D, rt: number, rb: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 20) => {
  const me = mesh(cylGeo(rt, rb, h, seg), m, x, y + h / 2, z);
  g.add(me);
  return me;
};
/** 橫放圓柱（旋鈕、輪子） */
const Cz = (g: THREE.Object3D, r: number, len: number, m: THREE.Material, x: number, y: number, z: number, seg = 18) => {
  const me = mesh(cylGeo(r, r, len, seg), m, x, y, z);
  me.rotation.x = Math.PI / 2;
  g.add(me);
  return me;
};
const Cx = (g: THREE.Object3D, r: number, len: number, m: THREE.Material, x: number, y: number, z: number, seg = 18) => {
  const me = mesh(cylGeo(r, r, len, seg), m, x, y, z);
  me.rotation.z = Math.PI / 2;
  g.add(me);
  return me;
};

const STEEL = () => mat("steel", { color: "#d3d7da" });
const STEEL_D = () => mat("steel", { color: "#a9aeb2", rough: 0.4 });
const DARK = () => mat("paint", { color: "#2b2d30", rough: 0.45, metal: 0.2 });
const BLACK = () => mat("paint", { color: "#18191a", rough: 0.35 });
const RUBBER = () => mat("paint", { color: "#222", rough: 0.9 });
const GLASS = (op = 0.3) => mat("glass", { opacity: op });
const WHITE = () => mat("paint", { color: "#f3f3f1", rough: 0.4 });
const GLOW = (c = "#fff1cf", i = 1.2) => {
  const m = mat("emissive", { color: c, emissive: c, emissiveIntensity: i }) as THREE.MeshStandardMaterial;
  m.userData.glow = i;
  return m;
};
const wood = (ctx: BuildCtx, c?: string, dark = false) => mat(dark ? "wood-dark" : "wood-light", { color: c ?? ctx.style.woodColor });
const body = (o: SObj, ctx: BuildCtx, fallbackColor: string, fallbackMat = "paint") => surface(o.material || fallbackMat, o.color || fallbackColor);

function knobs(g: THREE.Group, n: number, w: number, y: number, z: number, m = BLACK()) {
  for (let i = 0; i < n; i++) Cz(g, 0.022, 0.03, m, -w / 2 + (w * (i + 0.5)) / n, y, z + 0.015);
}

function legs(g: THREE.Group, w: number, d: number, h: number, r: number, m: THREE.Material, inset = 0.04, round = true) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      if (round) C(g, r, r, h, m, sx * (w / 2 - inset), 0, sz * (d / 2 - inset), 12);
      else Bb(g, r * 2, h, r * 2, m, sx * (w / 2 - inset), 0, sz * (d / 2 - inset));
    }
}

function frontTexture(g: THREE.Group, o: SObj, ctx: BuildCtx, w: number, h: number, y: number, z: number, emissive = false) {
  if (!o.texture) return null;
  const t = ctx.tex(o.texture);
  if (!t) return null;
  const m = emissive
    ? new THREE.MeshStandardMaterial({ map: t, emissive: new THREE.Color("#ffffff"), emissiveMap: t, emissiveIntensity: ctx.night ? 0.9 : 0.35, roughness: 0.4 })
    : new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, transparent: true, alphaTest: 0.02 });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  // 依圖片比例放進框裡
  const ar = (t.userData.aspect as number) || 0.75;
  let pw = w;
  let ph = w / ar;
  if (ph > h) { ph = h; pw = h * ar; }
  const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), m);
  p.position.set(0, y, z);
  p.userData.ownGeo = true;
  p.userData.ownMat = true;
  g.add(p);
  return p;
}

type Builder = (o: SObj, ctx: BuildCtx) => THREE.Group;

function cabinetBase(g: THREE.Group, o: SObj, m: THREE.Material, h: number, doors = 2, handle = STEEL_D()) {
  const { w, d } = o;
  Bb(g, w, 0.08, d - 0.06, BLACK(), 0, 0, -0.02);
  Bb(g, w, h - 0.08, d, m, 0, 0.08, 0, 0.012);
  const dw = (w - 0.04) / doors;
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + 0.02 + dw * (i + 0.5);
    B(g, dw - 0.015, h - 0.2, 0.012, m, x, 0.08 + (h - 0.08) / 2, d / 2 + 0.004, 0.004);
    B(g, 0.012, 0.18, 0.02, handle, x + (i % 2 ? -1 : 1) * (dw / 2 - 0.06), 0.08 + (h - 0.08) * 0.72, d / 2 + 0.02);
  }
}

const builders: Record<string, Builder> = {
  griddle(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const bh = h * 0.55;
    Bb(g, w, bh, d, STEEL(), 0, 0.03, 0, 0.01);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.018, 0.018, 0.03, RUBBER(), sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 10);
    Bb(g, w - 0.04, 0.02, d - 0.08, mat("metal-matte", { color: "#2a2b2c", rough: 0.35, metal: 0.8 }), 0, 0.03 + bh, 0.02);
    Bb(g, w, h - bh - 0.03, 0.025, STEEL(), 0, 0.03 + bh, -d / 2 + 0.0125);
    for (const sx of [-1, 1]) Bb(g, 0.02, (h - bh - 0.03) * 0.6, d - 0.03, STEEL(), sx * (w / 2 - 0.01), 0.03 + bh, 0);
    knobs(g, 3, w * 0.7, 0.03 + bh * 0.5, d / 2, BLACK());
    Bb(g, w * 0.8, 0.03, 0.06, STEEL_D(), 0, 0.03 + bh * 0.08, d / 2 + 0.02);
    return g;
  },
  "griddle-floor"(o, ctx) {
    const g = new THREE.Group();
    const top = o.h - 0.06;
    cabinetBase(g, o, STEEL(), top, 2);
    Bb(g, o.w - 0.04, 0.025, o.d - 0.1, mat("metal-matte", { color: "#2a2b2c", rough: 0.35, metal: 0.8 }), 0, top, 0.03);
    Bb(g, o.w, 0.22, 0.025, STEEL(), 0, top, -o.d / 2 + 0.012);
    knobs(g, 3, o.w * 0.6, top - 0.06, o.d / 2 + 0.01);
    void ctx;
    return g;
  },
  stove2(o) {
    const g = new THREE.Group();
    const top = o.h - 0.05;
    cabinetBase(g, o, STEEL(), top, 2);
    Bb(g, o.w, 0.05, o.d, STEEL_D(), 0, top, 0, 0.01);
    for (const sx of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(o.w, o.d) * 0.17, 0.018, 8, 28), BLACK());
      ring.rotation.x = Math.PI / 2;
      ring.position.set((sx * o.w) / 4, top + 0.065, 0.02);
      ring.castShadow = true;
      g.add(ring);
      C(g, 0.06, 0.07, 0.03, BLACK(), (sx * o.w) / 4, top + 0.05, 0.02);
      for (const r of [0, Math.PI / 2]) {
        const bar = B(g, Math.min(o.w, o.d) * 0.42, 0.014, 0.014, BLACK(), (sx * o.w) / 4, top + 0.085, 0.02);
        bar.rotation.y = r;
      }
    }
    Bb(g, o.w, 0.3, 0.03, STEEL(), 0, top, -o.d / 2 + 0.015);
    knobs(g, 4, o.w * 0.8, top - 0.04, o.d / 2 + 0.01);
    return g;
  },
  fryer(o) {
    const g = new THREE.Group();
    const top = o.h - 0.08;
    cabinetBase(g, o, STEEL(), top, 1);
    Bb(g, o.w, 0.04, o.d, STEEL_D(), 0, top, 0);
    Bb(g, o.w - 0.06, 0.012, o.d * 0.55, mat("paint", { color: "#7a5a1e", rough: 0.15, metal: 0.3 }), 0, top + 0.035, 0.02);
    for (const sx of [-1, 1]) {
      const basket = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.4, 0.12, o.d * 0.45), mat("paint", { color: "#c5c8ca", rough: 0.4, metal: 0.8, opacity: 0.85 }));
      basket.position.set((sx * o.w) / 4.2, top + 0.09, 0.03);
      g.add(basket);
      Cz(g, 0.012, 0.22, BLACK(), (sx * o.w) / 4.2, top + 0.16, o.d / 2 + 0.05);
    }
    Bb(g, o.w, 0.25, 0.03, STEEL(), 0, top, -o.d / 2 + 0.015);
    knobs(g, 2, o.w * 0.6, top - 0.06, o.d / 2 + 0.01);
    return g;
  },
  oven(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.015, 0.015, 0.03, RUBBER(), sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 8);
    Bb(g, w, h - 0.03, d, body(o, {} as BuildCtx, "#3b3f42"), 0, 0.03, 0, 0.015);
    const doorW = w * 0.72;
    B(g, doorW, h * 0.72, 0.02, STEEL(), -w / 2 + 0.02 + doorW / 2, 0.03 + (h - 0.03) / 2, d / 2 + 0.008, 0.008);
    B(g, doorW * 0.78, h * 0.4, 0.01, GLOW("#ffb35c", 0.25), -w / 2 + 0.02 + doorW / 2, 0.03 + (h - 0.03) * 0.48, d / 2 + 0.02);
    Cx(g, 0.01, doorW * 0.8, STEEL_D(), -w / 2 + 0.02 + doorW / 2, h * 0.82, d / 2 + 0.05);
    B(g, w * 0.2, h * 0.72, 0.012, BLACK(), w / 2 - 0.02 - w * 0.1, 0.03 + (h - 0.03) / 2, d / 2 + 0.006);
    for (let i = 0; i < 3; i++) Cz(g, 0.018, 0.025, STEEL_D(), w / 2 - 0.02 - w * 0.1, h * (0.72 - i * 0.2), d / 2 + 0.02);
    return g;
  },
  toaster(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    Bb(g, w, h, d, STEEL(), 0, 0, 0, 0.03);
    Bb(g, w * 0.7, 0.01, d * 0.18, BLACK(), 0, h - 0.002, -d * 0.18);
    Bb(g, w * 0.7, 0.01, d * 0.18, BLACK(), 0, h - 0.002, d * 0.12);
    Cz(g, 0.016, 0.02, BLACK(), w * 0.35, h * 0.5, d / 2);
    B(g, w * 0.08, 0.02, 0.03, BLACK(), -w * 0.4, h * 0.7, d / 2 + 0.01);
    return g;
  },
  microwave(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    Bb(g, w, h, d, body(o, {} as BuildCtx, "#e9e9e6"), 0, 0, 0, 0.015);
    B(g, w * 0.66, h * 0.78, 0.01, mat("paint", { color: "#1d2326", rough: 0.15, metal: 0.2 }), -w * 0.14, h / 2, d / 2 + 0.003, 0.005);
    B(g, w * 0.22, h * 0.78, 0.01, mat("paint", { color: "#cfd0cd", rough: 0.4 }), w * 0.36, h / 2, d / 2 + 0.003);
    B(g, w * 0.12, h * 0.12, 0.012, GLOW("#9fe3c3", 0.6), w * 0.36, h * 0.74, d / 2 + 0.006);
    return g;
  },
  hood(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const geo = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * 1.0, 1, 4, 1);
    geo.rotateY(Math.PI / 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = y > 0 ? 0.45 : 1;
      pos.setX(i, pos.getX(i) * (y > 0 ? 0.6 : 1));
      pos.setZ(i, pos.getZ(i) * t - (y > 0 ? 0.27 : 0));
    }
    geo.computeVertexNormals();
    const hood = new THREE.Mesh(geo, STEEL());
    hood.scale.set(w, h * 0.7, d);
    hood.position.set(0, h * 0.35, 0);
    hood.castShadow = true;
    hood.userData.ownGeo = true;
    g.add(hood);
    Bb(g, w * 0.3, h * 0.3, d * 0.35, STEEL(), 0, h * 0.7, -d / 2 + d * 0.175);
    Bb(g, w, 0.03, d, STEEL_D(), 0, 0, 0);
    Bb(g, w * 0.9, 0.012, d * 0.8, mat("paint", { color: "#55595c", metal: 0.7, rough: 0.5 }), 0, -0.006, 0);
    return g;
  },
  fridge(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = body(o, {} as BuildCtx, "#cfd3d6", "steel");
    Bb(g, w, 0.08, d - 0.08, BLACK(), 0, 0, -0.02);
    Bb(g, w, h - 0.08, d, m, 0, 0.08, 0, 0.015);
    B(g, w - 0.04, 0.1, 0.01, BLACK(), 0, h - 0.07, d / 2 + 0.003);
    const doors = w > 0.9 ? 2 : 1;
    const rows = h > 1.5 ? 2 : 1;
    const dw = (w - 0.03) / doors;
    const dh = (h - 0.25) / rows;
    for (let i = 0; i < doors; i++)
      for (let r = 0; r < rows; r++) {
        const x = -w / 2 + 0.015 + dw * (i + 0.5);
        const y = 0.1 + dh * (r + 0.5);
        B(g, dw - 0.012, dh - 0.012, 0.02, m, x, y, d / 2 + 0.008, 0.006);
        const hx = x + (i === 0 ? 1 : -1) * (dw / 2 - 0.05) * (doors === 1 ? -1 : 1);
        B(g, 0.022, Math.min(0.4, dh * 0.5), 0.03, STEEL_D(), hx, y + (r === 0 ? dh * 0.25 : -dh * 0.25), d / 2 + 0.04, 0.008);
      }
    B(g, 0.08, 0.05, 0.005, GLOW("#7ee0ff", 0.4), -w / 2 + 0.1, h - 0.07, d / 2 + 0.01);
    return g;
  },
  chest(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = body(o, {} as BuildCtx, "#eceeee");
    Bb(g, w, h - 0.06, d, m, 0, 0.04, 0, 0.03);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.025, 0.025, 0.04, RUBBER(), sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 10);
    Bb(g, w * 0.48, 0.03, d * 0.9, GLASS(0.5), -w * 0.25 + 0.01, h - 0.025, 0);
    Bb(g, w * 0.48, 0.03, d * 0.9, GLASS(0.5), w * 0.25 - 0.01, h - 0.02, 0);
    Bb(g, w, 0.02, d, m, 0, h - 0.04, 0);
    B(g, 0.12, 0.03, 0.03, STEEL_D(), 0, h - 0.12, d / 2 + 0.015);
    B(g, w * 0.3, 0.06, 0.005, mat("paint", { color: "#4a7fa6" }), -w * 0.25, h * 0.55, d / 2 + 0.002);
    return g;
  },
  underfridge(o) {
    const g = new THREE.Group();
    const top = o.h - 0.04;
    cabinetBase(g, o, body(o, {} as BuildCtx, "#cfd3d6", "steel"), top, o.w > 1.2 ? 3 : 2);
    Bb(g, o.w + 0.02, 0.04, o.d + 0.02, STEEL(), 0, top, 0, 0.005);
    Bb(g, o.w + 0.02, 0.1, 0.02, STEEL(), 0, o.h, -o.d / 2);
    return g;
  },
  showcase(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = body(o, {} as BuildCtx, "#2f3335");
    Bb(g, w, 0.12, d, m, 0, 0, 0, 0.01);
    Bb(g, w, 0.22, d, m, 0, h - 0.22, 0, 0.01);
    B(g, w - 0.06, 0.12, 0.01, GLOW("#ffffff", 0.9), 0, h - 0.11, d / 2 + 0.005);
    for (const sx of [-1, 1]) Bb(g, 0.04, h - 0.34, d, m, sx * (w / 2 - 0.02), 0.12, 0);
    Bb(g, w - 0.08, h - 0.34, 0.03, mat("paint", { color: "#e9eef0", rough: 0.5 }), 0, 0.12, -d / 2 + 0.03);
    const shelfN = 4;
    const colors = ["#e85d4f", "#f2c14e", "#4fa36b", "#3f7cc0", "#f0f0f0", "#a05fc0"];
    for (let i = 0; i < shelfN; i++) {
      const y = 0.15 + ((h - 0.45) * i) / shelfN;
      Bb(g, w - 0.08, 0.012, d - 0.1, GLASS(0.5), 0, y, 0);
      const n = Math.max(2, Math.floor((w - 0.1) / 0.09));
      for (let k = 0; k < n; k++) C(g, 0.03, 0.03, 0.2, mat("paint", { color: colors[(k + i) % colors.length], rough: 0.3 }), -w / 2 + 0.08 + (k * (w - 0.16)) / Math.max(1, n - 1), y + 0.012, 0, 10);
    }
    B(g, w - 0.08, h - 0.36, 0.02, GLASS(0.22), 0, 0.12 + (h - 0.34) / 2, d / 2 - 0.01);
    B(g, 0.025, h * 0.45, 0.04, STEEL_D(), w / 2 - 0.07, h * 0.5, d / 2 + 0.02, 0.008);
    return g;
  },
  icemaker(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    Bb(g, w, h * 0.65, d, STEEL(), 0, 0.06, 0, 0.012);
    legs(g, w, d, 0.06, 0.02, STEEL_D(), 0.05);
    Bb(g, w, h * 0.29, d * 0.92, STEEL(), 0, 0.06 + h * 0.65, -d * 0.04, 0.012);
    const door = B(g, w - 0.06, h * 0.3, 0.025, STEEL_D(), 0, 0.06 + h * 0.48, d / 2 + 0.01, 0.006);
    door.rotation.x = -0.12;
    B(g, w * 0.4, 0.025, 0.03, BLACK(), 0, 0.06 + h * 0.6, d / 2 + 0.04);
    B(g, w * 0.6, 0.06, 0.006, mat("paint", { color: "#2b2d30" }), 0, 0.06 + h * 0.8, d / 2 - 0.03);
    return g;
  },
  handsink(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    Bb(g, w * 0.9, h - 0.16, d * 0.85, STEEL(), 0, 0, -d * 0.05, 0.01);
    Bb(g, w, 0.16, d, STEEL(), 0, h - 0.16, 0, 0.02);
    Bb(g, w * 0.7, 0.02, d * 0.6, mat("paint", { color: "#8d9297", metal: 0.7, rough: 0.3 }), 0, h - 0.015, 0.03);
    Bb(g, w, 0.25, 0.03, STEEL(), 0, h, -d / 2 + 0.015);
    faucet(g, 0, h, -d / 2 + 0.06, 0.24);
    return g;
  },
  sink2(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    legs(g, w, d, h - 0.2, 0.02, STEEL(), 0.05);
    Bb(g, w - 0.1, 0.02, d - 0.1, STEEL_D(), 0, 0.16, 0);
    Bb(g, w, 0.2, d, STEEL(), 0, h - 0.2, 0, 0.01);
    for (const sx of [-1, 1]) Bb(g, w * 0.4, 0.02, d * 0.65, mat("paint", { color: "#8d9297", metal: 0.7, rough: 0.3 }), (sx * w) / 4.2, h - 0.015, 0.03);
    Bb(g, w, 0.28, 0.03, STEEL(), 0, h, -d / 2 + 0.015);
    faucet(g, 0, h, -d / 2 + 0.07, 0.32);
    return g;
  },
  bench(o, ctx) {
    return worktop(o, ctx, false);
  },
  prep(o, ctx) {
    return worktop(o, ctx, true);
  },
  rack(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = body(o, {} as BuildCtx, "#cfd3d6", "steel");
    legs(g, w, d, h, 0.013, m, 0.015);
    const colors = ["#d7c39b", "#b98d5f", "#e8e2d4", "#9fb7a8", "#f0c66b"];
    for (let i = 0; i < 4; i++) {
      const y = 0.15 + ((h - 0.2) * i) / 3;
      Bb(g, w, 0.02, d, m, 0, y, 0, 0.004);
      if (i < 3)
        for (let k = 0; k < 3; k++) {
          const bw = w * (0.18 + ((k * 7 + i * 3) % 5) * 0.03);
          Bb(g, bw, 0.12 + ((k + i) % 3) * 0.05, d * 0.7, mat("paint", { color: colors[(i + k) % colors.length], rough: 0.8 }), -w / 2 + 0.08 + k * (w / 3) + bw / 2 - 0.05, y + 0.02, 0, 0.01);
        }
    }
    return g;
  },
  spice(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    Bb(g, w, 0.02, d, STEEL(), 0, 0, 0);
    Bb(g, w, 0.02, d, STEEL(), 0, h * 0.5, 0);
    for (const sx of [-1, 1]) Bb(g, 0.015, h, d, STEEL(), sx * (w / 2 - 0.008), 0, 0);
    const colors = ["#c0392b", "#f39c12", "#6b4226", "#27ae60", "#ecf0f1"];
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 5; i++) C(g, 0.03, 0.03, h * 0.38, mat("paint", { color: colors[(i + r) % 5], rough: 0.3 }), -w / 2 + 0.07 + (i * (w - 0.14)) / 4, 0.02 + r * h * 0.5, 0, 10);
    return g;
  },
  coffee(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = body(o, {} as BuildCtx, "#2d2f31");
    Bb(g, w, 0.06, d, m, 0, 0, 0, 0.01);
    Bb(g, w, h * 0.55, d * 0.5, m, 0, h * 0.45, -d * 0.25, 0.02);
    for (const sx of [-1, 1]) Bb(g, w * 0.12, h * 0.4, d * 0.5, m, sx * (w / 2 - w * 0.06), 0.06, -d * 0.25);
    Bb(g, w * 0.8, 0.02, d * 0.4, STEEL_D(), 0, 0.06, d * 0.15);
    for (const sx of [-1, 1]) {
      C(g, 0.04, 0.04, 0.05, STEEL(), sx * w * 0.2, h * 0.38, d * 0.02, 14);
      Cz(g, 0.01, 0.12, BLACK(), sx * w * 0.2, h * 0.35, d * 0.12);
    }
    B(g, w * 0.55, 0.06, 0.01, GLOW("#9fd3ff", 0.4), 0, h * 0.82, d * 0.005);
    for (let i = 0; i < 4; i++) C(g, 0.035, 0.03, 0.07, WHITE(), -w * 0.3 + i * w * 0.2, h, -d * 0.25, 12);
    return g;
  },
  sealer(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    Bb(g, w, h * 0.3, d, WHITE(), 0, 0, 0, 0.02);
    Bb(g, w, h * 0.3, d * 0.45, WHITE(), 0, h * 0.7, -d * 0.275, 0.02);
    Bb(g, w * 0.3, h * 0.4, d * 0.3, WHITE(), 0, h * 0.3, -d * 0.35);
    C(g, 0.06, 0.05, h * 0.18, GLASS(0.6), 0, h * 0.3, d * 0.12, 16);
    B(g, w * 0.5, h * 0.08, 0.01, GLOW("#ff9a8a", 0.5), 0, h * 0.15, d / 2 + 0.003);
    return g;
  },
  urn(o) {
    const g = new THREE.Group();
    const r = Math.min(o.w, o.d) / 2;
    C(g, r, r, o.h * 0.85, STEEL(), 0, 0.03, 0, 24);
    C(g, r * 1.02, r * 1.02, 0.03, STEEL_D(), 0, 0, 0, 24);
    C(g, r * 0.95, r, 0.05, STEEL_D(), 0, o.h * 0.88, 0, 24);
    C(g, 0.02, 0.03, 0.05, BLACK(), 0, o.h * 0.93, 0, 10);
    Cz(g, 0.012, 0.07, BLACK(), 0, o.h * 0.15, r + 0.03);
    B(g, 0.03, 0.04, 0.02, BLACK(), 0, o.h * 0.15, r + 0.07);
    return g;
  },
  cabinet(o, ctx) {
    const g = new THREE.Group();
    cabinetBase(g, o, body(o, ctx, ctx.style.furnColor, "wood-light"), o.h - 0.03, o.w > 0.6 ? 2 : 1, BLACK());
    Bb(g, o.w + 0.02, 0.03, o.d + 0.02, wood(ctx), 0, o.h - 0.03, 0);
    return g;
  },
  trash(o) {
    const g = new THREE.Group();
    const r = Math.min(o.w, o.d) / 2;
    C(g, r, r * 0.85, o.h * 0.92, body(o, {} as BuildCtx, "#5d6b62"), 0, 0, 0, 20);
    C(g, r * 1.04, r * 1.04, o.h * 0.08, mat("paint", { color: "#3f4a43" }), 0, o.h * 0.92, 0, 20);
    B(g, r * 0.6, 0.02, 0.03, BLACK(), 0, o.h + 0.005, 0);
    return g;
  },
  counter(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const front = body(o, ctx, ctx.style.woodColor, ctx.style.counterMat);
    Bb(g, w - 0.04, 0.08, d - 0.1, BLACK(), 0, 0, -0.03);
    Bb(g, w, h - 0.12, d - 0.05, front, 0, 0.08, -0.02, 0.012);
    Bb(g, w + 0.06, 0.04, d + 0.06, surface(ctx.style.counterMat === "marble" ? "marble" : "wood-light", ctx.style.counterMat === "marble" ? "#f2f0ec" : ctx.style.woodColor), 0, h - 0.04, 0, 0.01);
    // 正面木條裝飾
    for (let i = 0; i < Math.floor(w / 0.12); i++) B(g, 0.05, h - 0.2, 0.01, front, -w / 2 + 0.06 + i * 0.12, 0.08 + (h - 0.12) / 2, d / 2 - 0.02 + 0.006);
    // 員工側層板
    Bb(g, w - 0.1, 0.02, 0.25, WHITE(), 0, h * 0.55, -d / 2 + 0.15);
    return g;
  },
  pos(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    Bb(g, w, 0.08, d * 0.8, BLACK(), 0, 0, 0, 0.01);
    C(g, 0.02, 0.02, h * 0.45, DARK(), 0, 0.08, -d * 0.15, 8);
    const scr = B(g, w * 0.9, h * 0.45, 0.025, BLACK(), 0, h * 0.68, -d * 0.1, 0.01);
    scr.rotation.x = -0.35;
    const disp = B(g, w * 0.8, h * 0.36, 0.005, GLOW("#cfe9ff", 0.5), 0, h * 0.68, -d * 0.1 + 0.014, 0);
    disp.rotation.x = -0.35;
    return g;
  },
  kiosk(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    Bb(g, w, 0.04, d, DARK(), 0, 0, 0, 0.01);
    Bb(g, w * 0.5, h * 0.55, d * 0.4, body(o, {} as BuildCtx, "#f4f4f2"), 0, 0.04, -d * 0.1, 0.02);
    Bb(g, w, h * 0.42, d * 0.25, body(o, {} as BuildCtx, "#f4f4f2"), 0, h * 0.58, -d * 0.05, 0.03);
    B(g, w * 0.86, h * 0.36, 0.005, GLOW("#d7efff", 0.55), 0, h * 0.79, d * 0.075 + 0.003);
    B(g, w * 0.3, 0.02, 0.06, BLACK(), 0, h * 0.5, d * 0.1);
    return g;
  },
  pass(o, ctx) {
    const g = builders.counter(o, ctx);
    const { w, d, h } = o;
    for (const sx of [-1, 1]) C(g, 0.015, 0.015, 0.45, STEEL(), sx * (w / 2 - 0.05), h, 0, 10);
    Bb(g, w, 0.02, d * 0.7, STEEL(), 0, h + 0.45, 0, 0.005);
    Bb(g, w * 0.9, 0.05, 0.1, mat("paint", { color: "#555" }), 0, h + 0.4, 0);
    B(g, w * 0.85, 0.01, 0.06, GLOW("#ffb070", 0.8), 0, h + 0.395, 0);
    return g;
  },
  pickup(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = body(o, {} as BuildCtx, "#3a3d3f");
    const cols = Math.max(2, Math.round(w / 0.3));
    const rows = Math.max(3, Math.round(h / 0.35));
    for (let i = 0; i <= cols; i++) Bb(g, 0.02, h, d, m, -w / 2 + (i * w) / cols, 0, 0);
    for (let r = 0; r <= rows; r++) Bb(g, w, 0.02, d, m, 0, (r * (h - 0.02)) / rows, 0);
    Bb(g, w, h, 0.01, m, 0, 0, -d / 2);
    const bag = mat("paint", { color: "#d8c3a0", rough: 0.85 });
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) if ((r * 3 + i) % 4 === 1) Bb(g, w / cols - 0.08, (h - 0.02) / rows - 0.1, d * 0.6, bag, -w / 2 + (i + 0.5) * (w / cols), (r * (h - 0.02)) / rows + 0.02, 0, 0.01);
    return g;
  },
  lightbox(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    Bb(g, w, h, d, mat("paint", { color: "#1f2324", rough: 0.4 }), 0, 0, 0, 0.01);
    B(g, w - 0.05, h - 0.05, 0.005, GLOW("#fffaf0", ctx.night ? 1 : 0.6), 0, h / 2, d / 2 + 0.001);
    frontTexture(g, o, ctx, w - 0.06, h - 0.06, h / 2, d / 2 + 0.006, true);
    return g;
  },
  display(o) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = body(o, {} as BuildCtx, "#e9e3d6");
    for (const sx of [-1, 1]) Bb(g, 0.03, h, d, m, sx * (w / 2 - 0.015), 0, 0);
    Bb(g, w, h, 0.02, m, 0, 0, -d / 2 + 0.01);
    const colors = ["#e85d4f", "#f2c14e", "#4fa36b", "#3f7cc0", "#c58b5a"];
    for (let i = 0; i < 4; i++) {
      const y = 0.08 + ((h - 0.15) * i) / 3;
      const shelf = B(g, w - 0.06, 0.02, d * (1 - i * 0.12), m, 0, y, d * i * 0.06 * -1);
      void shelf;
      if (i < 3) for (let k = 0; k < 5; k++) Bb(g, 0.1, 0.16, 0.08, mat("paint", { color: colors[(k + i) % 5], rough: 0.6 }), -w / 2 + 0.12 + k * ((w - 0.24) / 4), y + 0.01, 0, 0.01);
    }
    return g;
  },
  table1: (o, ctx) => table(o, ctx, "pedestal"),
  table2: (o, ctx) => table(o, ctx, "legs"),
  table4: (o, ctx) => table(o, ctx, "legs"),
  longtable: (o, ctx) => table(o, ctx, "legs"),
  bar(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = body(o, ctx, ctx.style.woodColor, ctx.style.counterMat);
    Bb(g, w, h - 0.05, d * 0.6, m, 0, 0, -d * 0.2, 0.01);
    Bb(g, w + 0.04, 0.05, d, wood(ctx), 0, h - 0.05, 0, 0.01);
    Bb(g, w, 0.025, 0.04, STEEL_D(), 0, 0.22, d / 2 - 0.03);
    return g;
  },
  stool(o, ctx) {
    const g = new THREE.Group();
    const r = Math.min(o.w, o.d) / 2;
    C(g, r, r, 0.05, body(o, ctx, ctx.style.furnColor, "wood-light"), 0, o.h - 0.05, 0, 24);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const leg = C(g, 0.012, 0.015, o.h - 0.05, mat("metal-matte", { color: "#2c2c2c" }), Math.cos(a) * r * 0.7, 0, Math.sin(a) * r * 0.7, 8);
      leg.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, 0.008, 6, 24), mat("metal-matte", { color: "#2c2c2c" }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = o.h * 0.35;
    g.add(ring);
    return g;
  },
  chair(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = body(o, ctx, ctx.style.furnColor, "wood-light");
    const seatH = Math.min(0.46, h * 0.54);
    legs(g, w, d, seatH, 0.016, m, 0.04);
    Bb(g, w, 0.035, d, m, 0, seatH, 0, 0.012);
    for (const sx of [-1, 1]) Bb(g, 0.03, h - seatH, 0.03, m, sx * (w / 2 - 0.04), seatH, -d / 2 + 0.04);
    Bb(g, w - 0.04, 0.09, 0.025, m, 0, h - 0.12, -d / 2 + 0.04, 0.008);
    Bb(g, w - 0.1, 0.04, 0.02, m, 0, seatH + 0.14, -d / 2 + 0.04, 0.006);
    return g;
  },
  sofa(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = surface(o.material || "fabric", o.color || "#8aa394");
    Bb(g, w, 0.08, d - 0.05, wood(ctx, undefined, true), 0, 0, 0);
    Bb(g, w - 0.16, 0.18, d - 0.2, m, 0, 0.08, 0.05, 0.04);
    const n = Math.max(1, Math.round((w - 0.16) / 0.6));
    for (let i = 0; i < n; i++) Bb(g, (w - 0.16) / n - 0.02, 0.14, d - 0.24, m, -w / 2 + 0.08 + ((w - 0.16) / n) * (i + 0.5), 0.26, 0.07, 0.05);
    Bb(g, w, h - 0.08, 0.18, m, 0, 0.08, -d / 2 + 0.09, 0.05);
    for (const sx of [-1, 1]) Bb(g, 0.1, 0.5, d, m, sx * (w / 2 - 0.05), 0.08, 0, 0.04);
    return g;
  },
  benchseat(o, ctx) {
    const g = new THREE.Group();
    const m = body(o, ctx, ctx.style.furnColor, "wood-light");
    Bb(g, o.w, 0.05, o.d, m, 0, o.h - 0.05, 0, 0.012);
    for (const sx of [-1, 1]) Bb(g, 0.05, o.h - 0.05, o.d - 0.06, m, sx * (o.w / 2 - 0.12), 0, 0);
    return g;
  },
  partition(o, ctx) {
    const g = new THREE.Group();
    const m = body(o, ctx, ctx.style.woodColor, "wood-light");
    for (const sx of [-1, 1]) Bb(g, 0.05, o.h, Math.max(o.d, 0.04), m, sx * (o.w / 2 - 0.025), 0, 0);
    Bb(g, o.w, 0.05, Math.max(o.d, 0.04), m, 0, o.h - 0.05, 0);
    Bb(g, o.w, 0.05, Math.max(o.d, 0.04), m, 0, 0.05, 0);
    const n = Math.floor(o.w / 0.07);
    for (let i = 1; i < n; i++) Bb(g, 0.025, o.h - 0.15, 0.025, m, -o.w / 2 + i * (o.w / n), 0.1, 0);
    return g;
  },
  wallshelf(o, ctx) {
    const g = new THREE.Group();
    const m = wood(ctx, o.color);
    for (let i = 0; i < 2; i++) {
      Bb(g, o.w, 0.03, o.d, m, 0, i * (o.h - 0.03), 0, 0.006);
      for (const sx of [-1, 1]) Bb(g, 0.02, 0.12, o.d * 0.8, BLACK(), sx * (o.w / 2 - 0.08), i * (o.h - 0.03) - 0.12, -o.d * 0.1);
    }
    const pot = ["#e8dfcf", "#c9b79c", "#f2c14e"];
    for (let k = 0; k < 3; k++) {
      C(g, 0.05, 0.04, 0.1, mat("paint", { color: pot[k], rough: 0.8 }), -o.w / 3 + k * (o.w / 3), 0.03, 0, 12);
      if (k !== 1) {
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), mat("paint", { color: "#6f9b6a", rough: 0.9 }));
        leaf.position.set(-o.w / 3 + k * (o.w / 3), 0.17, 0);
        leaf.castShadow = true;
        g.add(leaf);
      }
      Bb(g, 0.06, 0.18 + k * 0.03, 0.12, mat("paint", { color: ["#2f5d46", "#c5a47e", "#8f3b2e"][k] }), -o.w / 3 + k * (o.w / 3) + 0.08, o.h - 0.0, 0);
    }
    return g;
  },
  door(o, ctx) {
    const g = new THREE.Group();
    const { w, h } = o;
    const t = Math.max(o.d, 0.08);
    const fr = mat("paint", { color: "#3a3a38" });
    frame(g, w, h, t, fr, 0.06);
    B(g, w - 0.12, h - 0.06, 0.04, body(o, ctx, ctx.style.woodColor, "wood-light"), 0, (h - 0.06) / 2, 0, 0.005);
    Cx(g, 0.012, 0.12, STEEL_D(), w / 2 - 0.15, 1.0, 0.04);
    Cx(g, 0.012, 0.12, STEEL_D(), w / 2 - 0.15, 1.0, -0.04);
    return g;
  },
  glassdoor(o) {
    const g = new THREE.Group();
    const { w, h } = o;
    const t = Math.max(o.d, 0.08);
    const fr = mat("metal-matte", { color: "#2e2f30" });
    frame(g, w, h, t, fr, 0.05);
    B(g, w - 0.1, h - 0.05, 0.012, GLASS(0.25), 0, (h - 0.05) / 2, 0);
    for (const sz of [-1, 1]) B(g, 0.025, 0.8, 0.025, STEEL(), w / 2 - 0.14, 1.05, sz * 0.04, 0.01);
    B(g, w - 0.1, 0.06, 0.016, fr, 0, 0.03, 0);
    return g;
  },
  window(o) {
    const g = new THREE.Group();
    const t = Math.max(o.d, 0.08);
    const fr = mat("paint", { color: "#ebe7df" });
    frame(g, o.w, o.h, t, fr, 0.05, true);
    B(g, o.w - 0.08, o.h - 0.08, 0.01, GLASS(0.22), 0, o.h / 2, 0);
    B(g, 0.03, o.h - 0.08, 0.04, fr, 0, o.h / 2, 0);
    Bb(g, o.w + 0.06, 0.03, t + 0.08, fr, 0, -0.03, 0);
    return g;
  },
  bigwindow(o) {
    const g = new THREE.Group();
    const t = Math.max(o.d, 0.08);
    const fr = mat("metal-matte", { color: "#2e2f30" });
    frame(g, o.w, o.h, t, fr, 0.045, true);
    B(g, o.w - 0.08, o.h - 0.08, 0.01, GLASS(0.2), 0, o.h / 2, 0);
    const n = Math.max(1, Math.round(o.w / 0.9));
    for (let i = 1; i < n; i++) B(g, 0.035, o.h - 0.08, 0.05, fr, -o.w / 2 + (i * o.w) / n, o.h / 2, 0);
    B(g, o.w - 0.08, 0.035, 0.05, fr, 0, o.h * 0.82, 0);
    return g;
  },
  takeout(o, ctx) {
    const g = new THREE.Group();
    const t = Math.max(o.d, 0.08);
    const fr = mat("metal-matte", { color: "#2e2f30" });
    frame(g, o.w, o.h, t, fr, 0.04, true);
    B(g, o.w * 0.5, o.h - 0.08, 0.012, GLASS(0.25), -o.w * 0.22, o.h / 2, -0.015);
    B(g, o.w * 0.5, o.h - 0.08, 0.012, GLASS(0.25), o.w * 0.18, o.h / 2, 0.015);
    // 外側出餐平台
    Bb(g, o.w + 0.1, 0.04, 0.32, wood(ctx), 0, -0.04, -t / 2 - 0.16);
    Bb(g, o.w + 0.1, 0.04, 0.22, wood(ctx), 0, -0.04, t / 2 + 0.11);
    return g;
  },
  glasswall(o) {
    const g = new THREE.Group();
    const fr = mat("metal-matte", { color: "#2e2f30" });
    Bb(g, o.w, 0.06, 0.06, fr, 0, 0, 0);
    Bb(g, o.w, 0.04, 0.06, fr, 0, o.h - 0.04, 0);
    for (const sx of [-1, 1]) Bb(g, 0.04, o.h, 0.06, fr, sx * (o.w / 2 - 0.02), 0, 0);
    B(g, o.w - 0.08, o.h - 0.1, 0.012, GLASS(0.18), 0, o.h / 2, 0);
    const n = Math.max(1, Math.round(o.w / 1));
    for (let i = 1; i < n; i++) Bb(g, 0.03, o.h, 0.05, fr, -o.w / 2 + (i * o.w) / n, 0, 0);
    return g;
  },
  innerwall(o, ctx) {
    const g = new THREE.Group();
    Bb(g, o.w, o.h, o.d, surface(ctx.style.wallMat, o.color || ctx.style.wallColor), 0, 0, 0);
    return g;
  },
  pillar(o, ctx) {
    const g = new THREE.Group();
    Bb(g, o.w, o.h, o.d, surface(ctx.style.wallMat, o.color || ctx.style.wallColor), 0, 0, 0, 0.01);
    return g;
  },
  pendant(o, ctx) {
    const g = new THREE.Group();
    const r = Math.min(o.w, o.d) / 2;
    const shadeH = Math.min(0.28, o.h * 0.4);
    C(g, 0.004, 0.004, o.h - shadeH, BLACK(), 0, shadeH, 0, 6);
    C(g, 0.04, 0.04, 0.02, BLACK(), 0, o.h - 0.02, 0, 10);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.03, r, shadeH, 24, 1, true), surface(o.material || "paint", o.color || ctx.brand.primary));
    (shade.material as THREE.Material).side = THREE.DoubleSide;
    shade.position.y = shadeH / 2;
    shade.castShadow = true;
    shade.userData.ownGeo = true;
    g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), GLOW("#fff1c9", ctx.night ? 2 : 0.8));
    bulb.position.y = 0.02;
    bulb.userData.ownGeo = true;
    g.add(bulb);
    g.userData.light = { y: 0, intensity: 1 };
    return g;
  },
  track(o) {
    const g = new THREE.Group();
    Bb(g, o.w, 0.035, 0.035, BLACK(), 0, o.h - 0.035, 0);
    const n = Math.max(2, Math.round(o.w / 0.5));
    for (let i = 0; i < n; i++) {
      const x = -o.w / 2 + ((i + 0.5) * o.w) / n;
      Bb(g, 0.015, 0.06, 0.015, BLACK(), x, o.h - 0.1, 0);
      const spot = C(g, 0.035, 0.03, 0.11, BLACK(), x, o.h - 0.2, 0.02, 14);
      spot.rotation.x = 0.4;
      B(g, 0.05, 0.005, 0.05, GLOW("#fff1c9", 1), x, o.h - 0.205, 0.04);
    }
    g.userData.light = { y: 0, intensity: 0.6 };
    return g;
  },
  walllamp(o, ctx) {
    const g = new THREE.Group();
    Bb(g, 0.08, 0.12, 0.02, BLACK(), 0, o.h * 0.2, -o.d / 2 + 0.01);
    Cz(g, 0.01, o.d * 0.6, BLACK(), 0, o.h * 0.3, -o.d * 0.1);
    const shade = C(g, 0.05, 0.09, o.h * 0.45, surface("paint", o.color || ctx.brand.secondary), 0, o.h * 0.4, o.d * 0.15, 18);
    void shade;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), GLOW("#fff1c9", 1.2));
    b.position.set(0, o.h * 0.42, o.d * 0.15);
    b.userData.ownGeo = true;
    g.add(b);
    g.userData.light = { y: o.h * 0.4, intensity: 0.5 };
    return g;
  },
  ac(o) {
    const g = new THREE.Group();
    Bb(g, o.w, o.h, o.d, WHITE(), 0, 0, 0, 0.04);
    B(g, o.w * 0.9, 0.04, 0.02, mat("paint", { color: "#d8d8d4" }), 0, 0.06, o.d / 2 - 0.02);
    B(g, 0.05, 0.015, 0.005, GLOW("#7ee0ff", 0.6), o.w * 0.35, o.h * 0.7, o.d / 2 + 0.002);
    return g;
  },
  clock(o, ctx) {
    const g = new THREE.Group();
    const r = Math.min(o.w, o.h) / 2;
    const face = Cz(g, r, 0.04, WHITE(), 0, r, 0, 32);
    void face;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.015, 8, 32), wood(ctx));
    rim.position.set(0, r, 0.0);
    g.add(rim);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      B(g, 0.01, 0.03, 0.005, BLACK(), Math.sin(a) * r * 0.82, r + Math.cos(a) * r * 0.82, 0.022).rotation.z = -a;
    }
    const hh = B(g, 0.012, r * 0.5, 0.005, BLACK(), 0, r + r * 0.22, 0.026);
    hh.rotation.z = -0.9;
    hh.position.x = Math.sin(0.9) * r * 0.22;
    hh.position.y = r + Math.cos(0.9) * r * 0.22;
    const mh = B(g, 0.008, r * 0.75, 0.005, BLACK(), 0, r, 0.028);
    mh.rotation.z = 2.2;
    mh.position.x = Math.sin(2.2) * r * 0.33 * -1;
    mh.position.y = r - Math.cos(2.2) * r * -0.33;
    return g;
  },
  plant(o) {
    const g = new THREE.Group();
    const r = Math.min(o.w, o.d) / 2;
    const potH = Math.min(0.4, o.h * 0.32);
    C(g, r * 0.7, r * 0.55, potH, mat("paint", { color: o.color || "#e8dfcf", rough: 0.85 }), 0, 0, 0, 20);
    C(g, r * 0.66, r * 0.66, 0.02, mat("paint", { color: "#5a4632" }), 0, potH - 0.025, 0, 20);
    C(g, 0.015, 0.02, o.h * 0.5, mat("paint", { color: "#6b5236" }), 0, potH, 0, 6);
    const leafM = mat("paint", { color: "#5f8f6e", rough: 0.85 });
    const leafM2 = mat("paint", { color: "#7fae7d", rough: 0.85 });
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = r * (0.35 + (i % 3) * 0.12);
      const l = new THREE.Mesh(new THREE.IcosahedronGeometry(r * (0.42 + (i % 2) * 0.1), 0), i % 2 ? leafM : leafM2);
      l.position.set(Math.cos(a) * rr, potH + (o.h - potH) * (0.45 + ((i * 37) % 5) * 0.1), Math.sin(a) * rr);
      l.rotation.set(i, i * 2, 0);
      l.castShadow = true;
      l.userData.ownGeo = true;
      g.add(l);
    }
    const top = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.5, 0), leafM);
    top.position.y = o.h - r * 0.4;
    top.castShadow = true;
    top.userData.ownGeo = true;
    g.add(top);
    return g;
  },
  painting(o, ctx) {
    const g = new THREE.Group();
    Bb(g, o.w, o.h, Math.max(0.02, o.d), wood(ctx, o.color || "#3a2f27", true), 0, 0, 0, 0.005);
    B(g, o.w - 0.06, o.h - 0.06, 0.005, mat("paint", { color: "#f7f3ea" }), 0, o.h / 2, Math.max(0.02, o.d) / 2 + 0.001);
    if (!frontTexture(g, o, ctx, o.w - 0.08, o.h - 0.08, o.h / 2, Math.max(0.02, o.d) / 2 + 0.004)) {
      // 沒有圖片時畫一幅簡單的山景
      B(g, o.w - 0.1, (o.h - 0.1) * 0.4, 0.004, mat("paint", { color: "#8fb3a1" }), 0, o.h * 0.35, Math.max(0.02, o.d) / 2 + 0.004);
      const sun = Cz(g, Math.min(o.w, o.h) * 0.1, 0.004, mat("paint", { color: ctx.brand.secondary }), o.w * 0.2, o.h * 0.68, Math.max(0.02, o.d) / 2 + 0.004, 20);
      void sun;
    }
    return g;
  },
  curtain(o, ctx) {
    const g = new THREE.Group();
    const m = surface(o.material || "fabric", o.color || "#efe6d3");
    Cx(g, 0.012, o.w + 0.1, STEEL_D(), 0, o.h + 0.03, 0);
    const n = Math.max(4, Math.round(o.w / 0.12));
    for (let i = 0; i < n; i++) Bb(g, o.w / n + 0.01, o.h, 0.02, m, -o.w / 2 + (i + 0.5) * (o.w / n), 0, (i % 2 ? 1 : -1) * 0.018);
    void ctx;
    return g;
  },
  sign(o, ctx) {
    const g = new THREE.Group();
    const p = o.props ?? {};
    const style = p.style ?? "flat";
    const { w, h } = o;
    const d = Math.max(o.d, 0.04);
    if (style === "letters" || style === "neon") {
      // 立體文字：多層字形堆出厚度
      Bb(g, w, h, 0.02, mat("paint", { color: p.panel ?? "#2b2b2b", rough: 0.6 }), 0, 0, -d / 2 + 0.01);
      const t = ctx.signTex(o, true);
      if (t) {
        const layers = style === "neon" ? 2 : 6;
        for (let i = 0; i < layers; i++) {
          const top = i === layers - 1;
          const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.35, color: top ? "#ffffff" : "#8a8a8a", roughness: 0.4, emissive: style === "neon" || (p.lit && ctx.night) ? new THREE.Color("#ffffff") : new THREE.Color("#000"), emissiveMap: t, emissiveIntensity: style === "neon" ? (ctx.night ? 1.6 : 0.8) : 0.5 });
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
          pl.position.set(0, h / 2, -d / 2 + 0.03 + i * 0.006);
          pl.castShadow = top;
          pl.userData.ownGeo = pl.userData.ownMat = true;
          g.add(pl);
        }
      }
      return g;
    }
    if (style === "banner") {
      Cx(g, 0.015, w + 0.1, wood(ctx), 0, h, d / 2);
      Cx(g, 0.015, w + 0.1, wood(ctx), 0, 0, d / 2);
    } else {
      const frameM = style === "wood" ? wood(ctx, o.color2 || "#7a5a3a", true) : mat("paint", { color: o.color2 || "#2a2a28", rough: 0.4 });
      Bb(g, w, h, d, frameM, 0, 0, 0, 0.01);
    }
    const t = ctx.signTex(o);
    if (t) {
      const lit = style === "lightbox" || (p.lit && ctx.night);
      const m = new THREE.MeshStandardMaterial({ map: t, roughness: style === "wood" ? 0.8 : 0.45, emissive: lit ? new THREE.Color("#ffffff") : new THREE.Color("#000000"), emissiveMap: t, emissiveIntensity: lit ? (ctx.night ? 0.95 : 0.35) : 0 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w - (style === "banner" ? 0 : 0.03), h - (style === "banner" ? 0 : 0.03)), m);
      pl.position.set(0, h / 2, d / 2 + 0.003);
      pl.userData.ownGeo = pl.userData.ownMat = true;
      g.add(pl);
    }
    if (p.lit && style !== "lightbox")
      for (const sx of [-0.33, 0, 0.33]) {
        Bb(g, 0.02, 0.02, 0.22, BLACK(), w * sx, h, d / 2 + 0.11);
        C(g, 0.03, 0.04, 0.06, BLACK(), w * sx, h - 0.03, d / 2 + 0.22, 10);
      }
    return g;
  },
  bladesign(o, ctx) {
    const g = new THREE.Group();
    const r = Math.min(o.w, o.h) / 2;
    // 側招牌垂直於牆面（沿著正面方向伸出）
    Bb(g, 0.03, 0.03, r * 0.5, BLACK(), 0, o.h - 0.04, -0.05);
    const disc = mesh(cylGeo(r, r, 0.06, 40), mat("paint", { color: o.color || ctx.brand.primary }), 0, r, r * 0.55 + 0.05);
    disc.rotation.z = Math.PI / 2;
    g.add(disc);
    const t = ctx.signTex({ ...o, w: r * 2, h: r * 2, props: { ...(o.props ?? {}), style: "round" } });
    if (t) {
      const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, emissive: new THREE.Color(ctx.night ? "#ffffff" : "#000"), emissiveMap: t, emissiveIntensity: ctx.night ? 0.8 : 0 });
      for (const sx of [-1, 1]) {
        const pl = new THREE.Mesh(new THREE.CircleGeometry(r * 0.92, 40), m);
        pl.position.set(sx * 0.032, r, r * 0.55 + 0.05);
        pl.rotation.y = (sx * Math.PI) / 2;
        pl.userData.ownGeo = true;
        g.add(pl);
      }
    }
    return g;
  },
  menuboard(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = wood(ctx, o.color || "#6e4f36", true);
    const ang = Math.atan((d / 2 - 0.03) / h);
    const len = h / Math.cos(ang);
    for (const s of [1, -1]) {
      const pivot = new THREE.Group();
      pivot.position.set(0, h, 0);
      pivot.rotation.x = -s * ang;
      const board = new THREE.Group();
      board.position.y = -len;
      if (s === -1) board.rotation.y = Math.PI;
      Bb(board, w, len, 0.03, m, 0, 0, 0, 0.008);
      B(board, w - 0.08, len - 0.1, 0.004, mat("paint", { color: "#2b3a33", rough: 0.9 }), 0, len / 2, 0.016);
      if (s === 1) frontTexture(board, o, ctx, w - 0.1, len - 0.12, len / 2, 0.02);
      pivot.add(board);
      g.add(pivot);
    }
    return g;
  },
  awning(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const c1 = o.color || ctx.brand.primary;
    const c2 = o.color2 || "#ffffff";
    const n = Math.max(4, Math.round(w / 0.3));
    const slope = Math.atan2(h, d);
    const len = Math.hypot(h, d);
    for (let i = 0; i < n; i++) {
      const strip = B(g, w / n, 0.012, len, surface("fabric", i % 2 ? c2 : c1), -w / 2 + (i + 0.5) * (w / n), h / 2, 0);
      strip.rotation.x = slope;
      // 前緣波浪布
      const v = B(g, w / n, 0.16, 0.008, surface("fabric", i % 2 ? c2 : c1), -w / 2 + (i + 0.5) * (w / n), -0.08, d / 2);
      void v;
    }
    for (const sx of [-1, 1]) {
      const arm = B(g, 0.02, 0.02, len, BLACK(), sx * (w / 2 - 0.02), h / 2 - 0.02, 0);
      arm.rotation.x = slope;
    }
    Bb(g, w, 0.05, 0.05, BLACK(), 0, h - 0.04, -d / 2 + 0.025);
    return g;
  },
  outtable(o, ctx) {
    const g = new THREE.Group();
    const r = Math.min(o.w, o.d) / 2;
    C(g, r * 0.95, r * 0.95, 0.03, wood(ctx), 0, o.h - 0.03, 0, 28);
    C(g, 0.025, 0.025, o.h - 0.03, BLACK(), 0, 0, 0, 10);
    C(g, r * 0.5, r * 0.55, 0.02, BLACK(), 0, 0, 0, 20);
    for (const sx of [-1, 1]) {
      const ch = builders.chair({ ...o, w: 0.42, d: 0.42, h: 0.82, color: undefined, material: undefined }, ctx);
      ch.position.set(sx * (r + 0.15), 0, 0);
      ch.rotation.y = (sx * Math.PI) / 2;
      g.add(ch);
    }
    C(g, 0.015, 0.015, 2.1, STEEL_D(), 0, 0, 0, 8);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(r * 1.9, 0.35, 8, 1, true), surface("fabric", o.color || ctx.brand.secondary));
    (umb.material as THREE.Material).side = THREE.DoubleSide;
    umb.position.y = 2.05;
    umb.castShadow = true;
    umb.userData.ownGeo = true;
    g.add(umb);
    return g;
  },
  cart(o, ctx) {
    const g = new THREE.Group();
    const p = o.props ?? {};
    const { w, d, h } = o;
    const bodyM = surface(o.material || "paint", o.color || ctx.brand.primary);
    const trim = surface("paint", o.color2 || "#e9dcc3");
    const wheelR = 0.16;
    const base = wheelR + 0.06;
    // 車體
    Bb(g, w, h - base - 0.05, d, bodyM, 0, base, 0, 0.03);
    Bb(g, w + 0.02, 0.05, d + 0.02, trim, 0, base, 0, 0.01);
    // 檯面（木頭）
    Bb(g, w + 0.12, 0.05, d + 0.1, wood(ctx), 0, h - 0.05, 0.02, 0.012);
    // 顧客側（正面）木頭飾條、員工側收納門
    for (let i = 0; i < 3; i++) B(g, w - 0.1, 0.02, 0.01, trim, 0, base + 0.15 + i * ((h - base - 0.2) / 3), d / 2 + 0.004);
    for (const sx of [-1, 1]) {
      B(g, w / 2 - 0.1, h - base - 0.2, 0.015, surface("paint", "#f4f0e6"), (sx * w) / 4, base + (h - base) / 2, -d / 2 - 0.006, 0.005);
      B(g, 0.12, 0.02, 0.03, BLACK(), (sx * w) / 4, base + (h - base) * 0.72, -d / 2 - 0.02);
    }
    // 輪子
    const wn = p.wheels ?? 4;
    const wx = wn >= 4 ? [-w / 2 + 0.3, w / 2 - 0.3] : [0];
    for (const x of wx)
      for (const sz of [-1, 1]) {
        Cx(g, wheelR, 0.08, RUBBER(), x, wheelR, sz * (d / 2 - 0.08), 20).rotation.set(0, Math.PI / 2, Math.PI / 2);
        const hub = Cx(g, wheelR * 0.45, 0.09, STEEL(), x, wheelR, sz * (d / 2 - 0.08), 14);
        hub.rotation.set(0, Math.PI / 2, Math.PI / 2);
      }
    // 推把
    Cx(g, 0.02, d * 0.7, STEEL_D(), -w / 2 - 0.22, h * 0.8, 0).rotation.set(Math.PI / 2, 0, 0);
    for (const sz of [-1, 1]) {
      const arm = Cx(g, 0.018, 0.25, STEEL_D(), -w / 2 - 0.11, h * 0.8, sz * d * 0.35);
      void arm;
    }
    // 遮棚
    if (p.canopy !== false) {
      const ch = 2.2;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.02, 0.02, ch - h, STEEL_D(), sx * (w / 2 - 0.04), h, sz * (d / 2 - 0.04), 10);
      const cc = p.canopyColor || ctx.brand.secondary;
      const n = Math.max(4, Math.round((w + 0.3) / 0.3));
      for (let i = 0; i < n; i++) {
        const strip = B(g, (w + 0.3) / n, 0.015, d + 0.5, surface("fabric", i % 2 ? "#ffffff" : cc), -(w + 0.3) / 2 + (i + 0.5) * ((w + 0.3) / n), ch + 0.08, 0.08);
        strip.rotation.x = 0.16;
        B(g, (w + 0.3) / n, 0.15, 0.01, surface("fabric", i % 2 ? "#ffffff" : cc), -(w + 0.3) / 2 + (i + 0.5) * ((w + 0.3) / n), ch - 0.07, 0.08 + (d + 0.5) / 2 - 0.02);
      }
      // 燈條
      if (p.light !== false) {
        B(g, w - 0.1, 0.02, 0.03, GLOW("#fff1c9", ctx.night ? 1.6 : 0.6), 0, ch - 0.02, d / 2 - 0.05);
        g.userData.light = { y: ch - 0.1, intensity: 0.8 };
      }
    }
    return g;
  },
  foodtruck(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const bodyM = surface(o.material || "paint", o.color || ctx.brand.primary);
    const wheelR = 0.33;
    const base = wheelR + 0.12;
    const cabW = w * 0.24;
    Bb(g, w - cabW, h - base, d, bodyM, -cabW / 2, base, 0, 0.06);
    Bb(g, cabW, (h - base) * 0.75, d, surface("paint", "#f4f0e6"), w / 2 - cabW / 2, base, 0, 0.08);
    B(g, 0.02, (h - base) * 0.3, d * 0.85, GLASS(0.4), w / 2 + 0.001, base + (h - base) * 0.55, 0);
    // 服務窗口（正面）
    B(g, (w - cabW) * 0.6, (h - base) * 0.32, 0.03, mat("paint", { color: "#2a2724" }), -cabW / 2, base + (h - base) * 0.6, d / 2 + 0.005);
    const flap = B(g, (w - cabW) * 0.64, 0.03, 0.5, bodyM, -cabW / 2, base + (h - base) * 0.8, d / 2 + 0.25);
    flap.rotation.x = -0.25;
    Bb(g, (w - cabW) * 0.62, 0.04, 0.3, wood(ctx), -cabW / 2, base + (h - base) * 0.42, d / 2 + 0.15);
    for (const x of [-w / 2 + 0.7, w / 2 - 0.6])
      for (const sz of [-1, 1]) {
        const t = Cx(g, wheelR, 0.22, RUBBER(), x, wheelR, sz * (d / 2 - 0.05), 24);
        t.rotation.set(Math.PI / 2, 0, 0);
        const hb = Cx(g, wheelR * 0.5, 0.24, STEEL(), x, wheelR, sz * (d / 2 - 0.05), 14);
        hb.rotation.set(Math.PI / 2, 0, 0);
      }
    return g;
  },
  tent(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const legH = h - 0.6;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      Bb(g, 0.04, legH, 0.04, STEEL_D(), sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02));
      Bb(g, 0.16, 0.02, 0.16, BLACK(), sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02));
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true), surface("fabric", o.color || "#fbf6ea"));
    (roof.material as THREE.Material).side = THREE.DoubleSide;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w, 0.6, d);
    roof.position.y = legH + 0.3;
    roof.castShadow = true;
    roof.userData.ownGeo = true;
    g.add(roof);
    // 布邊
    const c2 = surface("fabric", o.color2 || ctx.brand.primary);
    B(g, w, 0.22, 0.01, c2, 0, legH - 0.11, d / 2);
    B(g, w, 0.22, 0.01, c2, 0, legH - 0.11, -d / 2);
    B(g, 0.01, 0.22, d, c2, w / 2, legH - 0.11, 0);
    B(g, 0.01, 0.22, d, c2, -w / 2, legH - 0.11, 0);
    return g;
  },
  "booth-table"(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    Bb(g, w, 0.03, d, WHITE(), 0, h - 0.03, 0);
    const cloth = surface("fabric", o.color || ctx.brand.primary);
    Bb(g, w + 0.04, h - 0.02, d + 0.04, cloth, 0, 0.0, 0, 0.01);
    Bb(g, w + 0.06, 0.015, d + 0.06, cloth, 0, h - 0.01, 0);
    frontTexture(g, o, ctx, w * 0.6, h * 0.7, h * 0.5, d / 2 + 0.025);
    return g;
  },
  "booth-rack"(o, ctx) {
    const g = new THREE.Group();
    const { w, d, h } = o;
    const m = wood(ctx);
    for (const sx of [-1, 1]) {
      const side = B(g, 0.03, h, d, m, sx * (w / 2 - 0.015), h / 2, 0);
      void side;
    }
    const colors = ["#f2c14e", "#e8dfcf", "#c58b5a", "#8fb3a1"];
    for (let i = 0; i < 4; i++) {
      const y = 0.15 + i * ((h - 0.25) / 3);
      const z = d / 2 - 0.1 - i * (d / 6);
      const sh = B(g, w - 0.03, 0.02, d * 0.45, m, 0, y, z - d * 0.1);
      sh.rotation.x = 0.15;
      for (let k = 0; k < 4; k++) Bb(g, 0.12, 0.12, 0.1, mat("paint", { color: colors[(i + k) % 4], rough: 0.6 }), -w / 2 + 0.14 + k * ((w - 0.28) / 3), y + 0.01, z - d * 0.1, 0.02);
    }
    return g;
  },
  backdrop(o, ctx) {
    const g = new THREE.Group();
    const { w, h } = o;
    const d = Math.max(o.d, 0.04);
    for (const sx of [-1, 1]) {
      Bb(g, 0.04, h, 0.04, STEEL_D(), sx * (w / 2 - 0.02), 0, 0);
      Bb(g, 0.04, 0.02, 0.5, BLACK(), sx * (w / 2 - 0.02), 0, 0);
    }
    Bb(g, w - 0.08, h - 0.1, 0.02, surface("fabric", o.color || ctx.brand.primary), 0, 0.08, 0);
    frontTexture(g, o, ctx, w - 0.3, h - 0.4, h / 2 + 0.05, d / 2);
    return g;
  },
  banner(o, ctx) {
    const g = new THREE.Group();
    const { w, h } = o;
    Bb(g, w, h, 0.01, surface("fabric", o.color || ctx.brand.primary), 0, 0, 0);
    Cx(g, 0.012, w + 0.06, wood(ctx), 0, h, 0);
    if (!frontTexture(g, o, ctx, w * 0.95, h * 0.9, h / 2, 0.007)) {
      const t = ctx.signTex({ ...o, props: { ...(o.props ?? {}), style: "banner" } });
      if (t) {
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
        pl.position.set(0, h / 2, 0.007);
        pl.userData.ownGeo = pl.userData.ownMat = true;
        g.add(pl);
      }
    }
    return g;
  },
  stringlights(o, ctx) {
    const g = new THREE.Group();
    const n = Math.max(6, Math.round(o.w / 0.25));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(new THREE.Vector3(-o.w / 2 + t * o.w, o.h - Math.sin(t * Math.PI) * o.h, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, n * 3, 0.004, 4), BLACK());
    wire.userData.ownGeo = true;
    g.add(wire);
    const bm = GLOW("#ffe6a8", ctx.night ? 2.2 : 0.9);
    for (let i = 1; i < n; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), bm);
      b.position.copy(curve.getPoint(i / n));
      b.position.y -= 0.03;
      b.userData.ownGeo = true;
      g.add(b);
    }
    g.userData.light = { y: o.h * 0.4, intensity: 0.5 };
    return g;
  },
  goods(o) {
    const g = new THREE.Group();
    const colors = ["#f2c14e", "#e8dfcf", "#c58b5a", "#8fb3a1", "#e07a5f"];
    for (let i = 0; i < 4; i++) {
      const x = -o.w / 2 + 0.06 + (i % 2) * (o.w / 2);
      const z = -o.d / 4 + Math.floor(i / 2) * (o.d / 2);
      if (i % 2) C(g, 0.05, 0.05, o.h * 0.8, mat("glass", { opacity: 0.6, color: "#ffe6b0" }), x + 0.04, 0, z, 14);
      else Bb(g, o.w * 0.35, o.h * (0.5 + i * 0.1), o.d * 0.35, mat("paint", { color: colors[i], rough: 0.7 }), x + 0.05, 0, z, 0.01);
    }
    return g;
  },
  cashbox(o, ctx) {
    const g = new THREE.Group();
    const m = wood(ctx);
    Bb(g, o.w, 0.03, o.d, m, 0, o.h - 0.03, 0, 0.005);
    legs(g, o.w, o.d, o.h - 0.03, 0.015, BLACK(), 0.03);
    Bb(g, o.w - 0.06, 0.015, o.d - 0.06, m, 0, 0.2, 0);
    return g;
  },
  custom(o, ctx) {
    const g = new THREE.Group();
    Bb(g, o.w, o.h, o.d, surface(o.material || "paint", o.color || "#d7e3d8"), 0, 0, 0, Math.min(0.03, o.w / 6, o.d / 6, o.h / 6));
    frontTexture(g, o, ctx, o.w * 0.92, o.h * 0.92, o.h / 2, o.d / 2 + 0.002);
    return g;
  },
};

function faucet(g: THREE.Group, x: number, y: number, z: number, hgt: number) {
  const m = mat("steel", { color: "#e3e6e8", rough: 0.15, metal: 0.9 });
  C(g, 0.015, 0.018, hgt, m, x, y, z, 12);
  const arm = Cz(g, 0.012, 0.15, m, x, y + hgt, z + 0.075, 12);
  void arm;
  C(g, 0.012, 0.012, 0.05, m, x, y + hgt - 0.05, z + 0.15, 10);
  Cx(g, 0.01, 0.08, m, x, y + hgt * 0.35, z + 0.02, 8);
}

function worktop(o: SObj, ctx: BuildCtx, woodTop: boolean) {
  const g = new THREE.Group();
  const { w, d, h } = o;
  const m = body(o, ctx, "#cfd3d6", "steel");
  legs(g, w, d, h - 0.04, 0.019, m, 0.04);
  Bb(g, w - 0.06, 0.02, d - 0.06, m, 0, 0.16, 0);
  const top = woodTop && !o.material ? wood(ctx, "#d9c2a0") : m;
  Bb(g, w, 0.04, d, top, 0, h - 0.04, 0, 0.006);
  if (!woodTop) Bb(g, w, 0.08, 0.02, m, 0, h, -d / 2 + 0.01);
  // 下層放一些食材箱
  Bb(g, w * 0.3, 0.16, d * 0.6, mat("paint", { color: "#e8e2d4", rough: 0.8 }), -w * 0.22, 0.18, 0, 0.01);
  Bb(g, w * 0.22, 0.2, d * 0.5, mat("paint", { color: "#9fb7a8", rough: 0.8 }), w * 0.2, 0.18, 0, 0.01);
  return g;
}

function frame(g: THREE.Group, w: number, h: number, t: number, m: THREE.Material, s: number, bottom = false) {
  for (const sx of [-1, 1]) Bb(g, s, h, t, m, sx * (w / 2 - s / 2), 0, 0);
  Bb(g, w, s, t, m, 0, h - s, 0);
  if (bottom) Bb(g, w, s, t, m, 0, 0, 0);
}

function table(o: SObj, ctx: BuildCtx, kind: "legs" | "pedestal") {
  const g = new THREE.Group();
  const { w, d, h } = o;
  const top = body(o, ctx, ctx.style.furnColor, "wood-light");
  Bb(g, w, 0.035, d, top, 0, h - 0.035, 0, 0.012);
  if (kind === "pedestal") {
    C(g, 0.03, 0.03, h - 0.035, BLACK(), 0, 0, 0, 12);
    C(g, Math.min(w, d) * 0.35, Math.min(w, d) * 0.38, 0.02, BLACK(), 0, 0, 0, 24);
  } else {
    legs(g, w, d, h - 0.035, 0.02, wood(ctx, ctx.style.furnColor), 0.06, false);
    Bb(g, w - 0.14, 0.06, 0.02, wood(ctx, ctx.style.furnColor), 0, h - 0.095, d / 2 - 0.06);
    Bb(g, w - 0.14, 0.06, 0.02, wood(ctx, ctx.style.furnColor), 0, h - 0.095, -d / 2 + 0.06);
  }
  return g;
}

function zone(o: SObj) {
  const g = new THREE.Group();
  const m = mat("basic", { color: o.color || "#c5a47e", opacity: 0.18, side: THREE.DoubleSide });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.d), m);
  p.rotation.x = -Math.PI / 2;
  p.position.y = 0.004;
  p.userData.ownGeo = true;
  p.userData.noPick = true;
  g.add(p);
  return g;
}

export function buildObject(o: SObj, ctx: BuildCtx): THREE.Group {
  if (o.type.startsWith("zone-")) return zone(o);
  const fn = builders[o.type] ?? builders.custom;
  const g = fn(o, ctx);
  // 沒有專屬貼圖位置的物件，把圖片貼在正面
  if (o.texture && !["painting", "lightbox", "menuboard", "backdrop", "banner", "booth-table", "custom"].includes(o.type)) frontTexture(g, o, ctx, o.w * 0.9, o.h * 0.8, o.h / 2, o.d / 2 + 0.004);
  return g;
}
