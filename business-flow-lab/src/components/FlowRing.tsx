/**
 * 環形工作流程圖。環形只是排列方式：最後一站完成就出單離開，不會回到第一站。
 * 畫面只讀模擬紀錄在時間 t 的狀態，不參與模擬運算。
 */
import type { LiveState } from "../engine/metrics";
import type { ProjectConfig } from "../engine/types";
import { simClock } from "../lib/time";
import { StationIcon } from "./ui";

export const STATUS_COLORS = { idle: "#9CA3AF", normal: "#2F6B4F", yellow: "#EAB308", orange: "#F97316", red: "#DC2626" } as const;
export type StationStatus = keyof typeof STATUS_COLORS;
export const STATUS_LABELS: Record<StationStatus, string> = { idle: "閒置", normal: "正常作業", yellow: "開始積單", orange: "接近警戒", red: "嚴重積單／阻塞" };

export function stationStatus(config: ProjectConfig, live: LiveState, j: number): StationStatus {
  const s = live.stations[j];
  const alert = config.stations[j].alertQueue;
  const q = s.waiting.length;
  if (s.blocked.length > 0 || q >= alert) return "red";
  if (q >= Math.max(1, Math.ceil(alert * 0.7))) return "orange";
  if (q >= 1) return "yellow";
  if (s.processing.length) return "normal";
  return "idle";
}

interface Props {
  config: ProjectConfig;
  live: LiveState;
  closeSec: number;
  endSec: number;
  selected: number | null;
  onSelect: (j: number | null) => void;
}

const SIZE = 420;
const C = SIZE / 2;

export default function FlowRing({ config, live, closeSec, endSec, selected, onSelect }: Props) {
  const n = config.stations.length;
  const R = n <= 2 ? 110 : n <= 6 ? 140 : 150;
  const node = n <= 6 ? 32 : 26;
  const pos = config.stations.map((_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: C + R * Math.cos(a), y: C + R * Math.sin(a), dx: Math.cos(a), dy: Math.sin(a) };
  });
  const progress = Math.min(1, live.t / closeSec);
  const overtime = live.t > closeSec;

  return (
    <svg viewBox={`-70 -6 ${SIZE + 140} ${SIZE + 12}`} className="mx-auto block h-auto w-full max-w-[640px] select-none" role="img" aria-label="環形工作流程圖">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#86B99A" />
        </marker>
      </defs>
      {/* 站與站之間的流向 */}
      {pos.slice(0, -1).map((p, i) => {
        const q = pos[i + 1];
        const len = Math.hypot(q.x - p.x, q.y - p.y);
        const ux = (q.x - p.x) / len;
        const uy = (q.y - p.y) / len;
        return <line key={i} x1={p.x + ux * (node + 4)} y1={p.y + uy * (node + 4)} x2={q.x - ux * (node + 8)} y2={q.y - uy * (node + 8)} stroke="#B5D5C0" strokeWidth="3" markerEnd="url(#arrow)" />;
      })}
      {/* 最後一站：出單離開 */}
      {n > 0 ? (
        <g>
          <line x1={pos[n - 1].x + pos[n - 1].dx * (node + 4)} y1={pos[n - 1].y + pos[n - 1].dy * (node + 4)} x2={pos[n - 1].x + pos[n - 1].dx * (node + 26)} y2={pos[n - 1].y + pos[n - 1].dy * (node + 26)} stroke="#2F6B4F" strokeWidth="3" strokeDasharray="4 3" markerEnd="url(#arrow)" />
        </g>
      ) : null}

      {/* 中央數據 */}
      <g>
        <text x={C} y={C - 46} textAnchor="middle" fontSize="12" fill="#64748B">
          {overtime ? "打烊後完成剩餘訂單" : "虛擬營業時間"}
        </text>
        <text x={C} y={C - 16} textAnchor="middle" fontSize="30" fontWeight="800" fill={overtime ? "#B45309" : "#1D4432"} className="num">
          {simClock(config.openTime, live.t, true)}
        </text>
        <rect x={C - 70} y={C - 4} width="140" height="8" rx="4" fill="#ECE6D6" />
        <rect x={C - 70} y={C - 4} width={140 * progress} height="8" rx="4" fill="#3F7F5C" />
        <text x={C} y={C + 20} textAnchor="middle" fontSize="11" fill="#64748B" className="num">
          {config.openTime}～{config.closeTime}・營業進度 {Math.round(progress * 100)}%
        </text>
        <text x={C} y={C + 40} textAnchor="middle" fontSize="12" fill="#334155" className="num">
          接單 {live.arrived}・完成 {live.completed}
        </text>
        <text x={C} y={C + 57} textAnchor="middle" fontSize="12" fontWeight="700" fill={live.wip > 0 ? "#B45309" : "#2F6B4F"} className="num">
          未完成 {live.wip} 單
        </text>
        {live.t >= endSec ? (
          <text x={C} y={C + 74} textAnchor="middle" fontSize="11" fill="#2F6B4F" fontWeight="700">
            模擬結束
          </text>
        ) : null}
      </g>

      {/* 移動中的訂單 */}
      {live.movingOrders.map((m) => {
        const a = pos[m.from];
        const b = pos[m.from + 1] ?? a;
        const x = a.x + (b.x - a.x) * m.frac;
        const y = a.y + (b.y - a.y) * m.frac;
        return (
          <g key={m.id}>
            <circle cx={x} cy={y} r="6" fill="#3F7F5C" stroke="#fff" strokeWidth="1.5" />
            <title>{m.id} 移動中</title>
          </g>
        );
      })}

      {/* 工作站 */}
      {config.stations.map((st, j) => {
        const p = pos[j];
        const s = live.stations[j];
        const status = stationStatus(config, live, j);
        const color = STATUS_COLORS[status];
        const first = s.processing[0];
        const arcR = node + 5;
        const circ = 2 * Math.PI * arcR;
        const prog = first ? Math.min(1, Math.max(0, first.progress)) : 0;
        // 等待的訂單：往環的內側排小圓點，太多就用「＋N」
        const inward = { x: -p.dx, y: -p.dy };
        const perp = { x: -inward.y, y: inward.x };
        const shown = s.waiting.slice(0, 4);
        const extra = s.waiting.length - shown.length;
        const qBase = { x: p.x + inward.x * (node + 16), y: p.y + inward.y * (node + 16) };
        const labelR = node + 18;
        const lx = p.x + p.dx * labelR;
        const ly = p.y + p.dy * labelR;
        const anchor = Math.abs(p.dx) < 0.3 ? "middle" : p.dx > 0 ? "start" : "end";
        const isSel = selected === j;
        return (
          <g key={st.id} onClick={() => onSelect(isSel ? null : j)} style={{ cursor: "pointer" }} role="button" aria-label={`第 ${j + 1} 站 ${st.name}，${STATUS_LABELS[status]}，等待 ${s.waiting.length} 單`}>
            {isSel ? <circle cx={p.x} cy={p.y} r={node + 11} fill="none" stroke="#1D4432" strokeWidth="2" strokeDasharray="3 3" /> : null}
            <circle cx={p.x} cy={p.y} r={arcR} fill="none" stroke="#ECE6D6" strokeWidth="4" />
            {first ? <circle cx={p.x} cy={p.y} r={arcR} fill="none" stroke={color} strokeWidth="4" strokeDasharray={`${circ * prog} ${circ}`} transform={`rotate(-90 ${p.x} ${p.y})`} strokeLinecap="round" /> : null}
            <circle cx={p.x} cy={p.y} r={node} fill="#fff" stroke={color} strokeWidth="3" />
            <StationIcon name={st.icon} x={p.x - 9} y={p.y - (first ? 17 : 10)} width={18} height={18} color={color} />
            {first ? (
              <text x={p.x} y={p.y + 12} textAnchor="middle" fontSize="9" fontWeight="700" fill="#1D4432" className="num">
                {first.id}
                {s.processing.length > 1 ? ` +${s.processing.length - 1}` : ""}
              </text>
            ) : null}
            <circle cx={p.x + node * 0.72} cy={p.y - node * 0.72} r="9" fill="#2F6B4F" />
            <text x={p.x + node * 0.72} y={p.y - node * 0.72 + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">
              {j + 1}
            </text>
            <text x={lx} y={ly + (p.dy > 0.3 ? 10 : p.dy < -0.3 ? -4 : 4)} textAnchor={anchor} fontSize="11" fontWeight="700" fill="#1D4432">
              {st.name}
            </text>
            <text x={lx} y={ly + (p.dy > 0.3 ? 23 : p.dy < -0.3 ? 9 : 17)} textAnchor={anchor} fontSize="9.5" fill="#64748B" className="num">
              完成 {s.doneCount}・等 {s.waiting.length}
              {s.blocked.length ? `・阻塞 ${s.blocked.length}` : ""}
            </text>
            {shown.map((id, k) => {
              const off = (k - (shown.length - 1) / 2) * 11;
              return (
                <g key={id}>
                  <circle cx={qBase.x + perp.x * off} cy={qBase.y + perp.y * off} r="4.5" fill={color} opacity="0.85" />
                  <title>{id} 等待中</title>
                </g>
              );
            })}
            {extra > 0 ? (
              <text x={qBase.x + inward.x * 14} y={qBase.y + inward.y * 14 + 3} textAnchor="middle" fontSize="10" fontWeight="700" fill={color} className="num">
                ＋{extra}單
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
