import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { CalendarPlus, Download, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import BigButton from "@/components/BigButton";
import { calendarLink, getMedications, getNotificationSettings } from "@/lib/server-fns";
import { useFn } from "@/lib/hooks";
import { buildIcs } from "@/lib/ics";

export const Route = createFileRoute("/_authed/settings/calendar")({ head: () => ({ meta: [{ title: "加入手機行事曆｜藥記得" }] }), component: CalendarExport });

function CalendarExport() {
  const meds = useFn(getMedications, ["meds-calendar"], {});
  const ns = useFn(getNotificationSettings, ["nsettings"], {});
  const link = useServerFn(calendarLink);
  const [busy, setBusy] = useState("");
  const count = useMemo(() => (meds.data ? buildIcs({ schedules: meds.data.schedules, meds: meds.data.meds }).count : null), [meds.data]);
  const hide = ns.data?.hide_details_on_lock !== false;

  const open = async () => {
    setBusy("open");
    try {
      const { path } = await link({ data: {} });
      window.location.href = path; // iPhone Safari 會直接跳出「加入行事曆」畫面
    } catch (e) {
      toast.error(e.message || "產生失敗，請再試一次");
    } finally {
      setBusy("");
    }
  };
  const download = async () => {
    setBusy("dl");
    try {
      const { path } = await link({ data: {} });
      const res = await fetch(path);
      if (!res.ok) throw new Error("產生失敗，請再試一次");
      const blob = new Blob([await res.text()], { type: "text/calendar" });
      const file = new File([blob], "藥記得吃藥提醒.ics", { type: "text/calendar" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "藥記得吃藥提醒" }).catch(() => {});
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      }
    } catch (e) {
      toast.error(e.message || "下載失敗");
    } finally {
      setBusy("");
    }
  };

  return (
    <Page title="加入手機行事曆" back>
      <div className="space-y-4">
        <Card>
          <h2 className="mb-1 text-xl font-bold">用手機行事曆當備援提醒</h2>
          <p className="text-base text-muted-foreground">
            把吃藥時間加到 iPhone 內建的「行事曆」，時間到由系統跳出提醒，App 沒開也會通知；提示聲可以在 iPhone 設定裡自己選。
          </p>
          <div className="mt-4 rounded-2xl bg-secondary/70 p-4">
            {count === null ? (
              <p className="flex items-center gap-2 text-base"><Loader2 className="h-4 w-4 animate-spin" />讀取用藥排程…</p>
            ) : count === 0 ? (
              <p className="text-base font-semibold">目前沒有可以匯出的吃藥時間。請先到「我的藥物」設定吃藥時間（「需要時才吃」不會匯出）。</p>
            ) : (
              <p className="text-lg font-bold">將匯出 {count} 組重複提醒</p>
            )}
            <p className="mt-1 text-sm text-muted-foreground">{hide ? "依你的隱私設定，行事曆上只寫「吃藥時間」，不顯示藥名。" : "行事曆上會顯示藥名。"}</p>
          </div>
          <div className="mt-4 space-y-3">
            <BigButton icon={busy === "open" ? Loader2 : CalendarPlus} onClick={open} disabled={!count || !!busy}>加入 iPhone 行事曆</BigButton>
            <BigButton icon={busy === "dl" ? Loader2 : Download} tone="soft" onClick={download} disabled={!count || !!busy}>下載行事曆檔（.ics）</BigButton>
          </div>
        </Card>
        <Card>
          <h2 className="mb-2 flex items-center gap-2 text-lg font-bold"><Info className="h-5 w-5 text-primary" />使用說明</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-base">
            <li>按「加入 iPhone 行事曆」，畫面出現行事曆預覽後按「全部加入」。</li>
            <li>如果沒有跳出預覽，請改按「下載行事曆檔」，選「行事曆」開啟。</li>
            <li>想換提示聲：iPhone「設定 → 聲音與觸覺 → 行事曆提示」。</li>
            <li><b>之後改了吃藥時間或停藥</b>，請先到行事曆刪除舊的「藥記得」事件，再重新加入一次，否則會重複提醒。</li>
          </ol>
          <p className="mt-3 text-sm text-muted-foreground">行事曆提醒只負責「叫你」，不會自動記錄已吃藥；吃完還是要回到藥記得按「我已經吃好了」，家人才看得到。</p>
        </Card>
      </div>
    </Page>
  );
}
