/** 設備庫縮圖：用同一套程序化模型，在瀏覽器裡即時渲染小圖。 */
import * as THREE from "three";
import { buildObject, type BuildCtx } from "./builders";
import { makeObj } from "../core/model";
import { spec } from "../core/catalog";

let r: THREE.WebGLRenderer | null = null;
const cache = new Map<string, string>();

export function thumb(type: string, ctx: Omit<BuildCtx, "tex" | "signTex">, size = 96): string | null {
  const key = `${type}|${ctx.style.key}|${ctx.brand.primary}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    if (!r) {
      r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping;
    }
    r.setSize(size, size, false);
    const c = spec(type);
    const o = makeObj(type, 0, 0);
    if (type === "sign") o.props = { style: "flat", text: ctx.brand.nameZh };
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight("#ffffff", "#b9ae9c", 2.2));
    const sun = new THREE.DirectionalLight("#ffffff", 1.6);
    sun.position.set(-2, 4, 3);
    sc.add(sun);
    const g = buildObject(o, { ...ctx, tex: () => null, signTex: () => null });
    sc.add(g);
    const box = new THREE.Box3().setFromObject(g);
    const center = box.getCenter(new THREE.Vector3());
    const dim = box.getSize(new THREE.Vector3());
    const s = Math.max(dim.x, dim.y, dim.z) * 0.62 || 1;
    const cam = new THREE.OrthographicCamera(-s, s, s, -s, 0.01, 100);
    cam.position.copy(center).add(new THREE.Vector3(-1, 0.85, 1.25).normalize().multiplyScalar(10));
    cam.lookAt(center);
    r.render(sc, cam);
    const url = r.domElement.toDataURL("image/png");
    g.traverse((m) => {
      if ((m as THREE.Mesh).userData.ownGeo) (m as THREE.Mesh).geometry.dispose();
    });
    cache.set(key, url);
    void c;
    return url;
  } catch {
    return null;
  }
}
