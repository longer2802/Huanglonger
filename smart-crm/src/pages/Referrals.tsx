import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Empty, ErrorBox, Loading, PageHeader, Tabs, pct } from "../components/ui";
import { useLive } from "../lib/hooks";
import { list } from "../lib/db";
import { REFERRAL_STATUSES, type Customer, type CustomerRelationship, type Referral } from "../lib/types";
import { ReferralDialog } from "./dialogs";

export default function Referrals() {
  const { data, error } = useLive(async () => ({ refs: await list("referrals"), rels: await list("customerRelationships"), customers: await list("customers") }));
  const [tab, setTab] = useState<"list" | "graph" | "stats">("list");
  const [dlg, setDlg] = useState<Referral | "new" | null>(null);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const cname = (id?: string) => data.customers.find((c) => c.id === id)?.name ?? "（已刪除）";
  const byStatus = REFERRAL_STATUSES.map((s) => ({ s, n: data.refs.filter((r) => r.status === s).length }));
  const rank = new Map<string, number>();
  data.refs.forEach((r) => rank.set(r.referrerId, (rank.get(r.referrerId) ?? 0) + 1));

  return (
    <>
      <PageHeader
        title="人脈轉介"
        sub="未取得聯繫同意的轉介，不會進入任何行銷名單"
        actions={
          <button className="btn btn-sm btn-primary" onClick={() => setDlg("new")}>
            <Plus size={16} /> 新增轉介
          </button>
        }
      />
      <Tabs
        tabs={[
          { id: "list", label: "轉介清單", count: data.refs.length },
          { id: "graph", label: "人脈關係圖" },
          { id: "stats", label: "統計" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "list" &&
        (data.refs.length === 0 ? (
          <div className="card">
            <Empty title="還沒有轉介紀錄" text="新增轉介時，系統會自動建立一筆「感謝介紹」待辦" />
          </div>
        ) : (
          <div className="list">
            {data.refs
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((r) => (
                <button key={r.id} className="item" onClick={() => setDlg(r)}>
                  <div className="row-main">
                    <b>
                      {cname(r.referrerId)} → {r.referredName}
                    </b>
                    <div className="meta">
                      {r.consent ? "已同意聯繫" : "尚未取得同意（不可行銷）"}
                      {r.referredCustomerId && "・已建檔"}
                    </div>
                  </div>
                  <span className={`badge ${r.status === "已成交" ? "badge-ok" : !r.consent ? "badge-warn" : ""}`}>{r.status}</span>
                </button>
              ))}
          </div>
        ))}
      {tab === "graph" && <Graph customers={data.customers} rels={data.rels} refs={data.refs} />}
      {tab === "stats" && (
        <div className="grid grid-1 grid-2">
          <div className="card">
            <h3>轉介狀態</h3>
            {byStatus.map(({ s, n }) => (
              <div key={s} className="hbar">
                <span>{s}</span>
                <i>
                  <b style={{ width: `${data.refs.length ? (n / data.refs.length) * 100 : 0}%` }} />
                </i>
                <span>{n}</span>
              </div>
            ))}
            <p className="small muted">取得同意比例：{pct(data.refs.length ? data.refs.filter((r) => r.consent).length / data.refs.length : null)}</p>
          </div>
          <div className="card">
            <h3>介紹人排行</h3>
            {[...rank]
              .sort((a, b) => b[1] - a[1])
              .slice(0, 10)
              .map(([id, n]) => (
                <div key={id} className="row" style={{ justifyContent: "space-between", padding: "4px 0" }}>
                  <a href={`#/customers/${id}`}>{cname(id)}</a>
                  <b>{n} 位</b>
                </div>
              ))}
            {rank.size === 0 && <p className="muted small">尚無</p>}
            <p className="small muted">轉介成交金額請看「報表 → 轉介」，與一般營收為同一筆交易，不重複計算。</p>
          </div>
        </div>
      )}
      {dlg && <ReferralDialog existing={dlg === "new" ? undefined : dlg} onClose={() => setDlg(null)} />}
    </>
  );
}

/** 簡單的環狀人脈圖（SVG，不使用外部圖表服務） */
function Graph({ customers, rels, refs }: { customers: Customer[]; rels: CustomerRelationship[]; refs: Referral[] }) {
  const { nodes, edges } = useMemo(() => {
    const ids = new Set<string>();
    const edges: { a: string; b: string; label: string; ref?: boolean }[] = [];
    rels.forEach((r) => {
      ids.add(r.fromCustomerId);
      ids.add(r.toCustomerId);
      edges.push({ a: r.fromCustomerId, b: r.toCustomerId, label: r.type });
    });
    refs.forEach((r) => {
      if (!r.referredCustomerId) return;
      ids.add(r.referrerId);
      ids.add(r.referredCustomerId);
      edges.push({ a: r.referrerId, b: r.referredCustomerId, label: "轉介", ref: true });
    });
    const list = [...ids].map((id) => customers.find((c) => c.id === id)).filter((c): c is Customer => !!c);
    return { nodes: list, edges: edges.filter((e) => list.some((n) => n.id === e.a) && list.some((n) => n.id === e.b)) };
  }, [customers, rels, refs]);
  if (!nodes.length) return <Empty title="還沒有人脈關係" text="在客戶頁的「人脈關係」分頁新增關係，或建立已建檔客戶之間的轉介" />;
  const W = 640;
  const R = Math.min(250, 70 + nodes.length * 14);
  const H = R * 2 + 90;
  const pos = new Map(nodes.map((n, i) => [n.id, { x: W / 2 + R * Math.cos((2 * Math.PI * i) / nodes.length - Math.PI / 2), y: H / 2 + R * Math.sin((2 * Math.PI * i) / nodes.length - Math.PI / 2) }]));
  return (
    <>
      <svg className="graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`人脈關係圖，${nodes.length} 位客戶、${edges.length} 條關係`}>
        {edges.map((e, i) => {
          const a = pos.get(e.a)!;
          const b = pos.get(e.b)!;
          return (
            <g key={i}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={e.ref ? 2.5 : 1.5} strokeDasharray={e.ref ? "6 4" : undefined} style={e.ref ? { stroke: "var(--primary-2)" } : undefined} />
              <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 4} textAnchor="middle" style={{ fontSize: 11, fill: "var(--muted)" }}>
                {e.label}
              </text>
            </g>
          );
        })}
        {nodes.map((n) => {
          const p = pos.get(n.id)!;
          return (
            <a key={n.id} href={`#/customers/${n.id}`}>
              <circle cx={p.x} cy={p.y} r={22} style={{ fill: `var(--g${n.grade})` }} />
              <text x={p.x} y={p.y + 5} textAnchor="middle" style={{ fill: "#fff", fontWeight: 700, fontSize: 14 }}>
                {n.name.slice(0, 1)}
              </text>
              <text x={p.x} y={p.y + 40} textAnchor="middle">
                {n.name}
              </text>
            </a>
          );
        })}
      </svg>
      <p className="small muted">實線＝人脈關係；虛線＝轉介。圓圈顏色代表客戶等級（A 紅、B 橘、C 藍、D 灰綠），點擊可開啟客戶。</p>
    </>
  );
}
