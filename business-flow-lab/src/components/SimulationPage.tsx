/**
 * 步驟 4｜動態營運模擬。模擬在按下「開始模擬」時已完整算完；
 * 這裡把虛擬時鐘往前推，從紀錄讀出時間 t 每位人員的位置、每站的排隊，所以倍速不影響結果。
 */
import { ChevronsRight, FastForward, Pause, Play, RotateCcw, Square, StepForward } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { rectOf } from "../engine/layout";
import { stateAt, type SeriesPoint, type StaffStatus } from "../engine/metrics";
import { CHANNELS, CHANNEL_LABELS, type SimResult } from "../engine/types";
import { duration, int, simClock } from "../lib/time";
import { CumulativeChart, QueueChart, StaffTimeline } from "./Charts";
import FloorPlan from "./FloorPlan";
import { Section, Stat, stationColor } from "./ui";

export const SPEEDS = [1, 5, 10, 30, 60, 300, 600];
export const STAFF_COLORS: Record<StaffStatus, string> = { idle: "#94A3B8", working: "#2F6B4F", walking: "#2563EB", carrying: "#F59E0B" };
export const STAFF_LABELS: Record<StaffStatus, string> = { idle: "閒置", working: "作業中", walking: "走動中", carrying: "端餐／送餐" };

interface Props {
  result: SimResult;
  series: SeriesPoint[];
  autoPlay: boolean;
  onAutoPlayDone: () => void;
  onGoReport: () => void;
  t: number;
  setT: (t: number) => void;
}

export default function SimulationPage({ result, series, autoPlay, onAutoPlayDone, onGoReport, t, setT }: Props) {
  const c = result.config;
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(30);
  const [dashT, setDashT] = useState(t);
  const tRef = useRef(t);
  tRef.current = t;
  const end = result.endSec;

  useEffect(() => {
    if (autoPlay) {
      setPlaying(true);
      onAutoPlayDone();
    }
  }, [autoPlay, onAutoPlayDone]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const next = Math.min(end, tRef.current + dt * speed);
      setT(next);
      if (next >= end) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, end, setT]);

  useEffect(() => {
    if (!playing) {
      setDashT(t);
      return;
    }
    const id = window.setInterval(() => setDashT(tRef.current), 400);
    return () => window.clearInterval(id);
  }, [playing, t]);

  const eventTimes = useMemo(() => {
    const set = new Set<number>();
    for (const o of result.orders) {
      set.add(o.arrival);
      for (const j of o.route) {
        set.add(o.steps[j].start);
        set.add(o.steps[j].end);
      }
      if (o.finish !== null) set.add(o.finish);
    }
    return [...set].filter(Number.isFinite).sort((a, b) => a - b);
  }, [result]);
  const live = useMemo(() => stateAt(result, t), [result, t]);
  const dash = useMemo(() => stateAt(result, dashT), [result, dashT]);
  const firstItem = useMemo(() => c.stations.map((s) => c.layout.items.find((it) => it.stationId === s.id) ?? null), [c]);

  const done = t >= end;
  const started = t > 0;
  const finished = result.orders.filter((o) => o.finish !== null && o.finish <= dashT);
  const avgCycle = finished.length ? finished.reduce((n, o) => n + o.finish! - o.arrival, 0) / finished.length : NaN;

  return (
    <div className="space-y-4">
      <div className="card no-print sticky top-0 z-20 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {!started && !playing ? (
            <button className="btn-primary" onClick={() => setPlaying(true)}>
              <Play size={16} /> 開始
            </button>
          ) : playing ? (
            <button className="btn-primary" onClick={() => setPlaying(false)}>
              <Pause size={16} /> 暫停
            </button>
          ) : (
            <button className="btn-primary" disabled={done} onClick={() => setPlaying(true)}>
              <Play size={16} /> 繼續
            </button>
          )}
          <button className="btn-ghost" onClick={() => { setPlaying(false); setT(0); }}>
            <Square size={16} /> 停止
          </button>
          <button className="btn-ghost" onClick={() => { setT(0); setPlaying(true); }}>
            <RotateCcw size={16} /> 重新
          </button>
          <button className="btn-ghost" disabled={done} onClick={() => { setPlaying(false); setT(eventTimes.find((x) => x > t + 1e-6) ?? end); }}>
            <StepForward size={16} /> 單步
          </button>
          <button className="btn-ghost" disabled={done} onClick={() => { setPlaying(false); setT(end); }}>
            <FastForward size={16} /> 快速完成
          </button>
          <label className="ml-auto flex items-center gap-1.5 whitespace-nowrap text-sm text-slate-600">
            倍速
            <select className="field w-auto py-1" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="播放倍速">
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s}x
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex items-center gap-3">
          <span className="num w-16 shrink-0 text-sm font-bold text-forest-800">{simClock(c.openTime, t, true)}</span>
          <input type="range" min={0} max={end} step={1} value={t} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} className="h-2 w-full cursor-pointer accent-forest-600" aria-label="模擬時間軸" />
          <span className="num w-12 shrink-0 text-right text-xs text-slate-500">{simClock(c.openTime, end)}</span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="card">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-forest-800">
              {simClock(c.openTime, t, true)}
              {t > result.closeSec ? <span className="ml-2 text-amber-700">打烊後收尾中</span> : null}
            </div>
            <div className="num text-sm">
              碰撞 <b className="text-red-600">{live.collisionCount}</b>・擦身 <b className="text-amber-600">{live.nearMissCount}</b>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-cream-200 bg-cream-50">
            <FloorPlan layout={c.layout} stations={c.stations} label="即時營運平面圖" maxHeight="64vh">
              {({ fs }) => (
                <>
                  {/* 機具作業進度 */}
                  {live.stations.flatMap((s) =>
                    s.processing.map((p) => {
                      const it = c.layout.items.find((x) => x.id === p.itemId);
                      if (!it) return null;
                      const r = rectOf(it);
                      return <rect key={`pg${p.id}`} x={r.x1} y={r.y2 - fs * 0.35} width={(r.x2 - r.x1) * Math.min(1, p.progress)} height={fs * 0.35} fill="#2F6B4F" opacity="0.8" />;
                    }),
                  )}
                  {/* 各站排隊數 */}
                  {live.stations.map((s, j) => {
                    const it = firstItem[j];
                    if (!it || !s.waiting.length) return null;
                    const r = rectOf(it);
                    const alert = s.waiting.length >= c.stations[j].alertQueue;
                    return (
                      <g key={`q${j}`}>
                        <rect x={r.x2 - fs * 2.6} y={r.y1 - fs * 0.6} width={fs * 3.2} height={fs * 1.3} rx={fs * 0.65} fill={alert ? "#DC2626" : "#F59E0B"} />
                        <text x={r.x2 - fs} y={r.y1 + fs * 0.35} textAnchor="middle" fontSize={fs * 0.85} fontWeight="800" fill="#fff" className="num">
                          等{s.waiting.length}
                        </text>
                      </g>
                    );
                  })}
                  {/* 碰撞 */}
                  {live.collisions.map((x, k) => (
                    <circle key={`c${k}`} cx={x.at.x} cy={x.at.y} r={c.body.shoulderCm * 0.9} fill="none" stroke={x.kind === "collision" ? "#DC2626" : "#F59E0B"} strokeWidth={fs / 4} />
                  ))}
                  {/* 人員 */}
                  {live.staff.map((p) => (
                    <g key={p.id}>
                      <ellipse cx={p.p.x} cy={p.p.y} rx={c.body.shoulderCm / 2} ry={c.body.shoulderCm / 2} fill={STAFF_COLORS[p.status]} stroke="#fff" strokeWidth={fs / 8} />
                      {p.status === "carrying" ? <circle cx={p.p.x + c.body.shoulderCm * 0.45} cy={p.p.y - c.body.shoulderCm * 0.45} r={fs * 0.4} fill="#fff" stroke="#B45309" strokeWidth={fs / 10} /> : null}
                      <text x={p.p.x} y={p.p.y + fs * 0.32} textAnchor="middle" fontSize={fs * 0.85} fontWeight="800" fill="#fff">
                        {p.id.replace(/^P0?/, "")}
                      </text>
                    </g>
                  ))}
                </>
              )}
            </FloorPlan>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
            {(Object.keys(STAFF_COLORS) as StaffStatus[]).map((k) => (
              <span key={k} className="flex items-center gap-1">
                <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: STAFF_COLORS[k] }} />
                {STAFF_LABELS[k]}
              </span>
            ))}
            <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full border-2 border-red-600" />碰撞</span>
            <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full border-2 border-amber-500" />擦身</span>
          </div>
          {done ? (
            <div className="mt-3 rounded-xl bg-forest-50 p-3 text-center text-sm text-forest-800">
              全天模擬完成。
              <button className="btn-primary ml-2 py-1" onClick={onGoReport}>
                看營運分析 <ChevronsRight size={16} />
              </button>
            </div>
          ) : null}
        </div>

        <div className="space-y-4">
          <Section title="訂單">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
              <Stat label="已接單" value={int(dash.arrived)} />
              <Stat label="已交給客人" value={int(dash.completed)} tone="good" />
              <Stat label="還沒交" value={int(dash.wip)} tone={dash.wip > 20 ? "bad" : dash.wip > 8 ? "warn" : "default"} />
              <Stat label="排隊中" value={int(dash.waiting)} tone={dash.waiting > 10 ? "warn" : "default"} />
              <Stat label="製作中" value={int(dash.processing)} />
              <Stat label="平均出餐" value={Number.isFinite(avgCycle) ? duration(avgCycle) : "—"} tone={avgCycle > c.targetSec ? "bad" : "default"} sub={`目標 ${duration(c.targetSec)}`} />
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              {CHANNELS.map((ch) => {
                const os = result.orders.filter((o) => o.channel === ch && o.arrival <= dashT);
                return (
                  <span key={ch} className="chip bg-cream-100 text-slate-600">
                    {CHANNEL_LABELS[ch]} {os.filter((o) => o.finish !== null && o.finish <= dashT).length}/{os.length}
                  </span>
                );
              })}
            </div>
          </Section>
          <Section title="工作站">
            <ul className="space-y-1.5 text-sm">
              {c.stations.map((s, j) => {
                const st = dash.stations[j];
                const alert = st.waiting.length >= s.alertQueue;
                return (
                  <li key={s.id} className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: stationColor(j) }}>
                      {j + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    <span className="num text-xs text-slate-500">做 {st.processing.length}</span>
                    <span className={`num w-14 text-right text-xs font-semibold ${alert ? "text-red-600" : st.waiting.length ? "text-amber-600" : "text-slate-400"}`}>等 {st.waiting.length}</span>
                    <span className="num w-14 text-right text-xs text-slate-500">完成 {st.doneCount}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
          <Section title="人員">
            <ul className="grid grid-cols-2 gap-1.5 text-xs">
              {live.staff.map((p) => {
                const name = c.staff.find((x) => x.id === p.id)?.name ?? "";
                return (
                  <li key={p.id} className="flex items-center gap-1.5">
                    <i className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STAFF_COLORS[p.status] }} />
                    <span className="num font-semibold">{p.id}</span>
                    <span className="min-w-0 truncate text-slate-500">
                      {name}・{p.status === "working" && p.stationIndex !== null ? c.stations[p.stationIndex].name : STAFF_LABELS[p.status]}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CumulativeChart result={result} series={series} t={dashT} />
        <QueueChart result={result} series={series} t={dashT} />
        <StaffTimeline result={result} t={dashT} />
      </div>
    </div>
  );
}
