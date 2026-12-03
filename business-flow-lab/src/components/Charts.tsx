/**
 * 圖表：只畫到虛擬時間 t，所以模擬播放時圖表會一起長出來。
 */
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ReactNode } from "react";
import { staffIndex, type SeriesPoint, type SlotStat, type StationStat } from "../engine/metrics";
import type { SimResult } from "../engine/types";
import { simClock } from "../lib/time";
import { stationColor } from "./ui";

const axis = { fontSize: 11, fill: "#64748B" };

export function ChartCard({ title, children, note, wide }: { title: string; children: ReactNode; note?: ReactNode; wide?: boolean }) {
  return (
    <div className={`card min-w-0 ${wide ? "lg:col-span-2" : ""}`} data-pdf="">
      <h3 className="mb-1 text-sm font-bold text-forest-800">{title}</h3>
      {note ? <div className="mb-1 text-xs text-slate-500">{note}</div> : null}
      <div className="h-56 w-full">{children}</div>
    </div>
  );
}

export function CumulativeChart({ result, series, t }: { result: SimResult; series: SeriesPoint[]; t: number }) {
  const data = series.filter((p) => p.t <= t).map((p) => ({ time: simClock(result.config.openTime, p.t), 累計接單: p.arrived, 累計出餐: p.completed }));
  return (
    <ChartCard title="累計接單與出餐" note="兩條線的距離＝還沒交到客人手上的單">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="#ECE6D6" />
          <XAxis dataKey="time" tick={axis} interval={Math.max(0, Math.floor(data.length / 6))} />
          <YAxis tick={axis} allowDecimals={false} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line type="stepAfter" dataKey="累計接單" stroke="#D97706" dot={false} strokeWidth={2} isAnimationActive={false} />
          <Line type="stepAfter" dataKey="累計出餐" stroke="#2F6B4F" dot={false} strokeWidth={2} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function QueueChart({ result, series, t }: { result: SimResult; series: SeriesPoint[]; t: number }) {
  const c = result.config;
  const data = series.filter((p) => p.t <= t).map((p) => ({ time: simClock(c.openTime, p.t), ...Object.fromEntries(c.stations.map((s, j) => [`${j + 1}.${s.name}`, p.queues[j]])) }));
  return (
    <ChartCard title="各站排隊中的單">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="#ECE6D6" />
          <XAxis dataKey="time" tick={axis} interval={Math.max(0, Math.floor(data.length / 6))} />
          <YAxis tick={axis} allowDecimals={false} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {c.stations.map((s, j) => (
            <Line key={s.id} type="stepAfter" dataKey={`${j + 1}.${s.name}`} stroke={stationColor(j)} dot={false} strokeWidth={1.8} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function SlotChart({ slots, targetSec }: { slots: SlotStat[]; targetSec: number }) {
  const data = slots.map((s) => ({ time: s.label.split("～")[0], 進單: s.arrivals, 出餐: s.completions, 平均出餐分鐘: Number.isFinite(s.avgCycle) ? +(s.avgCycle / 60).toFixed(1) : null }));
  return (
    <>
      <ChartCard title="各時段進單與出餐">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#ECE6D6" />
            <XAxis dataKey="time" tick={axis} />
            <YAxis tick={axis} allowDecimals={false} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="進單" fill="#D97706" isAnimationActive={false} />
            <Bar dataKey="出餐" fill="#2F6B4F" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title="各時段平均出餐時間" note={`紅線＝目標 ${Math.round(targetSec / 60)} 分鐘`}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#ECE6D6" />
            <XAxis dataKey="time" tick={axis} />
            <YAxis tick={axis} unit="分" />
            <Tooltip formatter={(v) => `${v} 分鐘`} />
            <ReferenceLine y={+(targetSec / 60).toFixed(1)} stroke="#DC2626" strokeDasharray="4 3" />
            <Bar dataKey="平均出餐分鐘" name="平均出餐時間" fill="#2563EB" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </>
  );
}

export function UtilChart({ stations }: { stations: StationStat[] }) {
  const data = stations.map((s) => ({ name: `${s.index + 1}.${s.name}`, 使用率: Math.round(s.utilization * 100) }));
  return (
    <ChartCard title="各站機具使用率" note="紅線 85%：超過就容易排隊">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 5, right: 28, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="#ECE6D6" />
          <XAxis type="number" domain={[0, 100]} tick={axis} unit="%" />
          <YAxis type="category" dataKey="name" tick={axis} width={84} />
          <Tooltip formatter={(v) => `${v}%`} />
          <ReferenceLine x={85} stroke="#DC2626" strokeDasharray="4 3" />
          <Bar dataKey="使用率" fill="#3F7F5C" isAnimationActive={false} label={{ position: "right", fontSize: 11, formatter: (v: number) => `${v}%` }} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** 人員時間軸：作業（站別顏色）、走路（灰）、端餐送餐（橘）。 */
export function StaffTimeline({ result, t }: { result: SimResult; t: number }) {
  const c = result.config;
  const idx = staffIndex(result);
  const W = 640;
  const left = 84;
  const rowH = 20;
  const end = Math.max(result.endSec, 1);
  const x = (s: number) => left + ((W - left - 8) * Math.min(s, end)) / end;
  const H = 26 + c.staff.length * rowH;
  const ticks = Array.from({ length: Math.floor(end / 3600) + 1 }, (_, i) => i * 3600);
  return (
    <div className="card min-w-0 lg:col-span-2" data-pdf="">
      <h3 className="mb-1 text-sm font-bold text-forest-800">人員時間軸</h3>
      <div className="mb-2 flex flex-wrap gap-3 text-xs text-slate-500">
        <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm bg-forest-600" />作業（站別顏色）</span>
        <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm bg-amber-500" />端餐／送餐</span>
        <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm bg-slate-400" />走去支援／回崗位</span>
        <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm bg-cream-200" />閒置</span>
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full min-w-[520px]" role="img" aria-label="人員時間軸">
          {ticks.map((s) => (
            <g key={s}>
              <line x1={x(s)} x2={x(s)} y1={14} y2={H} stroke="#ECE6D6" />
              <text x={x(s)} y={10} fontSize="9" textAnchor="middle" fill="#64748B">
                {simClock(c.openTime, s)}
              </text>
            </g>
          ))}
          {c.staff.map((p, i) => {
            const y = 18 + i * rowH;
            return (
              <g key={p.id}>
                <text x={4} y={y + 12} fontSize="10" fill="#334155">
                  {p.id} {p.name.slice(0, 4)}
                </text>
                <rect x={left} y={y + 2} width={Math.max(0, x(t) - left)} height={rowH - 6} fill="#ECE6D6" rx="2" />
                {idx.works.get(p.id)!.filter((w) => w.start < t).map((w, k) => (
                  <rect key={`w${k}`} x={x(w.start)} y={y + 2} width={Math.max(0.6, x(Math.min(w.end, t)) - x(w.start))} height={rowH - 6} fill={stationColor(w.stationIndex)} />
                ))}
                {idx.moves.get(p.id)!.filter((m) => m.start < t).map((m, k) => (
                  <rect key={`m${k}`} x={x(m.start)} y={y + 2} width={Math.max(0.6, x(Math.min(m.end, t)) - x(m.start))} height={rowH - 6} fill={m.purpose === "carry" || m.purpose === "serve" ? "#F59E0B" : "#94A3B8"} />
                ))}
              </g>
            );
          })}
          <line x1={x(t)} x2={x(t)} y1={14} y2={H} stroke="#1D4432" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
  );
}
