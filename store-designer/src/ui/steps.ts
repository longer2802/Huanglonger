/**
 * 設計步驟：① 平面配置（2D）→ 交接 → ② 3D 模擬 → ③ 外觀設計 → ④ 匯出。
 * 交接時把 2D 平面圖的物件交給 3D：確認高度、看一眼空間檢查，再「組裝」出 3D 模擬圖。
 */
import type { App } from "./app";
import { spec, isZone } from "../core/catalog";
import { mountOf } from "../core/model";
import { m2ToPing, polyArea } from "../core/geom";
import { polyOf } from "../core/model";
import { icon } from "./icons";
import { esc } from "./util";
import { isMobile } from "../render/scene3d";
import { closePlaceAlert } from "./assist";
import { openStudio, studio } from "./frontstudio";
import type { Mode } from "../core/types";

export type StepKey = "plan" | "3d" | "facade" | "export";

export const facadeName = (mode: Mode) => (mode === "arcade" ? "攤車與騎樓" : mode === "cart" ? "攤車外觀" : mode === "booth" ? "攤位外觀" : "店面外觀");

export function stepDefs(mode: Mode): { k: StepKey; n: string; ic: string }[] {
  return [
    { k: "plan", n: "平面配置", ic: "plan" },
    { k: "3d", n: "3D 模擬", ic: "cube" },
    { k: "facade", n: facadeName(mode), ic: "store" },
    { k: "export", n: "匯出", ic: "download" },
  ];
}

export function renderStepBar(app: App) {
  const el = document.querySelector<HTMLElement>("#steps");
  if (!el) return;
  const done = !!app.p.handoff;
  el.innerHTML = stepDefs(app.p.mode)
    .map((d, i) => {
      const locked = !done && (d.k === "facade" || d.k === "export");
      return `<button class="step ${app.step === d.k ? "on" : ""} ${locked ? "locked" : ""}" data-act="step" data-k="${d.k}" title="${locked ? "先完成平面圖並交接到 3D" : d.n}"><i>${i + 1}</i><span>${d.n}</span></button>${i < 3 ? `<b class="step-sep">${icon("chevr", 14)}</b>` : ""}`;
    })
    .join("");
  const cta = document.querySelector<HTMLElement>("#handoff-cta");
  if (cta) {
    cta.hidden = app.step !== "plan";
    cta.innerHTML = `${icon("cube", 18)}<span>${done ? "更新 3D 模擬圖" : "完成平面圖・交接到 3D"}</span>${icon("chevr", 16)}`;
  }
}

/** 切換步驟 */
export function goStep(app: App, k: StepKey) {
  closePlaceAlert();
  if (k !== "facade") studio.hide();
  if ((k === "3d" || k === "facade" || k === "export") && !app.p.handoff) return openHandoff(app, k);
  app.step = k;
  const desk = !isMobile();
  if (k === "plan") {
    app.view = "2d";
    app.applyView();
    app.setRail();
    if (desk && (!app.panel || !app.railKeys().includes(app.panel))) app.openPanel("equip");
    else if (app.panel && !app.railKeys().includes(app.panel)) app.closeDrawer();
  } else if (k === "3d") {
    app.view = app.webgl ? "3d" : "2d";
    app.applyView();
    app.setRail();
    if (app.panel && !app.railKeys().includes(app.panel)) app.closeDrawer();
    app.s3?.setPreset("iso");
    app.renderCamBar();
  } else if (k === "facade") {
    app.view = app.webgl ? "3d" : "2d";
    app.applyView();
    app.setRail();
    app.s3?.setPreset("front");
    app.renderCamBar();
    // 室內店面：外觀步驟直接進入「正面設計」（點選替換素材），完成後再看 3D
    if (openStudio(app)) app.closeDrawer();
    else if (app.panel !== "facade") app.openPanel("facade");
  } else {
    app.setRail();
    if (app.panel !== "export") app.openPanel("export");
  }
  renderStepBar(app);
  app.updateStudioBtn();
}

/** 交接清單：2D 只有長寬，交接時確認高度與離地高度，並列出空間檢查結果 */
export function openHandoff(app: App, then: StepKey = "3d") {
  app.analyzeNow();
  const s = app.s;
  const objs = s.objects.filter((o) => !isZone(o.type) && !o.hidden);
  const area = polyArea(polyOf(s));
  const errs = app.issues.filter((i) => i.level === "error");
  const warns = app.issues.filter((i) => i.level === "warn");
  const cm = (m: number) => Math.round(m * 100);
  const groups = new Map<string, typeof objs>();
  for (const o of objs) {
    const c = o.parentId ? "放在檯面上" : spec(o.type).cat;
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c)!.push(o);
  }
  const needs = objs.filter((o) => o.needsCheck).length;
  const row = (o: (typeof objs)[number]) => {
    const m = mountOf(o);
    const hung = m === "wall" || m === "facade" || m === "ceiling" || m === "opening";
    return `<tr class="${o.needsCheck ? "need" : ""}"><td>${esc(o.name)}${o.needsCheck ? ` <em class="tbd">待確認</em>` : ""}</td><td>${cm(o.w)}×${cm(o.d)}</td>
      <td><div class="inp"><input type="number" min="1" data-in="ho.${o.id}.h" value="${cm(o.h)}"><em>公分</em></div></td>
      <td>${hung ? `<div class="inp"><input type="number" min="0" data-in="ho.${o.id}.y" value="${cm(o.y)}"><em>公分</em></div>` : o.parentId ? `<small>檯面 ${cm(o.y)}</small>` : `<small>地面</small>`}</td></tr>`;
  };
  const mode = app.p.mode;
  const spaceTxt =
    mode === "interior" || mode === "arcade"
      ? `${s.space.w}×${s.space.d} 公尺・高 ${s.space.h} 公尺（約 ${m2ToPing(area).toFixed(2)} 坪）`
      : `${s.space.w}×${s.space.d} 公尺場地`;
  app.modal(
    `<div class="mhead"><h2>交接到 3D 模擬</h2><button class="x" data-act="close-modal">${icon("x", 18)}</button></div>
    <div class="mbody handoff">
      <div class="ho-sum">
        <div><span>空間</span><b>${spaceTxt}</b></div>
        <div><span>物件</span><b>${objs.length} 件</b></div>
        <div><span>空間檢查</span><b class="${errs.length ? "err" : warns.length ? "warn" : "ok"}">${errs.length ? `${errs.length} 個錯誤` : ""}${errs.length && warns.length ? "、" : ""}${warns.length ? `${warns.length} 個提醒` : ""}${!errs.length && !warns.length ? "沒有問題" : ""}</b></div>
      </div>
      ${errs.length ? `<div class="missing">${icon("check", 14)}<span>${errs.slice(0, 4).map((e) => esc(e.detail)).join("<br>")}${errs.length > 4 ? `<br>…還有 ${errs.length - 4} 個` : ""}<br>可以先產生 3D 看看，之後再回到平面圖修改。</span></div>` : ""}
      <p class="note">2D 平面圖只有長和寬。請確認每件物件的<b>高度</b>，掛牆、招牌、吊燈另外確認<b>離地高度</b>；預設值是常見尺寸，可以直接使用。${needs ? `<br><b>${needs}</b> 件物件從舊版平面圖轉入，高度是預設值，標示「待確認」。` : ""}</p>
      <div class="ho-table"><table class="cmp"><thead><tr><th>物件</th><th>寬×深（公分）</th><th>高度</th><th>離地</th></tr></thead><tbody>
      ${[...groups.entries()].map(([c, list]) => `<tr class="grp-h"><td colspan="4">${esc(c)}（${list.length}）</td></tr>${list.map(row).join("")}`).join("")}
      </tbody></table></div>
    </div>
    <div class="mfoot"><button class="btn" data-act="close-modal">回到平面圖</button><button class="btn primary" data-act="handoff-go" data-k="${then}">${icon("cube", 16)} 產生 3D 模擬圖</button></div>`,
  );
}

/** 確認交接：標記已交接、切到 3D，物件依序「組裝」出來 */
export function confirmHandoff(app: App, then: StepKey = "3d") {
  app.closeModal();
  app.mutate(() => {
    app.p.handoff = new Date().toISOString();
    for (const o of app.s.objects) o.needsCheck = false;
  });
  app.step = "3d";
  goStep(app, then);
  if (app.s3) {
    app.s3.setPreset("iso", false);
    app.s3.playBuild(() => app.toast("3D 模擬圖已產生。可以旋轉、縮放，或到下一步設計外觀。", "ok", 4500));
  } else app.toast("這台裝置無法顯示 3D，仍可使用 2D 平面圖與匯出。", "warn", 6000);
}
