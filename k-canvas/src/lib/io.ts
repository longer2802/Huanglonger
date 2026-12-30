// 匯出 PNG／PDF／JSON、匯入 JSON（驗證格式、限制大小，不執行任何內容）、完整備份與還原
import { chartRef } from "../chart/ChartView";
import { get, toast } from "../store/app";
import { db, uid, type AnalysisDoc } from "../store/db";
import { docFromState, saveNow } from "./persist";
import { kvSet } from "../store/db";

export const JSON_MAX = 20 * 1024 * 1024;

function download(name: string, data: Blob | string) {
  const a = document.createElement("a");
  a.href = typeof data === "string" ? data : URL.createObjectURL(data);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (typeof data !== "string") setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const stamp = () => new Date().toISOString().slice(0, 10);
const fname = () => {
  const s = get();
  return `${s.stock?.code ?? "chart"}_${s.tf}_${stamp()}`;
};

export function exportPng() {
  const url = chartRef.current?.snapshot();
  if (!url) return toast("目前沒有圖表可以匯出", "error");
  download(`${fname()}.png`, url);
}

export async function exportPdf() {
  const url = chartRef.current?.snapshot();
  if (!url) return toast("目前沒有圖表可以匯出", "error");
  const { jsPDF } = await import("jspdf");
  const img = new Image();
  img.src = url;
  await img.decode();
  const pdf = new jsPDF({ orientation: img.width > img.height ? "landscape" : "portrait", unit: "pt", format: "a4" });
  const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
  const k = Math.min((pw - 40) / img.width, (ph - 90) / img.height);
  pdf.addImage(url, "PNG", 20, 20, img.width * k, img.height * k);
  // jsPDF 內建字型不支援中文，筆記改用圖片方式附在下方
  const s = get();
  const meta = document.createElement("canvas");
  meta.width = 1400;
  meta.height = 120;
  const g = meta.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 1400, 120);
  g.fillStyle = "#111";
  g.font = "26px system-ui, sans-serif";
  g.fillText(`${s.stock?.code} ${s.stock?.name}｜${s.title}`, 10, 36);
  g.font = "20px system-ui, sans-serif";
  g.fillStyle = "#444";
  g.fillText(`資料來源：${s.meta?.source ?? "—"}（${s.meta?.adjust === "raw" ? "未還原價格" : "還原價格"}）｜K-Canvas K線手繪板｜僅供個人分析記錄，不構成投資建議`, 10, 72);
  g.fillText((s.note || "").replace(/\n/g, " ").slice(0, 90), 10, 104);
  pdf.addImage(meta.toDataURL("image/png"), "PNG", 20, ph - 64, pw - 40, (pw - 40) * (120 / 1400));
  pdf.save(`${fname()}.pdf`);
}

export function exportJson() {
  const d = docFromState();
  if (!d) return;
  const { thumb, ...rest } = d;
  download(`${fname()}.kcanvas.json`, new Blob([JSON.stringify({ app: "k-canvas", kind: "analysis", version: 1, data: rest }, null, 2)], { type: "application/json" }));
}

export async function exportBackup() {
  const [analyses, versions, alerts, kv] = await Promise.all([db.analyses.toArray(), db.versions.toArray(), db.alerts.toArray(), db.kv.toArray()]);
  download(`k-canvas-backup_${stamp()}.json`, new Blob([JSON.stringify({ app: "k-canvas", kind: "backup", version: 1, at: Date.now(), analyses, versions, alerts, kv: kv.filter((k) => k.key !== "stockList") })], { type: "application/json" }));
  await kvSet("lastBackup", Date.now());
  toast("已下載完整備份", "ok");
}

// ───── 驗證

const isStr = (v: unknown, max = 5000) => typeof v === "string" && v.length <= max;
const isNum = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function cleanAnchor(a: any) {
  if (!a || !isStr(a.d, 10) || !DATE.test(a.d) || !isNum(a.o) || !isNum(a.p)) throw new Error("座標格式錯誤");
  return { d: a.d, o: a.o, p: a.p };
}
const COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\))$/;
function cleanStyle(s: any) {
  const c = (v: any, d: string) => (typeof v === "string" && COLOR.test(v) ? v : d);
  return {
    color: c(s?.color, "#38BDF8"), width: isNum(s?.width) ? Math.min(40, Math.max(0.5, s.width)) : 2, opacity: isNum(s?.opacity) ? Math.min(1, Math.max(0.05, s.opacity)) : 1,
    dash: ["solid", "dash", "dot"].includes(s?.dash) ? s.dash : "solid", fill: s?.fill ? c(s.fill, "#38BDF8") : undefined, fillOpacity: isNum(s?.fillOpacity) ? s.fillOpacity : undefined,
    extendL: !!s?.extendL, extendR: !!s?.extendR, showPrice: s?.showPrice === undefined ? undefined : !!s.showPrice, fontSize: isNum(s?.fontSize) ? Math.min(64, s.fontSize) : undefined,
  };
}
function cleanMeta(m: any): Record<string, any> | undefined {
  if (!m || typeof m !== "object") return undefined;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(m).slice(0, 40)) {
    if (!/^[a-zA-Z0-9_]{1,30}$/.test(k)) continue;
    if (isNum(v) || typeof v === "boolean" || (isStr(v, 2000))) out[k] = v;
    else if (k === "params" && v && typeof v === "object") out[k] = Object.fromEntries(Object.entries(v as any).filter(([, x]) => isNum(x) || typeof x === "string").slice(0, 10));
  }
  return out;
}

/** 只保留已知欄位與型別；文字一律當純文字顯示，不會被當成 HTML 或程式執行 */
export function cleanDoc(x: any): AnalysisDoc {
  if (!x || typeof x !== "object") throw new Error("不是分析圖資料");
  if (!["TWSE", "TPEX"].includes(x.market) || !isStr(x.code, 8) || !/^[0-9A-Z]{4,6}$/.test(x.code)) throw new Error("市場或股票代號格式錯誤");
  if (!["D", "W", "M"].includes(x.tf)) throw new Error("週期格式錯誤");
  const drawings = (Array.isArray(x.drawings) ? x.drawings : []).slice(0, 5000).map((d: any) => ({
    id: isStr(d.id, 64) ? d.id : uid(), kind: isStr(d.kind, 30) ? d.kind : "line", layer: isStr(d.layer, 40) ? d.layer : "main",
    pts: (Array.isArray(d.pts) ? d.pts : []).slice(0, 20000).map(cleanAnchor),
    spts: Array.isArray(d.spts) ? d.spts.slice(0, 4).filter((s: any) => isNum(s?.sx) && isNum(s?.sy)).map((s: any) => ({ sx: s.sx, sy: s.sy })) : undefined,
    pr: Array.isArray(d.pr) ? d.pr.filter(isNum).slice(0, 20000) : undefined,
    style: cleanStyle(d.style), name: isStr(d.name, 200) ? d.name : undefined, text: isStr(d.text, 5000) ? d.text : undefined,
    locked: !!d.locked, hidden: !!d.hidden, group: isStr(d.group, 64) ? d.group : undefined, meta: cleanMeta(d.meta), createdAt: isNum(d.createdAt) ? d.createdAt : Date.now(),
  }));
  return {
    id: isStr(x.id, 64) ? x.id : uid(), market: x.market, code: x.code, name: isStr(x.name, 60) ? x.name : x.code, tf: x.tf, title: isStr(x.title, 200) ? x.title : `${x.code} 分析`,
    createdAt: isNum(x.createdAt) ? x.createdAt : Date.now(), updatedAt: isNum(x.updatedAt) ? x.updatedAt : Date.now(),
    cutoffDate: isStr(x.cutoffDate, 10) && DATE.test(x.cutoffDate) ? x.cutoffDate : "", cutoffPrice: isNum(x.cutoffPrice) ? x.cutoffPrice : 0,
    thumb: isStr(x.thumb, 600000) && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(x.thumb) ? x.thumb : undefined,
    view: x.view && isNum(x.view.from) && isNum(x.view.to) ? { from: x.view.from, to: x.view.to } : undefined,
    indicators: (Array.isArray(x.indicators) ? x.indicators : []).slice(0, 40).filter((c: any) => isStr(c?.type, 20) && Array.isArray(c.params)).map((c: any) => ({ id: isStr(c.id, 64) ? c.id : uid(), type: c.type, params: c.params.filter(isNum).slice(0, 10), colors: (c.colors ?? []).filter((v: any) => typeof v === "string" && COLOR.test(v)).slice(0, 10), visible: c.visible !== false })),
    layers: (Array.isArray(x.layers) ? x.layers : []).slice(0, 30).filter((l: any) => isStr(l?.id, 40)).map((l: any) => ({ id: l.id, name: isStr(l.name, 60) ? l.name : l.id, kind: l.kind === "screen" ? "screen" : "chart", visible: l.visible !== false, locked: !!l.locked })),
    drawings, note: isStr(x.note, 100000) ? x.note : "", pattern: isStr(x.pattern, 60) ? x.pattern : "", direction: ["up", "down", "flat"].includes(x.direction) ? x.direction : "",
    watchPrice: isNum(x.watchPrice) ? x.watchPrice : undefined, targetPrice: isNum(x.targetPrice) ? x.targetPrice : undefined, stopPrice: isNum(x.stopPrice) ? x.stopPrice : undefined, horizon: isNum(x.horizon) ? x.horizon : undefined,
    tags: Array.isArray(x.tags) ? x.tags.filter((t: any) => isStr(t, 30)).slice(0, 20) : [], fav: !!x.fav, deletedAt: isNum(x.deletedAt) ? x.deletedAt : undefined, chartType: isStr(x.chartType, 10) ? x.chartType : undefined,
  };
}

export async function readFileText(f: File, max = JSON_MAX): Promise<string> {
  if (f.size > max) throw new Error(`檔案超過 ${Math.round(max / 1024 / 1024)} MB 上限`);
  return f.text();
}

/** 匯入單張分析或完整備份。匯入的分析一律建立新 ID，不覆蓋現有資料 */
export async function importJsonFile(f: File): Promise<string> {
  const txt = await readFileText(f);
  let j: any;
  try {
    j = JSON.parse(txt);
  } catch {
    throw new Error("不是有效的 JSON 檔案");
  }
  if (j?.app !== "k-canvas") throw new Error("這不是 K-Canvas 匯出的檔案");
  if (j.kind === "analysis") {
    const d = cleanDoc(j.data);
    d.id = uid();
    d.title = d.title + "（匯入）";
    d.updatedAt = Date.now();
    await db.analyses.add(d);
    return `已匯入「${d.title}」`;
  }
  if (j.kind === "backup") {
    const list = (Array.isArray(j.analyses) ? j.analyses : []).map(cleanDoc);
    const exist = new Set((await db.analyses.toArray()).map((a) => a.id));
    let n = 0, skip = 0;
    for (const d of list) {
      if (exist.has(d.id)) { skip++; continue; }
      await db.analyses.add(d);
      n++;
    }
    const ids = new Set(list.map((d: AnalysisDoc) => d.id));
    let nv = 0;
    for (const v of Array.isArray(j.versions) ? j.versions : []) {
      try {
        if (!ids.has(v.analysisId) || !isStr(v.id, 64)) continue;
        if (await db.versions.get(v.id)) continue;
        await db.versions.add({ id: v.id, analysisId: v.analysisId, createdAt: isNum(v.createdAt) ? v.createdAt : Date.now(), committed: !!v.committed, label: isStr(v.label, 200) ? v.label : "版本", snapshot: cleanDoc(v.snapshot) });
        nv++;
      } catch {}
    }
    return `已還原 ${n} 張分析圖、${nv} 個版本${skip ? `（${skip} 張已存在，未覆蓋）` : ""}`;
  }
  throw new Error("無法辨識的檔案內容");
}

export async function duplicateDoc(id: string) {
  const d = await db.analyses.get(id);
  if (!d) return;
  await db.analyses.add({ ...structuredClone(d), id: uid(), title: d.title + "（副本）", createdAt: Date.now(), updatedAt: Date.now(), fav: false });
}

export { saveNow };
