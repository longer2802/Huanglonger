import { bold } from "../core/color";
/**
 * ③ 外觀設計面板：
 * - 室內店面：外牆材質顏色、店面門面範本、招牌樣式、遮雨棚、騎樓（柱子、地磚、天花、樓上樓層）
 * - 騎樓攤車：攤車款式（8 種）與細部設計、周邊擺設範本、騎樓設定、行人通道
 * - 行動攤車／市集攤位：攤車款式與細部設計
 */
import type { App } from "./app";
import { MATERIALS } from "../core/styles";
import { bbox, edges } from "../core/geom";
import { byId, facadeOf, makeObj, mountOf, polyOf, removeObj, settle } from "../core/model";
import { spec } from "../core/catalog";
import { CART_STYLES, CART_CATS, cartBase, CANOPY_NAMES, ARCADE_LAYOUTS, applyArcadeLayout, applyCartStyle, arcadeZone, canopyOf, fitChildren, cartStyle, cartTotalH, isCart, walkway } from "../core/arcade";
import { icon } from "./icons";
import { goStep } from "./steps";
import { openStudio, studioAvailable } from "./frontstudio";
import { esc } from "./util";
import type { SObj } from "../core/types";

const fmtM = (m: number) => `${Math.round(m * 100)} 公分`;
const head = (title: string, sub = "") => `<div class="dhead"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ""}<button class="x" data-act="close-drawer" aria-label="關閉">${icon("x", 18)}</button></div>`;
const sec = (title: string, body: string, open = true) => `<details class="sec" ${open ? "open" : ""}><summary>${title}${icon("chevd", 16)}</summary><div class="secb">${body}</div></details>`;
const color = (key: string, label: string, v: string) => `<label class="fld color"><span>${label}</span><input type="color" data-in="${key}" value="${v || "#cccccc"}"><code>${esc(v || "預設")}</code></label>`;
const sel = (key: string, label: string, v: string, opts: [string, string][]) => `<label class="fld"><span>${label}</span><select data-in="${key}">${opts.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
const chk = (key: string, label: string, v: boolean) => `<label class="chk"><input type="checkbox" data-in="${key}" ${v ? "checked" : ""}><span>${label}</span></label>`;
const txt = (key: string, label: string, v: string, ph = "") => `<label class="fld"><span>${label}</span><input type="text" data-in="${key}" value="${esc(v)}" placeholder="${esc(ph)}"></label>`;
const cm = (key: string, label: string, m: number, min = 1) => `<label class="fld"><span>${label}</span><div class="inp"><input type="number" inputmode="decimal" data-in="${key}" value="${Math.round(m * 100)}" min="${min}" step="1"><em>公分</em></div></label>`;
const mats = (kinds: string[]) => MATERIALS.filter((m) => kinds.includes(m.kind)).map((m) => [m.key, m.name] as [string, string]);

/** 攤車款式小圖（簡單線稿） */
const CART_ICON: Record<string, string> = {
  classic: `<path d="M8 30h40v10H8z" /><path d="M6 14l4-6h36l4 6z" /><path d="M10 14v16M46 14v16" /><circle cx="16" cy="43" r="3"/><circle cx="40" cy="43" r="3"/><path d="M48 32h6"/>`,
  yatai: `<path d="M10 28h36v12H10z"/><path d="M4 16L28 6l24 10z"/><path d="M12 16v12M44 16v12"/><path d="M14 18h28v6H14z" opacity=".5"/><circle cx="28" cy="42" r="5"/><path d="M10 34l-8 6"/>`,
  tricycle: `<path d="M28 24h22v14H28z"/><circle cx="12" cy="40" r="6"/><circle cx="34" cy="43" r="3"/><circle cx="46" cy="43" r="3"/><path d="M12 40l8-12h8M20 28l-2-6h-4"/><path d="M40 24V8M28 10q12-8 24 0"/>`,
  coffee: `<rect x="8" y="26" width="40" height="14" rx="5"/><path d="M8 26h40M10 10h38v3H10z"/><path d="M12 13v13M46 13v13"/><circle cx="16" cy="43" r="3"/><circle cx="40" cy="43" r="3"/>`,
  kiosk: `<path d="M8 8h40v32H8z"/><path d="M12 14h32v12H12z" opacity=".5"/><path d="M10 14L4 8M46 14l6-6" /><path d="M12 27h32"/><circle cx="16" cy="43" r="3"/><circle cx="40" cy="43" r="3"/>`,
  steel: `<path d="M10 28h36v12H10z"/><path d="M14 20h28v8H14z" opacity=".5"/><path d="M8 6h40v6H8z"/><path d="M11 12v16M45 12v16"/><circle cx="15" cy="43" r="2.5"/><circle cx="41" cy="43" r="2.5"/>`,
  crate: `<path d="M8 24h13v8H8zM21 24h14v8H21zM35 24h13v8H35zM8 32h13v8H8zM21 32h14v8H21zM35 32h13v8H35z"/><path d="M6 22h44"/><path d="M50 40V8M38 12q12-10 24 0"/>`,
  bike: `<path d="M32 26h18v12H32z"/><circle cx="12" cy="40" r="6"/><circle cx="36" cy="43" r="3"/><circle cx="46" cy="43" r="3"/><path d="M12 40l8-12h12M20 28l-2-6"/><path d="M41 26V10M32 12q9-7 18 0"/>`,
};

/** 編輯對象：選取的攤車，沒有選取就用場景裡第一台 */
export function cartTarget(app: App): SObj | undefined {
  const sel = app.sel ? byId(app.s, app.sel) : undefined;
  if (sel && isCart(sel)) return sel;
  return app.s.objects.find(isCart);
}

function cartSection(app: App) {
  const c = cartTarget(app);
  if (!c)
    return `<p class="note">場景裡還沒有攤車。</p><button class="btn primary" data-act="fa-add-cart">${icon("plus", 16)} 放一台攤車</button>`;
  const p = c.props ?? {};
  const st = cartStyle(p.style);
  const canopy = canopyOf(c);
  const total = cartTotalH(c);
  return `
  ${CART_CATS.map(([ck, cn]) => `<h5 class="cart-cat">${cn}</h5><div class="cart-styles">${CART_STYLES.filter((x) => x.cat === ck).map((x) => `<button class="cart-card ${st.key === x.key ? "on" : ""}" data-act="fa-cart-style" data-k="${x.key}" title="${esc(x.desc)}"><svg viewBox="0 0 56 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">${CART_ICON[x.base ?? x.key]}</svg><b>${x.name}</b></button>`).join("")}</div>`).join("")}
  <p class="note">${esc(st.desc)}</p>
  <h4>尺寸</h4>
  <div class="grid3">${cm("ct.w", "寬", c.w, 40)}${cm("ct.d", "深", c.d, 30)}${cm("ct.h", "檯面高", c.h, 50)}</div>
  <div class="grid2">${cm("ct.topH", "遮棚頂高", p.topH ?? st.topH, 100)}<label class="fld"><span>整體高度</span><div class="inp ro"><b>${Math.round(total * 100)}</b><em>公分</em></div></label></div>
  <h4>車體與檯面</h4>
  <div class="grid2">${color("ct.color", "車體顏色", c.color || app.p.brand.primary)}${sel("ct.material", "車體材質", c.material || st.material, [["paint", "烤漆"], ["wood-light", "淺木紋"], ["wood-dark", "深木紋"], ["steel", "不鏽鋼（白鐵）"], ["metal-matte", "霧面金屬"]])}
  ${color("ct.color2", "飾條／下緣顏色", c.color2 || "#efe5d1")}${sel("ct.topMat", "檯面材質", p.topMat ?? (cartBase(st.key) === "steel" ? "steel" : "wood"), [["wood", "木頭"], ["steel", "不鏽鋼"], ["stone", "石材"]])}</div>
  ${sel("ct.wheels", "輪子", String(p.wheels ?? st.wheels), [["0", "不要輪子"], ["2", "2 輪"], ["3", "3 輪"], ["4", "4 輪"]])}
  <h4>遮棚與招牌</h4>
  <div class="grid2">${sel("ct.canopy", "遮棚樣式", canopy, CANOPY_NAMES.map(([k, n]) => [k, n]))}${color("ct.canopyColor", "遮棚顏色", p.canopyColor || st.canopyColor || app.p.brand.secondary)}</div>
  ${txt("ct.signText", "招牌文字", p.signText ?? app.p.brand.nameZh ?? "", "店名")}
  ${chk("ct.bodySign", "車體正面也放招牌", p.bodySign !== false)}
  ${cartBase(st.key) === "yatai" || canopy === "roof" ? `${chk("ct.noren", "暖簾", p.noren !== false)}${txt("ct.norenText", "暖簾文字", p.norenText ?? "", "例如：おでん、拉麵")}${color("ct.norenColor", "暖簾顏色", p.norenColor || "#24364a")}${chk("ct.lantern", "紅燈籠", p.lantern !== false)}${chk("ct.bench", "前方木長凳", p.bench !== false)}` : ""}
  ${cartBase(st.key) === "steel" ? chk("ct.glass", "玻璃展示櫃", p.glass !== false) : ""}
  ${chk("ct.light", "檯面燈條", p.light !== false)}${chk("ct.stringLights", "燈泡串", !!p.stringLights)}
  <div class="row"><button class="btn" data-act="pick-logo-cart">${icon("brand", 16)} 貼 Logo／菜單到攤車</button><button class="btn" data-act="select-obj" data-k="${c.id}">${icon("target", 16)} 選取攤車</button></div>
  <p class="note">檯面上的設備（煎台、咖啡機…）可以從「設備」拖到攤車檯面，會跟著攤車移動。</p>`;
}

function arcadeSection(app: App) {
  const f = facadeOf(app.s, app.p.mode);
  const z = arcadeZone(app.s, app.p.mode);
  const sp = app.s.space;
  const walk = z ? walkway(app.s, z) : null;
  const ok = walk ? walk.width + 1e-6 >= f.walkway : true;
  const isArc = app.p.mode === "arcade";
  return `
  ${isArc ? `<div class="grid3">${cm("sp.w", "騎樓寬（沿店面）", sp.w, 100)}${cm("sp.d", "騎樓深", sp.d, 100)}${cm("sp.h", "騎樓淨高", sp.h, 200)}</div>` : `${chk("fa.arcade", "店門口有騎樓（柱子、騎樓天花）", f.arcade)}${f.arcade ? cm("sp.outside", "騎樓深度", sp.outside, 60) : ""}`}
  ${isArc || f.arcade ? `
  ${chk("fa.pillars", "騎樓柱子", f.pillars)}
  ${f.pillars ? `<div class="grid3">${cm("fa.pillarW", "柱寬", f.pillarW, 20)}${cm("fa.pillarSpacing", "柱距", f.pillarSpacing, 150)}${color("fa.pillarColor", "柱子顏色", f.pillarColor)}</div>${sel("fa.pillarMat", "柱子材質", f.pillarMat, mats(["any"]))}` : ""}
  <div class="grid2">${sel("fa.floorMat", "騎樓地磚", f.floorMat, mats(["any"]))}${color("fa.floorColor", "地磚顏色", f.floorColor)}</div>
  ${chk("fa.ceiling", "騎樓天花（含嵌燈）", f.ceiling)}
  <div class="grid2">${sel("fa.upper", "樓上樓層", String(f.upper), [["0", "不顯示"], ["1", "1 層"], ["2", "2 層"], ["3", "3 層"]])}${color("fa.upperColor", "樓上外牆", f.upperColor)}</div>
  ${chk("fa.street", "顯示路緣與馬路", f.street)}
  <h4>騎樓行人通道</h4>
  ${cm("fa.walkway", "通道至少要留", f.walkway, 50)}
  ${walk ? `<div class="walk-res ${ok ? "ok" : "warn"}">${icon(ok ? "ok" : "check", 16)}<span>目前最寬的連續通道：<b>${fmtM(walk.width)}</b>${ok ? "，足夠行人通過。" : `，少於設定的 ${fmtM(f.walkway)}。`}</span></div>` : ""}
  ${isArc ? `${chk("fa.stallRef", "提醒攤車是否超過攤架參考尺寸（臺北市飲食攤架 長 150×寬 100×高 200 公分）", f.stallRef)}` : ""}
  <p class="note">平面圖上的虛線帶是可通行的通道。騎樓是公共通行空間，擺攤、放桌椅前請先向所在縣市與管理單位確認是否允許、需要的淨寬；各地規定不同，這裡的數字只是規劃參考，不代表合法。</p>` : ""}`;
}

function storefrontSection(app: App) {
  const f = facadeOf(app.s, app.p.mode);
  const isArc = app.p.mode === "arcade";
  const sign = app.s.objects.find((o) => o.type === "sign");
  const awn = app.s.objects.find((o) => o.type === "awning");
  const presets: [string, string, string][] = [
    ["glass", "全玻璃落地窗", "玻璃門＋整面落地窗，咖啡廳、輕食常見"],
    ["wood", "木框門窗", "木門＋木框窗，溫暖的小店感"],
    ["shutter", "鐵捲門開放式", "白天拉起鐵捲門、整面開放，早餐店、小吃店常見"],
    ["takeout", "外帶窗口型", "牆面＋外帶窗口＋側門，飲料店常見"],
  ];
  return `
  <h4>外牆</h4>
  <div class="grid2">${sel("fa.wallMat", "外牆材質", f.wallMat, mats(["any"]))}${color("fa.wallColor", "外牆顏色", f.wallColor)}${color("fa.frameColor", "門窗框／鐵捲門顏色", f.frameColor)}</div>
  ${isArc
    ? `<h4>攤車後方的店面</h4><div class="seg small">${([["shutter", "鐵捲門"], ["glass", "玻璃門"], ["wood", "木門"], ["open", "開放"]] as [string, string][]).map(([k, n]) => `<button data-act="fa-set" data-f="storefront" data-k="${k}" class="${f.storefront === k ? "on" : ""}">${n}</button>`).join("")}</div>`
    : `<h4>店面門面範本</h4><div class="front-presets">${presets.map(([k, n, d]) => `<button class="style-card" data-act="fa-front" data-k="${k}"><b>${n}</b><small>${d}</small></button>`).join("")}</div>
  <p class="note">套用範本會替換前方牆面的門窗，其他設備不受影響；可以再個別拖曳、調整尺寸。</p>
  <h4>招牌與遮雨棚</h4>
  <div class="chips">${([["flat", "平面招牌"], ["lightbox", "燈箱"], ["wood", "木頭招牌"], ["letters", "立體字"], ["neon", "霓虹燈"], ["banner", "布條"]] as [string, string][]).map(([k, n]) => `<button class="chip ${sign?.props?.style === k ? "on" : ""}" data-act="fa-sign" data-k="${k}">${n}</button>`).join("")}</div>
  ${sign ? `<button class="btn" data-act="select-obj" data-k="${sign.id}">${icon("target", 16)} 編輯招牌文字與尺寸</button>` : ""}
  ${awn ? `<div class="row">${color("fa-awn.color", "遮雨棚顏色", awn.color || app.p.brand.primary)}<button class="ib" data-act="fa-awning" title="移除遮雨棚">${icon("trash", 16)}</button></div>` : `<button class="btn" data-act="fa-awning">${icon("plus", 16)} 加遮雨棚</button>`}`}`;
}

/** 周邊擺設步驟用：騎樓擺設範本 */
export function arcadeLayoutCards() {
  return `<div class="front-presets">${ARCADE_LAYOUTS.map((l) => `<button class="style-card" data-act="fa-layout" data-k="${l.key}"><b>${l.name}</b><small>${l.desc}</small></button>`).join("")}</div><p class="note">套用範本會保留攤車與檯面設備，重新擺放周邊物件。</p>`;
}

function layoutSection(app: App) {
  const quick = ["minifridge", "cooler", "foldtable", "plasticstool", "umbrella", "flag", "queue", "menuboard", "trash", "stringlights"];
  return `<div class="front-presets">${ARCADE_LAYOUTS.map((l) => `<button class="style-card" data-act="fa-layout" data-k="${l.key}"><b>${l.name}</b><small>${l.desc}</small></button>`).join("")}</div>
  <p class="note">套用擺設會保留攤車與檯面設備，重新擺放周邊物件。</p>
  <h4>加一件</h4><div class="chips">${quick.map((t) => `<button class="chip" data-act="add" data-k="${t}">${icon("plus", 14)}${spec(t).name}</button>`).join("")}</div>`;
}

export function facadePanel(app: App) {
  const mode = app.p.mode;
  const title = mode === "arcade" ? "攤車與騎樓設計" : mode === "cart" ? "攤車外觀設計" : mode === "booth" ? "攤位外觀" : "店面外觀設計";
  let body = "";
  if (mode === "arcade") {
    body = sec("攤車款式與設計", cartSection(app)) + sec("周邊擺設（桌子、小冰箱、排隊動線）", layoutSection(app)) + sec("騎樓", arcadeSection(app)) + sec("後方店面外牆", storefrontSection(app), false);
  } else if (mode === "interior") {
    body = sec("門面", storefrontSection(app)) + sec("騎樓", arcadeSection(app));
  } else {
    body = sec("攤車款式與設計", cartSection(app)) + (mode === "cart" ? sec("周邊擺設", `<div class="chips">${["minifridge", "cooler", "foldtable", "plasticstool", "umbrella", "flag", "queue"].map((t) => `<button class="chip" data-act="add" data-k="${t}">${icon("plus", 14)}${spec(t).name}</button>`).join("")}</div>`) : "");
  }
  const fs = studioAvailable(app) ? `<button class="fs-open" data-act="front-studio">${icon("store", 22)}<span><b>正面設計</b><small>點選招牌、遮雨棚、門牌、盆栽，直接替換素材</small></span>${icon("chevr", 18)}</button>` : "";
  return `${head(title, "改好的外觀會即時顯示在 3D 模擬圖")}<div class="dbody">${fs}${body}
  <div class="row"><button class="btn" data-act="cam" data-k="front">${icon("store", 16)} 正面看</button><button class="btn" data-act="cam" data-k="iso">${icon("cube", 16)} 鳥瞰</button><button class="btn" data-act="daynight" data-k="${app.s3?.night ? "day" : "night"}">${icon(app.s3?.night ? "sun" : "moon", 16)} ${app.s3?.night ? "白天" : "夜晚"}</button></div>
  </div>`;
}

// ───────── 輸入

export function facadeInput(app: App, ns: string, f: string, raw: unknown, n: number, live: boolean): boolean {
  const s = app.s;
  if (ns === "fa") {
    const fa = facadeOf(s, app.p.mode) as any;
    const meters = ["pillarW", "pillarSpacing", "walkway"].includes(f);
    if (meters && !(n > 0)) return true;
    app.begin();
    if (meters) fa[f] = n / 100;
    else if (f === "upper") fa[f] = Math.max(0, Math.min(3, n | 0));
    else fa[f] = raw;
    // 打開騎樓時，深度至少 3 公尺（台灣常見騎樓深度約 3～4 公尺）
    if (f === "arcade" && raw === true && s.space.outside < 3) s.space.outside = 3;
    if (!live) app.commit();
    const re = !live && typeof raw === "boolean";
    app.changed(re ? { panel: true } : { fields: true });
    if (!live) app.analyzeNow();
    return true;
  }
  if (ns === "fa-awn") {
    const a = s.objects.find((o) => o.type === "awning");
    if (!a) return true;
    app.begin();
    a.color = String(raw);
    if (!live) app.commit();
    app.changed({ fields: true });
    return true;
  }
  if (ns === "ct") {
    const c = cartTarget(app);
    if (!c) return true;
    app.begin();
    const p = (c.props = { ...(c.props ?? {}) });
    const old = { w: c.w, d: c.d };
    if (f === "w" || f === "d" || f === "h") {
      if (!(n > 0)) return true;
      (c as any)[f] = n / 100;
    } else if (f === "topH") {
      if (n > 0) p.topH = n / 100;
    } else if (f === "wheels") p.wheels = n | 0;
    else if (f === "color" || f === "color2" || f === "material") (c as any)[f] = raw;
    else p[f] = raw;
    if (f === "w" || f === "d" || f === "h") fitChildren(s, c, old);
    if (!live) {
      settle(s, c);
      app.commit();
      app.analyzeNow();
    }
    const re = !live && (f === "canopy" || typeof raw === "boolean");
    app.changed(re ? { panel: true } : { fields: true });
    return true;
  }
  return false;
}

// ───────── 動作

function frontEdge(app: App) {
  const poly = polyOf(app.s);
  const b = bbox(poly);
  return edges(poly).filter((e) => Math.abs(e.a[1] - b.maxZ) < 0.01 && Math.abs(e.b[1] - b.maxZ) < 0.01).sort((a, c) => c.len - a.len)[0];
}

export function applyFront(app: App, key: string) {
  const s = app.s;
  const e = frontEdge(app);
  if (!e) return app.toast("找不到店面正面的牆。", "warn");
  app.mutate(() => {
    for (const o of [...s.objects]) if (mountOf(o) === "opening" && o.props?.wall === e.i) removeObj(s, o.id);
    const x0 = Math.min(e.a[0], e.b[0]);
    const L = e.len;
    const z = e.a[1];
    const put = (type: string, cx: number, w: number, extra: Partial<SObj> = {}) => {
      const o = makeObj(type, x0 + cx, z, { w, ...extra });
      s.objects.push(o);
      settle(s, o);
    };
    const fa = facadeOf(s, app.p.mode);
    if (key === "glass") {
      put("glassdoor", 0.25 + 0.5, 1.0);
      const rest = L - 1.5 - 0.25;
      const n = Math.max(1, Math.round(rest / 1.8));
      for (let i = 0; i < n; i++) put("bigwindow", 1.5 + (rest / n) * (i + 0.5), rest / n - 0.1, { name: "落地窗" });
    } else if (key === "wood") {
      put("door", 0.3 + 0.45, 0.9, { name: "木門", color: "#7a5536" });
      const rest = L - 1.2 - 0.3;
      const n = Math.max(1, Math.round(rest / 1.4));
      for (let i = 0; i < n; i++) put("window", 1.2 + (rest / n) * (i + 0.5), Math.min(1.2, rest / n - 0.3), { name: "木框窗", color: "#7a5536" });
      fa.frameColor = "#5a3f2a";
    } else if (key === "shutter") {
      put("shutter", L / 2, Math.max(1.2, L - 0.5), { name: "鐵捲門", props: { open: true } });
    } else {
      put("glassdoor", 0.25 + 0.45, 0.9, { name: "側門" });
      put("takeout", L / 2 + 0.4, Math.min(2.0, L - 2.0), { name: "外帶窗口" });
    }
  });
  app.toast("已套用店面門面。", "ok");
}

export function setSign(app: App, style: string) {
  const s = app.s;
  let sign = s.objects.find((o) => o.type === "sign");
  app.mutate(() => {
    if (!sign) {
      const e = frontEdge(app);
      const b = bbox(polyOf(s));
      sign = makeObj("sign", e ? (e.a[0] + e.b[0]) / 2 : (b.minX + b.maxX) / 2, b.maxZ + 0.2, { w: Math.min(3.6, (b.maxX - b.minX) * 0.8), h: 0.5, y: Math.min(2.5, s.space.h - 0.6), name: "店面招牌" });
      s.objects.push(sign);
      settle(s, sign);
    }
    sign.props = { ...(sign.props ?? {}), style };
    if (style === "letters" || style === "neon") sign.d = 0.06;
  });
}

export function toggleAwning(app: App) {
  const s = app.s;
  const a = s.objects.find((o) => o.type === "awning");
  app.mutate(() => {
    if (a) removeObj(s, a.id);
    else {
      const b = bbox(polyOf(s));
      const o = makeObj("awning", (b.minX + b.maxX) / 2, b.maxZ + 0.4, { w: Math.min(4, (b.maxX - b.minX) * 0.9), y: Math.min(2.2, s.space.h - 0.75), color: bold(app.p.brand.primary), color2: "#fbf6ea" });
      s.objects.push(o);
      settle(s, o);
    }
  });
}

export const FACADE_ACTIONS: Record<string, (app: App, el: HTMLElement) => void> = {
  "fa-cart-style": (app, el) => {
    const c = cartTarget(app);
    if (!c) return;
    app.mutate(() => {
      const old = { w: c.w, d: c.d };
      applyCartStyle(c, el.dataset.k!, app.p.brand);
      settle(app.s, c);
      fitChildren(app.s, c, old);
    });
    app.analyzeNow();
  },
  "fa-add-cart": (app) => {
    const s = app.s;
    const z = arcadeZone(s, app.p.mode);
    const b = bbox(polyOf(s));
    const c = makeObj("cart", (b.minX + b.maxX) / 2, z ? z.z0 + 0.8 + 0.45 : (b.minZ + b.maxZ) / 2, { name: "攤車" });
    applyCartStyle(c, "classic", app.p.brand);
    app.mutate(() => {
      s.objects.push(c);
      settle(s, c);
    });
    app.select(c.id);
  },
  "fa-layout": (app, el) => {
    app.mutate(() => applyArcadeLayout(app.s, app.p.mode, el.dataset.k!, app.p.brand));
    app.analyzeNow();
    app.toast("已重新擺放周邊物件。", "ok");
  },
  "fa-set": (app, el) => {
    app.mutate(() => ((facadeOf(app.s, app.p.mode) as any)[el.dataset.f!] = el.dataset.k));
  },
  "fa-front": (app, el) => applyFront(app, el.dataset.k!),
  "fa-sign": (app, el) => setSign(app, el.dataset.k!),
  "fa-awning": (app) => toggleAwning(app),
  "select-obj": (app, el) => app.select(el.dataset.k!),
  "front-studio": (app) => {
    if (!app.p.handoff) return goStep(app, "facade");
    if (app.step !== "facade") goStep(app, "facade");
    else openStudio(app);
    app.updateStudioBtn();
  },
  "open-facade": (app) => {
    if (!app.p.handoff) return app.openPanel("facade");
    goStep(app, "facade");
  },
  "pick-logo-cart": (app) => {
    const c = cartTarget(app);
    if (c) app.select(c.id);
    app.openPanel("brand");
    app.toast("在「品牌」選 Logo 或菜單，按「貼到 3D」，再點攤車的位置。", "info", 6000);
  },
};
