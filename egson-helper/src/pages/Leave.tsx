import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Me } from "../App";
import { api, ApiError } from "../api";
import { Page, ErrorBox, Spinner, LEAVE_STATUS, span, md, wd, useToast, shiftMonth } from "../ui";

type L = { id: string; type_name: string; start_date: string; end_date: string; start_time: string | null; end_time: string | null; reason: string; urgent: boolean; status: string; reviewer_name: string | null; review_note: string };
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

type Cal = { month: string; today: string; days: { date: string; closed: string | null; items: { name: string; time: string | null; status: string; mine: boolean }[] }[] };

/** 請假行事曆：大家都看得到當月每天誰請假（不顯示假別和原因） */
function LeaveCalendar({ me, onPick, version }: { me: Me; onPick: (d: string) => void; version: number }) {
  const [month, setMonth] = useState(me.today.slice(0, 7));
  const [cal, setCal] = useState<Cal | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => { setCal(null); setErr(""); api<Cal>("leaveCalendar", { month }).then(setCal).catch((e) => setErr(e.message)); }, [month, version]);
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const lead = new Date(first + "T00:00:00Z").getUTCDay();
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const itemsOf = (d: string) => cal?.days.find((x) => x.date === d)?.items ?? [];
  const selItems = sel ? itemsOf(sel) : [];
  const closedOf = (d: string) => cal?.days.find((x) => x.date === d)?.closed ?? null;
  const selClosed = sel ? closedOf(sel) : null;
  const minDate = addDays(me.today, me.notice);
  return (
    <div className="card space-y-2 p-3">
      <div className="flex items-center">
        <h2 className="flex-1 font-bold">請假行事曆</h2>
        <button className="btn-ghost h-9 min-h-9 w-9 p-0" onClick={() => { setMonth(shiftMonth(month, -1)); setSel(null); }} aria-label="上個月"><ChevronLeft size={18} /></button>
        <span className="w-20 text-center text-sm font-semibold">{y}/{m}</span>
        <button className="btn-ghost h-9 min-h-9 w-9 p-0" onClick={() => { setMonth(shiftMonth(month, 1)); setSel(null); }} aria-label="下個月"><ChevronRight size={18} /></button>
      </div>
      {err ? <ErrorBox text={err} /> : !cal ? <Spinner /> : (
        <>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
            {"日一二三四五六".split("").map((w) => <div key={w} className="py-1 font-semibold text-[var(--mute)]">{w}</div>)}
            {cells.map((d, i) => {
              if (!d) return <div key={"x" + i} />;
              const it = itemsOf(d);
              const closed = closedOf(d);
              const active = sel === d;
              return (
                <button key={d} onClick={() => setSel(active ? null : d)} aria-label={`${md(d)} ${closed ? "公休" : it.length ? `${it.length} 人請假` : "沒有人請假"}`}
                  className={`min-h-[58px] rounded-lg border px-0.5 py-1 text-left align-top ${active ? "border-[var(--brand)] ring-1 ring-[var(--brand)]" : "border-[var(--line)]"} ${closed ? "bg-gray-200" : d === me.today ? "bg-[var(--brand)]/5" : "bg-white"} ${d < me.today ? "opacity-50" : ""}`}>
                  <div className={`text-center text-xs font-semibold ${d === me.today ? "text-[var(--brand)]" : ""}`}>{Number(d.slice(8))}</div>
                  {closed && <div className="mt-0.5 rounded bg-gray-500 px-0.5 text-center text-[10px] font-semibold leading-4 text-white">公休</div>}
                  {it.slice(0, closed ? 1 : 2).map((x, k) => (
                    <div key={k} className={`mt-0.5 truncate rounded px-0.5 text-[10px] leading-4 ${x.status === "pending" ? "bg-yellow-100 text-yellow-800" : "bg-red-100 text-red-700"} ${x.mine ? "font-bold" : ""}`}>{x.name}</div>
                  ))}
                  {it.length > (closed ? 1 : 2) && <div className="text-center text-[10px] text-[var(--mute)]">+{it.length - (closed ? 1 : 2)}</div>}
                </button>
              );
            })}
          </div>
          {sel ? (
            <div className="rounded-xl bg-gray-50 p-3 text-sm">
              <div className="font-semibold">{md(sel)}（{wd(sel)}）{selClosed ? "店休" : selItems.length ? `${selItems.length} 人請假` : "沒有人請假"}</div>
              {selClosed && <div className="text-gray-600">{selClosed}，這天不用請假</div>}
              {selItems.map((x, k) => <div key={k}>{x.name}{x.mine ? "（我）" : ""}・{x.time ?? "全天"}{x.status === "pending" ? "・待審核" : ""}</div>)}
              {sel >= minDate && !selClosed && <button className="mt-2 text-sm font-semibold text-[var(--brand)]" onClick={() => onPick(sel)}>我要請這天 →</button>}
            </div>
          ) : <div className="text-xs text-[var(--mute)]">點日期看當天誰請假。灰色＝公休，紅色＝已核准，黃色＝待審核。只顯示姓名，不顯示假別和原因。</div>}
        </>
      )}
    </div>
  );
}

export default function Leave({ me }: { me: Me }) {
  const toast = useToast();
  const minDate = addDays(me.today, me.notice);
  const types = me.leaveTypes.filter((t) => t.active);
  const [f, setF] = useState({ type_id: types[0]?.id ?? "", start_date: minDate, end_date: minDate, partial: false, start_time: "10:00", end_time: "14:00", reason: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; code: string } | null>(null);
  const [list, setList] = useState<L[] | null>(null);
  const [calVer, setCalVer] = useState(0);
  const loadList = () => { setCalVer((v) => v + 1); return api<L[]>("myLeaves").then(setList).catch(() => setList([])); };
  useEffect(() => { api<L[]>("myLeaves").then(setList).catch(() => setList([])); }, []);
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v, ...(k === "start_date" && (v as string) > p.end_date ? { end_date: v as string } : {}) }));

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api("applyLeave", { type_id: f.type_id, start_date: f.start_date, end_date: f.partial ? f.start_date : f.end_date,
        start_time: f.partial ? f.start_time : null, end_time: f.partial ? f.end_time : null, reason: f.reason });
      toast(r.notified.sent ? "已送出，已通知店長審核" : "已送出（通知店長失敗，請另外告知店長）", r.notified.sent ? "ok" : "err");
      setF((p) => ({ ...p, reason: "" }));
      loadList();
    } catch (e) {
      setErr({ text: (e as Error).message, code: e instanceof ApiError ? e.code : "" });
    } finally {
      setBusy(false);
    }
  };
  const cancel = async (id: string) => {
    if (!confirm("確定要取消這張假單？")) return;
    try {
      await api("cancelLeave", { id });
      toast("已取消");
      loadList();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  };

  return (
    <Page title="請假">
      <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        請假需<b>提前 {me.notice} 天</b>申請（最早可請 {md(minDate)} 以後的假）。<br />
        臨時請假（不到 {me.notice} 天）請<b>親自向店長說明原因</b>，由店長幫你登記。
      </div>
      <LeaveCalendar me={me} version={calVer} onPick={(d) => { setF((p) => ({ ...p, start_date: d, end_date: d })); document.getElementById("leave-form")?.scrollIntoView({ behavior: "smooth" }); }} />
      <div id="leave-form" className="card space-y-4">
        <div>
          <label className="label">假別</label>
          <div className="flex flex-wrap gap-2">
            {types.map((t) => (
              <button key={t.id} onClick={() => set("type_id", t.id)}
                className={`rounded-full border px-3 py-2 text-sm font-semibold ${f.type_id === t.id ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-[var(--line)] bg-white"}`}>{t.name}</button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-5 w-5" checked={f.partial} onChange={(e) => set("partial", e.target.checked)} />只請幾個小時</label>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">{f.partial ? "日期" : "開始日期"}</label><input type="date" className="input" min={minDate} value={f.start_date} onChange={(e) => set("start_date", e.target.value)} /></div>
          {f.partial ? (
            <div className="grid grid-cols-2 gap-1">
              <div><label className="label">從</label><input type="time" className="input px-1" value={f.start_time} onChange={(e) => set("start_time", e.target.value)} /></div>
              <div><label className="label">到</label><input type="time" className="input px-1" value={f.end_time} onChange={(e) => set("end_time", e.target.value)} /></div>
            </div>
          ) : (
            <div><label className="label">結束日期</label><input type="date" className="input" min={f.start_date} value={f.end_date} onChange={(e) => set("end_date", e.target.value)} /></div>
          )}
        </div>
        <div><label className="label">原因（選填，最多 300 字）</label><textarea className="input min-h-20 py-2" maxLength={300} value={f.reason} onChange={(e) => set("reason", e.target.value)} /></div>
        {err && <ErrorBox text={err.text} />}
        <button className="btn-primary w-full" disabled={busy || !f.type_id} onClick={submit}>{busy ? "送出中…" : "送出請假申請"}</button>
      </div>

      <h2 className="px-1 pt-2 font-bold">我的假單</h2>
      {!list ? <Spinner /> : list.length === 0 ? <div className="card text-center text-[var(--mute)]">還沒有請假紀錄</div> : list.map((l) => (
        <div key={l.id} className="card space-y-1">
          <div className="flex items-center gap-2">
            <b>{l.type_name}</b>{l.urgent && <span className="chip bg-red-100 text-red-700">臨時</span>}
            <span className={`chip ml-auto ${LEAVE_STATUS[l.status]?.cls}`}>{LEAVE_STATUS[l.status]?.text}</span>
          </div>
          <div className="text-sm">{span(l)}</div>
          {l.reason && <div className="text-sm text-[var(--mute)]">原因：{l.reason}</div>}
          {l.reviewer_name && <div className="text-xs text-[var(--mute)]">審核：{l.reviewer_name}{l.review_note ? `・${l.review_note}` : ""}</div>}
          {(l.status === "pending" || (l.status === "approved" && l.start_date > me.today)) && (
            <button className="text-sm font-semibold text-red-600" onClick={() => cancel(l.id)}>取消假單</button>
          )}
        </div>
      ))}
    </Page>
  );
}
