import { boldBrand } from "../core/color";
/**
 * 3D 場景：讀取與 2D 相同的場景資料，用 Three.js 即時渲染。
 * - 風格 A：精緻微縮模型（正交攝影機、斜上方、隱藏擋住視線的牆）
 * - 風格 B：實景空間預覽（透視攝影機、正常人體比例）
 * - 按需渲染：畫面沒有變化時不重畫，省電。
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildObject, clearGeoCache, type BuildCtx } from "./builders";
import { mat, surface } from "./materials";
import { canvasTexture, drawSign, imageTexture, loadImageEl, type SignProps } from "./textures";
import { bbox, edges, type Edge, type P2 } from "../core/geom";
import { facadeOf, mountOf, polyOf } from "../core/model";
import { buildStreetscape, type Zone } from "./streetscape";
import type { Decal, Face, Project, SObj, Scheme } from "../core/types";
import { getImage } from "../core/store";

export type RenderStyle = "mini" | "real";
export type CamPreset = "iso" | "top" | "front" | "left" | "right" | "customer" | "staff" | "free" | "walk" | "orbit";
export type Quality = "low" | "mid" | "high";

export interface SurfaceHit {
  targetId: string;
  face: Face;
  u: number;
  v: number;
}

interface ObjEntry {
  group: THREE.Group;
  hash: string;
}

const UP = new THREE.Vector3(0, 1, 0);

function kelvin(k: number) {
  // 色溫近似換算（2700K 暖黃 ~ 6500K 白）
  const t = Math.max(0, Math.min(1, (k - 2700) / 3800));
  return new THREE.Color().setRGB(1, 0.82 + 0.16 * t, 0.62 + 0.36 * t);
}

/** 手機版面（由 ui/assist.ts 的裝置判斷設定 html.compact；沒有設定時用螢幕大小判斷） */
export const isMobile = () =>
  typeof document !== "undefined" && document.documentElement.dataset.device
    ? document.documentElement.classList.contains("compact")
    : typeof navigator !== "undefined" && navigator.maxTouchPoints > 0 && Math.min(window.innerWidth, window.innerHeight) < 600;
/** 觸控裝置（手機、平板）：3D 預設用中等畫質 */
export const isTouchDevice = () => typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;

export class Scene3D {
  el: HTMLElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  ortho: THREE.OrthographicCamera;
  persp: THREE.PerspectiveCamera;
  cam: THREE.Camera;
  controls: OrbitControls;
  root = new THREE.Group();
  envG = new THREE.Group();
  objG = new THREE.Group();
  overlayG = new THREE.Group();
  peopleG = new THREE.Group();
  wallGroups: { full: THREE.Group; stub: THREE.Group; edge: Edge; out: THREE.Vector3; mid: THREE.Vector3 }[] = [];
  /** 騎樓天花、樓上樓層：攝影機在上方時隱藏 */
  private overG: THREE.Group | null = null;
  objs = new Map<string, ObjEntry>();
  project: Project | null = null;
  scheme: Scheme | null = null;
  style: RenderStyle = "mini";
  night = false;
  cutaway: "auto" | "off" = "auto";
  quality: Quality = "high";
  editMode = true;
  selected: string | null = null;
  multi: string[] = [];
  selDecal: string | null = null;
  pickMode: "decal" | null = null;
  preset: CamPreset = "iso";
  /** 交接到 3D 時的「組裝」動畫：每個物件依序落下 */
  private buildAnim: { t: number; order: Map<string, number>; total: number; done?: () => void } | null = null;
  onSelect: (id: string | null, decalId?: string | null) => void = () => {};
  onDrag: (id: string, x: number, z: number, phase: "move" | "end") => void = () => {};
  /** 長按物件 */
  onMenu: (id: string, cx: number, cy: number) => void = () => {};
  /** 點兩下物件 */
  onEdit: (id: string) => void = () => {};
  /** 一指按著物件、第二指轉動（da：角度變化，度）或開合（k：距離比例） */
  onTwist: (id: string, da: number, k: number, phase: "move" | "end") => void = () => {};
  private tps = new Map<number, { x: number; y: number }>();
  private twist: { id: string; d0: number; a0: number } | null = null;
  private lpTimer = 0;
  private lpFired = false;
  onDecalDrag: (id: string, u: number, v: number, phase: "move" | "end") => void = () => {};
  onPick: (h: SurfaceHit | null) => void = () => {};
  onChange: () => void = () => {};
  private needs = true;
  private raf = 0;
  private lights: { hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight; amb: THREE.AmbientLight };
  private pointLights: THREE.PointLight[] = [];
  private selBox: THREE.Group | null = null;
  private signCache = new Map<string, THREE.Texture>();
  private drag: null | { kind: "obj"; id: string; plane: THREE.Plane; off: THREE.Vector3; moved: boolean } | { kind: "decal"; id: string; plane: THREE.Plane; moved: boolean } = null;
  private walk = { yaw: 0, pitch: 0, keys: new Set<string>(), lastX: 0, lastY: 0, looking: false };
  private ray = new THREE.Raycaster();
  private ptr = new THREE.Vector2();
  private last = performance.now();
  private envTex: THREE.Texture | null = null;
  private glbCache = new Map<string, Promise<THREE.Group | null>>();
  private downAt: { x: number; y: number; t: number } | null = null;
  private lastTap = 0;

  constructor(el: HTMLElement) {
    this.el = el;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    if (!r.getContext()) throw new Error("WebGL 無法使用");
    this.renderer = r;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    el.appendChild(r.domElement);
    r.domElement.style.touchAction = "none";
    this.ortho = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.05, 200);
    this.persp = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
    this.cam = this.ortho;
    this.controls = new OrbitControls(this.cam, r.domElement);
    this.setupControls();
    this.scene.add(this.root);
    this.root.add(this.envG, this.objG, this.overlayG, this.peopleG);
    const hemi = new THREE.HemisphereLight("#fffaf0", "#b9ae9c", 1.15);
    const sun = new THREE.DirectionalLight("#fff4e0", 2.1);
    sun.castShadow = true;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 4;
    const amb = new THREE.AmbientLight("#ffffff", 0.25);
    this.scene.add(hemi, sun, sun.target, amb);
    this.lights = { hemi, sun, amb };
    const pm = new THREE.PMREMGenerator(r);
    this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    this.bindEvents();
    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
    this.loop();
  }

  private setupControls() {
    const c = this.controls;
    c.enableDamping = true;
    c.dampingFactor = 0.12;
    c.screenSpacePanning = true;
    c.maxPolarAngle = Math.PI * 0.495;
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    c.addEventListener("change", () => {
      this.updateCutaway();
      this.invalidate();
      this.onChange();
    });
  }

  setQuality(q: "auto" | Quality) {
    this.quality = q === "auto" ? (isTouchDevice() ? "mid" : "high") : q;
    const r = this.renderer;
    const dpr = window.devicePixelRatio || 1;
    r.setPixelRatio(this.quality === "low" ? 1 : this.quality === "mid" ? Math.min(dpr, 1.5) : Math.min(dpr, 2));
    r.shadowMap.enabled = this.quality !== "low";
    const size = this.quality === "high" ? 2048 : 1024;
    const sun = this.lights.sun;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    }
    this.scene.environment = this.quality === "low" ? null : this.envTex;
    this.scene.environmentIntensity = 0.45;
    this.resize();
    this.rebuild(true);
  }

  resize() {
    const w = Math.max(1, this.el.clientWidth);
    const h = Math.max(1, this.el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.persp.aspect = w / h;
    this.persp.updateProjectionMatrix();
    this.fitOrtho(w / h);
    this.invalidate();
  }

  /** 正交畫框：較短的一邊等於 viewSize（直式畫面也不會裁掉左右） */
  private frameOf(aspect: number, scale = 1) {
    const s = this.viewSize() * scale;
    const fh = aspect >= 1 ? s : s / aspect;
    return { fw: fh * aspect, fh };
  }

  private fitOrtho(aspect: number, scale = 1) {
    const { fw, fh } = this.frameOf(aspect, scale);
    const o = this.ortho;
    o.left = -fw / 2;
    o.right = fw / 2;
    o.top = fh / 2;
    o.bottom = -fh / 2;
    o.updateProjectionMatrix();
  }

  private viewSize() {
    if (!this.scheme) return 10;
    const b = this.bounds();
    return Math.max(b.maxX - b.minX, b.maxZ - b.minZ, this.scheme.space.h) * 1.25 + 1;
  }

  bounds() {
    const s = this.scheme!;
    const b = bbox(polyOf(s));
    if (this.project?.mode === "arcade") return { minX: b.minX - 0.6, maxX: b.maxX + 0.6, minZ: b.minZ - 0.9, maxZ: b.maxZ + (facadeOf(s, "arcade").street ? 2.2 : 0.6), h: s.space.h };
    const out = s.space.walls ? s.space.outside : 0.6;
    return { minX: b.minX - 0.6, maxX: b.maxX + 0.6, minZ: b.minZ - 0.6, maxZ: b.maxZ + out + 0.4, h: s.space.h };
  }

  center() {
    const b = this.bounds();
    const s = this.scheme!;
    const pb = bbox(polyOf(s));
    return new THREE.Vector3((pb.minX + pb.maxX) / 2, s.space.walls ? s.space.h * 0.3 : 0.9, (pb.minZ + (s.space.walls ? b.maxZ - 0.4 : pb.maxZ)) / 2);
  }

  invalidate() {
    this.needs = true;
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const c = this.controls;
    if (this.preset === "walk") this.stepWalk(dt);
    else c.update();
    if (this.buildAnim) {
      this.stepBuild(dt);
      this.needs = true;
    }
    if (c.autoRotate) this.needs = true;
    if (!this.needs) return;
    this.needs = false;
    this.renderer.render(this.scene, this.cam);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
  }

  // ───────── 資料同步

  private ctx(): BuildCtx {
    const p = this.project!;
    const s = this.scheme!;
    return {
      style: s.style,
      brand: boldBrand(p.brand),
      night: this.night,
      quality: this.quality,
      tex: (id) => imageTexture(id, () => this.rebuild(true)),
      signTex: (o, transparent) => this.signTexture(o, !!transparent),
    };
  }

  private signTexture(o: SObj, transparent: boolean) {
    const p = this.project!;
    const props = (o.props ?? {}) as SignProps;
    const key = JSON.stringify([props, o.w, o.h, p.brand, transparent, o.type]);
    const hit = this.signCache.get(key);
    if (hit) return hit;
    let logoEl: HTMLImageElement | null = null;
    const draw = () => drawSign(props, p.brand, o.w, o.h, logoEl, transparent);
    const t = canvasTexture(draw());
    this.signCache.set(key, t);
    if (p.brand.logoId && props.logo !== "none")
      loadImageEl(p.brand.logoId).then((im) => {
        if (!im) return;
        logoEl = im;
        t.image = draw();
        t.needsUpdate = true;
        this.invalidate();
      });
    return t;
  }

  setData(p: Project, s: Scheme) {
    const changedScheme = this.scheme?.id !== s.id || this.project?.id !== p.id;
    this.project = p;
    this.scheme = s;
    if (changedScheme) {
      this.clearObjects();
      this.signCache.forEach((t) => t.dispose());
      this.signCache.clear();
    }
    this.rebuild();
    if (changedScheme) this.setPreset(this.preset === "walk" ? "iso" : this.preset, false);
  }

  private clearObjects() {
    for (const e of this.objs.values()) this.disposeGroup(e.group);
    this.objs.clear();
    this.objG.clear();
  }

  private disposeGroup(g: THREE.Object3D) {
    g.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.userData.ownGeo) m.geometry?.dispose();
      if (m.userData.ownMat) {
        const mm = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mm)) mm.forEach((x) => x.dispose());
        else mm?.dispose?.();
      }
    });
    g.removeFromParent();
  }

  /** 重新產生有變動的物件（比對資料雜湊，沒變的不重建） */
  rebuild(force = false) {
    if (!this.project || !this.scheme) return;
    const s = this.scheme;
    const ctx = this.ctx();
    const baseHash = JSON.stringify([s.style, this.project.brand, this.night, this.quality]);
    if (force) this.clearObjects();
    const seen = new Set<string>();
    for (const o of s.objects) {
      seen.add(o.id);
      const decals = s.decals.filter((d) => d.targetId === o.id);
      const hash = JSON.stringify([o, decals]) + baseHash;
      const e = this.objs.get(o.id);
      if (e && e.hash === hash) continue;
      if (e) this.disposeGroup(e.group);
      const g = new THREE.Group();
      const inner = o.props?.glbId ? this.glbGroup(o) : buildObject(o, ctx);
      g.add(inner);
      g.userData.objId = o.id;
      g.position.set(o.x, o.y, o.z);
      g.rotation.y = (-o.rot * Math.PI) / 180;
      g.visible = !o.hidden;
      for (const d of decals) this.addDecal(g, o, d);
      this.objG.add(g);
      this.objs.set(o.id, { group: g, hash });
    }
    for (const [id, e] of this.objs) if (!seen.has(id)) { this.disposeGroup(e.group); this.objs.delete(id); }
    this.buildEnv();
    this.updateLights();
    this.updateSelection();
    this.updateCutaway();
    this.invalidate();
  }

  /** 只更新位置（拖曳中，不重建） */
  syncTransforms(ids: string[]) {
    for (const id of ids) {
      const o = this.scheme?.objects.find((x) => x.id === id);
      const e = this.objs.get(id);
      if (!o || !e) continue;
      e.group.position.set(o.x, o.y, o.z);
      e.group.rotation.y = (-o.rot * Math.PI) / 180;
    }
    this.updateSelection();
    this.invalidate();
  }

  private glbGroup(o: SObj) {
    const holder = new THREE.Group();
    const id = o.props!.glbId as string;
    let p = this.glbCache.get(id);
    if (!p) {
      p = getImage(id).then(async (rec) => {
        if (!rec) return null;
        const buf = await rec.blob.arrayBuffer();
        return new Promise<THREE.Group | null>((res) => new GLTFLoader().parse(buf, "", (gl) => res(gl.scene), () => res(null)));
      });
      this.glbCache.set(id, p);
    }
    p.then((src) => {
      if (!src) {
        holder.add(buildObject({ ...o, type: "custom" }, this.ctx()));
        this.invalidate();
        return;
      }
      const m = src.clone(true);
      const box = new THREE.Box3().setFromObject(m);
      const size = box.getSize(new THREE.Vector3());
      m.scale.set(o.w / (size.x || 1), o.h / (size.y || 1), o.d / (size.z || 1));
      const b2 = new THREE.Box3().setFromObject(m);
      const c = b2.getCenter(new THREE.Vector3());
      m.position.set(-c.x, -b2.min.y, -c.z);
      m.traverse((c2) => {
        if ((c2 as THREE.Mesh).isMesh) c2.castShadow = c2.receiveShadow = true;
      });
      holder.add(m);
      this.invalidate();
    });
    return holder;
  }

  // ───────── 貼圖（Logo、菜單）

  private faceFrame(o: { w: number; d: number; h: number }, face: Face) {
    const { w, d, h } = o;
    switch (face) {
      case "front": return { fw: w, fh: h, pos: (u: number, v: number) => new THREE.Vector3((u - 0.5) * w, v * h, d / 2), rot: new THREE.Euler(0, 0, 0) };
      case "back": return { fw: w, fh: h, pos: (u: number, v: number) => new THREE.Vector3(-(u - 0.5) * w, v * h, -d / 2), rot: new THREE.Euler(0, Math.PI, 0) };
      case "right": return { fw: d, fh: h, pos: (u: number, v: number) => new THREE.Vector3(w / 2, v * h, -(u - 0.5) * d), rot: new THREE.Euler(0, Math.PI / 2, 0) };
      case "left": return { fw: d, fh: h, pos: (u: number, v: number) => new THREE.Vector3(-w / 2, v * h, (u - 0.5) * d), rot: new THREE.Euler(0, -Math.PI / 2, 0) };
      default: return { fw: w, fh: d, pos: (u: number, v: number) => new THREE.Vector3((u - 0.5) * w, h, -(v - 0.5) * d), rot: new THREE.Euler(-Math.PI / 2, 0, 0) };
    }
  }

  private decalMesh(d: Decal) {
    const tex = imageTexture(d.imageId, () => this.rebuild(true));
    const aspect = (tex?.userData.aspect as number) || d.aspect || 1;
    const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.03, opacity: d.opacity, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    if (this.selDecal === d.id) m.emissive = new THREE.Color("#244a3a"), m.emissiveIntensity = 0.15;
    const me = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.w / aspect), m);
    me.userData.decalId = d.id;
    me.userData.ownGeo = me.userData.ownMat = true;
    me.renderOrder = 2;
    return me;
  }

  private addDecal(g: THREE.Group, o: SObj, d: Decal) {
    const f = this.faceFrame(o, d.face);
    const me = this.decalMesh(d);
    const holder = new THREE.Group();
    holder.position.copy(f.pos(d.u, d.v));
    holder.rotation.copy(f.rot);
    holder.translateZ(0.008);
    me.rotation.z = (-d.rot * Math.PI) / 180;
    holder.add(me);
    holder.userData.decalHolder = d.id;
    g.add(holder);
  }

  // ───────── 環境：地板、牆、室外

  private buildEnv() {
    for (const c of [...this.envG.children]) this.disposeGroup(c);
    this.wallGroups = [];
    const s = this.scheme!;
    const st = s.style;
    const poly = polyOf(s);
    const b = bbox(poly);
    // 微縮模型底板
    const base = this.bounds();
    const pad = this.style === "mini" ? 0.35 : 12;
    const bw = base.maxX - base.minX + pad * 2;
    const bd = base.maxZ - base.minZ + pad * 2;
    const boardM = mat("paint", { color: this.night ? "#30343a" : this.style === "mini" ? "#e7e2d8" : "#c9c6bd", rough: 0.9 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.12, bd), boardM);
    board.position.set((base.minX + base.maxX) / 2, -s.space.slab - 0.06 - 0.02, (base.minZ + base.maxZ) / 2);
    board.receiveShadow = true;
    board.userData.ownGeo = true;
    board.userData.noPick = true;
    this.envG.add(board);
    // 室內地板（多邊形擠出，帶厚度）
    const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
    const fgeo = new THREE.ExtrudeGeometry(shape, { depth: s.space.slab, bevelEnabled: false });
    fgeo.rotateX(-Math.PI / 2);
    const arcadeMode = this.project?.mode === "arcade";
    const fa = facadeOf(s, this.project?.mode);
    const floorM = arcadeMode ? surface(fa.floorMat, fa.floorColor) : surface(st.floorMat, st.floorColor);
    const fm = floorM.clone() as THREE.MeshStandardMaterial;
    if (fm.map) {
      fm.map = fm.map.clone();
      fm.map.repeat.set(0.75, 0.75);
      fm.map.needsUpdate = true;
    }
    const floor = new THREE.Mesh(fgeo, [fm, mat("paint", { color: "#d9d2c4", rough: 0.85 })]);
    floor.position.y = -s.space.slab;
    floor.receiveShadow = true;
    floor.userData.ownGeo = true;
    floor.userData.ownMat = true;
    floor.userData.floor = true;
    this.envG.add(floor);
    if (s.space.walls) {
      // 室外：騎樓／人行道
      const ow = b.maxX - b.minX + 1.2;
      const od = s.space.outside;
      const side = new THREE.Mesh(new THREE.BoxGeometry(ow, s.space.slab - 0.04, od), surface("concrete", "#cfcac0"));
      side.position.set((b.minX + b.maxX) / 2, -(s.space.slab - 0.04) / 2 - 0.04, b.maxZ + s.space.wall + od / 2);
      side.receiveShadow = true;
      side.userData.ownGeo = true;
      side.userData.noPick = true;
      this.envG.add(side);
      // 人行道磚線
      const lines = new THREE.Mesh(new THREE.PlaneGeometry(ow, od), fa.arcade ? mat(fa.floorMat, { color: fa.floorColor, repeat: [ow / 1.2, od / 1.2] }) : mat("tile-white", { color: "#d8d3c9", repeat: [ow / 1.2, od / 1.2] }));
      lines.rotation.x = -Math.PI / 2;
      lines.position.set((b.minX + b.maxX) / 2, -0.039, b.maxZ + s.space.wall + od / 2);
      lines.receiveShadow = true;
      lines.userData.ownGeo = true;
      lines.userData.noPick = true;
      this.envG.add(lines);
      this.buildWalls(poly);
    }
    // 騎樓、樓上樓層、人行道
    this.overG = null;
    let zone: Zone | null = null;
    if (arcadeMode) zone = { x0: b.minX, x1: b.maxX, z0: b.minZ, z1: b.maxZ, h: s.space.h, backZ: b.minZ - 1.6 };
    else if (s.space.walls && fa.arcade) {
      const T = s.space.wall;
      zone = { x0: b.minX - T, x1: b.maxX + T, z0: b.maxZ + T, z1: b.maxZ + T + s.space.outside, h: s.space.h, backZ: b.minZ - T };
    }
    if (zone) {
      const parts = buildStreetscape(zone, fa, { night: this.night, backdrop: arcadeMode, streetW: 1.6 });
      for (const g of [parts.base, parts.over]) g.userData.noPick = true;
      this.envG.add(parts.base, parts.over);
      this.overG = parts.over;
    }
  }

  private buildWalls(poly: P2[]) {
    const s = this.scheme!;
    const es = edges(poly);
    const H = s.space.h;
    const T = s.space.wall;
    const wm = surface(s.style.wallMat, s.style.wallColor);
    const fa = facadeOf(s, this.project?.mode);
    const outM = surface(fa.wallMat, fa.wallColor);
    const capM = mat("paint", { color: "#4b4f4c", rough: 0.7 });
    let area = 0;
    for (let i = 0; i < poly.length; i++) area += poly[i][0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * poly[i][1];
    const convex = (i: number) => {
      const a = es[(i - 1 + es.length) % es.length].dir;
      const b2 = es[i].dir;
      return Math.sign(a[0] * b2[1] - a[1] * b2[0]) === Math.sign(area);
    };
    for (const e of es) {
      const full = new THREE.Group();
      const stub = new THREE.Group();
      const ext0 = convex(e.i) ? T : 0;
      const ext1 = convex((e.i + 1) % es.length) ? T : 0;
      const openings = s.objects
        .filter((o) => !o.hidden && mountOf(o) === "opening" && o.props?.wall === e.i)
        .map((o) => {
          const t = (o.x - e.a[0]) * e.dir[0] + (o.z - e.a[1]) * e.dir[1];
          return { t0: t - o.w / 2, t1: t + o.w / 2, y0: o.y, y1: Math.min(H, o.y + o.h) };
        })
        .sort((a, b2) => a.t0 - b2.t0);
      const pieces: { t0: number; t1: number; y0: number; y1: number }[] = [];
      let cur = -ext0;
      for (const op of openings) {
        if (op.t0 > cur) pieces.push({ t0: cur, t1: op.t0, y0: 0, y1: H });
        if (op.y0 > 0.001) pieces.push({ t0: op.t0, t1: op.t1, y0: 0, y1: op.y0 });
        if (op.y1 < H - 0.001) pieces.push({ t0: op.t0, t1: op.t1, y0: op.y1, y1: H });
        cur = Math.max(cur, op.t1);
      }
      if (cur < e.len + ext1) pieces.push({ t0: cur, t1: e.len + ext1, y0: 0, y1: H });
      const ang = Math.atan2(-e.dir[1], e.dir[0]);
      const mk = (pc: { t0: number; t1: number; y0: number; y1: number }, grp: THREE.Group, cap: boolean) => {
        const len = pc.t1 - pc.t0;
        if (len <= 0.001 || pc.y1 - pc.y0 <= 0.001) return;
        const tm = (pc.t0 + pc.t1) / 2;
        const cx = e.a[0] + e.dir[0] * tm - e.inN[0] * (T / 2);
        const cz = e.a[1] + e.dir[1] * tm - e.inN[1] * (T / 2);
        const geo = new THREE.BoxGeometry(len, pc.y1 - pc.y0, T);
        // 室內側 / 室外側不同顏色：BoxGeometry 的 +z 面、-z 面
        const inSideIsPlusZ = Math.sin(ang) * e.inN[0] + Math.cos(ang) * e.inN[1] > 0;
        const mats = [outM, outM, cap ? capM : outM, outM, inSideIsPlusZ ? wm : outM, inSideIsPlusZ ? outM : wm];
        const m = new THREE.Mesh(geo, mats);
        m.position.set(cx, (pc.y0 + pc.y1) / 2, cz);
        m.rotation.y = ang;
        m.castShadow = true;
        m.receiveShadow = true;
        m.userData.ownGeo = true;
        m.userData.wallIdx = e.i;
        grp.add(m);
      };
      for (const pc of pieces) mk(pc, full, pc.y1 >= H - 0.001);
      // 隱藏時保留低矮牆腳，維持微縮模型的空間輪廓
      for (const pc of pieces) if (pc.y0 < 0.001) mk({ ...pc, y1: Math.min(0.14, pc.y1) }, stub, true);
      for (const op of openings) if (op.y0 < 0.001) void op;
      // 牆面貼圖
      for (const d of s.decals.filter((x) => x.targetId === `wall:${e.i}`)) this.addWallDecal(full, e, d);
      const mid = new THREE.Vector3((e.a[0] + e.b[0]) / 2, H / 2, (e.a[1] + e.b[1]) / 2);
      const out = new THREE.Vector3(-e.inN[0], 0, -e.inN[1]);
      this.envG.add(full, stub);
      this.wallGroups.push({ full, stub, edge: e, out, mid });
    }
  }

  private addWallDecal(g: THREE.Group, e: Edge, d: Decal) {
    const s = this.scheme!;
    const H = s.space.h;
    const inner = d.face !== "back";
    const n = inner ? e.inN : ([-e.inN[0], -e.inN[1]] as P2);
    const right: P2 = [n[1], -n[0]];
    const sameDir = right[0] * e.dir[0] + right[1] * e.dir[1] > 0;
    const t = sameDir ? d.u * e.len : (1 - d.u) * e.len;
    const off = inner ? 0.006 : -(s.space.wall + 0.006);
    const holder = new THREE.Group();
    holder.position.set(e.a[0] + e.dir[0] * t + e.inN[0] * off, d.v * H, e.a[1] + e.dir[1] * t + e.inN[1] * off);
    holder.rotation.y = Math.atan2(n[0], n[1]);
    const me = this.decalMesh(d);
    me.rotation.z = (-d.rot * Math.PI) / 180;
    holder.add(me);
    holder.userData.decalHolder = d.id;
    g.add(holder);
  }

  /** 自動隱藏擋住視線的前方牆面（保留後方牆面） */
  updateCutaway() {
    if (!this.scheme) return;
    const camPos = this.cam.position;
    const H = this.scheme.space.h;
    const hidden = new Set<number>();
    for (const w of this.wallGroups) {
      const toCam = camPos.clone().sub(w.mid).setY(0);
      const facing = toCam.dot(w.out) > 0.05;
      const above = camPos.y > H * 1.12;
      const hide = this.cutaway === "auto" && this.preset !== "walk" && facing && above;
      w.full.visible = !hide;
      w.stub.visible = hide;
      if (hide) hidden.add(w.edge.i);
    }
    if (this.overG) this.overG.visible = !(this.cutaway === "auto" && this.preset !== "walk" && camPos.y > H * 1.12);
    for (const o of this.scheme.objects) {
      const e = this.objs.get(o.id);
      if (!e) continue;
      const m = mountOf(o);
      const onWall = (m === "wall" || m === "facade" || m === "opening") && hidden.has(o.props?.wall);
      e.group.visible = !o.hidden && !onWall;
    }
    this.invalidate();
  }

  // ───────── 燈光、日夜

  private updateLights() {
    const s = this.scheme!;
    const { hemi, sun, amb } = this.lights;
    const b = this.bounds();
    const c = new THREE.Vector3((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const size = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.75 + 2;
    const tint = kelvin(s.style.temp);
    const k = s.style.brightness;
    if (this.night) {
      hemi.color.set("#7c88b0");
      hemi.groundColor.set("#2a2c33");
      hemi.intensity = 0.35 * k;
      sun.color.set("#9fb0ff");
      sun.intensity = 0.25;
      amb.intensity = 0.12;
      this.scene.background = new THREE.Color(this.style === "mini" ? "#1d2230" : "#141822");
    } else {
      hemi.color.copy(tint).lerp(new THREE.Color("#ffffff"), 0.4);
      hemi.groundColor.set("#b9ae9c");
      // 環境光少一點、主光多一點：顏色比較飽和、立體感比較明顯，不會整片灰白
      hemi.intensity = 0.8 * k;
      sun.color.copy(tint).lerp(new THREE.Color("#ffffff"), 0.5);
      sun.intensity = 2.5 * k;
      amb.intensity = 0.14 * k;
      this.scene.background = new THREE.Color(this.style === "mini" ? "#eef0ec" : "#dfe6ea");
    }
    sun.position.set(c.x - size * 0.6, size * 1.4 + 4, c.z + size * 0.9);
    sun.target.position.copy(c);
    const sc = sun.shadow.camera;
    sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size;
    sc.near = 0.5; sc.far = size * 5 + 10;
    sc.updateProjectionMatrix();
    // 燈具點光源（依品質限制數量）
    for (const l of this.pointLights) l.removeFromParent();
    this.pointLights = [];
    const max = this.quality === "low" ? 0 : this.quality === "mid" ? 4 : 8;
    const lamps = s.objects.filter((o) => !o.hidden && this.objs.get(o.id)?.group.children[0]?.userData.light).slice(0, max);
    for (const o of lamps) {
      const info = this.objs.get(o.id)!.group.children[0].userData.light as { y: number; intensity: number };
      const pl = new THREE.PointLight(tint, (this.night ? 3.2 : 0.6) * info.intensity * k, 4.5, 1.6);
      pl.position.set(o.x, o.y + info.y - 0.05, o.z);
      this.root.add(pl);
      this.pointLights.push(pl);
    }
  }

  setNight(n: boolean) {
    this.night = n;
    this.rebuild(true);
  }

  setStyle(s: RenderStyle) {
    this.style = s;
    this.rebuild(true);
    this.setPreset(s === "mini" ? "iso" : "customer");
  }

  // ───────── 選取外框

  updateSelection() {
    if (this.selBox) this.disposeGroup(this.selBox);
    this.selBox = null;
    const ids = this.multi.length ? this.multi : this.selected ? [this.selected] : [];
    const s = this.scheme;
    if (!s || !ids.length || !this.editMode) return this.invalidate();
    const grp = new THREE.Group();
    grp.userData.helper = true;
    for (const id of ids) {
      const o = s.objects.find((x) => x.id === id);
      if (!o) continue;
      const box = new THREE.BoxGeometry(o.w + 0.03, Math.max(0.02, o.h) + 0.03, o.d + 0.03);
      const geo = new THREE.EdgesGeometry(box);
      box.dispose();
      const ls = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: "#315b49", depthTest: false, transparent: true, opacity: 0.9 }));
      ls.position.set(o.x, o.y + o.h / 2, o.z);
      ls.rotation.y = (-o.rot * Math.PI) / 180;
      ls.renderOrder = 10;
      ls.userData.ownGeo = ls.userData.ownMat = true;
      grp.add(ls);
    }
    this.selBox = grp;
    this.overlayG.add(grp);
    this.invalidate();
  }

  setSelected(id: string | null, multi: string[] = [], decalId: string | null = null) {
    const decalChanged = this.selDecal !== decalId;
    this.selected = id;
    this.multi = multi;
    this.selDecal = decalId;
    if (decalChanged) this.rebuild(true);
    else this.updateSelection();
  }

  // ───────── 交接動畫：物件由下往上依序出現

  /** 地板、牆先出現，再依「大型設備 → 家具 → 桌上設備 → 招牌燈具」順序落下 */
  playBuild(done?: () => void) {
    const s = this.scheme;
    if (!s) return done?.();
    const rank = (o: SObj) => {
      const m = mountOf(o);
      if (m === "opening") return 0;
      if (o.parentId) return 3;
      if (m === "floor") return o.h > 1.2 ? 1 : 2;
      return 4;
    };
    const list = s.objects.filter((o) => !o.hidden).sort((a, b) => rank(a) - rank(b) || a.z - b.z || a.x - b.x);
    const order = new Map<string, number>();
    const step = Math.min(0.09, 1.6 / Math.max(1, list.length));
    list.forEach((o, i) => order.set(o.id, 0.25 + i * step));
    this.buildAnim = { t: 0, order, total: 0.25 + list.length * step + 0.45, done };
    this.stepBuild(0);
  }

  get building() {
    return !!this.buildAnim;
  }

  private stepBuild(dt: number) {
    const a = this.buildAnim!;
    a.t += dt;
    const ease = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
    for (const [id, e] of this.objs) {
      const o = this.scheme?.objects.find((x) => x.id === id);
      if (!o) continue;
      const t0 = a.order.get(id) ?? 0;
      const k = ease((a.t - t0) / 0.4);
      e.group.position.y = o.y + (1 - k) * 1.2;
      e.group.scale.setScalar(0.6 + 0.4 * k);
      e.group.visible = !o.hidden && a.t >= t0;
    }
    if (a.t >= a.total) {
      for (const [id, e] of this.objs) {
        const o = this.scheme?.objects.find((x) => x.id === id);
        if (!o) continue;
        e.group.position.y = o.y;
        e.group.scale.setScalar(1);
        e.group.visible = !o.hidden;
      }
      this.buildAnim = null;
      a.done?.();
    }
  }

  // ───────── 攝影機

  private useCamera(c: THREE.Camera) {
    if (this.cam === c) return;
    this.cam = c;
    const target = this.controls.target.clone();
    this.controls.dispose();
    this.controls = new OrbitControls(c, this.renderer.domElement);
    this.controls.target.copy(target);
    this.setupControls();
  }

  setPreset(p: CamPreset, animate = true, aspect?: number) {
    void animate;
    const asp = aspect ?? this.el.clientWidth / Math.max(1, this.el.clientHeight);
    if (!this.scheme) return;
    this.preset = p;
    this.controls.autoRotate = false;
    this.controls.enabled = true;
    const c = this.center();
    const size = this.viewSize();
    const s = this.scheme;
    const pb = bbox(polyOf(s));
    const frontZ = s.space.walls ? pb.maxZ + s.space.wall : pb.maxZ;
    const ortho = this.style === "mini";
    const dist = size * 1.6;
    const set = (pos: THREE.Vector3, target: THREE.Vector3, useOrtho = ortho, zoom = 1) => {
      this.useCamera(useOrtho ? this.ortho : this.persp);
      this.cam.position.copy(pos);
      this.controls.target.copy(target);
      if (useOrtho) {
        this.ortho.zoom = zoom;
        this.fitOrtho(asp);
      }
      this.cam.lookAt(target);
      this.controls.update();
    };
    switch (p) {
      case "iso":
      case "free":
      case "orbit":
        set(c.clone().add(new THREE.Vector3(-0.85, 1.05, 1.2).normalize().multiplyScalar(dist)), c, ortho, ortho ? 1.05 : 1);
        if (p === "orbit") {
          this.controls.autoRotate = true;
          this.controls.autoRotateSpeed = 1.2;
        }
        break;
      case "top":
        set(new THREE.Vector3(c.x, dist * 1.4, c.z + 0.001), new THREE.Vector3(c.x, 0, c.z), ortho, 1.1);
        break;
      case "front":
      case "left":
      case "right": {
        // 讓立面剛好填滿畫面：依實際寬、高（含招牌、遮雨棚）與輸出比例計算縮放
        const b = this.bounds();
        const H = Math.max(s.space.h, ...s.objects.filter((o) => !o.hidden).map((o) => o.y + o.h)) + 0.3;
        const W = (p === "front" ? b.maxX - b.minX : b.maxZ - b.minZ) + 0.6;
        const f0 = this.frameOf(asp);
        const zoom = ortho ? Math.min(f0.fh / (H * 1.3), f0.fw / (W * 1.2)) : 1;
        const ty = H / 2 - 0.1;
        if (p === "front") set(new THREE.Vector3(c.x, ty + 0.25, frontZ + dist), new THREE.Vector3(c.x, ty, c.z), ortho, zoom);
        else if (p === "left") set(new THREE.Vector3(pb.minX - dist, ty + 0.4, c.z), new THREE.Vector3(c.x, ty, c.z), ortho, zoom);
        else set(new THREE.Vector3(pb.maxX + dist, ty + 0.4, c.z), new THREE.Vector3(c.x, ty, c.z), ortho, zoom);
        break;
      }
      case "customer": {
        const door = s.objects.find((o) => ["door", "glassdoor"].includes(o.type));
        const x = door ? door.x : c.x;
        set(new THREE.Vector3(x + 0.6, 1.6, frontZ + (s.space.walls ? 2.4 : 3.2)), new THREE.Vector3(c.x, 1.25, (pb.minZ + pb.maxZ) / 2), false);
        break;
      }
      case "staff": {
        const st = s.objects.find((o) => o.stationId) ?? s.objects.find((o) => ["counter", "cart", "bench"].includes(o.type));
        if (st) {
          const fwd = new THREE.Vector3(-Math.sin((st.rot * Math.PI) / 180), 0, Math.cos((st.rot * Math.PI) / 180));
          const pos = new THREE.Vector3(st.x, 1.62, st.z).add(fwd.clone().multiplyScalar(st.d / 2 + 0.55));
          set(pos, new THREE.Vector3(st.x, 0.9, st.z), false);
        } else set(c.clone().add(new THREE.Vector3(0, 1.6, 2)), c, false);
        break;
      }
      case "walk": {
        this.useCamera(this.persp);
        const door = s.objects.find((o) => ["door", "glassdoor"].includes(o.type));
        const x = door ? door.x : c.x;
        this.persp.position.set(x, 1.6, s.space.walls ? pb.maxZ - 0.6 : pb.maxZ + 1.2);
        this.walk.yaw = Math.PI;
        this.walk.pitch = -0.08;
        this.controls.enabled = false;
        this.applyWalk();
        break;
      }
    }
    this.updateCutaway();
    this.invalidate();
  }

  getView() {
    return { pos: this.cam.position.toArray() as [number, number, number], target: this.controls.target.toArray() as [number, number, number], zoom: this.cam === this.ortho ? this.ortho.zoom : 1, ortho: this.cam === this.ortho };
  }

  setView(v: { pos: [number, number, number]; target: [number, number, number]; zoom: number; ortho: boolean }) {
    this.preset = "free";
    this.useCamera(v.ortho ? this.ortho : this.persp);
    this.controls.enabled = true;
    this.controls.autoRotate = false;
    this.cam.position.fromArray(v.pos);
    this.controls.target.fromArray(v.target);
    if (v.ortho) {
      this.ortho.zoom = v.zoom;
      this.ortho.updateProjectionMatrix();
    }
    this.controls.update();
    this.updateCutaway();
    this.invalidate();
  }

  zoomBy(f: number) {
    if (this.cam === this.ortho) {
      this.ortho.zoom = Math.max(0.2, Math.min(8, this.ortho.zoom * f));
      this.ortho.updateProjectionMatrix();
    } else {
      const dir = this.cam.position.clone().sub(this.controls.target);
      dir.multiplyScalar(1 / f);
      this.cam.position.copy(this.controls.target.clone().add(dir));
    }
    this.controls.update();
    this.invalidate();
  }

  zoomLevel() {
    return this.cam === this.ortho ? this.ortho.zoom : 10 / Math.max(0.1, this.cam.position.distanceTo(this.controls.target));
  }

  focus(id: string) {
    const o = this.scheme?.objects.find((x) => x.id === id);
    if (!o) return;
    const t = new THREE.Vector3(o.x, o.y + o.h / 2, o.z);
    const off = this.cam.position.clone().sub(this.controls.target);
    this.controls.target.copy(t);
    if (this.cam === this.ortho) {
      this.ortho.zoom = Math.max(this.ortho.zoom, 2.2);
      this.ortho.updateProjectionMatrix();
      this.cam.position.copy(t.clone().add(off));
    } else this.cam.position.copy(t.clone().add(off.setLength(Math.max(1.6, Math.max(o.w, o.h, o.d) * 2.5))));
    this.preset = "free";
    this.controls.update();
    this.updateCutaway();
    this.invalidate();
  }

  // ───────── 第一人稱走動

  private applyWalk() {
    const dir = new THREE.Vector3(Math.sin(this.walk.yaw) * Math.cos(this.walk.pitch), Math.sin(this.walk.pitch), Math.cos(this.walk.yaw) * Math.cos(this.walk.pitch));
    this.persp.lookAt(this.persp.position.clone().add(dir));
    this.updateCutaway();
    this.invalidate();
  }

  walkMove(forward: number, strafe: number) {
    const f = new THREE.Vector3(Math.sin(this.walk.yaw), 0, Math.cos(this.walk.yaw));
    const r = new THREE.Vector3(-f.z, 0, f.x);
    this.persp.position.add(f.multiplyScalar(forward)).add(r.multiplyScalar(strafe));
    this.applyWalk();
  }

  walkTurn(d: number) {
    this.walk.yaw += d;
    this.applyWalk();
  }

  private stepWalk(dt: number) {
    const k = this.walk.keys;
    if (!k.size) return;
    const sp = 1.4 * dt;
    let f = 0;
    let s = 0;
    if (k.has("w") || k.has("arrowup")) f += sp;
    if (k.has("s") || k.has("arrowdown")) f -= sp;
    if (k.has("a")) s -= sp;
    if (k.has("d")) s += sp;
    if (k.has("arrowleft")) this.walk.yaw += dt * 1.5;
    if (k.has("arrowright")) this.walk.yaw -= dt * 1.5;
    this.walkMove(f, s);
  }

  // ───────── 輸入事件：點選、拖曳（避免與攝影機旋轉互相干擾）

  private setPtr(e: PointerEvent | MouseEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.cam);
  }

  private hitObjects() {
    const targets: THREE.Object3D[] = [this.objG];
    for (const w of this.wallGroups) if (w.full.visible) targets.push(w.full);
    const hits = this.ray.intersectObjects(targets, true);
    for (const h of hits) {
      if (h.object.userData.noPick || !h.object.visible) continue;
      let o: THREE.Object3D | null = h.object;
      let decalId: string | null = null;
      let visible = true;
      while (o) {
        if (!o.visible) visible = false;
        if (o.userData.decalId) decalId = o.userData.decalId;
        if (o.userData.objId) return visible ? { id: o.userData.objId as string, decalId, hit: h, group: o as THREE.Group } : null;
        if (o.userData.wallIdx !== undefined) return { id: `wall:${o.userData.wallIdx}`, decalId, hit: h, group: null };
        if (o.userData.decalHolder && o.parent && o.parent.parent === this.envG) return { id: "", decalId: o.userData.decalHolder as string, hit: h, group: null };
        o = o.parent;
      }
    }
    return null;
  }

  private bindEvents() {
    const el = this.el;
    el.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0) return;
        this.tps.set(e.pointerId, { x: e.clientX, y: e.clientY });
        clearTimeout(this.lpTimer);
        if (this.tps.size === 1) this.lpFired = false;
        if (this.tps.size === 2 && this.drag?.kind === "obj" && this.editMode) {
          // 第二指放下：改成旋轉／縮放這個物件
          const d = this.drag;
          if (d.moved) {
            const o = this.scheme?.objects.find((x) => x.id === d.id);
            if (o) this.onDrag(d.id, o.x, o.z, "end");
          }
          const [a, b] = [...this.tps.values()];
          this.twist = { id: d.id, d0: Math.hypot(a.x - b.x, a.y - b.y), a0: Math.atan2(b.y - a.y, b.x - a.x) };
          this.drag = null;
          this.controls.enabled = false;
          e.stopPropagation();
          return;
        }
        if (this.tps.size > 1) return;
        this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
        if (this.preset === "walk") {
          this.walk.looking = true;
          this.walk.lastX = e.clientX;
          this.walk.lastY = e.clientY;
          return;
        }
        if (!this.editMode || this.pickMode || !this.scheme) return;
        this.setPtr(e);
        const h = this.hitObjects();
        if (!h) return;
        if (h.decalId && h.decalId === this.selDecal) {
          const holder = this.findDecalHolder(h.decalId);
          if (!holder) return;
          const n = new THREE.Vector3(0, 0, 1).transformDirection(holder.matrixWorld);
          const p = holder.getWorldPosition(new THREE.Vector3());
          this.drag = { kind: "decal", id: h.decalId, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, p), moved: false };
          this.controls.enabled = false;
          e.stopPropagation();
          return;
        }
        if (!h.group) return;
        const o = this.scheme.objects.find((x) => x.id === h.id);
        if (!o) return;
        if (e.pointerType !== "mouse") {
          const cx = e.clientX;
          const cy = e.clientY;
          const id = o.id;
          this.lpTimer = window.setTimeout(() => {
            if (this.tps.size !== 1 || this.drag?.moved) return;
            this.lpFired = true;
            this.drag = null;
            this.controls.enabled = false;
            this.onMenu(id, cx, cy);
          }, 500);
        }
        if (o.locked) return;
        const already = this.selected === h.id || this.multi.includes(h.id);
        if (!already && e.pointerType !== "mouse") return;
        const plane = new THREE.Plane(UP.clone(), -o.y);
        const pt = new THREE.Vector3();
        if (!this.ray.ray.intersectPlane(plane, pt)) return;
        this.drag = { kind: "obj", id: o.id, plane, off: new THREE.Vector3(o.x - pt.x, 0, o.z - pt.z), moved: false };
        if (!already) this.onSelect(o.id, null);
        this.controls.enabled = false;
        e.stopPropagation();
      },
      { capture: true },
    );
    el.addEventListener("pointermove", (e) => {
      const tp = this.tps.get(e.pointerId);
      if (tp) {
        if (this.downAt && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 8) clearTimeout(this.lpTimer);
        tp.x = e.clientX;
        tp.y = e.clientY;
      }
      if (this.twist && this.tps.size >= 2) {
        const [a, b] = [...this.tps.values()];
        let da = ((Math.atan2(b.y - a.y, b.x - a.x) - this.twist.a0) * 180) / Math.PI;
        da = ((da + 540) % 360) - 180;
        this.onTwist(this.twist.id, da, Math.hypot(a.x - b.x, a.y - b.y) / Math.max(10, this.twist.d0), "move");
        return;
      }
      if (this.preset === "walk" && this.walk.looking) {
        this.walk.yaw -= (e.clientX - this.walk.lastX) * 0.005;
        this.walk.pitch = Math.max(-1.2, Math.min(1.2, this.walk.pitch - (e.clientY - this.walk.lastY) * 0.004));
        this.walk.lastX = e.clientX;
        this.walk.lastY = e.clientY;
        this.applyWalk();
        return;
      }
      if (!this.drag) return;
      this.setPtr(e);
      const pt = new THREE.Vector3();
      if (!this.ray.ray.intersectPlane(this.drag.plane, pt)) return;
      this.drag.moved = true;
      if (this.drag.kind === "obj") this.onDrag(this.drag.id, pt.x + this.drag.off.x, pt.z + this.drag.off.z, "move");
      else {
        const uv = this.decalUV(this.drag.id, pt);
        if (uv) this.onDecalDrag(this.drag.id, uv.u, uv.v, "move");
      }
    });
    const up = (e: PointerEvent) => {
      this.tps.delete(e.pointerId);
      clearTimeout(this.lpTimer);
      if (this.twist) {
        if (this.tps.size < 2) {
          this.onTwist(this.twist.id, 0, 1, "end");
          this.twist = null;
        }
        if (!this.tps.size && this.preset !== "walk") this.controls.enabled = true;
        this.downAt = null;
        return;
      }
      if (this.lpFired) {
        this.lpFired = false;
        this.downAt = null;
        if (this.preset !== "walk") this.controls.enabled = true;
        return;
      }
      this.walk.looking = false;
      const d = this.drag;
      this.drag = null;
      if (this.preset !== "walk") this.controls.enabled = true;
      if (d && d.moved) {
        if (d.kind === "obj") {
          const o = this.scheme?.objects.find((x) => x.id === d.id);
          if (o) this.onDrag(d.id, o.x, o.z, "end");
        } else {
          const dd = this.scheme?.decals.find((x) => x.id === d.id);
          if (dd) this.onDecalDrag(d.id, dd.u, dd.v, "end");
        }
        return;
      }
      // 點一下（沒有拖動）＝選取
      const a = this.downAt;
      this.downAt = null;
      if (!a || Math.hypot(e.clientX - a.x, e.clientY - a.y) > 6 || performance.now() - a.t > 600) return;
      if (this.preset === "walk") return;
      this.setPtr(e);
      const h = this.hitObjects();
      if (this.pickMode === "decal") {
        this.onPick(h ? this.surfaceHit(h) : null);
        return;
      }
      if (!this.editMode) return;
      const now = performance.now();
      const dbl = now - this.lastTap < 320;
      this.lastTap = now;
      if (h && h.group) {
        this.onSelect(h.id, h.decalId);
        if (dbl) {
          this.focus(h.id);
          this.onEdit(h.id);
        }
      } else if (h && h.decalId) this.onSelect(null, h.decalId);
      else this.onSelect(null, null);
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", (e) => {
      this.tps.delete(e.pointerId);
      clearTimeout(this.lpTimer);
      if (this.twist && this.tps.size < 2) {
        this.onTwist(this.twist.id, 0, 1, "end");
        this.twist = null;
      }
      this.drag = null;
      this.walk.looking = false;
      this.controls.enabled = this.preset !== "walk";
    });
    window.addEventListener("keydown", (e) => {
      if (this.preset !== "walk" || (e.target as HTMLElement)?.closest?.("input,textarea,select")) return;
      this.walk.keys.add(e.key.toLowerCase());
    });
    window.addEventListener("keyup", (e) => this.walk.keys.delete(e.key.toLowerCase()));
  }

  private findDecalHolder(id: string) {
    let found: THREE.Object3D | null = null;
    this.root.traverse((c) => {
      if (c.userData.decalHolder === id) found = c;
    });
    return found as THREE.Object3D | null;
  }

  /** 拖曳貼圖：把世界座標換成目標表面的 u、v */
  private decalUV(id: string, world: THREE.Vector3) {
    const s = this.scheme!;
    const d = s.decals.find((x) => x.id === id);
    if (!d) return null;
    if (d.targetId.startsWith("wall:")) {
      const e = edges(polyOf(s))[+d.targetId.slice(5)];
      if (!e) return null;
      const inner = d.face !== "back";
      const n = inner ? e.inN : ([-e.inN[0], -e.inN[1]] as P2);
      const right: P2 = [n[1], -n[0]];
      const sameDir = right[0] * e.dir[0] + right[1] * e.dir[1] > 0;
      const t = (world.x - e.a[0]) * e.dir[0] + (world.z - e.a[1]) * e.dir[1];
      const u = sameDir ? t / e.len : 1 - t / e.len;
      return { u: Math.max(0, Math.min(1, u)), v: Math.max(0, Math.min(1, world.y / s.space.h)) };
    }
    const g = this.objs.get(d.targetId)?.group;
    const o = s.objects.find((x) => x.id === d.targetId);
    if (!g || !o) return null;
    const l = g.worldToLocal(world.clone());
    return this.localUV(o, d.face, l);
  }

  private localUV(o: SObj, face: Face, l: THREE.Vector3) {
    const c = (v: number) => Math.max(0, Math.min(1, v));
    switch (face) {
      case "front": return { u: c(l.x / o.w + 0.5), v: c(l.y / o.h) };
      case "back": return { u: c(-l.x / o.w + 0.5), v: c(l.y / o.h) };
      case "right": return { u: c(-l.z / o.d + 0.5), v: c(l.y / o.h) };
      case "left": return { u: c(l.z / o.d + 0.5), v: c(l.y / o.h) };
      default: return { u: c(l.x / o.w + 0.5), v: c(-l.z / o.d + 0.5) };
    }
  }

  private surfaceHit(h: NonNullable<ReturnType<Scene3D["hitObjects"]>>): SurfaceHit | null {
    const s = this.scheme!;
    const pt = h.hit.point;
    if (h.id.startsWith("wall:")) {
      const i = +h.id.slice(5);
      const e = edges(polyOf(s))[i];
      const n = h.hit.face ? h.hit.face.normal.clone().transformDirection(h.hit.object.matrixWorld) : new THREE.Vector3();
      const inner = n.x * e.inN[0] + n.z * e.inN[1] > 0;
      const nn = inner ? e.inN : ([-e.inN[0], -e.inN[1]] as P2);
      const right: P2 = [nn[1], -nn[0]];
      const sameDir = right[0] * e.dir[0] + right[1] * e.dir[1] > 0;
      const t = (pt.x - e.a[0]) * e.dir[0] + (pt.z - e.a[1]) * e.dir[1];
      return { targetId: h.id, face: inner ? "front" : "back", u: Math.max(0, Math.min(1, sameDir ? t / e.len : 1 - t / e.len)), v: Math.max(0, Math.min(1, pt.y / s.space.h)) };
    }
    if (!h.group || !h.id) return null;
    const o = s.objects.find((x) => x.id === h.id)!;
    const l = h.group.worldToLocal(pt.clone());
    const wn = h.hit.face ? h.hit.face.normal.clone().transformDirection(h.hit.object.matrixWorld) : new THREE.Vector3(0, 0, 1);
    const inv = new THREE.Matrix4().copy(h.group.matrixWorld).invert();
    const ln = wn.transformDirection(inv);
    const ax = Math.abs(ln.x);
    const ay = Math.abs(ln.y);
    const az = Math.abs(ln.z);
    let face: Face = "front";
    if (ay >= ax && ay >= az) face = "top";
    else if (ax >= az) face = ln.x > 0 ? "right" : "left";
    else face = ln.z > 0 ? "front" : "back";
    return { targetId: o.id, face, ...this.localUV(o, face, l) };
  }

  // ───────── 匯出圖片

  capture(w: number, h: number, opts: { hideHelpers?: boolean; framed?: boolean } = {}) {
    const r = this.renderer;
    const prevPR = r.getPixelRatio();
    const prevW = this.el.clientWidth;
    const prevH = this.el.clientHeight;
    const selVis = this.selBox?.visible;
    if (opts.hideHelpers !== false && this.selBox) this.selBox.visible = false;
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    this.persp.aspect = w / h;
    this.persp.updateProjectionMatrix();
    // 正交攝影機：維持畫面高度，依比例調整寬度
    // 「目前畫面」匯出：保留螢幕上看到的範圍；固定視角匯出（framed）已依輸出比例設定好
    if (opts.framed) this.fitOrtho(w / h);
    else {
      const a = this.frameOf(prevW / Math.max(1, prevH));
      const b = this.frameOf(w / h);
      this.fitOrtho(w / h, Math.max(1, a.fw / b.fw, a.fh / b.fh));
    }
    r.render(this.scene, this.cam);
    const url = r.domElement.toDataURL("image/png");
    if (this.selBox) this.selBox.visible = selVis ?? true;
    r.setPixelRatio(prevPR);
    this.resize();
    return url;
  }

  /** 拍一張指定視角的圖，再回到原本視角 */
  captureView(p: CamPreset, w: number, h: number) {
    const v = this.getView();
    const prevPreset = this.preset;
    this.setPreset(p, false, w / h);
    const url = this.capture(w, h, { framed: true });
    this.preset = prevPreset;
    this.setView(v);
    this.preset = prevPreset;
    return url;
  }

  static clearCaches() {
    clearGeoCache();
  }
}
