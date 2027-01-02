import { createFileRoute } from "@tanstack/react-router";
import Page, { Card } from "@/components/Page";
import PushPanel from "@/components/PushPanel";
import InstallGuide from "@/components/InstallGuide";

export const Route = createFileRoute("/_authed/settings/push")({
  validateSearch: (s) => ({ received: s.received ? 1 : undefined }),
  head: () => ({ meta: [{ title: "推播提醒｜藥記得" }] }),
  component: PushSettings,
});

function PushSettings() {
    const { received } = Route.useSearch();
    return (
      <Page title="推播提醒" subtitle="每一台要收提醒的手機都要各自開啟一次" back>
        {received && <p className="mb-4 rounded-2xl bg-ok-soft p-4 text-lg font-bold text-ok">你是從測試通知點進來的，請按下方「我有收到測試通知」。</p>}
        <Card className="mb-4"><h2 className="mb-2 text-xl font-bold">加入主畫面</h2><InstallGuide /></Card>
        <Card><PushPanel /></Card>
      </Page>
    );
}
