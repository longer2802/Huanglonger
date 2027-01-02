import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Phone, Users } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import BigButton from "@/components/BigButton";
import { requestHelp } from "@/lib/server-fns";
import { useProfile } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/contact")({ head: () => ({ meta: [{ title: "聯絡家人｜藥記得" }] }), component: Contact });

function Contact() {
  const { profile } = useProfile();
  const help = useServerFn(requestHelp);
  return (
    <Page title="聯絡家人">
      <div className="space-y-4">
        {profile?.emergency_phone ? (
          <a href={`tel:${profile.emergency_phone}`} className="flex min-h-[88px] items-center gap-4 rounded-2xl bg-primary px-6 text-2xl font-bold text-primary-foreground"><Phone className="h-10 w-10" />打電話給 {profile.emergency_name || "緊急聯絡人"}</a>
        ) : <Card><p className="text-lg">還沒有設定緊急聯絡人，請家人到「設定」幫忙填寫。</p></Card>}
        <BigButton icon={Users} tone="care" className="min-h-[88px] text-2xl" onClick={async () => { try { const r = await help({ data: {} }); toast.success(r.members ? `已通知 ${r.members} 位家人，請稍等` : "還沒有家人加入照護群組"); } catch (e) { toast.error(e.message); } }}>請家人跟我聯絡</BigButton>
        <p className="text-lg text-muted-foreground">如果不確定藥有沒有吃，請先不要自己補吃，等家人、醫師或藥師確認。身體不舒服請撥 119。</p>
      </div>
    </Page>
  );
}
