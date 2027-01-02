import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, Clock3, FlaskConical, HelpCircle, Pill } from "lucide-react";
import BigButton from "@/components/BigButton";
import StatusPill from "@/components/StatusPill";

export const Route = createFileRoute("/demo")({ head: () => ({ meta: [{ title: "示範模式｜藥記得" }] }), component: Demo });

// 虛構示範資料：只存在這個頁面的記憶體中，不寫入資料庫、不發送推播
const SEED = [
  { id: "d1", time: "08:00", label: "早餐後", status: "confirmed", items: [{ n: "示範降壓藥 A", d: "1 顆", s: "taken" }, { n: "示範維生素 B", d: "1 顆", s: "taken" }] },
  { id: "d2", time: "12:30", label: "午餐後", status: "waiting", items: [{ n: "示範胃藥 C", d: "1 包", s: "pending" }] },
  { id: "d3", time: "18:30", label: "晚餐後", status: "upcoming", items: [{ n: "示範降壓藥 A", d: "1 顆", s: "pending" }, { n: "示範降血糖藥 D", d: "半顆", s: "pending" }] },
  { id: "d4", time: "21:30", label: "睡前", status: "upcoming", items: [{ n: "示範安眠藥 E", d: "1 顆", s: "pending" }] },
];

function Demo() {
  const [evs, setEvs] = useState(SEED);
  const [cur, setCur] = useState("d2");
  const ev = evs.find((e) => e.id === cur);
  const set = (status, s) => setEvs((list) => list.map((e) => (e.id === cur ? { ...e, status, items: e.items.map((i) => ({ ...i, s: s || i.s })) } : e)));
  const all = evs.flatMap((e) => e.items);
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 pb-16 pt-4">
      <p className="flex items-center gap-2 rounded-2xl bg-warn px-4 py-3 text-lg font-bold text-foreground"><FlaskConical className="h-6 w-6" />示範模式：全部是虛構資料，不會儲存、不會發送推播</p>
      <p className="text-3xl font-bold">午安，王爸爸！</p>
      <section className="rounded-2xl border border-border/80 bg-card shadow-card p-5">
        <p className="text-lg text-muted-foreground">現在要確認的用藥</p>
        <div className="flex items-end gap-3"><span className="text-[44px] font-black text-primary">{ev.time}</span><span className="pb-1 text-xl font-semibold">{ev.label}</span><StatusPill status={ev.status} big /></div>
        <ul className="mt-2 space-y-1 text-xl">{ev.items.map((i) => <li key={i.n} className="flex items-center gap-2"><Pill className="h-6 w-6 text-primary" />{i.n} <span className="text-muted-foreground">{i.d}</span></li>)}</ul>
        <p className="mt-3 text-lg">今日進度 {all.filter((i) => i.s === "taken").length} / {all.length} 項</p>
      </section>
      <div className="grid gap-3">
        <BigButton icon={CheckCircle2} tone="ok" onClick={() => set("confirmed", "taken")} disabled={ev.status === "confirmed"}>我已經吃好了</BigButton>
        <div className="grid grid-cols-2 gap-3">
          <BigButton icon={Clock3} tone="soft" onClick={() => set("waiting")}>稍後再提醒</BigButton>
          <BigButton icon={HelpCircle} tone="care" onClick={() => set("uncertain", "uncertain")}>我不確定有沒有吃</BigButton>
        </div>
      </div>
      <section className="rounded-2xl border border-border/80 bg-card shadow-card p-5">
        <h2 className="mb-2 text-xl font-bold">今日用藥時間軸（點選切換）</h2>
        <ol className="space-y-2">{evs.map((e) => <li key={e.id}><button type="button" onClick={() => setCur(e.id)} className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${e.id === cur ? "ring-2 ring-primary" : ""}`}><span className="w-16 text-2xl font-bold">{e.time}</span><span className="flex-1 text-lg">{e.label}</span><StatusPill status={e.status} /></button></li>)}</ol>
      </section>
      <Link to="/" className="block text-center text-lg font-bold text-primary underline">離開示範，回到首頁</Link>
    </main>
  );
}
