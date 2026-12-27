/** 右側屬性面板：只有選取物件或貼圖時才出現 */
import { FRAMED } from "./crop";
import { cartStyle } from "../core/arcade";
import type { App } from "./app";
import { byId, mountOf, isPlatform, childrenOf } from "../core/model";
import { spec, isZone } from "../core/catalog";
import { MATERIALS } from "../core/styles";
import { icon } from "./icons";
import { esc } from "./util";
import { num, txt, color, sel, chk, range, FACE_NAME, toU, uLabel } from "./panels";

const SIGN_STYLES: [string, string][] = [
  ["flat", "平面招牌"],
  ["lightbox", "燈箱招牌"],
  ["wood", "木質招牌"],
  ["round", "圓形招牌"],
  ["letters", "立體文字"],
  ["neon", "霓虹燈招牌"],
  ["banner", "布條招牌"],
];

export function renderProps(app: App): string {
  if (app.selDecal) return decalProps(app);
  if (app.multi.length > 1) return multiProps(app);
  const o = app.sel ? byId(app.s, app.sel) : undefined;
  if (!o) return "";
  const sp = spec(o.type);
  const m = mountOf(o);
  const s = app.s;
  const kids = childrenOf(s, o.id);
  const parent = o.parentId ? byId(s, o.parentId) : undefined;
  const signLike = ["sign", "bladesign", "banner"].includes(o.type);
  const p = o.props ?? {};
  const zone = isZone(o.type);
  return `<div class="phead"><div><small>${esc(o.cat)}${o.needsCheck ? ` ・<b class="warn-t">高度待確認</b>` : ""}</small><input class="pname" type="text" data-in="o.name" value="${esc(o.name)}" aria-label="名稱"></div><button class="x" data-act="deselect" aria-label="關閉">${icon("x", 18)}</button></div>
  <div class="pbody">
  <div class="tools">
    <button data-act="rot-" title="逆時針 90°（Shift+R）">${icon("rotl", 18)}</button>
    <button data-act="rot+" title="順時針 90°（R）">${icon("rotr", 18)}</button>
    <button data-act="dup" title="複製（Ctrl+D）">${icon("copy", 18)}</button>
    <button data-act="lock" class="${o.locked ? "on" : ""}" title="${o.locked ? "解除鎖定" : "鎖定位置"}">${icon(o.locked ? "lock" : "unlock", 18)}</button>
    <button data-act="hide" class="${o.hidden ? "on" : ""}" title="${o.hidden ? "顯示" : "隱藏"}">${icon("eye", 18)}</button>
    <button data-act="focus" title="在 3D 聚焦">${icon("target", 18)}</button>
    <button data-act="del" class="danger" title="刪除（Delete）">${icon("trash", 18)}</button>
  </div>
  ${o.needsCheck ? `<div class="notice warn">這個物件從舊版平面圖轉入，沒有高度資料，目前用預設 ${toU(app, o.h)} ${uLabel(app)}。<button class="btn sm" data-act="confirm-h">高度正確</button><button class="btn sm" data-act="confirm-all">全部確認</button></div>` : ""}
  ${parent ? `<div class="notice">放在「${esc(parent.name)}」上，移動工作檯時會一起移動。</div>` : ""}
  ${kids.length ? `<div class="notice">上面放了 ${kids.map((k) => esc(k.name)).join("、")}，會跟著一起移動、旋轉。</div>` : ""}
  <div class="grp"><h4>尺寸</h4><div class="grid3">${num(app, "o.w", "寬", o.w)}${num(app, "o.d", "深", o.d)}${num(app, "o.h", "高", o.h)}</div></div>
  <div class="grp"><h4>位置</h4><div class="grid3">${num(app, "o.x", "X（左右）", o.x)}${num(app, "o.z", "Y（前後）", o.z)}${m === "floor" && !zone ? "" : num(app, "o.y", "離地高度", o.y)}</div>
    ${range("o.rot", "旋轉角度", Math.round(o.rot), 0, 359, 1, "°")}
    <p class="note">${{ floor: "放在地面", top: "桌上型：拖到工作檯上會自動放上去", wall: "掛在室內牆，拖曳時自動貼牆", facade: "掛在店面外牆", ceiling: "吊在天花板", opening: "嵌在牆上的門窗開口" }[m]}</p></div>
  ${signLike ? signProps(app, o) : ""}
  ${o.type === "door" || o.type === "glassdoor" ? `<div class="grp"><h4>開門方向</h4>${sel("op.swing", "門往哪裡開", p.swing ?? "in", [["in", "往室內開"], ["out", "往室外開"], ["slide", "橫拉門"]])}${chk("op.flip", "門軸在另一側", !!p.flip)}</div>` : ""}
  ${o.type === "cart" ? `<div class="grp"><h4>攤車：${esc(cartStyle(p.style).name)}</h4><p class="note">款式、遮棚、招牌、暖簾等細部設計在「外觀」面板。</p><button class="btn" data-act="open-facade">${icon("store", 16)} 設計攤車外觀</button></div>` : ""}
  ${o.type === "shutter" ? `<div class="grp"><h4>鐵捲門</h4>${chk("op.open", "拉起（營業中）", p.open !== false)}</div>` : ""}
  ${["flag"].includes(o.type) ? `<div class="grp"><h4>旗面文字</h4>${txt("op.text", "文字（空白＝品牌名稱）", p.text ?? "", app.p.brand.nameZh)}</div>` : ""}
  ${zone ? "" : `<div class="grp"><h4>外觀</h4><div class="grid2">${color("o.color", "主要顏色", o.color ?? sp.color ?? "#cccccc")}${color("o.color2", "輔助顏色", o.color2 ?? sp.color2 ?? "#999999")}</div>
    <div class="brand-sw"><span>套用品牌色</span>${[["primary", "主色"], ["secondary", "輔色"], ["accent", "點綴色"]].map(([k, n]) => `<button class="sw" data-act="obj-brandcolor" data-k="${(app.p.brand as any)[k]}" style="background:${(app.p.brand as any)[k]}" title="${n}" aria-label="品牌${n}"></button>`).join("")}<button class="btn sm" data-act="obj-color-reset" title="清除自訂顏色，回到設備原本的顏色">原色</button></div>
    ${sel("o.material", "材質", o.material ?? "", [["", "預設"], ...MATERIALS.map((x) => [x.key, x.name] as [string, string])])}
    <div class="row">${o.texture ? `<img class="tex-prev" data-img="${o.texture}" alt="">` : ""}<button class="btn sm" data-act="obj-texture">${icon("image", 14)} ${o.texture ? "換圖片" : FRAMED.has(o.type) ? "放照片（可裁切）" : "正面貼照片（可裁切）"}</button>${o.texture && o.props?.srcImg ? `<button class="btn sm" data-act="obj-texture" data-k="re">${icon("edit", 14)} 重新裁切</button>` : ""}${o.texture ? `<button class="ib" data-act="obj-texture-clear" title="移除圖片">${icon("trash", 14)}</button>` : ""}</div>
    ${o.type === "custom" ? `<p class="note">照片只是外觀參考貼圖，不會自動轉成精準 3D 模型。</p>` : ""}</div>`}
  ${zone ? "" : `<div class="grp"><h4>預算</h4>${num(app, "o.price", "設備價格（自行輸入）", o.price ?? NaN, { raw: true, suffix: "元" })}</div>`}
  ${isPlatform(o) ? `<p class="note">${icon("layers", 14)} 這是工作檯／平台，可以把煎台、烤箱、湯桶等桌上型設備放上去。</p>` : ""}
  <p class="note small">尺寸是參考值，請依實際設備型錄確認。</p>
  </div>`;
}

function signProps(app: App, o: any) {
  const p = o.props ?? {};
  const b = app.p.brand;
  return `<div class="grp"><h4>招牌設計</h4>
    <div class="chips">${SIGN_STYLES.map(([k, n]) => `<button class="chip ${(p.style ?? "flat") === k ? "on" : ""}" data-act="sign-style" data-k="${k}">${n}</button>`).join("")}</div>
    ${txt("op.text", "主要文字（空白＝品牌名稱）", p.text ?? "", b.nameZh)}
    ${txt("op.sub", "副標（例如英文名、標語）", p.sub ?? "", b.nameEn)}
    <div class="grid2">${color("op.bg", "底色", p.bg ?? b.primary)}${color("op.fg", "文字顏色", p.fg ?? b.accent)}</div>
    ${range("op.size", "文字大小", p.size ?? 100, 40, 160, 5, "%")}
    <div class="seg small"><span>Logo</span>${[["left", "左側"], ["top", "上方"], ["none", "不放"]].map(([k, n]) => `<button data-act="logo-pos" data-k="${k}" class="${(p.logo ?? "left") === k ? "on" : ""}">${n}</button>`).join("")}</div>
    ${b.logoId ? "" : `<p class="note">尚未上傳 Logo，會只顯示文字。</p>`}
    ${chk("op.border", "加上邊框", p.border !== false)}${chk("op.lit", "夜間照明", !!p.lit)}
    <p class="note">安裝高度改上面的「離地高度」。中文文字使用系統字型，品牌字體可在品牌面板切換。</p></div>`;
}

function multiProps(app: App) {
  const list = app.multi.map((id) => byId(app.s, id)).filter(Boolean);
  return `<div class="phead"><div><small>多選</small><b>${list.length} 個物件</b></div><button class="x" data-act="deselect">${icon("x", 18)}</button></div>
  <div class="pbody"><div class="tools"><button data-act="rot-">${icon("rotl", 18)}</button><button data-act="rot+">${icon("rotr", 18)}</button><button data-act="dup">${icon("copy", 18)}</button><button data-act="del" class="danger">${icon("trash", 18)}</button></div>
  <p class="note">拖曳其中一個就能一起移動；方向鍵每次移動一格（按住 Shift 移動十格）。</p>
  <ul class="mlist">${list.map((o) => `<li>${esc(o!.name)}</li>`).join("")}</ul></div>`;
}

function decalProps(app: App) {
  const d = app.s.decals.find((x) => x.id === app.selDecal);
  if (!d) return "";
  const target = d.targetId.startsWith("wall:") ? `牆面 ${+d.targetId.slice(5) + 1}` : byId(app.s, d.targetId)?.name ?? "（已刪除）";
  return `<div class="phead"><div><small>貼圖・${esc(target)}・${FACE_NAME[d.face]}</small><input class="pname" type="text" data-in="d.name" value="${esc(d.name)}"></div><button class="x" data-act="deselect">${icon("x", 18)}</button></div>
  <div class="pbody">
  <div class="decal-prev"><img data-img="${d.imageId}" alt=""></div>
  <p class="note">在 3D 畫面直接拖曳貼圖可以移動位置。</p>
  <div class="grp"><h4>大小與位置</h4>${num(app, "d.w", "寬度", d.w)}
    <div class="row"><button class="btn sm" data-act="decal-ratio" data-k="down">${icon("zoomout", 14)} 縮小</button><button class="btn sm" data-act="decal-ratio" data-k="up">${icon("zoomin", 14)} 放大</button><button class="btn sm" data-act="decal-fit">${icon("fit", 14)} 自動適合</button></div>
    ${range("d.u", "左右位置", Math.round(d.u * 100), 0, 100, 1, "%")}${range("d.v", "上下位置", Math.round(d.v * 100), 0, 100, 1, "%")}
    <div class="row"><button class="btn sm" data-act="decal-center" data-k="h">${icon("center", 14)} 水平置中</button><button class="btn sm" data-act="decal-center" data-k="v">${icon("vcenter", 14)} 垂直置中</button></div>
    ${range("d.rot", "旋轉", Math.round(d.rot), -180, 180, 1, "°")}${range("d.opacity", "透明度", Math.round(d.opacity * 100), 5, 100, 1, "%")}
    ${d.targetId.startsWith("wall:") ? sel("d.face", "貼在哪一側", d.face, [["front", "室內側"], ["back", "室外側"]]) : sel("d.face", "貼在哪一面", d.face, (["front", "back", "left", "right", "top"] as const).map((f) => [f, FACE_NAME[f]] as [string, string]))}
    ${chk("d.keep", "換裝潢風格、一鍵品牌套用時保留", !!d.keep)}</div>
  <div class="row"><button class="btn" data-act="decal-replace">${icon("upload", 16)} 更換圖片</button><button class="btn danger" data-act="decal-del">${icon("trash", 16)} 刪除</button></div>
  </div>`;
}
