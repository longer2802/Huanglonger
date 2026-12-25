/**
 * 店面外觀與騎樓的 3D 環境：騎樓柱子、騎樓天花（二樓樓板）、樓上樓層、
 * 騎樓攤車模式的店家門面（鐵捲門、玻璃門、木門）、人行道路緣與馬路。
 * 全部是程式產生的幾何，沒有外部模型。
 */
import * as THREE from "three";
import { mat, surface } from "./materials";
import type { FacadeSettings } from "../core/types";

export interface Zone {
  /** 騎樓範圍 */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** 騎樓淨高（天花底） */
  h: number;
  /** 建築物後緣（樓上樓層往後延伸到這裡） */
  backZ: number;
}

const own = <T extends THREE.Object3D>(m: T) => {
  m.userData.ownGeo = true;
  m.userData.noPick = true;
  return m;
};

function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const me = own(new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.002, w), Math.max(0.002, h), Math.max(0.002, d)), m));
  me.position.set(x, y + h / 2, z);
  me.castShadow = shadow;
  me.receiveShadow = true;
  return me;
}

/** 柱子位置：兩端各一根，中間依間距平均分布 */
export function pillarXs(z: Zone, f: FacadeSettings) {
  const pw = f.pillarW;
  const a = z.x0 + pw / 2;
  const b = z.x1 - pw / 2;
  const n = Math.max(1, Math.round((b - a) / Math.max(1.5, f.pillarSpacing)));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

export interface StreetParts {
  /** 一直顯示：柱子、路緣、馬路、店家門面 */
  base: THREE.Group;
  /** 攝影機在上方時隱藏：騎樓天花、樓上樓層 */
  over: THREE.Group;
}

export function buildStreetscape(z: Zone, f: FacadeSettings, opts: { night: boolean; backdrop: boolean; streetW: number }): StreetParts {
  const base = new THREE.Group();
  const over = new THREE.Group();
  const W = z.x1 - z.x0;
  const cx = (z.x0 + z.x1) / 2;
  const wallM = surface(f.wallMat, f.wallColor);
  const frameM = mat("paint", { color: f.frameColor, rough: 0.5 });

  // ── 騎樓攤車模式：後方店家的牆面與門面
  if (opts.backdrop) {
    const T = 0.22;
    const H = z.h;
    const ow = Math.min(W - 1.0, 3.4);
    const oh = Math.min(2.7, H - 0.35);
    const side = (W - ow) / 2;
    base.add(box(side, H, T, wallM, z.x0 + side / 2, 0, z.z0 - T / 2));
    base.add(box(side, H, T, wallM, z.x1 - side / 2, 0, z.z0 - T / 2));
    base.add(box(ow, H - oh, T, wallM, cx, oh, z.z0 - T / 2));
    // 門框
    base.add(box(ow + 0.12, 0.08, 0.06, frameM, cx, oh, z.z0 + 0.01));
    for (const sx of [-1, 1]) base.add(box(0.06, oh, 0.06, frameM, cx + (sx * (ow + 0.06)) / 2, 0, z.z0 + 0.01));
    const fz = z.z0 - 0.06;
    if (f.storefront === "shutter") {
      // 鐵捲門：橫向肋條
      const shM = mat("metal-matte", { color: f.frameColor === "#2f3432" ? "#b9bcbb" : f.frameColor, rough: 0.45, metal: 0.6 });
      base.add(box(ow, oh, 0.03, shM, cx, 0, fz));
      const n = Math.floor(oh / 0.09);
      const ribM = mat("metal-matte", { color: "#8f9392", rough: 0.5, metal: 0.6 });
      for (let i = 1; i < n; i++) base.add(box(ow, 0.012, 0.012, ribM, cx, i * 0.09, fz + 0.02, false));
      base.add(box(ow + 0.1, 0.32, 0.3, frameM, cx, oh, z.z0 - 0.1));
      base.add(box(0.3, 0.05, 0.04, mat("paint", { color: "#444" }), cx, 0.25, fz + 0.03, false));
    } else if (f.storefront === "glass" || f.storefront === "wood") {
      const glass = f.storefront === "glass";
      const panelM = glass ? mat("glass", { color: "#cfe3e6", opacity: 0.35 }) : surface("wood-dark", "#7a5536");
      const n = Math.max(2, Math.round(ow / 1.0));
      const pw = ow / n;
      for (let i = 0; i < n; i++) {
        const x = cx - ow / 2 + pw * (i + 0.5);
        base.add(box(pw - 0.05, oh - 0.06, 0.03, panelM, x, 0.03, fz, !glass));
        base.add(box(0.04, oh, 0.05, frameM, x - pw / 2, 0, fz));
        if (!glass && i !== Math.floor(n / 2)) base.add(box(pw * 0.6, oh * 0.35, 0.035, mat("glass", { color: "#d9e7e3", opacity: 0.4 }), x, oh * 0.5, fz + 0.01, false));
      }
      base.add(box(0.04, oh, 0.05, frameM, cx + ow / 2, 0, fz));
      // 店內：深色背景，讓玻璃有深度
      base.add(box(ow, oh, 0.02, mat("paint", { color: "#3c3a36", rough: 0.9 }), cx, 0, z.z0 - 1.2, false));
      // 門把
      base.add(box(0.03, 0.35, 0.04, mat("steel", { color: "#d0d3d4" }), cx + 0.08, 0.95, fz + 0.04, false));
    } else {
      base.add(box(ow, oh, 0.02, mat("paint", { color: "#4a4741", rough: 0.9 }), cx, 0, z.z0 - 1.0, false));
    }
    // 建築主體（往後延伸，讓側面看起來是一棟房子）
    const bd = z.z0 - z.backZ - T;
    if (bd > 0.1) {
      base.add(box(0.2, H, bd, wallM, z.x0 - 0.1, 0, z.backZ + bd / 2));
      base.add(box(0.2, H, bd, wallM, z.x1 + 0.1, 0, z.backZ + bd / 2));
    }
  }

  // ── 柱子
  if (f.pillars) {
    const pm = surface(f.pillarMat, f.pillarColor);
    const footM = mat("paint", { color: "#8b867c", rough: 0.8 });
    for (const x of pillarXs(z, f)) {
      base.add(box(f.pillarW, z.h, f.pillarW, pm, x, 0, z.z1 - f.pillarW / 2));
      base.add(box(f.pillarW + 0.02, 0.12, f.pillarW + 0.02, footM, x, 0, z.z1 - f.pillarW / 2));
    }
  }

  // ── 騎樓天花（二樓樓板）與嵌燈
  const slab = 0.28;
  if (f.ceiling) {
    const cm = mat("paint", { color: f.ceilColor, rough: 0.85 });
    over.add(box(W + 0.4, slab, z.z1 - z.z0 + 0.1, cm, cx, z.h, (z.z0 + z.z1) / 2 + 0.05));
    const lm = mat("paint", { color: "#fff6dc", emissive: "#fff1c4", emissiveIntensity: opts.night ? 1.8 : 0.35 });
    const n = Math.max(1, Math.round(W / 2));
    for (let i = 0; i < n; i++) {
      const d = own(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 18), lm));
      d.position.set(z.x0 + (W * (i + 0.5)) / n, z.h - 0.01, (z.z0 + z.z1) / 2);
      over.add(d);
    }
  }

  // ── 樓上樓層：外牆＋窗戶
  if (f.upper > 0) {
    const um = surface("paint", f.upperColor);
    const glassM = mat("glass", { color: "#a9c2c8", opacity: 0.75 });
    const sillM = mat("paint", { color: "#bdb6a8", rough: 0.8 });
    const y0 = z.h + slab;
    const fh = 3.0;
    const depth = z.z1 - z.backZ;
    for (let k = 0; k < Math.min(3, f.upper); k++) {
      const y = y0 + k * fh;
      over.add(box(W + 0.4, fh, depth, um, cx, y, z.backZ + depth / 2));
      const nw = Math.max(1, Math.round(W / 1.8));
      for (let i = 0; i < nw; i++) {
        const x = z.x0 + (W * (i + 0.5)) / nw;
        const ww = Math.min(1.3, (W / nw) * 0.62);
        over.add(box(ww, 1.25, 0.04, glassM, x, y + 0.95, z.z1 + 0.005, false));
        over.add(box(ww + 0.12, 0.06, 0.12, sillM, x, y + 0.9, z.z1 + 0.04, false));
        // 鐵窗（台灣常見）
        for (let j = 1; j < 4; j++) over.add(box(0.015, 1.25, 0.015, frameM, x - ww / 2 + (ww * j) / 4, y + 0.95, z.z1 + 0.07, false));
      }
      over.add(box(W + 0.5, 0.08, 0.08, sillM, cx, y + fh - 0.04, z.z1 + 0.03, false));
    }
  }

  // ── 人行道路緣與馬路
  if (f.street) {
    const curbM = mat("concrete", { color: "#b8b2a6", rough: 0.9 });
    const roadM = mat("paint", { color: opts.night ? "#2a2c2e" : "#4b4e50", rough: 0.95 });
    const lineM = mat("paint", { color: "#e7e2d4", rough: 0.8 });
    const sw = W + 1.2;
    base.add(box(sw, 0.02, 0.22, curbM, cx, -0.02, z.z1 + 0.11, false));
    base.add(box(sw, 0.02, opts.streetW, roadM, cx, -0.17, z.z1 + 0.22 + opts.streetW / 2, false));
    base.add(box(sw, 0.15, 0.04, curbM, cx, -0.17, z.z1 + 0.22, false));
    base.add(box(sw, 0.005, 0.1, lineM, cx, -0.149, z.z1 + 0.5, false));
  }
  return { base, over };
}
