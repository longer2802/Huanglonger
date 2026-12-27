/** 主程式：狀態、復原重做、自動儲存、2D／3D 同步。 */
import { Scene3D, isMobile, type CamPreset } from "../render/scene3d";
import { Plan2D } from "./plan2d";
import { runChecks, type Issue } from "../core/checks";
import { trackOf, activeScheme, byId, clone, descendants, duplicateObj, isPlatform, makeObj, moveObj, mountOf, removeObj, restack, rotateObj, settle, snapPosition, uid, polyOf } from "../core/model";
import { spec, isZone } from "../core/catalog";
import { allProjects, deleteProject, getProject, loadSettings, putProject, saveSettings, type Settings } from "../core/store";
import { demoArcade, demoBooth, demoCart, demoShop, EGG_BRAND, type DemoImages } from "../core/demos";
import { canvasToImage, drawMenu, placeholderLogo, placeholderMascot, DEMO_MENU } from "../render/textures";
import { bbox, normRot, pointInPoly, round } from "../core/geom";
import type { Decal, Project, SObj, Scheme } from "../core/types";
import { $, esc } from "./util";
import { applyDeviceClasses, bindSheet, closeMenu, closePlaceAlert, isCompact, issueKeys, noteKeys, placementFindings, showMenu, showPlaceAlert } from "./assist";
import { icon } from "./icons";
import { renderPanel, bindPanel, PANELS, panelName, type PanelKey } from "./panels";
import { hideHome, showHome } from "./home";
import { renderProps } from "./props";
import { showTutorial } from "./tutorial";
import { firstStep, goStep, nextStepOf, renderStepBar, type StepKey } from "./steps";
import { studio, studioAvailable } from "./frontstudio";

export type ViewMode = "2d" | "3d" | "split";

export class App {
  p!: Project;
  settings: Settings = loadSettings();
  sel: string | null = null;
  multi: string[] = [];
  selDecal: string | null = null;
  view: ViewMode = "split";
  step: StepKey = "plan";
  panel: PanelKey | null = null;
  editMode = true;
  undoStack: string[] = [];
  redoStack: string[] = [];
  s3: Scene3D | null = null;
  p2!: Plan2D;
  issues: Issue[] = [];
  pending: string | null = null;
  saveState: "saved" | "saving" | "error" | "dirty" = "saved";
  private saveTimer = 0;
  private anaTimer = 0;
  snap = { grid: true, wall: true, align: true };
  webgl = true;

  get s(): Scheme {
    return activeScheme(this.p);
  }

  async init() {
    applyDeviceClasses();
    let rz = 0;
    const onResize = () => {
      clearTimeout(rz);
      rz = window.setTimeout(() => {
        const was = isCompact();
        applyDeviceClasses();
        if (was !== isCompact()) this.setRail();
        this.applyView();
      }, 120);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    this.shell();
    this.p2 = new Plan2D($("#pane2d"), {
      select: (id, add) => this.select(id, add),
      move: (ids, dx, dz, ph) => this.moveMany(ids, dx, dz, ph),
      rotate: (id, deg, ph) => this.rotateTo(id, deg, ph),
      resize: (id, w, d, ph) => this.resizeTo(id, w, d, ph),
      drop: (t, x, z) => this.addObject(t, x, z),
      changed: () => this.status(),
      undo: () => { this.undo(); this.toast("兩指點一下＝復原（三指點一下＝重做）", "info", 1400); },
      redo: () => { this.redo(); this.toast("三指點一下＝重做", "info", 1400); },
      menu: (id, cx, cy) => showMenu(this, id, cx, cy),
      edit: (id) => this.editObject(id),
      tapped: (id) => {
        const pr = $("#props");
        if (!isCompact() && !document.documentElement.classList.contains("portrait")) return;
        if (pr.hidden || this.view === "3d") return;
        this.p2.ensureVisible(id, pr.getBoundingClientRect().top);
      },
    });
    bindSheet(this, $("#drawer"), "drawer");
    bindSheet(this, $("#props"), "props");
    try {
      this.s3 = new Scene3D($("#pane3d"));
      this.s3.setQuality(this.settings.quality);
      this.s3.onSelect = (id, d) => {
        if (d) this.selectDecal(d);
        else this.select(id, false);
      };
      this.s3.onDrag = (id, x, z, ph) => this.drag3d(id, x, z, ph);
      this.s3.onDecalDrag = (id, u, v, ph) => this.dragDecal(id, u, v, ph);
      this.s3.onChange = () => this.status();
      this.s3.onPick = (h) => this.onPickSurface(h);
      this.s3.onMenu = (id, cx, cy) => {
        if (this.sel !== id) this.select(id);
        showMenu(this, id, cx, cy);
      };
      this.s3.onTwist = (id, da, k, ph) => this.twist3d(id, da, k, ph);
      this.s3.onEdit = (id) => this.editObject(id);
    } catch (e) {
      this.webgl = false;
      this.view = "2d";
      this.toast("這台裝置無法使用 3D（WebGL），已切換為 2D 平面模式。", "warn", 6000);
      console.warn(e);
    }
    this.view = this.settings.view && this.webgl ? this.settings.view : isMobile() ? "3d" : this.webgl ? "split" : "2d";
    await this.loadInitial();
    this.applyView();
    this.bindGlobal();
    // 進入設計前先選經營方式（店面／攤車展場）
    void showHome(this);
    this.backupReminder();
  }

  // ───────── 版面

  private shell() {
    $("#app").innerHTML = `
<header class="top">
  <button class="tbtn home-btn" data-act="home" title="回首頁（切換店面／攤車經營）"><i class="brand-mark">${icon("home", 18)}</i><span>首頁</span></button>
  <button class="proj" data-act="panel" data-k="projects" title="專案">${icon("store", 20)}<span class="pname" id="proj-name"></span><small id="save-state"></small></button>
  <div class="tb">
    <button class="tbtn" data-act="save" title="儲存（Ctrl+S）">${icon("save")}<span>儲存</span></button>
    <button class="tbtn" data-act="undo" id="btn-undo" title="復原（Ctrl+Z）">${icon("undo")}<span>復原</span></button>
    <button class="tbtn" data-act="redo" id="btn-redo" title="重做（Ctrl+Y）">${icon("redo")}<span>重做</span></button>
  </div>
  <nav class="steps" id="steps" aria-label="設計步驟"></nav>
  <div class="seg" id="view-seg">
    <button data-act="view" data-k="2d">${icon("plan", 18)}<span>2D</span></button>
    <button data-act="view" data-k="3d">${icon("cube", 18)}<span>3D</span></button>
    <button data-act="view" data-k="split" class="desk">${icon("split", 18)}<span>雙視窗</span></button>
  </div>
  <div class="tb right">
    <button class="tbtn" data-act="mode" id="btn-mode" title="切換編輯／觀看">${icon("eye")}<span>預覽</span></button>
    <button class="tbtn primary" data-act="panel" data-k="export">${icon("download")}<span>匯出</span></button>
    <button class="tbtn ghost" data-act="help" title="新手教學">${icon("help")}</button>
  </div>
</header>
<nav class="rail" id="rail"></nav>
<aside class="drawer" id="drawer" hidden></aside>
<main class="stage" id="stage">
  <section class="pane pane2d" id="pane2d" aria-label="2D 平面圖">
    <div class="pane-tag">2D 平面圖</div>
    <div class="fab2d">
      <button data-act="z2d" data-k="in" title="放大">${icon("zoomin", 18)}</button>
      <button data-act="z2d" data-k="out" title="縮小">${icon("zoomout", 18)}</button>
      <button data-act="fit2d" title="符合畫面">${icon("fit", 18)}</button>
      <button data-act="multi" id="btn-multi" title="多選（群組移動）">${icon("multi", 18)}</button>
    </div>
    <button class="handoff-cta" id="handoff-cta" data-act="handoff" hidden></button>
  </section>
  <section class="pane pane3d" id="pane3d" aria-label="3D 立體圖">
    <div class="pane-tag">3D 立體圖</div>
    <div class="cam-bar" id="cam-bar"></div>
    <button class="fs-reopen" id="fs-reopen" data-act="front-studio" hidden></button>
    <div class="walkpad" id="walkpad" hidden>
      <button data-act="walk" data-k="f">${icon("chevu", 22)}</button>
      <div><button data-act="walk" data-k="l">${icon("chevl", 22)}</button><button data-act="walk" data-k="b">${icon("chevd", 22)}</button><button data-act="walk" data-k="r">${icon("chevr", 22)}</button></div>
    </div>
    <div class="pick-hint" id="pick-hint" hidden></div>
    <div class="gesture-hud" id="hud3d" hidden></div>
  </section>
  <div class="nogl" id="nogl" hidden>這台裝置無法顯示 3D，請使用 2D 平面圖。</div>
</main>
<aside class="props" id="props" hidden></aside>
<footer class="status" id="status"></footer>
<div class="toasts" id="toasts"></div>
<div class="modal" id="modal" hidden></div>`;
  }

  applyView() {
    const st = $("#stage");
    st.dataset.view = this.view;
    for (const b of document.querySelectorAll<HTMLElement>("#view-seg button")) b.classList.toggle("on", b.dataset.k === this.view);
    if (!this.webgl) {
      $("#pane3d").hidden = true;
      $("#nogl").hidden = this.view === "2d";
    }
    this.settings.view = this.view;
    saveSettings(this.settings);
    requestAnimationFrame(() => {
      this.s3?.resize();
      this.p2.render();
    });
    this.status();
  }

  // ───────── 載入

  private async ensureDemoImages(): Promise<DemoImages> {
    const b = { ...EGG_BRAND, primary: EGG_BRAND.primary } as any;
    const logo = await canvasToImage(placeholderLogo(b), "艾格森 Logo 占位", "logo");
    const mascot = await canvasToImage(placeholderMascot({ ...b, mascotName: "艾森熊" }), "艾森熊 占位圖", "mascot");
    const menuC = await drawMenu(DEMO_MENU, { ...b, logoId: logo.id });
    const menu = await canvasToImage(menuC, "示範菜單", "menu");
    return { logo: logo.id, mascot: mascot.id, menu: menu.id };
  }

  async createDemos() {
    const img = await this.ensureDemoImages();
    const list = [demoShop(img), demoArcade(img), demoCart(img), demoBooth(img)];
    for (const p of list) await putProject(p);
    return list;
  }

  private async loadInitial() {
    let p: Project | undefined;
    try {
      if (this.settings.lastProject) p = await getProject(this.settings.lastProject);
      if (!p) {
        const all = await allProjects();
        p = all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      }
      if (!p) p = (await this.createDemos())[0];
    } catch (e) {
      this.toast(`本機儲存空間無法使用：${(e as Error).message}。設計內容不會被保存，請記得匯出備份。`, "error", 10000);
      const img = { logo: "", menu: "", mascot: "" };
      p = demoShop(img);
    }
    this.open(p);
  }

  /** 從首頁進入設計後：第一次使用顯示教學 */
  afterHome() {
    this.settings.track = trackOf(this.p.mode);
    saveSettings(this.settings);
    if (!this.settings.tutorialDone) setTimeout(() => showTutorial(this), 500);
  }

  goHome() {
    closePlaceAlert();
    studio.hide();
    closeMenu();
    this.closeModal();
    void showHome(this, trackOf(this.p.mode));
  }

  open(p: Project) {
    closePlaceAlert();
    studio.hide();
    closeMenu();
    this.p = p;
    this.sel = null;
    this.multi = [];
    this.selDecal = null;
    this.undoStack = [];
    this.redoStack = [];
    this.settings.lastProject = p.id;
    saveSettings(this.settings);
    this.p2.mode = p.mode;
    this.p2.setScheme(this.s);
    this.s3?.setData(p, this.s);
    this.s3?.setPreset(p.mode === "interior" ? "iso" : "iso");
    this.refreshAll();
    this.analyzeNow();
    hideHome();
    goStep(this, firstStep(p.mode, p.handoff));
    if (p.importedFrom && this.s.objects.some((o) => o.needsCheck)) this.toast("舊版平面圖沒有高度資料，已先用預設高度（虛線外框的物件），請選取後確認。", "warn", 9000);
  }

  // ───────── 更新

  refreshAll() {
    if (studio.open) studio.refresh();
    $("#proj-name").textContent = this.p.name;
    this.p2.selected = this.selIds();
    this.p2.opts.grid = this.settings.grid;
    this.p2.opts.unit = this.settings.unit;
    this.p2.setScheme(this.s);
    if (this.s3) {
      this.s3.setData(this.p, this.s);
      this.s3.setSelected(this.sel, this.multi, this.selDecal);
      this.renderCamBar();
    }
    this.renderPropsPanel();
    if (this.panel) this.renderDrawer();
    this.status();
    this.updateHistoryBtns();
  }

  /** 資料變動後：同步 2D、3D、屬性面板，排程分析與儲存 */
  changed(opts: { light?: string[]; panel?: boolean; fields?: boolean } = {}) {
    if (studio.open) studio.refresh();
    this.p2.selected = this.selIds();
    this.p2.render();
    if (this.s3) {
      if (opts.light) this.s3.syncTransforms(opts.light);
      else this.s3.rebuild();
    }
    if (opts.light || opts.fields) this.updatePropsFields();
    else {
      // 等焦點移到下一個欄位後再重畫，並把焦點還原（避免輸入框被換掉、點擊失效）
      this.later(() => {
        this.renderPropsPanel();
        if (opts.panel) this.renderDrawer();
      });
    }
    this.status();
    this.scheduleAnalysis();
    this.scheduleSave();
    this.updateHistoryBtns();
  }

  private laterQ: (() => void)[] = [];
  private later(fn: () => void) {
    if (!this.laterQ.length)
      requestAnimationFrame(() => {
        const q = this.laterQ;
        this.laterQ = [];
        for (const f of q) f();
      });
    this.laterQ.push(fn);
  }

  /** 重畫面板時保留目前輸入框的焦點與游標位置 */
  private keepFocus(root: HTMLElement, fn: () => void) {
    const a = document.activeElement as HTMLInputElement | null;
    const key = a && root.contains(a) ? a.dataset.in : undefined;
    let sel: [number, number] | null = null;
    try {
      if (key && a && typeof a.selectionStart === "number") sel = [a.selectionStart, a.selectionEnd ?? a.selectionStart];
    } catch {
      sel = null;
    }
    fn();
    if (!key) return;
    const n = root.querySelector<HTMLInputElement>(`[data-in="${CSS.escape(key)}"]`);
    if (!n) return;
    n.focus({ preventScroll: true });
    try {
      if (sel) n.setSelectionRange(sel[0], sel[1]);
    } catch {
      /* number 欄位不支援 */
    }
  }

  selIds() {
    return this.multi.length ? this.multi : this.sel ? [this.sel] : [];
  }

  // ───────── 復原、重做

  snapshot() {
    return JSON.stringify({ sid: this.s.id, scheme: this.s, brand: this.p.brand, name: this.p.name });
  }

  begin() {
    if (!this.pending) this.pending = this.snapshot();
  }

  /** 這次操作之前的檢查結果（第一次需要時才計算） */
  private placeBefore: Set<string> | null = null;
  /** 在修改之前記下目前的問題，之後只提醒新出現的（拖曳中只在第一次記錄） */
  placeWatch(ids: string[]) {
    if (this.settings.placeAlert === false) return;
    if (this.pending && this.placeBefore) return;
    this.placeBefore = new Set([...issueKeys(this), ...noteKeys(this, ids)]);
  }

  /** 操作結束後：有新的問題就跳出擺放提醒 */
  placeReport(ids: string[]) {
    const before = this.placeBefore;
    this.placeBefore = null;
    if (this.settings.placeAlert === false || !ids.length || !before) return;
    const { issues, notes } = placementFindings(this, ids, before);
    if (issues.length || notes.length) showPlaceAlert(this, issues, notes);
  }

  persistSettings() {
    saveSettings(this.settings);
  }

  /** 點兩下物件、長按選單的「設定」：打開設定面板（手機上展開成大面板） */
  editObject(id: string) {
    closeMenu();
    if (this.sel !== id) this.select(id);
    if (isCompact()) this.closeDrawer();
    const el = $("#props");
    el.classList.add("full");
    el.querySelector<HTMLElement>(".pbody")?.scrollTo({ top: 0 });
  }

  private xf3: { id: string; w: number; d: number; rot: number; rotOn: boolean; scaleOn: boolean } | null = null;
  /** 3D：一指按著選取的物件、第二指轉動或開合 */
  twist3d(id: string, da: number, k: number, phase: "move" | "end") {
    const o = byId(this.s, id);
    const hud = document.getElementById("hud3d");
    if (!o) return;
    if (phase === "end") {
      const x = this.xf3;
      this.xf3 = null;
      if (hud) hud.hidden = true;
      if (!x) return;
      if (x.rotOn) this.rotateTo(id, o.rot, "end");
      if (x.scaleOn) this.resizeTo(id, o.w, o.d, "end");
      return;
    }
    if (o.locked) return;
    if (!this.xf3) {
      this.xf3 = { id, w: o.w, d: o.d, rot: o.rot, rotOn: false, scaleOn: false };
      this.placeWatch([id]);
    }
    const x = this.xf3;
    if (!x.rotOn && Math.abs(da) > 7) x.rotOn = true;
    if (!x.scaleOn && Math.abs(k - 1) > 0.08) x.scaleOn = true;
    const parts: string[] = [];
    if (x.rotOn) {
      // 螢幕上順時針轉＝平面圖順時針
      let deg = x.rot + da;
      const n90 = Math.round(deg / 90) * 90;
      deg = Math.abs(deg - n90) < 7 ? n90 : Math.round(deg / 5) * 5;
      this.rotateTo(id, deg, "move");
      parts.push(`旋轉 ${Math.round(((deg % 360) + 360) % 360)}°`);
    }
    if (x.scaleOn) {
      const g = this.settings.grid || 0.01;
      const w = Math.max(0.05, Math.round((x.w * k) / g) * g);
      const d = Math.max(0.02, Math.round((x.d * k) / g) * g);
      this.resizeTo(id, w, d, "move");
      const f = (m: number) => (this.settings.unit === "cm" ? `${Math.round(m * 100)}` : m.toFixed(2));
      parts.push(`${f(w)} × ${f(d)} ${this.settings.unit}`);
    }
    if (hud) {
      hud.hidden = false;
      hud.textContent = parts.length ? parts.join("・") : "轉動兩指＝旋轉・張開或捏合＝改尺寸";
    }
  }

  commit() {
    if (!this.pending) return;
    if (this.pending !== this.snapshot()) {
      this.undoStack.push(this.pending);
      if (this.undoStack.length > 80) this.undoStack.shift();
      this.redoStack = [];
    }
    this.pending = null;
    this.updateHistoryBtns();
  }

  /** 一次性修改：自動記錄復原點 */
  mutate(fn: () => void, opts: { panel?: boolean } = {}) {
    this.commit();
    this.begin();
    fn();
    this.commit();
    this.changed(opts);
  }

  private restore(snap: string) {
    const d = JSON.parse(snap);
    const i = this.p.schemes.findIndex((x) => x.id === d.sid);
    if (i >= 0) this.p.schemes[i] = d.scheme;
    else this.p.schemes.push(d.scheme);
    this.p.active = d.sid;
    this.p.brand = d.brand;
    this.p.name = d.name;
    if (this.sel && !byId(this.s, this.sel)) this.sel = null;
    this.multi = this.multi.filter((id) => byId(this.s, id));
    if (this.selDecal && !this.s.decals.some((x) => x.id === this.selDecal)) this.selDecal = null;
    this.refreshAll();
    this.scheduleAnalysis();
    this.scheduleSave();
  }

  undo() {
    closePlaceAlert();
    closeMenu();
    this.commit();
    const s = this.undoStack.pop();
    if (!s) return;
    this.redoStack.push(this.snapshot());
    this.restore(s);
  }

  redo() {
    const s = this.redoStack.pop();
    if (!s) return;
    this.undoStack.push(this.snapshot());
    this.restore(s);
  }

  updateHistoryBtns() {
    const u = $<HTMLButtonElement>("#btn-undo");
    const r = $<HTMLButtonElement>("#btn-redo");
    if (u) u.disabled = !this.undoStack.length && !this.pending;
    if (r) r.disabled = !this.redoStack.length;
  }

  // ───────── 儲存

  scheduleSave() {
    this.saveState = "dirty";
    this.renderSaveState();
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.saveNow(), 700);
  }

  async saveNow() {
    clearTimeout(this.saveTimer);
    this.saveState = "saving";
    this.renderSaveState();
    try {
      this.p.updatedAt = new Date().toISOString();
      await putProject(JSON.parse(JSON.stringify(this.p)));
      this.saveState = "saved";
    } catch (e) {
      this.saveState = "error";
      this.toast(`儲存失敗：${(e as Error).message || "瀏覽器拒絕寫入"}。請先匯出 JSON 備份，避免資料遺失。`, "error", 12000);
    }
    this.renderSaveState();
  }

  renderSaveState() {
    const el = $("#save-state");
    if (!el) return;
    el.className = this.saveState;
    el.textContent = { saved: "已自動儲存", saving: "儲存中…", error: "儲存失敗", dirty: "未儲存" }[this.saveState];
  }

  private backupReminder() {
    const last = this.settings.lastBackup ? new Date(this.settings.lastBackup).getTime() : 0;
    if (Date.now() - last > 7 * 86400000)
      setTimeout(() => this.toast("設計資料只存在這台裝置的瀏覽器裡。建議定期到「匯出」下載 JSON 備份。", "info", 7000), 4000);
  }

  // ───────── 分析（空間檢查）

  scheduleAnalysis() {
    clearTimeout(this.anaTimer);
    this.anaTimer = window.setTimeout(() => this.analyzeNow(), 260);
  }

  analyzeNow() {
    this.issues = runChecks(this.s, this.p.mode);
    this.p2.issues = this.issues;
    this.p2.render();
    this.status();
    if (this.panel === "checks" || this.panel === "schemes") this.renderDrawer(true);
  }

  // ───────── 選取

  select(id: string | null, additive = false) {
    this.commit();
    if (additive && id) {
      const base = this.multi.length ? this.multi : this.sel ? [this.sel] : [];
      this.multi = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
      this.sel = this.multi[this.multi.length - 1] ?? null;
      if (this.multi.length <= 1) this.multi = [];
    } else {
      this.sel = id;
      this.multi = [];
    }
    this.selDecal = null;
    this.p2.selected = this.selIds();
    this.p2.render();
    this.s3?.setSelected(this.sel, this.multi, null);
    this.renderPropsPanel();
    this.status();
  }

  selectDecal(id: string | null) {
    this.commit();
    this.selDecal = id;
    this.sel = null;
    this.multi = [];
    this.p2.selected = [];
    this.p2.render();
    this.s3?.setSelected(null, [], id);
    this.renderPropsPanel();
  }

  // ───────── 物件操作

  addObject(type: string, x?: number, z?: number, extra: Partial<SObj> = {}) {
    const s = this.s;
    let px = x;
    let pz = z;
    if (px === undefined || pz === undefined) {
      const b = bbox(polyOf(s));
      const c = this.view === "3d" ? [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2] : this.visibleCenter();
      px = c[0];
      pz = c[1];
      if (s.space.walls && !pointInPoly(px, pz, polyOf(s))) {
        px = (b.minX + b.maxX) / 2;
        pz = (b.minZ + b.maxZ) / 2;
      }
      // 選取了平台時，桌上型設備直接放上去
      const selO = this.sel ? byId(s, this.sel) : undefined;
      if (selO && isPlatform(selO) && spec(type).mount === "top") {
        px = selO.x;
        pz = selO.z;
      }
      // 攤車細節步驟：檯面設備一律放到攤車上，從左到右排，不疊在一起
      const pf = this.step === "deck" && spec(type).mount === "top" ? this.platformObj() : undefined;
      if (pf) {
        const r = (pf.rot * Math.PI) / 180;
        const cos = Math.cos(r);
        const sin = Math.sin(r);
        // 檯面上已有設備在攤車座標系的範圍（只看寬度方向）
        const kids = s.objects
          .filter((k) => k.parentId === pf.id)
          .map((k) => {
            const lx = (k.x - pf.x) * cos + (k.z - pf.z) * sin;
            const hw = (Math.abs(((k.rot - pf.rot) % 180) / 90) % 2 === 1 ? k.d : k.w) / 2;
            return [lx - hw, lx + hw] as const;
          });
        const sw = spec(type).w;
        let off = 0;
        let found = false;
        for (let x = -pf.w / 2 + sw / 2 + 0.02; x <= pf.w / 2 - sw / 2 - 0.02 + 1e-6; x += 0.02) {
          if (kids.every(([a, b]) => x + sw / 2 + 0.01 <= a || x - sw / 2 - 0.01 >= b)) {
            off = x;
            found = true;
            break;
          }
        }
        if (!found) this.toast("檯面上已經沒有空位，先放在中間，請再調整或換小一點的設備。", "warn", 4000);
        px = pf.x + cos * off;
        pz = pf.z + sin * off;
      }
    }
    const o = makeObj(type, round(px, 3), round(pz, 3), extra);
    if (spec(type).mount === "top" && !extra.color) o.color = spec(type).color;
    this.commit();
    this.placeWatch([o.id]);
    this.mutate(() => {
      s.objects.push(o);
      settle(s, o);
    });
    this.select(o.id);
    if (isMobile() && this.step !== "deck") this.closeDrawer();
    if (this.step === "deck") this.renderDrawer();
    this.toast(`已加入「${o.name}」`, "ok", 1600);
    this.placeReport([o.id]);
    return o;
  }

  /** 2D 畫面中「沒有被浮動面板蓋住」的區域中心（平板上設備面板浮在平面圖上） */
  visibleCenter(): [number, number] {
    const pane = $("#pane2d").getBoundingClientRect();
    const dr = $("#drawer");
    let left = pane.left;
    let bottom = pane.bottom;
    if (!dr.hidden) {
      const r = dr.getBoundingClientRect();
      if (r.right > left && r.right < pane.right - 120 && r.height > pane.height * 0.5) left = r.right;
      else if (r.top > pane.top + 120 && r.top < bottom) bottom = r.top;
    }
    if (pane.width < 10) return this.p2.centerWorld();
    return this.p2.toWorld((left + pane.right) / 2, (pane.top + bottom) / 2);
  }

  private dragSnapStart: Map<string, { x: number; z: number }> | null = null;
  private dragAcc = { x: 0, z: 0 };

  moveMany(ids: string[], dx: number, dz: number, phase: "start" | "move" | "end") {
    const s = this.s;
    if (phase === "start") {
      this.placeWatch(ids);
      this.begin();
      this.dragSnapStart = new Map(ids.map((id) => { const o = byId(s, id)!; return [id, { x: o.x, z: o.z }]; }));
      this.dragAcc = { x: 0, z: 0 };
      return;
    }
    if (phase === "end") {
      for (const id of ids) {
        const o = byId(s, id);
        if (o) settle(s, o);
      }
      this.p2.guides = [];
      this.dragSnapStart = null;
      this.commit();
      this.changed();
      this.placeReport(ids);
      return;
    }
    if (!this.dragSnapStart) return;
    // 累積原始位移，再吸附（避免小步誤差）
    const lead = byId(s, ids[0]);
    if (!lead) return;
    const st = this.dragSnapStart.get(lead.id)!;
    const acc = this.dragAcc;
    acc.x += dx;
    acc.z += dz;
    const tx = st.x + acc.x;
    const tz = st.z + acc.z;
    const sn = snapPosition(s, lead, tx, tz, { grid: this.snap.grid ? this.settings.grid : 0, wall: this.snap.wall, align: this.snap.align && ids.length === 1 });
    const ddx = sn.x - lead.x;
    const ddz = sn.z - lead.z;
    const moved: string[] = [];
    const top = ids.filter((id) => !ids.includes(byId(s, id)?.parentId ?? ""));
    for (const id of top) {
      const o = byId(s, id);
      if (!o) continue;
      moveObj(s, o, o.x + ddx, o.z + ddz);
      moved.push(id, ...descendants(s, id).map((d) => d.id));
    }
    this.p2.guides = sn.guides;
    this.changed({ light: moved });
  }

  private drag3d(id: string, x: number, z: number, phase: "move" | "end") {
    const s = this.s;
    const o = byId(s, id);
    if (!o) return;
    if (phase === "end") {
      const ids = this.multi.length ? this.multi : [id];
      for (const i of ids) {
        const oo = byId(s, i);
        if (oo) settle(s, oo);
      }
      this.p2.guides = [];
      this.commit();
      this.changed();
      this.placeReport(ids);
      return;
    }
    this.placeWatch(this.multi.length && this.multi.includes(id) ? this.multi : [id]);
    this.begin();
    const sn = snapPosition(s, o, x, z, { grid: this.snap.grid ? this.settings.grid : 0, wall: this.snap.wall, align: this.snap.align });
    const dx = sn.x - o.x;
    const dz = sn.z - o.z;
    const ids = this.multi.length && this.multi.includes(id) ? this.multi : [id];
    const moved: string[] = [];
    for (const i of ids.filter((i) => !ids.includes(byId(s, i)?.parentId ?? ""))) {
      const oo = byId(s, i);
      if (!oo || oo.locked) continue;
      moveObj(s, oo, oo.x + dx, oo.z + dz);
      moved.push(i, ...descendants(s, i).map((d) => d.id));
    }
    // 拖曳中的桌上型設備：即時貼到平台高度
    if (mountOf(o) === "top") {
      settle(s, o);
      moved.push(o.id);
    }
    this.p2.guides = sn.guides;
    this.changed({ light: moved });
  }

  rotateTo(id: string, deg: number, phase: "move" | "end") {
    const o = byId(this.s, id);
    if (!o) return;
    if (phase === "end") {
      settle(this.s, o);
      this.commit();
      this.changed();
      this.placeReport([id]);
      return;
    }
    this.placeWatch([id]);
    this.begin();
    rotateObj(this.s, o, normRot(deg));
    this.changed({ light: [o.id, ...descendants(this.s, o.id).map((d) => d.id)] });
    this.s3?.rebuild();
  }

  resizeTo(id: string, w: number, d: number, phase: "move" | "end") {
    const o = byId(this.s, id);
    if (!o) return;
    if (phase === "end") {
      this.commit();
      this.changed();
      this.placeReport([id]);
      return;
    }
    this.placeWatch([id]);
    this.begin();
    o.w = round(w, 3);
    o.d = round(d, 3);
    this.p2.render();
    this.s3?.rebuild();
    this.updatePropsFields();
  }

  rotateBy(deg: number) {
    const ids = this.selIds();
    if (!ids.length) return;
    this.commit();
    this.placeWatch(ids);
    this.mutate(() => {
      for (const id of ids) {
        const o = byId(this.s, id);
        if (!o || o.locked || ids.includes(o.parentId ?? "")) continue;
        rotateObj(this.s, o, o.rot + deg);
        if (["wall", "facade", "opening"].includes(mountOf(o))) settle(this.s, o);
      }
    });
    this.placeReport(ids);
  }

  duplicate() {
    const ids = this.selIds();
    if (!ids.length) return;
    const out: string[] = [];
    this.mutate(() => {
      for (const id of ids) {
        const o = byId(this.s, id);
        if (!o || ids.includes(o.parentId ?? "")) continue;
        const c = duplicateObj(this.s, o);
        settle(this.s, c);
        out.push(c.id);
      }
    });
    if (out.length === 1) this.select(out[0]);
    else {
      this.multi = out;
      this.sel = out[0] ?? null;
      this.refreshAll();
    }
  }

  remove() {
    const ids = this.selIds();
    if (this.selDecal) return this.removeDecal(this.selDecal);
    if (!ids.length) return;
    const names = ids.map((id) => byId(this.s, id)?.name).filter(Boolean);
    this.mutate(() => {
      for (const id of ids) removeObj(this.s, id);
    });
    this.sel = null;
    this.multi = [];
    this.refreshAll();
    this.toast(`已刪除「${names.slice(0, 3).join("、")}${names.length > 3 ? "…" : ""}」，可按復原找回`, "info", 3000);
  }

  setObj(id: string, fn: (o: SObj) => void, live = false) {
    const o = byId(this.s, id);
    if (!o) return;
    if (!live) this.commit();
    this.begin();
    fn(o);
    if (!live) this.commit();
    this.changed({ light: undefined });
  }

  // ───────── 貼圖

  addDecal(d: Omit<Decal, "id">) {
    const nd: Decal = { ...d, id: uid("d") };
    this.mutate(() => this.s.decals.push(nd));
    this.selectDecal(nd.id);
    return nd;
  }

  removeDecal(id: string) {
    this.mutate(() => {
      this.s.decals = this.s.decals.filter((d) => d.id !== id);
    });
    this.selectDecal(null);
  }

  private dragDecal(id: string, u: number, v: number, phase: "move" | "end") {
    const d = this.s.decals.find((x) => x.id === id);
    if (!d) return;
    if (phase === "end") {
      this.commit();
      this.changed();
      return;
    }
    this.begin();
    d.u = round(u, 3);
    d.v = round(v, 3);
    this.s3?.rebuild();
    this.updatePropsFields();
  }

  /** 點 3D 表面放貼圖 */
  pickingImage: { imageId: string; name: string; aspect: number } | null = null;

  startPick(imageId: string, name: string, aspect: number) {
    if (!this.s3) return this.toast("需要 3D 畫面才能點選表面。", "warn");
    this.pickingImage = { imageId, name, aspect };
    this.s3.pickMode = "decal";
    if (this.view === "2d") {
      this.view = isMobile() ? "3d" : "split";
      this.applyView();
    }
    const h = $("#pick-hint");
    h.hidden = false;
    h.innerHTML = `${icon("target", 18)} 在 3D 畫面點一下要貼「${esc(name)}」的位置（招牌、牆面、櫃台、攤車…）<button data-act="cancel-pick">取消</button>`;
    if (isMobile()) this.closeDrawer();
  }

  private onPickSurface(h: { targetId: string; face: any; u: number; v: number } | null) {
    const pi = this.pickingImage;
    if (!pi) return;
    if (!h) return this.toast("沒有點到物件或牆面，請再點一次。", "warn", 2000);
    this.cancelPick();
    const o = byId(this.s, h.targetId);
    const fw = o ? (h.face === "left" || h.face === "right" ? o.d : o.w) : 1.2;
    const fh = o ? (h.face === "top" ? o.d : o.h) : this.s.space.h;
    const w = round(Math.min(fw * 0.6, fh * 0.6 * pi.aspect, 1.2), 2);
    this.addDecal({ targetId: h.targetId, face: h.face, u: h.u, v: h.v, w: Math.max(0.08, w), aspect: pi.aspect, rot: 0, opacity: 1, imageId: pi.imageId, name: pi.name, keep: true });
    this.toast("已貼上。可以直接在 3D 拖曳調整位置，或在右側面板調整大小、旋轉、透明度。", "ok", 4000);
  }

  cancelPick() {
    this.pickingImage = null;
    if (this.s3) this.s3.pickMode = null;
    $("#pick-hint").hidden = true;
  }

  // ───────── 面板

  openPanel(k: PanelKey | null) {
    // 打開任何面板時先離開「正面設計」，面板才不會被蓋住
    if (k && studio.open) {
      studio.hide();
      this.updateStudioBtn();
    }
    this.panel = this.panel === k ? null : k;
    for (const b of document.querySelectorAll<HTMLElement>(".rail-btn")) b.classList.toggle("on", b.dataset.panel === this.panel);
    this.renderDrawer();
  }

  /** 這個步驟可用的面板 */
  railKeys(): PanelKey[] {
    const st = this.step === "export" ? "3d" : this.step;
    const tr = trackOf(this.p.mode);
    return PANELS.filter((x) => x.rail && x[tr].includes(st)).map((x) => x.key);
  }

  /** 攤車細節：2D 放大到攤車（或市集桌、行動餐車） */
  platformObj() {
    return this.s.objects.find((o) => o.type === "cart") ?? this.s.objects.find((o) => o.type === "foodtruck") ?? this.s.objects.find((o) => o.type === "booth-table") ?? this.s.objects.find((o) => isPlatform(o));
  }
  focusPlatform() {
    const c = this.platformObj();
    if (!c) return;
    // 等面板滑入動畫結束再量被蓋住的範圍
    setTimeout(() => {
      if (this.step !== "deck") return;
      const pane = $("#pane2d").getBoundingClientRect();
      const dr = document.querySelector<HTMLElement>("#drawer");
      const d = dr && !dr.hidden && getComputedStyle(dr).display !== "none" ? dr.getBoundingClientRect() : null;
      const cover: { left?: number; bottom?: number } = {};
      if (d && d.width && d.height) {
        // 手機：底部面板（和畫面一樣寬）；平板：浮在左側的面板
        if (d.width > pane.width * 0.85) cover.bottom = Math.max(0, pane.bottom - d.top);
        else if (d.height > pane.height * 0.6 && d.left <= pane.left + 40) cover.left = Math.max(0, d.right - pane.left);
      }
      this.p2.focusOn(c.id, 0.8, cover);
    }, 380);
  }

  /** 切換步驟（測試與快捷鍵用） */
  go(k: StepKey) {
    goStep(this, k);
  }

  /** 到下一個步驟 */
  nextStep() {
    goStep(this, nextStepOf(this.p.mode, this.step));
  }

  setRail() {
    const keys = this.railKeys();
    $("#rail").innerHTML =
      keys
        .map((k) => PANELS.find((x) => x.key === k)!)
        .map((x) => `<button class="rail-btn ${this.panel === x.key ? "on" : ""}" data-panel="${x.key}" style="--pc:${x.color}" title="${panelName(x.key, this.p.mode)}"><i class="rtile">${icon(x.icon, 20)}</i><span>${panelName(x.key, this.p.mode)}</span></button>`)
        .join("") + `<div class="rail-sep"></div><button class="rail-btn ${this.panel === "schemes" ? "on" : ""}" data-panel="schemes" style="--pc:#607080" title="方案"><i class="rtile">${icon("schemes", 20)}</i><span>方案</span></button>`;
  }

  closeDrawer() {
    this.panel = null;
    for (const b of document.querySelectorAll<HTMLElement>(".rail-btn")) b.classList.remove("on");
    this.renderDrawer();
  }

  renderDrawer(soft = false) {
    const d = $("#drawer");
    if (!this.panel) {
      d.hidden = true;
      document.body.classList.remove("drawer-open");
      return;
    }
    // 輸入中不重畫，避免游標跳走
    if (soft && d.contains(document.activeElement) && (document.activeElement as HTMLElement).matches("input:not([type=checkbox]):not([type=color]):not([type=range]),textarea")) {
      renderPanel(this, this.panel, true);
      return;
    }
    d.hidden = false;
    document.body.classList.add("drawer-open");
    const scroll = d.querySelector(".dbody")?.scrollTop ?? 0;
    const k = this.panel;
    this.keepFocus(d, () => {
      d.innerHTML = renderPanel(this, k);
      const body = d.querySelector(".dbody");
      if (body) body.scrollTop = scroll;
      bindPanel(this, d);
    });
  }

  renderPropsPanel() {
    const el = $("#props");
    const has = !!(this.sel || this.multi.length || this.selDecal) && this.editMode;
    el.hidden = !has;
    document.body.classList.toggle("props-open", has);
    if (!has) {
      el.classList.remove("full");
      return;
    }
    if (el.contains(document.activeElement) && (document.activeElement as HTMLElement).matches("input,textarea") && el.dataset.for === (this.sel ?? this.selDecal ?? "")) {
      this.updatePropsFields();
      return;
    }
    const same = el.dataset.for === (this.sel ?? this.selDecal ?? "");
    el.dataset.for = this.sel ?? this.selDecal ?? "";
    const scroll = el.querySelector(".pbody")?.scrollTop ?? 0;
    const draw = () => {
      el.innerHTML = renderProps(this);
      const b = el.querySelector(".pbody");
      if (b && same) b.scrollTop = scroll;
      bindPanel(this, el);
    };
    if (same) this.keepFocus(el, draw);
    else draw();
  }

  /** 只更新數值欄位（拖曳中） */
  updatePropsFields() {
    const el = $("#props");
    if (el.hidden) return;
    const o = this.sel ? byId(this.s, this.sel) : undefined;
    const d = this.selDecal ? this.s.decals.find((x) => x.id === this.selDecal) : undefined;
    for (const inp of el.querySelectorAll<HTMLInputElement>("[data-in]")) {
      if (inp === document.activeElement) continue;
      const k = inp.dataset.in!;
      const u = this.settings.unit;
      const conv = (m: number) => (u === "cm" ? String(Math.round(m * 1000) / 10) : String(round(m, 3)));
      if (o && k.startsWith("o.")) {
        const f = k.slice(2);
        if (["x", "z", "w", "d", "h", "y"].includes(f)) inp.value = conv((o as any)[f]);
        if (f === "rot") inp.value = String(Math.round(o.rot));
      }
      if (inp.type === "color") {
        const c = inp.parentElement?.querySelector("code");
        if (c) c.textContent = inp.value;
      }
      if (inp.type === "range") {
        const out = inp.parentElement?.querySelector("output");
        if (out) out.textContent = inp.value + (out.textContent?.replace(/^[-\d.]+/, "") ?? "");
      }
      if (d && k.startsWith("d.")) {
        const f = k.slice(2) as keyof Decal;
        if (["u", "v", "opacity"].includes(f)) inp.value = String(Math.round((d[f] as number) * 100));
        if (f === "w") inp.value = conv(d.w);
        if (f === "rot") inp.value = String(Math.round(d.rot));
      }
    }
  }

  // ───────── 攝影機列、狀態列

  /** 3D 畫面上的「正面設計」按鈕（外觀步驟、工作室關著時） */
  updateStudioBtn() {
    const b = document.getElementById("fs-reopen");
    if (!b) return;
    b.hidden = this.step !== "facade" || studio.open || !studioAvailable(this);
    b.innerHTML = `${icon("store", 18)}<span>正面設計・換素材</span>`;
  }

  renderCamBar() {
    const el = $("#cam-bar");
    if (!el || !this.s3) return;
    const v = this.s3.preset;
    const btn = (k: CamPreset, label: string, ic: string) => `<button data-act="cam" data-k="${k}" class="${v === k ? "on" : ""}" title="${label}">${icon(ic, 16)}<span>${label}</span></button>`;
    el.innerHTML = `<div class="cam-row">${btn("iso", "鳥瞰", "cube")}${btn("top", "正上方", "plan")}${btn("front", "店面正面", "store")}${btn("left", "左側", "chevl")}${btn("right", "右側", "chevr")}${btn("customer", "顧客進門", "eye")}${btn("staff", "員工視角", "chair")}${btn("walk", "走動", "walk")}${btn("orbit", "環繞", "orbit")}</div>
    <div class="cam-row small"><button data-act="night" class="${this.s3.night ? "on" : ""}" title="日間／夜間">${icon(this.s3.night ? "moon" : "sun", 16)}<span>${this.s3.night ? "夜間" : "日間"}</span></button><button data-act="rstyle" title="切換渲染風格">${icon("sparkle", 16)}<span>${this.s3.style === "mini" ? "微縮模型" : "實景預覽"}</span></button><button data-act="cam" data-k="iso" title="回到預設視角">${icon("home", 16)}</button><button data-act="full" title="全螢幕">${icon("full", 16)}</button></div>`;
    $("#walkpad").hidden = v !== "walk";
  }

  status() {
    const el = $("#status");
    if (!el || !this.p) return;
    const s = this.s;
    const errs = this.issues.filter((i) => i.level === "error").length;
    const warns = this.issues.filter((i) => i.level === "warn").length;
    const o = this.sel ? byId(s, this.sel) : undefined;
    const u = this.settings.unit;
    const f = (m: number) => (u === "cm" ? `${Math.round(m * 100)}` : m.toFixed(2));
    const zoom = this.view === "3d" && this.s3 ? Math.round(this.s3.zoomLevel() * 100) : this.p2.zoomPct();
    const lv = errs ? "error" : warns ? "warn" : "ok";
    el.innerHTML = `
      <span class="st-zoom" title="縮放比例">${icon("search", 14)} ${zoom}%</span>
      <span class="st-size">${o ? `${esc(o.name)}：${f(o.w)}×${f(o.d)}×${f(o.h)} ${u}` : `空間 ${f(s.space.w)}×${f(s.space.d)} ${u}・高 ${f(s.space.h)}`}</span>
      <button class="st-warn ${lv}" data-act="panel" data-k="checks">${icon(lv === "ok" ? "ok" : "check", 14)} ${lv === "ok" ? "沒有警示" : `${errs ? `${errs} 個錯誤` : ""}${errs && warns ? "、" : ""}${warns ? `${warns} 個提醒` : ""}`}</button>
      <span class="st-sp"></span>
      <label class="st-grid"><input type="checkbox" data-act="grid-toggle" ${this.p2.opts.showGrid ? "checked" : ""}> 格線</label>
      <select data-act="grid-size" title="格線間距">${[0.05, 0.1, 0.25, 0.5].map((g) => `<option value="${g}" ${this.settings.grid === g ? "selected" : ""}>${g * 100}cm</option>`).join("")}</select>
      <span class="st-views">${(["iso", "top", "front", "customer"] as CamPreset[]).map((k) => `<button data-act="cam" data-k="${k}">${{ iso: "鳥瞰", top: "上方", front: "正面", customer: "進門" }[k as "iso"]}</button>`).join("")}</span>`;
  }

  toast(msg: string, kind: "ok" | "info" | "warn" | "error" = "info", ms = 3000) {
    const box = $("#toasts");
    const t = document.createElement("div");
    t.className = `toast ${kind}`;
    t.innerHTML = `<span>${esc(msg)}</span><button aria-label="關閉">${icon("x", 14)}</button>`;
    t.querySelector("button")!.onclick = () => t.remove();
    box.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  modal(html: string, onBind?: (el: HTMLElement) => void) {
    const m = $("#modal");
    m.hidden = false;
    m.innerHTML = `<div class="mbox">${html}</div>`;
    m.onclick = (e) => {
      if (e.target === m) this.closeModal();
    };
    bindPanel(this, m);
    onBind?.(m);
  }

  closeModal() {
    const m = $("#modal");
    m.hidden = true;
    m.innerHTML = "";
  }

  // ───────── 全域事件

  private bindGlobal() {
    bindPanel(this, $("#app"));
    window.addEventListener("keydown", (e) => {
      const t = e.target as HTMLElement;
      const typing = t.closest("input,textarea,select,[contenteditable]");
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { if (!typing) { e.preventDefault(); this.undo(); } return; }
      if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { if (!typing) { e.preventDefault(); this.redo(); } return; }
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); this.saveNow(); return; }
      if (typing) return;
      if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); this.duplicate(); return; }
      if (e.key === "Delete" || e.key === "Backspace") { if (this.selIds().length || this.selDecal) { e.preventDefault(); this.remove(); } return; }
      if (e.key.toLowerCase() === "r" && this.selIds().length) { this.rotateBy(e.shiftKey ? -90 : 90); return; }
      if (e.key === "Escape") { this.cancelPick(); this.select(null); this.closeModal(); return; }
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (arrows[e.key] && this.selIds().length && this.s3?.preset !== "walk") {
        e.preventDefault();
        const st = (e.shiftKey ? 10 : 1) * (this.settings.grid || 0.01);
        const [dx, dz] = arrows[e.key];
        this.mutate(() => {
          for (const id of this.selIds()) {
            const o = byId(this.s, id);
            if (o && !o.locked && !this.selIds().includes(o.parentId ?? "")) {
              moveObj(this.s, o, o.x + dx * st, o.z + dz * st);
              settle(this.s, o);
            }
          }
        });
      }
    });
    // 從設備庫拖曳到 3D
    const p3 = $("#pane3d");
    p3.addEventListener("dragover", (e) => e.preventDefault());
    p3.addEventListener("drop", (e) => {
      e.preventDefault();
      const t = e.dataTransfer?.getData("text/x-equip");
      if (!t || !this.s3) return;
      const pt = this.floorPoint(e.clientX, e.clientY);
      this.addObject(t, pt?.[0], pt?.[1]);
    });
    window.addEventListener("beforeunload", (e) => {
      if (this.saveState === "dirty" || this.saveState === "saving") {
        this.saveNow();
        e.preventDefault();
      }
    });
  }

  floorPoint(cx: number, cy: number): [number, number] | null {
    if (!this.s3) return null;
    const s3 = this.s3 as any;
    const r = s3.renderer.domElement.getBoundingClientRect();
    const THREE = s3.constructor.THREE;
    void THREE;
    const ndc = { x: ((cx - r.left) / r.width) * 2 - 1, y: -((cy - r.top) / r.height) * 2 + 1 };
    s3.ray.setFromCamera(ndc, s3.cam);
    const o = s3.ray.ray.origin;
    const d = s3.ray.ray.direction;
    if (Math.abs(d.y) < 1e-6) return null;
    const t = -o.y / d.y;
    return [round(o.x + d.x * t, 3), round(o.z + d.z * t, 3)];
  }

  async listProjects() {
    try {
      return (await allProjects()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch {
      return [];
    }
  }

  async removeProject(id: string) {
    await deleteProject(id);
    if (id === this.p.id) {
      const rest = await this.listProjects();
      this.open(rest[0] ?? (await this.createDemos())[0]);
    }
  }

  cloneScheme(name: string) {
    const c = clone(this.s);
    c.id = uid("s");
    c.name = name;
    // 物件 id 也換新，方案之間完全獨立
    const map = new Map<string, string>();
    for (const o of c.objects) { const n = uid(); map.set(o.id, n); o.id = n; }
    for (const o of c.objects) if (o.parentId) o.parentId = map.get(o.parentId) ?? null;
    for (const d of c.decals) { d.id = uid("d"); if (map.has(d.targetId)) d.targetId = map.get(d.targetId)!; }
    this.mutate(() => {
      this.p.schemes.push(c);
      this.p.active = c.id;
    }, { panel: true });
    this.sel = null;
    this.refreshAll();
    return c;
  }

  switchScheme(id: string) {
    this.commit();
    this.p.active = id;
    this.sel = null;
    this.multi = [];
    this.selDecal = null;
    this.refreshAll();
    this.analyzeNow();
    this.scheduleSave();
  }

  isZoneObj(o: SObj) {
    return isZone(o.type);
  }
}
