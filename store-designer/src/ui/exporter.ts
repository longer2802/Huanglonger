/** 匯出：PNG 圖片、CSV 設備清單、A4 PDF 提案書。全部在瀏覽器裡產生，不上傳。 */
import type { App } from "./app";
import { jsPDF } from "jspdf";
import { FONT_STACK, loadImageEl } from "../render/textures";
import { DISCLAIMER } from "../core/checks";
import { fmtSec } from "../core/flow";
import { byId, MODE_NAMES, polyOf, seatCount } from "../core/model";
import { spec, isZone } from "../core/catalog";
import { matName } from "../core/styles";
import { m2ToPing, polyArea } from "../core/geom";
import { download, fileBase } from "./util";
import { schemeMetrics, FACE_NAME } from "./panels";
import type { CamPreset } from "../render/scene3d";

export const EXPORT_NOTE = "本圖為空間規劃及設計溝通示意，實際施工尺寸、機電、給排水、排煙及法規需求，仍須由相關專業人員現場確認。";

export const RES_PRESETS = [
  { key: "1080x1080", name: "1080×1080 方形", w: 1080, h: 1080 },
  { key: "1920x1080", name: "1920×1080 橫式", w: 1920, h: 1080 },
  { key: "1080x1350", name: "1080×1350 直式", w: 1080, h: 1350 },
  { key: "1080x1920", name: "1080×1920 限時動態", w: 1080, h: 1920 },
  { key: "custom", name: "自訂尺寸", w: 0, h: 0 },
];

const INK = "#252925";
const GREEN = "#315B49";
const SOFT = "#D7E3D8";
const BG = "#F7F7F5";

function font(px: number, weight = 400) {
  return `${weight} ${px}px ${FONT_STACK.sans}`;
}

function loadUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error("圖片產生失敗"));
    im.src = url;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const ch of para) {
      if (ctx.measureText(line + ch).width > maxW && line) {
        out.push(line);
        line = ch;
      } else line += ch;
    }
    out.push(line);
  }
  return out;
}

function textBlock(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const lines = wrap(ctx, text, maxW);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + lines.length * lh;
}

function contain(ctx: CanvasRenderingContext2D, im: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number) {
  const r = Math.min(w / im.width, h / im.height);
  const dw = im.width * r;
  const dh = im.height * r;
  ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/** 圖片下方加上專案名稱與示意聲明（不擋到主圖） */
function footer(ctx: CanvasRenderingContext2D, w: number, h: number, title: string) {
  const fh = Math.max(52, Math.round(h * 0.05));
  const pad = Math.round(fh * 0.4);
  const tSize = Math.round(fh * 0.32);
  const nSize = Math.max(11, Math.round(fh * 0.22));
  ctx.font = font(tSize, 700);
  const titleW = ctx.measureText(title).width;
  ctx.font = font(nSize);
  const noteW = ctx.measureText(EXPORT_NOTE).width;
  // 寬度夠就標題、聲明同一行；不夠就上下兩行（聲明再自動換行）
  const oneRow = titleW + pad * 3 + noteW <= w;
  const noteLines = oneRow ? [EXPORT_NOTE] : wrap(ctx, EXPORT_NOTE, w - pad * 2);
  const lh = Math.round(nSize * 1.45);
  const H = oneRow ? fh : Math.round(pad * 1.6 + tSize * 1.3 + noteLines.length * lh);
  ctx.fillStyle = "rgba(255,255,255,0.94)";
  ctx.fillRect(0, h - H, w, H);
  ctx.textBaseline = "middle";
  ctx.fillStyle = INK;
  ctx.font = font(tSize, 700);
  if (oneRow) {
    ctx.fillText(title, pad, h - H / 2);
    ctx.font = font(nSize);
    ctx.fillStyle = "#5b625b";
    ctx.fillText(EXPORT_NOTE, pad * 2 + titleW, h - H / 2);
  } else {
    let y = h - H + pad * 0.8 + tSize * 0.65;
    ctx.fillText(title, pad, y);
    y += tSize * 0.65 + lh * 0.6;
    ctx.font = font(nSize);
    ctx.fillStyle = "#5b625b";
    for (const l of noteLines) {
      ctx.fillText(l, pad, y);
      y += lh;
    }
  }
  ctx.textBaseline = "alphabetic";
}

function canvas(w: number, h: number, bg = "#ffffff") {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  return { c, ctx };
}

function need3d(app: App) {
  if (!app.s3) throw new Error("這台裝置無法使用 3D，只能匯出 2D 平面圖、清單與資料。");
  return app.s3;
}

const PRESET: Record<string, CamPreset> = { iso: "iso", front: "front", interior: "customer", "cart-front": "front", "cart-side": "left" };
const NAMES: Record<string, string> = { plan: "2D平面位置圖", view: "3D空間模擬圖", iso: "3D鳥瞰圖", front: "正面模擬圖", interior: "室內模擬圖", "cart-front": "攤車正面圖", "cart-side": "攤車側面圖", brand: "品牌Logo配置圖", flow: "營運動線分析圖" };

export async function renderImage(app: App, key: string, w: number, h: number, dims = true): Promise<HTMLCanvasElement> {
  const title = `${app.p.brand.nameZh || app.p.name}｜${NAMES[key] ?? ""}｜${app.s.name}`;
  const { c, ctx } = canvas(w, h);
  if (key === "plan") {
    const url = await app.p2.toPng(w, h, dims);
    ctx.drawImage(await loadUrl(url), 0, 0, w, h);
  } else if (key === "flow") {
    const wasFlow = app.p2.showFlow;
    app.p2.showFlow = true;
    const side = w > h ? Math.round(w * 0.32) : 0;
    const bottom = w > h ? 0 : Math.round(h * 0.3);
    const url = await app.p2.toPng(w - side, h - bottom, false);
    app.p2.showFlow = wasFlow;
    app.p2.render();
    ctx.drawImage(await loadUrl(url), 0, 0, w - side, h - bottom);
    drawFlowSummary(app, ctx, w - side, side ? 0 : h - bottom, side || w, side ? h : bottom);
  } else if (key === "brand") {
    await drawBrandSheet(app, ctx, w, h);
  } else {
    const s3 = need3d(app);
    const url = key === "view" ? s3.capture(w, h) : s3.captureView(PRESET[key] ?? "iso", w, h);
    ctx.drawImage(await loadUrl(url), 0, 0, w, h);
  }
  footer(ctx, w, h, title);
  return c;
}

function drawFlowSummary(app: App, ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const f = app.flow;
  ctx.fillStyle = BG;
  ctx.fillRect(x, y, w, h);
  const pad = Math.round(Math.min(w, h) * 0.06) + 10;
  const fs = Math.max(14, Math.round(Math.min(w * 0.05, h * 0.045, 30)));
  let cy = y + pad + fs;
  ctx.fillStyle = GREEN;
  ctx.font = font(fs * 1.25, 700);
  ctx.fillText("營運動線分析", x + pad, cy);
  cy += fs * 1.8;
  const v = (n: number | null | undefined, u: string, d = 1) => (n === null || n === undefined ? "待設定" : `${n.toFixed(d)} ${u}`);
  const rows: [string, string][] = f
    ? [
        ["每筆訂單移動距離", v(f.perOrderM, "公尺")],
        ["每日累積移動距離", v(f.perDayM, "公尺", 0)],
        ["每日移動時間", v(f.perDayMin, "分鐘", 0)],
        ["平均出餐時間", f.leadSec === null ? "待設定" : fmtSec(f.leadSec)],
        ["每小時產能", f.capacityPerHour === null ? "待設定" : `${f.capacityPerHour} 單`],
        ["工作站瓶頸", f.bottleneck ?? "待設定"],
        ["動線交叉點", `${f.crossings.length} 處`],
        ["移動時間納入計算", app.s.ops.includeMove ? "是" : "否"],
      ]
    : [["動線", "待設定"]];
  for (const [k, val] of rows) {
    ctx.font = font(fs * 0.8);
    ctx.fillStyle = "#5b625b";
    ctx.fillText(k, x + pad, cy);
    ctx.font = font(fs, 700);
    ctx.fillStyle = INK;
    ctx.fillText(val, x + pad, cy + fs * 1.15);
    cy += fs * 2.35;
    if (cy > y + h - pad) break;
  }
  ctx.font = font(fs * 0.7);
  ctx.fillStyle = "#5b625b";
  if (cy < y + h - pad - fs * 3) textBlock(ctx, "數據依你輸入的工作站秒數、員工人數與每日訂單數計算，沒有填的項目顯示「待設定」。", x + pad, cy, w - pad * 2, fs);
}

async function drawBrandSheet(app: App, ctx: CanvasRenderingContext2D, w: number, h: number) {
  const b = app.p.brand;
  ctx.fillStyle = b.accent || BG;
  ctx.fillRect(0, 0, w, h);
  const pad = Math.round(Math.min(w, h) * 0.05);
  const land = w >= h;
  const picW = land ? Math.round(w * 0.58) : w - pad * 2;
  const picH = land ? h - pad * 2 - 60 : Math.round(h * 0.45);
  if (app.s3) {
    const url = app.s3.captureView(app.p.mode === "interior" ? "front" : "front", picW, picH);
    ctx.drawImage(await loadUrl(url), pad, pad, picW, picH);
  }
  const x = land ? pad * 2 + picW : pad;
  let y = land ? pad : pad * 2 + picH;
  const cw = land ? w - x - pad : w - pad * 2;
  const fs = Math.max(14, Math.round(Math.min(cw * 0.06, 30)));
  if (b.logoId) {
    const im = await loadImageEl(b.logoId);
    if (im) {
      contain(ctx, im, x, y, cw * 0.5, fs * 5);
      y += fs * 5.6;
    }
  }
  ctx.fillStyle = b.primary;
  ctx.font = font(fs * 1.5, 700);
  ctx.fillText(b.nameZh || app.p.name, x, y + fs);
  y += fs * 1.9;
  ctx.fillStyle = INK;
  ctx.font = font(fs * 0.85);
  if (b.nameEn) { ctx.fillText(b.nameEn, x, y + fs * 0.4); y += fs * 1.3; }
  if (b.slogan) y = textBlock(ctx, `「${b.slogan}」`, x, y + fs * 0.4, cw, fs * 1.2) + fs * 0.4;
  y += fs * 0.6;
  for (const [i, [n, col]] of ([["主要", b.primary], ["輔助", b.secondary], ["淺色", b.accent]] as const).entries()) {
    const sx = x + i * (fs * 4.2);
    ctx.fillStyle = col;
    ctx.fillRect(sx, y, fs * 3.4, fs * 2);
    ctx.strokeStyle = "#0002";
    ctx.strokeRect(sx, y, fs * 3.4, fs * 2);
    ctx.fillStyle = INK;
    ctx.font = font(fs * 0.62);
    ctx.fillText(`${n} ${col}`, sx, y + fs * 2.7);
  }
  y += fs * 3.6;
  ctx.font = font(fs * 0.8, 700);
  ctx.fillText("Logo 與圖片位置", x, y);
  y += fs * 1.3;
  ctx.font = font(fs * 0.7);
  const ds = app.s.decals;
  const signs = app.s.objects.filter((o) => ["sign", "bladesign", "banner"].includes(o.type));
  const lines = [
    ...signs.map((o) => `・${o.name}：${(o.props?.logo ?? "left") === "none" ? "文字招牌" : "Logo＋文字"}，離地 ${Math.round(o.y * 100)} 公分`),
    ...ds.map((d) => `・${d.name}：${d.targetId.startsWith("wall:") ? `牆面${+d.targetId.slice(5) + 1}` : byId(app.s, d.targetId)?.name ?? ""} ${FACE_NAME[d.face]}，寬 ${Math.round(d.w * 100)} 公分`),
  ];
  if (!lines.length) lines.push("・尚未張貼品牌圖片");
  for (const l of lines) {
    if (y > h - pad - 70) break;
    y = textBlock(ctx, l, x, y, cw, fs * 1.05);
  }
}

export async function exportPng(app: App, key: string, opt: { w: number; h: number; dims: boolean }) {
  app.toast("產生圖片中…", "info", 1200);
  await new Promise((r) => setTimeout(r, 30));
  const c = await renderImage(app, key, opt.w, opt.h, opt.dims);
  const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
  download(`${fileBase(app.p.brand.nameEn, key)}_${opt.w}x${opt.h}.png`, blob, "image/png");
  app.toast("已下載圖片。", "ok", 1800);
}

// ───────── CSV

export function equipRows(app: App) {
  const s = app.s;
  return s.objects
    .filter((o) => !isZone(o.type))
    .map((o) => ({
      name: o.name,
      cat: o.cat,
      type: spec(o.type).name,
      w: Math.round(o.w * 100),
      d: Math.round(o.d * 100),
      h: Math.round(o.h * 100),
      x: Math.round(o.x * 100),
      z: Math.round(o.z * 100),
      y: Math.round(o.y * 100),
      rot: Math.round(o.rot),
      station: s.stations.find((x) => x.id === o.stationId)?.name ?? "",
      material: o.material ? matName(o.material) : "預設",
      color: o.color ?? "",
      price: o.price ?? null,
      parent: o.parentId ? byId(s, o.parentId)?.name ?? "" : "",
      note: o.needsCheck ? "高度待確認" : o.hidden ? "隱藏" : "",
    }));
}

export function csvText(app: App) {
  const head = ["名稱", "分類", "類型", "寬(公分)", "深(公分)", "高(公分)", "X(公分)", "Y(公分)", "離地(公分)", "旋轉(度)", "工作站", "材質", "顏色", "價格(自行輸入)", "放在", "備註"];
  const q = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = equipRows(app).map((r) => [r.name, r.cat, r.type, r.w, r.d, r.h, r.x, r.z, r.y, r.rot, r.station, r.material, r.color, r.price ?? "", r.parent, r.note].map(q).join(","));
  return "\uFEFF" + [head.join(","), ...rows, "", q(EXPORT_NOTE)].join("\r\n");
}

export function exportCsv(app: App) {
  download(`${fileBase(app.p.brand.nameEn, "equipment")}.csv`, csvText(app), "text/csv;charset=utf-8");
  app.toast("已下載設備清單（CSV）。", "ok");
}

// ───────── PDF

const PW = 1240;
const PH = 1754;
const M = 90;

function page(app: App, n: number, title: string) {
  const { c, ctx } = canvas(PW, PH);
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, PW, 12);
  ctx.fillStyle = "#7a827a";
  ctx.font = font(20);
  ctx.fillText(`${app.p.brand.nameZh || app.p.name}｜${app.s.name}`, M, 60);
  ctx.textAlign = "right";
  ctx.fillText(String(n), PW - M, 60);
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = font(44, 700);
  ctx.fillText(title, M, 140);
  ctx.fillStyle = SOFT;
  ctx.fillRect(M, 162, 120, 6);
  ctx.font = font(17);
  ctx.fillStyle = "#7a827a";
  textBlock(ctx, EXPORT_NOTE, M, PH - 70, PW - M * 2, 24);
  return { c, ctx };
}

function kv(ctx: CanvasRenderingContext2D, rows: [string, string][], x: number, y: number, w: number) {
  ctx.font = font(24);
  for (const [k, v] of rows) {
    ctx.fillStyle = "#5b625b";
    ctx.fillText(k, x, y);
    ctx.fillStyle = INK;
    ctx.font = font(24, 700);
    ctx.fillText(v, x + w * 0.42, y);
    ctx.font = font(24);
    ctx.strokeStyle = "#e5e7e2";
    ctx.beginPath();
    ctx.moveTo(x, y + 16);
    ctx.lineTo(x + w, y + 16);
    ctx.stroke();
    y += 50;
  }
  return y;
}

async function img(ctx: CanvasRenderingContext2D, url: string, x: number, y: number, w: number, h: number) {
  const im = await loadUrl(url);
  ctx.drawImage(im, x, y, w, h);
  ctx.strokeStyle = "#e5e7e2";
  ctx.strokeRect(x, y, w, h);
}

export async function buildPdfPages(app: App): Promise<{ title: string; c: HTMLCanvasElement }[]> {
  const s = app.s;
  const p = app.p;
  const b = p.brand;
  const out: { title: string; c: HTMLCanvasElement }[] = [];
  const W = PW - M * 2;
  const area = polyArea(polyOf(s));
  const met = schemeMetrics(app);
  let n = 1;

  // 封面
  {
    const { c, ctx } = canvas(PW, PH, BG);
    ctx.fillStyle = GREEN;
    ctx.fillRect(0, 0, PW, 16);
    if (b.logoId) {
      const im = await loadImageEl(b.logoId);
      if (im) contain(ctx, im, M, 110, 300, 160);
    }
    ctx.fillStyle = INK;
    ctx.font = font(68, 700);
    ctx.fillText(b.nameZh || p.name, M, 360);
    ctx.font = font(30);
    ctx.fillStyle = "#5b625b";
    if (b.nameEn) ctx.fillText(b.nameEn, M, 410);
    if (b.slogan) ctx.fillText(`「${b.slogan}」`, M, 460);
    ctx.fillStyle = GREEN;
    ctx.font = font(40, 700);
    ctx.fillText("店面設計提案", M, 560);
    ctx.font = font(26);
    ctx.fillStyle = INK;
    ctx.fillText(`${MODE_NAMES[p.mode]}・${p.kind}・${s.name}`, M, 610);
    ctx.fillText(new Date().toLocaleDateString("zh-TW", { year: "numeric", month: "long", day: "numeric" }), M, 650);
    if (app.s3) await img(ctx, app.s3.captureView("iso", W, 820), M, 710, W, 820);
    ctx.font = font(18);
    ctx.fillStyle = "#7a827a";
    textBlock(ctx, EXPORT_NOTE, M, PH - 90, W, 26);
    out.push({ title: "封面", c });
  }

  // 1 空間尺寸與平面圖
  {
    const { c, ctx } = page(app, n++, "空間尺寸與平面配置");
    let y = kv(ctx, [
      ["空間類型", `${MODE_NAMES[p.mode]}（${p.kind}）`],
      ["寬 × 深 × 高", `${s.space.w.toFixed(2)} × ${s.space.d.toFixed(2)} × ${s.space.h.toFixed(2)} 公尺`],
      ["面積", `${area.toFixed(2)} ㎡（約 ${m2ToPing(area).toFixed(2)} 坪）`],
      ["設備／家具數量", `${met.count} 項`],
      ["座位數", `${seatCount(s)} 席`],
    ], M, 230, W);
    y += 20;
    const h = PH - y - 140;
    await img(ctx, await app.p2.toPng(W, h, true), M, y, W, h);
    out.push({ title: "平面配置", c });
  }

  // 2 3D 視圖
  if (app.s3) {
    const { c, ctx } = page(app, n++, "3D 空間模擬");
    const views: [CamPreset, string][] = p.mode === "cart" ? [["iso", "鳥瞰"], ["front", "正面"], ["left", "側面"]] : p.mode === "booth" ? [["iso", "鳥瞰"], ["front", "正面"], ["customer", "顧客視角"]] : [["iso", "鳥瞰"], ["customer", "顧客進門"], ["staff", "員工工作區"]];
    const h = Math.floor((PH - 230 - 140 - (views.length - 1) * 30) / views.length);
    let y = 210;
    for (const [v, label] of views) {
      await img(ctx, app.s3.captureView(v, W, h - 40), M, y + 34, W, h - 40);
      ctx.fillStyle = INK;
      ctx.font = font(24, 700);
      ctx.fillText(label, M, y + 24);
      y += h + 30;
    }
    out.push({ title: "3D", c });
  }

  // 3 店面外觀
  const facade = s.objects.filter((o) => ["sign", "bladesign", "awning", "menuboard", "banner", "backdrop"].includes(o.type));
  if (app.s3 && facade.length) {
    const { c, ctx } = page(app, n++, p.mode === "interior" ? "店面外觀與招牌" : "攤位外觀與招牌");
    await img(ctx, app.s3.captureView("front", W, 820), M, 210, W, 820);
    ctx.fillStyle = INK;
    let y = 1100;
    ctx.font = font(24);
    for (const o of facade.slice(0, 12)) {
      y = textBlock(ctx, `・${o.name}：${Math.round(o.w * 100)}×${Math.round(o.h * 100)} 公分，離地 ${Math.round(o.y * 100)} 公分${o.props?.style ? `，${{ flat: "平面", lightbox: "燈箱", wood: "木質", round: "圓形", letters: "立體字", neon: "霓虹", banner: "布條" }[o.props.style as "flat"] ?? ""}招牌` : ""}`, M, y, W, 36) + 6;
    }
    out.push({ title: "外觀", c });
  }

  // 4 品牌應用
  if (b.logoId || s.decals.length) {
    const { c, ctx } = page(app, n++, "品牌應用");
    const sheet = canvas(W, 1300).c;
    await drawBrandSheet(app, sheet.getContext("2d")!, W, 1300);
    ctx.drawImage(sheet, M, 210);
    out.push({ title: "品牌", c });
  }

  // 5 設備清單（可能多頁）
  {
    const rows = equipRows(app);
    const per = 30;
    for (let i = 0; i < Math.max(1, rows.length); i += per) {
      const { c, ctx } = page(app, n++, i === 0 ? "設備與家具清單" : "設備與家具清單（續）");
      const cols: [string, number][] = [["名稱", 0], ["寬×深×高（公分）", 330], ["工作站", 620], ["材質", 790], ["價格", 960]];
      ctx.font = font(22, 700);
      ctx.fillStyle = GREEN;
      for (const [t, x] of cols) ctx.fillText(t, M + x, 230);
      ctx.font = font(21);
      let y = 280;
      for (const r of rows.slice(i, i + per)) {
        ctx.fillStyle = INK;
        ctx.fillText(r.name.slice(0, 13), M, y);
        ctx.fillText(`${r.w}×${r.d}×${r.h}`, M + 330, y);
        ctx.fillText(r.station.slice(0, 7), M + 620, y);
        ctx.fillText(r.material.slice(0, 7), M + 790, y);
        ctx.fillText(r.price === null ? "待設定" : `$${r.price.toLocaleString()}`, M + 960, y);
        ctx.strokeStyle = "#eceee9";
        ctx.beginPath();
        ctx.moveTo(M, y + 14);
        ctx.lineTo(M + W, y + 14);
        ctx.stroke();
        y += 44;
      }
      if (i + per >= rows.length) {
        ctx.font = font(22, 700);
        y += 20;
        ctx.fillText(`設備預算合計：${met.equipBudget === null ? "待設定" : `$${Math.round(met.equipBudget).toLocaleString()}`}（${met.pricedCount}/${met.count} 項有填價格）`, M, y);
        ctx.font = font(19);
        ctx.fillStyle = "#5b625b";
        ctx.fillText("尺寸為參考值；價格由使用者自行輸入，本系統不提供市場報價。", M, y + 40);
      }
      out.push({ title: "設備清單", c });
    }
  }

  // 6 營運動線
  const bound = s.objects.some((o) => o.stationId);
  if (bound && app.flow) {
    const { c, ctx } = page(app, n++, "營運動線分析");
    const was = app.p2.showFlow;
    app.p2.showFlow = true;
    const url = await app.p2.toPng(W, 820, false);
    app.p2.showFlow = was;
    app.p2.render();
    await img(ctx, url, M, 210, W, 820);
    const f = app.flow;
    const v = (x: number | null, u: string, d = 1) => (x === null ? "待設定" : `${x.toFixed(d)} ${u}`);
    let y = kv(ctx, [
      ["每筆訂單移動距離", v(f.perOrderM, "公尺")],
      ["每日累積移動距離", v(f.perDayM, "公尺", 0)],
      ["平均出餐時間", f.leadSec === null ? "待設定" : fmtSec(f.leadSec)],
      ["每小時產能", f.capacityPerHour === null ? "待設定" : `${f.capacityPerHour} 單`],
      ["工作站瓶頸", f.bottleneck ?? "待設定"],
      ["動線交叉", `${f.crossings.length} 處`],
      ["移動時間納入模擬", s.ops.includeMove ? "是" : "否"],
    ], M, 1090, W);
    if (f.missing.length) {
      ctx.font = font(19);
      ctx.fillStyle = "#8a5a00";
      textBlock(ctx, `尚未設定：${f.missing.join("；")}`, M, y, W, 28);
    }
    out.push({ title: "動線", c });
  }

  // 7 空間檢查
  {
    const { c, ctx } = page(app, n++, "空間合理性檢查");
    let y = 230;
    if (!app.issues.length) {
      ctx.font = font(26);
      ctx.fillStyle = GREEN;
      ctx.fillText("依目前設定的門檻，沒有發現問題。", M, y);
      y += 60;
    }
    for (const i of app.issues.slice(0, 22)) {
      ctx.fillStyle = i.level === "error" ? "#c0392b" : i.level === "warn" ? "#d08a00" : GREEN;
      ctx.beginPath();
      ctx.arc(M + 10, y - 8, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.font = font(23, 700);
      ctx.fillText(i.title, M + 32, y);
      ctx.font = font(20);
      ctx.fillStyle = "#5b625b";
      y = textBlock(ctx, i.detail, M + 32, y + 32, W - 32, 28) + 22;
      if (y > PH - 260) break;
    }
    ctx.font = font(20);
    ctx.fillStyle = "#5b625b";
    textBlock(ctx, DISCLAIMER, M, Math.max(y + 10, PH - 230), W, 28);
    out.push({ title: "檢查", c });
  }

  // 8 多方案比較
  if (p.schemes.length > 1) {
    const { c, ctx } = page(app, n++, "多方案比較");
    const list = p.schemes.map((x) => ({ s: x, m: schemeMetrics(app, x) }));
    const colW = Math.min(300, (W - 260) / list.length);
    ctx.font = font(22, 700);
    ctx.fillStyle = GREEN;
    list.forEach((r, i) => ctx.fillText(r.s.name.slice(0, 10), M + 260 + i * colW, 230));
    const money = (x: number | null) => (x === null ? "待設定" : `$${Math.round(x).toLocaleString()}`);
    const rows: [string, (r: (typeof list)[number]) => string][] = [
      ["使用坪數", (r) => `${r.m.ping.toFixed(2)} 坪`],
      ["設備數量", (r) => `${r.m.count}`],
      ["座位數", (r) => `${r.m.seats}`],
      ["工作區面積", (r) => (r.m.work ? `${r.m.work.toFixed(1)} ㎡` : "未標示")],
      ["顧客區面積", (r) => (r.m.guest ? `${r.m.guest.toFixed(1)} ㎡` : "未標示")],
      ["設備預算", (r) => money(r.m.equipBudget)],
      ["裝潢預算", (r) => money(r.m.reno)],
      ["總投入成本", (r) => money(r.m.total)],
    ];
    let y = 290;
    for (const [k, fn] of rows) {
      ctx.font = font(22);
      ctx.fillStyle = "#5b625b";
      ctx.fillText(k, M, y);
      ctx.fillStyle = INK;
      list.forEach((r, i) => ctx.fillText(fn(r), M + 260 + i * colW, y));
      y += 52;
    }
    out.push({ title: "方案比較", c });
  }
  return out;
}

export async function exportPdf(app: App) {
  app.toast("產生 PDF 中，請稍候…", "info", 2500);
  await new Promise((r) => setTimeout(r, 40));
  const pages = await buildPdfPages(app);
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  pages.forEach((pg, i) => {
    if (i) pdf.addPage();
    pdf.addImage(pg.c.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, 210, 297);
  });
  pdf.setProperties({ title: `${app.p.name} 店面設計提案`, creator: "創業營運模擬器 2.0" });
  const blob = pdf.output("blob");
  download(`${fileBase(app.p.brand.nameEn, "proposal")}.pdf`, blob, "application/pdf");
  app.toast(`已下載 PDF（${pages.length} 頁）。`, "ok", 3000);
}
