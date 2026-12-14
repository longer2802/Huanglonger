// 各種新增／編輯對話框（聯繫紀錄、銷售機會、服務案件、預約、人脈、轉介、待辦）
import { useMemo, useRef, useState } from "react";
import { AlertTriangle, Paperclip, X } from "lucide-react";
import { CustomerSelect, Field, Modal, errToast, numOrNull, toast } from "../components/ui";
import { ATTACH_TYPES, MAX_FILE_BYTES, audit, putFile } from "../lib/db";
import { useLive } from "../lib/hooks";
import { list } from "../lib/db";
import {
  getSettings,
  saveAppointment,
  saveContactLog,
  saveCustomTask,
  saveOpportunity,
  saveReferral,
  saveRelationship,
  saveServiceCase,
  type CaseInput,
  type OpportunityInput,
} from "../lib/store";
import { defaultEffective } from "../lib/contact";
import { recommend } from "../lib/recommend";
import { today } from "../lib/dates";
import { compressImage } from "../lib/image";
import {
  CASE_PRIORITIES,
  CASE_STATUSES,
  CONTACT_CHANNELS,
  CONTACT_RESULTS,
  DEAL_STATUSES,
  PRIORITY_LABEL,
  REFERRAL_STATUSES,
  RELATION_TYPES,
  type Appointment,
  type ContactLog,
  type ContactResult,
  type Currency,
  type CustomTask,
  type ID,
  type Referral,
  type ServiceCase,
} from "../lib/types";

function localNow() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function useBase() {
  return useLive(async () => ({
    appointments: await list("appointments"),
    customers: await list("customers"),
    products: await list("products"),
    opps: await list("salesOpportunities"),
    tags: await list("tags"),
    settings: await getSettings(),
  })).data;
}

function Foot({ onClose, busy, label = "儲存" }: { onClose: () => void; busy: boolean; label?: string }) {
  return (
    <>
      <button className="btn" type="button" onClick={onClose}>
        取消
      </button>
      <button className="btn btn-primary" type="submit" form="dlg-form" disabled={busy}>
        {busy ? "儲存中…" : label}
      </button>
    </>
  );
}

/** 和既有行程（未取消）相差不到 60 分鐘的，提醒時間重疊 */
export function overlapping(appts: Appointment[], date: string, time: string, skipId?: ID) {
  if (!date || !time) return [];
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return appts.filter((a) => !a.deletedAt && !a.cancelled && a.id !== skipId && a.date === date && a.time && Math.abs(m(a.time) - m(time)) < 60);
}

/** 新增服務或待辦時，有日期也有時間 → 存檔後跳出這個視窗，確認後直接排進行程 */
export interface ScheduleOffer {
  title: string;
  customerId?: ID | "";
  date: string;
  time: string;
  intro: string;
}

/** 存檔成功但不要關閉（接著顯示「排進行程」視窗） */
const SKIP_CLOSE = Symbol("skip-close");

function useSubmit(fn: () => Promise<void>, onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await fn();
      onClose();
    } catch (err) {
      if (err === SKIP_CLOSE) return;
      errToast(err);
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

// ---------------- 聯繫紀錄 ----------------

export function ContactLogDialog({ customerId, opportunityId, onClose, existing }: { customerId?: ID; opportunityId?: ID; onClose: () => void; existing?: ContactLog }) {
  const base = useBase();
  const [cid, setCid] = useState<ID>(existing?.customerId ?? customerId ?? "");
  const [at, setAt] = useState(existing ? new Date(new Date(existing.at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : localNow());
  const [channel, setChannel] = useState(existing?.channel ?? "電話");
  const [result, setResult] = useState<ContactResult>(existing?.result ?? "聯繫成功");
  const [effective, setEffective] = useState(existing?.effective ?? true);
  const [touched, setTouched] = useState(!!existing);
  const [oppId, setOppId] = useState<ID>(existing?.opportunityId ?? opportunityId ?? "");
  const [stage, setStage] = useState<number | "">(existing?.stage ?? "");
  const [t, setT] = useState({
    content: existing?.content ?? "",
    reaction: existing?.reaction ?? "",
    needs: existing?.needs ?? "",
    concerns: existing?.concerns ?? "",
    objections: existing?.objections ?? "",
    nextAction: existing?.nextAction ?? "",
    nextDate: existing?.nextDate ?? "",
  });
  const [files, setFiles] = useState<File[]>([]);
  const opps = useMemo(() => base?.opps.filter((o) => o.customerId === cid && o.status === "進行中") ?? [], [base, cid]);
  const { busy, run } = useSubmit(async () => {
    if (!cid) throw new Error("請選擇客戶");
    const ids: ID[] = [...(existing?.attachmentIds ?? [])];
    for (const f of files) {
      const blob = f.type.startsWith("image/") && f.type !== "image/gif" ? await compressImage(f) : f;
      const r = await putFile({ ownerType: "contact", ownerId: cid, name: f.name, type: blob.type || f.type, size: blob.size, blob });
      ids.push(r.id);
    }
    await saveContactLog({
      id: existing?.id,
      customerId: cid,
      opportunityId: oppId,
      at: new Date(at).toISOString(),
      channel,
      result,
      effective,
      stage: stage === "" ? null : stage,
      ...t,
      attachmentIds: ids,
    });
    if (oppId && stage !== "") {
      const o = base!.opps.find((x) => x.id === oppId);
      if (o && o.stage !== stage) await saveOpportunity({ ...o, stage }, "聯繫紀錄更新階段");
    }
    if (t.nextDate && !oppId) {
      const name = base!.customers.find((c) => c.id === cid)?.name ?? "";
      await saveCustomTask({ title: `${t.nextAction || "再次聯繫"}：${name}`, customerId: cid, category: "自訂待辦", dueDate: t.nextDate, done: false });
    }
    toast(effective ? "已記錄有效聯繫，下次聯繫日已更新" : "已記錄聯繫（非有效聯繫，定聯日期不變）");
  }, onClose);
  if (!base) return null;
  const set = (k: keyof typeof t) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setT({ ...t, [k]: e.target.value });

  return (
    <Modal title={existing ? "編輯聯繫紀錄" : "記錄聯繫"} onClose={onClose} footer={<Foot onClose={onClose} busy={busy} />}>
      <form id="dlg-form" className="form" onSubmit={run}>
        {!customerId && !existing && <CustomerSelect customers={base.customers} value={cid} onChange={setCid} required />}
        <div className="form form-2">
          <Field label="聯繫時間" required>
            <input type="datetime-local" value={at} max={localNow()} onChange={(e) => setAt(e.target.value)} required />
          </Field>
          <Field label="聯繫方式">
            <select value={channel} onChange={(e) => setChannel(e.target.value)}>
              {CONTACT_CHANNELS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="聯繫結果" required>
            <select
              value={result}
              onChange={(e) => {
                const r = e.target.value as ContactResult;
                setResult(r);
                if (!touched) setEffective(defaultEffective(r));
              }}
            >
              {CONTACT_RESULTS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="銷售階段（選填）">
            <select value={stage} onChange={(e) => setStage(e.target.value === "" ? "" : Number(e.target.value))}>
              <option value="">不指定</option>
              {base.settings.salesStages.map((s, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}. {s}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <label className="check" style={{ background: effective ? "var(--ok-soft)" : "var(--bg)", padding: "6px 10px", borderRadius: 10 }}>
          <input
            type="checkbox"
            checked={effective}
            onChange={(e) => {
              setEffective(e.target.checked);
              setTouched(true);
            }}
          />
          <span>
            <b>算作有效聯繫</b>
            <br />
            <small className="muted">有效聯繫才會重新計算下次應聯繫日。未接電話、訊息未讀、已讀未回預設不算。</small>
          </span>
        </label>
        {opps.length > 0 && (
          <Field label="相關銷售機會">
            <select value={oppId} onChange={(e) => setOppId(e.target.value)}>
              <option value="">不關聯</option>
              {opps.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="聯繫內容">
          <textarea value={t.content} onChange={set("content")} maxLength={2000} />
        </Field>
        <details className="fold">
          <summary>更多：客戶反應、需求、顧慮、異議</summary>
          <div className="form" style={{ marginTop: 10 }}>
            <Field label="客戶反應">
              <input value={t.reaction} onChange={set("reaction")} />
            </Field>
            <Field label="客戶需求">
              <input value={t.needs} onChange={set("needs")} />
            </Field>
            <Field label="客戶顧慮">
              <input value={t.concerns} onChange={set("concerns")} />
            </Field>
            <Field label="異議問題">
              <input value={t.objections} onChange={set("objections")} />
            </Field>
          </div>
        </details>
        <div className="form form-2">
          <Field label="下一步行動">
            <input value={t.nextAction} onChange={set("nextAction")} />
          </Field>
          <Field label="下次聯繫日期" hint={oppId ? "會更新銷售機會的下次追蹤日" : "會建立一筆待辦提醒"}>
            <input type="date" value={t.nextDate} min={today()} onChange={set("nextDate")} />
          </Field>
        </div>
        <Field label="附件（照片、PDF，單檔 10 MB 內）">
          <input
            type="file"
            multiple
            accept={ATTACH_TYPES.join(",")}
            onChange={(e) => {
              const fs = [...(e.target.files ?? [])];
              const bad = fs.find((f) => !ATTACH_TYPES.includes(f.type) || f.size > MAX_FILE_BYTES);
              if (bad) return errToast(`「${bad.name}」格式不支援或超過 10 MB`);
              setFiles(fs);
            }}
          />
        </Field>
        {files.length > 0 && (
          <div className="chips">
            {files.map((f) => (
              <span key={f.name} className="chip">
                <Paperclip size={12} />
                {f.name}
                <button type="button" onClick={() => setFiles(files.filter((x) => x !== f))} aria-label={`移除 ${f.name}`}>
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </form>
    </Modal>
  );
}

// ---------------- 銷售機會 ----------------

export function OpportunityDialog({ customerId, existing, onClose, productId, onSaved }: { customerId?: ID; existing?: OpportunityInput & { id: ID }; productId?: ID; onClose: () => void; onSaved?: (id: ID) => void }) {
  const base = useBase();
  const [f, setF] = useState<OpportunityInput>(
    existing ?? { name: "", customerId: customerId ?? "", productId: productId ?? "", stage: 1, currency: "TWD", status: "進行中", amount: null, probability: null, expectedCloseDate: "", nextFollowUpDate: "" },
  );
  const [ack, setAck] = useState(false);
  const cust = base?.customers.find((c) => c.id === f.customerId);
  const prod = base?.products.find((p) => p.id === f.productId);
  const rec = cust && prod ? recommend(cust, prod, base!.tags) : null;
  const needAck = !!rec?.excluded && !existing?.overrideExclusion;
  const { busy, run } = useSubmit(async () => {
    if (needAck && !ack) throw new Error("此商品對這位客戶有排除條件，請勾選確認後再儲存");
    const rec2 = { ...f, name: f.name.trim() || `${cust?.name ?? ""}－${prod?.name ?? "新機會"}` };
    if (needAck) rec2.overrideExclusion = rec!.exclusions.join("；");
    const saved = await saveOpportunity(rec2, existing ? "編輯" : "建立");
    if (needAck) await audit("override-exclusion", "salesOpportunities", saved.id, `手動指定商品「${prod!.name}」，忽略排除條件：${rec!.exclusions.join("；")}`);
    toast(existing ? "已儲存" : "已建立銷售機會");
    onSaved?.(saved.id);
  }, onClose);
  if (!base) return null;
  const set = <K extends keyof OpportunityInput>(k: K, v: OpportunityInput[K]) => setF({ ...f, [k]: v });
  return (
    <Modal title={existing ? "編輯銷售機會" : "新增銷售機會"} onClose={onClose} footer={<Foot onClose={onClose} busy={busy} />}>
      <form id="dlg-form" className="form" onSubmit={run}>
        <CustomerSelect customers={base.customers} value={f.customerId} onChange={(v) => set("customerId", v)} required />
        <Field label="機會名稱" hint="空白會自動用「客戶－商品」">
          <input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} />
        </Field>
        <Field label="商品（選填）">
          <select value={f.productId ?? ""} onChange={(e) => set("productId", e.target.value)}>
            <option value="">未指定</option>
            {base.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.status !== "active" ? "（停用）" : ""}
              </option>
            ))}
          </select>
        </Field>
        {rec?.excluded && (
          <div className="notice notice-warn">
            <AlertTriangle size={16} />
            <div>
              <b>這個商品對此客戶有排除條件：</b>
              <ul className="reasons">
                {rec.exclusions.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              {needAck ? (
                <label className="check">
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                  我了解並仍要手動指定（會寫入操作紀錄）
                </label>
              ) : (
                <small>已於 {existing?.overrideExclusion ? "先前" : ""} 手動確認</small>
              )}
            </div>
          </div>
        )}
        {rec?.regulated && <div className="notice notice-warn">受監管商品：建議前請由具資格的專業人員確認適合度。</div>}
        <div className="form form-2">
          <Field label="銷售階段">
            <select value={f.stage} onChange={(e) => set("stage", Number(e.target.value))}>
              {base.settings.salesStages.map((s, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}. {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="成交狀態">
            <select value={f.status} onChange={(e) => set("status", e.target.value as OpportunityInput["status"])}>
              {DEAL_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label={f.status === "已成交" ? "成交金額" : "預估金額"} required={f.status === "已成交"}>
            <input inputMode="numeric" value={f.amount ?? ""} onChange={(e) => set("amount", numOrNull(e.target.value))} />
          </Field>
          <Field label="幣別">
            <select value={f.currency} onChange={(e) => set("currency", e.target.value as Currency)}>
              {["TWD", "USD", "JPY", "CNY", "EUR"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="預估利潤（選填）">
            <input inputMode="numeric" value={f.margin ?? ""} onChange={(e) => set("margin", numOrNull(e.target.value))} />
          </Field>
          <Field label="自評成交機率 %" hint="業務自己的判斷，和推薦分數無關">
            <input inputMode="numeric" value={f.probability ?? ""} onChange={(e) => set("probability", numOrNull(e.target.value))} />
          </Field>
          <Field label="預計成交日">
            <input type="date" value={f.expectedCloseDate ?? ""} onChange={(e) => set("expectedCloseDate", e.target.value)} />
          </Field>
          <Field label="下次追蹤日">
            <input type="date" value={f.nextFollowUpDate ?? ""} onChange={(e) => set("nextFollowUpDate", e.target.value)} />
          </Field>
        </div>
        {(f.status === "未成交" || f.status === "暫緩" || f.status === "已取消") && (
          <Field label="原因">
            <input value={f.lostReason ?? ""} onChange={(e) => set("lostReason", e.target.value)} />
          </Field>
        )}
        <Field label="競爭對手（選填）">
          <input value={f.competitor ?? ""} onChange={(e) => set("competitor", e.target.value)} />
        </Field>
        <Field label="備註">
          <textarea value={f.note ?? ""} onChange={(e) => set("note", e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

// ---------------- 服務案件 ----------------

export function ServiceCaseDialog({ customerId, existing, onClose, onSaved }: { customerId?: ID; existing?: ServiceCase; onClose: () => void; onSaved?: (id: ID) => void }) {
  const base = useBase();
  const [f, setF] = useState<CaseInput>(
    existing ?? { customerId: customerId ?? "", title: "", stage: 1, priority: "P3", status: "待處理", openedAt: today(), dueDate: "", gifts: [], attachmentIds: [] },
  );
  const [offer, setOffer] = useState<ScheduleOffer | null>(null);
  const savedId = useRef<ID>("");
  const { busy, run } = useSubmit(async () => {
    const s = await saveServiceCase(f);
    toast(existing ? "已儲存" : `已建立服務案件 ${s.code}`);
    savedId.current = s.id;
    const changedTime = !existing || existing.dueDate !== s.dueDate || (existing.dueTime ?? "") !== (s.dueTime ?? "");
    if (s.dueDate && s.dueTime && changedTime) {
      const name = base?.customers.find((c) => c.id === s.customerId)?.name;
      setOffer({ title: `服務：${s.title}${name ? `（${name}）` : ""}`, customerId: s.customerId, date: s.dueDate, time: s.dueTime, intro: `服務案件 ${s.code} 已儲存。有日期和時間，要直接排進行程嗎？` });
      throw SKIP_CLOSE;
    }
    onSaved?.(s.id);
  }, onClose);
  const doneOffer = () => {
    onSaved?.(savedId.current);
    onClose();
  };
  if (!base) return null;
  if (offer) return <AppointmentDialog offer={offer} onClose={doneOffer} />;
  const set = <K extends keyof CaseInput>(k: K, v: CaseInput[K]) => setF({ ...f, [k]: v });
  return (
    <Modal title={existing ? "編輯服務案件" : "新增服務案件"} onClose={onClose} footer={<Foot onClose={onClose} busy={busy} />}>
      <form id="dlg-form" className="form" onSubmit={run}>
        <CustomerSelect customers={base.customers} value={f.customerId} onChange={(v) => set("customerId", v)} required />
        <Field label="案件主旨" required>
          <input value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={80} />
        </Field>
        <Field label="問題描述">
          <textarea value={f.description ?? ""} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <div className="form form-2">
          <Field label="案件類型">
            <input value={f.category ?? ""} onChange={(e) => set("category", e.target.value)} list="case-cats" />
            <datalist id="case-cats">
              {["資料變更", "理賠協助", "售後維修", "諮詢", "客訴", "定期檢視", "其他"].map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </Field>
          <Field label="相關商品">
            <select value={f.productId ?? ""} onChange={(e) => set("productId", e.target.value)}>
              <option value="">未指定</option>
              {base.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="服務階段">
            <select value={f.stage} onChange={(e) => set("stage", Number(e.target.value))}>
              {base.settings.serviceStages.map((s, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}. {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="優先程度">
            <select value={f.priority} onChange={(e) => set("priority", e.target.value as CaseInput["priority"])}>
              {CASE_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="處理狀態">
            <select value={f.status} onChange={(e) => set("status", e.target.value as CaseInput["status"])}>
              {CASE_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="建立日期">
            <input type="date" value={f.openedAt} onChange={(e) => set("openedAt", e.target.value)} />
          </Field>
          <Field label="預計處理日期">
            <input type="date" value={f.dueDate ?? ""} onChange={(e) => set("dueDate", e.target.value)} />
          </Field>
          <Field label="時間（選填，有填會問要不要排進行程）">
            <input type="time" value={f.dueTime ?? ""} onChange={(e) => set("dueTime", e.target.value)} />
          </Field>
          <Field label="後續追蹤日">
            <input type="date" value={f.followUpDate ?? ""} onChange={(e) => set("followUpDate", e.target.value)} />
          </Field>
          <Field label="負責人">
            <input value={f.assignee ?? ""} onChange={(e) => set("assignee", e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- 預約 ----------------

export function AppointmentDialog({ customerId, date, existing, offer, onClose }: { customerId?: ID; date?: string; existing?: Appointment; offer?: ScheduleOffer; onClose: () => void }) {
  const base = useBase();
  const [f, setF] = useState(
    existing ??
      (offer
        ? { title: offer.title, customerId: offer.customerId ?? "", date: offer.date, time: offer.time, durationMin: 60, location: "", note: "" }
        : { title: "", customerId: customerId ?? "", date: date ?? today(), time: "", durationMin: 60, location: "", note: "" }),
  );
  const { busy, run } = useSubmit(async () => {
    await saveAppointment(f);
    toast(offer ? `已排進行程：${f.date} ${f.time}` : "已儲存預約");
  }, onClose);
  if (!base) return null;
  const set = (k: string, v: unknown) => setF({ ...f, [k]: v });
  const clash = overlapping(base.appointments, f.date, f.time ?? "", existing?.id);
  return (
    <Modal
      title={offer ? "要排進行程嗎？" : existing ? "編輯預約" : "新增預約"}
      onClose={onClose}
      footer={offer ? (
        <>
          <button className="btn" type="button" onClick={onClose}>
            先不用
          </button>
          <button className="btn btn-primary" type="submit" form="dlg-form" disabled={busy}>
            {busy ? "儲存中…" : "排進行程"}
          </button>
        </>
      ) : <Foot onClose={onClose} busy={busy} />}
    >
      <form id="dlg-form" className="form" onSubmit={run}>
        {offer && <p className="small schedule-offer">{offer.intro}</p>}
        {clash.length > 0 && (
          <div className="small voice-warn" role="alert">
            <AlertTriangle size={14} /> 和既有行程時間重疊：{clash.map((a) => `${a.time} ${a.title}`).join("、")}
          </div>
        )}
        <Field label="主題" required>
          <input value={f.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <CustomerSelect customers={base.customers} value={f.customerId ?? ""} onChange={(v) => set("customerId", v)} label="客戶（選填）" />
        <div className="form form-2">
          <Field label="日期" required>
            <input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} />
          </Field>
          <Field label="時間">
            <input type="time" value={f.time ?? ""} onChange={(e) => set("time", e.target.value)} />
          </Field>
          <Field label="時長（分鐘）">
            <input inputMode="numeric" value={f.durationMin ?? ""} onChange={(e) => set("durationMin", numOrNull(e.target.value) ?? undefined)} />
          </Field>
          <Field label="地點">
            <input value={f.location ?? ""} onChange={(e) => set("location", e.target.value)} />
          </Field>
        </div>
        <Field label="備註">
          <textarea value={f.note ?? ""} onChange={(e) => set("note", e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

// ---------------- 自訂待辦 ----------------

export function TaskDialog({ customerId, existing, onClose }: { customerId?: ID; existing?: CustomTask; onClose: () => void }) {
  const base = useBase();
  const [f, setF] = useState(existing ?? { title: "", customerId: customerId ?? "", category: "自訂待辦" as CustomTask["category"], dueDate: today(), dueTime: "", note: "", done: false });
  const [offer, setOffer] = useState<ScheduleOffer | null>(null);
  const { busy, run } = useSubmit(async () => {
    await saveCustomTask(f);
    toast("已儲存待辦");
    const changedTime = !existing || existing.dueDate !== f.dueDate || (existing.dueTime ?? "") !== (f.dueTime ?? "");
    if (f.dueDate && f.dueTime && changedTime) {
      const name = base?.customers.find((c) => c.id === f.customerId)?.name;
      setOffer({ title: `${f.title}${name && !f.title.includes(name) ? `（${name}）` : ""}`, customerId: f.customerId, date: f.dueDate, time: f.dueTime, intro: "待辦已儲存。有日期和時間，要直接排進行程嗎？" });
      throw SKIP_CLOSE;
    }
  }, onClose);
  if (!base) return null;
  if (offer) return <AppointmentDialog offer={offer} onClose={onClose} />;
  const set = (k: string, v: unknown) => setF({ ...f, [k]: v });
  return (
    <Modal title={existing ? "編輯待辦" : "新增待辦"} onClose={onClose} footer={<Foot onClose={onClose} busy={busy} />}>
      <form id="dlg-form" className="form" onSubmit={run}>
        <Field label="待辦內容" required>
          <input value={f.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <div className="form form-2">
          <Field label="類型">
            <select value={f.category} onChange={(e) => set("category", e.target.value)}>
              {["自訂待辦", "節慶關懷", "預約面談", "感謝轉介"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="日期" required>
            <input type="date" value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
          </Field>
          <Field label="時間（選填，有填會問要不要排進行程）">
            <input type="time" value={f.dueTime ?? ""} onChange={(e) => set("dueTime", e.target.value)} />
          </Field>
        </div>
        <CustomerSelect customers={base.customers} value={f.customerId ?? ""} onChange={(v) => set("customerId", v)} label="客戶（選填）" />
        <Field label="備註">
          <textarea value={f.note ?? ""} onChange={(e) => set("note", e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

// ---------------- 人脈關係 ----------------

export function RelationshipDialog({ customerId, onClose }: { customerId: ID; onClose: () => void }) {
  const base = useBase();
  const [to, setTo] = useState<ID>("");
  const [type, setType] = useState<(typeof RELATION_TYPES)[number]>("朋友");
  const [note, setNote] = useState("");
  const { busy, run } = useSubmit(async () => {
    await saveRelationship({ fromCustomerId: customerId, toCustomerId: to, type, note });
    toast("已新增人脈關係");
  }, onClose);
  if (!base) return null;
  return (
    <Modal title="新增人脈關係" onClose={onClose} footer={<Foot onClose={onClose} busy={busy} />}>
      <form id="dlg-form" className="form" onSubmit={run}>
        <CustomerSelect customers={base.customers} value={to} onChange={setTo} label="關係對象" required exclude={[customerId]} />
        <Field label="關係">
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            {RELATION_TYPES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
        <Field label="備註">
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

// ---------------- 轉介 ----------------

export function ReferralDialog({ referrerId, existing, onClose }: { referrerId?: ID; existing?: Referral; onClose: () => void }) {
  const base = useBase();
  const [f, setF] = useState(existing ?? { referrerId: referrerId ?? "", referredCustomerId: "", referredName: "", referredPhone: "", status: "尚未取得聯繫同意" as Referral["status"], consent: false, note: "" });
  const { busy, run } = useSubmit(async () => {
    const r = await saveReferral(f);
    toast(!r.consent && f.status !== r.status ? "尚未取得同意，狀態維持「尚未取得聯繫同意」" : "已儲存轉介");
  }, onClose);
  if (!base) return null;
  const set = (k: string, v: unknown) => setF({ ...f, [k]: v });
  return (
    <Modal title={existing ? "編輯轉介" : "新增轉介"} onClose={onClose} footer={<Foot onClose={onClose} busy={busy} />}>
      <form id="dlg-form" className="form" onSubmit={run}>
        <CustomerSelect customers={base.customers} value={f.referrerId} onChange={(v) => set("referrerId", v)} label="介紹人" required />
        <CustomerSelect
          customers={base.customers}
          value={f.referredCustomerId ?? ""}
          onChange={(v) => setF({ ...f, referredCustomerId: v, referredName: base.customers.find((c) => c.id === v)?.name ?? f.referredName })}
          label="被介紹人（已建檔才選）"
          exclude={f.referrerId ? [f.referrerId] : []}
        />
        <div className="form form-2">
          <Field label="被介紹人姓名" required>
            <input value={f.referredName} onChange={(e) => set("referredName", e.target.value)} />
          </Field>
          <Field label="電話（取得同意後再填）">
            <input value={f.referredPhone ?? ""} onChange={(e) => set("referredPhone", e.target.value)} disabled={!f.consent} />
          </Field>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.consent} onChange={(e) => set("consent", e.target.checked)} />
          被介紹人已同意讓我聯繫
        </label>
        <small className="hint">沒有同意前，轉介不會進入任何行銷名單，狀態只能是「尚未取得聯繫同意」或「暫不聯繫」。</small>
        <Field label="轉介狀態">
          <select value={f.status} onChange={(e) => set("status", e.target.value)}>
            {REFERRAL_STATUSES.map((s) => (
              <option key={s} disabled={!f.consent && s !== "尚未取得聯繫同意" && s !== "暫不聯繫"}>
                {s}
              </option>
            ))}
          </select>
        </Field>
        <Field label="備註">
          <textarea value={f.note ?? ""} onChange={(e) => set("note", e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
