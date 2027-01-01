import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, AlertTriangle } from "lucide-react";
import type { Me } from "../App";
import { api } from "../api";
import { Page, Spinner, ErrorBox, FLAG, md, wd, thisMonth, shiftMonth, span } from "../ui";

type Day = {
  date: string; in: string | null; out: string | null; out_next_day: boolean; in_flag: string | null; out_flag: string | null;
  worked_min: number; working: boolean; missing: "in" | "out" | null; anomalies: string[]; checked: boolean;
};
type D = {
  month: string; days: Day[]; total: { days: number; worked_min: number; anomalies: number };
  leaves: { start_date: string; end_date: string; start_time: string | null; end_time: string | null; type_name: string }[];
};
/** 分鐘 → 「4 時 21 分」 */
const hm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;

function Punch({ label, time, flag, missing }: { label: string; time: string | null; flag: string | null; missing: boolean }) {
  const f = flag && flag !== "ok" ? FLAG[flag] : null;
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-[var(--mute)]">{label}</div>
      {time ? (
        <div className="flex flex-wrap items-center gap-1 font-semibold tabular-nums">{time}{f && <span className={`chip px-1.5 text-[10px] ${f.cls}`}>{f.text}</span>}</div>
      ) : <div className={`font-semibold ${missing ? "text-red-600" : "text-[var(--mute)]"}`}>{missing ? "缺卡" : "—"}</div>}
    </div>
  );
}

export default function Records({ me }: { me: Me }) {
  const [month, setMonth] = useState(thisMonth(me.today));
  const [d, setD] = useState<D | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    setD(null);
    setErr("");
    api<D>("myAttendance", { month }).then(setD).catch((e) => setErr(e.message));
  }, [month]);
  const late = d?.days.filter((r) => r.in_flag === "late").length ?? 0;
  const early = d?.days.filter((r) => r.out_flag === "early").length ?? 0;
  const stats: [string, string, string][] = d ? [
    [String(d.total.days), "出勤天數", ""],
    [String(late), "遲到", late ? "text-orange-600" : ""],
    [String(early), "早退", early ? "text-orange-600" : ""],
    [hm(d.total.worked_min), "總時數", "text-[var(--brand)]"],
  ] : [];
  return (
    <Page title="我的紀錄">
      <div className="flex items-center justify-between">
        <button className="btn-ghost h-11 w-11 p-0" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="上個月"><ChevronLeft /></button>
        <div className="text-lg font-bold">{month.replace("-", " 年 ")} 月</div>
        <button className="btn-ghost h-11 w-11 p-0" disabled={month >= thisMonth(me.today)} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="下個月"><ChevronRight /></button>
      </div>
      {err && <ErrorBox text={err} />}
      {!d ? !err && <Spinner /> : (
        <>
          <div className="grid grid-cols-4 gap-2 text-center">
            {stats.map(([v, t, cls]) => (
              <div key={t} className="card px-1 py-3"><div className={`text-xl font-bold tabular-nums ${cls}`}>{v}</div><div className="text-xs text-[var(--mute)]">{t}</div></div>
            ))}
          </div>
          {d.total.anomalies > 0 && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <span>這個月有 {d.total.anomalies} 天打卡異常，店長會幫你補登或修正。有疑問請直接跟店長說。</span>
            </div>
          )}
          {d.leaves.length > 0 && (
            <div className="card space-y-1">
              <div className="font-bold">本月核准的假</div>
              {d.leaves.map((l, i) => <div key={i} className="text-sm">{l.type_name}：{span(l)}</div>)}
            </div>
          )}
          <div className="card divide-y divide-[var(--line)] p-0">
            {d.days.length === 0 && <div className="p-4 text-center text-[var(--mute)]">這個月沒有打卡紀錄</div>}
            {d.days.map((r) => {
              const bad = r.anomalies.length > 0 && !r.checked;
              return (
                <div key={r.date} className={`px-4 py-3 ${bad ? "bg-red-50/60" : ""}`}>
                  <div className="grid grid-cols-[3.2rem_1fr_1fr_3.6rem] items-center gap-2">
                    <div className="leading-tight">
                      <div className="whitespace-nowrap font-bold tabular-nums">{md(r.date)}</div>
                      <div className="text-xs text-[var(--mute)]">週{wd(r.date)}</div>
                    </div>
                    <Punch label="上班" time={r.in} flag={r.in_flag} missing={r.missing === "in"} />
                    {r.working ? <div><div className="text-[11px] text-[var(--mute)]">下班</div><div className="font-semibold text-[var(--brand)]">上班中</div></div>
                      : <Punch label="下班" time={r.out ? r.out + (r.out_next_day ? "⁺¹" : "") : null} flag={r.out_flag} missing={r.missing === "out"} />}
                    <div className="text-right">
                      <div className="text-[11px] text-[var(--mute)]">時數</div>
                      <div className="font-semibold tabular-nums">{r.worked_min ? hm(r.worked_min) : "—"}</div>
                    </div>
                  </div>
                  {bad && (
                    <div className="mt-2 flex items-start gap-1.5 text-xs text-red-700">
                      <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                      <span><b>異常</b>・{r.anomalies.join("；")}・等店長補登或修正</span>
                    </div>
                  )}
                  {r.anomalies.length > 0 && r.checked && <div className="mt-1.5 text-xs text-emerald-700">✓ 店長已確認</div>}
                </div>
              );
            })}
          </div>
          <p className="text-center text-xs text-[var(--mute)]">時數＝下班卡 − 上班卡（不扣休息時間）。缺卡的那天不算時數。</p>
        </>
      )}
    </Page>
  );
}
