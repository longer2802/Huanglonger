import { useEffect, useState, useCallback, type ReactNode } from "react";
import { Check, X, Plus, Download, AlertTriangle, Clock, MapPin, Pencil, Trash2, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Image as ImageIcon } from "lucide-react";
import type { Me } from "../App";
import { api, getPosition } from "../api";
import { Page, Spinner, ErrorBox, LEAVE_STATUS, FLAG, span, md, wd, thisMonth, shiftMonth, useToast, NumInput, numOk } from "../ui";
import { CAT } from "./Articles";
import { prepareImage } from "../image";

type Emp = { id: string; name: string; phone: string; line_name: string; role: string; status: string; store_id: string | null; shift_id: string | null; store_name: string | null; shift_name: string | null; schedule_emp_id: string | null };
type SchedStatus = { configured: boolean; ok: boolean; error: string; employees: { id: string; name: string; position: string }[]; links: { id: string; name: string; schedule_emp_id: string | null }[] };
type Shift = { id: string; store_id: string; name: string; start_time: string; end_time: string; grace_min: number | null; active: boolean };
type Store = { id: string; name: string; address: string; lat: number | null; lng: number | null; radius_m: number | null; active: boolean; shifts: Shift[] };
type Lv = { id: string; employee_id: string; employee_name: string; type_name: string; start_date: string; end_date: string; start_time: string | null; end_time: string | null; reason: string; urgent: boolean; status: string; reviewer_name: string | null; created_at: string; conflicts?: string[] | null; schedule_sync?: string };

const TABS = [
  ["leaves", "假單"], ["training", "培訓考核"], ["roster", "排班表"], ["team", "團隊管理"], ["employees", "員工"], ["report", "出勤報表"], ["stores", "店面班別"], ["articles", "小約定・獎勵"], ["settings", "設定"],
] as const;
type Tab = (typeof TABS)[number][0];
const ROLE = { owner: "老闆", manager: "店長", staff: "員工" } as Record<string, string>;
const STATUS = { pending: "待開通", active: "在職", inactive: "停用" } as Record<string, string>;

function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    setErr("");
    fn().then(setData).catch((e) => setErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { setData(null); load(); }, [load]);
  return { data, err, load };
}

export default function Admin({ me, reload }: { me: Me; reload: () => void }) {
  const e = me.employee!;
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(location.search).get("tab") as Tab) || "leaves");
  if (e.role !== "owner" && e.role !== "manager") return <Page title="店長後台"><ErrorBox text="只有店長或老闆可以使用店長後台" /></Page>;
  return (
    <Page title="店長後台">
      <div className="-mx-4 -mt-4 flex gap-1 overflow-x-auto border-b border-[var(--line)] bg-white px-2 [scrollbar-width:none]">
        {TABS.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`shrink-0 border-b-2 px-3 py-3 text-sm font-semibold ${tab === k ? "border-[var(--brand)] text-[var(--brand)]" : "border-transparent text-[var(--mute)]"}`}>
            {label}{k === "leaves" && me.pending?.leaves ? <span className="chip ml-1 bg-red-600 text-white">{me.pending.leaves}</span> : null}
            {k === "training" && me.pending?.training ? <span className="chip ml-1 bg-red-600 text-white">{me.pending.training}</span> : null}
            {k === "employees" && me.pending?.employees ? <span className="chip ml-1 bg-red-600 text-white">{me.pending.employees}</span> : null}
          </button>
        ))}
      </div>
      {tab === "leaves" && <Leaves me={me} onChange={reload} />}
      {tab === "training" && <Training onChange={reload} />}
      {tab === "roster" && <Roster me={me} />}
      {tab === "team" && <Team />}
      {tab === "employees" && <Employees me={me} onChange={reload} />}
      {tab === "report" && <Report me={me} />}
      {tab === "stores" && <Stores />}
      {tab === "articles" && <ArticlesAdmin />}
      {tab === "settings" && <Settings me={me} reload={reload} />}
    </Page>
  );
}

const Modal = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => (
  <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
    <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-4 pb-8 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
      <div className="mb-3 flex items-center"><h3 className="flex-1 text-lg font-bold">{title}</h3><button className="h-11 w-11" onClick={onClose} aria-label="關閉"><X className="mx-auto" /></button></div>
      <div className="space-y-3">{children}</div>
    </div>
  </div>
);

// ---------------- 假單 ----------------
function Leaves({ me, onChange }: { me: Me; onChange: () => void }) {
  const toast = useToast();
  const pending = useLoad(() => api<Lv[]>("listLeaves", { status: "pending" }), []);
  const [month, setMonth] = useState(thisMonth(me.today));
  const all = useLoad(() => api<Lv[]>("listLeaves", { month }), [month]);
  const upcoming = useLoad(() => api<Lv[]>("listLeaves", { status: "upcoming" }), []);
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState("");
  const [adding, setAdding] = useState(false);
  const review = async (id: string, decision: "approve" | "reject") => {
    const note = decision === "reject" ? prompt("不核准的原因（會通知員工，可留空）") : "";
    if (note === null) return;
    setBusy(id);
    try {
      const r = await api("reviewLeave", { id, decision, note });
      toast(`已${decision === "approve" ? "核准" : "退回"}${r.notified ? "，已通知員工" : "（通知員工失敗，請另外告知）"}`, r.notified ? "ok" : "err");
      pending.load(); all.load(); upcoming.load(); onChange();
    } catch (e) {
      toast((e as Error).message, "err");
      pending.load();
    } finally {
      setBusy("");
    }
  };
  return (
    <>
      <button className="btn-accent w-full" onClick={() => setAdding(true)}><Plus size={18} />幫員工登記臨時假</button>
      <h2 className="font-bold">待審核</h2>
      {pending.err && <ErrorBox text={pending.err} retry={pending.load} />}
      {!pending.data ? !pending.err && <Spinner /> : pending.data.length === 0 ? <div className="card text-center text-[var(--mute)]">沒有待審核的假單</div> : pending.data.map((l) => (
        <div key={l.id} className="card space-y-2">
          <div className="flex items-center gap-2"><b>{l.employee_name}</b>・{l.type_name}</div>
          <div className="text-sm">{span(l)}</div>
          {l.reason && <div className="text-sm text-[var(--mute)]">原因：{l.reason}</div>}
          <Conflicts c={l.conflicts} />
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-primary" disabled={busy === l.id} onClick={() => review(l.id, "approve")}><Check size={18} />核准</button>
            <button className="btn-ghost" disabled={busy === l.id} onClick={() => review(l.id, "reject")}><X size={18} />不核准</button>
          </div>
        </div>
      ))}
      <h2 className="pt-2 font-bold">已核准、還沒放完的假</h2>
      {upcoming.err && <ErrorBox text={upcoming.err} retry={upcoming.load} />}
      {!upcoming.data ? !upcoming.err && <Spinner /> : upcoming.data.length === 0 ? <div className="card text-center text-[var(--mute)]">接下來沒有已核准的假</div> : (
        <div className="card divide-y divide-[var(--line)] p-0">
          {upcoming.data.map((l) => (
            <div key={l.id} className="px-4 py-3 text-sm">
              <div className="flex items-center gap-2"><b>{l.employee_name}</b>{l.type_name}{l.urgent && <span className="chip bg-red-100 text-red-700">臨時</span>}</div>
              <div className="text-[var(--mute)]">{span(l)}{l.reviewer_name ? `・審核 ${l.reviewer_name}` : ""}</div>
              <Conflicts c={l.conflicts} />
              <SyncState l={l} onDone={() => { upcoming.load(); all.load(); }} />
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between pt-2">
        <h2 className="font-bold">{month.replace("-", "/")} 全部假單</h2>
        <MonthNav month={month} setMonth={setMonth} />
      </div>
      {all.data && all.data.length > 0 && (() => {
        const names = [...new Map(all.data.map((l) => [l.employee_id, l.employee_name])).entries()];
        const cnt = (id: string) => all.data!.filter((l) => l.employee_id === id && l.status !== "cancelled" && l.status !== "rejected").length;
        return (
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
            <button className={`chip shrink-0 px-3 py-1.5 ${who === "" ? "bg-[var(--brand)] text-white" : "bg-gray-100"}`} onClick={() => setWho("")}>全部</button>
            {names.map(([id, n]) => (
              <button key={id} className={`chip shrink-0 px-3 py-1.5 ${who === id ? "bg-[var(--brand)] text-white" : "bg-gray-100"}`} onClick={() => setWho(id)}>{n} {cnt(id)}</button>
            ))}
          </div>
        );
      })()}
      {all.err && <ErrorBox text={all.err} retry={all.load} />}
      {!all.data ? !all.err && <Spinner /> : all.data.length === 0 ? <div className="card text-center text-[var(--mute)]">這個月沒有假單</div> : (
        <div className="card divide-y divide-[var(--line)] p-0">
          {all.data.filter((l) => !who || l.employee_id === who).map((l) => (
            <div key={l.id} className="px-4 py-3 text-sm">
              <div className="flex items-center gap-2"><b>{l.employee_name}</b>{l.type_name}{l.urgent && <span className="chip bg-red-100 text-red-700">臨時</span>}<span className={`chip ml-auto ${LEAVE_STATUS[l.status]?.cls}`}>{LEAVE_STATUS[l.status]?.text}</span></div>
              <div className="text-[var(--mute)]">{span(l)}{l.reviewer_name ? `・審核 ${l.reviewer_name}` : ""}</div>
              <Conflicts c={l.conflicts} />
              <SyncState l={l} onDone={() => { upcoming.load(); all.load(); }} />
            </div>
          ))}
        </div>
      )}
      {adding && <UrgentLeave me={me} onClose={() => setAdding(false)} onDone={() => { setAdding(false); all.load(); upcoming.load(); }} />}
    </>
  );
}

type RosterDay = { date: string; segments: { start: string; end: string }[]; leave: { id: string; type_name: string; status: string; time: string | null } | null };
type RosterData = { days: string[]; closed: (string | null)[]; today: string; schedule: { configured: boolean; ok: boolean; error: string; has_data: boolean }; rows: { key: string; name: string; linked: boolean; source: string; days: RosterDay[] }[] };
const mondayOf = (d: string) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
const plusDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/** 排班表：一週看誰上班、誰請假 */
type TrainRv = { id: string; employee_name: string; station: string; station_name: string; request_level: "skilled" | "coach"; done: number; practicing: number; total: number; todo: string[];
  days: number; note: string; status: string; reviewer_name: string | null; review_note: string; reviewed_at: string | null; created_at: string };
type TrainAdmin = { stations: { key: string; no: number; name: string; total: number }[]; pending: TrainRv[]; recent: TrainRv[];
  people: { id: string; name: string; stations: { station: string; level: "learner" | "skilled" | "coach"; done: number; total: number; pending: boolean }[] }[] };
const LV = { learner: "生手", skilled: "熟手", coach: "教練" } as const;
const LV_CLS = { learner: "bg-gray-100 text-gray-600", skilled: "bg-emerald-100 text-emerald-800", coach: "bg-amber-100 text-amber-800" } as const;

/** 培訓考核：夥伴送出的工作站認證申請，店長核准（升級）或退回（寫下要加強的地方） */
function Training({ onChange }: { onChange: () => void }) {
  const toast = useToast();
  const r = useLoad(() => api<TrainAdmin>("trainingAdmin"), []);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const decide = async (rv: TrainRv, decision: "approve" | "return") => {
    setBusy(true);
    try {
      const x = await api("reviewTraining", { id: rv.id, decision, note: note[rv.id] ?? "" });
      toast(`${decision === "approve" ? "已核准" : "已退回"}${x.notified ? "，已通知夥伴" : "（通知夥伴失敗）"}`, x.notified ? "ok" : "err");
      r.load(); onChange();
    } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  if (r.err) return <ErrorBox text={r.err} retry={r.load} />;
  const d = r.data;
  if (!d) return <Spinner />;
  const short = (n: string) => n.replace(/區$/, "").replace("及", "").slice(0, 4);
  return (
    <>
      <h2 className="font-bold">待審核 {d.pending.length ? <span className="chip bg-red-600 text-white">{d.pending.length}</span> : null}</h2>
      {d.pending.length === 0 ? <div className="card text-center text-sm text-[var(--mute)]">目前沒有待審核的認證申請</div> : d.pending.map((rv) => (
        <div key={rv.id} className="card space-y-2">
          <div className="flex items-center gap-2">
            <b className="text-lg">{rv.employee_name}</b>
            <span className="chip bg-[#2B4A36]/10 text-[#2B4A36]">{rv.station_name}</span>
            <span className={`chip ml-auto ${LV_CLS[rv.request_level]}`}>申請{LV[rv.request_level]}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
              <div className="h-full bg-emerald-600" style={{ width: `${(rv.done / rv.total) * 100}%` }} />
              <div className="h-full bg-amber-400" style={{ width: `${(rv.practicing / rv.total) * 100}%` }} />
            </div>
            <span>會了 <b>{rv.done}</b>/{rv.total}{rv.practicing ? `・練習中 ${rv.practicing}` : ""}</span>
          </div>
          <div className="text-sm text-[var(--mute)]">已實習 {rv.days} 天・{new Date(rv.created_at).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" })} 送出</div>
          {rv.note && <div className="rounded-lg bg-gray-50 p-2 text-sm">自評：{rv.note}</div>}
          {rv.todo.length > 0 && (
            <div>
              <button className="text-sm font-semibold text-[var(--brand)]" onClick={() => setOpen(open === rv.id ? null : rv.id)}>{open === rv.id ? "收起" : `還沒勾「會了」的 ${rv.todo.length} 項`}</button>
              {open === rv.id && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{rv.todo.map((t) => <li key={t}>{t}</li>)}</ul>}
            </div>
          )}
          <textarea className="input min-h-16 py-2 text-sm" maxLength={300} placeholder="考核回饋（退回時必填：需要加強的地方）" value={note[rv.id] ?? ""} onChange={(e) => setNote({ ...note, [rv.id]: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost text-red-600" disabled={busy} onClick={() => decide(rv, "return")}><X size={18} />退回加強</button>
            <button className="btn-primary" disabled={busy} onClick={() => decide(rv, "approve")}><Check size={18} />通過・升{LV[rv.request_level]}</button>
          </div>
        </div>
      ))}

      <h2 className="pt-2 font-bold">夥伴認證總覽</h2>
      <div className="card overflow-x-auto p-0">
        <table className="w-full table-fixed border-collapse text-[11px] leading-tight">
          <thead><tr className="bg-gray-50">
            <th className="w-[58px] px-1.5 py-2 text-left">夥伴</th>
            {d.stations.map((st) => <th key={st.key} className="px-0 py-2 text-center font-semibold">{st.no}<br />{short(st.name)}</th>)}
          </tr></thead>
          <tbody>
            {d.people.map((p) => (
              <tr key={p.id} className="border-t border-[var(--line)]">
                <td className="break-all px-1.5 py-2 font-semibold">{p.name}</td>
                {p.stations.map((c) => (
                  <td key={c.station} className="px-0.5 py-1.5 text-center">
                    <div className={`rounded px-0.5 py-0.5 font-bold ${LV_CLS[c.level]}`}>{LV[c.level]}</div>
                    <div className="mt-0.5 text-[10px] text-[var(--mute)]">{c.done}/{c.total}</div>
                    {c.pending && <div className="text-[10px] font-bold text-red-600">待審</div>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="text-xs text-[var(--mute)]">數字＝夥伴自評「會了」的項目數。熟手＝可以獨立作業；教練＝可以教新人（要先是熟手）。</div>

      {d.recent.length > 0 && (
        <>
          <h2 className="pt-2 font-bold">最近審核</h2>
          <div className="card space-y-1.5 p-3">
            {d.recent.map((rv) => (
              <div key={rv.id} className="text-sm">
                <b>{rv.employee_name}</b> {rv.station_name} {LV[rv.request_level]}・
                <span className={rv.status === "approved" ? "text-emerald-700" : "text-red-600"}>{rv.status === "approved" ? "通過" : "退回"}</span>
                <span className="text-[var(--mute)]">（{rv.reviewer_name}）{rv.review_note ? `・${rv.review_note}` : ""}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

type TeamMember = { id: string; name: string; position: string; weekday: string; weekend: string; preferences: string; color: string; shape: string; symbol: string; weekday_ok: boolean; weekend_ok: boolean; linked: string | null };
type TeamData = { configured: boolean; ok: boolean; error: string; members: TeamMember[] };

/** 團隊管理（只讀）：資料在人力排班系統修改，這裡同步顯示 */
function Team() {
  const r = useLoad(() => api<TeamData>("teamView"), []);
  if (r.err) return <ErrorBox text={r.err} retry={r.load} />;
  const d = r.data;
  if (!d) return <Spinner />;
  if (!d.configured) return <div className="card space-y-2 text-sm"><div className="font-bold">還沒連接人力排班系統</div><p className="text-[var(--mute)]">設定 Firebase 金鑰（FIREBASE_SERVICE_ACCOUNT）後，這裡會顯示排班系統「團隊管理」的夥伴和平日／假日工作時間，打卡異常也會改用這個時間判斷。</p></div>;
  if (!d.ok) return <ErrorBox text={`讀不到人力排班系統：${d.error}`} retry={r.load} />;
  const time = (v: string, ok: boolean) => v === "不排班" ? <span className="text-[var(--mute)]">不排班</span> : ok ? <b className="tabular-nums">{v.replace("-", "–")}</b> : <span className="text-orange-700">{v || "未設定"}（格式看不懂，不判斷）</span>;
  return (
    <>
      <div className="rounded-xl bg-[var(--bg)] p-3 text-xs leading-relaxed text-[var(--mute)]">這裡只能查看。要修改夥伴、職位或工作時間，請到<b>人力排班系統</b>的「團隊管理」，改完這裡約 1 分鐘內同步。打卡異常會依每位夥伴的平日（週一～五）／假日（週六、日）工作時間判斷。</div>
      <div className="card divide-y divide-[var(--line)] p-0">
        {d.members.length === 0 && <div className="p-4 text-center text-sm text-[var(--mute)]">排班系統還沒有夥伴</div>}
        {d.members.map((m) => (
          <div key={m.id} className="flex gap-3 px-3 py-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center text-sm font-bold text-white ${m.shape === "square" ? "rounded-lg" : m.shape === "triangle" ? "rounded-md" : "rounded-full"}`} style={{ background: m.color || "#2B4A36" }}>{m.symbol || m.name.slice(-1)}</div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5"><b>{m.name}</b>{m.position && <span className="chip bg-gray-100 text-gray-700">{m.position}</span>}
                {m.linked ? <span className="chip bg-emerald-100 text-emerald-800">小幫手：{m.linked}</span> : <span className="chip bg-orange-100 text-orange-700">還沒對應小幫手</span>}</div>
              <div className="text-sm">平日 {time(m.weekday, m.weekday_ok)}　假日 {time(m.weekend, m.weekend_ok)}</div>
              {m.preferences && <div className="text-xs text-[var(--mute)]">偏好：{m.preferences}</div>}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-[var(--mute)]">「還沒對應小幫手」的夥伴，請到「員工」分頁把小幫手帳號對應到排班表，打卡異常才會用他的工作時間判斷。時薪、生日不會顯示在小幫手。</p>
    </>
  );
}

type Closures = { weekly: number[]; dates: { date: string; note: string }[] };

/** 公休日設定：固定每週幾公休＋臨時公休日期。夥伴的請假行事曆會顯示「公休」 */
function ClosureEditor({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const toast = useToast();
  const r = useLoad(() => api<Closures>("getClosures"), []);
  const [v, setV] = useState<Closures | null>(null);
  const [date, setDate] = useState(me.today);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (r.data) setV(r.data); }, [r.data]);
  const save = async (next: Closures) => {
    setBusy(true);
    try { setV(await api<Closures>("saveClosures", next)); toast("公休日已更新"); onSaved(); }
    catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); }
  };
  if (r.err) return <ErrorBox text={r.err} retry={r.load} />;
  if (!v) return <Spinner />;
  const upcoming = v.dates.filter((x) => x.date >= me.today);
  const toggle = (n: number) => save({ ...v, weekly: v.weekly.includes(n) ? v.weekly.filter((x) => x !== n) : [...v.weekly, n] });
  const add = () => {
    if (!date) return;
    if (v.dates.some((x) => x.date === date)) return toast("這天已經是臨時公休", "err");
    save({ ...v, dates: [...v.dates, { date, note: note.trim() }] }).then(() => setNote(""));
  };
  return (
    <div className="card space-y-3 p-3">
      <div className="text-sm font-semibold">公休日設定</div>
      <div>
        <div className="label">固定公休（每週）</div>
        <div className="flex gap-1">
          {"日一二三四五六".split("").map((w, i) => (
            <button key={w} disabled={busy} onClick={() => toggle(i)} aria-pressed={v.weekly.includes(i)}
              className={`h-10 flex-1 rounded-lg border text-sm font-semibold ${v.weekly.includes(i) ? "border-gray-600 bg-gray-600 text-white" : "border-[var(--line)] bg-white"}`}>{w}</button>
          ))}
        </div>
      </div>
      <div>
        <div className="label">臨時公休</div>
        <div className="flex gap-2">
          <input type="date" className="input flex-1" value={date} min={me.today} onChange={(e) => setDate(e.target.value)} />
          <input className="input flex-1" placeholder="說明（選填）" maxLength={20} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn-primary shrink-0 px-3" disabled={busy || !date} onClick={add} aria-label="新增臨時公休"><Plus size={18} /></button>
        </div>
        <div className="mt-2 space-y-1">
          {upcoming.length === 0 ? <div className="text-xs text-[var(--mute)]">目前沒有安排臨時公休</div> : upcoming.map((x) => (
            <div key={x.date} className="flex items-center gap-2 rounded-lg bg-gray-50 px-2 py-1.5 text-sm">
              <b>{md(x.date)}（{wd(x.date)}）</b><span className="flex-1 text-[var(--mute)]">{x.note || "臨時公休"}</span>
              <button className="text-red-600" disabled={busy} onClick={() => save({ ...v, dates: v.dates.filter((y) => y.date !== x.date) })} aria-label={`刪除 ${md(x.date)} 臨時公休`}><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
      </div>
      <div className="text-xs text-[var(--mute)]">設定後，排班表和夥伴的請假行事曆會顯示「公休」，公休日不能請假（不用請）。</div>
    </div>
  );
}

function Roster({ me }: { me: Me }) {
  const [start, setStart] = useState(mondayOf(me.today));
  const r = useLoad(() => api<RosterData>("roster", { start }), [start]);
  const d = r.data;
  const offDays = (day: string) => d?.rows.filter((x) => x.days.find((y) => y.date === day)?.leave) ?? [];
  const closedAt = (day: string) => d?.closed?.[d.days.indexOf(day)] ?? null;
  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="font-bold">{md(start)} – {md(plusDays(start, 6))}</h2>
        <div className="flex items-center gap-1">
          <button className="btn-ghost h-9 min-h-9 w-9 p-0" onClick={() => setStart(plusDays(start, -7))} aria-label="上一週"><ChevronLeft size={18} /></button>
          <button className="btn-ghost h-9 min-h-9 px-3 text-sm" onClick={() => setStart(mondayOf(me.today))}>本週</button>
          <button className="btn-ghost h-9 min-h-9 w-9 p-0" onClick={() => setStart(plusDays(start, 7))} aria-label="下一週"><ChevronRight size={18} /></button>
        </div>
      </div>
      {r.err && <ErrorBox text={r.err} retry={r.load} />}
      {!d ? !r.err && <Spinner /> : (
        <>
          {!d.schedule.configured ? <div className="rounded-xl bg-gray-100 px-3 py-2 text-xs text-[var(--mute)]">還沒連接 Firebase 排班表，先用每個人的固定班別顯示（灰色）。連接後會顯示排班表上的班。</div>
            : !d.schedule.ok ? <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">讀不到排班表：{d.schedule.error}。先用固定班別顯示。</div>
            : !d.schedule.has_data ? <div className="rounded-xl bg-orange-50 px-3 py-2 text-xs text-orange-800">排班表這一週還沒有排班，先用固定班別顯示（灰色）。</div> : null}
          <div className="card space-y-1 p-3">
            <div className="text-sm font-semibold">這週誰請假</div>
            {d.days.every((day) => offDays(day).length === 0) ? <div className="text-sm text-[var(--mute)]">這週沒有人請假</div> : d.days.map((day) => offDays(day).length ? (
              <div key={day} className="text-sm"><b>{md(day)}（{wd(day)}）</b> {offDays(day).map((x) => { const l = x.days.find((y) => y.date === day)!.leave!; return `${x.name} ${l.type_name}${l.time ? ` ${l.time}` : ""}${l.status === "pending" ? "（待審核）" : ""}`; }).join("、")}</div>
            ) : null)}
          </div>
          <div className="card overflow-x-auto p-0">
            <table className="w-full table-fixed border-collapse text-[11px] leading-tight">
              <thead>
                <tr className="bg-gray-50">
                  <th className="w-[60px] bg-gray-50 px-1.5 py-2 text-left">夥伴</th>
                  {d.days.map((day) => <th key={day} className={`px-0 py-2 text-center ${closedAt(day) ? "bg-gray-200" : ""} ${day === d.today ? "text-[var(--brand)]" : ""}`}>{md(day)}<br />{wd(day)}{closedAt(day) && <div className="mx-0.5 mt-0.5 rounded bg-gray-500 text-[10px] text-white">公休</div>}</th>)}
                </tr>
              </thead>
              <tbody>
                {d.rows.length === 0 && <tr><td colSpan={8} className="px-3 py-4 text-center text-[var(--mute)]">還沒有在職的夥伴</td></tr>}
                {d.rows.map((row) => (
                  <tr key={row.key} className="border-t border-[var(--line)]">
                    <td className="break-all px-1.5 py-2 font-semibold">
                      {row.name}
                      {row.source === "unlinked" && <div className="text-[9px] font-normal text-orange-700">未對應</div>}
                      {row.source === "fixed" && d.schedule.ok && d.schedule.has_data && <div className="text-[9px] font-normal text-[var(--mute)]">未對應</div>}
                    </td>
                    {row.days.map((c) => (
                      <td key={c.date} className={`px-0.5 py-1.5 text-center align-top ${closedAt(c.date) ? "bg-gray-100" : c.date === d.today ? "bg-[var(--brand)]/5" : ""}`}>
                        {c.leave ? (
                          <div className={`rounded px-0.5 py-1 ${c.leave.status === "pending" ? "bg-yellow-100 text-yellow-800" : "bg-red-100 text-red-700"}`}>
                            <div className="font-semibold">{c.leave.type_name}</div>
                            {c.leave.time && <div>{c.leave.time}</div>}
                            {c.leave.status === "pending" && <div>待審核</div>}
                            {c.segments.length > 0 && <div className="mt-0.5 text-[9px] line-through opacity-70">{c.segments.map((s) => <div key={s.start}>{s.start}<br />{s.end}</div>)}</div>}
                          </div>
                        ) : closedAt(c.date) && row.source === "fixed" ? <span className="text-gray-400">休</span> : c.segments.length ? c.segments.map((s, i) => (
                          <div key={i} className={`${i ? "mt-1 " : ""}${row.source === "fixed" ? "text-[var(--mute)]" : "font-semibold"}`}>{s.start}<br />{s.end}</div>
                        )) : <span className="text-[var(--line)]">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.days.some((day) => closedAt(day)) && <div className="text-xs text-gray-600">這週公休：{d.days.filter((day) => closedAt(day)).map((day) => `${md(day)}（${wd(day)}）${closedAt(day)}`).join("、")}</div>}
          <div className="text-xs text-[var(--mute)]">灰色欄＝公休，紅色＝已核准的假，黃色＝待審核，「未對應」＝還沒在「員工」頁對應排班表。請假那天排班表上的班會劃線，要找人代班。這裡只讀取排班表，不會修改 schedule-shift。</div>
        </>
      )}
      <ClosureEditor me={me} onSaved={r.load} />
    </>
  );
}

/** 假單同步到排班系統事件的狀態 */
function SyncState({ l, onDone }: { l: Lv; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const st = l.schedule_sync ?? "";
  if (l.status !== "approved" || !st) return null;
  if (st === "ok") return <div className="text-xs text-emerald-700">✓ 已同步到排班表事件</div>;
  if (!st.startsWith("error:")) return null;
  const retry = async () => {
    setBusy(true);
    try { await api("resyncLeave", { id: l.id }); toast("已同步到排班表"); onDone(); } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  return (
    <div className="flex items-center gap-2 rounded-lg bg-red-50 px-2 py-1.5 text-xs text-red-700">
      <span className="flex-1">⚠️ 沒有同步到排班表：{st.slice(6)}</span>
      <button className="btn-ghost h-8 min-h-8 shrink-0 px-2 text-xs" disabled={busy} onClick={retry}>{busy ? "同步中…" : "重新同步"}</button>
    </div>
  );
}

/** 請假期間排班表上的班：提醒店長找人代班 */
function Conflicts({ c }: { c?: string[] | null }) {
  if (c == null) return null;
  if (!c.length) return <div className="text-xs text-[var(--mute)]">排班表：這段期間沒有排班</div>;
  return <div className="rounded-lg bg-orange-50 px-2 py-1.5 text-xs text-orange-800">⚠️ 這段期間有排班，需要找人代班：{c.join("、")}</div>;
}

function UrgentLeave({ me, onClose, onDone }: { me: Me; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const emps = useLoad(() => api<Emp[]>("listEmployees"), []);
  const types = me.leaveTypes.filter((t) => t.active);
  const [f, setF] = useState({ employee_id: "", type_id: types[0]?.id ?? "", start_date: me.today, end_date: me.today, partial: false, start_time: "10:00", end_time: "14:00", reason: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v, ...(k === "start_date" && (v as string) > p.end_date ? { end_date: v as string } : {}) }));
  const submit = async () => {
    setBusy(true); setErr("");
    try {
      const r = await api("createLeaveFor", { ...f, end_date: f.partial ? f.start_date : f.end_date, start_time: f.partial ? f.start_time : null, end_time: f.partial ? f.end_time : null });
      toast(r.notified ? "已登記並通知員工" : "已登記（通知員工失敗）", r.notified ? "ok" : "err");
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="幫員工登記臨時假" onClose={onClose}>
      <p className="text-sm text-[var(--mute)]">員工已親自說明原因後才登記。登記後直接算核准，不到 {me.notice} 天的會標示「臨時」。</p>
      <div><label className="label">員工</label>
        <select className="input" value={f.employee_id} onChange={(e) => set("employee_id", e.target.value)}>
          <option value="">請選擇</option>
          {emps.data?.filter((x) => x.status === "active").map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      <div><label className="label">假別</label>
        <select className="input" value={f.type_id} onChange={(e) => set("type_id", e.target.value)}>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-5 w-5" checked={f.partial} onChange={(e) => set("partial", e.target.checked)} />只請幾個小時</label>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label">{f.partial ? "日期" : "開始"}</label><input type="date" className="input" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} /></div>
        {f.partial ? (
          <div className="grid grid-cols-2 gap-1">
            <div><label className="label">從</label><input type="time" className="input px-1" value={f.start_time} onChange={(e) => set("start_time", e.target.value)} /></div>
            <div><label className="label">到</label><input type="time" className="input px-1" value={f.end_time} onChange={(e) => set("end_time", e.target.value)} /></div>
          </div>
        ) : <div><label className="label">結束</label><input type="date" className="input" min={f.start_date} value={f.end_date} onChange={(e) => set("end_date", e.target.value)} /></div>}
      </div>
      <div><label className="label">員工說明的原因（必填）</label><textarea className="input min-h-20 py-2" maxLength={300} value={f.reason} onChange={(e) => set("reason", e.target.value)} /></div>
      {err && <ErrorBox text={err} />}
      <button className="btn-primary w-full" disabled={busy || !f.employee_id || !f.reason.trim()} onClick={submit}>{busy ? "登記中…" : "登記並通知員工"}</button>
    </Modal>
  );
}

// ---------------- 員工 ----------------
function Employees({ me, onChange }: { me: Me; onChange: () => void }) {
  const toast = useToast();
  const emps = useLoad(() => api<Emp[]>("listEmployees"), []);
  const stores = useLoad(() => api<Store[]>("listStores"), []);
  const sched = useLoad(() => api<SchedStatus>("scheduleStatus"), []);
  const schedName = (id: string | null) => sched.data?.employees.find((x) => x.id === id)?.name;
  const [edit, setEdit] = useState<Emp | null>(null);
  const [busy, setBusy] = useState(false);
  const isOwner = me.employee!.role === "owner";
  const save = async () => {
    if (!edit) return;
    setBusy(true);
    try {
      const r = await api("updateEmployee", edit);
      toast(r.notified ? "已儲存，已通知員工帳號開通" : "已儲存");
      setEdit(null); emps.load(); sched.load(); onChange();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  };
  const store = stores.data?.find((s) => s.id === edit?.store_id);
  return (
    <>
      {emps.err && <ErrorBox text={emps.err} retry={emps.load} />}
      {!emps.data ? !emps.err && <Spinner /> : emps.data.length === 0 ? <div className="card text-center text-[var(--mute)]">還沒有員工綁定。請員工加官方帳號好友後，從選單完成綁定。</div> : (
        <div className="card divide-y divide-[var(--line)] p-0">
          {emps.data.map((x) => (
            <button key={x.id} className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setEdit({ ...x })}>
              <div className="flex-1">
                <div className="flex items-center gap-2 font-semibold">{x.name}<span className="text-xs font-normal text-[var(--mute)]">{ROLE[x.role]}</span></div>
                <div className="text-xs text-[var(--mute)]">{x.store_name ?? "未指派店面"}{x.shift_name ? `・${x.shift_name}` : ""}{x.line_name && x.line_name !== x.name ? `・LINE：${x.line_name}` : ""}</div>
                {sched.data?.configured && x.status !== "pending" && (
                  <div className={`text-xs ${x.schedule_emp_id ? "text-[var(--brand)]" : "text-orange-700"}`}>{x.schedule_emp_id ? `排班表：${schedName(x.schedule_emp_id) ?? "（排班表裡找不到，請重新選）"}` : "排班表：還沒對應"}</div>
                )}
              </div>
              <span className={`chip ${x.status === "pending" ? "bg-red-600 text-white" : x.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-gray-200 text-gray-600"}`}>{STATUS[x.status]}</span>
              <Pencil size={16} className="text-[var(--mute)]" />
            </button>
          ))}
        </div>
      )}
      {edit && (
        <Modal title={`編輯 ${edit.name}`} onClose={() => setEdit(null)}>
          <div><label className="label">姓名</label><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
          <div><label className="label">手機</label><input className="input" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></div>
          <div><label className="label">狀態</label>
            <select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
              <option value="pending">待開通</option><option value="active">在職（開通）</option><option value="inactive">停用（離職）</option>
            </select>
          </div>
          <div><label className="label">店面</label>
            <select className="input" value={edit.store_id ?? ""} onChange={(e) => setEdit({ ...edit, store_id: e.target.value || null, shift_id: null })}>
              <option value="">未指派</option>{stores.data?.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div><label className="label">班別</label>
            <select className="input" value={edit.shift_id ?? ""} onChange={(e) => setEdit({ ...edit, shift_id: e.target.value || null })} disabled={!store}>
              <option value="">{store ? "不指定（不判斷遲到早退）" : "請先選店面"}</option>
              {store?.shifts.filter((h) => h.active).map((h) => <option key={h.id} value={h.id}>{h.name} {h.start_time}–{h.end_time}</option>)}
            </select>
            {sched.data?.configured && <p className="mt-1 text-xs text-[var(--mute)]">有對應排班表時以排班表為準；排班表讀不到或這個月還沒排班時，才用這個固定班別。</p>}
          </div>
          {sched.data?.configured && (
            <div><label className="label">排班表上的員工</label>
              {sched.data.ok ? (
                <select className="input" value={edit.schedule_emp_id ?? ""} onChange={(e) => setEdit({ ...edit, schedule_emp_id: e.target.value || null })}>
                  <option value="">不對應（只用固定班別）</option>
                  {sched.data.employees.map((s) => {
                    const taken = sched.data!.links.find((l) => l.schedule_emp_id === s.id && l.id !== edit.id);
                    return <option key={s.id} value={s.id} disabled={!!taken}>{s.name}{s.position ? `・${s.position}` : ""}{taken ? `（已對應 ${taken.name}）` : ""}</option>;
                  })}
                </select>
              ) : <ErrorBox text={`讀不到排班表：${sched.data.error}`} retry={sched.load} />}
            </div>
          )}
          {isOwner && (
            <div><label className="label">權限</label>
              <select className="input" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>
                <option value="staff">員工</option><option value="manager">店長（可審假、管理員工）</option><option value="owner">老闆（全部權限）</option>
              </select>
            </div>
          )}
          <button className="btn-primary w-full" disabled={busy} onClick={save}>{busy ? "儲存中…" : "儲存"}</button>
        </Modal>
      )}
    </>
  );
}

// ---------------- 出勤報表 ----------------
type Rep = {
  month: string; first: string; last: string;
  employees: { id: string; name: string; status: string; store_name: string | null; shift_name: string | null; schedule_emp_id: string | null }[];
  records: { id: string; employee_id: string; kind: string; time: string; work_date: string; flag: string; note: string; distance_m: number | null; created_by_name: string | null }[];
  leaves: { employee_id: string; start_date: string; end_date: string; start_time: string | null; end_time: string | null; urgent: boolean; type_name: string }[];
  today: string;
  summary: { employee_id: string; linked: boolean; days: DayRow[]; total: { days: number; worked_min: number; ot_hours: number; missing: number; absent: number; anomalies: number; sched_min: number | null } }[];
  schedule: { configured: boolean; ok: boolean; error: string; month_has_data: boolean };
  rule: { ot_threshold_min: number; ot_unit_min: number };
  biz: Biz;
  team_ok: boolean;
};
type Biz = { open: string | null; close: string | null; margin_min: number; max_work_min: number };
type DayRow = {
  date: string; in: string | null; out: string | null; out_next_day: boolean; in_flag: string | null; out_flag: string | null;
  worked_min: number; ot_min: number; ot_hours: number; missing: "in" | "out" | null; working: boolean; notes: string[];
  sched: string | null; unscheduled: boolean; leave: string | null; absent: boolean;
  team: { label: string; window: { start: string; end: string } | "off" } | null;
  anomalies: string[]; checked: { by: string | null; note: string } | null; in_id: string | null; out_id: string | null;
};
type FixPreset = { id: string; kind: "in" | "out"; name: string; date: string; time: string };
const hm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
const hrs = (h: number) => (h ? `${h % 1 ? h.toFixed(1) : h}` : "0");
type ManualPreset = { employee_id?: string; kind?: "in" | "out"; date?: string };
function MonthNav({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  return (
    <div className="flex items-center gap-1">
      <button className="btn-ghost h-9 min-h-9 w-9 p-0" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="上個月"><ChevronLeft size={18} /></button>
      <span className="w-20 text-center text-sm font-semibold">{month.replace("-", "/")}</span>
      <button className="btn-ghost h-9 min-h-9 w-9 p-0" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="下個月"><ChevronRight size={18} /></button>
    </div>
  );
}

function csvCell(v: unknown) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // 避免 Excel 公式注入
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function Report({ me }: { me: Me }) {
  const toast = useToast();
  const [month, setMonth] = useState(thisMonth(me.today));
  const rep = useLoad(() => api<Rep>("report", { month }), [month]);
  const [open, setOpen] = useState<string | null>(null);
  const [manual, setManual] = useState<ManualPreset | null>(null);
  const [fix, setFix] = useState<FixPreset | null>(null);
  const [bizOpen, setBizOpen] = useState(false);
  const d = rep.data;
  const confirmDay = async (empId: string, date: string, undo = false) => {
    try { await api("confirmAttendance", { employee_id: empId, date, undo }); toast(undo ? "已取消確認" : "已確認這天沒問題"); rep.load(); }
    catch (e) { toast((e as Error).message, "err"); }
  };
  const sumOf = (id: string) => d!.summary.find((x) => x.employee_id === id)!;
  const stat = (id: string) => {
    const rs = d!.records.filter((r) => r.employee_id === id);
    const days = sumOf(id).days;
    return {
      late: days.filter((r) => r.in_flag === "late").length, early: days.filter((r) => r.out_flag === "early").length,
      manual: rs.filter((r) => r.flag === "manual").length, leaves: d!.leaves.filter((l) => l.employee_id === id),
    };
  };
  const exportCsv = () => {
    if (!d) return;
    const rows = [["員工", "日期", "星期", "排班", "上班", "下班", "工時(小時)", "加班(小時)", "狀態", "備註"]];
    for (const e of d.employees) {
      const sm = sumOf(e.id);
      for (const r of sm.days) {
        const flags = [r.in_flag, r.out_flag].filter((f) => f && f !== "ok").map((f) => FLAG[f!]?.text);
        if (r.missing) flags.push(r.missing === "in" ? "缺上班卡" : "缺下班卡");
        if (r.absent) flags.push("有排班未打卡");
        for (const a of r.anomalies) if (!a.startsWith("缺")) flags.push(`異常：${a}${r.checked ? "（店長已確認）" : ""}`);
        if (r.unscheduled) flags.push("未排班");
        if (r.leave) flags.push(`請假：${r.leave}`);
        rows.push([e.name, r.date, wd(r.date), r.sched ?? "", r.in ?? "", r.out ? r.out + (r.out_next_day ? "(+1)" : "") : "", (r.worked_min / 60).toFixed(2), String(r.ot_hours), flags.join("、") || "準時", r.notes.join("；")]);
      }
      for (const l of d.leaves.filter((x) => x.employee_id === e.id)) rows.push([e.name, l.start_date, wd(l.start_date), "", "", "", "", "", `${l.type_name}${l.urgent ? "（臨時）" : ""}`, span(l)]);
      rows.push([e.name, "本月合計", "", sm.total.sched_min != null ? `排班 ${(sm.total.sched_min / 60).toFixed(2)} 小時` : "", "", "", (sm.total.worked_min / 60).toFixed(2), String(sm.total.ot_hours), `出勤 ${sm.total.days} 天${sm.total.absent ? `、有排班未打卡 ${sm.total.absent} 天` : ""}`, ""]);
    }
    const blob = new Blob(["\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `艾格森出勤_${d.month}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast("已產生 CSV。LINE 內建瀏覽器若無法下載，請用電腦開啟後台下載");
  };
  return (
    <>
      <div className="flex items-center justify-between"><MonthNav month={month} setMonth={setMonth} />
        <button className="btn-ghost min-h-9 px-3 text-sm" disabled={!d} onClick={exportCsv}><Download size={16} />匯出 Excel</button>
      </div>
      <button className="btn-ghost w-full" onClick={() => setManual({})}><Plus size={18} />補登打卡</button>
      {d && (
        <button className="flex w-full items-center gap-2 rounded-xl border border-[var(--line)] bg-white p-3 text-left text-sm" onClick={() => setBizOpen(true)}>
          <Clock size={18} className="shrink-0 text-[var(--brand)]" />
          <span className="flex-1">{d.team_ok && <span className="mb-1 block">已對應團隊管理的夥伴：依他在排班系統設定的<b>平日／假日工作時間</b>判斷，前後 {d.biz.margin_min} 分內算正常。其他夥伴：</span>}{d.biz.open ? <>異常判斷：營業 <b>{d.biz.open}–{d.biz.close}</b>，前後 {d.biz.margin_min} 分內打卡算正常・單日超過 {d.biz.max_work_min / 60} 小時算異常</> : <span className="text-orange-700">還沒設定營業時間，目前只判斷缺卡和單日超過 {d.biz.max_work_min / 60} 小時。點這裡設定</span>}</span>
          <Pencil size={16} className="shrink-0 text-[var(--mute)]" />
        </button>
      )}
      {d?.schedule.configured && !d.schedule.ok && <div className="rounded-xl bg-orange-50 p-3 text-sm text-orange-800">⚠️ 讀不到排班表（{d.schedule.error}），這個月暫時用固定班別計算。</div>}
      {d?.schedule.ok && !d.schedule.month_has_data && <div className="rounded-xl bg-[var(--bg)] p-3 text-sm text-[var(--mute)]">排班表這個月還沒有排班，暫時用固定班別計算。</div>}
      {d && <details className="text-xs leading-relaxed text-[var(--mute)]"><summary className="cursor-pointer select-none py-1">ⓘ 計算規則（點開查看）</summary><p className="pt-1">工時＝下班卡 − 上班卡。加班從{d.schedule.month_has_data ? "當天排班（沒對應排班表的夥伴用固定班別）" : "班別"}下班時間起算，每 {d.rule.ot_unit_min} 分鐘一段、超過 {d.rule.ot_threshold_min} 分鐘算 0.5 小時（晚走 20 分＝0.5、50 分＝1、80 分＝1.5 小時）。點夥伴可以展開每天的打卡明細。</p></details>}
      {rep.err && <ErrorBox text={rep.err} retry={rep.load} />}
      {!d ? !rep.err && <Spinner /> : d.employees.length === 0 ? <div className="card text-center text-[var(--mute)]">還沒有開通的夥伴</div> : (
        <div className="card p-0">
          <div className="grid grid-cols-[1fr_2.6rem_3.6rem_3rem_1.5rem] items-center gap-1 border-b border-[var(--line)] px-3 py-2 text-xs text-[var(--mute)]">
            <span>夥伴</span><span className="text-center">出勤</span><span className="text-right">工時</span><span className="text-right">加班</span><span />
          </div>
          {d.employees.map((e) => {
            const sm = sumOf(e.id), st = stat(e.id), isOpen = open === e.id;
            return (
              <div key={e.id} className="border-b border-[var(--line)] last:border-0">
                <button className="grid w-full grid-cols-[1fr_2.6rem_3.6rem_3rem_1.5rem] items-center gap-1 px-3 py-3 text-left active:bg-black/5" onClick={() => setOpen(isOpen ? null : e.id)} aria-expanded={isOpen}>
                  <span className="min-w-0">
                    <span className="font-semibold">{e.name}</span>{e.status === "inactive" && <span className="ml-1 text-xs text-[var(--mute)]">停用</span>}
                    <span className="mt-0.5 flex flex-wrap gap-1">
                      {sm.total.absent > 0 && <span className="chip bg-red-600 text-white">有班沒來 {sm.total.absent}</span>}
                      {sm.total.anomalies > 0 && <span className="chip bg-red-600 text-white">⚠ 異常 {sm.total.anomalies}</span>}
                      {sm.total.missing > 0 && <span className="chip bg-red-100 text-red-700">缺卡 {sm.total.missing}</span>}
                      {st.late > 0 && <span className="chip bg-orange-100 text-orange-700">遲到 {st.late}</span>}
                      {st.early > 0 && <span className="chip bg-orange-100 text-orange-700">早退 {st.early}</span>}
                      {st.leaves.length > 0 && <span className="chip bg-amber-100 text-amber-800">請假 {st.leaves.length}</span>}
                    </span>
                  </span>
                  <span className="text-center tabular-nums">{sm.total.days}<span className="text-xs text-[var(--mute)]">天</span></span>
                  <span className="text-right font-semibold tabular-nums">{hm(sm.total.worked_min)}</span>
                  <span className={`text-right tabular-nums ${sm.total.ot_hours ? "font-bold text-[var(--accent)]" : "text-[var(--mute)]"}`}>{hrs(sm.total.ot_hours)}<span className="text-xs">h</span></span>
                  <ChevronDown size={18} className={`text-[var(--mute)] transition ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && (
                  <div className="space-y-2 bg-[var(--bg)]/70 px-3 pb-3 pt-1">
                    <div className="text-xs text-[var(--mute)]">{d.schedule.month_has_data && e.schedule_emp_id ? `依排班表${sm.total.sched_min != null ? `・排班 ${hm(sm.total.sched_min)}（到今天）` : ""}` : e.shift_name ? `固定班別：${e.shift_name}` : "⚠️ 還沒指派班別，無法計算加班"}{e.store_name ? `・${e.store_name}` : ""}{st.manual ? `・補登 ${st.manual} 次` : ""}</div>
                    {d.schedule.configured && !e.schedule_emp_id && <div className="text-xs text-orange-700">還沒對應排班表，到「員工」設定後就會依排班判斷。</div>}
                    {st.leaves.map((l, i) => <div key={i} className="rounded-lg bg-amber-50 px-2 py-1 text-xs">{l.type_name}{l.urgent ? "（臨時）" : ""}：{span(l)}</div>)}
                    {sm.days.length === 0 ? <div className="py-3 text-center text-sm text-[var(--mute)]">這個月沒有打卡紀錄{e.schedule_emp_id && d.schedule.month_has_data ? "，也沒有排班" : ""}</div> : (
                      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
                        <div className="grid grid-cols-[3.4rem_1fr_1fr_3rem_2.4rem] gap-1 border-b border-[var(--line)] px-2 py-1.5 text-[11px] text-[var(--mute)]">
                          <span>日期</span><span>上班</span><span>下班</span><span className="text-right">工時</span><span className="text-right">加班</span>
                        </div>
                        {sm.days.map((r) => (
                          <div key={r.date} className={`border-b border-[var(--line)] px-2 py-2 text-sm last:border-0 ${r.missing || r.absent ? "bg-red-50/60" : r.leave && !r.in ? "bg-amber-50/70" : ""}`}>
                            {r.team && <div className="mb-0.5 text-[11px] text-[var(--mute)]">團隊管理{r.team.label}：{r.team.window === "off" ? "不排班" : `${r.team.window.start}–${r.team.window.end}`}</div>}
                            {(r.sched || r.unscheduled) && <div className="mb-0.5 text-[11px] text-[var(--mute)]">{r.sched ? `排班 ${r.sched}` : <span className="text-orange-700">排班表上沒有這天的班</span>}</div>}
                            <div className="grid grid-cols-[3.4rem_1fr_1fr_3rem_2.4rem] items-center gap-1 tabular-nums">
                              <span className="text-xs leading-tight"><span className="block whitespace-nowrap font-semibold">{md(r.date)}</span><span className="text-[var(--mute)]">週{wd(r.date)}</span></span>
                              {r.leave && !r.in && !r.out ? <span className="col-span-2 text-xs font-semibold text-amber-800">請假：{r.leave}</span> : <>
                              <Cell time={r.in} flag={r.in_flag} onFix={r.missing === "in" || r.absent ? () => setManual({ employee_id: e.id, kind: "in", date: r.date }) : undefined} label={r.absent ? "有班沒打卡・補登" : undefined} />
                              {r.working ? <span className="text-xs text-[var(--brand)]">上班中</span>
                                : r.absent ? <span /> : <Cell time={r.out ? r.out + (r.out_next_day ? "⁺¹" : "") : null} flag={r.out_flag} onFix={r.missing === "out" ? () => setManual({ employee_id: e.id, kind: "out", date: r.date }) : undefined} />}
                              </>}
                              <span className="text-right">{r.worked_min ? hm(r.worked_min) : "—"}</span>
                              <span className={`text-right ${r.ot_hours ? "font-bold text-[var(--accent)]" : "text-[var(--mute)]"}`}>{r.ot_hours ? hrs(r.ot_hours) : "—"}</span>
                            </div>
                            {r.ot_min > 0 && !r.ot_hours && <div className="mt-0.5 text-[11px] text-[var(--mute)]">晚走 {r.ot_min} 分，未滿 {d.rule.ot_threshold_min} 分不算加班</div>}
                            {r.leave && (r.in || r.out) && <div className="mt-0.5 text-[11px] text-amber-800">請假：{r.leave}</div>}
                            {r.absent && <div className="mt-0.5 text-[11px] text-red-700">有排班但沒有打卡、也沒有請假。確認有上班就補登；沒來請登記請假。</div>}
                            {r.anomalies.filter((a) => !a.startsWith("缺")).length > 0 && (r.checked ? (
                              <div className="mt-1 flex items-center gap-2 text-[11px] text-emerald-700">
                                <span className="flex-1">✓ {r.checked.by ?? "店長"}已確認沒問題{r.checked.note ? `：${r.checked.note}` : ""}（{r.anomalies.filter((a) => !a.startsWith("缺")).join("；")}）</span>
                                <button className="shrink-0 text-[var(--mute)] underline" onClick={() => confirmDay(e.id, r.date, true)}>取消</button>
                              </div>
                            ) : (
                              <div className="mt-1 rounded-lg bg-red-50 p-2 text-[11px] text-red-800">
                                <div className="flex items-start gap-1"><AlertTriangle size={13} className="mt-px shrink-0" /><span><b>異常</b>・{r.anomalies.filter((a) => !a.startsWith("缺")).join("；")}</span></div>
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {r.in_id && r.in && <button className="rounded-md bg-white px-2 py-1 font-semibold text-red-700 ring-1 ring-red-200" onClick={() => setFix({ id: r.in_id!, kind: "in", name: e.name, date: r.date, time: r.in! })}>修正上班 {r.in}</button>}
                                  {r.out_id && r.out && <button className="rounded-md bg-white px-2 py-1 font-semibold text-red-700 ring-1 ring-red-200" onClick={() => setFix({ id: r.out_id!, kind: "out", name: e.name, date: r.date, time: r.out! })}>修正下班 {r.out}</button>}
                                  <button className="rounded-md bg-white px-2 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200" onClick={() => confirmDay(e.id, r.date)}>確認沒問題</button>
                                </div>
                              </div>
                            ))}
                            {r.notes.map((n, i) => <div key={i} className="mt-0.5 text-[11px] text-[var(--mute)]">{n}</div>)}
                          </div>
                        ))}
                        <div className="grid grid-cols-[3.4rem_1fr_1fr_3rem_2.4rem] gap-1 bg-[var(--bg)] px-2 py-2 text-sm font-bold tabular-nums">
                          <span className="col-span-3">本月合計（{sm.total.days} 天）</span><span className="text-right">{hm(sm.total.worked_min)}</span><span className="text-right text-[var(--accent)]">{hrs(sm.total.ot_hours)}</span>
                        </div>
                      </div>
                    )}
                    <button className="btn-ghost min-h-10 w-full text-sm" onClick={() => setManual({ employee_id: e.id })}><Plus size={16} />幫 {e.name} 補登打卡</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {fix && <FixPunch preset={fix} onClose={() => setFix(null)} onDone={() => { setFix(null); rep.load(); }} />}
      {bizOpen && d && <BizHoursEditor biz={d.biz} onClose={() => setBizOpen(false)} onDone={() => { setBizOpen(false); rep.load(); }} />}
      {manual && d && <ManualPunch me={me} emps={d.employees} preset={manual} onClose={() => setManual(null)} onDone={() => { setManual(null); rep.load(); }} />}
    </>
  );
}

/** 修正一筆打卡時間（原時間會記在備註） */
function FixPunch({ preset, onClose, onDone }: { preset: FixPreset; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [time, setTime] = useState(preset.time);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setErr("");
    try { await api("correctAttendance", { id: preset.id, time, note }); toast("已修正"); onDone(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal title={`修正${preset.kind === "in" ? "上班" : "下班"}卡`} onClose={onClose}>
      <div className="text-sm">{preset.name}・{md(preset.date)}（{wd(preset.date)}）・原本 <b>{preset.time}</b></div>
      <input type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
      <input className="input" placeholder="修正原因（必填，例如：忘記打下班卡，實際 14:05 下班）" maxLength={150} value={note} onChange={(e) => setNote(e.target.value)} />
      {err && <ErrorBox text={err} />}
      <button className="btn-primary w-full" disabled={busy || !time || !note.trim()} onClick={submit}>修正</button>
      <p className="text-xs text-[var(--mute)]">修正後會標示「補登」，原本的時間、原因和修正人都會記在備註，匯出的報表也看得到。</p>
    </Modal>
  );
}

/** 營業時間與異常判斷規則 */
function BizHoursEditor({ biz, onClose, onDone }: { biz: Biz; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ open: biz.open ?? "", close: biz.close ?? "", margin_min: biz.margin_min as number | null, max_h: (biz.max_work_min / 60) as number | null });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (clear = false) => {
    setBusy(true); setErr("");
    try {
      await api("saveBusinessHours", clear ? { open: "", margin_min: f.margin_min, max_work_min: (f.max_h ?? 12) * 60 } : { open: f.open, close: f.close, margin_min: f.margin_min, max_work_min: (f.max_h ?? 12) * 60 });
      toast("已更新異常判斷規則"); onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal title="營業時間・異常判斷" onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label">開店</label><input type="time" className="input" value={f.open} onChange={(e) => setF({ ...f, open: e.target.value })} /></div>
        <div><label className="label">打烊</label><input type="time" className="input" value={f.close} onChange={(e) => setF({ ...f, close: e.target.value })} /></div>
      </div>
      <div><label className="label">開店前、打烊後多久內打卡算正常</label><NumInput value={f.margin_min} min={0} max={240} unit="分鐘" onChange={(v) => setF({ ...f, margin_min: v })} /></div>
      <div><label className="label">單日工時超過幾小時算異常</label><NumInput value={f.max_h} min={1} max={24} unit="小時" onChange={(v) => setF({ ...f, max_h: v })} /></div>
      {err && <ErrorBox text={err} />}
      <button className="btn-primary w-full" disabled={busy || !f.open || !f.close || !numOk(f.margin_min, 0, 240) || !numOk(f.max_h, 1, 24)} onClick={() => save()}>儲存</button>
      {biz.open && <button className="btn-ghost w-full text-sm" disabled={busy} onClick={() => save(true)}>清除營業時間（只判斷缺卡和工時上限）</button>}
      <p className="text-xs leading-relaxed text-[var(--mute)]">例如營業 07:00–14:00、前後 60 分鐘：06:00 前上班卡、15:00 後下班卡會標示「異常」。異常只是提醒店長核對，不會自動改資料；店長可以修正時間，或按「確認沒問題」。</p>
    </Modal>
  );
}

/** 一格打卡時間：沒打卡就顯示紅色「補登」按鈕 */
function Cell({ time, flag, onFix, label }: { time: string | null; flag: string | null; onFix?: () => void; label?: string }) {
  if (!time) return onFix
    ? <button className={`justify-self-start rounded-lg bg-red-100 px-2 py-1 text-xs font-semibold text-red-700 active:bg-red-200 ${label ? "col-span-2 whitespace-nowrap" : ""}`} onClick={onFix}>{label ?? "未打卡・補登"}</button>
    : <span className="text-[var(--mute)]">—</span>;
  const f = flag && flag !== "ok" ? FLAG[flag] : null;
  return <span className="flex flex-wrap items-center gap-1">{time}{f && <span className={`chip px-1.5 text-[10px] ${f.cls}`}>{f.text}</span>}</span>;
}

function ManualPunch({ me, emps, preset, onClose, onDone }: { me: Me; emps: Rep["employees"]; preset: ManualPreset; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ employee_id: preset.employee_id ?? "", kind: preset.kind ?? "in", date: preset.date ?? me.today, time: preset.kind === "out" ? "19:00" : "10:00", note: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setErr("");
    try { await api("addManualAttendance", f); toast("已補登"); onDone(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal title="補登打卡" onClose={onClose}>
      <select className="input" value={f.employee_id} onChange={(e) => setF({ ...f, employee_id: e.target.value })}>
        <option value="">選擇員工</option>{emps.filter((e) => e.status === "active").map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
      </select>
      <div className="grid grid-cols-2 gap-2">{(["in", "out"] as const).map((k) => (
        <button key={k} className={f.kind === k ? "btn-primary" : "btn-ghost"} onClick={() => setF({ ...f, kind: k })}>{k === "in" ? "上班" : "下班"}</button>
      ))}</div>
      <div className="grid grid-cols-2 gap-3">
        <input type="date" className="input" max={me.today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <input type="time" className="input" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
      </div>
      <input className="input" placeholder="補登原因（必填，例如：手機沒電）" maxLength={200} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      {err && <ErrorBox text={err} />}
      <button className="btn-primary w-full" disabled={busy || !f.employee_id || !f.note.trim()} onClick={submit}>補登</button>
      <p className="text-xs text-[var(--mute)]">補登紀錄會標示「補登」，並記下是誰補登的。跨夜班的下班卡，日期請選「上班那天」，時間填實際下班時間即可。</p>
    </Modal>
  );
}

// ---------------- 店面與班別 ----------------
function Stores() {
  const toast = useToast();
  const stores = useLoad(() => api<Store[]>("listStores"), []);
  const [s, setS] = useState<Partial<Store> | null>(null);
  const [h, setH] = useState<Partial<Shift> | null>(null);
  const [busy, setBusy] = useState(false);
  const locate = async () => {
    setBusy(true);
    try {
      const p = await getPosition();
      setS((cur) => ({ ...cur, lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }));
      toast(`已取得目前位置（誤差約 ${Math.round(p.coords.accuracy)} 公尺）`, p.coords.accuracy > 50 ? "err" : "ok");
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  };
  const saveStore = async () => {
    setBusy(true);
    try { await api("saveStore", s!); toast("店面已儲存"); setS(null); stores.load(); } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  const saveShift = async () => {
    setBusy(true);
    try { await api("saveShift", h!); toast("班別已儲存"); setH(null); stores.load(); } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  return (
    <>
      <button className="btn-primary w-full" onClick={() => setS({ name: "", address: "", radius_m: 100, active: true })}><Plus size={18} />新增店面</button>
      {stores.err && <ErrorBox text={stores.err} retry={stores.load} />}
      {!stores.data ? !stores.err && <Spinner /> : stores.data.length === 0 ? <div className="card text-center text-[var(--mute)]">還沒有店面。新增店面後，到店裡按「用我現在的位置」設定打卡位置。</div> : stores.data.map((st) => (
        <div key={st.id} className={`card space-y-2 ${st.active ? "" : "opacity-60"}`}>
          <div className="flex items-center gap-2">
            <b className="flex-1">{st.name}{!st.active && "（停用）"}</b>
            <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => setS({ ...st })}><Pencil size={14} />編輯</button>
          </div>
          <div className="text-sm text-[var(--mute)]">{st.address || "（未填地址）"}</div>
          <div className={`flex items-center gap-1 text-sm ${st.lat == null ? "font-semibold text-red-600" : "text-[var(--mute)]"}`}>
            <MapPin size={14} />{st.lat == null ? "尚未設定打卡位置，員工還不能打卡" : `打卡範圍 ${st.radius_m} 公尺`}
          </div>
          <div className="space-y-1 border-t border-[var(--line)] pt-2">
            {st.shifts.map((x) => (
              <button key={x.id} className={`flex w-full items-center gap-2 text-left text-sm ${x.active ? "" : "opacity-50"}`} onClick={() => setH({ ...x })}>
                <span className="font-semibold">{x.name}</span>{x.start_time}–{x.end_time}<span className="text-xs text-[var(--mute)]">寬限 {x.grace_min} 分</span>{!x.active && "（停用）"}<Pencil size={12} className="ml-auto text-[var(--mute)]" />
              </button>
            ))}
            <button className="text-sm font-semibold text-[var(--brand)]" onClick={() => setH({ store_id: st.id, name: "", start_time: "10:00", end_time: "19:00", grace_min: 5, active: true })}>＋ 新增班別</button>
          </div>
        </div>
      ))}
      {s && (
        <Modal title={s.id ? "編輯店面" : "新增店面"} onClose={() => setS(null)}>
          <div><label className="label">店名</label><input className="input" value={s.name ?? ""} onChange={(e) => setS({ ...s, name: e.target.value })} /></div>
          <div><label className="label">地址（顯示用）</label><input className="input" value={s.address ?? ""} onChange={(e) => setS({ ...s, address: e.target.value })} /></div>
          <div className="rounded-xl bg-[var(--bg)] p-3">
            <div className="label">打卡位置</div>
            <div className="mb-2 text-sm">{s.lat != null ? `緯度 ${s.lat}、經度 ${s.lng}` : "尚未設定"}</div>
            <button className="btn-ghost w-full" disabled={busy} onClick={locate}><MapPin size={16} />{busy ? "定位中…" : "用我現在的位置（請人在店裡按）"}</button>
            <details className="mt-2 text-sm"><summary className="text-[var(--mute)]">手動輸入座標</summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input className="input" inputMode="decimal" placeholder="緯度" value={s.lat ?? ""} onChange={(e) => setS({ ...s, lat: e.target.value === "" ? null : Number(e.target.value) })} />
                <input className="input" inputMode="decimal" placeholder="經度" value={s.lng ?? ""} onChange={(e) => setS({ ...s, lng: e.target.value === "" ? null : Number(e.target.value) })} />
              </div>
              <p className="mt-1 text-xs text-[var(--mute)]">Google 地圖長按店面位置，可看到「緯度, 經度」。</p>
            </details>
          </div>
          <div><label className="label">打卡範圍（公尺，建議 50–150）</label><NumInput min={20} max={1000} unit="公尺" value={s.radius_m} onChange={(v) => setS({ ...s, radius_m: v })} /></div>
          {s.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={s.active !== false} onChange={(e) => setS({ ...s, active: e.target.checked })} />營業中（取消勾選＝停用）</label>}
          <button className="btn-primary w-full" disabled={busy || !s.name?.trim() || !numOk(s.radius_m, 20, 1000)} onClick={saveStore}>儲存店面</button>
        </Modal>
      )}
      {h && (
        <Modal title={h.id ? "編輯班別" : "新增班別"} onClose={() => setH(null)}>
          <div><label className="label">班別名稱</label><input className="input" placeholder="例如：早班、正常班" value={h.name ?? ""} onChange={(e) => setH({ ...h, name: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">上班</label><input type="time" className="input" value={h.start_time} onChange={(e) => setH({ ...h, start_time: e.target.value })} /></div>
            <div><label className="label">下班</label><input type="time" className="input" value={h.end_time} onChange={(e) => setH({ ...h, end_time: e.target.value })} /></div>
          </div>
          <div><label className="label">遲到寬限（分鐘）</label><NumInput min={0} max={120} unit="分鐘" value={h.grace_min} onChange={(v) => setH({ ...h, grace_min: v })} /></div>
          {h.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={h.active !== false} onChange={(e) => setH({ ...h, active: e.target.checked })} />使用中</label>}
          <button className="btn-primary w-full" disabled={busy || !h.name?.trim() || !numOk(h.grace_min, 0, 120)} onClick={saveShift}>儲存班別</button>
        </Modal>
      )}
    </>
  );
}

// ---------------- 艾格森の小約定・獎勵活動 ----------------
type Img = { id: string; w: number; h: number; url: string };
type Art = { id?: string; category: "rules" | "rewards"; title: string; body: string; pinned: boolean; published: boolean; images?: Img[] };
/** 編輯中的圖片：已上傳的有 id，新選的帶著壓縮好的資料 */
type EditImg = { key: string; id?: string; src: string; w: number; h: number; data?: string };
function ArticlesAdmin() {
  const toast = useToast();
  const [cat, setCat] = useState<"rules" | "rewards">("rules");
  const list = useLoad(() => api<(Art & { id: string })[]>("listArticles", { category: cat, all: true }), [cat]);
  const [a, setA] = useState<Art | null>(null);
  const [imgs, setImgs] = useState<EditImg[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const open = (x: Art) => {
    setA(x);
    setImgs((x.images ?? []).map((i) => ({ key: i.id, id: i.id, src: i.url, w: i.w, h: i.h })));
    setRemoved([]);
  };
  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = 20 - imgs.length;
    if (room <= 0) return toast("每篇最多 20 張圖片", "err");
    setProgress("處理圖片中…");
    const add: EditImg[] = [];
    for (const f of Array.from(files).slice(0, room)) {
      try {
        const p = await prepareImage(f);
        add.push({ key: crypto.randomUUID(), src: p.preview, w: p.w, h: p.h, data: p.data });
      } catch (e) { toast((e as Error).message, "err"); }
    }
    if (files.length > room) toast(`每篇最多 20 張，只加入前 ${room} 張`, "err");
    setImgs((l) => [...l, ...add]);
    setProgress("");
  };
  const move = (i: number, d: -1 | 1) => setImgs((l) => {
    const j = i + d;
    if (j < 0 || j >= l.length) return l;
    const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  const drop = (i: number) => setImgs((l) => {
    const x = l[i];
    if (x.id) setRemoved((r) => [...r, x.id!]);
    return l.filter((_, k) => k !== i);
  });
  const save = async () => {
    setBusy(true);
    try {
      const { images: _ignore, ...fields } = a!;
      const saved = await api<{ id: string }>("saveArticle", fields);
      // 記住已完成的步驟：中途失敗再按儲存，不會重複建立文章或重複上傳
      setA((cur) => cur && { ...cur, id: saved.id });
      for (const id of removed) await api("deleteArticleImage", { id });
      setRemoved([]);
      const ids: string[] = [];
      const fresh = imgs.filter((x) => !x.id).length;
      let done = 0;
      for (const x of imgs) {
        if (x.id) { ids.push(x.id); continue; }
        setProgress(`上傳圖片 ${++done}/${fresh}…`);
        const r = await api<Img>("uploadArticleImage", { article_id: saved.id, data: x.data, w: x.w, h: x.h });
        ids.push(r.id);
        setImgs((l) => l.map((y) => (y.key === x.key ? { ...y, id: r.id, data: undefined } : y)));
      }
      if (ids.length) await api("saveArticle", { ...fields, id: saved.id, image_order: ids });
      toast("已儲存"); setA(null); list.load();
    } catch (e) {
      toast((e as Error).message, "err");
      list.load();
    } finally { setBusy(false); setProgress(""); }
  };
  const reorder = async (i: number, d: -1 | 1) => {
    const l = [...list.data!]; const j = i + d;
    [l[i], l[j]] = [l[j], l[i]];
    setBusy(true);
    try { await api("reorderArticles", { ids: l.map((x) => x.id) }); list.load(); } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!a?.id || !confirm(`確定刪除「${a.title}」？圖片也會一起刪除。`)) return;
    try { await api("deleteArticle", { id: a.id }); toast("已刪除"); setA(null); list.load(); } catch (e) { toast((e as Error).message, "err"); }
  };
  return (
    <>
      <div className="grid grid-cols-2 gap-2">{(["rules", "rewards"] as const).map((k) => (
        <button key={k} className={cat === k ? "btn-primary" : "btn-ghost"} onClick={() => setCat(k)}>{CAT[k]}</button>
      ))}</div>
      <button className="btn-ghost w-full" onClick={() => open({ category: cat, title: "", body: "", pinned: false, published: true })}><Plus size={18} />新增{CAT[cat]}</button>
      {<p className="text-xs leading-relaxed text-[var(--mute)]">每一篇（例如：{cat === "rules" ? "艾格森文化、上班規範、產品 SOP、開店流程" : "本月業績獎金、生日禮、員工旅遊"}）就是一頁卡片。夥伴點選單「{CAT[cat]}」時，聊天室會跳出可以左右滑的多頁訊息，第一張圖當封面、備註第一行當說明。用左邊的箭頭調整順序；置頂的會排最前面。</p>}
      {list.err && <ErrorBox text={list.err} retry={list.load} />}
      {!list.data ? !list.err && <Spinner /> : list.data.length === 0 ? <div className="card text-center text-[var(--mute)]">還沒有內容</div> : (
        <div className="card divide-y divide-[var(--line)] p-0">
          {list.data.map((x, i) => (
            <div key={x.id} className="flex items-center">
            <div className="flex shrink-0 flex-col pl-1">
              <button className="flex h-8 w-8 items-center justify-center text-[var(--mute)] disabled:opacity-20" disabled={busy || i === 0} onClick={() => reorder(i, -1)} aria-label="往上"><ChevronUp size={18} /></button>
              <button className="flex h-8 w-8 items-center justify-center text-[var(--mute)] disabled:opacity-20" disabled={busy || i === list.data!.length - 1} onClick={() => reorder(i, 1)} aria-label="往下"><ChevronDown size={18} /></button>
            </div>
            <button className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-1 pr-4 text-left" onClick={() => open({ ...x })}>
              {x.images?.[0] ? <img src={x.images[0].url} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[var(--bg)] text-[var(--mute)]"><ImageIcon size={20} /></div>}
              <span className="min-w-0 flex-1 font-semibold">{x.pinned && "📌 "}{x.title}<span className="block text-xs font-normal text-[var(--mute)]">{x.images?.length ? `${x.images.length} 張圖片` : "沒有圖片"}</span></span>
              {!x.published && <span className="chip bg-gray-200 text-gray-600">草稿</span>}<Pencil size={14} className="shrink-0 text-[var(--mute)]" />
            </button>
            </div>
          ))}
        </div>
      )}
      {a && (
        <Modal title={a.id ? "編輯" : `新增${CAT[a.category]}`} onClose={() => !busy && setA(null)}>
          <div><label className="label">標題</label><input className="input" placeholder={a.category === "rules" ? "例如：艾格森文化、上班規範、產品 SOP" : "例如：本月業績獎金"} maxLength={60} value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} /></div>
          <div>
            <label className="label">圖片（最多 20 張，依順序顯示）</label>
            {imgs.length > 0 && (
              <div className="mb-2 grid grid-cols-3 gap-2">
                {imgs.map((x, i) => (
                  <div key={x.key} className="relative overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg)]">
                    <img src={x.src} alt="" className="aspect-[3/4] w-full object-cover" />
                    <span className="absolute left-1 top-1 rounded-full bg-black/60 px-2 text-xs text-white">{i + 1}</span>
                    <button className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white" disabled={busy} onClick={() => drop(i)} aria-label="移除圖片"><X size={14} /></button>
                    <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/40">
                      <button className="flex h-8 w-10 items-center justify-center text-white disabled:opacity-30" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="往前"><ChevronLeft size={16} /></button>
                      <button className="flex h-8 w-10 items-center justify-center text-white disabled:opacity-30" disabled={busy || i === imgs.length - 1} onClick={() => move(i, 1)} aria-label="往後"><ChevronRight size={16} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <label className={`btn-ghost w-full ${busy || imgs.length >= 20 ? "pointer-events-none opacity-50" : ""}`}>
              <ImageIcon size={18} />{progress || "從相簿選擇圖片"}
              <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
            </label>
            <p className="mt-1 text-xs text-[var(--mute)]">可以一次選多張。圖片會先在手機上壓縮再上傳，只有小幫手的員工看得到。</p>
          </div>
          <div><label className="label">備註（選填）</label><textarea className="input min-h-28 py-2 leading-relaxed" placeholder="補充說明，會顯示在圖片下方" maxLength={5000} value={a.body} onChange={(e) => setA({ ...a, body: e.target.value })} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={a.pinned} onChange={(e) => setA({ ...a, pinned: e.target.checked })} />置頂</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={a.published} onChange={(e) => setA({ ...a, published: e.target.checked })} />發布給員工看（不勾＝草稿）</label>
          <button className="btn-primary w-full" disabled={busy || !a.title.trim() || progress === "處理圖片中…"} onClick={save}>{busy ? progress || "儲存中…" : "儲存"}</button>
          {a.id && <button className="btn w-full text-red-600" disabled={busy} onClick={del}><Trash2 size={16} />刪除</button>}
        </Modal>
      )}
    </>
  );
}

// ---------------- 設定 ----------------
function ScheduleCard() {
  const s = useLoad(() => api<SchedStatus>("scheduleStatus"), []);
  const linked = s.data?.links.filter((l) => l.schedule_emp_id).length ?? 0;
  return (
    <div className="card space-y-2">
      <div className="font-bold">排班表（Firebase）</div>
      {!s.data ? (s.err ? <ErrorBox text={s.err} retry={s.load} /> : <Spinner />)
        : !s.data.configured ? <p className="text-sm text-[var(--mute)]">還沒連接。老闆在 Vercel 設定 FIREBASE_SERVICE_ACCOUNT 後，這裡會顯示排班表的員工；之後到「員工」把每位夥伴對應過去。沒連接時用固定班別判斷。</p>
        : !s.data.ok ? <ErrorBox text={`讀不到排班表：${s.data.error}`} retry={s.load} />
        : <p className="text-sm">✅ 已連接，排班表有 {s.data.employees.length} 位員工；已對應 {linked} 位夥伴。{linked < s.data.links.length ? "到「員工」點夥伴就能選對應的排班表員工。" : ""}</p>}
      <p className="text-xs text-[var(--mute)]">打卡時依當天排班判斷遲到、早退與加班；報表會標出有排班沒打卡的日子；請假時提醒店長那幾天有排班。小幫手唯一會寫進排班系統的是「請假事件」：假單核准後在那幾天加上「姓名 假別」，取消就刪掉；不會修改班表或其他資料。寫入需要服務帳戶有「Cloud Datastore 使用者」角色。</p>
    </div>
  );
}

function Settings({ me, reload }: { me: Me; reload: () => void }) {
  const toast = useToast();
  const isOwner = me.employee!.role === "owner";
  const [days, setDays] = useState<number | null>(me.notice);
  const [newType, setNewType] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast(ok); reload(); } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="card space-y-3">
        <div className="font-bold">假別</div>
        <div className="flex flex-wrap gap-2">
          {me.leaveTypes.map((t) => (
            <button key={t.id} className={`chip px-3 py-2 text-sm ${t.active ? "bg-[var(--brand)]/10 text-[var(--brand)]" : "bg-gray-100 text-gray-400 line-through"}`}
              onClick={() => run(() => api("saveLeaveType", { ...t, active: !t.active }), t.active ? `已停用「${t.name}」` : `已啟用「${t.name}」`)}>{t.name}</button>
          ))}
        </div>
        <p className="text-xs text-[var(--mute)]">點一下可以停用／啟用。停用的假別員工就看不到。</p>
        <div className="flex gap-2">
          <input className="input" placeholder="新增假別" value={newType} maxLength={20} onChange={(e) => setNewType(e.target.value)} />
          <button className="btn-primary shrink-0" disabled={busy || !newType.trim()} onClick={() => run(async () => { await api("saveLeaveType", { name: newType }); setNewType(""); }, "已新增假別")}>新增</button>
        </div>
      </div>
      <ScheduleCard />
      {isOwner && (
        <>
          <div className="card space-y-3">
            <div className="font-bold">請假需提前幾天</div>
            <div className="flex items-start gap-2">
              <div className="flex-1"><NumInput min={0} max={60} unit="天" value={days} onChange={setDays} /></div>
              <button className="btn-primary shrink-0" disabled={busy || !numOk(days, 0, 60)} onClick={() => run(() => api("saveSettings", { leave_notice_days: days }), "已更新")}>儲存</button>
            </div>
          </div>
          <div className="card space-y-3">
            <div className="font-bold">LINE 圖文選單</div>
            <p className="text-sm text-[var(--mute)]">建立官方帳號下方的 6 格選單（打卡、請假、我的紀錄、艾格森の小約定、獎勵活動、更多功能）。會取代官方帳號後台設定的選單；改用小幫手選單後，請不要再到官方帳號後台建立「圖文選單」。</p>
            <button className="btn-primary w-full" disabled={busy} onClick={() => confirm("要建立並套用小幫手的圖文選單嗎？") && run(() => api("setupRichMenu"), "圖文選單已套用，關掉聊天室再打開就會看到")}>建立／更新圖文選單</button>
          </div>
        </>
      )}
    </>
  );
}
