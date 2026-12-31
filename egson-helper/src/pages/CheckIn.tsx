import { useState } from "react";
import { MapPin, LogIn, LogOut, CheckCircle2 } from "lucide-react";
import type { Me } from "../App";
import { api, getPosition } from "../api";
import { Page, ErrorBox, FLAG, useToast } from "../ui";

export default function CheckIn({ me, reload }: { me: Me; reload: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<"" | "in" | "out">("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState<null | { kind: string; time: string; flag: string; storeName: string; distance: number }>(null);
  const a = me.attendance;
  const next: "in" | "out" = a?.in && !a.out ? "out" : "in";
  const finished = !!(a?.in && a?.out);

  const punch = async (kind: "in" | "out") => {
    setBusy(kind);
    setErr("");
    try {
      const pos = await getPosition();
      const r = await api("checkIn", { kind, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
      setDone({ kind, ...r });
      toast(`${kind === "in" ? "上班" : "下班"}打卡成功 ${r.time}`);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  if (!me.store) return <Page title="打卡"><ErrorBox text="你還沒被指派到店面，請店長在「店長後台 → 員工」設定。" /></Page>;
  return (
    <Page title="打卡">
      <div className="card">
        <div className="flex items-center gap-2 text-[var(--mute)]"><MapPin size={18} />{me.store.name}・需在店面 {me.store.radius_m} 公尺內</div>
        {me.plan?.source === "schedule"
          ? <div className="mt-1 text-sm text-[var(--mute)]">{me.plan.unscheduled ? "今天排班表上沒有你的班，打卡會照常記錄" : `今天的班（排班表）：${me.plan.text}（遲到寬限 ${me.plan.grace} 分鐘）`}</div>
          : me.shift && <div className="mt-1 text-sm text-[var(--mute)]">{me.shift.name} {me.shift.start_time}–{me.shift.end_time}（遲到寬限 {me.shift.grace_min} 分鐘）</div>}
        <div className="mt-3 grid grid-cols-2 gap-3">
          {(["in", "out"] as const).map((k) => (
            <div key={k} className="rounded-xl bg-[var(--bg)] p-3">
              <div className="text-xs text-[var(--mute)]">{k === "in" ? "上班" : "下班"}</div>
              <div className="text-2xl font-bold tabular-nums">{a?.[k]?.time ?? "--:--"}</div>
              {a?.[k] && <span className={`chip ${FLAG[a[k]!.flag]?.cls}`}>{FLAG[a[k]!.flag]?.text}</span>}
            </div>
          ))}
        </div>
      </div>

      {done && (
        <div className="card flex items-center gap-3 border-emerald-300 bg-emerald-50">
          <CheckCircle2 className="text-emerald-600" size={32} />
          <div>
            <div className="font-bold">{done.kind === "in" ? "上班" : "下班"}打卡成功 {done.time}</div>
            <div className="text-sm text-[var(--mute)]">{done.storeName}・距離約 {done.distance} 公尺・{FLAG[done.flag]?.text}</div>
          </div>
        </div>
      )}
      {err && <ErrorBox text={err} />}

      {finished ? (
        <div className="card text-center text-[var(--mute)]">今天的上下班卡都打好了，辛苦了！</div>
      ) : (
        <button className={`${next === "in" ? "btn-primary" : "btn-accent"} h-36 w-full flex-col rounded-3xl text-2xl`} disabled={!!busy} onClick={() => punch(next)}>
          {next === "in" ? <LogIn size={36} /> : <LogOut size={36} />}
          {busy ? "定位中…" : next === "in" ? "上班打卡" : "下班打卡"}
        </button>
      )}
      <p className="text-xs leading-relaxed text-[var(--mute)]">按下打卡時才會讀取一次手機位置，用來確認你在店內。第一次使用時，LINE 會詢問是否允許定位，請選「允許」。忘記打卡請找店長補登。</p>
    </Page>
  );
}
