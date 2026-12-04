import { useState } from "react";
import { Edit3, Gift, Trash2 } from "lucide-react";
import { ErrorBox, Field, Loading, Modal, PageHeader, ask, errToast, money, numOrNull, toast } from "../components/ui";
import { go, useLive } from "../lib/hooks";
import { get, list, softDelete } from "../lib/db";
import { addServiceLog, getSettings, saveServiceCase } from "../lib/store";
import { fmtDate, today } from "../lib/dates";
import { CASE_STATUSES, PRIORITY_LABEL, type CaseStatus, type GiftRecord, type ServiceCase } from "../lib/types";
import { ServiceCaseDialog } from "./dialogs";

export default function ServiceDetail({ id }: { id: string }) {
  const { data, error } = useLive(async () => {
    const s = await get("serviceCases", id);
    if (!s) return { s: undefined };
    return {
      s,
      c: await get("customers", s.customerId),
      p: s.productId ? await get("products", s.productId) : undefined,
      settings: await getSettings(),
      logs: (await list("serviceLogs")).filter((l) => l.caseId === id).sort((a, b) => b.at.localeCompare(a.at)),
    };
  }, [id]);
  const [dlg, setDlg] = useState<null | "edit" | "gift" | "close">(null);
  const [note, setNote] = useState("");
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  if (!data.s) return <ErrorBox error="找不到這個服務案件（可能已刪除）" />;
  const { s, settings } = data;
  const upd = async (patch: Partial<ServiceCase>, msg: string) => {
    try {
      await saveServiceCase({ ...s, ...patch });
      toast(msg);
    } catch (e) {
      errToast(e);
    }
  };

  return (
    <>
      <PageHeader
        title={s.title}
        back="#/service"
        sub={
          <>
            {s.code}・{data.c ? <a href={`#/customers/${data.c.id}`}>{data.c.name}</a> : "（已刪除客戶）"}
            {data.p && `・${data.p.name}`}
          </>
        }
        actions={
          <>
            <button className="btn btn-sm" onClick={() => setDlg("edit")}>
              <Edit3 size={16} /> 編輯
            </button>
            <button
              className="btn btn-sm btn-ghost"
              aria-label="刪除案件"
              onClick={async () => {
                if (await ask({ title: "刪除服務案件", message: `刪除「${s.title}」？`, danger: true, confirmText: "刪除" })) {
                  await softDelete("serviceCases", s.id);
                  toast("已刪除");
                  go("#/service");
                }
              }}
            >
              <Trash2 size={16} />
            </button>
          </>
        }
      />
      <div className="inline" style={{ marginBottom: 10 }}>
        <span className={`badge ${s.priority === "P1" ? "badge-danger" : s.priority === "P2" ? "badge-warn" : ""}`}>{PRIORITY_LABEL[s.priority]}</span>
        <span className="badge">{s.status}</span>
        {s.dueDate && <span className={`badge ${s.dueDate < today() && s.status !== "已完成" ? "badge-danger" : ""}`}>預計完成 {fmtDate(s.dueDate)}</span>}
      </div>

      <div className="card">
        <h3>服務階段</h3>
        <ol className="list" style={{ listStyle: "none", padding: 0, marginTop: 8 }}>
          {settings.serviceStages.map((name, i) => {
            const st = i + 1;
            const cur = s.stage === st;
            return (
              <li key={st}>
                <button className={`item ${cur ? "chip-on" : ""}`} style={{ padding: "8px 12px" }} aria-current={cur ? "step" : undefined} onClick={() => !cur && upd({ stage: st }, `已移到「${name}」`)}>
                  <span className={`badge ${st < s.stage ? "badge-ok" : cur ? "badge-info" : ""}`}>{st}</span>
                  <span className="row-main">{name}</span>
                  {cur && <b className="small">目前</b>}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="card">
        <h3>處理狀態</h3>
        <div className="inline" style={{ marginTop: 8 }}>
          {CASE_STATUSES.map((st) => (
            <button
              key={st}
              className={`btn btn-sm ${s.status === st ? "btn-primary" : ""}`}
              aria-pressed={s.status === st}
              onClick={() => {
                if (s.status === st) return;
                if (st === "已完成") setDlg("close");
                else upd({ status: st as CaseStatus }, `狀態改為「${st}」`);
              }}
            >
              {st}
            </button>
          ))}
        </div>
        <dl className="kv" style={{ marginTop: 10 }}>
          <dt>類型</dt>
          <dd>{s.category || "—"}</dd>
          <dt>建立日期</dt>
          <dd>{fmtDate(s.openedAt)}</dd>
          <dt>負責人</dt>
          <dd>{s.assignee || "—"}</dd>
          <dt>問題描述</dt>
          <dd>{s.description || "—"}</dd>
          <dt>後續追蹤</dt>
          <dd>{fmtDate(s.followUpDate)}</dd>
          {s.status === "已完成" && (
            <>
              <dt>完成日期</dt>
              <dd>{fmtDate(s.completedAt)}</dd>
              <dt>處理結果</dt>
              <dd>{s.resolution || "—"}</dd>
              <dt>滿意度</dt>
              <dd>{s.satisfaction ? "★".repeat(s.satisfaction) + "☆".repeat(5 - s.satisfaction) : "—"}</dd>
              <dt>客戶回饋</dt>
              <dd>{s.feedback || "—"}</dd>
            </>
          )}
        </dl>
      </div>

      <div className="grid grid-1 grid-2" style={{ marginTop: 10 }}>
        <div className="card">
          <h3>處理紀錄</h3>
          <form
            className="inline"
            style={{ margin: "8px 0" }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await addServiceLog(s.id, note);
                setNote("");
                toast("已新增紀錄");
              } catch (err) {
                errToast(err);
              }
            }}
          >
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="新增處理進度…" aria-label="處理紀錄" style={{ flex: 1 }} />
            <button className="btn btn-sm btn-primary" disabled={!note.trim()}>
              新增
            </button>
          </form>
          <ul className="timeline">
            {data.logs.map((l) => (
              <li key={l.id}>
                <div className="when">{new Date(l.at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", dateStyle: "short", timeStyle: "short" })}</div>
                {l.note}
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h3>贈與感謝</h3>
            <button className="btn btn-sm" onClick={() => setDlg("gift")}>
              <Gift size={14} /> 新增
            </button>
          </div>
          <p className="small muted">贈禮前請確認符合公司規定與相關法規（例如保險、金融業對餽贈金額的限制）。</p>
          {s.gifts.length === 0 ? (
            <p className="muted small">尚無</p>
          ) : (
            <div className="list">
              {s.gifts.map((g, i) => (
                <div key={i} className="item" style={{ cursor: "default" }}>
                  <span className="badge">{g.kind}</span>
                  <div className="row-main">
                    <b>{g.giftName || g.kind}</b>
                    <div className="meta">
                      {fmtDate(g.date)}
                      {g.amount != null && `・${money(g.amount)}`}
                      {g.note && `・${g.note}`}
                    </div>
                  </div>
                  <button className="icon-btn" aria-label="刪除贈與紀錄" onClick={() => upd({ gifts: s.gifts.filter((_, j) => j !== i) }, "已刪除贈與紀錄")}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {dlg === "edit" && <ServiceCaseDialog existing={s} onClose={() => setDlg(null)} />}
      {dlg === "gift" && <GiftDialog onClose={() => setDlg(null)} onSave={(g) => upd({ gifts: [...s.gifts, g] }, "已新增贈與紀錄")} />}
      {dlg === "close" && <CloseCaseDialog s={s} onClose={() => setDlg(null)} onSave={(p) => upd({ ...p, status: "已完成" }, "案件已完成")} />}
    </>
  );
}

function GiftDialog({ onClose, onSave }: { onClose: () => void; onSave: (g: GiftRecord) => Promise<void> }) {
  const [g, setG] = useState<GiftRecord>({ kind: "感謝訊息", date: today(), giftName: "", amount: null, note: "" });
  return (
    <Modal
      title="新增贈與感謝"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-primary"
            onClick={async () => {
              await onSave(g);
              onClose();
            }}
          >
            儲存
          </button>
        </>
      }
    >
      <div className="form">
        <Field label="類型">
          <select value={g.kind} onChange={(e) => setG({ ...g, kind: e.target.value as GiftRecord["kind"] })}>
            {["感謝訊息", "生日祝福", "節慶關懷", "感謝卡", "禮品"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        {g.kind === "禮品" && (
          <>
            <Field label="禮品名稱">
              <input value={g.giftName ?? ""} onChange={(e) => setG({ ...g, giftName: e.target.value })} />
            </Field>
            <Field label="金額" hint="請確認符合公司與法規的餽贈上限">
              <input inputMode="numeric" value={g.amount ?? ""} onChange={(e) => setG({ ...g, amount: numOrNull(e.target.value) })} />
            </Field>
          </>
        )}
        <Field label="日期">
          <input type="date" value={g.date ?? ""} onChange={(e) => setG({ ...g, date: e.target.value })} />
        </Field>
        <Field label="備註">
          <input value={g.note ?? ""} onChange={(e) => setG({ ...g, note: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function CloseCaseDialog({ s, onClose, onSave }: { s: ServiceCase; onClose: () => void; onSave: (p: Partial<ServiceCase>) => Promise<void> }) {
  const [p, setP] = useState({ resolution: s.resolution ?? "", satisfaction: s.satisfaction ?? null, feedback: s.feedback ?? "", completedAt: today() });
  return (
    <Modal
      title="完成案件"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-primary"
            onClick={async () => {
              await onSave(p);
              onClose();
            }}
          >
            完成
          </button>
        </>
      }
    >
      <div className="form">
        <Field label="處理結果">
          <textarea value={p.resolution} onChange={(e) => setP({ ...p, resolution: e.target.value })} />
        </Field>
        <Field label="完成日期">
          <input type="date" value={p.completedAt} onChange={(e) => setP({ ...p, completedAt: e.target.value })} />
        </Field>
        <div className="field">
          <span>客戶滿意度</span>
          <div className="inline">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" className={`btn btn-sm ${p.satisfaction === n ? "btn-primary" : ""}`} onClick={() => setP({ ...p, satisfaction: n })} aria-pressed={p.satisfaction === n}>
                {n} ★
              </button>
            ))}
          </div>
        </div>
        <Field label="客戶回饋">
          <textarea value={p.feedback} onChange={(e) => setP({ ...p, feedback: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
