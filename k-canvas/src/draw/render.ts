// 把繪圖物件轉成「基本圖元」，同一份圖元用於繪製與點選判定（hit testing）
import type { Drawing, Style } from "./types";
import type { Mapper } from "./coords";
import { FIB_EXT, FIB_LEVELS, FIB_TIME } from "./tools";
import { evaluatePattern, patternOf } from "./patterns";

export interface Pt { x: number; y: number }
type Base = { color?: string; width?: number; dash?: Style["dash"]; alpha?: number };
export type Prim =
  | (Base & { t: "line"; a: Pt; b: Pt; extL?: boolean; extR?: boolean; arrow?: boolean })
  | (Base & { t: "path"; pts: Pt[]; closed?: boolean; fill?: string; fillAlpha?: number; curve?: boolean })
  | (Base & { t: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill?: string; fillAlpha?: number })
  | (Base & { t: "text"; x: number; y: number; s: string; size?: number; bg?: string; fg?: string; align?: CanvasTextAlign; base?: CanvasTextBaseline; bold?: boolean })
  | (Base & { t: "stroke"; pts: Pt[]; pr?: number[] })
  | (Base & { t: "fill"; pts: Pt[]; fill: string; fillAlpha: number });

export interface Env {
  w: number;
  h: number;
  text: string;
  panel: string;
  up: string;
  down: string;
  pricePrec: number;
}

const fmt = (p: number, prec: number) => p.toFixed(prec);
const pct = (a: number, b: number) => (a === 0 ? "—" : `${(((b - a) / a) * 100).toFixed(2)}%`);

/** 線段延伸到畫面邊界 */
export function extend(a: Pt, b: Pt, w: number, extL?: boolean, extR?: boolean): [Pt, Pt] {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (Math.abs(dx) < 1e-9) {
    return [extL ? { x: a.x, y: dy > 0 ? -1e4 : 1e4 } : a, extR ? { x: b.x, y: dy > 0 ? 1e4 : -1e4 } : b];
  }
  const k = dy / dx;
  const at = (x: number) => ({ x, y: a.y + k * (x - a.x) });
  const left = dx > 0 ? -50 : w + 50, right = dx > 0 ? w + 50 : -50;
  return [extL ? at(left) : a, extR ? at(right) : b];
}

export function build(d: Drawing, m: Mapper, env: Env): Prim[] {
  const s = d.style;
  const base: Base = { color: s.color, width: s.width, dash: s.dash, alpha: s.opacity };
  const P = d.pts.map((a) => m.toPx(a));
  if (P.some((p) => !p) && d.kind !== "note") return [];
  const p = P as Pt[];
  const out: Prim[] = [];
  const L = (a: Pt, b: Pt, o: Partial<Base> & { extL?: boolean; extR?: boolean; arrow?: boolean } = {}) => out.push({ t: "line", a, b, ...base, ...o });
  const T = (x: number, y: number, str: string, o: Partial<Extract<Prim, { t: "text" }>> = {}) => out.push({ t: "text", x, y, s: str, color: s.color, size: 11, ...o });
  const priceTag = (y: number, price: number, color = s.color) => T(env.w - 4, y, fmt(price, env.pricePrec), { align: "right", base: "middle", bg: color, fg: "#0B1220", bold: true });
  const fillRect = (a: Pt, b: Pt, fill = s.fill, alpha = s.fillOpacity ?? 0.1, extR = false) => {
    const x2 = extR ? env.w + 50 : b.x;
    out.push({ t: "fill", pts: [a, { x: x2, y: a.y }, { x: x2, y: b.y }, { x: a.x, y: b.y }], fill: fill ?? s.color, fillAlpha: alpha });
  };
  const i = (k: number) => m.anchorIdx(d.pts[k]);
  const pr = (k: number) => d.pts[k].p;

  switch (d.kind) {
    case "pen": case "ppen": case "marker":
      out.push({ t: "stroke", pts: p, pr: d.kind === "ppen" ? d.pr : undefined, ...base });
      break;
    case "line": case "ray": case "xline": case "trendup": case "trenddn": case "neck": case "diverge": case "arrow": {
      if (p.length < 2) break;
      L(p[0], p[1], { extL: s.extendL, extR: s.extendR, arrow: d.kind === "arrow" });
      if (d.text) T((p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2 - 8, d.text, { align: "center" });
      if (s.showPrice) { priceTag(p[0].y, pr(0)); priceTag(p[1].y, pr(1)); }
      break;
    }
    case "hline": case "support": case "resist": {
      const y = p[0].y;
      L({ x: s.extendL ? -50 : p[0].x, y }, { x: s.extendR ? env.w + 50 : p[0].x + 200, y });
      T(8, y - 8, d.text || (d.kind === "support" ? "支撐" : d.kind === "resist" ? "壓力" : ""), { base: "bottom" });
      if (s.showPrice !== false) priceTag(y, pr(0));
      break;
    }
    case "vline": {
      L({ x: p[0].x, y: -10 }, { x: p[0].x, y: env.h + 10 });
      T(p[0].x + 4, 14, d.text || m.dateLabel(i(0)));
      break;
    }
    case "polyline": case "bull": case "bear": case "range": {
      out.push({ t: "path", pts: p, ...base });
      if (["bull", "bear", "range"].includes(d.kind) && p.length) {
        const last = p[p.length - 1];
        const lab = d.kind === "bull" ? "多方劇本" : d.kind === "bear" ? "空方劇本" : "盤整劇本";
        T(last.x + 6, last.y, `${lab} ${fmt(d.pts[d.pts.length - 1].p, env.pricePrec)}${d.meta?.expectDate ? `（${d.meta.expectDate}）` : ""}`, { base: "middle", bg: env.panel });
        for (const q of p) out.push({ t: "ellipse", cx: q.x, cy: q.y, rx: 2.5, ry: 2.5, fill: s.color, fillAlpha: 1, ...base, width: 1 });
      }
      break;
    }
    case "polygon": case "triangle":
      out.push({ t: "path", pts: p, closed: true, fill: s.fill, fillAlpha: s.fillOpacity, ...base });
      break;
    case "curve":
      if (p.length >= 3) out.push({ t: "path", pts: p, curve: true, ...base });
      break;
    case "rect": case "ptmeasure": {
      if (p.length < 2) break;
      const q = [p[0], { x: p[1].x, y: p[0].y }, p[1], { x: p[0].x, y: p[1].y }];
      out.push({ t: "path", pts: q, closed: true, fill: s.fill, fillAlpha: s.fillOpacity, ...base });
      if (d.kind === "ptmeasure") {
        const n = Math.round(i(1) - i(0));
        T((p[0].x + p[1].x) / 2, Math.max(p[0].y, p[1].y) + 6, `${fmt(pr(1) - pr(0), env.pricePrec)}（${pct(pr(0), pr(1))}）・${n} 根`, { align: "center", base: "top", bg: env.panel });
      }
      break;
    }
    case "circle": {
      if (p.length < 2) break;
      const r = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
      out.push({ t: "ellipse", cx: p[0].x, cy: p[0].y, rx: r, ry: r, fill: s.fill, fillAlpha: s.fillOpacity, ...base });
      break;
    }
    case "ellipse": {
      if (p.length < 2) break;
      out.push({ t: "ellipse", cx: (p[0].x + p[1].x) / 2, cy: (p[0].y + p[1].y) / 2, rx: Math.abs(p[1].x - p[0].x) / 2, ry: Math.abs(p[1].y - p[0].y) / 2, fill: s.fill, fillAlpha: s.fillOpacity, ...base });
      break;
    }
    case "text":
      T(p[0].x, p[0].y, d.text || "文字", { size: s.fontSize ?? 14, base: "middle" });
      break;
    case "plabel":
      T(p[0].x + 8, p[0].y, `${d.text ? d.text + " " : ""}${fmt(pr(0), env.pricePrec)}`, { base: "middle", bg: s.color, fg: "#0B1220", bold: true });
      out.push({ t: "ellipse", cx: p[0].x, cy: p[0].y, rx: 3, ry: 3, fill: s.color, fillAlpha: 1, ...base });
      break;
    case "dlabel":
      L({ x: p[0].x, y: p[0].y }, { x: p[0].x, y: env.h }, { dash: "dot", width: 1 });
      T(p[0].x, p[0].y - 6, d.text || m.dateLabel(i(0)), { align: "center", base: "bottom", bg: s.color, fg: "#0B1220" });
      break;
    case "pin":
      out.push({ t: "path", pts: [p[0], { x: p[0].x - 7, y: p[0].y - 16 }, { x: p[0].x + 7, y: p[0].y - 16 }], closed: true, fill: s.color, fillAlpha: 1, ...base, width: 1 });
      out.push({ t: "ellipse", cx: p[0].x, cy: p[0].y - 18, rx: 7, ry: 7, fill: s.color, fillAlpha: 1, ...base, width: 1 });
      if (d.text) T(p[0].x + 10, p[0].y - 18, d.text, { base: "middle", bg: env.panel });
      break;
    case "channel": case "channelup": case "channeldn": case "simch": case "fibch": {
      if (p.length < 3) {
        if (p.length === 2) L(p[0], p[1]);
        break;
      }
      // 第三點決定平行線的價格位移（在第三點所在的索引處）
      const k = i(1) === i(0) ? 0 : (pr(1) - pr(0)) / (i(1) - i(0));
      const at = (j: number) => pr(0) + k * (j - i(0));
      const off = pr(2) - at(i(2));
      const mk = (o: number) => {
        const a = m.toPx({ ...d.pts[0], p: pr(0) + o })!, b = m.toPx({ ...d.pts[1], p: pr(1) + o })!;
        return [a, b] as [Pt, Pt];
      };
      if (d.kind === "fibch") {
        for (const lv of [0, 0.382, 0.618, 1, 1.618]) {
          const [a, b] = mk(off * lv);
          L(a, b, { extR: true, alpha: lv === 0 || lv === 1 ? 1 : 0.7, width: 1 });
          T(b.x + 4, b.y, String(lv), { base: "middle" });
        }
        break;
      }
      const [a1, b1] = mk(0), [a2, b2] = mk(off);
      out.push({ t: "fill", pts: [a1, b1, b2, a2], fill: s.fill ?? s.color, fillAlpha: s.fillOpacity ?? 0.08 });
      L(a1, b1, { extR: s.extendR });
      L(a2, b2, { extR: s.extendR });
      if (d.kind === "simch") {
        const [a3, b3] = mk(-off);
        L(a3, b3, { extR: s.extendR });
        out.push({ t: "fill", pts: [a1, b1, b3, a3], fill: s.fill ?? s.color, fillAlpha: s.fillOpacity ?? 0.06 });
        T(b2.x + 4, b2.y, "手動模擬通道（非布林）", { base: "middle", bg: env.panel });
      } else {
        const [am, bm] = mk(off / 2);
        L(am, bm, { dash: "dot", width: 1, alpha: 0.6, extR: s.extendR });
      }
      break;
    }
    case "hchannel": case "szone": case "rzone": {
      if (p.length < 2) break;
      const a = { x: p[0].x, y: p[0].y }, b = { x: d.kind === "hchannel" ? p[1].x : p[0].x, y: p[1].y };
      const x2 = s.extendR ? env.w + 50 : Math.max(p[1].x, p[0].x + 40);
      fillRect(a, { x: x2, y: b.y });
      L(a, { x: x2, y: a.y });
      L({ x: a.x, y: b.y }, { x: x2, y: b.y });
      const lab = d.kind === "szone" ? "支撐區" : d.kind === "rzone" ? "壓力區" : "";
      if (lab || d.text) T(a.x + 6, Math.min(a.y, b.y) + 4, d.text || lab, { base: "top" });
      priceTag(a.y, pr(0));
      priceTag(b.y, pr(1));
      break;
    }
    case "gap": {
      const j = Math.round(i(0));
      const cur = m.bars[j], prev = m.bars[j - 1];
      if (!cur || !prev) { T(p[0].x, p[0].y, "這裡沒有前一根K棒", { bg: env.panel }); break; }
      let top: number, bot: number, lab: string;
      if (cur.low > prev.high) { top = cur.low; bot = prev.high; lab = "向上跳空缺口"; }
      else if (cur.high < prev.low) { top = prev.low; bot = cur.high; lab = "向下跳空缺口"; }
      else { T(p[0].x, p[0].y, "這根K棒與前一根沒有跳空", { bg: env.panel }); break; }
      const ya = m.view.p2y(top)!, yb = m.view.p2y(bot)!;
      const x = m.x(j - 0.5);
      fillRect({ x, y: ya }, { x: env.w, y: yb }, s.fill, s.fillOpacity, s.extendR);
      L({ x, y: ya }, { x: s.extendR ? env.w + 50 : x + 120, y: ya }, { width: 1 });
      L({ x, y: yb }, { x: s.extendR ? env.w + 50 : x + 120, y: yb }, { width: 1 });
      T(x + 6, ya - 4, `${lab} ${fmt(bot, env.pricePrec)}～${fmt(top, env.pricePrec)}`, { base: "bottom", bg: env.panel });
      break;
    }
    case "regch": {
      if (p.length < 2) break;
      const a = Math.max(0, Math.round(Math.min(i(0), i(1)))), b = Math.min(m.last, Math.round(Math.max(i(0), i(1))));
      const n = b - a + 1;
      if (n < 3) { T(p[0].x, p[0].y, "至少需要 3 根K棒", { bg: env.panel }); break; }
      let sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let j = a; j <= b; j++) { const c = m.bars[j].close; sx += j; sy += c; sxx += j * j; sxy += j * c; }
      const k = (n * sxy - sx * sy) / (n * sxx - sx * sx), c0 = (sy - k * sx) / n;
      let sd = 0;
      for (let j = a; j <= b; j++) sd += (m.bars[j].close - (c0 + k * j)) ** 2;
      sd = Math.sqrt(sd / n);
      for (const o of [-2, 0, 2]) {
        const ya = m.view.p2y(c0 + k * a + o * sd), yb = m.view.p2y(c0 + k * b + o * sd);
        if (ya == null || yb == null) continue;
        L({ x: m.x(a), y: ya }, { x: m.x(b), y: yb }, { dash: o === 0 ? "dash" : "solid", extR: s.extendR });
      }
      T(m.x(b) + 4, m.view.p2y(c0 + k * b)! , `回歸通道 ±2σ（${n} 根）`, { base: "middle", bg: env.panel });
      break;
    }
    case "fib": {
      if (p.length < 2) break;
      const hi = pr(1), lo = pr(0);
      const x1 = Math.min(p[0].x, p[1].x), x2 = s.extendR ? env.w : Math.max(p[0].x, p[1].x) + 60;
      for (const lv of FIB_LEVELS) {
        const price = hi - (hi - lo) * lv;
        const y = m.view.p2y(price)!;
        L({ x: x1, y }, { x: x2, y }, { width: 1, alpha: 0.9 });
        T(x1 - 4, y, `${(lv * 100).toFixed(1)}%  ${fmt(price, env.pricePrec)}`, { align: "right", base: "middle" });
      }
      L(p[0], p[1], { dash: "dot", width: 1, alpha: 0.6 });
      break;
    }
    case "fibext": {
      if (p.length < 3) { if (p.length === 2) L(p[0], p[1], { dash: "dot" }); break; }
      const move = pr(1) - pr(0);
      const x1 = p[2].x, x2 = Math.max(p[2].x + 80, p[1].x + 80);
      out.push({ t: "path", pts: p, dash: "dot", width: 1, color: s.color, alpha: 0.7 });
      for (const lv of FIB_EXT) {
        const price = pr(2) + move * lv;
        const y = m.view.p2y(price)!;
        L({ x: x1, y }, { x: x2, y }, { width: 1 });
        T(x2 + 4, y, `${lv}  ${fmt(price, env.pricePrec)}`, { base: "middle" });
      }
      break;
    }
    case "fibtime": {
      if (p.length < 2) break;
      const unit = i(1) - i(0);
      for (const f of FIB_TIME) {
        const x = m.x(i(0) + unit * f);
        L({ x, y: -10 }, { x, y: env.h + 10 }, { width: 1, alpha: 0.7 });
        T(x + 3, 12, String(f));
      }
      break;
    }
    case "gann": {
      if (p.length < 2) break;
      const dx = p[1].x - p[0].x, dy = p[1].y - p[0].y;
      for (const [r, lab] of [[1 / 8, "1×8"], [1 / 4, "1×4"], [1 / 2, "1×2"], [1, "1×1"], [2, "2×1"], [4, "4×1"], [8, "8×1"]] as [number, string][]) {
        const b = { x: p[0].x + dx, y: p[0].y + dy * r };
        L(p[0], b, { extR: true, width: r === 1 ? 2 : 1, alpha: r === 1 ? 1 : 0.6 });
        T(b.x + 4, b.y, lab, { base: "middle" });
      }
      break;
    }
    case "pitchfork": {
      if (p.length < 3) { if (p.length === 2) L(p[0], p[1]); break; }
      const mid = { x: (p[1].x + p[2].x) / 2, y: (p[1].y + p[2].y) / 2 };
      L(p[0], mid, { extR: true });
      const dx = mid.x - p[0].x, dy = mid.y - p[0].y;
      L(p[1], { x: p[1].x + dx, y: p[1].y + dy }, { extR: true, width: 1 });
      L(p[2], { x: p[2].x + dx, y: p[2].y + dy }, { extR: true, width: 1 });
      L(p[1], p[2], { width: 1, dash: "dot" });
      break;
    }
    case "elliott5": case "elliottabc": {
      out.push({ t: "path", pts: p, ...base });
      const labels = d.kind === "elliott5" ? ["0", "1", "2", "3", "4", "5"] : ["", "A", "B", "C"];
      p.forEach((q, k) => {
        if (!labels[k]) return;
        const upPt = k > 0 && d.pts[k].p >= d.pts[k - 1].p;
        T(q.x, q.y + (upPt ? -10 : 10), labels[k], { align: "center", base: upPt ? "bottom" : "top", bold: true, size: 13 });
      });
      break;
    }
    case "pmeasure": case "pctmeasure": case "dmeasure": {
      if (p.length < 2) break;
      L(p[0], p[1], { arrow: true });
      const n = Math.round(i(1) - i(0));
      const lab = d.kind === "pmeasure" ? `${pr(1) - pr(0) >= 0 ? "+" : ""}${fmt(pr(1) - pr(0), env.pricePrec)}` : d.kind === "pctmeasure" ? pct(pr(0), pr(1)) : `${n} 個交易日`;
      T(p[1].x + 6, p[1].y, lab, { base: "middle", bg: pr(1) >= pr(0) ? env.up : env.down, fg: "#fff", bold: true });
      break;
    }
    case "long": case "short": {
      if (p.length < 2) break;
      const long = d.kind === "long";
      const entry = pr(0), target = pr(1), stop = p.length > 2 ? pr(2) : entry - (target - entry) / 2;
      const x1 = p[0].x, x2 = Math.max(p[1].x, p[0].x + 30);
      const ye = p[0].y, yt = m.view.p2y(target)!, ys = m.view.p2y(stop)!;
      out.push({ t: "fill", pts: [{ x: x1, y: ye }, { x: x2, y: ye }, { x: x2, y: yt }, { x: x1, y: yt }], fill: long ? env.up : env.down, fillAlpha: 0.18 });
      out.push({ t: "fill", pts: [{ x: x1, y: ye }, { x: x2, y: ye }, { x: x2, y: ys }, { x: x1, y: ys }], fill: long ? env.down : env.up, fillAlpha: 0.18 });
      L({ x: x1, y: ye }, { x: x2, y: ye }, { color: env.text, width: 1 });
      const reward = Math.abs(target - entry), risk = Math.abs(entry - stop);
      T(x1 + 4, yt + (long ? 4 : -4), `目標 ${fmt(target, env.pricePrec)}（${pct(entry, target)}）`, { base: long ? "top" : "bottom" });
      T(x1 + 4, ys + (long ? -4 : 4), `停損 ${fmt(stop, env.pricePrec)}（${pct(entry, stop)}）`, { base: long ? "bottom" : "top" });
      T(x2 + 4, ye, `${long ? "多方" : "空方"} 風險報酬 ${risk === 0 ? "—" : (reward / risk).toFixed(2)}`, { base: "middle", bg: env.panel });
      break;
    }
    case "simbar": {
      const mt = d.meta ?? {};
      const o = mt.o ?? pr(0), h = mt.h ?? Math.max(o, pr(0)), l = mt.l ?? Math.min(o, pr(0)), c = pr(0);
      const x = p[0].x, bw = Math.max(3, m.view.bs * 0.7);
      const yo = m.view.p2y(o)!, yc = p[0].y, yh = m.view.p2y(h)!, yl = m.view.p2y(l)!;
      const col = c >= o ? env.up : env.down;
      L({ x, y: yh }, { x, y: yl }, { color: col, width: 1, dash: "dash" });
      out.push({ t: "path", pts: [{ x: x - bw / 2, y: Math.min(yo, yc) }, { x: x + bw / 2, y: Math.min(yo, yc) }, { x: x + bw / 2, y: Math.max(yo, yc, Math.min(yo, yc) + 1) }, { x: x - bw / 2, y: Math.max(yo, yc, Math.min(yo, yc) + 1) }], closed: true, fill: col, fillAlpha: 0.25, color: col, width: 1, dash: "dash" });
      if (mt.label) T(x, yl + 4, mt.label, { align: "center", base: "top", size: 10 });
      break;
    }
    case "pattern": {
      const def = patternOf(d.meta?.pattern);
      out.push({ t: "path", pts: p, ...base, width: Math.max(2, s.width) });
      p.forEach((q) => out.push({ t: "ellipse", cx: q.x, cy: q.y, rx: 3, ry: 3, fill: s.color, fillAlpha: 1, color: s.color, width: 1 }));
      const r = evaluatePattern(d, m);
      if (r) {
        const ia = r.neckIdx[0], ib = Math.max(r.neckIdx[1], m.last) + 10;
        const ya = m.view.p2y(r.neckAt(ia)), yb = m.view.p2y(r.neckAt(ib));
        if (ya != null && yb != null) {
          L({ x: m.x(ia), y: ya }, { x: m.x(ib), y: yb }, { color: "#FBBF24", dash: "dash", width: 1.5 });
          T(m.x(ib) - 4, yb - 5, `頸線 ${fmt(r.neckAt(r.neckIdx[1]), env.pricePrec)}`, { base: "bottom", align: "right", color: "#FBBF24" });
        }
        const yt = m.view.p2y(r.target);
        const xr = m.x(r.neckIdx[1]);
        if (yt != null) {
          L({ x: xr, y: yt }, { x: xr + 120, y: yt }, { color: "#FBBF24", dash: "dot", width: 1 });
          T(xr + 124, yt, `理論目標 ${fmt(r.target, env.pricePrec)}（非保證）`, { base: "middle", bg: env.panel, color: "#FBBF24" });
        }
        const top = Math.min(...p.map((q) => q.y));
        const col = r.status === "符合確認條件" ? "#22C55E" : r.status === "符合失效條件" ? "#EF4444" : r.status === "資料不足" ? "#94A3B8" : "#FBBF24";
        T(p[0].x, top - (r.diffPct != null ? 24 : 8), `${def?.name ?? "型態"}・${r.status}${r.statusDate ? " " + r.statusDate : ""}`, { bg: col, fg: "#0B1220", bold: true, base: "bottom" });
        if (r.diffPct != null) T(p[0].x, top - 8, `兩${def?.bull ? "底" : "頂"}差 ${fmt(r.diff!, env.pricePrec)}（${r.diffPct.toFixed(2)}%）・高度 ${fmt(r.height, env.pricePrec)}`, { base: "bottom", size: 10, bg: env.panel });
      } else if (def) {
        const top = Math.min(...p.map((q) => q.y));
        T(p[0].x, top - 8, `${def.name}・手動描繪（未自動判定）`, { bg: env.panel, base: "bottom" });
      }
      break;
    }
  }
  return out;
}

// ───────── 繪製

function setDash(ctx: CanvasRenderingContext2D, dash: Style["dash"] | undefined, w: number) {
  ctx.setLineDash(dash === "dash" ? [w * 4, w * 3] : dash === "dot" ? [w, w * 2.2] : []);
}

export function paint(ctx: CanvasRenderingContext2D, prims: Prim[], env: Env, highlight = false) {
  for (const q of prims) {
    ctx.save();
    ctx.globalAlpha = q.alpha ?? 1;
    ctx.strokeStyle = q.color ?? "#38BDF8";
    ctx.lineWidth = (q.width ?? 2) + (highlight ? 0 : 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    setDash(ctx, q.dash, q.width ?? 2);
    switch (q.t) {
      case "line": {
        const [a, b] = extend(q.a, q.b, env.w, q.extL, q.extR);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (q.arrow) {
          const ang = Math.atan2(q.b.y - q.a.y, q.b.x - q.a.x), L = 10 + (q.width ?? 2) * 2;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(q.b.x, q.b.y);
          ctx.lineTo(q.b.x - L * Math.cos(ang - 0.45), q.b.y - L * Math.sin(ang - 0.45));
          ctx.lineTo(q.b.x - L * Math.cos(ang + 0.45), q.b.y - L * Math.sin(ang + 0.45));
          ctx.closePath();
          ctx.fillStyle = q.color ?? "#38BDF8";
          ctx.fill();
        }
        break;
      }
      case "fill":
        ctx.globalAlpha = q.fillAlpha;
        ctx.fillStyle = q.fill;
        ctx.beginPath();
        q.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.fill();
        break;
      case "path": {
        if (q.pts.length < 2) break;
        ctx.beginPath();
        ctx.moveTo(q.pts[0].x, q.pts[0].y);
        if (q.curve && q.pts.length >= 3) ctx.quadraticCurveTo(q.pts[1].x, q.pts[1].y, q.pts[2].x, q.pts[2].y);
        else for (let i = 1; i < q.pts.length; i++) ctx.lineTo(q.pts[i].x, q.pts[i].y);
        if (q.closed) ctx.closePath();
        if (q.fill && (q.fillAlpha ?? 0) > 0) {
          ctx.save();
          ctx.globalAlpha = q.fillAlpha!;
          ctx.fillStyle = q.fill;
          ctx.fill();
          ctx.restore();
        }
        ctx.stroke();
        break;
      }
      case "ellipse":
        ctx.beginPath();
        ctx.ellipse(q.cx, q.cy, Math.max(0.5, q.rx), Math.max(0.5, q.ry), 0, 0, Math.PI * 2);
        if (q.fill && (q.fillAlpha ?? 0) > 0) {
          ctx.save();
          ctx.globalAlpha = q.fillAlpha!;
          ctx.fillStyle = q.fill;
          ctx.fill();
          ctx.restore();
        }
        ctx.stroke();
        break;
      case "stroke":
        strokePath(ctx, q.pts, q.width ?? 2, q.pr);
        break;
      case "text": {
        const sz = q.size ?? 11;
        ctx.font = `${q.bold ? "600 " : ""}${sz}px system-ui, -apple-system, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
        ctx.textAlign = q.align ?? "left";
        ctx.textBaseline = q.base ?? "alphabetic";
        const lines = q.s.split("\n");
        if (q.bg) {
          const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 8;
          const h = sz * 1.35 * lines.length + 2;
          let x = q.x - (q.align === "right" ? w - 4 : q.align === "center" ? w / 2 : 4);
          let y = q.y - (q.base === "middle" ? h / 2 : q.base === "top" ? 1 : q.base === "bottom" ? h - 1 : h - 3);
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = q.bg;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 3);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = q.fg ?? q.color ?? env.text;
        lines.forEach((l, i) => ctx.fillText(l, q.x, q.y + (i - (lines.length - 1) / 2) * sz * 1.35 * (q.base === "middle" ? 1 : 0) + (q.base === "middle" ? 0 : i * sz * 1.35)));
        break;
      }
    }
    ctx.restore();
  }
}

/** 筆跡：有壓力資料時用變寬筆畫，否則平滑折線 */
export function strokePath(ctx: CanvasRenderingContext2D, pts: Pt[], w: number, pr?: number[]) {
  if (pts.length === 0) return;
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, w / 2, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
    return;
  }
  if (pr && pr.length === pts.length) {
    for (let i = 1; i < pts.length; i++) {
      ctx.lineWidth = Math.max(0.6, w * (0.3 + 1.4 * ((pr[i - 1] + pr[i]) / 2)));
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
    return;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const l = pts[pts.length - 1];
  ctx.lineTo(l.x, l.y);
  ctx.stroke();
}

// ───────── 點選判定

function distSeg(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L2 = dx * dx + dy * dy;
  const t = L2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function inPoly(p: Pt, pts: Pt[]) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    if (pts[i].y > p.y !== pts[j].y > p.y && p.x < ((pts[j].x - pts[i].x) * (p.y - pts[i].y)) / (pts[j].y - pts[i].y) + pts[i].x) c = !c;
  }
  return c;
}

export function hitPrims(prims: Prim[], p: Pt, tol: number, env: Env): boolean {
  for (const q of prims) {
    switch (q.t) {
      case "line": {
        const [a, b] = extend(q.a, q.b, env.w, q.extL, q.extR);
        if (distSeg(p, a, b) <= tol) return true;
        break;
      }
      case "path": case "stroke": {
        const pts = q.pts;
        for (let i = 1; i < pts.length; i++) if (distSeg(p, pts[i - 1], pts[i]) <= tol + (q.width ?? 2) / 2) return true;
        if (pts.length === 1 && Math.hypot(p.x - pts[0].x, p.y - pts[0].y) <= tol) return true;
        if (q.t === "path" && q.closed && pts.length > 1 && distSeg(p, pts[pts.length - 1], pts[0]) <= tol) return true;
        if (q.t === "path" && q.closed && q.fill && inPoly(p, pts)) return true;
        break;
      }
      case "fill":
        if (inPoly(p, q.pts)) return true;
        break;
      case "ellipse": {
        const nx = (p.x - q.cx) / Math.max(1, q.rx), ny = (p.y - q.cy) / Math.max(1, q.ry);
        const r = Math.hypot(nx, ny);
        if (Math.abs(r - 1) * Math.min(q.rx, q.ry) <= tol || (q.fill && r <= 1)) return true;
        break;
      }
      case "text": {
        const sz = q.size ?? 11;
        const w = q.s.length * sz * 0.95 + 8, h = sz * 1.5 * q.s.split("\n").length;
        const x = q.x - (q.align === "right" ? w : q.align === "center" ? w / 2 : 0);
        const y = q.y - (q.base === "middle" ? h / 2 : q.base === "top" ? 0 : h);
        if (p.x >= x - tol / 2 && p.x <= x + w + tol / 2 && p.y >= y - tol / 2 && p.y <= y + h + tol / 2) return true;
        break;
      }
    }
  }
  return false;
}

/** 筆跡簡化（Ramer–Douglas–Peucker），保留筆壓 */
export function simplify(pts: Pt[], eps = 0.8): number[] {
  if (pts.length < 3) return pts.map((_, i) => i);
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const st: [number, number][] = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop()!;
    let md = 0, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distSeg(pts[i], pts[a], pts[b]);
      if (d > md) { md = d; mi = i; }
    }
    if (md > eps && mi > 0) {
      keep[mi] = 1;
      st.push([a, mi], [mi, b]);
    }
  }
  const out: number[] = [];
  keep.forEach((k, i) => k && out.push(i));
  return out;
}
