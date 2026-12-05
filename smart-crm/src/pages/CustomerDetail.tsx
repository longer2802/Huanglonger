import { useEffect, useMemo, useState } from "react";
import { CalendarPlus, Edit3, FileText, Handshake, LifeBuoy, Mic, Paperclip, PhoneCall, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { openVoice } from "../voice/VoiceAssistant";
import { profileCompleteness } from "../voice/draft";
import { Avatar, Empty, ErrorBox, GradeBadge, Loading, Tabs, TagList, ask, errToast, maskEmail, maskPhone, money, toast, Field, Modal } from "../components/ui";
import { ATTACH_TYPES, MAX_FILE_BYTES, deleteFile, get, list, listFiles, putFile, softDelete } from "../lib/db";
import { go, useLive, useRoute, useTagMap } from "../lib/hooks";
import { changeGrade, deleteContactLog, deleteCustomer, getSettings, saveCustomer } from "../lib/store";
import { contactStatus, cycleLabel, overdueDays } from "../lib/contact";
import { ageOn, fmtDate, isoToDate, today } from "../lib/dates";
import { recommendForCustomer } from "../lib/recommend";
import { compressImage } from "../lib/image";
import { GRADE_LABEL, PRIORITY_LABEL, type ContactLog, type FileRecord, type Grade } from "../lib/types";
import { AppointmentDialog, ContactLogDialog, OpportunityDialog, ReferralDialog, RelationshipDialog, ServiceCaseDialog } from "./dialogs";
import { RecCard } from "./RecCard";

type Tab = "overview" | "contacts" | "opps" | "cases" | "recs" | "bought" | "network" | "files";

export default function CustomerDetail({ id }: { id: string }) {
  const { query } = useRoute();
  const { data, error } = useLive(async () => {
    const c = await get("customers", id);
    if (!c) return { c: undefined };
    const [settings, logs, opps, cases, txs, products, rels, refs, customers, tags, recs, history, files, appts, ctasks] = await Promise.all([
      getSettings(),
      list("contactLogs"),
      list("salesOpportunities"),
      list("serviceCases"),
      list("transactions"),
      list("products"),
      list("customerRelationships"),
      list("referrals"),
      list("customers"),
      list("tags"),
      list("recommendationResults"),
      list("customerGradeHistory"),
      listFiles(),
      list("appointments"),
      list("tasks"),
    ]);
    return {
      c,
      settings,
      logs: logs.filter((l) => l.customerId === id).sort((a, b) => b.at.localeCompare(a.at)),
      opps: opps.filter((o) => o.customerId === id),
      cases: cases.filter((x) => x.customerId === id),
      txs: txs.filter((t) => t.customerId === id),
      products,
      rels: rels.filter((r) => r.fromCustomerId === id || r.toCustomerId === id),
      refs: refs.filter((r) => r.referrerId === id || r.referredCustomerId === id),
      customers,
      tags,
      dismissed: new Set(recs.filter((r) => r.customerId === id && r.dismissed).map((r) => r.productId)),
      history: history.filter((h) => h.customerId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      appts: appts.filter((a) => a.customerId === id && !a.cancelled && a.date >= today()).sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))),
      ctasks: ctasks.filter((x) => x.customerId === id && !x.done).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
      files: files.filter((f) => f.ownerId === id && (f.ownerType === "customer" || f.ownerType === "contact") && f.id !== c.photoId),
    };
  }, [id]);
  const tagMap = useTagMap();
  const [tab, setTab] = useState<Tab>((query.get("tab") as Tab) || "overview");
  const [dlg, setDlg] = useState<null | "log" | "opp" | "case" | "appt" | "rel" | "ref" | "grade">(query.get("log") === "1" ? "log" : null);
  const [editLog, setEditLog] = useState<ContactLog | null>(null);
  const [showDismissed, setShowDismissed] = useState(false);
  useEffect(() => {
    if (query.get("log") === "1") setDlg("log");
  }, [query]);

  const recs = useMemo(() => (data?.c ? recommendForCustomer(data.c, data.products, data.tags) : []), [data]);

  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  if (!data.c) return <ErrorBox error="找不到這位客戶（可能已刪除）" />;
  const { c, settings } = data;
  const t = today();
  const st = contactStatus(c, settings.remindDays, t);
  const age = ageOn(c.birthday, t);
  const mask = settings.maskSensitive;
  const custName = (cid: string) => data.customers.find((x) => x.id === cid)?.name ?? "（已刪除）";
  const prodName = (pid?: string) => data.products.find((x) => x.id === pid)?.name ?? "—";
  const closeDlg = () => {
    setDlg(null);
    setEditLog(null);
    if (query.get("log")) history.replaceState(null, "", `#/customers/${id}`);
  };

  const del = async () => {
    const ok = await ask({ title: `刪除客戶 ${c.name}`, message: "客戶會被移到已刪除（軟刪除），聯繫紀錄與案件保留以便稽核，可在「資料備份 → 已刪除資料」還原。", confirmText: "刪除", danger: true, requireText: c.name });
    if (!ok) return;
    await deleteCustomer(c.id);
    toast("已刪除客戶");
    go("#/customers");
  };

  const visibleRecs = recs.filter((r) => showDismissed || !data.dismissed.has(r.productId));
  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "overview", label: "總覽" },
    { id: "contacts", label: "聯繫紀錄", count: data.logs.length },
    { id: "opps", label: "銷售機會", count: data.opps.length },
    { id: "cases", label: "服務案件", count: data.cases.length },
    { id: "recs", label: "商品推薦" },
    { id: "bought", label: "已購買商品", count: data.txs.length },
    { id: "network", label: "人脈關係", count: data.rels.length + data.refs.length },
    { id: "files", label: "附件與備註", count: data.files.length },
  ];

  return (
    <>
      <a className="btn btn-sm btn-ghost" href="#/customers" style={{ marginBottom: 8 }}>
        ← 客戶列表
      </a>
      <div className="card">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <Avatar name={c.name} photoId={c.photoId} size={60} />
          <div className="row-main">
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <h1 style={{ fontSize: 20 }}>{c.name}</h1>
              {c.nickname && <span className="muted">（{c.nickname}）</span>}
              <GradeBadge grade={c.grade} status={c.gradeStatus} />
            </div>
            <div className="meta muted small">
              {c.code}
              {age != null && `・${age} 歲`}
              {c.occupation && `・${c.occupation}`}
            </div>
            <div className="inline" style={{ marginTop: 4 }}>
              <span className={`badge ${st === "已逾期" ? "badge-danger" : st === "今日應聯繫" ? "badge-warn" : st === "即將到期" ? "badge-info" : ""}`}>
                {st}
                {st === "已逾期" && ` ${overdueDays(c, t)} 天`}
              </span>
              {st !== "拒絕聯繫" && st !== "暫停聯繫" && <span className="small muted">下次聯繫 {fmtDate(c.nextContactDate)}</span>}
            </div>
          </div>
        </div>
        <div className="inline" style={{ marginTop: 12 }}>
          <button className="btn btn-primary btn-sm" onClick={() => setDlg("log")}>
            <PhoneCall size={16} /> 記錄聯繫
          </button>
          <a className="btn btn-sm" href={`#/customers/${id}/edit`}>
            <Edit3 size={16} /> 編輯
          </a>
          <button className="btn btn-sm" onClick={() => setDlg("grade")}>
            調整等級
          </button>
          <button className="btn btn-sm" onClick={() => setDlg("appt")}>
            <CalendarPlus size={16} /> 預約
          </button>
          {c.phone && (
            <a className="btn btn-sm" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>
              撥打
            </a>
          )}
          <button className="btn btn-sm btn-ghost" onClick={del} aria-label="刪除客戶">
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      <CustomerSummary
        data={data}
        recName={(() => {
          const r = recs.find((x) => !x.excluded && !data.dismissed.has(x.productId));
          return r ? `${prodName(r.productId)}（${r.level}）` : "";
        })()}
        needNames={(c.primaryNeedTagIds.length ? c.primaryNeedTagIds : c.needTagIds).map((x) => tagMap.get(x)?.name).filter(Boolean) as string[]}
      />
      <div className="cust-actions4">
        <button onClick={() => openVoice({ mode: "contact", customerId: c.id })}>
          <Mic size={22} /> 語音紀錄
        </button>
        {c.phone ? (
          <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} onClick={() => setTimeout(() => setDlg("log"), 400)}>
            <PhoneCall size={22} /> 電話聯繫
          </a>
        ) : (
          <button onClick={() => setDlg("log")}>
            <PhoneCall size={22} /> 電話聯繫
          </button>
        )}
        <button onClick={() => setDlg("case")}>
          <LifeBuoy size={22} /> 新增服務
        </button>
        <button onClick={() => setDlg("appt")}>
          <CalendarPlus size={22} /> 安排行程
        </button>
      </div>

      <div style={{ marginTop: 16 }}>
        <div className="small muted" style={{ marginBottom: 4 }}>完整資料</div>
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
      </div>

      {tab === "overview" && (
        <div className="grid grid-1 grid-2">
          <div className="card">
            <h3 style={{ marginBottom: 8 }}>聯絡資料</h3>
            <dl className="kv">
              <dt>電話</dt>
              <dd>{maskPhone(c.phone, mask) || "—"}</dd>
              <dt>LINE</dt>
              <dd>{c.line || "—"}</dd>
              <dt>Email</dt>
              <dd>{maskEmail(c.email, mask) || "—"}</dd>
              <dt>生日</dt>
              <dd>{mask && c.birthday ? c.birthday.slice(5) : fmtDate(c.birthday)}</dd>
              <dt>性別</dt>
              <dd>{c.gender || "—"}</dd>
              <dt>縣市</dt>
              <dd>{c.city || "—"}</dd>
              <dt>公司</dt>
              <dd>{c.company || "—"}</dd>
              <dt>家庭</dt>
              <dd>{[c.family, c.children].filter(Boolean).join("；") || "—"}</dd>
              <dt>來源</dt>
              <dd>
                {c.source || "—"}
                {c.referrerId && (
                  <>
                    ・介紹人 <a href={`#/customers/${c.referrerId}`}>{custName(c.referrerId)}</a>
                  </>
                )}
              </dd>
              <dt>偏好</dt>
              <dd>{[c.preferredChannel, c.preferredTime].filter(Boolean).join("・") || "—"}</dd>
            </dl>
          </div>
          <div className="card">
            <h3 style={{ marginBottom: 8 }}>分級與定聯</h3>
            <dl className="kv">
              <dt>等級</dt>
              <dd>
                {GRADE_LABEL[c.grade]}（{cycleLabel(settings.gradeCycles[c.grade])}）
              </dd>
              <dt>最近有效聯繫</dt>
              <dd>{fmtDate(c.lastEffectiveContactAt)}</dd>
              <dt>下次應聯繫</dt>
              <dd>{fmtDate(c.nextContactDate)}</dd>
              <dt>行銷同意</dt>
              <dd>{c.doNotContact ? "拒絕聯繫" : c.marketingConsent ? "同意" : "不同意"}{c.contactPaused ? "・暫停中" : ""}</dd>
            </dl>
            <h3 style={{ margin: "12px 0 6px" }}>等級變更歷程</h3>
            <ul className="timeline">
              {data.history.map((h) => (
                <li key={h.id}>
                  <div className="when">{isoToDate(h.createdAt)}</div>
                  {h.from ? `${h.from} → ${h.to}` : `建立為 ${h.to} 級`}
                  {h.reason && <span className="muted">（{h.reason}）</span>}
                </li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h3 style={{ marginBottom: 8 }}>需求與標籤</h3>
            <div className="small muted">族群</div>
            <TagList ids={c.segmentTagIds} tagMap={tagMap} max={20} />
            <div className="small muted" style={{ marginTop: 6 }}>
              需求（★ 主要）
            </div>
            <div className="chips chips-sm">
              {c.needTagIds.map((tid) => (
                <span key={tid} className="chip">
                  {c.primaryNeedTagIds.includes(tid) ? "★ " : ""}
                  {tagMap.get(tid)?.name}
                </span>
              ))}
            </div>
            <div className="small muted" style={{ marginTop: 6 }}>
              興趣／資格、情境
            </div>
            <TagList ids={[...c.interestTagIds, ...c.scenarioTagIds]} tagMap={tagMap} max={20} />
            <dl className="kv" style={{ marginTop: 8 }}>
              <dt>人生階段</dt>
              <dd>{c.lifeStage || "—"}</dd>
              <dt>預算</dt>
              <dd>
                {c.budgetMin != null || c.budgetMax != null
                  ? `${c.budgetMin != null ? money(c.budgetMin, c.budgetCurrency) : ""} ~ ${c.budgetMax != null ? money(c.budgetMax, c.budgetCurrency) : ""}（${{ once: "一次性", month: "每月", year: "每年" }[c.budgetPeriod ?? "once"]}）`
                  : "未填寫"}
              </dd>
              <dt>拒絕類別</dt>
              <dd>{c.rejectedCategories.join("、") || "—"}</dd>
            </dl>
          </div>
          <div className="card">
            <h3 style={{ marginBottom: 8 }}>最近動態</h3>
            {data.logs.length === 0 ? (
              <p className="muted small">尚無聯繫紀錄</p>
            ) : (
              <ul className="timeline">
                {data.logs.slice(0, 4).map((l) => (
                  <li key={l.id} className={l.effective ? "" : "off"}>
                    <div className="when">
                      {isoToDate(l.at)}・{l.channel}・{l.result}
                    </div>
                    <div className="ellipsis">{l.content || "（無內容）"}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {tab === "contacts" && (
        <>
          <div className="toolbar">
            <button className="btn btn-primary btn-sm" onClick={() => setDlg("log")}>
              <Plus size={16} /> 記錄聯繫
            </button>
            <span className="small muted">灰點＝非有效聯繫（不影響定聯日期）</span>
          </div>
          {data.logs.length === 0 ? (
            <Empty title="還沒有聯繫紀錄" />
          ) : (
            <ul className="timeline">
              {data.logs.map((l) => (
                <li key={l.id} className={l.effective ? "" : "off"}>
                  <div className="when">
                    {new Date(l.at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", dateStyle: "medium", timeStyle: "short" })}・{l.channel}・
                    <b>{l.result}</b>
                    {l.effective ? " ✓有效" : ""}
                    {l.stage ? `・${settings.salesStages[l.stage - 1]}` : ""}
                  </div>
                  {l.content && <div style={{ whiteSpace: "pre-line" }}>{l.content}</div>}
                  <div className="small muted">
                    {[l.reaction && `反應：${l.reaction}`, l.needs && `需求：${l.needs}`, l.concerns && `顧慮：${l.concerns}`, l.objections && `異議：${l.objections}`, l.nextAction && `下一步：${l.nextAction}`, l.nextDate && `下次：${l.nextDate}`]
                      .filter(Boolean)
                      .join("｜")}
                  </div>
                  {l.attachmentIds.length > 0 && <div className="small">📎 {l.attachmentIds.length} 個附件（見「附件與備註」）</div>}
                  <div className="inline">
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => {
                        setEditLog(l);
                        setDlg("log");
                      }}
                    >
                      編輯
                    </button>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={async () => {
                        if (await ask({ title: "刪除聯繫紀錄", message: "刪除後會重新計算下次應聯繫日。", danger: true, confirmText: "刪除" })) {
                          await deleteContactLog(l.id);
                          toast("已刪除");
                        }
                      }}
                    >
                      刪除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === "opps" && (
        <>
          <div className="toolbar">
            <button className="btn btn-primary btn-sm" onClick={() => setDlg("opp")}>
              <Handshake size={16} /> 新增銷售機會
            </button>
          </div>
          {data.opps.length === 0 ? (
            <Empty title="還沒有銷售機會" text="一位客戶可以同時有多個銷售機會" />
          ) : (
            <div className="list">
              {data.opps.map((o) => (
                <a key={o.id} className="item" href={`#/opportunities/${o.id}`}>
                  <div className="row-main">
                    <b>{o.name}</b>
                    <div className="meta">
                      {o.stage}. {settings.salesStages[o.stage - 1]}・{prodName(o.productId)}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <span className={`badge ${o.status === "已成交" ? "badge-ok" : o.status === "進行中" ? "badge-info" : ""}`}>{o.status}</span>
                    <div className="meta">{money(o.amount, o.currency)}</div>
                  </div>
                </a>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "cases" && (
        <>
          <div className="toolbar">
            <button className="btn btn-primary btn-sm" onClick={() => setDlg("case")}>
              <LifeBuoy size={16} /> 新增服務案件
            </button>
            {(c.doNotContact || !c.marketingConsent) && <span className="small muted">客戶拒絕行銷，但售後服務仍可正常處理</span>}
          </div>
          {data.cases.length === 0 ? (
            <Empty title="沒有服務案件" />
          ) : (
            <div className="list">
              {data.cases.map((s) => (
                <a key={s.id} className="item" href={`#/service/${s.id}`}>
                  <div className="row-main">
                    <b>{s.title}</b>
                    <div className="meta">
                      {s.code}・{settings.serviceStages[s.stage - 1]}・{PRIORITY_LABEL[s.priority]}
                    </div>
                  </div>
                  <span className={`badge ${s.priority === "P1" && s.status !== "已完成" ? "badge-danger" : s.status === "已完成" ? "badge-ok" : ""}`}>{s.status}</span>
                </a>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "recs" && (
        <>
          <div className="notice" style={{ marginBottom: 10 }}>
            依客戶需求、族群、預算、人生階段、使用情境自動計算，資料一改就會重新計算。分數只代表資料符合程度，不是成交機率。
          </div>
          <label className="check small">
            <input type="checkbox" checked={showDismissed} onChange={(e) => setShowDismissed(e.target.checked)} />
            顯示「暫不推薦」的商品（{data.dismissed.size}）
          </label>
          {data.products.length === 0 ? (
            <Empty title="商品資料庫還是空的" action={<a className="btn btn-primary" href="#/products/new">新增商品</a>} />
          ) : (
            <div className="list">
              {visibleRecs.map((r) => (
                <RecCard key={r.productId} r={r} product={data.products.find((p) => p.id === r.productId)!} customer={c} tagMap={tagMap} mode="product" dismissed={data.dismissed.has(r.productId)} />
              ))}
            </div>
          )}
        </>
      )}

      {tab === "bought" && (
        <>
          <p className="small muted">來自「已成交」的銷售機會；每個機會只計一次。</p>
          {data.txs.length === 0 ? (
            <Empty title="尚無購買紀錄" />
          ) : (
            <div className="list">
              {data.txs
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((t) => (
                  <a key={t.id} className="item" href={`#/opportunities/${t.opportunityId}`}>
                    <div className="row-main">
                      <b>{prodName(t.productId)}</b>
                      <div className="meta">{fmtDate(t.date)}</div>
                    </div>
                    <b>{money(t.amount, t.currency)}</b>
                  </a>
                ))}
            </div>
          )}
        </>
      )}

      {tab === "network" && (
        <>
          <div className="toolbar">
            <button className="btn btn-sm btn-primary" onClick={() => setDlg("rel")}>
              <Users size={16} /> 新增關係
            </button>
            <button className="btn btn-sm" onClick={() => setDlg("ref")}>
              <UserPlus size={16} /> 新增轉介
            </button>
          </div>
          <h3 style={{ margin: "6px 0" }}>人脈關係</h3>
          {data.rels.length === 0 ? (
            <p className="muted small">尚未建立</p>
          ) : (
            <div className="list">
              {data.rels.map((r) => {
                const other = r.fromCustomerId === id ? r.toCustomerId : r.fromCustomerId;
                return (
                  <div key={r.id} className="item" style={{ cursor: "default" }}>
                    <span className="badge">{r.type}</span>
                    <a className="row-main" href={`#/customers/${other}`}>
                      <b>{custName(other)}</b>
                      {r.note && <div className="meta">{r.note}</div>}
                    </a>
                    <button
                      className="icon-btn"
                      aria-label="刪除關係"
                      onClick={async () => {
                        if (await ask({ title: "刪除人脈關係", message: `刪除與 ${custName(other)} 的「${r.type}」關係？`, danger: true, confirmText: "刪除" })) await softDelete("customerRelationships", r.id);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <h3 style={{ margin: "14px 0 6px" }}>轉介紀錄</h3>
          {data.refs.length === 0 ? (
            <p className="muted small">尚無</p>
          ) : (
            <div className="list">
              {data.refs.map((r) => (
                <div key={r.id} className="item" style={{ cursor: "default" }}>
                  <div className="row-main">
                    <b>{r.referrerId === id ? `介紹了 ${r.referredName}` : `由 ${custName(r.referrerId)} 介紹`}</b>
                    <div className="meta">{r.consent ? "已同意聯繫" : "尚未取得同意"}</div>
                  </div>
                  <span className="badge">{r.status}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "files" && <FilesTab id={id} note={c.note ?? ""} files={data.files} onSaveNote={async (note) => saveCustomer({ ...c, note })} />}

      {dlg === "log" && <ContactLogDialog customerId={id} existing={editLog ?? undefined} onClose={closeDlg} />}
      {dlg === "opp" && <OpportunityDialog customerId={id} onClose={closeDlg} />}
      {dlg === "case" && <ServiceCaseDialog customerId={id} onClose={closeDlg} />}
      {dlg === "appt" && <AppointmentDialog customerId={id} onClose={closeDlg} />}
      {dlg === "rel" && <RelationshipDialog customerId={id} onClose={closeDlg} />}
      {dlg === "ref" && <ReferralDialog referrerId={id} onClose={closeDlg} />}
      {dlg === "grade" && <GradeDialog id={id} current={c.grade} onClose={closeDlg} />}
    </>
  );
}

function GradeDialog({ id, current, onClose }: { id: string; current: Grade; onClose: () => void }) {
  const [g, setG] = useState<Grade>(current);
  const [reason, setReason] = useState("");
  return (
    <Modal
      title="調整客戶等級"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-primary"
            disabled={g === current}
            onClick={async () => {
              try {
                await changeGrade(id, g, reason);
                toast(`已調整為 ${g} 級，下次聯繫日已重新計算`);
                onClose();
              } catch (e) {
                errToast(e);
              }
            }}
          >
            儲存
          </button>
        </>
      }
    >
      <div className="form">
        <div className="inline">
          {(["A", "B", "C", "D"] as Grade[]).map((x) => (
            <button key={x} type="button" className={`btn ${g === x ? "btn-primary" : ""}`} onClick={() => setG(x)} aria-pressed={g === x}>
              {x} 級
            </button>
          ))}
        </div>
        <Field label="變更原因（會記錄在歷程）">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：需求明確、預計本季成交" />
        </Field>
      </div>
    </Modal>
  );
}

function FilesTab({ id, note, files, onSaveNote }: { id: string; note: string; files: FileRecord[]; onSaveNote: (n: string) => Promise<unknown> }) {
  const [n, setN] = useState(note);
  const [busy, setBusy] = useState(false);
  const open = (f: FileRecord) => {
    const u = URL.createObjectURL(f.blob);
    window.open(u, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  };
  return (
    <div className="grid grid-1 grid-2">
      <div className="card">
        <h3>備註</h3>
        <textarea value={n} onChange={(e) => setN(e.target.value)} maxLength={2000} style={{ marginTop: 8 }} aria-label="客戶備註" />
        <button
          className="btn btn-sm btn-primary"
          style={{ marginTop: 8 }}
          disabled={n === note || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onSaveNote(n);
              toast("備註已儲存");
            } catch (e) {
              errToast(e);
            }
            setBusy(false);
          }}
        >
          儲存備註
        </button>
      </div>
      <div className="card">
        <h3>附件</h3>
        <p className="small muted">只存在這台裝置；JPG、PNG、PDF、純文字，單檔 10 MB 內。</p>
        <label className="btn btn-sm">
          <Paperclip size={16} /> 上傳附件
          <input
            type="file"
            hidden
            multiple
            accept={ATTACH_TYPES.join(",")}
            onChange={async (e) => {
              for (const f of [...(e.target.files ?? [])]) {
                try {
                  if (!ATTACH_TYPES.includes(f.type) || f.size > MAX_FILE_BYTES) throw new Error(`「${f.name}」格式不支援或超過 10 MB`);
                  const blob = f.type.startsWith("image/") && f.type !== "image/gif" ? await compressImage(f) : f;
                  await putFile({ ownerType: "customer", ownerId: id, name: f.name, type: blob.type || f.type, size: blob.size, blob });
                  toast(`已上傳 ${f.name}`);
                } catch (err) {
                  errToast(err);
                }
              }
              e.target.value = "";
            }}
          />
        </label>
        <div className="list" style={{ marginTop: 10 }}>
          {files.length === 0 && <p className="muted small">尚無附件</p>}
          {files.map((f) => (
            <div key={f.id} className="item" style={{ cursor: "default" }}>
              <FileText size={18} />
              <button className="row-main btn-ghost" style={{ border: 0, background: "none", textAlign: "left", cursor: "pointer" }} onClick={() => open(f)}>
                <b>{f.name}</b>
                <div className="meta">
                  {(f.size / 1024).toFixed(0)} KB・{isoToDate(f.createdAt)}
                  {f.ownerType === "contact" ? "・聯繫紀錄附件" : ""}
                </div>
              </button>
              <button
                className="icon-btn"
                aria-label={`刪除 ${f.name}`}
                onClick={async () => {
                  if (await ask({ title: "刪除附件", message: `刪除「${f.name}」？此動作無法復原。`, danger: true, confirmText: "刪除" })) await deleteFile(f.id);
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

type SummaryData = {
  c: import("../lib/types").Customer;
  logs: ContactLog[];
  cases: import("../lib/types").ServiceCase[];
  appts: import("../lib/types").Appointment[];
  ctasks: import("../lib/types").CustomTask[];
};

/** 簡化摘要：一眼看到要做什麼（其他資料放在下方「完整資料」） */
function CustomerSummary({ data, recName, needNames }: { data: SummaryData; recName: string; needNames: string[] }) {
  const { c } = data;
  const openCases = data.cases.filter((x) => x.status !== "已完成" && x.status !== "已取消");
  const todo: { text: string; href?: string }[] = [
    ...data.appts.slice(0, 2).map((a) => ({ text: `行程 ${fmtDate(a.date)}${a.time ? " " + a.time : "（時間待確認）"} ${a.title}` })),
    ...openCases.slice(0, 2).map((x) => ({ text: `服務 ${x.priority} ${x.title}（${x.status}）`, href: `#/service/${x.id}` })),
    ...data.ctasks.slice(0, 3).map((x) => ({ text: `待辦 ${x.unscheduled ? "待安排" : fmtDate(x.dueDate)} ${x.title}` })),
  ];
  const comp = profileCompleteness(c);
  return (
    <div className="card" style={{ marginTop: 12 }}>
      <dl className="kv">
        <dt>主要需求</dt>
        <dd>{c.needSummary || needNames.join("、") || "尚未記錄"}</dd>
        {c.gradeReason && (
          <>
            <dt>分級原因</dt>
            <dd>{c.gradeReason}</dd>
          </>
        )}
        <dt>最近聯繫</dt>
        <dd>{data.logs[0] ? `${isoToDate(data.logs[0].at)}・${data.logs[0].result}` : "尚無紀錄"}</dd>
        <dt>下次聯繫</dt>
        <dd>{c.doNotContact || c.marketingConsent === false ? "不安排行銷定聯" : fmtDate(c.nextContactDate)}</dd>
        <dt>重點待辦</dt>
        <dd>
          {todo.length === 0
            ? "—"
            : todo.map((x, i) => (
                <div key={i}>{x.href ? <a href={x.href}>{x.text}</a> : x.text}</div>
              ))}
        </dd>
        <dt>推薦商品</dt>
        <dd>{recName || "—"}</dd>
      </dl>
      {data.logs.length > 0 && (
        <ul className="timeline" style={{ marginTop: 8 }}>
          {data.logs.slice(0, 2).map((l) => (
            <li key={l.id} className={l.effective ? "" : "off"}>
              <div className="when">
                {isoToDate(l.at)}・{l.channel}・{l.result}
              </div>
              <div className="ellipsis">{l.content || "（無內容）"}</div>
            </li>
          ))}
        </ul>
      )}
      {comp.missing.length > 0 && <p className="small muted" style={{ marginTop: 8 }}>下次聊天可以順便了解：{comp.missing.slice(0, 3).join("、")}</p>}
    </div>
  );
}
