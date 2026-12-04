import { useState } from "react";
import { Plus } from "lucide-react";
import { Empty, ErrorBox, Loading, PageHeader, SearchBox, errToast, money, toast } from "../components/ui";
import { go, useLive, useRoute } from "../lib/hooks";
import { list } from "../lib/db";
import { getSettings, moveStage } from "../lib/store";
import { addDays, fmtDate, today } from "../lib/dates";
import { DEAL_STATUSES, type DealStatus } from "../lib/types";
import { OpportunityDialog } from "./dialogs";

export default function Opportunities() {
  const { query } = useRoute();
  const { data, error } = useLive(async () => ({ opps: await list("salesOpportunities"), customers: await list("customers"), settings: await getSettings() }));
  const [status, setStatus] = useState<DealStatus | "全部">("進行中");
  const [near, setNear] = useState(query.get("near") === "1");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(query.get("new") === "1");
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const t = today();
  const cname = (id: string) => data.customers.find((c) => c.id === id)?.name ?? "（已刪除客戶）";
  const rows = data.opps.filter(
    (o) =>
      (status === "全部" || o.status === status) &&
      (!near || (o.status === "進行中" && (o.stage >= 6 || (!!o.expectedCloseDate && o.expectedCloseDate >= t && o.expectedCloseDate <= addDays(t, 14))))) &&
      (!q || o.name.includes(q) || cname(o.customerId).includes(q)),
  );
  const move = async (id: string, stage: number) => {
    try {
      const o = data.opps.find((x) => x.id === id);
      if (!o || o.stage === stage) return;
      await moveStage(id, stage);
      toast(`已移到「${data.settings.salesStages[stage - 1]}」`);
    } catch (e) {
      errToast(e);
    }
  };

  return (
    <>
      <PageHeader
        title="銷售機會"
        sub={`${rows.length} 個・電腦可拖曳卡片，手機用卡片上的選單切換階段`}
        actions={
          <button className="btn btn-sm btn-primary" onClick={() => setAdding(true)}>
            <Plus size={16} /> 新增
          </button>
        }
      />
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="搜尋機會或客戶" />
        <select value={status} onChange={(e) => setStatus(e.target.value as DealStatus)} aria-label="成交狀態">
          <option>全部</option>
          {DEAL_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <label className="check small">
          <input type="checkbox" checked={near} onChange={(e) => setNear(e.target.checked)} />
          只看即將成交
        </label>
      </div>
      {data.opps.length === 0 ? (
        <div className="card">
          <Empty title="還沒有銷售機會" text="從客戶頁或這裡新增；一位客戶可以有多個機會" />
        </div>
      ) : (
        <div className="kanban">
          {data.settings.salesStages.map((name, i) => {
            const st = i + 1;
            const col = rows.filter((o) => o.stage === st);
            const sum = new Map<string, number>();
            col.forEach((o) => o.amount && sum.set(o.currency, (sum.get(o.currency) ?? 0) + o.amount));
            return (
              <section
                key={st}
                className={`kcol ${over === st ? "over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(st);
                }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  const id = e.dataTransfer.getData("text/plain") || drag;
                  if (id) move(id, st);
                }}
                aria-label={`階段 ${st} ${name}`}
              >
                <h3>
                  <span>
                    {st}. {name}
                  </span>
                  <span className="muted">{col.length}</span>
                </h3>
                {sum.size > 0 && <div className="small muted" style={{ padding: "0 4px" }}>{[...sum].map(([c, v]) => money(v, c)).join("／")}</div>}
                {col.map((o) => (
                  <div
                    key={o.id}
                    className="kcard"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", o.id);
                      setDrag(o.id);
                    }}
                    onDragEnd={() => setDrag(null)}
                  >
                    <a href={`#/opportunities/${o.id}`} onClick={(e) => (e.preventDefault(), go(`#/opportunities/${o.id}`))}>
                      <b className="ellipsis">{o.name}</b>
                    </a>
                    <div className="small muted ellipsis">{cname(o.customerId)}</div>
                    <div className="inline small">
                      <span>{money(o.amount, o.currency)}</span>
                      {o.status !== "進行中" && <span className={`badge ${o.status === "已成交" ? "badge-ok" : ""}`}>{o.status}</span>}
                      {o.nextFollowUpDate && <span className={`badge ${o.nextFollowUpDate < t ? "badge-danger" : ""}`}>追蹤 {fmtDate(o.nextFollowUpDate).slice(5)}</span>}
                    </div>
                    <select value={o.stage} onChange={(e) => move(o.id, Number(e.target.value))} aria-label={`${o.name} 的階段`}>
                      {data.settings.salesStages.map((s, j) => (
                        <option key={j} value={j + 1}>
                          {j + 1}. {s}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      )}
      {adding && <OpportunityDialog onClose={() => setAdding(false)} onSaved={(id) => go(`#/opportunities/${id}`)} />}
    </>
  );
}
