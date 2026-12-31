import { Package, ShieldCheck, User, Store } from "lucide-react";
import type { Me } from "../App";
import { Page, go } from "../ui";

export default function More({ me }: { me: Me }) {
  const e = me.employee!;
  const isMgr = e.role === "owner" || e.role === "manager";
  return (
    <Page title="更多功能">
      <div className="card space-y-2">
        <div className="flex items-center gap-2 font-bold"><User size={18} />{e.name}<span className="chip bg-[var(--brand)]/10 text-[var(--brand)]">{e.roleLabel}</span></div>
        <div className="flex items-center gap-2 text-sm text-[var(--mute)]"><Store size={16} />{me.store?.name ?? "尚未指派店面"}{me.shift ? `・${me.shift.name} ${me.shift.start_time}–${me.shift.end_time}` : ""}</div>
      </div>
      {isMgr && (
        <button className="card flex w-full items-center gap-3 text-left" onClick={() => go("/admin")}>
          <ShieldCheck className="text-[var(--brand)]" /><div className="flex-1"><div className="font-semibold">店長後台</div><div className="text-sm text-[var(--mute)]">審核假單、員工、店面、出勤報表、制度文章</div></div>
        </button>
      )}
      <div className="card flex items-center gap-3 opacity-70">
        <Package className="text-[var(--mute)]" />
        <div className="flex-1"><div className="font-semibold">進銷存</div><div className="text-sm text-[var(--mute)]">進貨、庫存、盤點（第三階段）</div></div>
        <span className="chip bg-gray-200 text-gray-700">開發中</span>
      </div>
    </Page>
  );
}
