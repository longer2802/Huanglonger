// K線圖＋繪圖覆蓋層。覆蓋層每一幀依圖表的時間軸與價格軸重新換算座標，物件始終對應原本的日期與價格。
import { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart, CandlestickSeries, BarSeries, LineSeries, HistogramSeries,
  type IChartApi, type ISeriesApi, type Time, type LogicalRange, LineStyle, CrosshairMode,
} from "lightweight-charts";
import { useApp, get, set, commit } from "../store/app";
import { themeOf } from "./theme";
import { Mapper, snap, type View } from "../draw/coords";
import { build, paint, hitPrims, simplify, type Env, type Pt, type Prim } from "../draw/render";
import { toolOf } from "../draw/tools";
import { patternOf, DEFAULT_PARAMS } from "../draw/patterns";
import type { Anchor, Drawing } from "../draw/types";
import { defOf, type Output } from "../indicators/registry";
import { heikinAshi } from "../indicators/calc";
import type { Bar } from "../data/types";
import { uid } from "../store/db";

export interface ChartHandle {
  chart: IChartApi;
  overlay: HTMLCanvasElement;
  mapper: () => Mapper | null;
  fit: () => void;
  toLatest: () => void;
  snapshot: (maxW?: number) => string;
}
export const chartRef: { current: ChartHandle | null } = { current: null };

interface Draft {
  kind: string;
  layer: string;
  pts: Anchor[];
  pr: number[];
  px: Pt[]; // 筆跡的螢幕點（繪製中）
  cursor?: Anchor;
  dragStart?: Pt;
  mode: "stroke" | "points" | "poly";
  n: number;
  pattern?: string;
  pointerId?: number;
  lastClick?: number;
}

interface DragOp {
  id: string;
  handle: number; // -1＝整個物件
  start: Pt;
  orig: Drawing;
  startIdx: number;
  startPrice: number;
  moved: boolean;
  snapshot: Drawing[];
}

const visibleBars = (bars: Bar[], replay: ReturnType<typeof get>["replay"]) => (replay?.on ? bars.slice(0, Math.max(1, replay.cut)) : bars);

export default function ChartView() {
  const wrap = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const chartR = useRef<IChartApi | null>(null);
  const mainR = useRef<ISeriesApi<any> | null>(null);
  const extraR = useRef<ISeriesApi<any>[]>([]);
  const mapperR = useRef<Mapper | null>(null);
  const draftR = useRef<Draft | null>(null);
  const dragR = useRef<DragOp | null>(null);
  const eraseR = useRef<{ ids: Set<string>; snapshot: Drawing[] } | null>(null);
  const capR = useRef(false);
  const penAt = useRef(0);
  const pointers = useRef(new Map<number, { type: string; x: number; y: number }>());
  const dirtyR = useRef(true);
  const sigR = useRef("");
  const ovR = useRef<Output[]>([]);
  const [legend, setLegend] = useState<{ bar: Bar; prev?: Bar; i: number } | null>(null);
  const [cursor, setCursor] = useState("default");

  const bars = useApp((s) => s.bars);
  const replay = useApp((s) => s.replay);
  const chartType = useApp((s) => s.chartType);
  const indicators = useApp((s) => s.indicators);
  const settings = useApp((s) => s.settings);
  const tool = useApp((s) => s.tool);
  const drawings = useApp((s) => s.drawings);
  const layers = useApp((s) => s.layers);
  const selected = useApp((s) => s.selected);
  const scenarioHidden = useApp((s) => s.scenarioHidden);
  const th = useMemo(() => themeOf(settings), [settings.theme, settings.colorMode]);
  const vbars = useMemo(() => visibleBars(bars, replay), [bars, replay?.on, replay?.cut]);

  // ───── 建立圖表
  useEffect(() => {
    const el = host.current!;
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { color: th.bg }, textColor: th.sub, fontFamily: 'system-ui, -apple-system, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif', attributionLogo: true, panes: { separatorColor: th.line, separatorHoverColor: th.brand } },
      grid: { vertLines: { color: th.grid }, horzLines: { color: th.grid } },
      rightPriceScale: { borderColor: th.line, scaleMargins: { top: 0.08, bottom: 0.08 } },
      timeScale: { borderColor: th.line, rightOffset: get().settings.futureBars, barSpacing: 8, minBarSpacing: 1, shiftVisibleRangeOnNewBar: false },
      crosshair: { mode: CrosshairMode.Normal },
      localization: { locale: "zh-TW", dateFormat: "yyyy-MM-dd" },
    });
    chartR.current = chart;
    chart.subscribeCrosshairMove((p) => {
      const m = mapperR.current;
      if (!m || p.logical == null) return setLegend(null);
      const i = Math.round(p.logical);
      const b = m.bars[i];
      setLegend(b ? { bar: b, prev: m.bars[i - 1], i } : null);
    });
    const onRange = (_r: LogicalRange | null) => (dirtyR.current = true);
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange);
    chartRef.current = {
      chart,
      overlay: cv.current!,
      mapper: () => mapperR.current,
      fit: () => chart.timeScale().fitContent(),
      toLatest: () => chart.timeScale().scrollToRealTime(),
      snapshot: (maxW = 0) => snapshotPng(chart, cv.current!, maxW),
    };
    return () => {
      chartRef.current = null;
      chart.remove();
      chartR.current = null;
      mainR.current = null;
      extraR.current = [];
    };
  }, []);

  // ───── 主題
  useEffect(() => {
    chartR.current?.applyOptions({
      layout: { background: { color: th.bg }, textColor: th.sub, panes: { separatorColor: th.line } },
      grid: { vertLines: { color: th.grid }, horzLines: { color: th.grid } },
      rightPriceScale: { borderColor: th.line },
      timeScale: { borderColor: th.line, rightOffset: settings.futureBars },
    });
    dirtyR.current = true;
  }, [th, settings.futureBars]);

  // ───── 主序列與指標
  useEffect(() => {
    const chart = chartR.current;
    if (!chart) return;
    const keep = chart.timeScale().getVisibleLogicalRange();
    for (const s of extraR.current) chart.removeSeries(s);
    extraR.current = [];
    if (mainR.current) chart.removeSeries(mainR.current);
    while (chart.panes().length > 1) chart.removePane(chart.panes().length - 1);
    const t = (b: Bar) => b.time as Time;
    const src = chartType === "ha" ? heikinAshi(vbars) : vbars;
    let main: ISeriesApi<any>;
    const up = th.up, dn = th.down;
    if (chartType === "line") {
      main = chart.addSeries(LineSeries, { color: th.brand, lineWidth: 2, priceLineVisible: true });
      main.setData(src.map((b) => ({ time: t(b), value: b.close })));
    } else if (chartType === "ohlc") {
      main = chart.addSeries(BarSeries, { upColor: up, downColor: dn, thinBars: false });
      main.setData(src.map((b) => ({ time: t(b), open: b.open, high: b.high, low: b.low, close: b.close })));
    } else {
      const hollow = chartType === "hollow";
      main = chart.addSeries(CandlestickSeries, { upColor: hollow ? "rgba(0,0,0,0)" : up, downColor: dn, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: true });
      main.setData(src.map((b) => ({ time: t(b), open: b.open, high: b.high, low: b.low, close: b.close })));
    }
    mainR.current = main;
    // 指標（只用目前揭露的資料計算）
    const outs: Output[] = [];
    let pane = 1;
    for (const cfg of indicators) {
      if (!cfg.visible) continue;
      const def = defOf(cfg.type);
      if (!def) continue;
      const o = def.compute(vbars, cfg.params, cfg.colors);
      const pIdx = def.pane === "main" ? 0 : pane++;
      if (def.pane === "main") outs.push(o);
      if (o.hist) {
        const h = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: true, title: o.hist.name, priceFormat: cfg.type === "VOL" ? { type: "volume" } : { type: "price", precision: 2, minMove: 0.01 } }, pIdx);
        h.setData(vbars.map((b, i) => {
          const v = o.hist!.data[i];
          if (v == null) return { time: t(b) };
          const color = cfg.type === "VOL" ? (b.close >= b.open ? up : dn) + "99" : v >= 0 ? up : dn;
          return { time: t(b), value: v, color };
        }));
        extraR.current.push(h);
      }
      for (const ln of o.lines) {
        if (ln.shift) continue; // 位移線畫在覆蓋層
        const s = chart.addSeries(LineSeries, { color: ln.color, lineWidth: (ln.width ?? 1) as any, lineStyle: ln.style === "dash" ? LineStyle.Dashed : ln.style === "dot" ? LineStyle.Dotted : LineStyle.Solid, priceLineVisible: false, lastValueVisible: def.pane === "sub", crosshairMarkerVisible: false, title: def.pane === "sub" ? ln.name : "" }, pIdx);
        s.setData(vbars.map((b, i) => (ln.data[i] == null ? { time: t(b) } : { time: t(b), value: ln.data[i]! })));
        extraR.current.push(s);
      }
      if (o.levels && def.pane === "sub") {
        const target = extraR.current[extraR.current.length - 1];
        for (const lv of o.levels) target?.createPriceLine({ price: lv, color: th.line, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
      }
    }
    const panes = chart.panes();
    panes.forEach((p, i) => p.setStretchFactor(i === 0 ? 3 : 1));
    ovR.current = outs;
    if (keep && vbars.length) chart.timeScale().setVisibleLogicalRange(keep);
    dirtyR.current = true;
  }, [vbars, chartType, indicators, th]);

  // 第一次載入或換股時調整可視範圍
  const stockKey = useApp((s) => `${s.stock?.code}|${s.tf}|${s.range}`);
  useEffect(() => {
    const chart = chartR.current;
    if (!chart || !bars.length) return;
    const n = bars.length;
    const show = Math.min(n, Math.max(40, Math.min(160, Math.round(chart.timeScale().width() / 7))));
    chart.timeScale().setVisibleLogicalRange({ from: n - show, to: n - 1 + settings.futureBars * 0.6 } as any);
  }, [stockKey, bars.length > 0]);

  useEffect(() => {
    dirtyR.current = true;
  }, [drawings, layers, selected, scenarioHidden, tool]);

  // ───── 圖表平移縮放是否開啟
  const drawingTool = tool !== "select" && tool !== "cross";
  useEffect(() => {
    const on = !drawingTool || settings.penOnly;
    chartR.current?.applyOptions({ handleScroll: on, handleScale: { mouseWheel: true, pinch: on, axisPressedMouseMove: on, axisDoubleClickReset: true } });
  }, [drawingTool, settings.penOnly]);

  // ───── 覆蓋層繪製迴圈
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const chart = chartR.current, main = mainR.current, c = cv.current;
      if (!chart || !main || !c) return;
      const ts = chart.timeScale();
      const w = ts.width();
      const h = chart.paneSize(0).height;
      const x0 = ts.logicalToCoordinate(0 as any), x1 = ts.logicalToCoordinate(1 as any);
      const yA = main.priceToCoordinate(100), yB = main.priceToCoordinate(200);
      const sig = `${w}|${h}|${x0}|${x1}|${yA}|${yB}|${devicePixelRatio}`;
      if (sig === sigR.current && !dirtyR.current) return;
      sigR.current = sig;
      dirtyR.current = false;
      if (x0 == null || x1 == null) return;
      const view: View = { x0, bs: x1 - x0, w, h, p2y: (p) => main.priceToCoordinate(p), y2p: (y) => main.coordinateToPrice(y) as number | null };
      const st = get();
      const m = new Mapper(visibleBars(st.bars, st.replay), view);
      mapperR.current = m;
      const dpr = window.devicePixelRatio || 1;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        c.style.width = w + "px";
        c.style.height = h + "px";
      }
      const ctx = c.getContext("2d")!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const env = envOf(st, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      paintIndicatorOverlays(ctx, m, ovR.current, env);
      // 未來區域
      const xf = m.x(m.last + 0.5);
      if (xf < w) {
        ctx.fillStyle = st.settings.theme === "dark" ? "rgba(56,189,248,0.035)" : "rgba(56,189,248,0.05)";
        ctx.fillRect(xf, 0, w - xf, h);
        ctx.fillStyle = env.text;
        ctx.globalAlpha = 0.35;
        ctx.font = "11px system-ui, sans-serif";
        ctx.fillText(st.replay?.on ? "尚未揭露的行情" : "未來區域", xf + 6, h - 8);
        ctx.globalAlpha = 1;
      }
      const vis = visibleDrawings(st);
      for (const d of vis) {
        if (d.layer === "notes") continue;
        const prims = build(d, m, env);
        paint(ctx, prims, env);
      }
      // 選取框與控制點
      for (const id of st.selected) {
        const d = st.drawings.find((x) => x.id === id);
        if (!d) continue;
        if (d.layer === "notes") continue;
        const prims = build(d, m, env);
        ctx.save();
        ctx.globalAlpha = 0.35;
        paint(ctx, prims.map((p) => ({ ...p, color: "#FBBF24", width: (p.width ?? 2) + 4, fill: undefined, fillAlpha: 0 }) as Prim).filter((p) => p.t !== "fill" && p.t !== "text"), env);
        ctx.restore();
        for (const a of d.kind === "pen" || d.kind === "ppen" || d.kind === "marker" ? [] : d.pts) {
          const q = m.toPx(a);
          if (!q) continue;
          ctx.beginPath();
          ctx.arc(q.x, q.y, 6, 0, Math.PI * 2);
          ctx.fillStyle = env.panel;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = d.locked ? "#94A3B8" : "#FBBF24";
          ctx.stroke();
        }
      }
      // 繪製中的草稿
      const dr = draftR.current;
      if (dr) {
        if (dr.mode === "stroke") {
          const t = toolOf(dr.kind);
          const s2 = { ...st.style, ...(t?.style ?? {}) };
          ctx.save();
          ctx.strokeStyle = s2.color;
          ctx.globalAlpha = s2.opacity;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.lineWidth = s2.width;
          const prims: Prim[] = [{ t: "stroke", pts: dr.px, pr: dr.kind === "ppen" ? dr.pr : undefined, color: s2.color, width: s2.width, alpha: s2.opacity }];
          paint(ctx, prims, env);
          ctx.restore();
        } else {
          const pts = dr.cursor ? [...dr.pts, dr.cursor] : dr.pts;
          const tmp = draftDrawing(dr, pts, st.style);
          paint(ctx, build(tmp, m, env), env);
          for (const a of pts) {
            const q = m.toPx(a);
            if (!q) continue;
            ctx.beginPath();
            ctx.arc(q.x, q.y, 4, 0, Math.PI * 2);
            ctx.fillStyle = "#FBBF24";
            ctx.fill();
          }
        }
      }
      ctx.restore();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ───── 輸入處理
  useEffect(() => {
    const el = wrap.current!;
    const local = (e: { clientX: number; clientY: number }) => {
      const r = cv.current!.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, inPlot: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom };
    };
    const tolFor = (type: string) => (type === "touch" ? 16 : type === "pen" ? 10 : 7);

    const hitTest = (p: Pt, type: string): { id: string; handle: number } | null => {
      const st = get(), m = mapperR.current;
      if (!m) return null;
      const env = envOf(st, m.view.w, m.view.h);
      const tol = tolFor(type);
      // 已選取物件的控制點優先
      for (const id of st.selected) {
        const d = st.drawings.find((x) => x.id === id);
        if (!d || d.locked || d.layer === "notes" || ["pen", "ppen", "marker"].includes(d.kind)) continue;
        for (let k = 0; k < d.pts.length; k++) {
          const q = m.toPx(d.pts[k]);
          if (q && Math.hypot(q.x - p.x, q.y - p.y) <= tol + 4) return { id, handle: k };
        }
      }
      const vis = visibleDrawings(st);
      for (let k = vis.length - 1; k >= 0; k--) {
        const d = vis[k];
        if (d.layer === "notes") continue;
        if (hitPrims(build(d, m, env), p, tol, env)) return { id: d.id, handle: -1 };
      }
      return null;
    };

    const anchorAt = (x: number, y: number, useSnap = true): Anchor | null => {
      const m = mapperR.current;
      if (!m) return null;
      const s = useSnap ? snap(m, x, y, get().settings.magnet) : { x, y };
      return m.fromPx(s.x, s.y);
    };

    const startCapture = (e: PointerEvent) => {
      capR.current = true;
      try { el.setPointerCapture(e.pointerId); } catch {}
      e.stopPropagation();
      e.preventDefault();
      chartR.current?.applyOptions({ handleScroll: false, handleScale: false });
    };
    const endCapture = () => {
      capR.current = false;
      const st = get();
      const on = (st.tool === "select" || st.tool === "cross") || st.settings.penOnly;
      chartR.current?.applyOptions({ handleScroll: on, handleScale: { mouseWheel: true, pinch: on, axisPressedMouseMove: on, axisDoubleClickReset: true } });
    };

    const finishDraft = () => {
      const dr = draftR.current;
      draftR.current = null;
      dirtyR.current = true;
      if (!dr) return;
      const st = get();
      if (dr.mode === "stroke") {
        if (dr.px.length < 1) return;
        const keep = simplify(dr.px, 0.6);
        const m = mapperR.current!;
        const pts = keep.map((k) => m.fromPx(dr.px[k].x, dr.px[k].y)!).filter(Boolean);
        const t = toolOf(dr.kind);
        const d: Drawing = { id: uid(), kind: dr.kind, layer: dr.layer, pts, pr: dr.kind === "ppen" ? keep.map((k) => dr.pr[k]) : undefined, style: { ...st.style, ...(t?.style ?? {}) }, createdAt: Date.now() };
        commit([...st.drawings, d]);
        return;
      }
      if (dr.pts.length < Math.min(dr.n, 2) && dr.mode !== "points") return;
      const d = draftDrawing(dr, dr.pts, st.style);
      commit([...st.drawings, d]);
      set({ selected: [d.id], guide: "", panel: needsText(d.kind) || d.kind === "pattern" || ["bull", "bear", "range"].includes(d.kind) ? "props" : st.panel });
    };

    const guideFor = (dr: Draft) => {
      const t = toolOf(dr.kind);
      const g = dr.pattern ? patternOf(dr.pattern)?.guide : t?.guide;
      if (!g) return "";
      if (dr.mode === "poly") return g[0];
      return g[Math.min(dr.pts.length, g.length - 1)] ?? "";
    };

    const onDown = (e: PointerEvent) => {
      const L = local(e);
      if (!L.inPlot) return;
      const st = get();
      const type = e.pointerType;
      pointers.current.set(e.pointerId, { type, x: L.x, y: L.y });
      if (type === "pen") penAt.current = Date.now();
      // 手掌誤觸：觸控筆使用中或剛使用過，忽略手指
      if (type === "touch" && Date.now() - penAt.current < 1200) {
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      // 第二根手指：取消正在畫的筆跡，避免雙指縮放產生多餘筆跡
      const touches = [...pointers.current.values()].filter((p) => p.type === "touch").length;
      if (type === "touch" && touches > 1) {
        if (draftR.current && draftR.current.mode === "stroke") draftR.current = null;
        if (dragR.current) {
          set({ drawings: dragR.current.snapshot });
          dragR.current = null;
        }
        eraseR.current = null;
        dirtyR.current = true;
        endCapture();
        return;
      }
      const tool = st.tool;
      const canDraw = !(st.settings.penOnly && type === "touch");
      const p = { x: L.x, y: L.y };
      // 選取
      if (tool === "select" || tool === "cross" || !canDraw) {
        if (tool === "cross" && canDraw) return;
        const hit = hitTest(p, type);
        if (!hit) {
          if (st.selected.length) set({ selected: [] });
          return;
        }
        const d = st.drawings.find((x) => x.id === hit.id)!;
        const sel = e.shiftKey ? Array.from(new Set([...st.selected, hit.id])) : st.selected.includes(hit.id) ? st.selected : [hit.id];
        set({ selected: sel });
        const m = mapperR.current!;
        if (!d.locked && !layerLocked(st, d.layer)) {
          dragR.current = { id: hit.id, handle: hit.handle, start: p, orig: structuredClone(d), startIdx: m.i(p.x), startPrice: m.view.y2p(p.y) ?? 0, moved: false, snapshot: st.drawings };
        }
        startCapture(e);
        return;
      }
      if (tool === "eraser") {
        eraseR.current = { ids: new Set(), snapshot: st.drawings };
        eraseAt(p, type);
        startCapture(e);
        return;
      }
      const t = toolOf(tool);
      const isPattern = tool === "pattern";
      if (!t && !isPattern) return;
      const layer = isPattern ? "main" : t?.layer ?? "main";
      if (layerLocked(st, layer)) {
        set({ guide: "這個圖層已鎖定，請先在「圖層」解除鎖定" });
        return;
      }
      if (t?.mode === "stroke") {
        draftR.current = { kind: tool, layer, pts: [], pr: [e.pressure || 0.5], px: [p], mode: "stroke", n: 0, pointerId: e.pointerId };
        startCapture(e);
        dirtyR.current = true;
        return;
      }
      if (t?.mode === "single") {
        const a = tool === "note" ? null : anchorAt(p.x, p.y);
        startCapture(e);
        const m = mapperR.current!;
        const d: Drawing = {
          id: uid(), kind: tool, layer, pts: a ? [a] : [], style: { ...st.style, ...(t.style ?? {}) }, createdAt: Date.now(),
          spts: tool === "note" ? [{ sx: p.x / m.view.w, sy: p.y / m.view.h }] : undefined,
          text: tool === "note" ? "便利貼" : tool === "text" ? "文字" : undefined,
          meta: tool === "simbar" ? simbarMeta(m, a!) : undefined,
        };
        commit([...st.drawings, d]);
        set({ selected: [d.id], panel: needsText(tool) || tool === "simbar" ? "props" : st.panel });
        return;
      }
      // 點選／拖曳建立
      const n = isPattern ? patternOf(st.pendingPattern)?.guide.length ?? 3 : t!.n ?? 2;
      const a = anchorAt(p.x, p.y);
      if (!a) return;
      startCapture(e);
      let dr = draftR.current;
      const now = Date.now();
      if (!dr) {
        dr = { kind: isPattern ? "pattern" : tool, layer, pts: [a], pr: [], px: [], mode: t?.mode === "poly" ? "poly" : "points", n, pattern: isPattern ? st.pendingPattern : undefined, dragStart: p, lastClick: now };
        draftR.current = dr;
      } else {
        if (dr.mode === "poly" && dr.lastClick && now - dr.lastClick < 350 && dr.pts.length >= 2) {
          finishDraft();
          return;
        }
        dr.pts.push(a);
        dr.dragStart = p;
        dr.lastClick = now;
        if (dr.mode === "points" && dr.pts.length >= dr.n) {
          finishDraft();
          return;
        }
      }
      dr.cursor = a;
      set({ guide: guideFor({ ...dr, pts: dr.pts }) });
      dirtyR.current = true;
    };

    const eraseAt = (p: Pt, type: string) => {
      const er = eraseR.current;
      const hit = hitTest(p, type);
      if (er && hit) {
        const st = get();
        const d = st.drawings.find((x) => x.id === hit.id);
        if (d && !d.locked && !layerLocked(st, d.layer)) {
          er.ids.add(hit.id);
          set({ drawings: st.drawings.filter((x) => x.id !== hit.id) });
        }
      }
    };

    const onMove = (e: PointerEvent) => {
      const L = local(e);
      const pt = pointers.current.get(e.pointerId);
      if (pt) { pt.x = L.x; pt.y = L.y; }
      const st = get();
      const p = { x: L.x, y: L.y };
      const dr = draftR.current;
      if (dr) {
        if (dr.mode === "stroke") {
          if (e.pointerId !== dr.pointerId) return;
          const evs = (e as any).getCoalescedEvents?.() as PointerEvent[] | undefined;
          for (const ev of evs && evs.length ? evs : [e]) {
            const q = local(ev);
            const last = dr.px[dr.px.length - 1];
            if (Math.hypot(q.x - last.x, q.y - last.y) < 1.2) continue;
            dr.px.push({ x: q.x, y: q.y });
            dr.pr.push(ev.pointerType === "pen" ? ev.pressure || 0.5 : 0.5);
          }
          e.stopPropagation();
        } else {
          dr.cursor = anchorAt(p.x, p.y) ?? dr.cursor;
          if (capR.current) e.stopPropagation();
        }
        dirtyR.current = true;
        return;
      }
      const dg = dragR.current;
      if (dg) {
        e.stopPropagation();
        const m = mapperR.current!;
        if (!dg.moved && Math.hypot(p.x - dg.start.x, p.y - dg.start.y) < 3) return;
        dg.moved = true;
        const d = structuredClone(dg.orig);
        if (d.layer === "notes" && d.spts) {
          d.spts = d.spts.map((s) => ({ sx: s.sx + (p.x - dg.start.x) / m.view.w, sy: s.sy + (p.y - dg.start.y) / m.view.h }));
        } else if (dg.handle >= 0) {
          const a = anchorAt(p.x, p.y);
          if (a) d.pts[dg.handle] = a;
        } else {
          const di = m.i(p.x) - dg.startIdx;
          const dp = (m.view.y2p(p.y) ?? dg.startPrice) - dg.startPrice;
          const rdi = Math.round(di); // 整根K棒移動，保持對齊
          d.pts = d.pts.map((a) => m.idxAnchor(m.anchorIdx(a) + rdi, a.p + dp));
        }
        set({ drawings: st.drawings.map((x) => (x.id === d.id ? d : x)) });
        return;
      }
      if (eraseR.current) {
        e.stopPropagation();
        eraseAt(p, e.pointerType);
        return;
      }
      // 游標樣式
      if (e.pointerType === "mouse" && L.inPlot) {
        const tl = st.tool;
        if (tl === "select") setCursor(hitTest(p, "mouse") ? "move" : "default");
        else setCursor(tl === "eraser" ? "cell" : "crosshair");
      }
    };

    const onUp = (e: PointerEvent) => {
      pointers.current.delete(e.pointerId);
      const st = get();
      const dr = draftR.current;
      if (dr && dr.mode === "stroke" && e.pointerId === dr.pointerId) {
        finishDraft();
        endCapture();
        return;
      }
      if (dr && dr.mode !== "stroke" && dr.dragStart) {
        const L = local(e);
        const dist = Math.hypot(L.x - dr.dragStart.x, L.y - dr.dragStart.y);
        if (dist > 8 && dr.mode === "points") {
          const a = anchorAt(L.x, L.y);
          if (a) dr.pts.push(a);
          if (dr.pts.length >= dr.n) finishDraft();
          else set({ guide: guideFor(dr) });
        }
        dr.dragStart = undefined;
        capR.current = false;
        dirtyR.current = true;
        return;
      }
      const dg = dragR.current;
      if (dg) {
        dragR.current = null;
        if (dg.moved) {
          const now = get().drawings;
          set({ drawings: dg.snapshot });
          commit(now);
        }
        endCapture();
        return;
      }
      const er = eraseR.current;
      if (er) {
        eraseR.current = null;
        if (er.ids.size) {
          const now = get().drawings;
          set({ drawings: er.snapshot });
          commit(now);
        }
        endCapture();
        return;
      }
      if (capR.current) endCapture();
      void st;
    };

    // 繪圖中阻擋圖表自己的滑鼠／觸控事件，避免畫線時K線跟著移動
    const block = (e: Event) => {
      if (capR.current || draftR.current?.mode === "stroke" || dragR.current || eraseR.current) {
        e.stopPropagation();
        if (e.cancelable && e.type !== "wheel") e.preventDefault();
        return;
      }
      if (e.type === "touchstart" || e.type === "touchmove") {
        const te = e as TouchEvent;
        // Apple Pencil 在 iOS 會同時送出 touch 事件（touchType = stylus）
        const stylus = Array.from(te.touches).some((t) => (t as any).touchType === "stylus");
        if (stylus && get().tool !== "select" && get().tool !== "cross") {
          e.stopPropagation();
          if (e.cancelable) e.preventDefault();
        }
      }
    };
    const onDbl = (e: MouseEvent) => {
      if (draftR.current?.mode === "poly") {
        e.stopPropagation();
        finishDraft();
      } else if (get().tool === "select" && get().selected.length) {
        set({ panel: "props" });
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable]")) return;
      if (e.key === "Escape") {
        if (draftR.current) {
          draftR.current = null;
          dirtyR.current = true;
          set({ guide: "" });
        } else set({ selected: [], tool: "select" });
      }
      if (e.key === "Enter" && draftR.current?.mode === "poly") finishDraft();
    };
    (window as any).__kcFinishDraft = () => {
      if (draftR.current && draftR.current.pts.length >= 2) finishDraft();
      else {
        draftR.current = null;
        dirtyR.current = true;
        set({ guide: "" });
      }
    };
    el.addEventListener("pointerdown", onDown, { capture: true });
    window.addEventListener("pointermove", onMove, { capture: true });
    window.addEventListener("pointerup", onUp, { capture: true });
    window.addEventListener("pointercancel", onUp, { capture: true });
    for (const t of ["mousedown", "mousemove", "touchstart", "touchmove", "wheel"]) el.addEventListener(t, block, { capture: true, passive: false });
    el.addEventListener("dblclick", onDbl, { capture: true });
    window.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("pointerdown", onDown, { capture: true });
      window.removeEventListener("pointermove", onMove, { capture: true });
      window.removeEventListener("pointerup", onUp, { capture: true });
      window.removeEventListener("pointercancel", onUp, { capture: true });
      for (const t of ["mousedown", "mousemove", "touchstart", "touchmove", "wheel"]) el.removeEventListener(t, block, { capture: true });
      el.removeEventListener("dblclick", onDbl, { capture: true });
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // 換工具時取消草稿
  useEffect(() => {
    draftR.current = null;
    dirtyR.current = true;
    const t = toolOf(tool);
    set({ guide: tool === "pattern" ? patternOf(get().pendingPattern)?.guide[0] ?? "" : t?.guide?.[0] ?? (t?.hint ?? "") });
  }, [tool, useApp((s) => s.pendingPattern)]);

  const notes = drawings.filter((d) => d.layer === "notes" && !d.hidden && layers.find((l) => l.id === "notes")?.visible);
  const lg = legend;
  const fmtN = (n: number) => n.toLocaleString("zh-TW", { maximumFractionDigits: 2 });

  return (
    <div ref={wrap} className="relative h-full w-full select-none" style={{ touchAction: drawingTool && !settings.penOnly ? "none" : "pan-x pan-y pinch-zoom", cursor }} data-testid="chart">
      <div ref={host} className="absolute inset-0" />
      <canvas ref={cv} className="pointer-events-none absolute left-0 top-0 z-[5]" data-testid="overlay" />
      {lg && (
        <div className="pointer-events-none absolute left-2 top-1 z-10 flex flex-wrap gap-x-3 text-[11px] tabular-nums" style={{ color: th.sub }}>
          <span>{lg.bar.time}</span>
          <span>開 <b style={{ color: th.text }}>{fmtN(lg.bar.open)}</b></span>
          <span>高 <b style={{ color: th.up }}>{fmtN(lg.bar.high)}</b></span>
          <span>低 <b style={{ color: th.down }}>{fmtN(lg.bar.low)}</b></span>
          <span>收 <b style={{ color: th.text }}>{fmtN(lg.bar.close)}</b></span>
          {lg.prev && (
            <span style={{ color: lg.bar.close >= lg.prev.close ? th.up : th.down }}>
              {lg.bar.close - lg.prev.close >= 0 ? "+" : ""}{fmtN(lg.bar.close - lg.prev.close)}（{(((lg.bar.close - lg.prev.close) / lg.prev.close) * 100).toFixed(2)}%）
            </span>
          )}
          <span>量 {fmtN(Math.round(lg.bar.volume / 1000))} 張</span>
        </div>
      )}
      {notes.map((d) => (
        <StickyNote key={d.id} d={d} sel={selected.includes(d.id)} />
      ))}
    </div>
  );
}

function StickyNote({ d, sel }: { d: Drawing; sel: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const s = d.spts?.[0] ?? { sx: 0.1, sy: 0.1 };
  const onDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    const st = get();
    set({ selected: [d.id], panel: "props" });
    if (d.locked || layerLocked(st, d.layer)) return;
    const box = ref.current!.parentElement!.getBoundingClientRect();
    const ov = chartRef.current?.overlay.getBoundingClientRect() ?? box;
    const start = { x: e.clientX, y: e.clientY };
    const snapshot = st.drawings;
    let moved = false;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const mv = (ev: PointerEvent) => {
      const dx = (ev.clientX - start.x) / ov.width, dy = (ev.clientY - start.y) / ov.height;
      if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) > 3) moved = true;
      set({ drawings: get().drawings.map((x) => (x.id === d.id ? { ...x, spts: [{ sx: Math.min(0.97, Math.max(0, s.sx + dx)), sy: Math.min(0.97, Math.max(0, s.sy + dy)) }] } : x)) });
    };
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      if (moved) {
        const now = get().drawings;
        set({ drawings: snapshot });
        commit(now);
      }
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };
  return (
    <div
      ref={ref}
      onPointerDown={onDown}
      className="absolute z-20 max-w-[220px] whitespace-pre-wrap rounded-md px-2.5 py-2 text-[13px] leading-snug shadow-lg"
      style={{ left: `${s.sx * 100}%`, top: `${s.sy * 100}%`, background: d.style.fill ?? "#FDE68A", color: d.style.color ?? "#1f2937", opacity: d.style.opacity, outline: sel ? "2px solid #FBBF24" : "none", touchAction: "none" }}
      data-testid="note"
    >
      {d.text || "便利貼"}
    </div>
  );
}

// ───── 共用

export function envOf(st: ReturnType<typeof get>, w: number, h: number): Env {
  const th = themeOf(st.settings);
  return { w, h, text: th.text, panel: th.panel, up: th.up, down: th.down, pricePrec: 2 };
}

const layerLocked = (st: ReturnType<typeof get>, id: string) => !!st.layers.find((l) => l.id === id)?.locked;

export function visibleDrawings(st: ReturnType<typeof get>): Drawing[] {
  const vis = new Set(st.layers.filter((l) => l.visible).map((l) => l.id));
  return st.drawings.filter((d) => !d.hidden && vis.has(d.layer) && !(["bull", "bear", "range"].includes(d.kind) && st.scenarioHidden[d.kind]));
}

const needsText = (k: string) => ["text", "note", "pin"].includes(k);

function draftDrawing(dr: Draft, pts: Anchor[], style: Drawing["style"]): Drawing {
  const t = toolOf(dr.kind);
  const st: Drawing["style"] = { ...style, ...(t?.style ?? {}) };
  if (dr.kind === "pattern") {
    const def = patternOf(dr.pattern!);
    st.color = def?.bull === true ? "#EF5350" : def?.bull === false ? "#26A69A" : "#38BDF8";
  }
  return {
    id: uid(), kind: dr.kind, layer: dr.layer, pts: [...pts], style: st, createdAt: Date.now(),
    meta: dr.kind === "pattern" ? { pattern: dr.pattern, params: { ...DEFAULT_PARAMS } } : ["bull", "bear", "range"].includes(dr.kind) ? { expectPrice: pts[pts.length - 1]?.p } : undefined,
  };
}

function simbarMeta(m: Mapper, a: Anchor) {
  const ref = m.bars[m.last];
  const o = ref ? ref.close : a.p;
  return { o, h: Math.max(o, a.p) * 1.01, l: Math.min(o, a.p) * 0.99, v: ref?.volume ?? 0, label: "模擬" };
}

function paintIndicatorOverlays(ctx: CanvasRenderingContext2D, m: Mapper, outs: Output[], env: Env) {
  const from = Math.max(0, Math.floor(m.i(0)) - 1), to = Math.min(m.last + 60, Math.ceil(m.i(env.w)) + 1);
  for (const o of outs) {
    for (const b of o.bands ?? []) {
      ctx.save();
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      let started = false;
      const back: Pt[] = [];
      for (let i = from; i <= Math.min(to, m.last); i++) {
        const u = b.upper[i], l = b.lower[i];
        if (u == null || l == null) continue;
        const x = m.x(i), yu = m.view.p2y(u), yl = m.view.p2y(l);
        if (yu == null || yl == null) continue;
        if (!started) { ctx.moveTo(x, yu); started = true; } else ctx.lineTo(x, yu);
        back.push({ x, y: yl });
      }
      for (let k = back.length - 1; k >= 0; k--) ctx.lineTo(back[k].x, back[k].y);
      if (started) { ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    for (const ln of o.lines) {
      if (!ln.shift) continue;
      ctx.save();
      ctx.strokeStyle = ln.color;
      ctx.lineWidth = ln.width ?? 1;
      ctx.beginPath();
      let started = false;
      for (let i = Math.max(0, from - ln.shift); i <= Math.min(m.last, to); i++) {
        const v = ln.data[i];
        if (v == null) continue;
        const y = m.view.p2y(v);
        if (y == null) continue;
        const x = m.x(i + ln.shift);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
    for (const mk of o.markers ?? []) {
      if (mk.i < from || mk.i > to) continue;
      const b = m.bars[mk.i];
      if (!b) continue;
      const y = m.view.p2y(mk.above ? b.high : b.low);
      if (y == null) continue;
      ctx.save();
      ctx.font = "10px system-ui, sans-serif";
      ctx.fillStyle = mk.color;
      ctx.textAlign = "center";
      ctx.fillText(mk.text, m.x(mk.i), y + (mk.above ? -8 : 16));
      ctx.restore();
    }
  }
}

/** 匯出：圖表本身的截圖＋覆蓋層（覆蓋層是向量繪製後才合成，不是在截圖上畫線） */
function snapshotPng(chart: IChartApi, overlay: HTMLCanvasElement, maxW: number): string {
  const base = chart.takeScreenshot();
  const out = document.createElement("canvas");
  out.width = base.width;
  out.height = base.height;
  const g = out.getContext("2d")!;
  g.drawImage(base, 0, 0);
  const scale = base.width / (chart.timeScale().width() + chart.priceScale("right").width());
  g.drawImage(overlay, 0, 0, overlay.width, overlay.height, 0, 0, (overlay.width / (window.devicePixelRatio || 1)) * scale, (overlay.height / (window.devicePixelRatio || 1)) * scale);
  // 便利貼
  const st = get();
  for (const d of st.drawings) {
    if (d.layer !== "notes" || d.hidden || !d.spts?.[0]) continue;
    const x = d.spts[0].sx * overlay.width / (window.devicePixelRatio || 1) * scale, y = d.spts[0].sy * overlay.height / (window.devicePixelRatio || 1) * scale;
    g.font = `${13 * scale}px system-ui, sans-serif`;
    const lines = (d.text || "便利貼").split("\n");
    const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 16 * scale;
    g.fillStyle = d.style.fill ?? "#FDE68A";
    g.fillRect(x, y, w, (lines.length * 18 + 12) * scale);
    g.fillStyle = d.style.color ?? "#1f2937";
    lines.forEach((l, i) => g.fillText(l, x + 8 * scale, y + (20 + i * 18) * scale));
  }
  if (maxW && out.width > maxW) {
    const t = document.createElement("canvas");
    t.width = maxW;
    t.height = Math.round((out.height * maxW) / out.width);
    t.getContext("2d")!.drawImage(out, 0, 0, t.width, t.height);
    return t.toDataURL("image/jpeg", 0.72);
  }
  return out.toDataURL("image/png");
}
