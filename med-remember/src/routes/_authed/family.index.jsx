import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Mic, QrCode as QrIcon, UserPlus } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import BigButton from "@/components/BigButton";
import QrCode from "@/components/QrCode";
import MemberRow from "@/components/MemberRow";
import RecipientCard from "@/components/RecipientCard";
import { createInvite, getFamily } from "@/lib/server-fns";
import { fmtDateTime } from "@/lib/time";
import { useFn } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/family/")({ head: () => ({ meta: [{ title: "家庭照護｜藥記得" }] }), component: Family });

function Family() {
  const q = useFn(getFamily, ["family"], {}, { refetchInterval: 60000 });
  const invite = useServerFn(createInvite);
  const [code, setCode] = useState(null);
  const d = q.data;
  const shown = code || (d?.group?.invite_code && Date.parse(d.group.invite_expires_at) > Date.now() ? { code: d.group.invite_code, expires: d.group.invite_expires_at } : null);
  const link = shown && typeof window !== "undefined" ? `${window.location.origin}/family/join?code=${shown.code}` : "";
  return (
    <Page title="家庭照護" subtitle="只有經過你邀請並授權的家人，才看得到你的用藥資料">
      {q.isLoading && <p className="text-lg">載入中…</p>}
      {d?.recipients?.length > 0 && (
        <section className="mb-6 space-y-3">
          <h2 className="text-xl font-bold">我照顧的家人</h2>
          {d.recipients.map((r) => <RecipientCard key={r.memberId} r={r} onChange={() => q.refetch()} />)}
        </section>
      )}
      <section className="space-y-3">
        <h2 className="text-xl font-bold">邀請家人照顧我</h2>
        <Card className="space-y-3">
          {shown ? (
            <>
              <p className="text-center text-lg">請家人用手機掃描，或在「加入照護群組」輸入邀請碼</p>
              <QrCode text={link} />
              <p className="text-center text-4xl font-black tracking-[0.2em] text-primary">{shown.code}</p>
              <p className="text-center text-base text-muted-foreground">有效到 {fmtDateTime(shown.expires)}，使用一次後會自動更換</p>
              <BigButton tone="soft" icon={QrIcon} onClick={() => navigator.share ? navigator.share({ title: "藥記得邀請", text: `邀請碼 ${shown.code}`, url: link }).catch(() => {}) : navigator.clipboard.writeText(link).then(() => toast.success("已複製邀請連結"))}>分享邀請連結</BigButton>
            </>
          ) : <BigButton icon={UserPlus} onClick={async () => setCode(await invite({ data: {} }))}>產生邀請碼與 QR Code</BigButton>}
        </Card>
        {d?.members?.length > 0 && (
          <Card>
            <h3 className="mb-2 text-lg font-bold">已加入的家人與權限</h3>
            <ul className="space-y-3">{d.members.map((m) => <MemberRow key={m.id} m={m} onChange={() => q.refetch()} />)}</ul>
          </Card>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Link to="/family/join" className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 text-lg font-bold"><UserPlus className="h-6 w-6" />加入別人的群組</Link>
          <Link to="/family/voice" className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 text-lg font-bold"><Mic className="h-6 w-6" />我的語音</Link>
        </div>
      </section>
    </Page>
  );
}
