/**
 * 平面圖檔案：下載的 SVG 是一張可以直接看的平面圖，
 * 同時在 <metadata> 裡藏著完整的工作區資料，之後可以原封不動匯入回來。
 * 也接受同樣內容的 .json。
 */
import type { FloorLayout } from "../engine/layout";
import type { Station } from "../engine/types";

const META_ID = "business-flow-lab-plan";

export interface PlanFile {
  app: "business-flow-lab";
  kind: "floor-plan";
  version: 1;
  savedAt: string;
  name: string;
  layout: FloorLayout;
  stations: Station[];
}

export function buildPlanSvg(svg: SVGSVGElement, name: string, layout: FloorLayout, stations: Station[]) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  // 量測線、邊框把手這些只在畫面上操作用的東西不放進檔案
  clone.querySelectorAll("[data-noexport]").forEach((el) => el.remove());
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const vb = clone.viewBox.baseVal;
  clone.setAttribute("width", String(Math.round(vb.width)));
  clone.setAttribute("height", String(Math.round(vb.height)));
  clone.removeAttribute("style");
  const data: PlanFile = { app: "business-flow-lab", kind: "floor-plan", version: 1, savedAt: new Date().toISOString(), name, layout, stations };
  const json = JSON.stringify(data).replace(/]]>/g, "]]]]><![CDATA[>");
  const meta = `<metadata id="${META_ID}"><![CDATA[${json}]]></metadata>`;
  const title = `<title>${name.replace(/[<&>]/g, "")} 平面圖</title>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n${clone.outerHTML.replace(/^<svg([^>]*)>/, `<svg$1>${title}${meta}`)}`;
}

const isNum = (n: unknown) => typeof n === "number" && Number.isFinite(n);

function checkLayout(l: unknown): l is FloorLayout {
  const x = l as FloorLayout;
  return !!x && isNum(x.widthCm) && isNum(x.depthCm) && isNum(x.aisleCm) && Array.isArray(x.items) && x.items.every((it) => typeof it.id === "string" && isNum(it.x) && isNum(it.y) && isNum(it.w) && isNum(it.d)) && (x.aisles === undefined || (Array.isArray(x.aisles) && x.aisles.every((a) => isNum(a.x) && isNum(a.y) && isNum(a.w) && isNum(a.d))));
}

/** 讀取平面圖檔（SVG 或 JSON）。不是本 App 下載的檔案會丟出可以給使用者看的錯誤。 */
export function parsePlanFile(text: string): PlanFile {
  let data: unknown;
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) data = JSON.parse(trimmed);
  else {
    const doc = new DOMParser().parseFromString(trimmed, "image/svg+xml");
    const meta = doc.getElementById(META_ID) ?? doc.querySelector(`metadata#${META_ID}`);
    if (!meta?.textContent) throw new Error("這張圖不是從本 App 下載的平面圖（找不到工作區資料）。");
    data = JSON.parse(meta.textContent);
  }
  const f = data as PlanFile;
  if (f?.app !== "business-flow-lab" || f.kind !== "floor-plan" || !checkLayout(f.layout)) throw new Error("檔案格式不符，請選擇本 App 下載的平面圖。");
  return { ...f, stations: Array.isArray(f.stations) ? f.stations : [] };
}
