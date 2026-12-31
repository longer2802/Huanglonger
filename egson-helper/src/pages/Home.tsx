import { Clock, CalendarDays, ClipboardList, BookOpen, Gift, LayoutGrid, ShieldCheck } from "lucide-react";
import type { Me } from "../App";
import { go, FLAG } from "../ui";

const ITEMS = [
  { path: "/checkin", label: "打卡", icon: Clock, color: "#0F766E" },
  { path: "/leave", label: "請假", icon: CalendarDays, color: "#EA580C" },
  { path: "/records", label: "我的紀錄", icon: ClipboardList, color: "#2563EB" },
  { path: "/rules", label: "艾格森の小約定", icon: BookOpen, color: "#7C3AED" },
  { path: "/rewards", label: "獎勵活動", icon: Gift, color: "#DB2777" },
  { path: "/more", label: "更多功能", icon: LayoutGrid, color: "#475569" },
];

export default function Home({ me }: { me: Me }) {
  const e = me.employee!;
  const a = me.attendance;
  const isMgr = e.role === "owner" || e.role === "manager";
  const todo = (me.pending?.leaves ?? 0) + (me.pending?.employees ?? 0);
  return (
    <div className="mx-auto min-h-dvh max-w-xl p-4 pb-10">
      <div className="mb-4 flex items-center gap-3 pt-2">
        <img src="/icon.svg" alt="" className="h-11 w-11" />
        <div>
          <div className="text-xs text-[var(--mute)]">艾格森小幫手</div>
          <div className="text-lg font-bold">{e.name} 你好</div>
        </div>
        <span className="chip ml-auto bg-[var(--brand)]/10 text-[var(--brand)]">{e.roleLabel}</span>
      </div>
      <button className="card mb-4 w-full text-left" onClick={() => go("/checkin")}>
        <div className="text-sm text-[var(--mute)]">今天 {me.today.slice(5).replace("-", "/")}{me.store ? `・${me.store.name}` : ""}{me.plan?.source === "schedule" ? (me.plan.unscheduled ? "・今天排班表上沒有你的班" : `・今天的班 ${me.plan.text}`) : me.shift ? `・${me.shift.name} ${me.shift.start_time}–${me.shift.end_time}` : ""}</div>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {(["in", "out"] as const).map((k) => {
            const r = a?.[k];
            return (
              <div key={k} className="rounded-xl bg-[var(--bg)] p-3">
                <div className="text-xs text-[var(--mute)]">{k === "in" ? "上班" : "下班"}</div>
                <div className="text-2xl font-bold tabular-nums">{r ? r.time : "--:--"}</div>
                {r && <span className={`chip ${FLAG[r.flag]?.cls}`}>{FLAG[r.flag]?.text}</span>}
              </div>
            );
          })}
        </div>
      </button>
      {isMgr && (
        <button className="card mb-4 flex w-full items-center gap-3 text-left" onClick={() => go("/admin")}>
          <ShieldCheck className="text-[var(--brand)]" />
          <div className="flex-1 font-semibold">店長後台</div>
          {todo > 0 && <span className="chip bg-red-600 text-white">{todo} 件待處理</span>}
        </button>
      )}
      <div className="grid grid-cols-3 gap-3">
        {ITEMS.map(({ path, label, icon: Icon, color }) => (
          <button key={path} onClick={() => go(path)} className="card flex aspect-square flex-col items-center justify-center gap-2 p-2 active:scale-[.97]">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background: color + "18", color }}><Icon size={26} /></span>
            <span className={`whitespace-nowrap font-semibold ${label.length > 5 ? "text-[13px] tracking-tight" : "text-sm"}`}>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
