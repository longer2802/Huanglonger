import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { removeMember, updateMember } from "@/lib/server-fns";

const PERMS = [["can_view", "查看用藥資料"], ["can_confirm", "代為確認用藥"], ["can_manage", "新增或修改藥物、排程"], ["can_record", "錄製語音"], ["receive_alerts", "接收未確認通知"]];

/** 本人管理一位家人的授權 */
export default function MemberRow({ m, onChange }) {
  const [p, setP] = useState(Object.fromEntries(PERMS.map(([k]) => [k, !!m[k]])));
  const upd = useServerFn(updateMember), rm = useServerFn(removeMember);
  const toggle = async (k, v) => {
    const next = { ...p, [k]: v };
    setP(next);
    try { await upd({ data: { id: m.id, ...next } }); } catch (e) { toast.error(e.message); setP(p); }
  };
  return (
    <li className="rounded-2xl border p-3">
      <p className="text-lg font-bold">{m.display_name}（{m.relation}）</p>
      <ul className="mt-2 space-y-2">
        {PERMS.map(([k, l]) => <li key={k} className="flex min-h-[48px] items-center justify-between text-lg"><span>{l}</span><Switch checked={p[k]} onCheckedChange={(v) => toggle(k, v)} aria-label={l} /></li>)}
      </ul>
      <button type="button" className="mt-2 text-base font-bold text-danger-strong underline" onClick={async () => { if (!confirm(`確定取消 ${m.display_name} 的所有授權？`)) return; await rm({ data: { id: m.id } }); toast.success("已取消授權"); onChange?.(); }}>取消授權並移除</button>
    </li>
  );
}
