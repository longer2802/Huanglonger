/**
 * 材質庫：木紋、水泥、磁磚、大理石、不鏽鋼…都用程式在瀏覽器裡畫出貼圖，
 * 不下載外部圖檔、可以離線使用。相同材質與顏色共用同一個 Material。
 */
import * as THREE from "three";

const texCache = new Map<string, THREE.CanvasTexture>();
const matCache = new Map<string, THREE.Material>();

function rand(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function canvas(n = 512) {
  const c = document.createElement("canvas");
  c.width = c.height = n;
  return [c, c.getContext("2d")!] as const;
}

function makeTex(kind: string): THREE.CanvasTexture {
  const hit = texCache.get(kind);
  if (hit) return hit;
  const [c, g] = canvas(512);
  const r = rand(kind.length * 977 + 13);
  if (kind.startsWith("wood")) {
    // 木地板：一條條木板，淺色底（實際顏色由 material.color 疊色）
    g.fillStyle = "#f2f2f2";
    g.fillRect(0, 0, 512, 512);
    const plank = 64;
    for (let y = 0; y < 512; y += plank) {
      const shade = 225 + r() * 30;
      g.fillStyle = `rgb(${shade},${shade},${shade})`;
      g.fillRect(0, y, 512, plank - 2);
      for (let k = 0; k < 26; k++) {
        const yy = y + r() * plank;
        g.strokeStyle = `rgba(120,120,120,${0.05 + r() * 0.08})`;
        g.lineWidth = 1 + r() * 1.5;
        g.beginPath();
        g.moveTo(0, yy);
        for (let x = 0; x <= 512; x += 32) g.lineTo(x, yy + Math.sin(x / 60 + k) * 2.5);
        g.stroke();
      }
      g.fillStyle = "rgba(90,90,90,0.35)";
      g.fillRect(0, y + plank - 2, 512, 2);
      const cut = r() * 512;
      g.fillRect(cut, y, 2, plank);
    }
  } else if (kind === "concrete") {
    g.fillStyle = "#e6e6e6";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const v = 190 + r() * 60;
      g.fillStyle = `rgba(${v},${v},${v},0.25)`;
      g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3);
    }
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(150,150,150,${r() * 0.06})`;
      g.beginPath();
      g.arc(r() * 512, r() * 512, 20 + r() * 60, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === "tile-white") {
    g.fillStyle = "#fafafa";
    g.fillRect(0, 0, 512, 512);
    g.strokeStyle = "#c9c9c9";
    g.lineWidth = 3;
    for (let i = 0; i <= 512; i += 128) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
    }
  } else if (kind === "tile-retro") {
    // 台式復古花磚
    const s = 128;
    for (let y = 0; y < 512; y += s)
      for (let x = 0; x < 512; x += s) {
        g.fillStyle = "#f4efe4";
        g.fillRect(x, y, s, s);
        g.fillStyle = "#8fb3a1";
        g.beginPath();
        g.moveTo(x + s / 2, y + 10); g.lineTo(x + s - 10, y + s / 2); g.lineTo(x + s / 2, y + s - 10); g.lineTo(x + 10, y + s / 2); g.closePath();
        g.fill();
        g.fillStyle = "#d98c5f";
        g.beginPath(); g.arc(x + s / 2, y + s / 2, 16, 0, Math.PI * 2); g.fill();
        for (const [cx, cy] of [[x, y], [x + s, y], [x, y + s], [x + s, y + s]]) {
          g.fillStyle = "#3d6b57";
          g.beginPath(); g.arc(cx, cy, 18, 0, Math.PI * 2); g.fill();
        }
        g.strokeStyle = "#bdb3a2"; g.lineWidth = 2; g.strokeRect(x, y, s, s);
      }
  } else if (kind === "marble") {
    g.fillStyle = "#f6f6f4";
    g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 14; k++) {
      g.strokeStyle = `rgba(120,120,125,${0.08 + r() * 0.18})`;
      g.lineWidth = 0.6 + r() * 2;
      g.beginPath();
      let x = r() * 512;
      let y = 0;
      g.moveTo(x, y);
      while (y < 512) { x += (r() - 0.5) * 40; y += 10 + r() * 20; g.lineTo(x, y); }
      g.stroke();
    }
  } else if (kind === "steel") {
    g.fillStyle = "#e8e8e8";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1600; i++) {
      const v = 200 + r() * 55;
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.fillRect(0, r() * 512, 512, 1);
    }
  } else if (kind === "fabric") {
    g.fillStyle = "#eeeeee";
    g.fillRect(0, 0, 512, 512);
    g.globalAlpha = 0.12;
    for (let i = 0; i < 512; i += 4) {
      g.fillStyle = i % 8 ? "#999" : "#fff";
      g.fillRect(i, 0, 2, 512);
      g.fillRect(0, i, 512, 2);
    }
    g.globalAlpha = 1;
  } else {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, 512, 512);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  texCache.set(kind, t);
  return t;
}

export interface MatOpts {
  color?: string;
  rough?: number;
  metal?: number;
  repeat?: [number, number];
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
  side?: THREE.Side;
}

/** 依材質名稱＋顏色取得共用材質 */
export function mat(kind: string, o: MatOpts = {}): THREE.Material {
  const key = `${kind}|${o.color}|${o.rough}|${o.metal}|${o.repeat}|${o.opacity}|${o.emissive}|${o.emissiveIntensity}|${o.side}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  let m: THREE.Material;
  const color = new THREE.Color(o.color ?? "#ffffff");
  const withMap = (k: string) => {
    const base = makeTex(k);
    if (!o.repeat) return base;
    const t = base.clone();
    t.repeat.set(o.repeat[0], o.repeat[1]);
    t.needsUpdate = true;
    return t;
  };
  switch (kind) {
    case "glass":
    case "glass-frost":
      m = new THREE.MeshPhysicalMaterial({ color: o.color ?? (kind === "glass" ? "#d8ecef" : "#eef3f3"), roughness: kind === "glass" ? 0.05 : 0.55, metalness: 0, transparent: true, opacity: o.opacity ?? (kind === "glass" ? 0.28 : 0.6), depthWrite: false, side: THREE.DoubleSide });
      break;
    case "steel":
      m = new THREE.MeshStandardMaterial({ color: o.color ?? "#cfd3d6", map: withMap("steel"), roughness: o.rough ?? 0.32, metalness: o.metal ?? 0.75 });
      break;
    case "metal-matte":
      m = new THREE.MeshStandardMaterial({ color: o.color ?? "#3a3c3e", roughness: o.rough ?? 0.55, metalness: o.metal ?? 0.6 });
      break;
    case "wood-light":
    case "wood-dark":
      m = new THREE.MeshStandardMaterial({ color: kind === "wood-dark" ? color.clone().multiplyScalar(0.7) : color, map: withMap("wood"), roughness: o.rough ?? 0.72, metalness: 0 });
      break;
    case "concrete":
    case "tile-white":
    case "tile-retro":
    case "marble":
    case "fabric":
      m = new THREE.MeshStandardMaterial({ color, map: withMap(kind), roughness: o.rough ?? (kind === "marble" ? 0.25 : kind === "tile-white" ? 0.35 : 0.9), metalness: 0 });
      break;
    case "emissive":
      m = new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(o.emissive ?? o.color ?? "#fff3d6"), emissiveIntensity: o.emissiveIntensity ?? 1, roughness: 0.4 });
      break;
    case "basic":
      m = new THREE.MeshBasicMaterial({ color, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, depthWrite: o.opacity === undefined, side: o.side ?? THREE.FrontSide });
      break;
    default:
      m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide });
  }
  matCache.set(key, m);
  return m;
}

/** 依物件設定的材質（使用者選的）取得表面材質 */
export function surface(material: string | undefined, color: string, fallback = "paint"): THREE.Material {
  const k = material || fallback;
  if (k === "paint") return mat("paint", { color, rough: 0.55 });
  if (k === "steel") return mat("steel", { color: color || "#cfd3d6" });
  return mat(k, { color });
}

export function disposeMaterials() {
  for (const m of matCache.values()) m.dispose();
  matCache.clear();
}

export function setNight(night: boolean) {
  for (const m of matCache.values()) {
    const sm = m as THREE.MeshStandardMaterial;
    if (sm.userData.glow !== undefined) sm.emissiveIntensity = night ? sm.userData.glow * 2.2 : sm.userData.glow;
  }
}
