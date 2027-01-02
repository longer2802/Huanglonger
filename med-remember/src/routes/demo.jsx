import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, Clock3, FlaskConical, HelpCircle, Phone, Pill } from "lucide-react";
import BigButton from "@/components/BigButton";
import Avatar from "@/components/Avatar";
import { Card } from "@/components/Page";
import { ActionTile, NextDoseHero, Timeline } from "@/components/HomeParts";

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
      <p className="flex items-center gap-2 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-base font-semibold text-warn-strong"><FlaskConical className="h-5 w-5 shrink-0" />示範模式：全部是虛構資料，不會儲存、不會發送推播</p>
      <header className="flex items-center gap-3.5">
        <Avatar id="grandpa" size={56} />
        <div><p className="text-[28px] font-bold leading-tight">午安，王爸爸！</p><p className="mt-0.5 text-lg text-muted-foreground">這是示範用的一天</p></div>
      </header>
      <NextDoseHero time={ev.time} label={ev.label} status={ev.status} countdown={ev.status === "confirmed" ? "這次已記錄服用" : "示範：點下方按鈕試試看"}
        meds={ev.items.filter((i) => i.s !== "taken").map((i) => ({ id: i.n, name: i.n, dose: i.d }))}
        done={all.filter((i) => i.s === "taken").length} total={all.length} />
      <div className="grid gap-3">
        <BigButton icon={CheckCircle2} tone="ok" className="min-h-[68px] text-xl" onClick={() => set("confirmed", "taken")} disabled={ev.status === "confirmed"}>我已經吃好了</BigButton>
        <div className="grid grid-cols-2 gap-3">
          <ActionTile icon={Pill} onClick={() => {}}>查看現在要吃的藥</ActionTile>
          <ActionTile icon={Clock3} accent="gold" onClick={() => set("waiting")}>稍後再提醒</ActionTile>
          <ActionTile icon={HelpCircle} accent="care" onClick={() => set("uncertain", "uncertain")}>我不確定有沒有吃</ActionTile>
          <ActionTile icon={Phone} onClick={() => {}}>聯絡家人</ActionTile>
        </div>
      </div>
      <Card>
        <h2 className="mb-4 text-xl font-bold">今日用藥時間軸（點選切換）</h2>
        <Timeline events={evs} currentId={cur} onSelect={setCur} />
      </Card>
      <Link to="/" className="block text-center text-lg font-semibold text-primary underline">離開示範，回到首頁</Link>
    </main>
  );
}
