/**
 * 共用平面圖：場地、格線、機具與桌位。各步驟在上面疊加自己的內容（人員、排隊、碰撞點）。
 * 座標單位是公分，SVG viewBox 直接用公分，所以人員圓點的大小就是真實肩寬。
 */
import type { PointerEvent as ReactPointerEvent, ReactNode, Ref } from "react";
import { footprint, isTable, type Aisle, type FloorLayout, type LayoutItem } from "../engine/layout";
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

export default function FloorPlan({ layout, stations, selectedId, badIds, warnIds, dim, svgRef, onItemDown, onAisleDown, onBgDown, onMove, onUp, cursor, label, maxHeight = "70vh", children }: Props) {
  const W = layout.widthCm;
  const H = layout.depthCm;
  const M = Math.max(40, Math.round(Math.max(W, H) * 0.06));
  const fs = planFont(layout);
  const sIndex = (id: string | null) => stations.findIndex((s) => s.id === id);
  return (
    <svg
      ref={svgRef}
      viewBox={`${-M} ${-M} ${W + 2 * M} ${H + 2 * M}`}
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
      {layout.items.map((it) => {
        const f = footprint(it);
        const j = sIndex(it.stationId);
        const table = isTable(it);
        const color = table ? "#A16207" : stationColor(j);
        const bad = badIds?.has(it.id);
        const warn = warnIds?.has(it.id);
        const sel = it.id === selectedId;
        const small = Math.min(f.w, f.h);
        const tfs = Math.min(fs, small / 3);
        const name = it.name.includes("・") ? it.name.split("・")[1] : it.name;
        const maxChars = Math.max(2, Math.floor(f.w / tfs));
        return (
          <g key={it.id} onPointerDown={onItemDown ? (e) => onItemDown(e, it) : undefined} style={{ cursor: onItemDown ? "move" : undefined }} opacity={dim ? 0.55 : 1} role={onItemDown ? "button" : undefined} aria-label={`${it.name} ${it.w}×${it.d} 公分`}>
            <rect x={it.x} y={it.y} width={f.w} height={f.h} rx={table ? small / 6 : Math.min(6, small / 8)} fill={color} fillOpacity={sel ? 0.34 : table ? 0.12 : j >= 0 ? 0.2 : 0.1} stroke={bad ? "#DC2626" : warn ? "#F59E0B" : color} strokeWidth={(sel ? fs / 3.5 : fs / 7) * (bad ? 1.6 : 1)} strokeDasharray={sel ? `${fs / 1.5} ${fs / 3}` : j < 0 && !table ? `${fs / 3} ${fs / 4}` : undefined} />
            {j >= 0 ? (
              <>
                <circle cx={it.x + tfs * 0.9} cy={it.y + tfs * 0.9} r={tfs * 0.7} fill={color} />
                <text x={it.x + tfs * 0.9} y={it.y + tfs * 1.17} textAnchor="middle" fontSize={tfs * 0.8} fontWeight="700" fill="#fff">
                  {j + 1}
                </text>
              </>
            ) : null}
            <text x={it.x + f.w / 2} y={it.y + f.h / 2 + tfs * 0.1} textAnchor="middle" fontSize={tfs} fontWeight="700" fill="#1F2937">
              {name.length > maxChars ? name.slice(0, maxChars - 1) + "…" : name}
            </text>
            <text x={it.x + f.w / 2} y={it.y + f.h / 2 + tfs * 1.15} textAnchor="middle" fontSize={tfs * 0.72} fill="#64748B" className="num">
              {f.w}×{f.h}
            </text>
          </g>
        );
      })}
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
