import { useEffect, useState } from "react";
import { Share, SquarePlus, Smartphone, MoreVertical, CheckCircle2 } from "lucide-react";
import { env } from "@/lib/push-client";

const Step = ({ n, icon: Icon, children }) => (
  <li className="flex items-start gap-3 rounded-2xl bg-secondary/60 p-3">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">{n}</span>
    <span className="flex-1 pt-1 text-lg">{children}</span>
    {Icon && <Icon className="mt-1 h-6 w-6 shrink-0 text-primary" aria-hidden="true" />}
  </li>
);

export default function InstallGuide() {
  const [e, setE] = useState(null);
  useEffect(() => setE(env()), []);
  if (!e) return null;
  if (e.standalone) return <p className="flex items-center gap-2 rounded-2xl bg-ok-soft p-4 text-lg font-semibold text-ok"><CheckCircle2 className="h-6 w-6" />已從主畫面開啟，可以開啟提醒了</p>;
  return (
    <div className="space-y-3">
      <p className="text-base text-muted-foreground">偵測到你的裝置：{e.platform}{e.ios && e.iosVer ? `（iOS ${e.iosVer}）` : ""}</p>
      {e.ios ? (
        <ol className="space-y-2">
          <Step n={1} icon={Smartphone}>用 <b>Safari</b> 開啟這個網址（不要用 LINE 內建瀏覽器）</Step>
          <Step n={2} icon={Share}>點下方中間的「<b>分享</b>」按鈕</Step>
          <Step n={3} icon={SquarePlus}>往下滑，點「<b>加入主畫面</b>」，再點「新增」</Step>
          <Step n={4}>回到手機桌面，點「<b>藥記得</b>」圖示重新開啟</Step>
        </ol>
      ) : (
        <ol className="space-y-2">
          <Step n={1} icon={Smartphone}>用 <b>Chrome</b> 開啟這個網址</Step>
          <Step n={2} icon={MoreVertical}>點右上角「⋮」選單</Step>
          <Step n={3} icon={SquarePlus}>點「<b>加到主畫面</b>」或「安裝應用程式」</Step>
          <Step n={4}>從桌面的「藥記得」圖示開啟</Step>
        </ol>
      )}
      {e.ios && e.iosVer && e.iosVer < 16.4 && <p className="rounded-2xl bg-danger-soft p-3 text-base font-semibold text-danger-strong">這支 iPhone 的系統版本低於 16.4，不支援網頁推播，請先更新 iOS。</p>}
      {e.inIframe && <p className="rounded-2xl bg-warn-soft p-3 text-base text-warn-strong">目前在預覽框內，請另開新分頁使用正式網址再加入主畫面。</p>}
    </div>
  );
}
