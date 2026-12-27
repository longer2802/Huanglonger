/**
 * 首頁：進入設計前先選經營方式。
 * 店面經營 → 門面設計 → 店內設計 → 3D 模擬 → 匯出
 * 攤車／展場經營 → 攤車外型 → 攤車細節 → 周邊擺設 → 3D 模擬 → 匯出
 * 選好之後只列出這一類的專案、示範與新增選項，介面不混在一起。
 */
import type { App } from "./app";
import type { Mode, Project } from "../core/types";
import { trackOf, MODE_NAMES, type Track } from "../core/model";
import { saveSettings } from "../core/store";
import { icon, art } from "./icons";
import { esc } from "./util";
import { openNewProjectFor } from "./panels";

let el: HTMLElement | null = null;
let track: Track | null = null;

const STALL_MODES: [Mode, string, string, string][] = [
  ["arcade", "騎樓攤車", "arcade", "攤車擺在店門口騎樓，搭配桌椅、瓦斯、水桶"],
  ["cart", "夜市／行動攤車", "cart", "夜市、路邊、行動餐車，露天擺設"],
  ["booth", "市集／展場攤位", "booth", "帳篷、展示桌、背板，市集或展場規劃"],
];
const MODE_ART: Record<Mode, string> = { interior: "shop", arcade: "arcade", cart: "cart", booth: "booth" };

const fmt = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export const homeOpen = () => !!el && !el.hidden;

export function hideHome() {
  if (el) el.hidden = true;
  document.body.classList.remove("home-on");
}

export async function showHome(app: App, t: Track | null = null) {
  track = t;
  if (!el) {
    el = document.createElement("div");
    el.id = "home";
    el.className = "home";
    el.addEventListener("click", (e) => void onClick(app, e));
    (document.getElementById("app") ?? document.body).appendChild(el);
  }
  el.hidden = false;
  document.body.classList.add("home-on");
  el.innerHTML = track ? await trackScreen(app, track) : chooser(app);
  el.scrollTop = 0;
}

function chooser(app: App) {
  const last = app.p;
  const lastT = trackOf(last.mode);
  return `<div class="home-in">
    <div class="home-brand"><i class="brand-mark big">${icon("store", 24)}</i><div><b>我的店面設計師</b><small>創業營運模擬器 2.0・免登入、資料只存在這台裝置</small></div></div>
    <h1>你是哪一種經營方式？</h1>
    <p class="home-sub">選好之後只會出現這一類需要的步驟和元件，比較不會眼花。之後隨時可以回到這裡切換。</p>
    <div class="track-cards">
      <button class="track-card shop" data-home="track" data-k="shop">
        <span class="tc-art">${art("shop", 92)}</span>
        <b>店面經營</b>
        <small>有自己的店面：早餐店、咖啡廳、飲料店、小吃店、零售…</small>
        <ol class="tc-steps"><li style="--sc:#e0643a"><i>1</i>門面設計：招牌、遮雨棚、門窗、外帶窗口、戶外等待區</li><li style="--sc:#3b7dd8"><i>2</i>店內設計：機具設備、牆面、天花板、地磚、桌椅、木作、燈光</li><li style="--sc:#8a5cc7"><i>3</i>3D 模擬・匯出提案</li></ol><em class="tc-go">開始設計店面 ${icon("chevr", 16)}</em>
      </button>
      <button class="track-card stall" data-home="track" data-k="stall">
        <span class="tc-art">${art("stall", 92)}</span>
        <b>攤車／展場經營</b>
        <small>騎樓攤車、夜市攤車、市集或展場攤位，露天擺設</small>
        <ol class="tc-steps"><li style="--sc:#e0643a"><i>1</i>攤車外型：款式、尺寸、遮棚、招牌</li><li style="--sc:#3b7dd8"><i>2</i>攤車細節：煎台、檯面設備、檯面尺寸</li><li style="--sc:#2f8f8a"><i>3</i>周邊擺設：桌椅、瓦斯桶、水桶、冰桶…</li><li style="--sc:#8a5cc7"><i>4</i>3D 模擬・匯出提案</li></ol><em class="tc-go">開始設計攤車 ${icon("chevr", 16)}</em>
      </button>
    </div>
    <button class="home-continue" data-home="continue">${art(MODE_ART[last.mode], 44)}<span><em>繼續上次的設計</em><b>${esc(last.name)}</b><small>${lastT === "shop" ? "店面經營" : "攤車／展場經營"}・${esc(MODE_NAMES[last.mode])}</small></span>${icon("chevr", 18)}</button>
  </div>`;
}

async function trackScreen(app: App, t: Track) {
  const all = (await app.listProjects()).filter((p) => trackOf(p.mode) === t);
  const shop = t === "shop";
  const newBtns = shop
    ? `<button class="home-new" data-home="new" data-k="interior">${art("shop", 54)}<b>${icon("plus", 14)} 新增店面設計</b><small>輸入店面寬、深、高或坪數</small></button>`
    : STALL_MODES.map(([m, n, ic, d]) => `<button class="home-new" data-home="new" data-k="${m}">${art(ic, 54)}<b>${icon("plus", 14)} 新增${n}</b><small>${d}</small></button>`).join("");
  const item = (p: Project) =>
    `<button class="home-proj ${p.id === app.p.id ? "on" : ""}" data-home="open" data-k="${p.id}">${art(MODE_ART[p.mode], 40)}<b>${esc(p.name)}</b><small>${esc(MODE_NAMES[p.mode])}・${fmt(p.updatedAt)}${p.handoff ? "・已有 3D" : ""}</small>${icon("chevr", 16)}</button>`;
  return `<div class="home-in">
    <button class="home-back" data-home="back">${icon("chevl", 16)} 換經營方式</button>
    <div class="home-title ${shop ? "shop" : "stall"}">${art(shop ? "shop" : "stall", 64)}<h1>${shop ? "店面經營" : "攤車／展場經營"}</h1></div>
    <p class="home-sub">${shop ? "步驟：① 門面設計 → ② 店內設計 → ③ 3D 模擬 → ④ 匯出" : "步驟：① 攤車外型 → ② 攤車細節 → ③ 周邊擺設 → ④ 3D 模擬 → ⑤ 匯出"}</p>
    <h3>開始新設計</h3>
    <div class="home-news ${shop ? "one" : ""}">${newBtns}</div>
    <h3>我的${shop ? "店面" : "攤車／攤位"}專案（${all.length}）</h3>
    <div class="home-list">${all.map(item).join("") || `<p class="note">還沒有這一類的專案。可以先新增，或打開示範專案看看。</p>`}</div>
    <p class="note">示範專案的尺寸、菜單與價格都是示範用，不是市場報價。<button class="linkbtn" data-home="demos">重新加入示範專案</button></p>
  </div>`;
}

async function onClick(app: App, e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-home]");
  if (!b) return;
  const a = b.dataset.home;
  const k = b.dataset.k ?? "";
  if (a === "track") {
    app.settings.track = k as Track;
    saveSettings(app.settings);
    return showHome(app, k as Track);
  }
  if (a === "back") return showHome(app, null);
  if (a === "continue") return enter(app, app.p);
  if (a === "open") {
    const p = (await app.listProjects()).find((x) => x.id === k);
    if (p) enter(app, p);
    return;
  }
  if (a === "new") return openNewProjectFor(app, k as Mode);
  if (a === "demos") {
    await app.createDemos();
    app.toast("已重新加入示範專案。", "ok");
    return showHome(app, track);
  }
}

function enter(app: App, p: Project) {
  app.open(p);
  app.afterHome();
}
