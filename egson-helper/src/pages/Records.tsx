import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Me } from "../App";
import { api } from "../api";
import { Page, Spinner, ErrorBox, FLAG, md, wd, thisMonth, shiftMonth, span } from "../ui";

type R = { kind: string; time: string; work_date: string; flag: string; note: string };
type D = { month: string; records: R[]; leaves: { start_date: string; end_date: string; start_time: string | null; end_time: string | null; type_name: string }[] };

export default function Records({ me }: { me: Me }) {
  const [month, setMonth] = useState(thisMonth(me.today));
  const [d, setD] = useState<D | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    setD(null);
    setErr("");
    api<D>("myAttendance", { month }).then(setD).catch((e) => setErr(e.message));
  }, [month]);
  const days = d ? [...new Set(d.records.map((r) => r.work_date))].sort().reverse() : [];
  const late = d?.records.filter((r) => r.flag === "late").length ?? 0;
  const early = d?.records.filter((r) => r.flag === "early").length ?? 0;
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
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="card p-3"><div className="text-2xl font-bold">{days.length}</div><div className="text-xs text-[var(--mute)]">出勤天數</div></div>
            <div className="card p-3"><div className="text-2xl font-bold text-orange-600">{late}</div><div className="text-xs text-[var(--mute)]">遲到</div></div>
            <div className="card p-3"><div className="text-2xl font-bold text-orange-600">{early}</div><div className="text-xs text-[var(--mute)]">早退</div></div>
          </div>
          {d.leaves.length > 0 && (
            <div className="card space-y-1">
              <div className="font-bold">本月核准的假</div>
              {d.leaves.map((l, i) => <div key={i} className="text-sm">{l.type_name}：{span(l)}</div>)}
            </div>
          )}
          <div className="card divide-y divide-[var(--line)] p-0">
            {days.length === 0 && <div className="p-4 text-center text-[var(--mute)]">這個月沒有打卡紀錄</div>}
            {days.map((day) => {
              const rs = d.records.filter((r) => r.work_date === day);
              return (
                <div key={day} className="flex items-center gap-3 px-4 py-3">
                  <div className="w-16 font-semibold">{md(day)}（{wd(day)}）</div>
                  <div className="flex flex-1 flex-wrap gap-x-4 gap-y-1">
                    {rs.map((r, i) => (
                      <span key={i} className="flex items-center gap-1 tabular-nums">
                        <span className="text-xs text-[var(--mute)]">{r.kind === "in" ? "上" : "下"}</span>{r.time}
                        {r.flag !== "ok" && <span className={`chip ${FLAG[r.flag]?.cls}`}>{FLAG[r.flag]?.text}</span>}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Page>
  );
}
