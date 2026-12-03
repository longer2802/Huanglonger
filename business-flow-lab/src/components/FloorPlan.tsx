/**
 * 共用平面圖：場地、格線、機具與桌位。各步驟在上面疊加自己的內容（人員、排隊、碰撞點）。
 * 座標單位是公分，SVG viewBox 直接用公分，所以人員圓點的大小就是真實肩寬。
 */
import type { PointerEvent as ReactPointerEvent, ReactNode, Ref } from "react";
import { useMemo } from "react";
import { doorSwing, drawOrder, fixtureKind, footprint, isPlatform, isSeat, isTable, rectOf, stackedOn, type Aisle, type FloorLayout, type LayoutItem } from "../engine/layout";
import type { Station } from "../engine/types";
import { stationColor } from "./ui";

export interface PlanCtx {
  /** 依場地大小換算的字級（公分） */
  fs: number;
}

interface Props {
  layout: FloorLayout;
  stations: Station[];
  selectedId?: string | null;
  badIds?: Set<string>;
  warnIds?: Set<string>;
  /** 淡化機具（讓人員、動線更清楚） */
  dim?: boolean;
  svgRef?: Ref<SVGSVGElement>;
  onItemDown?: (e: ReactPointerEvent, it: LayoutItem) => void;
  onAisleDown?: (e: ReactPointerEvent, a: Aisle) => void;
  onFixtureDown?: (e: ReactPointerEvent, f: LayoutItem) => void;
  onBgDown?: (e: ReactPointerEvent) => void;
  /** 編輯模式的游標（畫走道時是十字） */
  cursor?: string;
  onMove?: (e: ReactPointerEvent) => void;
  onUp?: () => void;
  label?: string;
  maxHeight?: string;
  children?: (ctx: PlanCtx) => ReactNode;
}

export function planFont(layout: FloorLayout) {
  return Math.max(10, Math.max(layout.widthCm, layout.depthCm) / 45);
}

export default function FloorPlan({ layout, stations, selectedId, badIds, warnIds, dim, svgRef, onItemDown, onAisleDown, onFixtureDown, onBgDown, onMove, onUp, cursor, label, maxHeight = "70vh", children }: Props) {
  const W = layout.widthCm;
  const H = layout.depthCm;
  const M = Math.max(40, Math.round(Math.max(W, H) * 0.06));
  // 裝修（例如往外開的門）可以超出場地，畫面要把它們也框進來
  let bx1 = 0;
  let by1 = 0;
  let bx2 = W;
  let by2 = H;
  for (const f of layout.fixtures ?? []) {
    const r = rectOf(f);
    const a = doorSwing(f)?.area;
    bx1 = Math.min(bx1, r.x1, a?.x1 ?? 0);
    by1 = Math.min(by1, r.y1, a?.y1 ?? 0);
    bx2 = Math.max(bx2, r.x2, a?.x2 ?? W);
    by2 = Math.max(by2, r.y2, a?.y2 ?? H);
  }
  const fs = planFont(layout);
  const sIndex = (id: string | null) => stations.findIndex((s) => s.id === id);
  /** 平台 → 上面機具的中心 x（決定平台名稱放左邊或右邊，避免被蓋住） */
  const hasOnTop = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const [top, base] of stackedOn(layout.items)) {
      const it = layout.items.find((x) => x.id === top)!;
      const r = rectOf(it);
      m.set(base, [...(m.get(base) ?? []), (r.x1 + r.x2) / 2]);
    }
    return m;
  }, [layout.items]);
  const onTop = useMemo(() => new Set(stackedOn(layout.items).keys()), [layout.items]);
  return (
    <svg
      ref={svgRef}
      viewBox={`${bx1 - M} ${by1 - M} ${bx2 - bx1 + 2 * M} ${by2 - by1 + 2 * M}`}
      className="block h-auto w-full touch-none select-none"
      style={{ maxHeight, cursor }}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerDown={onBgDown}
      role="img"
      aria-label={label ?? `工作區平面圖 ${W}×${H} 公分`}
    >
      <defs>
        <pattern id="grid50" width="50" height="50" patternUnits="userSpaceOnUse">
          <path d="M50 0H0V50" fill="none" stroke="#ECE6D6" strokeWidth={Math.max(0.5, fs / 20)} />
        </pattern>
        <pattern id="aisleHatch" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="24" height="24" fill="#DBEAFE" />
          <line x1="0" y1="0" x2="0" y2="24" stroke="#93C5FD" strokeWidth="6" />
        </pattern>
      </defs>
      <rect x={0} y={0} width={W} height={H} fill="#fff" />
      <rect x={0} y={0} width={W} height={H} fill="url(#grid50)" />
      {Array.from({ length: Math.floor(W / 100) + 1 }, (_, i) => i * 100).map((x) => (
        <line key={`v${x}`} x1={x} x2={x} y1={0} y2={H} stroke="#E2DACA" strokeWidth={Math.max(0.8, fs / 14)} />
      ))}
      {Array.from({ length: Math.floor(H / 100) + 1 }, (_, i) => i * 100).map((y) => (
        <line key={`h${y}`} x1={0} x2={W} y1={y} y2={y} stroke="#E2DACA" strokeWidth={Math.max(0.8, fs / 14)} />
      ))}
      <rect x={0} y={0} width={W} height={H} fill="none" stroke="#1D4432" strokeWidth={fs / 3} />
      <text x={W / 2} y={-M / 3} textAnchor="middle" fontSize={fs} fill="#1D4432" fontWeight="700">
        寬 {W} cm
      </text>
      <text x={-M / 3} y={H / 2} textAnchor="middle" fontSize={fs} fill="#1D4432" fontWeight="700" transform={`rotate(-90 ${-M / 3} ${H / 2})`}>
        深 {H} cm
      </text>

      {(layout.aisles ?? []).map((a) => {
        const sel = a.id === selectedId;
        const bad = warnIds?.has(a.id);
        const tfs = Math.min(fs, Math.min(a.w, a.d) / 2.6);
        return (
          <g key={a.id} onPointerDown={onAisleDown ? (e) => onAisleDown(e, a) : undefined} style={{ cursor: onAisleDown ? "move" : undefined }} role={onAisleDown ? "button" : undefined} aria-label={`${a.name} ${a.w}×${a.d} 公分`} opacity={dim ? 0.6 : 0.85}>
            <rect x={a.x} y={a.y} width={a.w} height={a.d} fill="url(#aisleHatch)" stroke={bad ? "#F59E0B" : "#3B82F6"} strokeWidth={sel ? fs / 3.5 : fs / 8} strokeDasharray={`${fs / 1.2} ${fs / 2.5}`} />
            <text x={a.x + a.w / 2} y={a.y + a.d / 2 + tfs * 0.35} textAnchor="middle" fontSize={tfs} fontWeight="700" fill="#1E40AF" transform={a.d > a.w * 1.6 ? `rotate(-90 ${a.x + a.w / 2} ${a.y + a.d / 2})` : undefined}>
              {a.name}・寬 {Math.round(Math.min(a.w, a.d))}
            </text>
          </g>
        );
      })}
      {drawOrder(layout.items).map((it) => {
        const f = footprint(it);
        const j = sIndex(it.stationId);
        const table = isTable(it);
        const seat = isSeat(it);
        // 平台（工作台）沒指定工作站、或上面放了機具時，用灰色淡淡顯示，讓上面的操作機具更明顯
        const plain = isPlatform(it) && (j < 0 || hasOnTop.has(it.id));
        const color = table ? "#A16207" : seat ? "#B45309" : plain ? "#94A3B8" : stationColor(j);
        const bad = badIds?.has(it.id);
        const warn = warnIds?.has(it.id);
        const sel = it.id === selectedId;
        const small = Math.min(f.w, f.h);
        const tfs = Math.min(fs, small / 3);
        const name = it.name.includes("・") ? it.name.split("・")[1] : it.name;
        const maxChars = Math.max(2, Math.floor(f.w / tfs));
        return (
          <g key={it.id} onPointerDown={onItemDown ? (e) => onItemDown(e, it) : undefined} style={{ cursor: onItemDown ? "move" : undefined }} opacity={dim ? 0.55 : 1} role={onItemDown ? "button" : undefined} aria-label={`${it.name} ${it.w}×${it.d} 公分`}>
            {onTop.has(it.id) ? <rect x={it.x} y={it.y} width={f.w} height={f.h} rx={Math.min(6, small / 8)} fill="#fff" /> : null}
            <rect x={it.x} y={it.y} width={f.w} height={f.h} rx={table || seat ? small / 6 : Math.min(6, small / 8)} fill={color} fillOpacity={sel ? 0.34 : table || seat ? 0.12 : plain ? 0.16 : j >= 0 ? 0.2 : 0.1} stroke={bad ? "#DC2626" : warn ? "#F59E0B" : color} strokeWidth={(sel ? fs / 3.5 : fs / 7) * (bad ? 1.6 : 1)} strokeDasharray={sel ? `${fs / 1.5} ${fs / 3}` : j < 0 && !table && !seat && !plain ? `${fs / 3} ${fs / 4}` : undefined} />
            {[j, ...(it.shareStationIds ?? []).map(sIndex)]
              .filter((k) => k >= 0)
              .map((k, n) => (
                <g key={n}>
                  <circle cx={it.x + tfs * (0.9 + n * 1.5)} cy={it.y + tfs * 0.9} r={tfs * 0.7} fill={stationColor(k)} stroke="#fff" strokeWidth={tfs / 12} />
                  <text x={it.x + tfs * (0.9 + n * 1.5)} y={it.y + tfs * 1.17} textAnchor="middle" fontSize={tfs * 0.8} fontWeight="700" fill="#fff">
                    {k + 1}
                  </text>
                </g>
              ))}
            <text {...(() => {
              const tops = hasOnTop.get(it.id);
              if (!tops) return { x: it.x + f.w / 2, y: it.y + f.h / 2 + tfs * 0.1, textAnchor: "middle" as const };
              const mid = it.x + f.w / 2;
              const avg = tops.reduce((a, b) => a + b, 0) / tops.length;
              return avg >= mid ? { x: it.x + tfs * 0.4, y: it.y + f.h - tfs * 0.35, textAnchor: "start" as const } : { x: it.x + f.w - tfs * 0.4, y: it.y + f.h - tfs * 0.35, textAnchor: "end" as const };
            })()} fontSize={plain ? tfs * 0.85 : tfs} fontWeight={plain ? "500" : "700"} fill={plain ? "#94A3B8" : "#1F2937"}>
              {name.length > maxChars ? name.slice(0, maxChars - 1) + "…" : name}
            </text>
            {hasOnTop.has(it.id) ? null : (
              <text x={it.x + f.w / 2} y={it.y + f.h / 2 + tfs * 1.15} textAnchor="middle" fontSize={tfs * 0.72} fill={plain ? "#CBD5E1" : "#64748B"} className="num">
                {f.w}×{f.h}
              </text>
            )}
          </g>
        );
      })}
      {(layout.fixtures ?? []).map((f) => (
        <Fixture key={f.id} f={f} fs={fs} selected={f.id === selectedId} bad={badIds?.has(f.id) || warnIds?.has(f.id)} dim={dim} onDown={onFixtureDown} />
      ))}
      {children?.({ fs })}
    </svg>
  );
}

/** 螢幕座標轉成平面圖公分座標。 */
export function toPlan(svg: SVGSVGElement | null, e: { clientX: number; clientY: number }) {
  if (!svg) return { x: 0, y: 0 };
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
  return { x: p.x, y: p.y };
}

/** 裝修配置的畫法：門（開門弧線）、推拉門、窗、隔間牆、柱子、燈（光暈）。 */
function Fixture({ f, fs, selected, bad, dim, onDown }: { f: LayoutItem; fs: number; selected: boolean; bad?: boolean; dim?: boolean; onDown?: (e: ReactPointerEvent, f: LayoutItem) => void }) {
  const r = rectOf(f);
  const w = r.x2 - r.x1;
  const h = r.y2 - r.y1;
  const cx = (r.x1 + r.x2) / 2;
  const cy = (r.y1 + r.y2) / 2;
  const horiz = w >= h;
  const kind = fixtureKind(f.type);
  const sw = fs / 6;
  const hl = selected ? "#1D4432" : bad ? "#F59E0B" : null;
  let body: JSX.Element;
  if (kind === "door") {
    const swing = doorSwing(f);
    if (swing) {
      // 每片門：鉸鏈 → 打開的位置 → 沿弧線回到關閉的位置（扇形）
      const paths = swing.leaves.map(({ hinge: h, open: o, closed: c, len }) => {
        const cross = (o.x - h.x) * (c.y - h.y) - (o.y - h.y) * (c.x - h.x);
        return `M${h.x} ${h.y} L${o.x} ${o.y} A${len} ${len} 0 0 ${cross > 0 ? 1 : 0} ${c.x} ${c.y} Z`;
      });
      body = (
        <>
          <rect x={r.x1} y={r.y1} width={w} height={h} fill="#fff" stroke="#7C2D12" strokeWidth={sw} />
          {paths.map((d, k) => (
            <path key={k} d={d} fill="#FED7AA" fillOpacity="0.35" stroke="#9A3412" strokeWidth={sw} strokeDasharray={`${fs / 3} ${fs / 5}`} />
          ))}
        </>
      );
    } else {
      // 推拉門、自動門：兩片錯開的門片
      body = (
        <>
          <rect x={r.x1} y={r.y1} width={w} height={h} fill="#fff" stroke="#7C2D12" strokeWidth={sw} strokeDasharray={f.type === "fx-auto" ? `${fs / 2} ${fs / 4}` : undefined} />
          {horiz ? (
            <>
              <line x1={r.x1} y1={cy - h / 4} x2={cx + w * 0.1} y2={cy - h / 4} stroke="#9A3412" strokeWidth={sw * 1.4} />
              <line x1={cx - w * 0.1} y1={cy + h / 4} x2={r.x2} y2={cy + h / 4} stroke="#9A3412" strokeWidth={sw * 1.4} />
            </>
          ) : (
            <>
              <line x1={cx - w / 4} y1={r.y1} x2={cx - w / 4} y2={cy + h * 0.1} stroke="#9A3412" strokeWidth={sw * 1.4} />
              <line x1={cx + w / 4} y1={cy - h * 0.1} x2={cx + w / 4} y2={r.y2} stroke="#9A3412" strokeWidth={sw * 1.4} />
            </>
          )}
        </>
      );
    }
  } else if (kind === "window") {
    body = (
      <>
        <rect x={r.x1} y={r.y1} width={w} height={h} fill="#E0F2FE" stroke="#0369A1" strokeWidth={sw} />
        {horiz ? <line x1={r.x1} y1={cy} x2={r.x2} y2={cy} stroke="#0369A1" strokeWidth={sw} /> : <line x1={cx} y1={r.y1} x2={cx} y2={r.y2} stroke="#0369A1" strokeWidth={sw} />}
      </>
    );
  } else if (kind === "wall") {
    const fill = f.type === "fx-glass" ? "#BAE6FD" : f.type === "fx-half" ? "#94A3B8" : "#475569";
    body = <rect x={r.x1} y={r.y1} width={w} height={h} fill={fill} stroke={f.type === "fx-glass" ? "#0284C7" : "#1E293B"} strokeWidth={sw} />;
  } else {
    const halo = f.type === "fx-down" ? 50 : f.type === "fx-track" ? Math.max(w, h) * 0.55 : 90;
    body = (
      <>
        <circle cx={cx} cy={cy} r={halo} fill="#FDE047" fillOpacity="0.1" pointerEvents="none" />
        {f.type === "fx-track" ? <rect x={r.x1} y={r.y1} width={w} height={h} rx={Math.min(w, h) / 2} fill="#FACC15" stroke="#A16207" strokeWidth={sw} /> : <circle cx={cx} cy={cy} r={Math.max(w, h) / 2} fill="#FACC15" stroke="#A16207" strokeWidth={sw} />}
      </>
    );
  }
  return (
    <g onPointerDown={onDown ? (e) => onDown(e, f) : undefined} style={{ cursor: onDown ? "move" : undefined }} opacity={dim ? 0.6 : 1} role={onDown ? "button" : undefined} aria-label={`${f.name} ${f.w}×${f.d} 公分（裝修）`}>
      {/* 擴大可點範圍，細長的門與隔間也好點 */}
      {onDown ? <rect x={r.x1 - fs * 0.6} y={r.y1 - fs * 0.6} width={w + fs * 1.2} height={h + fs * 1.2} fill="transparent" /> : null}
      {body}
      {hl ? <rect x={r.x1 - fs / 4} y={r.y1 - fs / 4} width={w + fs / 2} height={h + fs / 2} fill="none" stroke={hl} strokeWidth={fs / 6} strokeDasharray={`${fs / 2} ${fs / 4}`} pointerEvents="none" /> : null}
    </g>
  );
}
