import { bold, isPale, readableOn } from "../core/color";
/** 左側工具面板（空間、設備、家具、裝潢、外觀、品牌、材質、燈光、我的素材、方案、檢查、專案、匯出） */
import { applyPicture, cropImage, FRAMED, type CropShape } from "./crop";
import type { App } from "./app";
import { CATALOG, searchCatalog, spec, isZone } from "../core/catalog";
import { MATERIALS, STYLES, matName } from "../core/styles";
import { m2ToPing, pingToM2, polyArea, round, sizeFromPing, lPoly } from "../core/geom";
import { trackOf, byId, clone, makeProject, makeSpace, MODE_NAMES, KINDS, polyOf, settle, uid, seatCount, mountOf, makeObj, restack } from "../core/model";
import { DISCLAIMER } from "../core/checks";
import { starter } from "../core/demos";
import { allEquip, allImages, deleteEquip, deleteImage, putEquip, putImage, putProject, saveSettings, blobToDataURL, dataURLToBlob } from "../core/store";
import { importImage, forgetImage, drawMenu, canvasToImage, DEMO_MENU, type MenuData, imageRec, loadImageEl } from "../render/textures";
import { thumb } from "../render/thumbs";
import { legacyToProject, parseLegacy, isLegacyFile, schemeToLegacy } from "../core/legacy";
import { validateBackup, asNewProject, type BackupFile } from "../core/projectfile";
import { icon } from "./icons";
import { $, $$, esc, download, fmtTime, pickFile, fileBase } from "./util";
import { exportPng, exportPdf, exportCsv, RES_PRESETS } from "./exporter";
import { showTutorial } from "./tutorial";
import { goStep, openHandoff, confirmHandoff, type StepKey } from "./steps";
import { facadePanel, facadeInput, FACADE_ACTIONS, arcadeLayoutCards } from "./facade";
import type { Mode, MyEquip, Project, SObj, Decal, Face, ImageRec } from "../core/types";
import { isMobile, type CamPreset } from "../render/scene3d";

export type PanelKey = "space" | "equip" | "furn" | "decor" | "facade" | "deck" | "brand" | "material" | "light" | "assets" | "schemes" | "checks" | "projects" | "export";

type StepK = "plan" | "3d" | "facade" | "deck";
/**
 * 左側面板：依經營方式（店面 shop／攤車 stall）與步驟顯示，不要全部混在一起。
 * 店面：門面（外觀、品牌、素材）→ 店內（空間、設備、家具、裝潢、材質、燈光、檢查）→ 3D
 * 攤車：外型（攤車設定、品牌、素材）→ 細節（檯面設備、攤車設定）→ 周邊（場地、周邊物件、檢查）→ 3D
 */
export const PANELS: { key: PanelKey; name: string; stallName?: string; icon: string; color: string; rail: boolean; shop: StepK[]; stall: StepK[] }[] = [
  { key: "space", name: "空間", stallName: "場地", icon: "space", color: "#3b7dd8", rail: true, shop: ["plan"], stall: ["plan"] },
  { key: "facade", name: "外觀", stallName: "攤車設定", icon: "store", color: "#e0643a", rail: true, shop: ["facade"], stall: ["facade", "deck"] },
  { key: "deck", name: "檯面設備", icon: "layers", color: "#d98a1e", rail: true, shop: [], stall: ["deck"] },
  { key: "equip", name: "設備", stallName: "周邊物件", icon: "fridge", color: "#2f8f8a", rail: true, shop: ["plan", "3d"], stall: ["plan", "3d"] },
  { key: "furn", name: "家具", icon: "chair", color: "#b07a45", rail: true, shop: ["plan", "3d"], stall: [] },
  { key: "decor", name: "裝潢", icon: "decor", color: "#5a9a62", rail: true, shop: ["plan", "3d"], stall: [] },
  { key: "material", name: "材質", icon: "palette", color: "#d9558a", rail: true, shop: ["plan", "3d"], stall: [] },
  { key: "light", name: "燈光", icon: "light", color: "#e3a51c", rail: true, shop: ["plan", "3d"], stall: ["3d"] },
  { key: "checks", name: "檢查", icon: "check", color: "#d64b3c", rail: true, shop: ["plan"], stall: ["plan"] },
  { key: "brand", name: "品牌", icon: "brand", color: "#8a5cc7", rail: true, shop: ["facade", "3d"], stall: ["facade", "3d"] },
  { key: "assets", name: "我的素材", icon: "assets", color: "#5a67d8", rail: true, shop: ["facade", "3d"], stall: ["facade", "deck", "3d"] },
  { key: "schemes", name: "方案", icon: "schemes", color: "#607080", rail: false, shop: [], stall: [] },
  { key: "projects", name: "專案", icon: "store", color: "#315b49", rail: false, shop: [], stall: [] },
  { key: "export", name: "匯出", icon: "download", color: "#2a9d8f", rail: false, shop: [], stall: [] },
];
export const panelName = (k: PanelKey, mode: Mode) => {
  const d = PANELS.find((x) => x.key === k)!;
  return trackOf(mode) === "stall" && d.stallName ? d.stallName : d.name;
};

// ───────── 共用小元件

/** 面板標題前的彩色圖示方塊（依面板名稱找顏色） */
const HEAD_IC: Record<string, [string, string]> = {
  空間: ["space", "#3b7dd8"], 場地: ["space", "#3b7dd8"], 設備: ["fridge", "#2f8f8a"], 周邊物件: ["fridge", "#2f8f8a"], 家具: ["chair", "#b07a45"], 裝潢: ["decor", "#5a9a62"],
  品牌: ["brand", "#8a5cc7"], 材質: ["palette", "#d9558a"], 燈光: ["light", "#e3a51c"], 我的素材: ["assets", "#5a67d8"], 檢查: ["check", "#d64b3c"], 方案: ["schemes", "#607080"],
  匯出: ["download", "#2a9d8f"], 攤車細節: ["layers", "#d98a1e"], 桌面陳列: ["layers", "#d98a1e"], 外觀: ["store", "#e0643a"], 攤車設定: ["store", "#e0643a"],
};
function headTile(title: string) {
  const k = Object.keys(HEAD_IC).find((n) => title.startsWith(n) || title.includes(n));
  if (!k) return "";
  const [ic, c] = HEAD_IC[k];
  return `<span class="htile" style="--pc:${c}">${icon(ic, 18)}</span>`;
}

const U = (app: App) => app.settings.unit;
export const toU = (app: App, m: number) => (U(app) === "cm" ? Math.round(m * 1000) / 10 : round(m, 3));
export const fromU = (app: App, v: number) => (U(app) === "cm" ? v / 100 : v);
export const uLabel = (app: App) => (U(app) === "cm" ? "公分" : "公尺");

export const num = (app: App, key: string, label: string, m: number, opts: { step?: number; min?: number; raw?: boolean; suffix?: string } = {}) =>
  `<label class="fld"><span>${label}</span><div class="inp"><input type="number" inputmode="decimal" data-in="${key}" value="${opts.raw ? m : toU(app, m)}" step="${opts.step ?? (opts.raw ? 1 : U(app) === "cm" ? 1 : 0.01)}" ${opts.min !== undefined ? `min="${opts.min}"` : ""}><em>${opts.suffix ?? (opts.raw ? "" : uLabel(app))}</em></div></label>`;
export const txt = (key: string, label: string, v: string, ph = "") => `<label class="fld"><span>${label}</span><input type="text" data-in="${key}" value="${esc(v)}" placeholder="${esc(ph)}"></label>`;
export const color = (key: string, label: string, v: string) => `<label class="fld color"><span>${label}</span><input type="color" data-in="${key}" value="${v || "#cccccc"}"><code>${esc(v || "預設")}</code></label>`;
export const sel = (key: string, label: string, v: string, opts: [string, string][]) => `<label class="fld"><span>${label}</span><select data-in="${key}">${opts.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
export const chk = (key: string, label: string, v: boolean) => `<label class="chk"><input type="checkbox" data-in="${key}" ${v ? "checked" : ""}><span>${label}</span></label>`;
export const range = (key: string, label: string, v: number, min: number, max: number, step = 1, suffix = "") => `<label class="fld range"><span>${label}</span><input type="range" data-in="${key}" value="${v}" min="${min}" max="${max}" step="${step}"><output>${v}${suffix}</output></label>`;
const head = (title: string, sub = "") => `<div class="dhead"><h2>${headTile(title)}${title}</h2>${sub ? `<p>${sub}</p>` : ""}<button class="x" data-act="close-drawer" aria-label="關閉">${icon("x", 18)}</button></div>`;
const sec = (title: string, body: string, open = true) => `<details class="sec" ${open ? "open" : ""}><summary>${title}${icon("chevd", 16)}</summary><div class="secb">${body}</div></details>`;

export function renderPanel(app: App, k: PanelKey, softOnly = false): string {
  if (softOnly) {
    // 只更新結果區塊（輸入框保留）
    const r = document.querySelector("#drawer [data-live]");
    if (r && k === "checks") r.innerHTML = checkList(app);
    if (r && k === "schemes") r.innerHTML = compareTable(app);
    return "";
  }
  const body = (PANEL_RENDER[k] ?? (() => ""))(app);
  return body;
}

// ───────── 空間

function spacePanel(app: App) {
  const s = app.s;
  const sp = s.space;
  const area = polyArea(polyOf(s));
  const p = app.p;
  const layers = [...new Set(s.objects.map((o) => o.cat))];
  const shapes: [string, string][] = [["rect", "長方形"], ["square", "正方形"], ["L", "L 型"], ["custom", "自訂多邊形"]];
  const curShape = sp.shape === "rect" && Math.abs(sp.w - sp.d) < 0.001 ? "square" : sp.shape;
  const quick = (types: string[]) => types.map((t) => `<button class="chip" data-act="add" data-k="${t}">${icon("plus", 14)}${spec(t).name}</button>`).join("");
  let presets = "";
  if (p.mode === "booth") presets = `<div class="chips">${[[2, 2], [3, 3], [3, 6]].map(([w, d]) => `<button class="chip" data-act="booth-size" data-w="${w}" data-d="${d}">${w}×${d} 公尺</button>`).join("")}</div>`;
  return `${head("空間", `${MODE_NAMES[p.mode]}・${esc(p.kind)}`)}<div class="dbody">
  ${sec("尺寸", `
    <div class="seg small">${[["cm", "公分"], ["m", "公尺"]].map(([k, n]) => `<button data-act="unit" data-k="${k}" class="${U(app) === k ? "on" : ""}">${n}</button>`).join("")}<span class="hint">內部以公尺計算</span></div>
    ${presets}
    ${sp.walls ? `<div class="seg small">${shapes.map(([k, n]) => `<button data-act="shape" data-k="${k}" class="${curShape === k ? "on" : ""}">${n}</button>`).join("")}</div>` : ""}
    <div class="grid2">${num(app, "sp.w", sp.walls ? "寬度（左右）" : "場地寬", sp.w)}${num(app, "sp.d", sp.walls ? "深度（前後）" : "場地深", sp.d)}
    ${sp.walls ? num(app, "sp.h", "室內高度", sp.h) + num(app, "sp.wall", "牆壁厚度", sp.wall) : ""}</div>
    ${sp.shape === "L" ? `<div class="grid2">${num(app, "sp.cutw", "右前切角寬", sp.cut?.w ?? sp.w / 2)}${num(app, "sp.cutd", "右前切角深", sp.cut?.d ?? sp.d / 3)}</div>` : ""}
    ${sp.shape === "custom" ? polyEditor(app) : ""}
    <div class="grid2"><label class="fld"><span>坪數</span><div class="inp"><input type="number" step="0.01" data-in="sp.ping" value="${m2ToPing(area).toFixed(2)}"><em>坪</em></div></label>
    <label class="fld"><span>面積</span><div class="inp ro"><b>${area.toFixed(2)}</b><em>㎡</em></div></label></div>
    ${range("sp.ratio", "只輸入坪數時的寬深比例（寬：深）", round(sp.w / sp.d, 2), 0.3, 3, 0.05)}
    <p class="note">1 坪 ≈ 3.305785 ㎡。輸入長寬會自動算坪數；改坪數時依上面的比例換算長寬。</p>
    ${sp.walls ? num(app, "sp.outside", "店外騎樓深度", sp.outside) : ""}
  `)}
  ${sp.walls ? sec("門窗、柱子、隔間", `<div class="chips">${quick(["door", "glassdoor", "window", "bigwindow", "takeout", "pillar", "innerwall", "glasswall", "partition"])}</div><p class="note">門窗會自動嵌進最近的牆面；選取門可以設定開門方向。</p>`) : ""}
  ${sec("工作區域與顧客區域", `<div class="chips">${quick(["zone-work", "zone-guest"])}</div><p class="note">區域只是標示，用來計算工作區、顧客區面積。</p>`)}
  ${sec("吸附與標註", `
    ${chk("snap.grid", "格線吸附", app.snap.grid)}${chk("snap.wall", "牆面吸附", app.snap.wall)}${chk("snap.align", "自動對齊其他設備", app.snap.align)}
    ${chk("plan.dims", "顯示尺寸標註與間距", app.p2.opts.showDims)}
    ${sel("set.grid", "格線間距", String(app.settings.grid), [["0.05", "5 公分"], ["0.1", "10 公分"], ["0.25", "25 公分"], ["0.5", "50 公分"]])}
  `, false)}
  ${sec("圖層（依分類顯示／隱藏）", layers.map((c) => `<label class="chk"><input type="checkbox" data-act="layer" data-k="${esc(c)}" ${app.p2.opts.hiddenCats.has(c) ? "" : "checked"}><span>${esc(c)}</span></label>`).join("") || "<p class='note'>還沒有物件。</p>", false)}
  </div>`;
}

function polyEditor(app: App) {
  const pts = app.s.space.poly.length ? app.s.space.poly : polyOf(app.s);
  return `<div class="poly"><p class="note">依順時針輸入每個角的座標（${uLabel(app)}），左上角是 0,0。</p>${pts.map((p, i) => `<div class="prow"><b>${i + 1}</b><input type="number" data-in="poly.${i}.0" value="${toU(app, p[0])}"><input type="number" data-in="poly.${i}.1" value="${toU(app, p[1])}"><button class="ib" data-act="poly-del" data-k="${i}" ${pts.length <= 3 ? "disabled" : ""}>${icon("trash", 14)}</button></div>`).join("")}<button class="btn sm" data-act="poly-add">${icon("plus", 14)} 增加一個角</button><p class="note"><span class="dev">開發中</span> 在 2D 平面圖直接拖曳頂點</p></div>`;
}

// ───────── 攤車細節（檯面設備）

function deckPanel(app: App) {
  const c = app.platformObj();
  const booth = app.p.mode === "booth";
  if (!c)
    return `${head(booth ? "桌面陳列" : "攤車細節")}<div class="dbody"><p class="note">場景裡還沒有攤車或展示桌。請先回到第 1 步選一台攤車。</p><button class="btn primary" data-act="step" data-k="facade">${icon("store", 16)} 回到攤車外型</button></div>`;
  const kids = app.s.objects.filter((o) => o.parentId === c.id);
  const isC = c.type === "cart";
  const dims = isC
    ? `<div class="grid3">${dcm("ct.w", "攤車寬", c.w, 40)}${dcm("ct.d", "攤車深", c.d, 30)}${dcm("ct.h", "檯面高", c.h, 50)}</div>`
    : `<p class="note">尺寸：${Math.round(c.w * 100)}×${Math.round(c.d * 100)}，高 ${Math.round(c.h * 100)} 公分。點一下物件可以修改。</p>`;
  const used = kids.reduce((a, k) => a + k.w * k.d, 0);
  const pct = Math.round((used / (c.w * c.d)) * 100);
  const list = kids.length
    ? `<div class="deck-list">${kids.map((k) => `<div class="deck-row"><button class="grow" data-act="select" data-k="${k.id}"><b>${esc(k.name)}</b><small>${Math.round(k.w * 100)}×${Math.round(k.d * 100)}×${Math.round(k.h * 100)} 公分</small></button><button class="ib" data-act="deck-del" data-k="${k.id}" title="移除">${icon("trash", 14)}</button></div>`).join("")}</div>`
    : `<p class="note">檯面上還沒有設備。從下面點一下就會放到${booth ? "桌" : "攤車"}上。</p>`;
  const lib = libPanel(app, "檯面設備", ["廚房設備", "攤車周邊", "營業設備", "攤車與市集"], (x) => x.mount === "top").replace(/^[\s\S]*?<div class="dbody">/, "").replace(/<\/div>\s*$/, "");
  return `${head(booth ? "桌面陳列" : "攤車細節", `${booth ? "桌面" : "檯面"}設備、尺寸。放上去的設備會自動貼齊${booth ? "桌面" : "檯面"}`)}<div class="dbody">
    ${sec(isC ? "攤車尺寸" : "尺寸", `${dims}<p class="note">檯面使用約 <b>${pct}%</b>（${kids.length} 件）。${pct > 85 ? "<b class='warn-t'>檯面快滿了，作業空間可能不夠。</b>" : ""}這只是面積估算，不是作業效率數據。</p>`)}
    ${sec(`${booth ? "桌面" : "檯面"}上的設備（${kids.length}）`, list)}
    ${sec("加入檯面設備", lib)}
  </div>`;
}
const dcm = (key: string, label: string, m: number, min = 1) => `<label class="fld"><span>${label}</span><div class="inp"><input type="number" inputmode="decimal" data-in="${key}" value="${Math.round(m * 100)}" min="${min}" step="1"><em>公分</em></div></label>`;

// ───────── 設備庫

let libQuery = "";
let libCat = "";
let libPanelKey = "";

function libPanel(app: App, title: string, cats: string[], only?: (c: ReturnType<typeof searchCatalog>[number]) => boolean) {
  if (libPanelKey !== title) {
    libPanelKey = title;
    libQuery = "";
    libCat = "";
  }
  const cat = cats.includes(libCat) ? libCat : "";
  const items = cats.flatMap((c) => (cat && c !== cat ? [] : searchCatalog(libQuery, c))).filter((c) => (!c.modes || c.modes.includes(app.p.mode)) && (!only || only(c)));
  const html = items
    .map((c) => `<button class="lib-item" data-act="add" data-k="${c.type}" draggable="true" data-drag="${c.type}" title="${esc(c.name)}（${Math.round(c.w * 100)}×${Math.round(c.d * 100)}×${Math.round(c.h * 100)} 公分）"><img data-thumb="${c.type}" alt=""><span>${esc(c.name)}</span><small>${Math.round(c.w * 100)}×${Math.round(c.d * 100)}</small></button>`)
    .join("");
  return `${head(title, isMobile() ? "點一下加入場景" : "點一下加入，或拖曳到 2D／3D 畫面")}<div class="dbody">
    <div class="search">${icon("search", 16)}<input type="search" data-in="lib.q" placeholder="搜尋設備名稱" value="${esc(libQuery)}"></div>
    ${cats.length > 1 ? `<div class="chips">${["", ...cats].map((c) => `<button class="chip ${cat === c ? "on" : ""}" data-act="lib-cat" data-k="${c}">${c || "全部"}</button>`).join("")}</div>` : ""}
    <div class="lib">${html || "<p class='note'>找不到符合的設備。</p>"}</div>
    ${title === "設備" || title === "檯面設備" ? `<button class="btn" data-act="panel" data-k="assets">${icon("plus", 16)} 自訂設備（尺寸、顏色、照片、GLB 模型）</button>` : ""}
    <p class="note">尺寸是常見參考尺寸，放進場景後可以修改。</p>
  </div>`;
}

// ───────── 品牌

function brandPanel(app: App) {
  const b = app.p.brand;
  const img = (id: string | undefined, label: string, kind: string) => `<div class="asset"><div class="athumb">${id ? `<img data-img="${id}" alt="${label}">` : `<span>${icon("image", 22)}</span>`}</div><div class="ainfo"><b>${label}</b><div class="abtns"><button class="btn sm" data-act="brand-upload" data-k="${kind}">${icon("upload", 14)} ${id ? "更換" : "上傳"}</button>${id ? `<button class="btn sm" data-act="pick-img" data-k="${id}" data-name="${label}">${icon("target", 14)} 貼到 3D</button><button class="ib" data-act="brand-clear" data-k="${kind}" title="移除">${icon("trash", 14)}</button>` : ""}</div></div></div>`;
  const decals = app.s.decals;
  return `${head("品牌設計中心", "Logo、招牌、菜單、品牌色")}<div class="dbody">
  ${sec("品牌基本資料", `${txt("b.nameZh", "品牌中文名稱", b.nameZh)}${txt("b.nameEn", "品牌英文名稱", b.nameEn)}${txt("b.slogan", "品牌標語", b.slogan)}${txt("b.mascotName", "吉祥物名稱", b.mascotName ?? "")}
    <div class="grid3">${color("b.primary", "主要顏色", b.primary)}${color("b.secondary", "輔助顏色", b.secondary)}${color("b.accent", "淺色", b.accent)}</div>${isPale(b.primary) || isPale(b.secondary) ? `<p class="note small warn-note">主要／輔助顏色太淡，放在攤車和招牌上會跟背景混在一起。3D 和正面設計會自動加深成 <i class="swatch" style="background:${bold(b.primary)}"></i><i class="swatch" style="background:${bold(b.secondary)}"></i>；想要原本的淡色，可以在物件上另外指定顏色。</p>` : ""}
    ${sel("b.font", "品牌字體", b.font, [["sans", "黑體（清楚易讀）"], ["round", "圓體（親切）"], ["serif", "明體（典雅）"]])}`)}
  ${sec("品牌素材（PNG、JPG、WEBP，PNG 保留透明背景）", `${img(b.logoId, "品牌 Logo", "logo")}${img(b.mascotId, "吉祥物", "mascot")}${img(b.menuId, "菜單圖片", "menu")}${img(b.posterId, "宣傳海報", "poster")}
    <button class="btn" data-act="menu-editor">${icon("list", 16)} 簡易菜單產生器</button>
    <p class="note">圖片只存在這台裝置，不會上傳到任何外部服務。</p>`)}
  ${sec("快速張貼 Logo", `<div class="chips">${QUICK_TARGETS.map((t) => `<button class="chip" data-act="quick-logo" data-k="${t.key}">${t.name}</button>`).join("")}</div><p class="note">找不到對應物件時，會提示你先加入（例如招牌、攤車）。也可以按上面的「貼到 3D」再點任何表面。</p>`)}
  ${sec("一鍵品牌套用", `<p class="note">把品牌名稱、Logo 與品牌色一次套用到招牌、櫃檯、牆面、菜單、攤車、遮棚，可以預覽、也可以復原。</p><button class="btn primary" data-act="brand-apply">${icon("sparkle", 16)} 一鍵品牌套用…</button>`)}
  ${sec(`已貼上的圖片（${decals.length}）`, decals.length ? decals.map((d) => `<button class="row ${app.selDecal === d.id ? "on" : ""}" data-act="sel-decal" data-k="${d.id}"><img data-img="${d.imageId}" alt=""><span>${esc(d.name)}<small>${esc(targetName(app, d.targetId))}・${FACE_NAME[d.face]}</small></span></button>`).join("") : "<p class='note'>還沒有貼圖。</p>")}
  ${sec("招牌設計", `<p class="note">選取場景中的招牌，就可以在右側面板修改樣式、文字、顏色、Logo 位置、邊框、照明與安裝高度。</p><button class="btn" data-act="sel-type" data-k="sign">${icon("store", 16)} 選取店面招牌</button><button class="btn" data-act="add" data-k="sign">${icon("plus", 16)} 新增招牌</button>`, false)}
  </div>`;
}

export const FACE_NAME: Record<Face, string> = { front: "正面", back: "背面", left: "左側", right: "右側", top: "頂面" };

function targetName(app: App, id: string) {
  if (id.startsWith("wall:")) return `牆面 ${+id.slice(5) + 1}`;
  return byId(app.s, id)?.name ?? "（已刪除）";
}

const QUICK_TARGETS: { key: string; name: string; types: string[]; face: Face; wall?: "in" | "out" }[] = [
  { key: "sign", name: "店面招牌", types: ["sign"], face: "front" },
  { key: "facade", name: "外牆", types: [], face: "back", wall: "out" },
  { key: "glassdoor", name: "玻璃門", types: ["glassdoor", "door"], face: "front" },
  { key: "wall", name: "室內牆面", types: [], face: "front", wall: "in" },
  { key: "counter", name: "收銀櫃台", types: ["counter"], face: "front" },
  { key: "bench", name: "工作檯正面", types: ["bench", "prep", "underfridge"], face: "front" },
  { key: "cartf", name: "攤車正面", types: ["cart", "foodtruck"], face: "front" },
  { key: "carts", name: "攤車側面", types: ["cart", "foodtruck"], face: "left" },
  { key: "awning", name: "遮雨棚", types: ["awning"], face: "top" },
  { key: "backdrop", name: "市集背板", types: ["backdrop"], face: "front" },
  { key: "cloth", name: "桌巾", types: ["booth-table"], face: "front" },
  { key: "menuboard", name: "菜單看板", types: ["menuboard", "lightbox"], face: "front" },
];

// ───────── 材質

function materialPanel(app: App) {
  const st = app.s.style;
  const mats = (kind: string[]) => MATERIALS.filter((m) => kind.includes(m.kind)).map((m) => [m.key, m.name] as [string, string]);
  return `${head("裝潢風格與材質", "換風格不會移動設備，也不會覆蓋品牌素材")}<div class="dbody">
  ${sec("一鍵整體裝潢風格", `<div class="styles">${STYLES.map((x) => `<button class="style-card ${st.key === x.key ? "on" : ""}" data-act="style" data-k="${x.key}"><span class="sw"><i style="background:${x.key === "brand" ? app.p.brand.primary : x.s.wallColor}"></i><i style="background:${x.key === "brand" ? app.p.brand.secondary : x.s.floorColor}"></i><i style="background:${x.key === "brand" ? app.p.brand.accent : x.s.woodColor}"></i></span><b>${x.name}</b><small>${x.desc}</small></button>`).join("")}</div>`)}
  ${sec("地板與牆面", `<div class="grid2">${sel("st.floorMat", "地板材質", st.floorMat, mats(["any"]))}${color("st.floorColor", "地板顏色", st.floorColor)}${sel("st.wallMat", "牆壁材質", st.wallMat, mats(["any"]))}${color("st.wallColor", "牆壁顏色", st.wallColor)}</div>${chk("st.ceiling", "實景預覽時顯示天花板", st.ceiling)}`)}
  ${sec("家具與檯面", `<div class="grid2">${color("st.woodColor", "木作顏色", st.woodColor)}${color("st.furnColor", "家具顏色", st.furnColor)}${sel("st.counterMat", "桌面／櫃台材質", st.counterMat, mats(["any", "surface"]))}${sel("st.metal", "金屬質感", st.metal, [["steel", "不鏽鋼"], ["metal-matte", "霧面金屬"]])}</div>${range("st.glassOpacity", "玻璃透明度（越小越透明）", Math.round(st.glassOpacity * 100), 5, 90, 1, "%")}`)}
  <p class="note">單一物件的顏色與材質，選取後在右側面板修改。目前材質：地板 ${matName(st.floorMat)}、牆面 ${matName(st.wallMat)}。</p>
  </div>`;
}

// ───────── 燈光與視角

function lightPanel(app: App) {
  const st = app.s.style;
  const s3 = app.s3;
  const views = app.p.views;
  return `${head("燈光與視角")}<div class="dbody">
  ${sec("燈光", `${range("st.brightness", "燈光亮度", Math.round(st.brightness * 100), 40, 160, 5, "%")}${range("st.temp", "燈光色溫", st.temp, 2700, 6500, 100, "K")}<div class="seg">${[["day", "日間", "sun"], ["night", "夜間", "moon"]].map(([k, n, ic]) => `<button data-act="daynight" data-k="${k}" class="${(s3?.night ? "night" : "day") === k ? "on" : ""}">${icon(ic, 16)} ${n}</button>`).join("")}</div>`)}
  ${s3 ? sec("渲染風格", `<div class="seg">${[["mini", "精緻微縮模型"], ["real", "實景空間預覽"]].map(([k, n]) => `<button data-act="render-style" data-k="${k}" class="${s3.style === k ? "on" : ""}">${n}</button>`).join("")}</div>
    ${sel("set.quality", "模型品質", app.settings.quality, [["auto", "自動（依裝置）"], ["low", "低（省電）"], ["mid", "中"], ["high", "高"]])}
    ${chk("s3.cutaway", "自動隱藏擋住視線的前方牆面", s3.cutaway === "auto")}`) : ""}
  ${s3 ? sec("攝影機", `<div class="chips">${([["iso", "等角鳥瞰"], ["top", "正上方"], ["front", "店面正面"], ["left", "左側面"], ["right", "右側面"], ["customer", "顧客進門"], ["staff", "員工工作"], ["free", "自由旋轉"], ["walk", "第一人稱走動"], ["orbit", "自動環繞"]] as [CamPreset, string][]).map(([k, n]) => `<button class="chip ${s3.preset === k ? "on" : ""}" data-act="cam" data-k="${k}">${n}</button>`).join("")}</div>
    <p class="note">滑鼠：左鍵旋轉、右鍵平移、滾輪縮放；手機：單指旋轉、雙指縮放與平移。點兩下物件可以聚焦。走動模式可用 WASD 或畫面上的方向鍵。</p>
    <button class="btn" data-act="save-view">${icon("camera", 16)} 儲存目前視角</button>
    ${views.map((v) => `<div class="row"><button class="grow" data-act="apply-view" data-k="${v.id}">${icon("camera", 14)} ${esc(v.name)}</button><button class="ib" data-act="del-view" data-k="${v.id}">${icon("trash", 14)}</button></div>`).join("")}`) : ""}
  </div>`;
}

// ───────── 我的素材

let imgCache: ImageRec[] | null = null;
let equipCache: MyEquip[] | null = null;

function assetsPanel(app: App) {
  if (!imgCache || !equipCache) {
    Promise.all([allImages(), allEquip()]).then(([i, e]) => {
      imgCache = i.filter((x) => x.kind !== "thumb");
      equipCache = e;
      if (app.panel === "assets") app.renderDrawer();
    });
    return `${head("我的素材")}<div class="dbody"><p class="note">讀取中…</p></div>`;
  }
  const imgs = imgCache.filter((x) => x.kind !== "glb");
  const KIND: Record<string, string> = { logo: "Logo", mascot: "吉祥物", menu: "菜單", poster: "海報", photo: "照片", texture: "貼圖" };
  return `${head("我的素材", "圖片與自訂設備都存在這台裝置")}<div class="dbody">
  ${sec(`圖片（${imgs.length}）`, `<button class="btn" data-act="asset-upload">${icon("upload", 16)} 上傳圖片</button>
    <div class="agrid">${imgs.map((r) => `<div class="acard"><img data-img="${r.id}" alt=""><b>${esc(r.name)}</b><small>${KIND[r.kind] ?? r.kind}・${r.w}×${r.h}</small><div class="abtns"><button class="ib" data-act="pick-img" data-k="${r.id}" data-name="${esc(r.name)}" title="貼到 3D 表面">${icon("target", 14)}</button><button class="ib" data-act="img-as-texture" data-k="${r.id}" title="設為選取物件的正面圖片">${icon("image", 14)}</button><button class="ib" data-act="img-del" data-k="${r.id}" title="刪除">${icon("trash", 14)}</button></div></div>`).join("")}</div>`)}
  ${sec("自訂設備", customForm(app))}
  ${sec(`我的設備（${equipCache.length}）`, equipCache.length ? equipCache.map((e) => `<div class="row"><button class="grow" data-act="add-my" data-k="${e.id}">${icon("plus", 14)} ${esc(e.name)}<small>${Math.round(e.w * 100)}×${Math.round(e.d * 100)}×${Math.round(e.h * 100)}${e.glbId ? "・GLB" : ""}</small></button><button class="ib" data-act="del-my" data-k="${e.id}">${icon("trash", 14)}</button></div>`).join("") : "<p class='note'>還沒有儲存的設備。</p>")}
  </div>`;
}

const draft: { name: string; w: number; d: number; h: number; color: string; material: string; mount: "floor" | "top" | "wall"; texture?: string; glbId?: string; price?: number } = { name: "我的設備", w: 0.6, d: 0.6, h: 0.9, color: "#d7e3d8", material: "paint", mount: "floor" };

function customForm(app: App) {
  return `${txt("cf.name", "設備名稱", draft.name)}<div class="grid3">${num(app, "cf.w", "寬", draft.w)}${num(app, "cf.d", "深", draft.d)}${num(app, "cf.h", "高", draft.h)}</div>
  <div class="grid2">${color("cf.color", "外觀顏色", draft.color)}${sel("cf.material", "材質", draft.material, MATERIALS.map((m) => [m.key, m.name]))}</div>
  ${sel("cf.mount", "放置方式", draft.mount, [["floor", "放地上"], ["top", "放在工作檯上"], ["wall", "掛在牆上"]])}
  <div class="row"><button class="btn sm" data-act="cf-photo">${icon("image", 14)} ${draft.texture ? "更換正面照片" : "正面照片／設備照片"}</button><button class="btn sm" data-act="cf-glb">${icon("cube", 14)} ${draft.glbId ? "已上傳 GLB" : "上傳 GLB 模型"}</button></div>
  <p class="note">照片會貼在設備正面當作外觀參考；單張照片不會自動還原成精準的 3D 模型。GLB 模型請使用授權允許商業使用的檔案。</p>
  <div class="row"><button class="btn primary" data-act="cf-add">${icon("plus", 16)} 加入場景</button><button class="btn" data-act="cf-save">${icon("save", 16)} 儲存為我的設備</button></div>`;
}

// ───────── 方案

function schemesPanel(app: App) {
  const p = app.p;
  return `${head("多方案比較", "每個方案獨立儲存，修改其中一個不會影響其他")}<div class="dbody">
  ${p.schemes.map((s) => `<div class="scheme ${s.id === p.active ? "on" : ""}"><button class="grow" data-act="scheme" data-k="${s.id}">${s.id === p.active ? icon("ok", 16) : icon("dot", 16)} ${esc(s.name)}<small>${s.objects.filter((o) => !isZone(o.type)).length} 個物件</small></button><button class="ib" data-act="scheme-del" data-k="${s.id}" ${p.schemes.length <= 1 ? "disabled" : ""} title="刪除">${icon("trash", 14)}</button></div>`).join("")}
  <div class="row"><button class="btn" data-act="scheme-copy">${icon("copy", 16)} 複製目前方案</button><button class="btn" data-act="scheme-new">${icon("plus", 16)} 另存新方案</button></div>
  ${sec("目前方案", `${txt("sch.name", "方案名稱", app.s.name)}${num(app, "sch.reno", "裝潢預算（自行輸入）", app.s.renoBudget ?? NaN, { raw: true, suffix: "元" })}<label class="fld"><span>設計備註</span><textarea data-in="sch.note" rows="3">${esc(app.s.note)}</textarea></label><p class="note">設備價格請選取設備後在右側面板輸入。本系統不提供市場報價。</p>`)}
  <div data-live>${compareTable(app)}</div>
  </div>`;
}

export function schemeMetrics(app: App, s = app.s) {
  const poly = polyOf(s);
  const area = polyArea(poly);
  const zones = (t: string) => s.objects.filter((o) => o.type === t && !o.hidden).reduce((a, o) => a + o.w * o.d, 0);
  const equip = s.objects.filter((o) => !isZone(o.type) && !o.hidden && !["door", "glassdoor", "window", "bigwindow", "takeout"].includes(o.type));
  const priced = equip.filter((o) => typeof o.price === "number");
  const equipBudget = priced.length ? priced.reduce((a, o) => a + (o.price ?? 0), 0) : null;
  return {
    area,
    ping: m2ToPing(area),
    count: equip.length,
    seats: seatCount(s),
    work: zones("zone-work"),
    guest: zones("zone-guest"),
    equipBudget,
    pricedCount: priced.length,
    reno: s.renoBudget,
    total: equipBudget !== null || s.renoBudget !== null ? (equipBudget ?? 0) + (s.renoBudget ?? 0) : null,
  };
}

function compareTable(app: App) {
  const p = app.p;
  const rows = p.schemes.map((s) => {
    const m = schemeMetrics(app, s);
    return { s, m };
  });
  const v = (x: number | null | undefined, unit = "", d = 1) => (x === null || x === undefined || Number.isNaN(x) ? "<em class='tbd'>待設定</em>" : `${x.toFixed(d)}${unit}`);
  const money = (x: number | null) => (x === null ? "<em class='tbd'>待設定</em>" : `$${Math.round(x).toLocaleString()}`);
  return `<div class="cmp-wrap"><table class="cmp"><thead><tr><th></th>${rows.map((r) => `<th>${r.s.thumbId ? `<img data-img="${r.s.thumbId}" alt="">` : ""}${esc(r.s.name)}</th>`).join("")}</tr></thead><tbody>
    <tr><td>使用坪數</td>${rows.map((r) => `<td>${v(r.m.ping, " 坪", 2)}</td>`).join("")}</tr>
    <tr><td>設備數量</td>${rows.map((r) => `<td>${r.m.count}</td>`).join("")}</tr>
    <tr><td>座位數量</td>${rows.map((r) => `<td>${r.m.seats}</td>`).join("")}</tr>
    <tr><td>工作區面積</td>${rows.map((r) => `<td>${r.m.work ? v(r.m.work, " ㎡") : "<em class='tbd'>未標示</em>"}</td>`).join("")}</tr>
    <tr><td>顧客區面積</td>${rows.map((r) => `<td>${r.m.guest ? v(r.m.guest, " ㎡") : "<em class='tbd'>未標示</em>"}</td>`).join("")}</tr>
    <tr><td>設備預算</td>${rows.map((r) => `<td>${money(r.m.equipBudget)}${r.m.equipBudget !== null ? `<small>${r.m.pricedCount}/${r.m.count} 項有填</small>` : ""}</td>`).join("")}</tr>
    <tr><td>裝潢預算</td>${rows.map((r) => `<td>${money(r.m.reno)}</td>`).join("")}</tr>
    <tr><td>總投入成本</td>${rows.map((r) => `<td><b>${money(r.m.total)}</b></td>`).join("")}</tr>
  </tbody></table></div><button class="btn sm" data-act="scheme-thumbs">${icon("camera", 14)} 更新 3D 縮圖</button>`;
}

// ───────── 檢查

function checksPanel(app: App) {
  const c = app.s.checks;
  return `${head("空間合理性檢查", "規則式檢查，不使用雲端 AI")}<div class="dbody">
  <div data-live>${checkList(app)}</div>
  <div class="secb">${chk("set.placeAlert", "擺放物件後，出現重疊或其他問題時跳出提醒", app.settings.placeAlert !== false)}<p class="note">也會提醒間隙小於 3 公分、實際可能放不進去的地方。</p></div>
  ${sec("檢查門檻（可自行設定）", `<div class="grid2">${num(app, "chk.aisle", "工作走道最小寬度", c.aisle)}${num(app, "chk.doorClear", "出入口前方淨空", c.doorClear)}${num(app, "chk.fridgeClear", "冰箱開門空間", c.fridgeClear)}${num(app, "chk.seatGap", "桌子之間最小間距", c.seatGap)}${num(app, "chk.detour", "繞行倍數上限", c.detour, { raw: true, step: 0.1, suffix: "倍" })}</div>`, false)}
  <p class="disclaimer">${DISCLAIMER}</p></div>`;
}

function checkList(app: App) {
  const is = app.issues;
  if (!is.length) return `<div class="ok-box">${icon("ok", 20)} 目前沒有發現問題</div>`;
  return is
    .map((i, n) => `<button class="issue ${i.level}" data-act="locate" data-k="${n}"><i></i><span><b>${esc(i.title)}</b><small>${esc(i.detail)}</small></span>${icon("target", 16)}</button>`)
    .join("");
}

// ───────── 專案

let projCache: Project[] | null = null;

function projectsPanel(app: App) {
  if (!projCache) {
    app.listProjects().then((l) => {
      projCache = l;
      if (app.panel === "projects") app.renderDrawer();
    });
  }
  const tr = trackOf(app.p.mode);
  const list = (projCache ?? []).filter((p) => trackOf(p.mode) === tr);
  return `${head(tr === "shop" ? "我的店面專案" : "我的攤車／展場專案", "資料存在這台裝置的瀏覽器，不需要登入")}<div class="dbody">
  <button class="btn" data-act="home">${icon("home", 16)} 回首頁（切換${tr === "shop" ? "成攤車／展場" : "成店面"}經營）</button>
  ${txt("p.name", "目前專案名稱", app.p.name)}
  <div class="row"><button class="btn primary" data-act="new-project">${icon("plus", 16)} 新增專案</button><button class="btn" data-act="save-as">${icon("copy", 16)} 另存新檔</button></div>
  <div class="plist">${list.map((p) => `<div class="pitem ${p.id === app.p.id ? "on" : ""}"><button class="grow" data-act="open-project" data-k="${p.id}"><b>${esc(p.name)}</b><small>${MODE_NAMES[p.mode]}・${p.schemes.length} 個方案・${fmtTime(p.updatedAt)}</small></button><button class="ib" data-act="del-project" data-k="${p.id}" title="刪除">${icon("trash", 14)}</button></div>`).join("") || `<p class='note'>${projCache ? "還沒有這一類的專案。" : "讀取中…"}</p>`}</div>
  ${sec("示範專案", `<p class="note">艾格森蛋餅（早餐店）、艾格森行動攤車、艾格森市集攤位。尺寸、菜單價格與營運數字都是示範用，Logo 與吉祥物是可替換的占位素材。</p><button class="btn" data-act="add-demos">${icon("plus", 16)} 重新加入三個示範專案</button>`, false)}
  ${sec("匯入", `<button class="btn" data-act="import-json">${icon("upload", 16)} 匯入 JSON 專案備份</button><button class="btn" data-act="import-legacy">${icon("upload", 16)} 匯入舊版平面圖（餐飲營運模擬器的 SVG／JSON）</button><p class="note">匯入一律建立新專案，不會覆蓋現有資料。舊版平面圖沒有高度時會先用預設值，並標示「待確認」。</p>`)}
  </div>`;
}

// ───────── 匯出

const exportOpt = { res: "1920x1080", w: 1920, h: 1080, dims: true };

function exportPanel(app: App) {
  const mode = app.p.mode;
  const items: [string, string, string][] = [
    ["plan", "2D 平面位置圖 PNG", "plan"],
    ["view", "3D 空間模擬圖 PNG（目前視角）", "cube"],
    ["iso", "3D 鳥瞰圖 PNG", "cube"],
    ...(mode === "interior" ? ([["front", "店面正面模擬圖", "store"], ["interior", "店面室內模擬圖", "eye"]] as [string, string, string][]) : []),
    ...(mode === "cart" || mode === "arcade" ? ([["cart-front", mode === "arcade" ? "騎樓攤車正面圖" : "攤車正面圖", "store"], ["cart-side", "攤車側面圖", "chevr"]] as [string, string, string][]) : []),
    ...(mode === "booth" ? ([["front", "攤位正面圖", "store"]] as [string, string, string][]) : []),
    ["brand", "品牌 Logo 配置圖", "brand"],
  ];
  return `${head("匯出設計提案", "圖片會隱藏按鈕、格線與選取框")}<div class="dbody">
  ${sec("圖片尺寸", `<div class="chips">${RES_PRESETS.map((r) => `<button class="chip ${exportOpt.res === r.key ? "on" : ""}" data-act="res" data-k="${r.key}">${r.name}</button>`).join("")}</div>
    ${exportOpt.res === "custom" ? `<div class="grid2">${num(app, "exp.w", "寬", exportOpt.w, { raw: true, suffix: "px" })}${num(app, "exp.h", "高", exportOpt.h, { raw: true, suffix: "px" })}</div>` : ""}
    ${chk("exp.dims", "平面圖保留尺寸標註", exportOpt.dims)}`)}
  ${sec("圖片", items.map(([k, n, ic]) => `<button class="row-btn" data-act="export-png" data-k="${k}">${icon(ic, 18)}<span>${n}</span>${icon("download", 16)}</button>`).join(""))}
  ${sec("文件與資料", `
    <button class="row-btn" data-act="export-pdf">${icon("file", 18)}<span>A4 PDF 設計提案書</span>${icon("download", 16)}</button>
    <button class="row-btn" data-act="export-csv">${icon("list", 18)}<span>設備尺寸清單（CSV，可用 Excel 開啟）</span>${icon("download", 16)}</button>
    <button class="row-btn" data-act="export-json">${icon("save", 18)}<span>JSON 專案完整備份（含圖片）</span>${icon("download", 16)}</button>
    <button class="row-btn" data-act="export-legacy">${icon("route", 18)}<span>給原本餐飲營運模擬器的平面圖</span>${icon("download", 16)}</button>`)}
  <p class="disclaimer">本圖為空間規劃及設計溝通示意，實際施工尺寸、機電、給排水、排煙及法規需求，仍須由相關專業人員現場確認。</p>
  </div>`;
}

const PANEL_RENDER: Record<PanelKey, (app: App) => string> = {
  space: spacePanel,
  equip: (app) =>
    trackOf(app.p.mode) === "shop"
      ? libPanel(app, "設備", ["廚房設備", "營業設備"])
      : libPanel(app, "周邊物件", ["攤車周邊", "攤車與市集", "室內家具"], (c) => c.mount === "floor" && c.type !== "cart" && !["sofa", "bar", "partition"].includes(c.type)).replace('<div class="dbody">', `<div class="dbody">${app.p.mode === "arcade" ? sec("擺設範本", arcadeLayoutCards(), false) : ""}`),
  deck: (app) => deckPanel(app),
  furn: (app) => libPanel(app, "家具", ["室內家具"]),
  decor: (app) => libPanel(app, "裝潢", ["裝潢物件", "區域"]),
  brand: brandPanel,
  material: materialPanel,
  facade: facadePanel,
  light: lightPanel,
  assets: assetsPanel,
  schemes: schemesPanel,
  checks: checksPanel,
  projects: projectsPanel,
  export: exportPanel,
};

// ───────── 繫結：縮圖、圖片、拖曳

export function bindPanel(app: App, root: HTMLElement) {
  if (root.id === "app") {
    if (root.dataset.bound) return;
    root.dataset.bound = "1";
    root.addEventListener("click", (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>("[data-act],[data-panel]");
      if (!t || (t as HTMLButtonElement).disabled) return;
      if (t.dataset.panel) return app.openPanel(t.dataset.panel as PanelKey);
      if (t.matches("input[type=checkbox]")) return;
      const fn = ACTIONS[t.dataset.act!];
      if (fn) {
        e.preventDefault();
        Promise.resolve(fn(app, t)).catch((err) => app.toast(String(err?.message ?? err), "error", 6000));
      }
    });
    root.addEventListener("change", (e) => {
      const t = e.target as HTMLInputElement;
      if (t.dataset.act && t.matches("input[type=checkbox],select")) {
        const fn = ACTIONS[t.dataset.act];
        if (fn) Promise.resolve(fn(app, t)).catch((err) => app.toast(String(err?.message ?? err), "error"));
        return;
      }
      if (t.dataset.in) applyInput(app, t, false);
    });
    root.addEventListener("input", (e) => {
      const t = e.target as HTMLInputElement;
      if (!t.dataset.in || t.type === "checkbox" || t.tagName === "SELECT") return;
      // 注音、拼音等輸入法選字中：先不要套用（重畫面板會打斷選字），選完字（compositionend）再套用
      if ((e as InputEvent).isComposing || composing.has(t)) return;
      if (t.type === "range") {
        const out = t.parentElement?.querySelector("output");
        if (out) out.textContent = t.value + (out.textContent?.replace(/^[-\d.]+/, "") ?? "");
      }
      applyInput(app, t, true);
    });
    root.addEventListener("compositionstart", (e) => composing.add(e.target as HTMLElement));
    root.addEventListener("compositionend", (e) => {
      const t = e.target as HTMLInputElement;
      composing.delete(t);
      if (t.dataset?.in && t.type !== "checkbox") applyInput(app, t, true);
    });
    root.addEventListener("dragstart", (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>("[data-drag]");
      if (t && e.dataTransfer) {
        e.dataTransfer.setData("text/x-equip", t.dataset.drag!);
        e.dataTransfer.effectAllowed = "copy";
      }
    });
    return;
  }
  hydrate(app, root);
}

/** 正在用輸入法選字的輸入框 */
const composing = new WeakSet<HTMLElement>();

/** 縮圖與上傳圖片的預覽 */
export function hydrate(app: App, root: HTMLElement) {
  const thumbs = $$<HTMLImageElement>("img[data-thumb]", root);
  let i = 0;
  const ctx = { style: app.s.style, brand: app.p.brand, night: false, quality: "mid" as const };
  const step = () => {
    const t0 = performance.now();
    while (i < thumbs.length && performance.now() - t0 < 24) {
      const im = thumbs[i++];
      const url = thumb(im.dataset.thumb!, ctx);
      if (url) im.src = url;
    }
    if (i < thumbs.length) requestAnimationFrame(step);
  };
  if (thumbs.length) requestAnimationFrame(step);
  for (const im of $$<HTMLImageElement>("img[data-img]", root)) {
    loadImageEl(im.dataset.img!).then((el) => {
      if (el) im.src = el.src;
    });
  }
}

// ───────── 輸入

function applyInput(app: App, t: HTMLInputElement, live: boolean) {
  const key = t.dataset.in!;
  const raw = t.type === "checkbox" ? t.checked : t.value;
  const n = parseFloat(String(raw));
  const s = app.s;
  const [ns, ...rest] = key.split(".");
  const f = rest.join(".");
  const edit = (fn: () => void, opts: { panel?: boolean; fields?: boolean } = {}) => {
    app.begin();
    fn();
    if (!live) app.commit();
    app.changed({ panel: opts.panel && !live, fields: opts.fields });
  };
  if (facadeInput(app, ns, f, raw, n, live)) return;
  switch (ns) {
    case "ho": {
      // 交接清單：確認高度、離地高度
      const [id, field] = f.split(".");
      const o = byId(s, id);
      if (!o || !Number.isFinite(n) || n < 0) return;
      return edit(() => {
        if (field === "h" && n > 0) o.h = n / 100;
        if (field === "y") o.y = n / 100;
        o.needsCheck = false;
        restack(s, o);
      }, { fields: true });
    }
    case "o": {
      const o = app.sel ? byId(s, app.sel) : undefined;
      if (!o) return;
      // 只是數值改變：更新欄位就好，不重畫面板（名稱、尺寸、位置、顏色…）
      return edit(() => setObjField(app, o, f, raw, n, live), { fields: !["stationId", "material"].includes(f) });
    }
    case "op": {
      const o = app.sel ? byId(s, app.sel) : undefined;
      if (!o) return;
      return edit(() => {
        o.props = { ...(o.props ?? {}), [f]: t.type === "checkbox" ? raw : t.type === "number" ? n : raw };
        if (f === "wheels") o.props.wheels = n;
      }, { fields: true });
    }
    case "d": {
      const d = app.selDecal ? s.decals.find((x) => x.id === app.selDecal) : undefined;
      if (!d) return;
      return edit(() => {
        if (f === "u" || f === "v" || f === "opacity") (d as any)[f] = Math.max(0, Math.min(1, n / 100));
        else if (f === "w" && n > 0) d.w = fromU(app, n);
        else if (f === "rot") d.rot = n || 0;
        else if (f === "name") d.name = String(raw);
        else if (f === "keep") d.keep = !!raw;
        else if (f === "face") d.face = raw as Face;
      }, { fields: f !== "face" });
    }
    case "sp":
      return spaceInput(app, f, n, live);
    case "poly": {
      const [i, j] = f.split(".").map(Number);
      return edit(() => {
        if (!s.space.poly.length) s.space.poly = polyOf(s).map((p) => [...p] as [number, number]);
        s.space.poly[i][j] = fromU(app, n);
      });
    }
    case "b":
      return edit(() => {
        (app.p.brand as any)[f] = raw;
      });
    case "st":
      return edit(() => {
        const st = s.style as any;
        if (f === "brightness") st.brightness = n / 100;
        else if (f === "glassOpacity") st.glassOpacity = n / 100;
        else if (f === "temp") st.temp = n;
        else st[f] = raw;
      });
    case "ops":
      return edit(() => {
        const o = s.ops as any;
        if (f === "includeMove") o.includeMove = !!raw;
        else if (f === "ordersPerDay") o.ordersPerDay = Number.isFinite(n) && n > 0 ? n : null;
        else if (Number.isFinite(n)) o[f] = Math.max(f === "staff" || f === "tripsPerLeg" ? 1 : 0.01, n);
      });
    case "chk":
      return edit(() => {
        if (!Number.isFinite(n)) return;
        (s.checks as any)[f] = f === "detour" ? n : fromU(app, n);
      });
    case "sch":
      return edit(() => {
        if (f === "name") s.name = String(raw);
        if (f === "reno") s.renoBudget = Number.isFinite(n) ? n : null;
        if (f === "note") s.note = String(raw);
      });
    case "p":
      return edit(() => {
        app.p.name = String(raw);
        $("#proj-name").textContent = app.p.name;
      });
    case "set":
      if (f === "grid") {
        app.settings.grid = n;
        app.p2.opts.grid = n;
        saveSettings(app.settings);
        app.p2.render();
        app.status();
      }
      if (f === "placeAlert") {
        app.settings.placeAlert = !!raw;
        saveSettings(app.settings);
      }
      if (f === "quality") {
        app.settings.quality = raw as any;
        saveSettings(app.settings);
        app.s3?.setQuality(raw as any);
      }
      return;
    case "snap":
      (app.snap as any)[f] = !!raw;
      return;
    case "plan":
      app.p2.opts.showDims = !!raw;
      app.p2.render();
      return;
    case "s3":
      if (app.s3) {
        app.s3.cutaway = raw ? "auto" : "off";
        app.s3.updateCutaway();
      }
      return;
    case "lib": {
      // 離開搜尋框（點清單裡的設備）時也會觸發，字沒變就不要重畫，否則點擊會落空
      if (libQuery === String(raw)) return;
      libQuery = String(raw);
      // 只換掉下面的設備清單，搜尋框本身不重畫（才不會打斷輸入法、游標也不會跳）
      const d = $("#drawer");
      const cur = d.querySelector(".lib");
      if (cur && app.panel) {
        const tmp = document.createElement("div");
        tmp.innerHTML = renderPanel(app, app.panel);
        const nl = tmp.querySelector<HTMLElement>(".lib");
        if (nl) {
          cur.replaceWith(nl);
          hydrate(app, nl);
          return;
        }
      }
      app.renderDrawer();
      setTimeout(() => {
        const i = $<HTMLInputElement>("#drawer [data-in='lib.q']");
        i?.focus();
        i?.setSelectionRange(i.value.length, i.value.length);
      });
      return;
    }
    case "cf":
      if (["w", "d", "h"].includes(f)) (draft as any)[f] = fromU(app, n);
      else (draft as any)[f] = raw;
      return;
    case "exp":
      if (f === "dims") exportOpt.dims = !!raw;
      else if (Number.isFinite(n)) (exportOpt as any)[f] = Math.max(64, Math.min(4096, Math.round(n)));
      return;
    case "menu":
      return menuInput(app, f, raw, t);
  }
}

function setObjField(app: App, o: SObj, f: string, raw: unknown, n: number, live: boolean) {
  const s = app.s;
  if (["x", "z"].includes(f) && Number.isFinite(n)) {
    const v = fromU(app, n);
    const dx = f === "x" ? v - o.x : 0;
    const dz = f === "z" ? v - o.z : 0;
    o.x += dx;
    o.z += dz;
    for (const c of s.objects.filter((c) => c.parentId === o.id)) { c.x += dx; c.z += dz; }
    if (!live) settle(s, o);
  } else if (["w", "d", "h"].includes(f) && n > 0) {
    (o as any)[f] = fromU(app, n);
    if (f === "h") restack(s, o);
    o.needsCheck = false;
  } else if (f === "y" && Number.isFinite(n)) {
    o.y = fromU(app, n);
    restack(s, o);
  } else if (f === "rot" && Number.isFinite(n)) {
    const d = n - o.rot;
    o.rot = ((n % 360) + 360) % 360;
    for (const c of s.objects.filter((c) => c.parentId === o.id)) {
      const r = (d * Math.PI) / 180;
      const lx = c.x - o.x;
      const lz = c.z - o.z;
      c.x = o.x + lx * Math.cos(r) - lz * Math.sin(r);
      c.z = o.z + lx * Math.sin(r) + lz * Math.cos(r);
      c.rot = (((c.rot + d) % 360) + 360) % 360;
    }
  } else if (f === "price") o.price = Number.isFinite(n) ? n : undefined;
  else if (f === "stationId") o.stationId = raw ? String(raw) : null;
  else if (f === "color" || f === "color2") (o as any)[f] = String(raw);
  else if (f === "material") o.material = raw ? String(raw) : undefined;
  else if (f === "texture") o.texture = raw ? String(raw) : undefined;
  else if (f === "name") o.name = String(raw);
  else if (f === "locked" || f === "hidden") (o as any)[f] = !!raw;
}

function spaceInput(app: App, f: string, n: number, live: boolean) {
  const s = app.s;
  const sp = s.space;
  if (!Number.isFinite(n)) return;
  app.begin();
  if (f === "ping") {
    const ratio = sp.w / sp.d;
    const r = sizeFromPing(n, ratio);
    sp.w = r.w;
    sp.d = r.d;
  } else if (f === "ratio") {
    const area = sp.w * sp.d;
    const w = Math.sqrt(area * n);
    sp.w = round(w, 2);
    sp.d = round(area / w, 2);
  } else if (f === "cutw" || f === "cutd") {
    sp.cut = { w: sp.cut?.w ?? sp.w / 2, d: sp.cut?.d ?? sp.d / 3, [f === "cutw" ? "w" : "d"]: fromU(app, n) } as any;
  } else if (n > 0) {
    const v = f === "wall" || f === "h" || f === "outside" ? fromU(app, n) : fromU(app, n);
    (sp as any)[f] = v;
  }
  if (sp.shape === "rect" && app.p.mode !== "interior") sp.poly = [];
  if (!live) {
    // 牆上的物件重新貼牆，掛天花板的物件跟著高度
    for (const o of s.objects) if (["wall", "facade", "opening", "ceiling"].includes(mountOf(o))) settle(s, o);
    app.commit();
  }
  app.changed({ panel: !live });
}

// ───────── 動作

type Act = (app: App, el: HTMLElement) => void | Promise<void>;

const ACTIONS: Record<string, Act> = {
  ...FACADE_ACTIONS,
  panel: (app, el) => app.openPanel(el.dataset.k as PanelKey),
  "close-drawer": (app) => app.closeDrawer(),
  home: (app) => app.goHome(),
  "next-step": (app) => app.nextStep(),
  save: (app) => app.saveNow().then(() => app.toast("已儲存到這台裝置", "ok", 1500)),
  undo: (app) => app.undo(),
  redo: (app) => app.redo(),
  view: (app, el) => {
    app.view = el.dataset.k as any;
    app.applyView();
  },
  mode: (app) => {
    app.editMode = !app.editMode;
    if (app.s3) {
      app.s3.editMode = app.editMode;
      app.s3.updateSelection();
    }
    app.p2.editMode = app.editMode;
    document.body.classList.toggle("viewing", !app.editMode);
    const b = $("#btn-mode");
    b.innerHTML = app.editMode ? `${icon("eye")}<span>預覽</span>` : `${icon("pencil")}<span>編輯</span>`;
    if (!app.editMode) {
      app.closeDrawer();
      app.toast("觀看模式：只能旋轉、縮放畫面，不會誤動到設備。按「編輯」回到編輯。", "info", 3500);
    }
    app.renderPropsPanel();
    app.p2.render();
  },
  help: (app) => showTutorial(app),
  z2d: (app, el) => app.p2.zoomBy(el.dataset.k === "in" ? 1.25 : 0.8),
  fit2d: (app) => app.p2.fit(),
  multi: (app) => {
    app.p2.multiMode = !app.p2.multiMode;
    $("#btn-multi").classList.toggle("on", app.p2.multiMode);
    app.toast(app.p2.multiMode ? "多選模式：點選多個設備，拖曳其中一個可以一起移動。" : "已關閉多選模式", "info", 2500);
  },
  cam: (app, el) => {
    app.s3?.setPreset(el.dataset.k as CamPreset);
    if (app.view === "2d") {
      app.view = isMobile() ? "3d" : "split";
      app.applyView();
    }
    app.renderCamBar();
    if (app.panel === "light") app.renderDrawer();
  },
  night: (app) => {
    app.s3?.setNight(!app.s3.night);
    app.renderCamBar();
  },
  daynight: (app, el) => {
    app.s3?.setNight(el.dataset.k === "night");
    app.renderCamBar();
    app.renderDrawer();
  },
  rstyle: (app) => {
    app.s3?.setStyle(app.s3.style === "mini" ? "real" : "mini");
    app.renderCamBar();
  },
  "render-style": (app, el) => {
    app.s3?.setStyle(el.dataset.k as any);
    app.renderCamBar();
    app.renderDrawer();
  },
  full: () => {
    const el = $("#pane3d");
    if (document.fullscreenElement) document.exitFullscreen();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => document.body.classList.toggle("pseudo-full"));
    else document.body.classList.toggle("pseudo-full");
  },
  walk: (app, el) => {
    const k = el.dataset.k;
    if (k === "f") app.s3?.walkMove(0.4, 0);
    if (k === "b") app.s3?.walkMove(-0.4, 0);
    if (k === "l") app.s3?.walkTurn(0.25);
    if (k === "r") app.s3?.walkTurn(-0.25);
  },
  "grid-toggle": (app, el) => {
    app.p2.opts.showGrid = (el as HTMLInputElement).checked;
    app.p2.render();
  },
  "grid-size": (app, el) => {
    app.settings.grid = parseFloat((el as HTMLSelectElement).value);
    app.p2.opts.grid = app.settings.grid;
    saveSettings(app.settings);
    app.p2.render();
  },
  unit: (app, el) => {
    app.settings.unit = el.dataset.k as any;
    app.p2.opts.unit = app.settings.unit;
    saveSettings(app.settings);
    app.refreshAll();
  },
  shape: (app, el) => {
    const k = el.dataset.k!;
    app.mutate(() => {
      const sp = app.s.space;
      if (k === "square") {
        sp.shape = "rect";
        sp.d = sp.w;
      } else if (k === "L") {
        sp.shape = "L";
        sp.cut = sp.cut ?? { w: round(sp.w / 2, 2), d: round(sp.d / 3, 2) };
      } else if (k === "custom") {
        sp.poly = polyOf(app.s).map((p) => [...p] as [number, number]);
        sp.shape = "custom";
      } else sp.shape = "rect";
      for (const o of app.s.objects) if (["wall", "facade", "opening"].includes(mountOf(o))) settle(app.s, o);
    }, { panel: true });
    app.p2.fit();
  },
  "poly-add": (app) =>
    app.mutate(() => {
      const p = app.s.space.poly;
      const a = p[p.length - 1];
      const b = p[0];
      p.push([round((a[0] + b[0]) / 2, 2), round((a[1] + b[1]) / 2, 2)]);
    }, { panel: true }),
  "poly-del": (app, el) => app.mutate(() => app.s.space.poly.splice(+el.dataset.k!, 1), { panel: true }),
  "booth-size": (app, el) =>
    app.mutate(() => {
      const w = +el.dataset.w!;
      const d = +el.dataset.d!;
      app.s.space.w = w;
      app.s.space.d = d;
      const tent = app.s.objects.find((o) => o.type === "tent");
      if (tent) Object.assign(tent, { x: w / 2, z: d / 2, w: Math.min(w, tent.w > 3.1 ? w : 3), d: Math.min(d, 3) });
      app.p.kind = `${w}×${d}公尺`;
    }, { panel: true }),
  layer: (app, el) => {
    const k = el.dataset.k!;
    const on = (el as HTMLInputElement).checked;
    if (on) app.p2.opts.hiddenCats.delete(k);
    else app.p2.opts.hiddenCats.add(k);
    app.p2.render();
  },
  add: (app, el) => void app.addObject(el.dataset.k!),
  "lib-cat": (app, el) => {
    libCat = el.dataset.k ?? "";
    app.renderDrawer();
  },
  "sel-type": (app, el) => {
    const o = app.s.objects.find((x) => x.type === el.dataset.k);
    if (o) app.select(o.id);
    else app.toast("場景中還沒有這個物件。", "warn");
  },
  // 物件屬性
  "rot+": (app) => app.rotateBy(90),
  "rot-": (app) => app.rotateBy(-90),
  dup: (app) => app.duplicate(),
  del: (app) => app.remove(),
  select: (app, el) => app.select(el.dataset.k!),
  "deck-del": (app, el) => {
    app.select(el.dataset.k!);
    app.remove();
    app.renderDrawer();
  },
  lock: (app) => {
    const o = app.sel ? byId(app.s, app.sel) : undefined;
    if (o) app.mutate(() => (o.locked = !o.locked));
  },
  hide: (app) => {
    const o = app.sel ? byId(app.s, app.sel) : undefined;
    if (o) app.mutate(() => (o.hidden = !o.hidden));
  },
  focus: (app) => {
    if (app.sel) app.s3?.focus(app.sel);
  },
  "confirm-h": (app) => {
    const o = app.sel ? byId(app.s, app.sel) : undefined;
    if (o) app.mutate(() => (o.needsCheck = false));
  },
  "confirm-all": (app) => app.mutate(() => app.s.objects.forEach((o) => (o.needsCheck = false))),
  deselect: (app) => app.select(null),
  "sign-style": (app, el) => {
    const o = app.sel ? byId(app.s, app.sel) : undefined;
    if (o) app.mutate(() => (o.props = { ...(o.props ?? {}), style: el.dataset.k }));
  },
  "logo-pos": (app, el) => {
    const o = app.sel ? byId(app.s, app.sel) : undefined;
    if (o) app.mutate(() => (o.props = { ...(o.props ?? {}), logo: el.dataset.k }));
  },
  "obj-texture": async (app, el) => {
    const o = app.sel ? byId(app.s, app.sel) : undefined;
    if (!o) return;
    const framed = FRAMED.has(o.type) || o.type === "sign";
    const r = await cropImage({ title: o.type === "sign" ? "招牌圖片" : framed ? "相框照片" : "正面圖片", imageId: el.dataset.k === "re" ? o.props?.srcImg : undefined, shape: (el.dataset.shape as CropShape) || o.props?.shape || (framed ? "rect" : "orig") });
    if (!r) return;
    imgCache = null;
    app.mutate(() => {
      if (o.type === "sign") o.props = { ...(o.props ?? {}), style: "picture" };
      applyPicture(o, r, { top: app.s.space.h + (mountOf(o) === "facade" ? 0.3 : 0) });
    });
  },
  "obj-brandcolor": (app, el) => {
    const ids = app.selIds();
    if (!ids.length) return;
    app.mutate(() => {
      for (const id of ids) {
        const o = byId(app.s, id);
        if (o) o[el.dataset.f === "2" ? "color2" : "color"] = el.dataset.k;
      }
    });
  },
  "obj-color-reset": (app) => {
    const ids = app.selIds();
    app.mutate(() => {
      for (const id of ids) {
        const o = byId(app.s, id);
        if (o) {
          o.color = undefined;
          o.color2 = undefined;
        }
      }
    });
    app.toast("已改回設備原本的顏色。", "ok");
  },
  "obj-texture-clear": (app) => {
    const o = app.sel ? byId(app.s, app.sel) : undefined;
    if (o) app.mutate(() => (o.texture = undefined));
  },
  // 貼圖
  "sel-decal": (app, el) => app.selectDecal(el.dataset.k!),
  "decal-center": (app, el) => {
    const d = app.s.decals.find((x) => x.id === app.selDecal);
    if (d) app.mutate(() => (el.dataset.k === "h" ? (d.u = 0.5) : (d.v = 0.5)));
  },
  "decal-fit": (app) => {
    const d = app.s.decals.find((x) => x.id === app.selDecal);
    if (!d) return;
    const o = byId(app.s, d.targetId);
    const fw = o ? (d.face === "left" || d.face === "right" ? o.d : o.w) : 2;
    const fh = o ? (d.face === "top" ? o.d : o.h) : app.s.space.h * 0.6;
    const ar = imageRec(d.imageId) ? imageRec(d.imageId)!.w / imageRec(d.imageId)!.h : d.aspect;
    app.mutate(() => {
      d.w = round(Math.min(fw * 0.9, fh * 0.9 * ar), 3);
      d.u = 0.5;
      d.v = 0.5;
      d.rot = 0;
    });
  },
  "decal-ratio": (app, el) => {
    const d = app.s.decals.find((x) => x.id === app.selDecal);
    if (d) app.mutate(() => (d.w = round(d.w * (el.dataset.k === "up" ? 1.1 : 1 / 1.1), 3)));
  },
  "decal-replace": async (app) => {
    const d = app.s.decals.find((x) => x.id === app.selDecal);
    if (!d) return;
    const f = await pickFile("image/png,image/jpeg,image/webp");
    if (!f) return;
    const r = await importImage(f, f.name, "photo");
    imgCache = null;
    app.mutate(() => {
      d.imageId = r.id;
      d.aspect = r.w / r.h;
    });
  },
  "decal-del": (app) => {
    if (app.selDecal) app.removeDecal(app.selDecal);
  },
  "pick-img": (app, el) => {
    const id = el.dataset.k!;
    const rec = imageRec(id);
    app.startPick(id, el.dataset.name || "圖片", rec ? rec.w / rec.h : 1);
  },
  "cancel-pick": (app) => app.cancelPick(),
  "quick-logo": (app, el) => quickLogo(app, el.dataset.k!),
  "brand-upload": async (app, el) => {
    const kind = el.dataset.k as "logo" | "mascot" | "menu" | "poster";
    const f = await pickFile("image/png,image/jpeg,image/webp");
    if (!f) return;
    const r = await importImage(f, `${{ logo: "Logo", mascot: "吉祥物", menu: "菜單", poster: "海報" }[kind]}－${f.name}`, kind);
    imgCache = null;
    const key = `${kind}Id` as "logoId";
    const old = app.p.brand[key];
    app.mutate(() => {
      app.p.brand[key] = r.id;
      // 已貼上的舊 Logo／菜單一起換成新圖
      if (old) for (const d of app.s.decals) if (d.imageId === old) { d.imageId = r.id; d.aspect = r.w / r.h; }
      if (old) for (const o of app.s.objects) if (o.texture === old) o.texture = r.id;
    }, { panel: true });
    app.toast(old ? "已更換，場景中使用舊圖的位置也一起更新了。" : "已上傳。可以按「貼到 3D」或「快速張貼」。", "ok", 3500);
  },
  "brand-clear": (app, el) => {
    const key = `${el.dataset.k}Id` as "logoId";
    app.mutate(() => (app.p.brand[key] = undefined), { panel: true });
  },
  "menu-editor": (app) => openMenuEditor(app),
  "menu-gen": (app) => generateMenu(app),
  "menu-add-cat": (app) => {
    menuDraft.cats.push({ name: "新分類", items: [{ name: "品名", price: "" }] });
    openMenuEditor(app);
  },
  "menu-add-item": (app, el) => {
    menuDraft.cats[+el.dataset.k!].items.push({ name: "品名", price: "" });
    openMenuEditor(app);
  },
  "menu-del-item": (app, el) => {
    const [c, i] = el.dataset.k!.split(".").map(Number);
    menuDraft.cats[c].items.splice(i, 1);
    openMenuEditor(app);
  },
  "menu-del-cat": (app, el) => {
    menuDraft.cats.splice(+el.dataset.k!, 1);
    openMenuEditor(app);
  },
  "close-modal": (app) => app.closeModal(),
  step: (app, el) => goStep(app, el.dataset.k as StepKey),
  handoff: (app) => openHandoff(app),
  "handoff-go": (app, el) => confirmHandoff(app, (el.dataset.k as StepKey) || "3d"),
  "brand-apply": (app) => openBrandApply(app),
  "brand-apply-go": (app) => doBrandApply(app),
  // 材質
  style: (app, el) => {
    const k = el.dataset.k!;
    const preset = STYLES.find((s) => s.key === k)!;
    app.mutate(() => {
      const keep = { brightness: app.s.style.brightness };
      app.s.style = { ...clone(preset.s), ...keep };
      if (k === "brand") {
        app.s.style.wallColor = app.p.brand.accent;
        app.s.style.furnColor = app.p.brand.secondary;
        app.s.style.woodColor = "#c5a47e";
      }
    }, { panel: true });
    app.toast(`已套用「${preset.name}」。設備位置、尺寸與品牌貼圖都保留。`, "ok", 2500);
  },
  // 視角
  "save-view": (app) => {
    if (!app.s3) return;
    const name = prompt("視角名稱", `視角 ${app.p.views.length + 1}`);
    if (!name) return;
    app.p.views.push({ id: uid("v"), name, ...app.s3.getView() });
    app.scheduleSave();
    app.renderDrawer();
  },
  "apply-view": (app, el) => {
    const v = app.p.views.find((x) => x.id === el.dataset.k);
    if (v) app.s3?.setView(v);
  },
  "del-view": (app, el) => {
    app.p.views = app.p.views.filter((x) => x.id !== el.dataset.k);
    app.scheduleSave();
    app.renderDrawer();
  },
  "export-legacy": (app) => {
    const { data, skipped } = schemeToLegacy(app.p, app.s);
    download(`${fileBase(app.p.brand.nameEn, "flowlab-plan")}.json`, JSON.stringify(data, null, 1), "application/json");
    app.toast(`已下載。可以在原本的餐飲營運模擬器「匯入平面圖」。${skipped.length ? `桌上型與掛牆物件（${skipped.length} 項）不在舊格式中，已略過。` : ""}`, "ok", 6000);
  },
  // 素材
  "asset-upload": async (app) => {
    const f = await pickFile("image/png,image/jpeg,image/webp");
    if (!f) return;
    await importImage(f, f.name, "photo");
    imgCache = null;
    app.renderDrawer();
  },
  "img-del": async (app, el) => {
    const id = el.dataset.k!;
    const used = app.p.schemes.some((s) => s.decals.some((d) => d.imageId === id) || s.objects.some((o) => o.texture === id)) || Object.values(app.p.brand).includes(id);
    if (used && !confirm("這張圖片正在目前專案中使用，刪除後那些位置會變成空白。確定刪除？")) return;
    await deleteImage(id);
    forgetImage(id);
    imgCache = null;
    app.renderDrawer();
    app.s3?.rebuild(true);
  },
  "img-as-texture": (app, el) => {
    const o = app.sel ? byId(app.s, app.sel) : undefined;
    if (!o) return app.toast("請先選取一個設備或看板。", "warn");
    cropImage({ title: "正面圖片", imageId: el.dataset.k, shape: o.props?.shape || (FRAMED.has(o.type) || o.type === "sign" ? "rect" : "orig") }).then((r) => {
      if (!r) return;
      imgCache = null;
      app.mutate(() => {
        if (o.type === "sign") o.props = { ...(o.props ?? {}), style: "picture" };
        applyPicture(o, r, { top: app.s.space.h + (mountOf(o) === "facade" ? 0.3 : 0) });
      });
    });
  },
  "cf-photo": async (app) => {
    const f = await pickFile("image/png,image/jpeg,image/webp");
    if (!f) return;
    const r = await importImage(f, `設備照片－${f.name}`, "photo");
    draft.texture = r.id;
    imgCache = null;
    app.renderDrawer();
  },
  "cf-glb": async (app) => {
    const f = await pickFile(".glb,model/gltf-binary");
    if (!f) return;
    if (f.size > 30 * 1024 * 1024) throw new Error("GLB 檔案太大（超過 30MB），請先簡化模型。");
    const rec: ImageRec = { id: uid("glb"), name: f.name, kind: "glb", w: 0, h: 0, type: "model/gltf-binary", blob: f, createdAt: new Date().toISOString() };
    await putImage(rec);
    draft.glbId = rec.id;
    app.renderDrawer();
    app.toast("已載入 GLB，加入場景時會依你設定的長寬高縮放。", "ok");
  },
  "cf-add": (app) => {
    const o = app.addObject("custom", undefined, undefined, { name: draft.name, w: draft.w, d: draft.d, h: draft.h, color: draft.color, material: draft.material, texture: draft.texture, cat: "我的設備", props: { mount: draft.mount, glbId: draft.glbId, platform: false } });
    void o;
  },
  "cf-save": async (app) => {
    const e: MyEquip = { id: uid("me"), name: draft.name, w: draft.w, d: draft.d, h: draft.h, color: draft.color, material: draft.material, mount: draft.mount, texture: draft.texture, glbId: draft.glbId };
    await putEquip(e);
    equipCache = null;
    app.renderDrawer();
    app.toast("已儲存為我的設備。", "ok");
  },
  "add-my": async (app, el) => {
    const e = (equipCache ?? (await allEquip())).find((x) => x.id === el.dataset.k);
    if (e) app.addObject("custom", undefined, undefined, { name: e.name, w: e.w, d: e.d, h: e.h, color: e.color, material: e.material, texture: e.texture, cat: "我的設備", props: { mount: e.mount, glbId: e.glbId } });
  },
  "del-my": async (app, el) => {
    await deleteEquip(el.dataset.k!);
    equipCache = null;
    app.renderDrawer();
  },
  // 方案
  scheme: (app, el) => app.switchScheme(el.dataset.k!),
  "scheme-copy": (app) => {
    const c = app.cloneScheme(`${app.s.name}（複製）`);
    app.toast(`已建立「${c.name}」，修改它不會影響原本的方案。`, "ok");
  },
  "scheme-new": (app) => {
    const name = prompt("新方案名稱", `方案${String.fromCharCode(65 + app.p.schemes.length)}`);
    if (name) app.cloneScheme(name);
  },
  "scheme-del": (app, el) => {
    const s = app.p.schemes.find((x) => x.id === el.dataset.k);
    if (!s || app.p.schemes.length <= 1 || !confirm(`刪除方案「${s.name}」？`)) return;
    app.mutate(() => {
      app.p.schemes = app.p.schemes.filter((x) => x.id !== s.id);
      if (app.p.active === s.id) app.p.active = app.p.schemes[0].id;
    }, { panel: true });
    app.refreshAll();
  },
  "scheme-thumbs": async (app) => {
    if (!app.s3) return;
    const cur = app.p.active;
    for (const s of app.p.schemes) {
      app.p.active = s.id;
      app.s3.setData(app.p, s);
      const url = app.s3.captureView("iso", 480, 300);
      const blob = await dataURLToBlob(url);
      const id = s.thumbId ?? uid("img");
      await putImage({ id, name: `${s.name} 縮圖`, kind: "thumb", w: 480, h: 300, type: "image/png", blob, createdAt: new Date().toISOString() });
      forgetImage(id);
      s.thumbId = id;
    }
    app.p.active = cur;
    app.refreshAll();
    app.scheduleSave();
  },
  // 檢查
  locate: (app, el) => {
    const i = app.issues[+el.dataset.k!];
    if (!i) return;
    if (i.ids.length) {
      app.select(i.ids[0]);
      app.s3?.focus(i.ids[0]);
    }
    if (isMobile()) app.closeDrawer();
  },
  // 專案
  "new-project": (app) => openNewProjectFor(app, app.p.mode),
  "np-mode": (app, el) => openNewProjectFor(app, el.dataset.k as Mode),
  "np-create": async (app) => createProject(app),
  "open-project": async (app, el) => {
    const p = (projCache ?? []).find((x) => x.id === el.dataset.k);
    if (!p) return;
    await app.saveNow();
    projCache = null;
    app.open(p);
    app.closeDrawer();
  },
  "del-project": async (app, el) => {
    const p = (projCache ?? []).find((x) => x.id === el.dataset.k);
    if (!p || !confirm(`刪除專案「${p.name}」？刪除後無法復原（建議先匯出備份）。`)) return;
    await app.removeProject(p.id);
    projCache = null;
    app.renderDrawer();
  },
  "save-as": async (app) => {
    const name = prompt("另存新檔名稱", `${app.p.name}（副本）`);
    if (!name) return;
    await app.saveNow();
    const c = asNewProject(app.p);
    c.name = name;
    c.demo = false;
    await putProject(c);
    projCache = null;
    app.open(c);
    app.renderDrawer();
    app.toast("已另存新檔，接下來的修改只會影響新專案。", "ok");
  },
  "add-demos": async (app) => {
    const list = await app.createDemos();
    projCache = null;
    app.open(list[0]);
    app.renderDrawer();
  },
  "import-json": async (app) => importJson(app),
  "import-legacy": async (app) => importLegacy(app),
  // 匯出
  res: (app, el) => {
    exportOpt.res = el.dataset.k!;
    const r = RES_PRESETS.find((x) => x.key === exportOpt.res);
    if (r && r.w) Object.assign(exportOpt, { w: r.w, h: r.h });
    app.renderDrawer();
  },
  "export-png": async (app, el) => exportPng(app, el.dataset.k!, exportOpt),
  "export-pdf": async (app) => exportPdf(app),
  "export-csv": (app) => exportCsv(app),
  "export-json": async (app) => exportJson(app),
};

function moveSeq(app: App, id: string, d: number) {
  const q = app.s.ops.sequence;
  const i = q.indexOf(id);
  const j = i + d;
  if (i < 0 || j < 0 || j >= q.length) return;
  [q[i], q[j]] = [q[j], q[i]];
}

// ───────── 快速張貼 Logo

function quickLogo(app: App, key: string) {
  const b = app.p.brand;
  if (!b.logoId) return app.toast("請先上傳品牌 Logo。", "warn");
  const t = QUICK_TARGETS.find((x) => x.key === key)!;
  const rec = imageRec(b.logoId);
  const aspect = rec ? rec.w / rec.h : 1;
  if (t.wall) {
    if (!app.s.space.walls) return app.toast("攤車與市集模式沒有牆面。", "warn");
    const es = polyOf(app.s).length;
    void es;
    // 外牆：店面正面那道牆；室內：後牆
    const poly = polyOf(app.s);
    let idx = 0;
    let best = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % poly.length];
      const z = (a[1] + c[1]) / 2;
      const score = t.wall === "out" ? z : -z;
      if (Math.abs(a[1] - c[1]) < 0.01 && score > best) { best = score; idx = i; }
    }
    app.addDecal({ targetId: `wall:${idx}`, face: t.wall === "out" ? "back" : "front", u: t.wall === "out" ? 0.82 : 0.5, v: t.wall === "out" ? 0.5 : 0.6, w: 0.7, aspect, rot: 0, opacity: 1, imageId: b.logoId, name: `${t.name} Logo`, keep: true });
    return;
  }
  const o = app.s.objects.find((x) => t.types.includes(x.type) && !x.hidden);
  if (!o) return app.toast(`場景中沒有「${t.name}」，請先從設備庫加入。`, "warn", 3500);
  const fw = t.face === "left" || t.face === "right" ? o.d : o.w;
  const fh = t.face === "top" ? o.d : o.h;
  if (key === "sign") {
    app.mutate(() => (o.props = { ...(o.props ?? {}), logo: "left" }));
    app.select(o.id);
    return app.toast("已把 Logo 放進招牌設計（右側面板可以改 Logo 位置）。", "ok");
  }
  app.addDecal({ targetId: o.id, face: t.face, u: 0.5, v: t.face === "top" ? 0.5 : 0.55, w: round(Math.max(0.1, Math.min(fw * 0.55, fh * 0.6 * aspect)), 3), aspect, rot: 0, opacity: 1, imageId: b.logoId, name: `${t.name} Logo`, keep: true });
}

// ───────── 菜單產生器

const menuDraft: MenuData = clone(DEMO_MENU);

function openMenuEditor(app: App) {
  const m = menuDraft;
  app.modal(`<div class="mhead"><h2>簡易菜單產生器</h2><button class="x" data-act="close-modal">${icon("x", 18)}</button></div>
  <div class="mbody menu-ed">
    <div class="grid2">${txt("menu.title", "菜單標題", m.title)}${txt("menu.note", "底部備註", m.note)}</div>
    <div class="grid3">${color("menu.bg", "背景色", m.bg)}${color("menu.fg", "文字色", m.fg)}${color("menu.accent", "推薦標記色", m.accent)}</div>
    ${chk("menu.showLogo", "放上品牌 Logo", m.showLogo)}
    ${m.cats.map((c, ci) => `<div class="mcat"><div class="row"><input type="text" data-in="menu.cat.${ci}" value="${esc(c.name)}" class="grow"><button class="ib" data-act="menu-del-cat" data-k="${ci}">${icon("trash", 14)}</button></div>
      ${c.items.map((it, ii) => `<div class="mitem"><input type="text" data-in="menu.item.${ci}.${ii}.name" value="${esc(it.name)}" placeholder="品名"><input type="text" inputmode="numeric" data-in="menu.item.${ci}.${ii}.price" value="${esc(it.price)}" placeholder="價格"><label class="chk"><input type="checkbox" data-in="menu.item.${ci}.${ii}.star" ${it.star ? "checked" : ""}><span>推薦</span></label><button class="ib" data-act="menu-del-item" data-k="${ci}.${ii}">${icon("x", 14)}</button></div>`).join("")}
      <button class="btn sm" data-act="menu-add-item" data-k="${ci}">${icon("plus", 14)} 品項</button></div>`).join("")}
    <button class="btn sm" data-act="menu-add-cat">${icon("plus", 14)} 分類</button>
    <p class="note"><span class="dev">開發中</span> 品項照片、更多版型</p>
  </div>
  <div class="mfoot"><p class="note">產生的菜單會存進「我的素材」，並設為品牌菜單；場景中的菜單燈箱、立牌會自動換上。</p><button class="btn primary" data-act="menu-gen">${icon("sparkle", 16)} 產生菜單並套用</button></div>`);
}

function menuInput(app: App, f: string, raw: unknown, t: HTMLInputElement) {
  void app;
  void t;
  const parts = f.split(".");
  if (parts[0] === "cat") menuDraft.cats[+parts[1]].name = String(raw);
  else if (parts[0] === "item") {
    const it = menuDraft.cats[+parts[1]].items[+parts[2]];
    (it as any)[parts[3]] = parts[3] === "star" ? !!raw : String(raw);
  } else (menuDraft as any)[parts[0]] = parts[0] === "showLogo" ? !!raw : String(raw);
}

async function generateMenu(app: App) {
  const c = await drawMenu(menuDraft, app.p.brand);
  const r = await canvasToImage(c, `${menuDraft.title}（菜單產生器）`, "menu");
  imgCache = null;
  const old = app.p.brand.menuId;
  app.mutate(() => {
    app.p.brand.menuId = r.id;
    for (const o of app.s.objects) if (["lightbox", "menuboard"].includes(o.type) && (!o.texture || o.texture === old)) o.texture = r.id;
    for (const d of app.s.decals) if (old && d.imageId === old) d.imageId = r.id;
  }, { panel: true });
  app.closeModal();
  app.toast("菜單已產生並套用到燈箱與立牌。也可以在品牌面板按「貼到 3D」貼到牆面或攤車側面。", "ok", 5000);
}

// ───────── 一鍵品牌套用

const APPLY_TARGETS: { key: string; name: string; types: string[] }[] = [
  { key: "sign", name: "招牌（名稱、Logo、品牌色）", types: ["sign", "bladesign", "banner"] },
  { key: "counter", name: "收銀櫃台（品牌色、Logo）", types: ["counter", "pass"] },
  { key: "wall", name: "品牌牆面（Logo 貼在後牆）", types: [] },
  { key: "menu", name: "菜單（燈箱、立牌換成品牌菜單）", types: ["lightbox", "menuboard"] },
  { key: "cart", name: "攤車與桌巾（車身、桌巾品牌色）", types: ["cart", "foodtruck", "booth-table", "backdrop"] },
  { key: "awning", name: "遮雨棚與帳篷（品牌色條紋）", types: ["awning", "tent"] },
];
const applySel = new Set(APPLY_TARGETS.map((t) => t.key));

function openBrandApply(app: App) {
  const s = app.s;
  app.modal(`<div class="mhead"><h2>一鍵品牌套用</h2><button class="x" data-act="close-modal">${icon("x", 18)}</button></div><div class="mbody">
    <div class="brand-prev"><span style="background:${app.p.brand.primary}"></span><span style="background:${app.p.brand.secondary}"></span><span style="background:${app.p.brand.accent}"></span><b>${esc(app.p.brand.nameZh)}</b>${app.p.brand.logoId ? `<img data-img="${app.p.brand.logoId}" alt="">` : "<small>（尚未上傳 Logo）</small>"}</div>
    ${APPLY_TARGETS.map((t) => {
      const n = t.types.length ? s.objects.filter((o) => t.types.includes(o.type)).length : s.space.walls ? 1 : 0;
      return `<label class="chk"><input type="checkbox" data-apply="${t.key}" ${applySel.has(t.key) && n ? "checked" : ""} ${n ? "" : "disabled"}><span>${t.name}<small>${n ? `${n} 個物件` : "場景中沒有"}</small></span></label>`;
    }).join("")}
    <p class="note">勾選「保留」的貼圖不會被覆蓋。套用後不滿意可以按「復原」。</p></div>
    <div class="mfoot"><button class="btn" data-act="close-modal">取消</button><button class="btn primary" data-act="brand-apply-go">${icon("sparkle", 16)} 套用</button></div>`, (el) => hydrate(app, el));
}

function doBrandApply(app: App) {
  const chosen = new Set($$<HTMLInputElement>("#modal [data-apply]").filter((i) => i.checked).map((i) => i.dataset.apply!));
  applySel.clear();
  chosen.forEach((k) => applySel.add(k));
  const b = app.p.brand;
  const s = app.s;
  const rec = b.logoId ? imageRec(b.logoId) : undefined;
  const aspect = rec ? rec.w / rec.h : 1;
  let n = 0;
  app.mutate(() => {
    for (const o of s.objects) {
      if (chosen.has("sign") && ["sign", "bladesign", "banner"].includes(o.type)) {
        o.props = { ...(o.props ?? {}), text: "", bg: bold(b.primary), fg: readableOn(bold(b.primary), b.accent), logo: b.logoId ? (o.type === "bladesign" ? "top" : "left") : "none" };
        if (o.type !== "sign") o.color = bold(b.primary);
        n++;
      }
      if (chosen.has("counter") && ["counter", "pass"].includes(o.type)) {
        o.color = bold(b.primary);
        o.material = "paint";
        if (b.logoId && !s.decals.some((d) => d.targetId === o.id && d.imageId === b.logoId)) s.decals.push({ id: uid("d"), targetId: o.id, face: "front", u: 0.5, v: 0.55, w: round(Math.min(o.w * 0.4, o.h * 0.5 * aspect), 3), aspect, rot: 0, opacity: 1, imageId: b.logoId, name: `${o.name} Logo`, keep: false });
        n++;
      }
      if (chosen.has("menu") && ["lightbox", "menuboard"].includes(o.type) && b.menuId) {
        o.texture = b.menuId;
        n++;
      }
      if (chosen.has("cart") && ["cart", "foodtruck", "booth-table", "backdrop"].includes(o.type)) {
        o.color = bold(b.primary);
        if (o.type === "cart") o.props = { ...(o.props ?? {}), canopyColor: bold(b.secondary) };
        n++;
      }
      if (chosen.has("awning") && ["awning", "tent"].includes(o.type)) {
        if (o.type === "awning") { o.color = bold(b.primary); o.color2 = b.accent; }
        else o.color2 = bold(b.primary);
        n++;
      }
    }
    if (chosen.has("wall") && s.space.walls && b.logoId && !s.decals.some((d) => d.targetId.startsWith("wall:") && d.imageId === b.logoId)) {
      const poly = polyOf(s);
      let idx = 0;
      let best = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const c = poly[(i + 1) % poly.length];
        if (Math.abs(a[1] - c[1]) < 0.01 && (a[1] + c[1]) / 2 < best) { best = (a[1] + c[1]) / 2; idx = i; }
      }
      s.decals.push({ id: uid("d"), targetId: `wall:${idx}`, face: "front", u: 0.5, v: 0.78, w: 0.8, aspect, rot: 0, opacity: 1, imageId: b.logoId, name: "品牌牆 Logo", keep: true });
      n++;
    }
  });
  app.closeModal();
  app.toast(`已套用到 ${n} 處。不滿意可以按「復原」。`, "ok", 4000);
}

// ───────── 新增專案

const np: { mode: Mode; kind: string; name: string; w: number; d: number; h: number } = { mode: "interior", kind: "早餐店", name: "我的新店", w: 4, d: 8, h: 3 };

/** 從首頁或專案面板新增：只列出同一種經營方式的類型 */
export function openNewProjectFor(app: App, mode: Mode) {
  if (np.mode !== mode) {
    np.mode = mode;
    np.kind = KINDS[mode][0];
    if (mode === "booth") Object.assign(np, { w: 3, d: 3 });
    else if (mode === "cart") Object.assign(np, { w: 5, d: 3.6 });
    else if (mode === "arcade") Object.assign(np, { w: 6, d: 3.6, h: 3.2 });
    else Object.assign(np, { w: 4, d: 8, h: 3 });
    np.name = mode === "interior" ? "我的新店" : "我的攤車";
  }
  openNewProject(app);
}

function openNewProject(app: App) {
  const all: [string, string, string, string][] = [
    ["interior", "店面設計", "space", "門面＋店內：早餐店、咖啡廳、餐廳、零售…"],
    ["arcade", "騎樓攤車", "store", "攤車擺在店門口騎樓，搭配桌椅、瓦斯、水桶"],
    ["cart", "夜市／行動攤車", "route", "夜市、路邊、行動餐車"],
    ["booth", "市集／展場攤位", "grid", "帳篷、展示桌、背板、燈串"],
  ];
  const tr = trackOf(np.mode);
  const modes = all.filter(([k]) => trackOf(k as Mode) === tr);
  const kinds = KINDS[np.mode];
  const area = np.w * np.d;
  app.modal(`<div class="mhead"><h2>新增${tr === "shop" ? "店面" : "攤車／展場"}專案</h2><button class="x" data-act="close-modal">${icon("x", 18)}</button></div><div class="mbody">
    ${modes.length > 1 ? `<div class="modes">${modes.map(([k, n, ic, d]) => `<button class="mode-card ${np.mode === k ? "on" : ""}" data-act="np-mode" data-k="${k}">${icon(ic, 26)}<b>${n}</b><small>${d}</small></button>`).join("")}</div>` : ""}
    <label class="fld"><span>類型</span><select id="np-kind">${kinds.map((k) => `<option ${k === np.kind ? "selected" : ""}>${k}</option>`).join("")}</select></label>
    <label class="fld"><span>專案名稱</span><input type="text" id="np-name" value="${esc(np.name)}"></label>
    <div class="grid3"><label class="fld"><span>${np.mode === "booth" ? "攤位寬（公尺）" : np.mode === "cart" ? "場地寬（公尺）" : np.mode === "arcade" ? "騎樓寬（沿店面，公尺）" : "店面寬度（公尺）"}</span><input type="number" step="0.1" id="np-w" value="${np.w}"></label><label class="fld"><span>${np.mode === "booth" ? "攤位深（公尺）" : np.mode === "cart" ? "場地深（公尺）" : np.mode === "arcade" ? "騎樓深（公尺）" : "店面深度（公尺）"}</span><input type="number" step="0.1" id="np-d" value="${np.d}"></label>${np.mode === "interior" || np.mode === "arcade" ? `<label class="fld"><span>${np.mode === "arcade" ? "騎樓淨高" : "室內高度"}（公尺）</span><input type="number" step="0.1" id="np-h" value="${np.h}"></label>` : ""}</div>
    <p class="note">約 ${m2ToPing(area).toFixed(2)} 坪（${area.toFixed(2)} ㎡）。之後都可以在「空間」修改。</p>
  </div><div class="mfoot"><button class="btn" data-act="close-modal">取消</button><button class="btn primary" data-act="np-create">${icon("plus", 16)} 建立</button></div>`, (el) => {
    for (const id of ["np-w", "np-d", "np-h", "np-name", "np-kind"]) {
      const i = el.querySelector<HTMLInputElement>("#" + id);
      i?.addEventListener("change", () => {
        if (id === "np-name") np.name = i.value;
        else if (id === "np-kind") {
          np.kind = i.value;
          const m = /^(\d+)×(\d+)/.exec(i.value);
          if (m) { np.w = +m[1]; np.d = +m[2]; openNewProject(app); }
        } else (np as any)[id.slice(3)] = parseFloat(i.value) || (np as any)[id.slice(3)];
      });
    }
  });
}

async function createProject(app: App) {
  np.name = $<HTMLInputElement>("#np-name")?.value || np.name;
  np.kind = $<HTMLSelectElement>("#np-kind")?.value || np.kind;
  for (const k of ["w", "d", "h"]) {
    const v = parseFloat($<HTMLInputElement>(`#np-${k}`)?.value ?? "");
    if (v > 0) (np as any)[k] = v;
  }
  const mode: Mode = np.mode;
  const space = makeSpace(np.w, np.d, mode === "interior" || mode === "arcade" ? np.h : 3, mode === "interior");
  const p = makeProject(mode, np.kind, np.name, space);
  p.brand.nameZh = np.name;
  starter(p);
  const s = p.schemes[0];
  if (mode === "cart") {
    const cart = s.objects.find((o) => o.type === "cart");
    if (np.kind === "行動餐車" && cart) {
      Object.assign(cart, makeObj("foodtruck", cart.x, cart.z), { id: cart.id });
    } else if (cart) cart.name = np.kind;
    s.stations = [{ id: "st1", name: "點餐收款", sec: null }, { id: "st2", name: "製作", sec: null }, { id: "st3", name: "包裝出餐", sec: null }];
    s.ops.sequence = s.stations.map((x) => x.id);
  }
  if (mode === "booth") {
    s.stations = [{ id: "st1", name: "點餐收款", sec: null }, { id: "st2", name: "製作", sec: null }, { id: "st3", name: "包裝出餐", sec: null }];
    s.ops.sequence = s.stations.map((x) => x.id);
  }
  await putProject(p);
  projCache = null;
  app.closeModal();
  app.open(p);

  app.closeDrawer();
  app.toast(mode === "arcade" ? "已建立。先在平面圖擺好攤車與桌椅，再按「交接到 3D」。" : "已建立。先在平面圖擺好設備，再按「交接到 3D」產生 3D 模擬圖。", "ok", 5000);
}

// ───────── 匯入、匯出 JSON

async function exportJson(app: App) {
  await app.saveNow();
  const ids = new Set<string>();
  for (const s of app.p.schemes) {
    for (const d of s.decals) ids.add(d.imageId);
    for (const o of s.objects) { if (o.texture) ids.add(o.texture); if (o.props?.glbId) ids.add(o.props.glbId); }
    if (s.thumbId) ids.add(s.thumbId);
  }
  for (const k of ["logoId", "menuId", "mascotId", "posterId"] as const) if (app.p.brand[k]) ids.add(app.p.brand[k]!);
  const all = await allImages();
  const images = await Promise.all(all.filter((r) => ids.has(r.id)).map(async (r) => ({ id: r.id, name: r.name, kind: r.kind, w: r.w, h: r.h, type: r.type, data: await blobToDataURL(r.blob) })));
  const file: BackupFile = { app: "store-designer", kind: "project-backup", version: 2, savedAt: new Date().toISOString(), project: app.p, images };
  download(`${fileBase(app.p.brand.nameEn, "backup")}.json`, JSON.stringify(file), "application/json");
  app.settings.lastBackup = new Date().toISOString();
  saveSettings(app.settings);
  app.toast(`已下載備份（含 ${images.length} 張圖片）。`, "ok");
}

async function importJson(app: App) {
  const f = await pickFile(".json,application/json");
  if (!f) return;
  const text = await f.text();
  if (isLegacyFile(text)) return importLegacyText(app, text);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("檔案不是有效的 JSON。");
  }
  const r = validateBackup(data);
  if (!r.ok) throw new Error(`無法匯入：${r.errors.slice(0, 4).join("；")}`);
  for (const im of r.file.images ?? []) {
    const blob = await dataURLToBlob(im.data);
    await putImage({ id: im.id, name: im.name, kind: im.kind, w: im.w, h: im.h, type: im.type, blob, createdAt: new Date().toISOString() });
    forgetImage(im.id);
  }
  const p = asNewProject(r.file.project);
  await putProject(p);
  projCache = null;
  imgCache = null;
  app.open(p);
  app.renderDrawer();
  app.toast(`已匯入「${p.name}」（${p.schemes.length} 個方案、${r.file.images?.length ?? 0} 張圖片）。`, "ok", 4000);
}

async function importLegacy(app: App) {
  const f = await pickFile(".svg,.json,image/svg+xml,application/json");
  if (!f) return;
  return importLegacyText(app, await f.text());
}

async function importLegacyText(app: App, text: string) {
  const plan = parseLegacy(text);
  const { project, needCheck } = legacyToProject(plan);
  await putProject(project);
  projCache = null;
  app.open(project);
  app.renderDrawer();
  app.toast(`已轉入 ${project.schemes[0].objects.length} 個物件${needCheck ? `，其中 ${needCheck} 個沒有高度資料，已用預設高度（虛線外框），請確認` : ""}。原本的營運模擬器資料沒有被修改。`, "ok", 8000);
}

export { libQuery };
