import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, CircleHelp, Cog, Ban, XCircle, Copy } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import { getDiagnostics } from "@/lib/server-fns";
import { env, swStatus } from "@/lib/push-client";
import { fmtDateTime } from "@/lib/time";
import { useFn } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/diagnostics")({ head: () => ({ meta: [{ title: "系統診斷中心｜藥記得" }] }), component: Diag });

const CAT = {
  pass: ["已實際測試通過", CheckCircle2, "bg-ok-soft text-ok"],
  unverified: ["尚未實機驗證", CircleHelp, "bg-warn-soft text-warn-strong"],
  external: ["需要外部設定", Cog, "bg-care-soft text-care-strong"],
  platform: ["平台限制", Ban, "bg-idle-soft text-idle"],
  fail: ["測試失敗", XCircle, "bg-danger-soft text-danger-strong"],
};

function Diag() {
  const q = useFn(getDiagnostics, ["diag"], {});
  const [c, setC] = useState(null);
  useEffect(() => {
    (async () => {
      const e = env();
      const sw = await swStatus();
      const man = await fetch("/manifest.webmanifest").then((r) => r.ok && r.json()).catch(() => null);
      setC({ e, sw, man: !!man?.name, rec: typeof MediaRecorder !== "undefined", tts: "speechSynthesis" in window });
    })();
  }, []);
  const d = q.data;
  if (!d || !c) return <Page title="系統診斷中心" back><p className="text-lg">檢查中…</p></Page>;
  const sent = d.logs.find((l) => l.status === "sent");
  const failed = d.logs.find((l) => l.status === "failed");
  const active = d.subs.filter((s) => s.status === "active");
  const items = [
    ["Web App Manifest", c.man ? "pass" : "fail", c.man ? "本機已讀取 manifest" : "無法讀取 /manifest.webmanifest"],
    ["加入主畫面（這台裝置）", c.e.standalone ? "pass" : "unverified", c.e.standalone ? "目前以主畫面 App 開啟" : "請依教學加入主畫面後再開啟"],
    ["Service Worker 註冊", c.sw.registered ? "pass" : "fail", c.sw.scope || "未註冊"],
    ["通知權限", c.e.permission === "granted" ? "pass" : c.e.permission === "denied" ? "fail" : "unverified", c.e.permission],
    ["推播訂閱（PushManager.subscribe）", active.length ? "pass" : "unverified", `${active.length} 台有效裝置`],
    ["VAPID 金鑰（後端 Secrets）", d.vapid ? "pass" : "external", d.vapid ? "已設定於伺服器，不在前端" : "尚未設定"],
    ["後端 Web Push 加密與發送", sent ? "pass" : failed ? "fail" : "unverified", sent ? `最近成功：${fmtDateTime(sent.at)}` : failed ? `${failed.http_status} ${failed.error}` : "請到「推播提醒」按立即測試"],
    ["鎖定畫面收到通知", d.testReceived ? "pass" : "unverified", d.testReceived ? "使用者已確認收到" : "需要在實機上鎖定螢幕測試"],
    ["App 關閉時收到通知", "unverified", "請用「1 分鐘後測試」並關閉 App 驗證"],
    ["點通知開啟正確頁面", "unverified", "點擊提醒通知後應開到該次用藥頁面"],
    ["伺服器定時器（Base44 Actor）", d.lastClock ? "pass" : "unverified", d.lastClock ? `最近一次執行：${fmtDateTime(d.lastClock.at)}` : "尚未觀察到定時器執行，請等下一次提醒時間"],
    ["外部備援排程（cron-job.org 等）", d.lastRun ? "pass" : d.cron ? "external" : "external", d.lastRun ? `最近一次：${fmtDateTime(d.lastRun.at)}` : "選用：可設定每 5 分鐘呼叫一次，作為備援"],
    ["失效訂閱清理", d.subs.some((s) => s.status === "dead") ? "pass" : "unverified", "推播服務回覆 404/410 時自動停用該裝置"],
    ["LINE Bot", d.line ? "unverified" : "external", d.line ? "已設定憑證，尚未完成帳號綁定功能" : "尚未串接：需要 LINE Channel Secret 與 Access Token"],
    ["藥袋文字辨識（本機 OCR）", "unverified", "免費本機辨識，準確度依照片品質而定，一律需人工確認"],
    ["家人錄音（MediaRecorder）", c.rec ? "unverified" : "fail", c.rec ? "此瀏覽器支援錄音，請實際錄一段試聽" : "此瀏覽器不支援錄音，可改上傳檔案"],
    ["語音朗讀", c.tts ? "unverified" : "fail", c.tts ? "使用手機內建語音" : "不支援"],
    ["突破靜音／勿擾模式、系統鬧鐘", "platform", "網頁推播無法做到，請另設手機鬧鐘備援"],
    ["鎖定畫面自動播放家人錄音", "platform", "瀏覽器不允許，需打開 App 按播放"],
    ["精準到秒的送達時間", "platform", "推播由 Apple／Google 轉送，可能延遲數秒到數分鐘"],
  ];
  return (
    <Page title="系統診斷中心" subtitle="每一項都顯示真實狀態，不會把未驗證的功能標成完成" back>
      <ul className="space-y-2">
        {items.map(([name, cat, detail]) => {
          const [label, Icon, cls] = CAT[cat];
          return (
            <li key={name} className="rounded-2xl border bg-card p-3">
              <div className="flex items-start justify-between gap-2"><p className="text-lg font-bold">{name}</p><span className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-bold ${cls}`}><Icon className="h-4 w-4" />{label}</span></div>
              <p className="mt-1 break-all text-base text-muted-foreground">{detail}</p>
            </li>
          );
        })}
      </ul>
      {d.isAdmin && d.cronUrl && (
        <Card className="mt-4">
          <h2 className="text-lg font-bold">管理者：外部備援排程網址</h2>
          <p className="text-base text-muted-foreground">這個網址含有密鑰，請勿公開。可貼到 cron-job.org（免費）設定每 5 分鐘呼叫。</p>
          <button type="button" className="mt-2 flex items-center gap-2 font-bold text-primary underline" onClick={() => navigator.clipboard.writeText(d.cronUrl).then(() => toast.success("已複製"))}><Copy className="h-5 w-5" />複製網址</button>
        </Card>
      )}
      <Card className="mt-4">
        <h2 className="mb-2 text-lg font-bold">最近的推播紀錄</h2>
        <ul className="space-y-1 text-base">{d.logs.slice(0, 15).map((l, i) => <li key={i}>{fmtDateTime(l.at)}・{l.kind}・{{ sent: "成功", failed: "失敗", gone: "失效", skipped: "未送出" }[l.status]}{l.http_status ? `（${l.http_status}）` : ""}{l.error ? `・${l.error}` : ""}</li>)}</ul>
        {d.logs.length === 0 && <p className="text-base text-muted-foreground">尚無紀錄</p>}
      </Card>
    </Page>
  );
}
