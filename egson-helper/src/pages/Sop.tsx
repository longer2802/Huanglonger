import { useEffect, useMemo, useState } from "react";
import { Check, X, Search, Image as ImageIcon, RotateCcw } from "lucide-react";
import type { Me } from "../App";
import { Page } from "../ui";
import { SOP, type SopStation as Station } from "../../api/_lib/sop-data";

const stations = SOP.stations;
const CN = "一二三四五六七八九";
type Tab = "items" | "errors" | "checks" | "quiz";
const TABS: [Tab, string][] = [["items", "培訓清單"], ["errors", "常見錯誤"], ["checks", "考核重點"], ["quiz", "小測驗"]];

/** 自我檢核只存在這支手機（給自己溫習用，正式認證以店長考核為準） */
function useProgress(empId: string) {
  const key = `egson-sop-${empId}`;
  const [done, setDone] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch { return {}; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(done)); } catch { /* 無痕模式存不了就算了 */ } }, [key, done]);
  const toggle = (k: string) => setDone((p) => ({ ...p, [k]: !p[k] }));
  const reset = (no: number) => setDone((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith(`${no}-`))));
  const pct = (s: Station) => Math.round((s.items.filter((_, i) => done[`${s.no}-${i}`]).length / s.items.length) * 100);
  return { done, toggle, reset, pct };
}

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

export default function Sop({ me }: { me: Me }) {
  const initial = Number(new URLSearchParams(location.search).get("s"));
  const [no, setNo] = useState(initial >= 1 && initial <= stations.length ? initial : 1);
  const [tab, setTab] = useState<Tab>("items");
  const [q, setQ] = useState("");
  const [img, setImg] = useState(false);
  const p = useProgress(me.employee?.id ?? "me");
  const s = stations[no - 1];
  const found = useMemo(() => {
    const k = q.trim();
    if (!k) return [];
    return stations.flatMap((st) => [
      ...st.items.map((t) => ({ st, t, k: "培訓" })), ...st.errors.map((t) => ({ st, t, k: "錯誤" })), ...st.checks.map((t) => ({ st, t, k: "考核" })),
    ]).filter((x) => x.t.includes(k)).slice(0, 30);
  }, [q]);
  const pick = (n: number) => { setNo(n); setTab("items"); const u = new URL(location.href); u.searchParams.set("s", String(n)); history.replaceState(null, "", u); };
  const doneCount = s.items.filter((_, i) => p.done[`${s.no}-${i}`]).length;

  return (
    <Page title="新人培訓 SOP">
      <div className="rounded-2xl bg-[#2B4A36] p-4 text-white">
        <div className="text-xs font-semibold text-[#F2B9A1]">艾格森蛋餅｜工作站認證制度</div>
        <div className="mt-2 flex flex-wrap items-center gap-1 text-sm font-semibold">
          {["不會", "會做", "做好", "獨立作業", "教導新人"].map((t, i) => (
            <span key={t} className="flex items-center gap-1">{i > 0 && <span className="text-white/50">→</span>}<span className="rounded-full bg-white/15 px-2 py-0.5">{t}</span></span>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          {[["1", "先看清單溫習"], ["2", "上線實際操作"], ["3", "店長回饋修正"]].map(([n, t]) => (
            <div key={n} className="rounded-xl bg-white/10 px-1 py-2"><div className="text-lg font-black text-[#F2B9A1]">{n}</div>{t}</div>
          ))}
        </div>
      </div>

      <label className="relative block">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--mute)]" />
        <input className="input pl-9" placeholder="搜尋，例如：效期、客製化、胡椒" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {q.trim() && (
        <div className="card space-y-1 p-3">
          {found.length === 0 ? <div className="text-sm text-[var(--mute)]">找不到「{q}」</div> : found.map((x, i) => (
            <button key={i} className="flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left text-sm active:bg-gray-100" onClick={() => { pick(x.st.no); setTab(x.k === "錯誤" ? "errors" : x.k === "考核" ? "checks" : "items"); setQ(""); }}>
              <span className="chip shrink-0 bg-[#2B4A36]/10 text-[#2B4A36]">第{CN[x.st.no - 1]}站</span>
              <span className="flex-1">{x.t}</span><span className="text-xs text-[var(--mute)]">{x.k}</span>
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-4 gap-2">
        {stations.map((st) => {
          const pc = p.pct(st);
          return (
            <button key={st.no} onClick={() => pick(st.no)} aria-pressed={st.no === no}
              className={`rounded-xl border-2 px-1 py-2 text-center ${st.no === no ? "border-[#2B4A36] bg-[#2B4A36] text-white" : "border-[var(--line)] bg-white"}`}>
              <div className="text-xl leading-none">{st.icon}</div>
              <div className="mt-1 text-[11px] font-bold leading-tight">{st.name}</div>
              <div className={`mt-1 h-1.5 overflow-hidden rounded-full ${st.no === no ? "bg-white/25" : "bg-gray-100"}`}><div className={`h-full ${pc === 100 ? "bg-emerald-400" : "bg-[#C66A48]"}`} style={{ width: `${pc}%` }} /></div>
            </button>
          );
        })}
      </div>

      <div className="card space-y-3">
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <div className="text-xs font-bold text-[#C66A48]">第{CN[s.no - 1]}工作站</div>
            <h2 className="text-2xl font-black text-[#2B4A36]">{s.icon} {s.name}</h2>
          </div>
          <button className="btn-ghost h-9 min-h-9 px-2 text-xs" onClick={() => setImg(true)}><ImageIcon size={16} />重點圖</button>
        </div>
        <div className="rounded-xl bg-[#EEF3EE] p-3 text-sm"><b className="text-[#2B4A36]">培訓目標</b><div className="mt-1">{s.goal}</div></div>
        <div className="flex gap-2 text-xs">
          <span className="chip bg-[#C66A48]/10 text-[#C66A48]">建議實習 {s.days || "待補"}</span>
          <span className="chip bg-gray-100 text-gray-700">培訓項目 {s.items.length} 項</span>
        </div>
        {s.incomplete && <div className="rounded-xl bg-amber-50 p-2 text-xs text-amber-800">這一站的資料還沒補完（培訓項目 24 之後、常見錯誤、考核重點、實習時間），店長補上後會更新。</div>}

        <div className="flex gap-1 rounded-xl bg-gray-100 p-1">
          {TABS.map(([k, t]) => (
            <button key={k} onClick={() => setTab(k)} className={`flex-1 rounded-lg py-2 text-xs font-semibold ${tab === k ? "bg-white text-[#2B4A36] shadow" : "text-[var(--mute)]"}`}>{t}</button>
          ))}
        </div>

        {tab === "items" && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100"><div className="h-full bg-[#C66A48] transition-all" style={{ width: `${p.pct(s)}%` }} /></div>
              <b>{doneCount}/{s.items.length}</b>
              {doneCount > 0 && <button className="text-[var(--mute)]" onClick={() => confirm("清除這一站的勾選？") && p.reset(s.no)} aria-label="清除勾選"><RotateCcw size={16} /></button>}
            </div>
            <div className="text-xs text-[var(--mute)]">學會一項就勾「我會了」。勾選只存在你這支手機，給自己溫習用；正式認證以店長考核為準。</div>
            {s.items.map((t, i) => {
              const k = `${s.no}-${i}`, on = !!p.done[k];
              return (
                <button key={k} onClick={() => p.toggle(k)} className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm ${on ? "border-emerald-200 bg-emerald-50" : "border-[var(--line)] bg-white"}`}>
                  <span className="w-6 shrink-0 text-xs font-bold text-[var(--mute)]">{String(i + 1).padStart(2, "0")}</span>
                  <span className={`flex-1 ${on ? "text-emerald-800" : ""}`}>{t}</span>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-300"}`}>{on && <Check size={14} strokeWidth={3} />}</span>
                </button>
              );
            })}
          </div>
        )}
        {tab === "errors" && (s.errors.length ? (
          <div className="space-y-2">
            <div className="text-xs text-[var(--mute)]">新人最常犯的錯，實作前先看一遍，做的時候特別注意。</div>
            {s.errors.map((t) => <div key={t} className="flex items-center gap-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm"><X size={18} className="shrink-0 text-red-600" />{t}</div>)}
          </div>
        ) : <div className="text-sm text-[var(--mute)]">內容待補</div>)}
        {tab === "checks" && (s.checks.length ? (
          <div className="space-y-2">
            <div className="text-xs text-[var(--mute)]">店長會依這些重點考核，通過後才能獨立作業這一站。</div>
            {s.checks.map((t) => <div key={t} className="flex items-center gap-3 rounded-xl bg-[#EEF3EE] px-3 py-2.5 text-sm"><Check size={18} className="shrink-0 text-[#2B4A36]" />{t}</div>)}
          </div>
        ) : <div className="text-sm text-[var(--mute)]">內容待補</div>)}
        {tab === "quiz" && <Quiz />}
      </div>

      {img && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black" onClick={() => setImg(false)}>
          <div className="flex h-14 shrink-0 items-center justify-end px-2 text-white"><button className="flex h-11 w-11 items-center justify-center" aria-label="關閉"><X size={24} /></button></div>
          <div className="flex-1 overflow-auto"><img src={`/sop/s${s.no}.jpg`} alt={`${s.name}重點`} className="mx-auto block w-full max-w-xl" /></div>
        </div>
      )}
    </Page>
  );
}
