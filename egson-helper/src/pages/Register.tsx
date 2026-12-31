import { useState } from "react";
import type { Me } from "../App";
import { api } from "../api";
import { Page, ErrorBox } from "../ui";

export default function Register({ me, reload }: { me: Me; reload: () => void }) {
  const [name, setName] = useState(me.lineName ?? "");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const e = me.employee;
  if (e?.status === "pending")
    return (
      <Page title="等待開通" back={false}>
        <div className="card space-y-2">
          <div className="text-lg font-bold">{e.name}，已收到你的綁定申請</div>
          <p className="text-[var(--mute)]">店長開通並指派店面後，LINE 會通知你，就可以開始打卡和請假。</p>
          <button className="btn-ghost w-full" onClick={reload}>重新整理</button>
        </div>
      </Page>
    );
  if (e?.status === "inactive")
    return <Page title="帳號已停用" back={false}><ErrorBox text="你的小幫手帳號已停用，如有疑問請洽店長。" /></Page>;
  const submit = async () => {
    setBusy(true);
    setErr("");
    try {
      await api("register", { name, phone, code });
      reload();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title="員工綁定" back={false}>
      <div className="card space-y-4">
        <p className="text-[var(--mute)]">第一次使用請填寫資料，送出後由店長開通。</p>
        <div><label className="label">姓名（請填本名）</label><input className="input" value={name} onChange={(x) => setName(x.target.value)} maxLength={30} /></div>
        <div><label className="label">手機（選填）</label><input className="input" inputMode="tel" value={phone} onChange={(x) => setPhone(x.target.value)} maxLength={20} /></div>
        {showCode ? (
          <div><label className="label">管理員設定碼</label><input className="input" value={code} onChange={(x) => setCode(x.target.value)} autoComplete="off" /></div>
        ) : (
          <button className="text-sm text-[var(--mute)] underline" onClick={() => setShowCode(true)}>我是老闆（第一次設定）</button>
        )}
        {err && <ErrorBox text={err} />}
        <button className="btn-primary w-full" disabled={busy || !name.trim()} onClick={submit}>{busy ? "送出中…" : "送出綁定"}</button>
      </div>
      <p className="px-1 text-xs text-[var(--mute)]">小幫手只會記錄你的姓名、手機、打卡時間與位置、請假紀錄，僅供艾格森出勤管理使用。打卡位置只在按下打卡時讀取一次。</p>
    </Page>
  );
}
