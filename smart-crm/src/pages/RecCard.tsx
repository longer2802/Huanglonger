import { useState } from "react";
import { EyeOff, Handshake, Info, RotateCcw } from "lucide-react";
import { Avatar, Photo, errToast, toast } from "../components/ui";
import { list, save } from "../lib/db";
import { DISCLAIMER, type RecResult } from "../lib/recommend";
import type { Customer, ID, Product, RecommendationResult, Tag } from "../lib/types";
import { OpportunityDialog } from "./dialogs";
import { nowIso } from "../lib/dates";

const lvClass = (r: RecResult) => (r.excluded ? "lv-x" : r.score >= 80 ? "lv-1" : r.score >= 60 ? "lv-2" : r.score >= 40 ? "lv-3" : "lv-x");

/** 「暫不推薦」：存在 recommendationResults，下次重算仍保留 */
export async function setDismissed(customerId: ID, productId: ID, dismissed: boolean, r: RecResult) {
  const ex = (await list("recommendationResults")).find((x) => x.customerId === customerId && x.productId === productId);
  await save("recommendationResults", { ...(ex ?? {}), customerId, productId, score: r.score, level: r.level, excluded: r.excluded, dismissed, computedAt: nowIso() } as RecommendationResult, dismissed ? "暫不推薦" : "恢復推薦");
}

export function RecCard({ r, product, customer, tagMap, mode, dismissed }: { r: RecResult; product: Product; customer: Customer; tagMap: Map<ID, Tag>; mode: "product" | "customer"; dismissed?: boolean }) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const n = (ids: ID[]) => ids.map((id) => tagMap.get(id)?.name).filter(Boolean).join("、");
  const P = r.parts;
  return (
    <div className="card rec" style={dismissed ? { opacity: 0.6 } : undefined}>
      <div className="row">
        {mode === "product" ? (
          <div style={{ width: 56, height: 56, borderRadius: 10, overflow: "hidden", flex: "none" }}>
            <Photo id={product.photoIds[0]} alt={product.name} className="cover" />
          </div>
        ) : (
          <Avatar name={customer.name} photoId={customer.photoId} size={48} />
        )}
        <div className="row-main">
          <a href={mode === "product" ? `#/products/${product.id}` : `#/customers/${customer.id}`}>
            <b>{mode === "product" ? product.name : customer.name}</b>
          </a>
          <div className="meta">
            {mode === "product" ? product.category : `${customer.code}・${customer.grade} 級`}
            {r.regulated && "・受監管商品"}
          </div>
          <span className={`badge ${r.excluded ? "badge-danger" : r.score >= 80 ? "badge-ok" : r.score >= 60 ? "badge-info" : r.score >= 40 ? "badge-warn" : ""}`}>{r.level}</span>
        </div>
        <div className={`score ${lvClass(r)}`} aria-label={`符合度 ${r.score} 分`}>
          {r.score}
          <small>/100</small>
        </div>
      </div>
      {r.excluded && (
        <ul className="reasons bad">
          {r.exclusions.map((x) => (
            <li key={x}>排除：{x}</li>
          ))}
        </ul>
      )}
      <div className="small">
        {r.matchedNeedIds.length > 0 && <div>符合需求：{n(r.matchedNeedIds)}</div>}
        {r.matchedSegmentIds.length > 0 && <div>符合族群：{n(r.matchedSegmentIds)}</div>}
        <div>
          預算：<span className={P.budget.status === "符合" ? "" : P.budget.status === "待確認" ? "muted" : ""}>{P.budget.status}</span>・{P.budget.note}
        </div>
      </div>
      {open && (
        <>
          <div className="bars">
            {(
              [
                ["需求", P.needs],
                ["族群", P.segment],
                ["預算", P.budget],
                ["人生階段", P.lifeStage],
                ["使用情境", P.scenario],
              ] as const
            ).map(([label, p]) => (
              <div className="bar" key={label}>
                <span>{label}</span>
                <i>
                  <b style={{ width: `${(p.points / p.max) * 100}%` }} />
                </i>
                <span>
                  {p.points}/{p.max}
                </span>
              </div>
            ))}
          </div>
          {r.reasons.length > 0 && (
            <ul className="reasons">
              {r.reasons.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          {r.mismatches.length > 0 && (
            <ul className="reasons bad">
              {r.mismatches.map((x) => (
                <li key={x}>不符合：{x}</li>
              ))}
            </ul>
          )}
          {r.missing.length > 0 && (
            <ul className="reasons miss">
              {r.missing.map((x) => (
                <li key={x}>待確認：{x}</li>
              ))}
            </ul>
          )}
          {r.risks.length > 0 && (
            <ul className="reasons miss">
              {r.risks.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          <small className="muted">{DISCLAIMER}</small>
        </>
      )}
      <div className="inline">
        <button className="btn btn-sm" onClick={() => setOpen((x) => !x)} aria-expanded={open}>
          <Info size={14} /> {open ? "收合" : "推薦原因與細節"}
        </button>
        {!r.excluded && !dismissed && (
          <button className="btn btn-sm btn-secondary" onClick={() => setCreating(true)}>
            <Handshake size={14} /> 建立銷售機會
          </button>
        )}
        <button
          className="btn btn-sm btn-ghost"
          onClick={async () => {
            try {
              await setDismissed(customer.id, product.id, !dismissed, r);
              toast(dismissed ? "已恢復推薦" : "已標記暫不推薦");
            } catch (e) {
              errToast(e);
            }
          }}
        >
          {dismissed ? <RotateCcw size={14} /> : <EyeOff size={14} />} {dismissed ? "恢復推薦" : "暫不推薦"}
        </button>
      </div>
      {creating && <OpportunityDialog customerId={customer.id} productId={product.id} onClose={() => setCreating(false)} />}
    </div>
  );
}
