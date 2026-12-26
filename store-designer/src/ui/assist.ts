/**
 * 操作輔助：
 * - 裝置判斷（手機／平板／電腦、直式／橫式），讓版面套用對應的尺寸
 * - 長按物件的快捷選單
 * - 擺放提醒：放好、移動、旋轉、改尺寸後，出現新的問題就跳出提醒
 * - 手機、平板的底部面板可以上下滑動（像 iPhone 的面板）
 */
import type { App } from "./app";
import { runChecks, placementNotes, type Issue, type Note } from "../core/checks";
import { byId } from "../core/model";
import { icon } from "./icons";
import { esc } from "./util";

// ───────── 裝置

export type Device = "phone" | "tablet" | "desktop";

export function detectDevice(): Device {
  const touch = navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches;
  const short = Math.min(window.innerWidth, window.innerHeight);
  if (touch && short < 600) return "phone";
  // 有觸控、但同時接了滑鼠或觸控板的大螢幕（觸控筆電、iPad 接巧控鍵盤）用電腦版面
  if (touch && !(matchMedia("(any-pointer: fine)").matches && window.innerWidth >= 1280)) return "tablet";
  return "desktop";
}

/** 在 <html> 加上 phone／tablet／desktop、touch、portrait／landscape、compact */
export function applyDeviceClasses(): Device {
  const d = detectDevice();
  const h = document.documentElement;
  const portrait = window.innerHeight >= window.innerWidth;
  h.dataset.device = d;
  h.classList.toggle("touch", navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches);
  h.classList.toggle("portrait", portrait);
  h.classList.toggle("landscape", !portrait);
  // compact＝手機版面（手機，或很窄的視窗）
  h.classList.toggle("compact", d === "phone" || window.innerWidth < 700);
  h.classList.toggle("tablet", d === "tablet" && window.innerWidth >= 700);
  return d;
}

export const isCompact = () => document.documentElement.classList.contains("compact");

// ───────── 快捷選單

export function showMenu(app: App, id: string, cx: number, cy: number) {
  closeMenu();
  const o = byId(app.s, id);
  if (!o) return;
  const m = document.createElement("div");
  m.className = "ctx-menu";
  m.id = "ctx-menu";
  m.setAttribute("role", "menu");
  const item = (k: string, ic: string, label: string, cls = "") => `<button role="menuitem" data-cm="${k}" class="${cls}">${icon(ic, 18)}<span>${label}</span></button>`;
  m.innerHTML = `<div class="cm-title">${esc(o.name)}</div>
    ${item("edit", "pencil", "設定尺寸與外觀")}
    ${item("dup", "copy", "複製")}
    ${item("rot", "rotr", "旋轉 90°")}
    ${item("lock", o.locked ? "unlock" : "lock", o.locked ? "解除鎖定" : "鎖定位置")}
    ${item("del", "trash", "刪除", "danger")}`;
  document.body.appendChild(m);
  if (isCompact()) m.classList.add("sheet");
  else {
    const r = m.getBoundingClientRect();
    m.style.left = `${Math.max(8, Math.min(window.innerWidth - r.width - 8, cx - r.width / 2))}px`;
    m.style.top = `${Math.max(8, Math.min(window.innerHeight - r.height - 8, cy + 12))}px`;
  }
  m.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-cm]");
    if (!b) return;
    closeMenu();
    if (app.sel !== id) app.select(id);
    const k = b.dataset.cm;
    if (k === "edit") app.editObject(id);
    else if (k === "dup") app.duplicate();
    else if (k === "rot") app.rotateBy(90);
    else if (k === "del") app.remove();
    else if (k === "lock") {
      const oo = byId(app.s, id);
      if (oo) app.mutate(() => (oo.locked = !oo.locked));
    }
  });
  // 點選單外面就關閉（等這次觸控結束後才開始監聽）
  setTimeout(() => {
    const off = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest?.("#ctx-menu")) return;
      closeMenu();
      window.removeEventListener("pointerdown", off, true);
    };
    window.addEventListener("pointerdown", off, true);
  }, 50);
}

export function closeMenu() {
  document.getElementById("ctx-menu")?.remove();
}

// ───────── 擺放提醒

const key = (i: Issue) => `${i.title}|${[...i.ids].sort().join(",")}`;

export function issueKeys(app: App) {
  return new Set(runChecks(app.s, app.p.mode).map(key));
}

/**
 * 比較這次操作前後的檢查結果，只列出「這次操作造成、而且跟這些物件有關」的新問題，
 * 加上實際施工可能有落差的提醒（間隙太小、高度未確認）。
 */
export function placementFindings(app: App, ids: string[], before: Set<string> | null) {
  const set = new Set(ids);
  const issues = runChecks(app.s, app.p.mode).filter((i) => i.ids.some((x) => set.has(x)) && !(before?.has(key(i)) ?? false));
  const notes: Note[] = placementNotes(app.s, ids).filter((n) => !(before?.has(`note|${n.title}|${[...n.ids].sort().join(",")}`) ?? false));
  return { issues, notes };
}

export function noteKeys(app: App, ids: string[]) {
  return new Set(placementNotes(app.s, ids).map((n) => `note|${n.title}|${[...n.ids].sort().join(",")}`));
}

export function showPlaceAlert(app: App, issues: Issue[], notes: Note[]) {
  if (!issues.length && !notes.length) return;
  closePlaceAlert();
  const lv = issues.some((i) => i.level === "error") ? "error" : issues.length ? "warn" : "info";
  const el = document.createElement("div");
  el.id = "place-alert";
  el.className = `place-alert ${lv}`;
  el.setAttribute("role", "alertdialog");
  el.setAttribute("aria-label", "擺放提醒");
  const li = (cls: string, t: string, d: string) => `<li class="${cls}"><b>${esc(t)}</b><span>${esc(d)}</span></li>`;
  el.innerHTML = `<div class="pa-head">${icon(lv === "info" ? "ruler" : "check", 18)}<b>${lv === "error" ? "這樣擺可能有錯誤" : lv === "warn" ? "擺放提醒" : "實際尺寸可能有落差"}</b><button class="pa-x" data-pa="close" aria-label="關閉">${icon("x", 16)}</button></div>
    <ul>${issues.slice(0, 4).map((i) => li(i.level, i.title, i.detail)).join("")}${notes.slice(0, 3).map((n) => li("info", n.title, n.detail)).join("")}</ul>
    ${issues.length + notes.length > 7 ? `<p class="pa-more">還有其他提醒，請到「檢查」面板查看。</p>` : ""}
    <p class="pa-note">這可能是擺放錯誤，也可能是實際現場會有落差（設備實際尺寸、牆面不平、管線位置）。平面圖只是規劃示意，請再確認。</p>
    <div class="pa-actions">
      <button class="btn" data-pa="undo">${icon("undo", 16)} 復原這次擺放</button>
      <button class="btn primary" data-pa="close">知道了，保留</button>
    </div>
    <label class="pa-mute"><input type="checkbox" data-pa="mute"> 先不要再跳出（可在「檢查」面板打開）</label>`;
  document.body.appendChild(el);
  // 手機直式：放在畫面上方，不蓋住底部的設定面板與工具列
  if (isCompact() && document.documentElement.classList.contains("portrait")) {
    const top = document.querySelector(".top")?.getBoundingClientRect().bottom ?? 100;
    el.style.top = `${Math.round(top + 8)}px`;
    el.style.bottom = "auto";
  }
  el.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-pa]");
    if (!b) return;
    const k = b.dataset.pa;
    if (k === "undo") {
      closePlaceAlert();
      app.undo();
      app.toast("已復原這次擺放。", "info", 1800);
    } else if (k === "close") closePlaceAlert();
  });
  el.addEventListener("change", (e) => {
    const c = e.target as HTMLInputElement;
    if (c.dataset.pa !== "mute") return;
    app.settings.placeAlert = !c.checked;
    app.persistSettings();
    if (c.checked) {
      closePlaceAlert();
      app.toast("擺放提醒已關閉，可以在「檢查」面板重新打開。", "info", 3000);
    }
  });
}

export function closePlaceAlert() {
  document.getElementById("place-alert")?.remove();
}

// ───────── 可滑動的底部面板（手機、平板直式）

/** 在面板上方往下滑＝收起，往上滑＝展開 */
export function bindSheet(app: App, el: HTMLElement, kind: "drawer" | "props") {
  let start: { y: number; t: number; id: number } | null = null;
  el.addEventListener("pointerdown", (e) => {
    if (!isCompact() && !document.documentElement.classList.contains("portrait")) return;
    const r = el.getBoundingClientRect();
    const t = e.target as HTMLElement;
    // 只有面板最上方（拉桿、標題列）可以拖動，避免和內容捲動衝突
    const grip = e.clientY - r.top < 28 || (!!t.closest(".phead,.dhead") && !t.closest("input,button,select,textarea"));
    if (!grip) return;
    start = { y: e.clientY, t: performance.now(), id: e.pointerId };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* 忽略 */
    }
    el.style.transition = "none";
  });
  el.addEventListener("pointermove", (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dy = e.clientY - start.y;
    el.style.transform = dy > 0 ? `translateY(${dy}px)` : "";
  });
  const end = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    const dy = e.clientY - start.y;
    const v = dy / Math.max(1, performance.now() - start.t);
    start = null;
    el.style.transition = "";
    el.style.transform = "";
    if (dy > 70 || v > 0.6) {
      if (kind === "drawer") app.closeDrawer();
      else if (el.classList.contains("full")) el.classList.remove("full");
      else app.select(null);
    } else if (dy < -30 || v < -0.4) {
      if (kind === "props") el.classList.add("full");
    } else if (Math.abs(dy) < 6 && kind === "props" && e.clientY - el.getBoundingClientRect().top < 28) {
      el.classList.toggle("full");
    }
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
}
