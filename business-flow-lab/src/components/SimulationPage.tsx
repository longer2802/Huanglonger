/**
 * 02 動態營運模擬。模擬已在按下「開始模擬」時完整算完；
 * 這一頁只是把虛擬時鐘 t 往前推，畫面從紀錄讀出時間 t 的狀態，所以播放速度不會影響結果。
 */
import { ChevronsRight, FastForward, Pause, Play, RotateCcw, Square, StepForward } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { financeAt, staffStats, stateAt, stationStats, type Finance, type SeriesPoint } from "../engine/metrics";
import type { SimResult } from "../engine/types";
import { duration, int, money, pct, simClock } from "../lib/time";
import Charts from "./Charts";
import FlowRing, { STATUS_COLORS, STATUS_LABELS, stationStatus } from "./FlowRing";
import { Section, Stat, StationIcon } from "./ui";

export const SPEEDS = [1, 5, 10, 30, 60, 300, 600];

const EVENT_LABELS: Record<string, string> = {
  arrival: "新訂單進來",
  queue: "進入排隊",
  start: "開始作業",
  "complete-step": "完成此站",
  block: "下一站滿了，原地等待",
  unblock: "解除阻塞",
  move: "移往下一站",
  "order-complete": "出單完成",
  close: "打烊",
  end: "模擬結束",
};

interface Props {
  result: SimResult;
  series: SeriesPoint[];
  financeSeries: (Finance & { t: number })[];
  autoPlay: boolean;
  onAutoPlayDone: () => void;
  onGoReport: () => void;
  t: number;
  setT: (t: number) => void;
}

export default function SimulationPage({ result, series, financeSeries, autoPlay, onAutoPlayDone, onGoReport, t, setT }: Props) {
  const c = result.config;
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(60);
  const [selected, setSelected] = useState<number | null>(null);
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

  // 虛擬時鐘：每一個畫面影格把 t 往前推「真實經過秒數 × 倍速」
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

  // 儀表板與圖表每 250ms 更新一次，避免手機卡頓
  useEffect(() => {
    if (!playing) {
      setDashT(t);
      return;
    }
    const id = window.setInterval(() => setDashT(tRef.current), 250);
    return () => window.clearInterval(id);
  }, [playing, t]);

  const eventTimes = useMemo(() => Array.from(new Set(result.events.map((e) => e.t))).sort((a, b) => a - b), [result]);
  const live = useMemo(() => stateAt(result, t), [result, t]);
  const stations = useMemo(() => stationStats(result, dashT, series), [result, dashT, series]);
  const staff = useMemo(() => staffStats(result, dashT), [result, dashT]);
  const fin = useMemo(() => financeAt(result, dashT), [result, dashT]);
  const recent = useMemo(() => {
    const out = [];
    for (let i = result.events.length - 1; i >= 0 && out.length < 8; i--) {
      const e = result.events[i];
      if (e.t <= t && EVENT_LABELS[e.type]) out.push(e);
    }
    return out;
  }, [result, t]);

  const done = t >= end;
  const started = t > 0;
  const step = () => {
    setPlaying(false);
    const next = eventTimes.find((x) => x > t + 1e-9);
    setT(next ?? end);
  };
  const cycles = result.orders.filter((o) => o.finish !== null && o.finish <= dashT).map((o) => (o.finish as number) - o.arrival);
  const avgCycle = cycles.length ? cycles.reduce((a, b) => a + b, 0) / cycles.length : NaN;
  const busyNow = live.busyStaff.size;
  const sel = selected !== null ? selected : null;

  return (
    <div className="space-y-4">
      {/* 控制列 */}
      <div className="card no-print sticky top-[env(safe-area-inset-top)] z-20 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {!started && !playing ? (
            <button className="btn btn-primary" onClick={() => setPlaying(true)}>
              <Play size={16} /> 開始
            </button>
          ) : playing ? (
            <button className="btn btn-primary" onClick={() => setPlaying(false)}>
              <Pause size={16} /> 暫停
            </button>
          ) : (
            <button className="btn btn-primary" disabled={done} onClick={() => setPlaying(true)}>
              <Play size={16} /> 繼續
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => { setPlaying(false); setT(0); }} title="停止並回到開店時間">
            <Square size={16} /> 停止
          </button>
          <button className="btn btn-ghost" onClick={() => { setT(0); setPlaying(true); }}>
            <RotateCcw size={16} /> 重新
          </button>
          <button className="btn btn-ghost" disabled={done} onClick={step} title="跳到下一個事件發生的時間">
            <StepForward size={16} /> 單步
          </button>
          <button className="btn btn-ghost" disabled={done} onClick={() => { setPlaying(false); setT(end); }}>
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
          <input
            type="range"
            min={0}
            max={end}
            step={1}
            value={t}
            onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }}
            className="h-2 w-full cursor-pointer accent-forest-600"
            aria-label="模擬時間軸"
          />
          <span className="num w-16 shrink-0 text-right text-xs text-slate-500">{simClock(c.openTime, end)}</span>
        </div>
        <div className="text-[11px] text-slate-400">
          {speed}x：真實 1 秒＝虛擬 {duration(speed)}。拖曳時間軸可回放任何時間點（從模擬紀錄重建，不會重新計算）。
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* 環形流程圖 */}
        <div className="card">
          <FlowRing config={c} live={live} closeSec={result.closeSec} endSec={end} selected={sel} onSelect={setSelected} />
          <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
            {(Object.keys(STATUS_COLORS) as (keyof typeof STATUS_COLORS)[]).map((k) => (
              <span key={k} className="flex items-center gap-1">
                <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLORS[k] }} />
                {STATUS_LABELS[k]}
              </span>
            ))}
          </div>
          {done ? (
            <div className="mt-3 rounded-xl bg-forest-50 p-3 text-center text-sm text-forest-800">
              全天模擬完成。
              <button className="btn btn-primary ml-2 py-1" onClick={onGoReport}>
                看全天報表 <ChevronsRight size={16} />
              </button>
            </div>
          ) : null}
        </div>

        {/* 工作站詳細 / 事件紀錄 */}
        <div className="space-y-4">
          {sel !== null && c.stations[sel] ? (
            <StationDetail result={result} j={sel} live={live} stat={stations[sel]} onClose={() => setSelected(null)} />
          ) : (
            <div className="card text-sm text-slate-500">點環上的任一工作站，可看這一站的處理中訂單、排隊、人員與利用率。</div>
          )}
          <div className="card">
            <h3 className="mb-2 text-sm font-bold text-forest-800">最近發生的事件</h3>
            <ul className="space-y-1 text-xs">
              {recent.length === 0 ? <li className="text-slate-400">尚未開始</li> : null}
              {recent.map((e, i) => (
                <li key={i} className="flex gap-2">
                  <span className="num w-14 shrink-0 text-slate-400">{simClock(c.openTime, e.t, true)}</span>
                  <span className="min-w-0 truncate">
                    {e.orderId ? <b className="num">{e.orderId} </b> : null}
                    {EVENT_LABELS[e.type]}
                    {e.station !== undefined && c.stations[e.station] ? `（${e.station + 1}. ${c.stations[e.station].name}）` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* 即時儀表板 */}
      <Section title="即時營運儀表板">
        <h3 className="mb-2 text-xs font-bold text-slate-500">訂單</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          <Stat label="已進單" value={int(live.arrived)} />
          <Stat label="已完成" value={int(live.completed)} tone="good" />
          <Stat label="未完成" value={int(live.wip)} tone={live.wip > 20 ? "bad" : live.wip > 5 ? "warn" : "default"} />
          <Stat label="處理中" value={int(live.processing)} />
          <Stat label="排隊中" value={int(live.waiting)} tone={live.waiting > 10 ? "warn" : "default"} />
          <Stat label="阻塞中" value={int(live.blocked)} tone={live.blocked ? "bad" : "default"} />
          <Stat label="移動中" value={int(live.moving)} />
          <Stat label="平均出單時間" value={Number.isFinite(avgCycle) ? duration(avgCycle) : "—"} tone={avgCycle > c.targetSec ? "bad" : "default"} sub={`目標 ${duration(c.targetSec)}`} />
        </div>

        <h3 className="mb-2 mt-4 text-xs font-bold text-slate-500">人員</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="總人數" value={`${c.totalStaff} 人`} />
          <Stat label="正在工作" value={`${busyNow} 人`} />
          <Stat label="閒置" value={`${c.staff.length - busyNow} 人`} />
          <Stat label="機動支援中" value={`${[...live.busyStaff.keys()].filter((id) => c.staff.find((s) => s.id === id)?.homeStationId !== c.stations[live.busyStaff.get(id) as number]?.id).length} 人`} />
        </div>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[420px] text-xs">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="py-1">人員</th>
                <th>崗位</th>
                <th>目前</th>
                <th className="text-right">忙碌</th>
                <th className="text-right">支援</th>
                <th className="text-right">利用率</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => {
                const at = live.busyStaff.get(s.id);
                return (
                  <tr key={s.id} className="border-t border-cream-200">
                    <td className="num py-1 font-semibold">{s.id} {s.name}</td>
                    <td>{s.home}</td>
                    <td>{at !== undefined ? <span className="text-forest-700">{c.stations[at]?.name}</span> : <span className="text-slate-400">閒置</span>}</td>
                    <td className="num text-right">{duration(s.busySec)}</td>
                    <td className="num text-right">{s.supportSec ? duration(s.supportSec) : "—"}</td>
                    <td className="num text-right">{pct(s.utilization)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <h3 className="mb-2 mt-4 text-xs font-bold text-slate-500">工作站</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-xs">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="py-1">工作站</th>
                <th>狀態</th>
                <th className="text-right">已完成</th>
                <th className="text-right">排隊</th>
                <th className="text-right">平均等待</th>
                <th className="text-right">最大排隊</th>
                <th className="text-right">利用率</th>
              </tr>
            </thead>
            <tbody>
              {stations.map((s) => {
                const st = stationStatus(c, live, s.index);
                return (
                  <tr key={s.index} className="cursor-pointer border-t border-cream-200 hover:bg-cream-50" onClick={() => setSelected(s.index)}>
                    <td className="py-1 font-semibold">{s.index + 1}. {s.name}</td>
                    <td>
                      <span className="inline-flex items-center gap-1">
                        <i className="inline-block h-2 w-2 rounded-full" style={{ background: STATUS_COLORS[st] }} />
                        {STATUS_LABELS[st]}
                      </span>
                    </td>
                    <td className="num text-right">{int(s.processed)}</td>
                    <td className="num text-right">{live.stations[s.index].waiting.length}</td>
                    <td className="num text-right">{Number.isFinite(s.avgWait) ? duration(s.avgWait) : "—"}</td>
                    <td className="num text-right">{s.maxQueue}</td>
                    <td className={`num text-right ${s.utilization >= 0.85 ? "font-bold text-red-600" : ""}`}>{pct(s.utilization)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <h3 className="mb-2 mt-4 text-xs font-bold text-slate-500">財務（累計到 {simClock(c.openTime, dashT)}）</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="接單金額" value={money(fin.orderValue)} />
          <Stat label="營業額（已出單）" value={money(fin.revenue)} tone="good" />
          <Stat label="原物料成本" value={money(fin.material)} />
          <Stat label="人事成本" value={money(fin.labor)} />
          <Stat label="固定成本" value={money(fin.fixed)} />
          <Stat label="營運利益" value={money(fin.profit)} tone={fin.profit >= 0 ? "good" : "bad"} sub={Number.isFinite(fin.profitPerOrder) ? `每單 ${money(fin.profitPerOrder)}` : undefined} />
        </div>
      </Section>

      <Charts result={result} series={series} financeSeries={financeSeries} t={dashT} />
    </div>
  );
}

function StationDetail({ result, j, live, stat, onClose }: { result: SimResult; j: number; live: ReturnType<typeof stateAt>; stat: ReturnType<typeof stationStats>[number]; onClose: () => void }) {
  const c = result.config;
  const st = c.stations[j];
  const s = live.stations[j];
  const status = stationStatus(c, live, j);
  return (
    <div className="card">
      <div className="mb-2 flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-bold text-forest-800">
          <StationIcon name={st.icon} size={18} color={STATUS_COLORS[status]} />
          {j + 1}. {st.name}
        </h3>
        <button className="btn btn-ghost px-2 py-0.5 text-xs" onClick={onClose}>關閉</button>
      </div>
      <p className="mb-2 text-xs text-slate-500">{st.task || "—"}・標準 {duration(st.stdSec)}・設備 {st.equipment}・每單需 {st.staffPerOrder} 人</p>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="狀態" value={<span style={{ color: STATUS_COLORS[status] }} className="text-sm">{STATUS_LABELS[status]}</span>} />
        <Stat label="利用率" value={pct(stat.utilization)} tone={stat.utilization >= 0.85 ? "bad" : "default"} />
        <Stat label="理論產能" value={`${Math.floor(stat.theoreticalPerHour)}/時`} />
        <Stat label="已完成" value={int(stat.processed)} />
        <Stat label="平均等待" value={Number.isFinite(stat.avgWait) ? duration(stat.avgWait) : "—"} />
        <Stat label="最大排隊" value={`${stat.maxQueue} 單`} sub={stat.maxQueue ? `於 ${simClock(c.openTime, stat.maxQueueAt)}` : undefined} />
      </div>
      <div className="mt-3 space-y-1 text-xs">
        <div>
          <b>處理中：</b>
          {s.processing.length ? s.processing.map((p) => `${p.id}（剩 ${duration(p.remaining)}，${p.staffIds.join("、")}）`).join("；") : "無"}
        </div>
        <div className="break-all">
          <b>排隊 {s.waiting.length} 單：</b>
          {s.waiting.slice(0, 20).join("、") || "無"}
          {s.waiting.length > 20 ? "…" : ""}
        </div>
        {s.blocked.length ? (
          <div className="text-red-600">
            <b>做完但下一站已滿：</b>
            {s.blocked.join("、")}
          </div>
        ) : null}
      </div>
    </div>
  );
}
