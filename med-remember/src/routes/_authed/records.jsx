import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Download, Printer, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Page, { Card } from "@/components/Page";
import StatusPill from "@/components/StatusPill";
import { correctItem, getRecords } from "@/lib/server-fns";
import { summarize, toCsv } from "@/lib/report";
import { actionId, useFn } from "@/lib/hooks";
import { addDays, fmtDate, fmtTime, todayTaipei, dowOf } from "@/lib/time";
import { LOGTXT } from "@/lib/labels";

export const Route = createFileRoute("/_authed/records")({
  validateSearch: (s) => ({ as: typeof s.as === "string" ? s.as : undefined }),
  head: () => ({ meta: [{ title: "用藥紀錄｜藥記得" }] }),
  component: Records,
});

const RANGES = { day: ["今天", 0], week: ["近 7 天", 6], month: ["近 30 天", 29] };
const ITEM = { taken: "confirmed", pending: "waiting", uncertain: "uncertain", skipped: "skipped" };

function Records() {
  const { as } = Route.useSearch();
  const [range, setRange] = useState("week");
  const [view, setView] = useState("timeline");
  const to = todayTaipei();
  const from = addDays(to, -RANGES[range][1]);
  const q = useFn(getRecords, ["records"], { subjectId: as, from, to });
  const fix = useServerFn(correctItem);
  const qc = useQueryClient();
  const s = useMemo(() => (q.data ? summarize(q.data.events, from, to) : null), [q.data, from, to]);

  const download = () => {
    const blob = new Blob([toCsv(q.data.events, q.data.name)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `藥記得紀錄_${from}_${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const correct = async (it, status) => {
    const reason = prompt(`更正「${it.med_name}」為「${{ taken: "已服用", pending: "未確認", skipped: "未服用" }[status]}」，請輸入原因（例如：按錯了）`);
    if (!reason || reason.trim().length < 2) return;
    try { await fix({ data: { itemId: it.id, status, reason: reason.trim(), clientActionId: actionId() } }); toast.success("已更正，並保留修改紀錄"); qc.invalidateQueries(); } catch (e) { toast.error(e.message); }
  };

  return (
    <Page title="用藥紀錄" subtitle={q.data?.name ? `${q.data.name}的紀錄` : ""} actions={
      <div className="flex gap-2 print:hidden">
        <button type="button" onClick={download} disabled={!q.data} className="flex h-12 w-12 items-center justify-center rounded-2xl border-2" aria-label="匯出 CSV"><Download className="h-6 w-6" /></button>
        <button type="button" onClick={() => window.print()} className="flex h-12 w-12 items-center justify-center rounded-2xl border-2" aria-label="列印或另存 PDF"><Printer className="h-6 w-6" /></button>
      </div>
    }>
      <div className="mb-3 grid grid-cols-3 gap-2 print:hidden" role="tablist">
        {Object.entries(RANGES).map(([k, [l]]) => <button key={k} role="tab" aria-selected={range === k} onClick={() => setRange(k)} className={`min-h-[52px] rounded-2xl text-lg font-bold ${range === k ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{l}</button>)}
      </div>
      {s && (
        <Card className="mb-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div><p className="text-base text-muted-foreground">服藥確認率</p><p className="text-4xl font-black text-primary">{s.rate ?? "-"}{s.rate != null && "%"}</p></div>
            <div><p className="text-base text-muted-foreground">逾時未確認</p><p className="text-4xl font-black text-danger-strong">{s.overdue}</p></div>
            <div><p className="text-base text-muted-foreground">不確定</p><p className="text-4xl font-black text-care-strong">{s.uncertain}</p></div>
          </div>
          {s.worstTime && <p className="mt-3 text-lg">最常未確認的時間：<b>{s.worstTime.time}</b>（{s.worstTime.count} 次）</p>}
          <p className="mt-2 text-sm text-muted-foreground">「服藥確認率」是按下確認的比例，不等於實際服藥證明。回診時可提供醫師參考。</p>
          {range !== "day" && (
            <div className="mt-3 h-40" aria-label="每日服藥確認率圖表">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.days.map((d) => ({ name: d.date.slice(5), 確認率: d.rate ?? 0 }))} margin={{ left: -20, right: 4 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={range === "month" ? 4 : 0} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v) => `${v}%`} />
                  <Bar dataKey="確認率" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      )}
      {range === "month" && (
        <div className="mb-3 grid grid-cols-2 gap-2 print:hidden">
          {[["timeline", "時間軸"], ["calendar", "月曆"]].map(([k, l]) => <button key={k} onClick={() => setView(k)} className={`min-h-[48px] rounded-2xl text-lg font-bold ${view === k ? "bg-secondary ring-2 ring-primary" : "border-2"}`}>{l}</button>)}
        </div>
      )}
      {range === "month" && view === "calendar" && s ? (
        <Card>
          <div className="grid grid-cols-7 gap-1 text-center text-base">
            {"日一二三四五六".split("").map((d) => <div key={d} className="font-bold">{d}</div>)}
            {Array.from({ length: dowOf(from) }, (_, i) => <div key={`b${i}`} />)}
            {s.days.map((d) => (
              <div key={d.date} className={`rounded-xl p-1 ${d.rate == null ? "bg-muted" : d.rate === 100 ? "bg-ok-soft text-ok" : d.rate >= 50 ? "bg-warn-soft text-warn-strong" : "bg-danger-soft text-danger-strong"}`}>
                <div className="text-sm">{Number(d.date.slice(8))}</div><div className="text-sm font-bold">{d.rate == null ? "—" : `${d.rate}%`}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">綠：全部確認；橘：部分；紅：多數未確認；灰：沒有排程</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {q.isLoading && <p className="text-lg">載入中…</p>}
          {q.data?.events.slice().reverse().map((e) => (
            <Card key={e.id}>
              <div className="mb-2 flex items-center justify-between"><p className="text-lg font-bold">{fmtDate(e.date)} {e.time} {e.label}</p><StatusPill status={e.status} /></div>
              <ul className="space-y-2">
                {e.items.map((it) => (
                  <li key={it.id} className="flex flex-wrap items-center gap-2 text-lg">
                    <span className="flex-1">{it.med_name} {it.dose_text}{it.taken_at && <span className="text-base text-muted-foreground">（{fmtTime(it.taken_at)} {it.taken_by_name}）</span>}</span>
                    <StatusPill status={ITEM[it.status] || "waiting"} />
                    <span className="print:hidden">
                      {it.status === "taken" ? <button className="flex items-center gap-1 text-base text-muted-foreground underline" onClick={() => correct(it, "pending")}><Pencil className="h-4 w-4" />誤按更正</button>
                        : <button className="flex items-center gap-1 text-base text-muted-foreground underline" onClick={() => correct(it, "taken")}><Pencil className="h-4 w-4" />補記已服用</button>}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
          {q.data?.logs?.some((l) => l.action === "correct" || l.action === "prn_taken") && (
            <Card>
              <h2 className="mb-2 text-lg font-bold">更正與需要時用藥紀錄</h2>
              <ul className="space-y-1 text-base">{q.data.logs.filter((l) => l.action === "correct" || l.action === "prn_taken").map((l) => <li key={l.id}>{new Date(l.at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}・{l.actor_name}・{LOGTXT[l.action]}{l.before_status ? `（${l.before_status} → ${l.after_status}）` : ""}{l.note ? `：${l.note}` : ""}</li>)}</ul>
            </Card>
          )}
        </div>
      )}
    </Page>
  );
}
