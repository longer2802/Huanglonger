import { Link } from "@tanstack/react-router";
import { AlertTriangle, BellRing, CheckCircle2, CircleDashed, Clock, HelpCircle, MinusCircle } from "lucide-react";
import { STATUS } from "@/lib/schedule";
import StatusPill from "@/components/StatusPill";
import { cn } from "@/lib/utils";

const ICONS = { Clock, BellRing, CircleDashed, AlertTriangle, CheckCircle2, HelpCircle, MinusCircle };
const NODE = {
  green: "bg-ok text-white",
  orange: "bg-warn text-foreground",
  red: "bg-danger text-white",
  grey: "bg-card text-idle ring-1 ring-border",
  purple: "bg-care text-white",
};

/** 次要操作：白色卡片、圖示方塊在上、文字在下（高度 ≥ 96px） */
export function ActionTile({ icon: Icon, children, sub, accent = "primary", className, ...rest }) {
  const tile = { primary: "bg-secondary text-primary", care: "bg-care-soft text-care-strong", gold: "bg-warn-soft text-warn-strong" }[accent];
  return (
    <button type="button" className={cn("flex min-h-[104px] flex-col items-start justify-between gap-3 rounded-2xl border border-border/80 bg-card p-4 text-left shadow-card transition hover:border-primary/40 disabled:opacity-45", className)} {...rest}>
      <span className={cn("flex h-11 w-11 items-center justify-center rounded-xl", tile)}><Icon className="h-[22px] w-[22px]" strokeWidth={1.9} aria-hidden="true" /></span>
      <span>
        <span className="block text-lg font-semibold leading-snug text-foreground">{children}</span>
        {sub && <span className="block text-sm text-muted-foreground">{sub}</span>}
      </span>
    </button>
  );
}

/** 今日用藥時間軸：左側時間、中間狀態節點與連線、右側內容 */
export function Timeline({ events, currentId, onSelect }) {
  return (
    <ol className="relative">
      {events.map((e, i) => {
        const s = STATUS[e.status] || STATUS.upcoming;
        const Icon = ICONS[s.icon];
        const cur = e.id === currentId;
        const last = i === events.length - 1;
        const body = (
          <>
            <span className={cn("tabular w-[4.25rem] shrink-0 pt-2.5 text-right text-xl font-bold", cur ? "text-primary" : "text-foreground")}>{e.time}</span>
            <span className="relative flex w-9 shrink-0 justify-center self-stretch">
              {!last && <span className="absolute bottom-[-0.5rem] top-10 w-px bg-border" aria-hidden="true" />}
              <span className={cn("relative mt-1.5 flex h-8 w-8 items-center justify-center rounded-full", NODE[s.tone], cur && "ring-4 ring-gold/35")}><Icon className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" /></span>
            </span>
            <span className={cn("mb-3 flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 transition", cur ? "border border-gold/50 bg-warn-soft/60" : "border border-transparent hover:bg-secondary/60")}>
              <span className="min-w-0">
                <span className="block truncate text-lg font-semibold text-foreground">{e.label}</span>
                <span className="block text-sm text-muted-foreground">{e.itemCount ?? e.items?.length ?? 0} 項藥物{cur && <span className="sr-only">，目前這一次</span>}</span>
              </span>
              <StatusPill status={e.status} className="shrink-0" />
            </span>
          </>
        );
        return (
          <li key={e.id}>
            {onSelect ? (
              <button type="button" onClick={() => onSelect(e.id)} aria-current={cur ? "true" : undefined} className="flex w-full items-start text-left">{body}</button>
            ) : (
              <Link to="/event/$id" params={{ id: e.id }} aria-current={cur ? "true" : undefined} className="flex items-start">{body}</Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** 深綠主視覺卡：下一次用藥 */
export function NextDoseHero({ time, label, tomorrow, status, countdown, meds, done, total, children }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <section className="relative overflow-hidden rounded-2xl bg-[#1D5446] p-5 text-[#F8F6F1] shadow-card dark:bg-[#173F35] dark:ring-1 dark:ring-white/10" aria-label="下一次用藥">
      <span className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-white/10" aria-hidden="true" />
      <span className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full border border-white/10" aria-hidden="true" />
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold tracking-[0.2em] text-gold">下一次用藥</p>
        {status && <StatusPill status={status} />}
      </div>
      {children || (
        <>
          <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
            <span className="tabular text-[52px] font-bold leading-none tracking-tight">{time}</span>
            <span className="pb-1.5 text-xl font-medium text-[#F8F6F1]/85">{label}{tomorrow ? "（明天）" : ""}</span>
          </div>
          {countdown && <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-base ring-1 ring-white/15"><Clock className="h-4 w-4" aria-hidden="true" />{countdown}</p>}
          {meds?.length > 0 && (
            <ul className="mt-4 divide-y divide-white/10 rounded-xl bg-white/[0.06] ring-1 ring-white/10">
              {meds.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3 text-lg">
                  <span className="flex min-w-0 items-center gap-3"><span className="h-2 w-2 shrink-0 rounded-full bg-gold" aria-hidden="true" /><span className="truncate font-medium">{m.name}</span></span>
                  <span className="shrink-0 text-base text-[#F8F6F1]/75">{m.dose}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {total > 0 && (
        <div className="mt-5">
          <div className="flex items-baseline justify-between text-base"><span className="text-[#F8F6F1]/80">今日進度</span><span className="tabular font-semibold">{done} / {total} 項・{pct}%</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total} aria-label="今日已確認的藥物">
            <div className="h-full rounded-full bg-gold transition-[width]" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
    </section>
  );
}
