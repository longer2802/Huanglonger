import { useEffect, useMemo, useRef, useState } from "react";
import { Check, X, Image as ImageIcon, Send, Award } from "lucide-react";
import type { Me } from "../App";
import { api } from "../api";
import { Page, Spinner, ErrorBox, NumInput, useToast } from "../ui";
import { SOP, LEVELS, type SopStation as Station, type Level } from "../../api/_lib/sop-data";

const stations = SOP.stations;
const CN = "一二三四五六七八九";
type Tab = "progress" | "errors" | "checks" | "quiz";
const TABS: [Tab, string][] = [["progress", "學習進度"], ["errors", "常見錯誤"], ["checks", "考核重點"], ["quiz", "小測驗"]];
type Mine = { station: string; checks: Record<string, number>; days: number; note: string; level: Level;
  last: null | { id: string; request_level: Level; status: string; reviewer_name: string | null; review_note: string; reviewed_at: string | null; created_at: string } };
const STATE = [
  { t: "還不會", cls: "border-gray-300 bg-white text-gray-500" },
  { t: "練習中", cls: "border-amber-300 bg-amber-50 text-amber-800" },
  { t: "會了", cls: "border-emerald-500 bg-emerald-600 text-white" },
];
const LV_CLS: Record<Level, string> = { learner: "bg-gray-100 text-gray-700", skilled: "bg-emerald-100 text-emerald-800", coach: "bg-amber-100 text-amber-800" };

/** 小測驗：隨機出一題「這件事是哪個工作站負責的？」，題目全部取自 SOP 內容 */
type Q = { text: string; kind: string; answers: number[]; options: number[] };
function makeQ(): Q {
  const pool = stations.flatMap((s) => [...s.items.map((t) => ({ t, k: "培訓項目" })), ...s.errors.map((t) => ({ t, k: "常見錯誤" }))]);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const answers = stations.filter((s) => s.items.includes(pick.t) || s.errors.includes(pick.t)).map((s) => s.no);
  const wrong = stations.map((s) => s.no).filter((n) => !answers.includes(n)).sort(() => Math.random() - 0.5).slice(0, 3);
  const options = [answers[Math.floor(Math.random() * answers.length)], ...wrong].sort(() => Math.random() - 0.5);
  return { text: pick.t, kind: pick.k, answers, options };
}

function Quiz() {
  const [q, setQ] = useState<Q>(makeQ);
  const [chosen, setChosen] = useState<number | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const answer = (n: number) => {
    if (chosen != null) return;
    setChosen(n);
    setScore((s) => ({ right: s.right + (q.answers.includes(n) ? 1 : 0), total: s.total + 1 }));
  };
  const ok = chosen != null && q.answers.includes(chosen);
  return (
    <div className="space-y-3">
      <div className="flex items-center text-sm text-[var(--mute)]">
        <span className="flex-1">題目都來自 SOP，熟悉每個工作站負責什麼</span>
        <span className="font-semibold text-[var(--ink)]">答對 {score.right}/{score.total}</span>
      </div>
      <div className="rounded-xl bg-[#2B4A36] p-4 text-white">
        <div className="text-xs text-white/70">{q.kind}</div>
        <div className="mt-1 text-lg font-bold">「{q.text}」</div>
        <div className="mt-2 text-sm text-white/80">這是哪個工作站要負責的？</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {q.options.map((n) => {
          const s = stations[n - 1];
          const state = chosen == null ? "" : q.answers.includes(n) ? "border-emerald-600 bg-emerald-50" : chosen === n ? "border-red-500 bg-red-50" : "opacity-60";
          return (
            <button key={n} onClick={() => answer(n)} className={`min-h-14 rounded-xl border-2 border-[var(--line)] bg-white px-2 text-sm font-semibold ${state}`}>
              {s.icon} 第{CN[n - 1]}站・{s.name}
            </button>
          );
        })}
      </div>
      {chosen != null && (
        <div className={`rounded-xl p-3 text-sm ${ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
          {ok ? "答對了！" : "再想想～"}正確答案：{q.answers.map((n) => `第${CN[n - 1]}站・${stations[n - 1].name}`).join("、")}
          {q.answers.length > 1 && "（好幾站都要會）"}
          <button className="btn-primary mt-2 w-full" onClick={() => { setQ(makeQ()); setChosen(null); }}>下一題</button>
        </div>
      )}
    </div>
  );
}

/** 等級階梯：生手 → 熟手 → 教練 */
function Ladder({ level }: { level: Level }) {
  const order: Level[] = ["learner", "skilled", "coach"];
  const at = order.indexOf(level);
  return (
    <div className="flex items-center gap-1">
      {order.map((l, i) => (
        <div key={l} className="flex flex-1 items-center gap-1">
          {i > 0 && <div className={`h-0.5 flex-1 ${i <= at ? "bg-[#2B4A36]" : "bg-gray-200"}`} />}
          <div className={`rounded-full px-3 py-1 text-xs font-bold ${i === at ? "bg-[#2B4A36] text-white" : i < at ? "bg-[#2B4A36]/15 text-[#2B4A36]" : "bg-gray-100 text-gray-400"}`}>{LEVELS[l]}</div>
        </div>
      ))}
    </div>
  );
}

/** 學習進度：自評每個培訓項目、填實習天數與心得、送出給店長審核 */
function Progress({ st, mine, onChange }: { st: Station; mine: Mine; onChange: (m: Mine) => void }) {
  const toast = useToast();
  const [m, setM] = useState(mine);
  const [saved, setSaved] = useState<"" | "saving" | "ok" | "err">("");
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => setM(mine), [mine]);
  const save = (next: Mine) => {
    setM(next); setSaved("saving");
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      api("saveTraining", { station: st.key, checks: next.checks, days: next.days, note: next.note })
        .then(() => { setSaved("ok"); onChange(next); }).catch((e) => { setSaved("err"); toast((e as Error).message, "err"); });
    }, 600);
  };
  const cycle = (i: number) => save({ ...m, checks: { ...m.checks, [i]: ((m.checks[i] ?? 0) + 1) % 3 } });
  const done = st.items.filter((_, i) => m.checks[i] === 2).length;
  const practicing = st.items.filter((_, i) => m.checks[i] === 1).length;
  const pending = m.last?.status === "pending";
  const want: Level | null = m.level === "learner" ? "skilled" : m.level === "skilled" ? "coach" : null;
  const submit = async () => {
    if (want === "skilled" && done < st.items.length && !confirm(`還有 ${st.items.length - done} 項沒有勾「會了」，確定要送出嗎？店長會看到你的自評。`)) return;
    setBusy(true);
    try {
      clearTimeout(timer.current);
      await api("saveTraining", { station: st.key, checks: m.checks, days: m.days, note: m.note });
      const r = await api("submitTraining", { station: st.key, level: want });
      toast(r.notified.sent ? "已送出，已通知店長審核" : "已送出（通知店長失敗，請另外告知店長）", r.notified.sent ? "ok" : "err");
      const next = { ...m, last: { id: r.review.id, request_level: want!, status: "pending", reviewer_name: null, review_note: "", reviewed_at: null, created_at: r.review.created_at } };
      setM(next); onChange(next);
    } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  const cancel = async () => {
    if (!m.last || !confirm("取消這次的認證申請？")) return;
    try { await api("cancelTraining", { id: m.last.id }); const next = { ...m, last: null }; setM(next); onChange(next); toast("已取消申請"); }
    catch (e) { toast((e as Error).message, "err"); }
  };
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-gray-50 p-3">
        <div className="mb-2 flex items-center text-xs text-[var(--mute)]"><span className="flex-1">我在這一站的等級</span>{m.level === "coach" && <Award size={16} className="text-amber-600" />}</div>
        <Ladder level={m.level} />
      </div>
      <div className="flex items-center gap-2 text-sm">
        <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-gray-100">
          <div className="h-full bg-emerald-600 transition-all" style={{ width: `${(done / st.items.length) * 100}%` }} />
          <div className="h-full bg-amber-400 transition-all" style={{ width: `${(practicing / st.items.length) * 100}%` }} />
        </div>
        <b>{done}/{st.items.length}</b>
      </div>
      <div className="flex items-center text-xs text-[var(--mute)]">
        <span className="flex-1">點一下切換：還不會 → 練習中 → 會了</span>
        <span>{saved === "saving" ? "儲存中…" : saved === "ok" ? "✓ 已儲存" : saved === "err" ? "儲存失敗" : ""}</span>
      </div>
      {st.items.map((t, i) => {
        const v = m.checks[i] ?? 0;
        return (
          <button key={i} onClick={() => cycle(i)} disabled={pending}
            className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm disabled:opacity-70 ${v === 2 ? "border-emerald-200 bg-emerald-50" : v === 1 ? "border-amber-200 bg-amber-50/60" : "border-[var(--line)] bg-white"}`}>
            <span className="w-6 shrink-0 text-xs font-bold text-[var(--mute)]">{String(i + 1).padStart(2, "0")}</span>
            <span className="flex-1">{t}</span>
            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-bold ${STATE[v].cls}`}>{v === 2 && <Check size={12} className="-mt-0.5 mr-0.5 inline" strokeWidth={3} />}{STATE[v].t}</span>
          </button>
        );
      })}
      {st.incomplete && <div className="rounded-xl bg-amber-50 p-2 text-xs text-amber-800">這一站的培訓項目還沒補完，店長補上後清單會自動增加。</div>}

      <div className="card space-y-3 border-[#2B4A36]/30 bg-[#F6F9F6]">
        <div className="font-bold text-[#2B4A36]">我的學習紀錄</div>
        <div><label className="label">在這一站已實習幾天</label><NumInput value={m.days} min={0} max={999} unit="天" onChange={(v) => save({ ...m, days: v ?? 0 })} /></div>
        <div><label className="label">自我評語（做得好的、還需要加強的，最多 500 字）</label>
          <textarea className="input min-h-24 py-2" maxLength={500} disabled={pending} value={m.note} placeholder="例如：尖峰時段還會手忙腳亂，鋼杯順序需要再練習" onChange={(e) => save({ ...m, note: e.target.value })} /></div>
        {m.last?.status === "returned" && (
          <div className="rounded-xl bg-red-50 p-3 text-sm text-red-800"><b>上次{LEVELS[m.last.request_level]}認證沒有通過</b>（{m.last.reviewer_name}）<div className="mt-1">需要加強：{m.last.review_note}</div><div className="mt-1 text-xs">練習後可以再送出一次。</div></div>
        )}
        {m.last?.status === "approved" && m.last.review_note && (
          <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"><b>店長回饋</b>（{m.last.reviewer_name}）<div className="mt-1">{m.last.review_note}</div></div>
        )}
        {pending ? (
          <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <b>已送出「{LEVELS[m.last!.request_level]}」認證申請，等店長審核中</b>
            <div className="mt-1 text-xs">審核期間不能修改清單。</div>
            <button className="mt-2 text-sm font-semibold text-red-600" onClick={cancel}>取消申請</button>
          </div>
        ) : want ? (
          <button className="btn-primary w-full" disabled={busy || done === 0} onClick={submit}>
            <Send size={18} />{busy ? "送出中…" : `送出給店長審核（申請${LEVELS[want]}）`}
          </button>
        ) : <div className="rounded-xl bg-amber-50 p-3 text-center text-sm font-bold text-amber-800">🏅 你已經是這一站的教練，可以帶新人了！</div>}
        {!pending && want && done === 0 && <div className="text-center text-xs text-[var(--mute)]">先在上面的清單勾選你已經會的項目</div>}
        <div className="text-xs text-[var(--mute)]">熟手＝可以獨立作業這一站；教練＝可以教新人。店長依「考核重點」審核，通過後才會升級。</div>
      </div>
    </div>
  );
}

export default function Sop({ me }: { me: Me }) {
  const initial = Number(new URLSearchParams(location.search).get("s"));
  const [no, setNo] = useState(initial >= 1 && initial <= stations.length ? initial : 1);
  const [tab, setTab] = useState<Tab>("progress");
  const [img, setImg] = useState(false);
  const [mine, setMine] = useState<Mine[] | null>(null);
  const [err, setErr] = useState("");
  const load = () => { setErr(""); api<Mine[]>("trainingMine").then(setMine).catch((e) => setErr(e.message)); };
  useEffect(load, []);
  const s = stations[no - 1];
  const my = useMemo(() => mine?.find((x) => x.station === s.key), [mine, s.key]);
  const pick = (n: number) => { setNo(n); setTab("progress"); const u = new URL(location.href); u.searchParams.set("s", String(n)); history.replaceState(null, "", u); scrollTo(0, 0); };
  const lvOf = (k: string) => mine?.find((x) => x.station === k)?.level ?? "learner";

  return (
    <Page title="工作站學習進度">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {stations.map((st) => (
          <button key={st.no} onClick={() => pick(st.no)} aria-pressed={st.no === no}
            className={`shrink-0 rounded-xl border-2 px-3 py-1.5 text-left ${st.no === no ? "border-[#2B4A36] bg-[#2B4A36] text-white" : "border-[var(--line)] bg-white"}`}>
            <div className="text-[10px] font-semibold opacity-70">第{CN[st.no - 1]}站</div>
            <div className="text-sm font-bold">{st.icon} {st.name}</div>
            {mine && <div className={`mt-0.5 inline-block rounded px-1.5 text-[10px] font-bold ${st.no === no ? "bg-white/20 text-white" : LV_CLS[lvOf(st.key)]}`}>{LEVELS[lvOf(st.key)]}</div>}
          </button>
        ))}
      </div>

      <div className="card space-y-3">
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <div className="text-xs font-bold text-[#C66A48]">第{CN[s.no - 1]}工作站</div>
            <h2 className="text-2xl font-black text-[#2B4A36]">{s.icon} {s.name}</h2>
          </div>
          <button className="btn-ghost h-9 min-h-9 px-2 text-xs" onClick={() => setImg(true)}><ImageIcon size={16} />重點圖</button>
        </div>
        <div className="rounded-xl bg-[#EEF3EE] p-3 text-sm"><b className="text-[#2B4A36]">工作站目標</b><div className="mt-1">{s.goal}</div></div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="chip bg-gray-100 text-gray-700">培訓項目 {s.items.length} 項</span>
          <span className="chip bg-[#C66A48]/10 text-[#C66A48]">建議實習 {s.days || "待補"}</span>
        </div>
        <div className="grid grid-cols-3 gap-1 text-center text-[11px] text-[#2B4A36]">
          {["① 看 SOP 溫習", "② 上線實作", "③ 店長考核修正"].map((t) => <div key={t} className="rounded-lg bg-[#2B4A36]/5 py-1.5 font-semibold">{t}</div>)}
        </div>

        <div className="flex gap-1 rounded-xl bg-gray-100 p-1">
          {TABS.map(([k, t]) => (
            <button key={k} onClick={() => setTab(k)} className={`flex-1 rounded-lg py-2 text-xs font-semibold ${tab === k ? "bg-white text-[#2B4A36] shadow" : "text-[var(--mute)]"}`}>{t}</button>
          ))}
        </div>

        {tab === "progress" && (err ? <ErrorBox text={err} retry={load} /> : !my ? <Spinner /> : (
          <Progress key={s.key} st={s} mine={my} onChange={(m) => setMine((list) => list!.map((x) => (x.station === m.station ? m : x)))} />
        ))}
        {tab === "errors" && (s.errors.length ? (
          <div className="space-y-2">
            <div className="text-xs text-[var(--mute)]">新人最常犯的錯，實作前先看一遍，做的時候特別注意。</div>
            {s.errors.map((t) => <div key={t} className="flex items-center gap-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm"><X size={18} className="shrink-0 text-red-600" />{t}</div>)}
          </div>
        ) : <div className="text-sm text-[var(--mute)]">內容待補</div>)}
        {tab === "checks" && (s.checks.length ? (
          <div className="space-y-2">
            <div className="text-xs text-[var(--mute)]">店長會依這些重點考核，通過後才能升級。</div>
            {s.checks.map((t) => <div key={t} className="flex items-center gap-3 rounded-xl bg-[#EEF3EE] px-3 py-2.5 text-sm"><Check size={18} className="shrink-0 text-[#2B4A36]" />{t}</div>)}
          </div>
        ) : <div className="text-sm text-[var(--mute)]">內容待補</div>)}
        {tab === "quiz" && <Quiz />}
      </div>
      <div className="text-center text-xs text-[var(--mute)]">{me.employee?.name}・學習紀錄會存在小幫手，店長在後台看得到</div>

      {img && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black" onClick={() => setImg(false)}>
          <div className="flex h-14 shrink-0 items-center justify-end px-2 text-white"><button className="flex h-11 w-11 items-center justify-center" aria-label="關閉"><X size={24} /></button></div>
          <div className="flex-1 overflow-auto"><img src={`/sop/s${s.no}.jpg?v=3`} alt={`${s.name}重點`} className="mx-auto block w-full max-w-xl" /></div>
        </div>
      )}
    </Page>
  );
}
