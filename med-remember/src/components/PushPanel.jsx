import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bell, BellOff, CheckCircle2, Send, Timer, XCircle } from "lucide-react";
import { toast } from "sonner";
import BigButton from "@/components/BigButton";
import { env, enablePush, disablePush, swStatus, registerSW } from "@/lib/push-client";
import { getPushConfig, registerPush, unregisterPush, sendTestPush, ackTestReceived, getDiagnostics } from "@/lib/server-fns";
import { fmtDateTime } from "@/lib/time";

const Row = ({ ok, label, value }) => (
  <li className="flex items-center justify-between gap-3 border-b py-2 last:border-0">
    <span className="flex items-center gap-2 text-base">{ok ? <CheckCircle2 className="h-5 w-5 text-ok" /> : <XCircle className="h-5 w-5 text-danger" />}{label}</span>
    <span className={`text-right text-base font-semibold ${ok ? "text-ok" : "text-danger-strong"}`}>{value}</span>
  </li>
);

export default function PushPanel({ onDone }) {
  const [e, setE] = useState(null);
  const [sw, setSw] = useState(null);
  const [diag, setDiag] = useState(null);
  const [busy, setBusy] = useState("");
  const cfg = useServerFn(getPushConfig), reg = useServerFn(registerPush), unreg = useServerFn(unregisterPush);
  const test = useServerFn(sendTestPush), ack = useServerFn(ackTestReceived), diagFn = useServerFn(getDiagnostics);
  const refresh = async () => { setE(env()); setSw(await swStatus()); setDiag(await diagFn().catch(() => null)); };
  useEffect(() => { registerSW().catch(() => {}).finally(refresh); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = (name, f) => async () => {
    setBusy(name);
    try { await f(); } catch (err) { toast.error(err.message || "發生錯誤"); } finally { setBusy(""); refresh(); }
  };
  const enable = run("enable", async () => { const { publicKey } = await cfg(); await enablePush(publicKey, reg); toast.success("吃藥提醒已開啟，請按「立即測試」確認"); onDone?.(); });
  const sendNow = run("now", async () => {
    const r = await test({ data: { delaySec: 0 } });
    if (!r.total) throw new Error("這個帳號還沒有任何裝置完成訂閱");
    if (r.sent) toast.success(`伺服器已送出 ${r.sent}/${r.total} 台裝置，請看通知是否出現`);
    else toast.error(`送出失敗：${r.results.map((x) => x.error || x.status).join("、")}`);
  });
  const sendLater = run("later", async () => {
    const r = await test({ data: { delaySec: 60 } });
    toast.success(r.clock?.ok ? "已排程：約 1 分鐘後送出，現在可以鎖定螢幕或關閉 App" : "已排入佇列，但伺服器定時器未啟動，需要等外部排程或重新開啟 App 才會送出");
  });
  const received = run("ack", async () => { await ack({ data: {} }); toast.success("太好了！推播已確認可用"); });

  const subscribed = !!sw?.endpoint && diag?.subs?.some((s) => s.status === "active");
  const lastTest = diag?.logs?.find((l) => l.kind === "test");
  return (
    <div className="space-y-4">
      <ul className="rounded-2xl border bg-card px-4">
        <Row ok={e?.standalone} label="已加入主畫面" value={e?.standalone ? "是" : e?.ios ? "尚未（iPhone 必要）" : "尚未"} />
        <Row ok={e?.permission === "granted"} label="通知權限" value={{ granted: "已允許", denied: "已拒絕", default: "尚未詢問", unsupported: "不支援" }[e?.permission] || "-"} />
        <Row ok={sw?.registered} label="Service Worker" value={sw?.registered ? "已註冊" : "未註冊"} />
        <Row ok={subscribed} label="推播訂閱" value={subscribed ? "已訂閱" : "未訂閱"} />
        <Row ok={lastTest?.status === "sent"} label="最近伺服器發送" value={lastTest ? `${{ sent: "成功", failed: "失敗", gone: "訂閱失效", skipped: "未送出" }[lastTest.status]} ${fmtDateTime(lastTest.at).slice(-5)}` : "尚無"} />
        <Row ok={diag?.testReceived} label="確認收到測試通知" value={diag?.testReceived ? "已確認" : "尚未"} />
      </ul>
      {e?.permission === "denied" && <p className="rounded-2xl bg-danger-soft p-4 text-base text-danger-strong">通知已被關閉。iPhone：設定 → 通知 → 藥記得 → 允許通知。Android：長按 App 圖示 → 應用程式資訊 → 通知。</p>}
      <BigButton icon={Bell} onClick={enable} disabled={!!busy}>{busy === "enable" ? "處理中…" : subscribed ? "重新登記這台裝置" : "開啟吃藥提醒"}</BigButton>
      <div className="grid gap-3 sm:grid-cols-2">
        <BigButton icon={Send} tone="soft" onClick={sendNow} disabled={!subscribed || !!busy}>立即發送測試通知</BigButton>
        <BigButton icon={Timer} tone="soft" onClick={sendLater} disabled={!subscribed || !!busy} sub="送出後可鎖定螢幕等待">1 分鐘後測試通知</BigButton>
      </div>
      <BigButton icon={CheckCircle2} tone="ok" onClick={received} disabled={!subscribed || !!busy}>我有收到測試通知</BigButton>
      <details className="rounded-2xl bg-secondary/60 p-4 text-base">
        <summary className="cursor-pointer font-bold">鎖定畫面測試教學</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-6">
          <li>按「1 分鐘後測試通知」。</li>
          <li>回到桌面、把藥記得從多工畫面滑掉，並鎖定螢幕。</li>
          <li>等 1–3 分鐘，看鎖定畫面是否出現「藥記得｜測試通知」。</li>
          <li>點通知打開 App，按「我有收到測試通知」。</li>
        </ol>
        <p className="mt-2 text-muted-foreground">網頁推播無法突破靜音、勿擾或專注模式，也不是系統鬧鐘。重要的藥請另外設定手機鬧鐘備援。</p>
      </details>
      {subscribed && (
        <button type="button" className="flex items-center gap-2 text-base text-muted-foreground underline" onClick={run("off", () => disablePush(unreg))}>
          <BellOff className="h-5 w-5" />關閉這台裝置的提醒
        </button>
      )}
    </div>
  );
}
