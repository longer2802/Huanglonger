import { useState } from "react";
import { Plus } from "lucide-react";
import { Empty, ErrorBox, Loading, PageHeader, SearchBox, Tabs } from "../components/ui";
import { go, useLive, useRoute } from "../lib/hooks";
import { list } from "../lib/db";
import { getSettings } from "../lib/store";
import { fmtDate, today } from "../lib/dates";
import { CASE_PRIORITIES, PRIORITY_LABEL, type CasePriority } from "../lib/types";
import { ServiceCaseDialog } from "./dialogs";

type View = "open" | "done" | "all";

export default function Service() {
  const { query } = useRoute();
  const { data, error } = useLive(async () => ({ cases: await list("serviceCases"), customers: await list("customers"), settings: await getSettings() }));
  const [view, setView] = useState<View>("open");
  const [prio, setPrio] = useState<CasePriority | "">("");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(query.get("new") === "1");
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const t = today();
  const cname = (id: string) => data.customers.find((c) => c.id === id)?.name ?? "（已刪除客戶）";
  const isOpen = (s: string) => s !== "已完成" && s !== "已取消";
  const rows = data.cases
    .filter((c) => (view === "all" ? true : view === "open" ? isOpen(c.status) : !isOpen(c.status)))
    .filter((c) => !prio || c.priority === prio)
    .filter((c) => !q || c.title.includes(q) || c.code.includes(q.toUpperCase()) || cname(c.customerId).includes(q))
    .sort((a, b) => a.priority.localeCompare(b.priority) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

  return (
    <>
      <PageHeader
        title="客戶服務"
        sub="售後服務與行銷分開：客戶拒絕行銷，服務案件仍照常處理"
        actions={
          <button className="btn btn-sm btn-primary" onClick={() => setAdding(true)}>
            <Plus size={16} /> 新增案件
          </button>
        }
      />
      <Tabs
        tabs={[
          { id: "open", label: "處理中", count: data.cases.filter((c) => isOpen(c.status)).length },
          { id: "done", label: "已結案" },
          { id: "all", label: "全部" },
        ]}
        value={view}
        onChange={setView}
      />
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="搜尋案件、編號、客戶" />
        <select value={prio} onChange={(e) => setPrio(e.target.value as CasePriority)} aria-label="優先程度">
          <option value="">全部優先程度</option>
          {CASE_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
      </div>
      {rows.length === 0 ? (
        <div className="card">
          <Empty title="沒有符合的服務案件" />
        </div>
      ) : (
        <div className="list">
          {rows.map((s) => {
            const late = isOpen(s.status) && s.dueDate && s.dueDate < t;
            return (
              <a key={s.id} className="item" href={`#/service/${s.id}`} onClick={(e) => (e.preventDefault(), go(`#/service/${s.id}`))}>
                <span className={`badge ${s.priority === "P1" ? "badge-danger" : s.priority === "P2" ? "badge-warn" : ""}`}>{s.priority}</span>
                <div className="row-main">
                  <b>{s.title}</b>
                  <div className="meta">
                    {s.code}・{cname(s.customerId)}・{s.stage}. {data.settings.serviceStages[s.stage - 1]}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <span className={`badge ${s.status === "已完成" ? "badge-ok" : ""}`}>{s.status}</span>
                  <div className="meta" style={late ? { color: "var(--danger)" } : undefined}>
                    {s.dueDate ? `${late ? "逾期 " : ""}${fmtDate(s.dueDate)}` : ""}
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      )}
      {adding && <ServiceCaseDialog onClose={() => setAdding(false)} onSaved={(id) => go(`#/service/${id}`)} />}
    </>
  );
}
