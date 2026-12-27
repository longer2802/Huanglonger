/**
 * 設計步驟依經營方式分開：
 * 店面：① 門面設計 → ② 店內設計（2D）→ 交接 → ③ 3D 模擬 → ④ 匯出
 * 攤車／展場：① 攤車外型 → ② 攤車細節（檯面設備、尺寸）→ ③ 周邊擺設（2D）→ 交接 → ④ 3D 模擬 → ⑤ 匯出
 * 交接時把 2D 平面圖的物件交給 3D：確認高度、看一眼空間檢查，再「組裝」出 3D 模擬圖。
 */
import type { App } from "./app";
import { spec, isZone } from "../core/catalog";
import { mountOf, trackOf } from "../core/model";
import { m2ToPing, polyArea } from "../core/geom";
import { polyOf } from "../core/model";
import { icon } from "./icons";
import { esc } from "./util";
import { isMobile } from "../render/scene3d";
import { closePlaceAlert } from "./assist";
import { openStudio, studio } from "./frontstudio";
import type { Mode } from "../core/types";

export type StepKey = "plan" | "3d" | "facade" | "deck" | "export";

/** 每一步一個顏色：門面／外型（磚橘）、店內／細節（藍）、周邊（青綠）、3D（紫）、匯出（綠） */
const STEP_COLORS = ["#e0643a", "#3b7dd8", "#2f8f8a", "#8a5cc7", "#2a9d8f"];
const STEP_COLORS_SHOP = ["#e0643a", "#3b7dd8", "#8a5cc7", "#2a9d8f"];
export const stepColor = (mode: Mode, i: number) => (trackOf(mode) === "shop" ? STEP_COLORS_SHOP : STEP_COLORS)[i];

export const facadeName = (mode: Mode) => (mode === "arcade" ? "攤車與騎樓" : mode === "cart" ? "攤車外觀" : mode === "booth" ? "攤位外觀" : "店面外觀");

export function stepDefs(mode: Mode): { k: StepKey; n: string; ic: string; tip: string }[] {
  if (trackOf(mode) === "shop")
    return [
      { k: "facade", n: "門面設計", ic: "store", tip: "招牌、遮雨棚、門窗、外帶窗口、戶外等待區" },
      { k: "plan", n: "店內設計", ic: "plan", tip: "機具設備、牆面、天花板、地磚、桌椅、木作、燈光" },
      { k: "3d", n: "3D 模擬", ic: "cube", tip: "產生 3D 模擬圖" },
      { k: "export", n: "匯出", ic: "download", tip: "圖片、PDF 提案書、設備清單" },
    ];
  const booth = mode === "booth";
  return [
    { k: "facade", n: booth ? "攤位外型" : "攤車外型", ic: "store", tip: booth ? "帳篷、桌巾、背板、招牌" : "攤車款式、尺寸、遮棚、招牌" },
    { k: "deck", n: booth ? "桌面陳列" : "攤車細節", ic: "layers", tip: booth ? "桌面上的商品、設備" : "煎台、檯面設備、檯面尺寸" },
    { k: "plan", n: "周邊擺設", ic: "plan", tip: "桌椅、瓦斯桶、水桶、冰桶、旗子" },
    { k: "3d", n: "3D 模擬", ic: "cube", tip: "產生 3D 模擬圖" },
    { k: "export", n: "匯出", ic: "download", tip: "圖片、PDF 提案書、設備清單" },
  ];
}

/** 打開專案時從哪一步開始 */
export const firstStep = (mode: Mode, handoff?: string): StepKey => (handoff ? "3d" : "facade");

/** 下一步 */
export function nextStepOf(mode: Mode, k: StepKey): StepKey {
  const d = stepDefs(mode);
  const i = d.findIndex((x) => x.k === k);
  return d[Math.min(d.length - 1, i + 1)].k;
}

export function renderStepBar(app: App) {
  const el = document.querySelector<HTMLElement>("#steps");
  if (!el) return;
  const done = !!app.p.handoff;
  const defs = stepDefs(app.p.mode);
  const cur = defs.findIndex((d) => d.k === app.step);
  el.innerHTML = defs
    .map((d, i) => {
      const locked = !done && d.k === "export";
      const past = i < cur;
      return `<button class="step ${app.step === d.k ? "on" : ""} ${past ? "past" : ""} ${locked ? "locked" : ""}" style="--sc:${stepColor(app.p.mode, i)}" data-act="step" data-k="${d.k}" title="${locked ? "先完成平面圖並交接到 3D" : `${d.n}：${d.tip}`}"><i>${past ? icon("check2", 13) : i + 1}</i><span>${d.n}</span></button>${i < defs.length - 1 ? `<b class="step-sep ${past ? "past" : ""}"></b>` : ""}`;
    })
    .join("");
  const cta = document.querySelector<HTMLElement>("#handoff-cta");
  if (cta) {
    const k = app.step;
    cta.hidden = !(k === "plan" || k === "deck" || (k === "facade" && !studio.open));
    if (k === "plan") {
      cta.dataset.act = "handoff";
      cta.innerHTML = `${icon("cube", 18)}<span>${done ? "更新 3D 模擬圖" : "完成平面圖・交接到 3D"}</span>${icon("chevr", 16)}`;
    } else {
      const nx = defs[defs.findIndex((d) => d.k === k) + 1];
      cta.dataset.act = "next-step";
      cta.innerHTML = `<span>下一步：${nx ? nx.n : ""}</span>${icon("chevr", 16)}`;
    }
  }
}

/** 切換步驟 */
export function goStep(app: App, k: StepKey) {
  closePlaceAlert();
  if (k !== "facade") studio.hide();
  if (!stepDefs(app.p.mode).some((d) => d.k === k)) k = "plan";
  if ((k === "3d" || k === "export") && !app.p.handoff) return openHandoff(app, k);
  if (app.step !== k && k !== "deck") app.select(null);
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
    // 門面／攤車外型：直接進入「正面設計」（點選替換素材）
    if (openStudio(app)) app.closeDrawer();
    else if (app.panel !== "facade") app.openPanel("facade");
  } else if (k === "deck") {
    // 攤車細節：2D 放大到攤車，檯面設備面板
    app.view = "2d";
    app.applyView();
    app.setRail();
    app.openPanel("deck");
    app.focusPlatform();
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
    app.s3.playBuild(() => app.toast("3D 模擬圖已產生。可以旋轉、縮放、走進去看，或到「匯出」產出圖片與提案書。", "ok", 4500));
  } else app.toast("這台裝置無法顯示 3D，仍可使用 2D 平面圖與匯出。", "warn", 6000);
}
