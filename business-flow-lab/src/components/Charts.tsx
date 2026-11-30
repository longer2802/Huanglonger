/**
 * 全天營運動態圖表：只畫到目前的虛擬時間 t，所以會跟著模擬持續長出來。
 */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ReactNode } from "react";
import { percentile, slotStats, stationStats, type Finance, type SeriesPoint } from "../engine/metrics";
import type { SimResult } from "../engine/types";
import { duration, int, money, simClock } from "../lib/time";

export const STATION_COLORS = ["#2F6B4F", "#D97706", "#2563EB", "#9333EA", "#DC2626", "#0D9488", "#CA8A04", "#64748B", "#DB2777", "#0EA5E9"];
const axis = { fontSize: 11, fill: "#64748B" };

function ChartCard({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="card min-w-0">
      <h3 className="mb-1 text-sm font-bold text-forest-800">{title}</h3>
      {note ? <div className="mb-1 text-xs text-slate-500">{note}</div> : null}
      <div className="h-56 w-full">{children}</div>
    </div>
  );
}

interface Props {
  result: SimResult;
  series: SeriesPoint[];
  financeSeries: (Finance & { t: number })[];
  t: number;
}

export default function Charts({ result, series, financeSeries, t }: Props) {
  const c = result.config;
  const clock = (x: number) => simClock(c.openTime, x);
  const pts = series.filter((p) => p.t <= t);
  const lineData = pts.map((p) => ({ time: clock(p.t), 累計接單: p.arrived, 累計出單: p.completed, 未完成: p.wip, ...Object.fromEntries(c.stations.map((s, j) => [`${j + 1}.${s.name}`, p.queues[j]])) }));
  let maxWip = 0;
  let maxWipAt = 0;
  for (const p of pts) if (p.wip > maxWip) {
    maxWip = p.wip;
    maxWipAt = p.t;
  }
  const slots = slotStats(result, t);
  const slotData = slots.map((s) => ({ time: s.label.split("～")[0], 進單: s.arrivals, 出單: s.completions, 平均出單分鐘: Number.isFinite(s.avgCycle) ? +(s.avgCycle / 60).toFixed(1) : null }));
  const stations = stationStats(result, t, series);
  const utilData = stations.map((s) => ({ name: `${s.index + 1}.${s.name}`, 利用率: Number.isFinite(s.utilization) ? Math.round(s.utilization * 100) : 0 }));
  const cycles = result.orders.filter((o) => o.finish !== null && o.finish <= t).map((o) => (o.finish as number) - o.arrival).sort((a, b) => a - b);
  const fin = financeSeries.filter((f) => f.t <= t).map((f) => ({ time: clock(f.t), 營業額: Math.round(f.revenue), 原物料成本: Math.round(f.material), 人事成本: Math.round(f.labor), 營運利益: Math.round(f.profit) }));
  const xInterval = Math.max(0, Math.floor(lineData.length / 6));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="圖表1｜累計接單與累計出單" note="兩條線之間的距離＝尚未完成的訂單">
        <ResponsiveContainer>
          <LineChart data={lineData} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#ECE6D6" />
            <XAxis dataKey="time" tick={axis} interval={xInterval} />
            <YAxis tick={axis} allowDecimals={false} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="stepAfter" dataKey="累計接單" stroke="#D97706" dot={false} strokeWidth={2} isAnimationActive={false} />
            <Line type="stepAfter" dataKey="累計出單" stroke="#2F6B4F" dot={false} strokeWidth={2} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title={`圖表2｜各時段進單與出單（每 ${c.slotMinutes} 分鐘）`}>
        <ResponsiveContainer>
          <BarChart data={slotData} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#ECE6D6" />
            <XAxis dataKey="time" tick={axis} />
            <YAxis tick={axis} allowDecimals={false} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="進單" fill="#D97706" isAnimationActive={false} />
            <Bar dataKey="出單" fill="#2F6B4F" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="圖表3｜全天積單變化（尚未完成訂單數）" note={maxWip ? `最大積單 ${maxWip} 單，發生在 ${clock(maxWipAt)}` : "目前沒有積單"}>
        <ResponsiveContainer>
          <AreaChart data={lineData} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#ECE6D6" />
            <XAxis dataKey="time" tick={axis} interval={xInterval} />
            <YAxis tick={axis} allowDecimals={false} />
            <Tooltip />
            <Area type="stepAfter" dataKey="未完成" stroke="#B45309" fill="#FDE68A" isAnimationActive={false} />
            {maxWip ? <ReferenceDot x={clock(maxWipAt)} y={maxWip} r={5} fill="#DC2626" stroke="#fff" label={{ value: `最大 ${maxWip}`, position: "top", fontSize: 11, fill: "#DC2626" }} /> : null}
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="圖表4｜各工作站積單量（等待中訂單）">
        <ResponsiveContainer>
          <LineChart data={lineData} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#ECE6D6" />
            <XAxis dataKey="time" tick={axis} interval={xInterval} />
            <YAxis tick={axis} allowDecimals={false} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {c.stations.map((s, j) => (
              <Line key={s.id} type="stepAfter" dataKey={`${j + 1}.${s.name}`} stroke={STATION_COLORS[j % STATION_COLORS.length]} dot={false} strokeWidth={1.8} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="圖表5｜工作站利用率" note="忙碌時間 ÷ 可用作業容量時間（同時處理數 × 經過時間）">
        <ResponsiveContainer>
          <BarChart data={utilData} layout="vertical" margin={{ top: 5, right: 24, left: 8, bottom: 0 }}>
            <CartesianGrid stroke="#ECE6D6" />
            <XAxis type="number" domain={[0, 100]} tick={axis} unit="%" />
            <YAxis type="category" dataKey="name" tick={axis} width={92} />
            <Tooltip formatter={(v) => `${v}%`} />
            <ReferenceLine x={85} stroke="#DC2626" strokeDasharray="4 3" />
            <Bar dataKey="利用率" fill="#3F7F5C" isAnimationActive={false} label={{ position: "right", fontSize: 11, formatter: (v: number) => `${v}%` }} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="圖表6｜平均出單時間變化" note={cycles.length ? `P50 ${duration(percentile(cycles, 50))}・P90 ${duration(percentile(cycles, 90))}・P95 ${duration(percentile(cycles, 95))}・目標 ${duration(c.targetSec)}` : "還沒有完成的訂單"}>
        <ResponsiveContainer>
          <BarChart data={slotData} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#ECE6D6" />
            <XAxis dataKey="time" tick={axis} />
            <YAxis tick={axis} unit="分" />
            <Tooltip formatter={(v) => `${v} 分鐘`} />
            <ReferenceLine y={+(c.targetSec / 60).toFixed(1)} stroke="#DC2626" strokeDasharray="4 3" label={{ value: "目標", fontSize: 10, fill: "#DC2626", position: "insideTopRight" }} />
            <Bar dataKey="平均出單分鐘" name="該時段完成訂單的平均出單時間" fill="#2563EB" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="圖表7｜全天營業額與成本（累計）" note={fin.length ? `目前營業額 ${money(fin[fin.length - 1].營業額)}・營運利益 ${money(fin[fin.length - 1].營運利益)}` : undefined}>
        <ResponsiveContainer>
          <LineChart data={fin} margin={{ top: 5, right: 10, left: 4, bottom: 0 }}>
            <CartesianGrid stroke="#ECE6D6" />
            <XAxis dataKey="time" tick={axis} interval={xInterval} />
            <YAxis tick={axis} tickFormatter={(v) => int(v)} />
            <Tooltip formatter={(v) => money(Number(v))} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <ReferenceLine y={0} stroke="#94A3B8" />
            <Line type="monotone" dataKey="營業額" stroke="#2F6B4F" dot={false} strokeWidth={2} isAnimationActive={false} />
            <Line type="monotone" dataKey="原物料成本" stroke="#D97706" dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="人事成本" stroke="#2563EB" dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="營運利益" stroke="#DC2626" dot={false} strokeWidth={2} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <StaffGantt result={result} t={t} />
    </div>
  );
}

/** 圖表8：人員工作時間軸（簡易甘特圖）。 */
function StaffGantt({ result, t }: { result: SimResult; t: number }) {
  const c = result.config;
  const W = 640;
  const left = 92;
  const rowH = 20;
  const end = Math.max(result.endSec, 1);
  const x = (s: number) => left + ((W - left - 8) * s) / end;
  const H = 26 + c.staff.length * rowH;
  const ticks = Array.from({ length: Math.floor(end / 3600) + 1 }, (_, i) => i * 3600);
  return (
    <div className="card min-w-0 lg:col-span-2">
      <h3 className="mb-1 text-sm font-bold text-forest-800">圖表8｜人員工作時間軸</h3>
      <div className="mb-2 flex flex-wrap gap-3 text-xs text-slate-500">
        <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm bg-forest-600" />忙碌（自己站）</span>
        <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm bg-amber-500" />機動支援</span>
        <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm bg-cream-200" />閒置</span>
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full min-w-[520px]" role="img" aria-label="人員工作時間軸">
          {ticks.map((s) => (
            <g key={s}>
              <line x1={x(s)} x2={x(s)} y1={14} y2={H} stroke="#ECE6D6" />
              <text x={x(s)} y={10} fontSize="9" textAnchor="middle" fill="#64748B">
                {simClock(c.openTime, s)}
              </text>
            </g>
          ))}
          {result.closeSec < end ? <line x1={x(result.closeSec)} x2={x(result.closeSec)} y1={14} y2={H} stroke="#DC2626" strokeDasharray="3 3" /> : null}
          {c.staff.map((p, i) => {
            const y = 18 + i * rowH;
            const home = c.stations.find((s) => s.id === p.homeStationId)?.name ?? "機動";
            return (
              <g key={p.id}>
                <text x={4} y={y + 12} fontSize="10" fill="#334155">
                  {p.id} {home.slice(0, 5)}
                </text>
                <rect x={left} y={y + 2} width={Math.max(0, x(Math.min(t, end)) - left)} height={rowH - 6} fill="#ECE6D6" rx="2" />
                {result.staffIntervals
                  .filter((iv) => iv.staffId === p.id && iv.start < t)
                  .map((iv, k) => (
                    <rect key={k} x={x(iv.start)} y={y + 2} width={Math.max(0.6, x(Math.min(iv.end, t)) - x(iv.start))} height={rowH - 6} fill={iv.support ? "#F59E0B" : "#2F6B4F"} />
                  ))}
              </g>
            );
          })}
          <line x1={x(Math.min(t, end))} x2={x(Math.min(t, end))} y1={14} y2={H} stroke="#1D4432" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
  );
}
