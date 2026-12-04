import { useState } from "react";
import { Edit3, PhoneCall, Trash2 } from "lucide-react";
import { ErrorBox, Loading, PageHeader, ask, errToast, money, toast, Field, Modal, numOrNull } from "../components/ui";
import { go, useLive } from "../lib/hooks";
import { get, list } from "../lib/db";
import { deleteOpportunity, getSettings, moveStage, setDealStatus } from "../lib/store";
import { fmtDate, isoToDate } from "../lib/dates";
import { DEAL_STATUSES, type DealStatus } from "../lib/types";
import { ContactLogDialog, OpportunityDialog } from "./dialogs";

export default function OpportunityDetail({ id }: { id: string }) {
  const { data, error } = useLive(async () => {
    const o = await get("salesOpportunities", id);
    if (!o) return { o: undefined };
    return {
      o,
      c: await get("customers", o.customerId),
      p: o.productId ? await get("products", o.productId) : undefined,
      settings: await getSettings(),
      hist: (await list("salesStageHistory")).filter((h) => h.opportunityId === id).sort((a, b) => b.at.localeCompare(a.at)),
      logs: (await list("contactLogs")).filter((l) => l.opportunityId === id).sort((a, b) => b.at.localeCompare(a.at)),
      tx: (await list("transactions")).find((t) => t.opportunityId === id),
    };
  }, [id]);
  const [dlg, setDlg] = useState<null | "edit" | "log" | "close">(null);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  if (!data.o) return <ErrorBox error="找不到這個銷售機會（可能已刪除）" />;
  const { o, settings } = data;
  const stages = settings.salesStages;

  const setStatus = async (s: DealStatus) => {
    if (s === "已成交" && !(o.amount && o.amount > 0)) return setDlg("close");
    try {
      await setDealStatus(o.id, s);
      toast(`狀態改為「${s}」`);
    } catch (e) {
      errToast(e);
    }
  };

  return (
    <>
      <PageHeader
        title={o.name}
        back="#/opportunities"
        sub={
          <>
            {data.c ? <a href={`#/customers/${data.c.id}`}>{data.c.name}</a> : "（已刪除客戶）"}
            {data.p && (
              <>
                ・<a href={`#/products/${data.p.id}`}>{data.p.name}</a>
              </>
            )}
          </>
        }
        actions={
          <>
            <button className="btn btn-sm btn-primary" onClick={() => setDlg("log")}>
              <PhoneCall size={16} /> 記錄聯繫
            </button>
            <button className="btn btn-sm" onClick={() => setDlg("edit")}>
              <Edit3 size={16} /> 編輯
            </button>
            <button
              className="btn btn-sm btn-ghost"
              aria-label="刪除機會"
              onClick={async () => {
                if (await ask({ title: "刪除銷售機會", message: "刪除後相關成交金額也會從報表移除。", danger: true, confirmText: "刪除" })) {
                  await deleteOpportunity(o.id);
                  toast("已刪除");
                  go("#/opportunities");
                }
              }}
            >
              <Trash2 size={16} />
            </button>
          </>
        }
      />
      {o.overrideExclusion && <div className="notice notice-warn" style={{ marginBottom: 10 }}>此機會手動指定了有排除條件的商品：{o.overrideExclusion}</div>}

      <div className="card">
        <h3>銷售階段（可跳階或退回，都會記錄歷程）</h3>
        <ol className="list" style={{ listStyle: "none", padding: 0, marginTop: 8 }}>
          {stages.map((s, i) => {
            const st = i + 1;
            const cur = o.stage === st;
            return (
              <li key={st}>
                <button
                  className={`item ${cur ? "chip-on" : ""}`}
                  style={{ padding: "8px 12px" }}
                  aria-current={cur ? "step" : undefined}
                  onClick={async () => {
                    if (cur) return;
                    try {
                      await moveStage(o.id, st);
                      toast(`已移到「${s}」`);
                    } catch (e) {
                      errToast(e);
                    }
                  }}
                >
                  <span className={`badge ${st < o.stage ? "badge-ok" : cur ? "badge-info" : ""}`}>{st}</span>
                  <span className="row-main">{s}</span>
                  {cur && <b className="small">目前</b>}
                  {st === 7 && <small className="muted">不另計營收</small>}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="card">
        <h3>成交狀態</h3>
        <div className="inline" style={{ marginTop: 8 }}>
          {DEAL_STATUSES.map((s) => (
            <button key={s} className={`btn btn-sm ${o.status === s ? "btn-primary" : ""}`} aria-pressed={o.status === s} onClick={() => o.status !== s && setStatus(s)}>
              {s}
            </button>
          ))}
        </div>
        <p className="small muted">成交狀態和銷售階段分開記錄。成交金額只在「已成交」時計入一次，成交見證、要求轉介不會重複計算。</p>
        <dl className="kv">
          <dt>{o.status === "已成交" ? "成交金額" : "預估金額"}</dt>
          <dd>{money(o.amount, o.currency)}</dd>
          <dt>利潤</dt>
          <dd>{money(o.margin, o.currency)}</dd>
          <dt>自評機率</dt>
          <dd>{o.probability != null ? `${o.probability}%` : "—"}</dd>
          <dt>預計成交</dt>
          <dd>{fmtDate(o.expectedCloseDate)}</dd>
          <dt>成交日</dt>
          <dd>{fmtDate(o.closedAt)}</dd>
          <dt>最近追蹤</dt>
          <dd>{fmtDate(o.lastFollowUpDate)}</dd>
          <dt>下次追蹤</dt>
          <dd>{fmtDate(o.nextFollowUpDate)}</dd>
          {o.lostReason && (
            <>
              <dt>原因</dt>
              <dd>{o.lostReason}</dd>
            </>
          )}
          {o.competitor && (
            <>
              <dt>競爭對手</dt>
              <dd>{o.competitor}</dd>
            </>
          )}
          {o.note && (
            <>
              <dt>備註</dt>
              <dd>{o.note}</dd>
            </>
          )}
          <dt>計入營收</dt>
          <dd>{data.tx ? `${money(data.tx.amount, data.tx.currency)}（${fmtDate(data.tx.date)}）` : "否"}</dd>
        </dl>
      </div>

      <div className="grid grid-1 grid-2" style={{ marginTop: 10 }}>
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>階段歷程</h3>
          <ul className="timeline">
            {data.hist.map((h) => (
              <li key={h.id}>
                <div className="when">{new Date(h.at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", dateStyle: "short", timeStyle: "short" })}</div>
                {h.from == null ? `建立於「${stages[h.to - 1]}」` : h.from !== h.to ? `${stages[h.from - 1]} → ${stages[h.to - 1]}${h.to < h.from ? "（退回）" : h.to - h.from > 1 ? "（跳階）" : ""}` : `階段不變`}
                {h.statusFrom !== h.statusTo && h.statusTo && <span className="muted">｜狀態 {h.statusFrom ?? "—"} → {h.statusTo}</span>}
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>相關聯繫紀錄</h3>
          {data.logs.length === 0 ? (
            <p className="muted small">尚無</p>
          ) : (
            <ul className="timeline">
              {data.logs.map((l) => (
                <li key={l.id} className={l.effective ? "" : "off"}>
                  <div className="when">
                    {isoToDate(l.at)}・{l.channel}・{l.result}
                    {l.stage ? `・${stages[l.stage - 1]}` : ""}
                  </div>
                  {l.content}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {dlg === "edit" && <OpportunityDialog existing={o} onClose={() => setDlg(null)} />}
      {dlg === "log" && <ContactLogDialog customerId={o.customerId} opportunityId={o.id} onClose={() => setDlg(null)} />}
      {dlg === "close" && <CloseDialog id={o.id} currency={o.currency} onClose={() => setDlg(null)} />}
    </>
  );
}

function CloseDialog({ id, currency, onClose }: { id: string; currency: string; onClose: () => void }) {
  const [amt, setAmt] = useState("");
  return (
    <Modal
      title="標記為已成交"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-primary"
            onClick={async () => {
              try {
                await setDealStatus(id, "已成交", { amount: numOrNull(amt) });
                toast("已成交");
                onClose();
              } catch (e) {
                errToast(e);
              }
            }}
          >
            確定成交
          </button>
        </>
      }
    >
      <Field label={`成交金額（${currency}）`} required>
        <input inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} autoFocus />
      </Field>
    </Modal>
  );
}
