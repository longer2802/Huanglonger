import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import BigButton from "@/components/BigButton";
import Field, { inputCls } from "@/components/med/Field";
import { joinFamily } from "@/lib/server-fns";
import { RELATIONS } from "@/lib/labels";
import { useProfile } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/family/join")({
  validateSearch: (s) => ({ code: typeof s.code === "string" ? s.code.slice(0, 12) : undefined }),
  head: () => ({ meta: [{ title: "加入照護群組｜藥記得" }] }),
  component: Join,
});

function Join() {
  const { code: c } = Route.useSearch();
  const { profile } = useProfile();
  const [code, setCode] = useState(c || "");
  const [relation, setRelation] = useState("女兒");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const join = useServerFn(joinFamily);
  const navigate = useNavigate();
  const submit = async () => {
    setBusy(true);
    try {
      const r = await join({ data: { code: code.trim().toUpperCase(), relation, display_name: (name || profile?.display_name || "家人").slice(0, 40) } });
      toast.success(`已加入${r.recipient || ""}的照護群組。對方可以調整你的權限。`);
      navigate({ to: "/family" });
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Page title="加入家人的照護群組" back>
      <Card className="space-y-2">
        <Field label="邀請碼（8 碼）"><input className={`${inputCls} text-center text-2xl font-bold tracking-[0.3em]`} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} autoCapitalize="characters" /></Field>
        <Field label="你的名字（對方會看到）"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={profile?.display_name || ""} /></Field>
        <Field label="你是對方的"><select className={inputCls} value={relation} onChange={(e) => setRelation(e.target.value)}>{RELATIONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
        <p className="text-base text-muted-foreground">加入後預設可以查看紀錄、錄製語音並接收未確認通知；代為確認與修改藥物需要對方另外開啟。</p>
        <BigButton icon={UserPlus} disabled={busy || code.length < 6} onClick={submit}>{busy ? "加入中…" : "加入照護群組"}</BigButton>
      </Card>
    </Page>
  );
}
