// VoiceAssistant（全域語音秘書）＋ VoiceConfirmationPanel。
// 三步驟：按語音鍵 → 說話或回答引導問題 → 確認後儲存。確認前不會寫入任何資料。
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, ChevronLeft, Keyboard, SkipForward, Loader2, Mic, MicOff, RotateCcw, Send, Square, Undo2, Volume2, VolumeX, X } from "lucide-react";
import { Photo, errToast, toast } from "../components/ui";
import { getSession, list, DEMO_WS } from "../lib/db";
import { getSettings, saveSettings } from "../lib/store";
import { DISCLAIMER } from "../lib/recommend";
import { chooseTarget, confirmTarget, nameCheckNeeded, rejectTarget, renameNewTarget, setOverride, type Draft, type DraftAction, type VoiceData } from "./draft";
import { customerHint, soundAlikeCustomers } from "./resolver";
import { executeDraft, undoLastVoiceOp, type ExecResult } from "./executor";
import { respond, startConversation, type Conversation } from "./conversation";
import { intakeProgress, pickNameChar, typeName } from "./intake";
import { homophones, surnameLength } from "./homophones";
import { REC_ERROR_TEXT, Recognizer, speak, speechSupported, stopSpeaking, ttsSupported, type RecError } from "./speech";
import type { ID } from "../lib/types";
import "./intake.css";

export type VoiceMode = Conversation["mode"];
export interface VoiceOpen {
  mode?: VoiceMode;
  customerId?: ID;
  /** 預先帶入的文字（例如從搜尋框） */
  text?: string;
}

const listeners = new Set<(o: VoiceOpen) => void>();
/** 從任何頁面開啟語音秘書 */
export function openVoice(o: VoiceOpen = {}) {
  listeners.forEach((f) => f(o));
}

export const MODE_TITLE: Record<VoiceMode, string> = {
  auto: "語音助理",
  customer: "語音建立客戶",
  contact: "語音定聯紀錄",
  service: "語音客戶服務",
  schedule: "語音行程安排",
};

type Status = "waiting" | "listening" | "recognizing" | "parsing" | "asking" | "organizing" | "confirm" | "saving" | "done" | "error";
const STATUS_TEXT: Record<Status, string> = {
  waiting: "等待中",
  listening: "聆聽中…再按一下結束",
  recognizing: "辨識中…",
  parsing: "解析中…",
  asking: "等待補充",
  organizing: "整理中…",
  confirm: "等待確認",
  saving: "儲存中…",
  done: "完成",
  error: "發生問題",
};

export async function loadVoiceData(): Promise<VoiceData> {
  const [customers, tags, products, cases, opportunities, appointments, customTasks, states, logs, settings] = await Promise.all([
    list("customers"),
    list("tags"),
    list("products"),
    list("serviceCases"),
    list("salesOpportunities"),
    list("appointments"),
    list("tasks"),
    list("taskStates"),
    list("contactLogs"),
    getSettings(),
  ]);
  return { customers, tags, products, cases, opportunities, appointments, customTasks, states, logs, settings };
}

interface Bubble {
  who: "me" | "ai";
  text: string;
}

export function VoiceHost() {
  const [open, setOpen] = useState<(VoiceOpen & { nonce: number }) | null>(null);
  useEffect(() => {
    let n = 0;
    const f = (o: VoiceOpen) => setOpen({ ...o, nonce: ++n });
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  if (!open) return null;
  return <VoiceSheet key={open.nonce} init={open} onClose={() => setOpen(null)} />;
}

function VoiceSheet({ init, onClose }: { init: VoiceOpen; onClose: () => void }) {
  const mode = init.mode ?? "auto";
  const [conv, setConv] = useState<Conversation>(() => startConversation(mode));
  const [data, setData] = useState<VoiceData | null>(null);
  const [status, setStatus] = useState<Status>("waiting");
  const [bubbles, setBubbles] = useState<Bubble[]>([{ who: "ai", text: conv.prompt }]);
  const [interim, setInterim] = useState("");
  const [text, setText] = useState(init.text ?? "");
  const [err, setErr] = useState("");
  const [tts, setTts] = useState(false);
  const [consent, setConsent] = useState<boolean | undefined>(undefined);
  const [askConsent, setAskConsent] = useState(false);
  const [result, setResult] = useState<ExecResult | null>(null);
  const [lastCustomerId, setLastCustomerId] = useState<ID | undefined>(init.customerId);
  const [editing, setEditing] = useState(false);
  const rec = useRef(new Recognizer());
  const saving = useRef(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pendingText = useRef("");
  const isDemo = getSession().workspaceId === DEMO_WS;
  const ctx = { currentCustomerId: init.customerId, lastCustomerId };

  useEffect(() => {
    Promise.all([loadVoiceData(), getSettings()]).then(([d, s]) => {
      setData(d);
      setTts(ttsSupported() && s.voiceTts !== false);
      setConsent(s.voiceCloudConsent);
    }, errToast);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const r = rec.current;
    return () => {
      document.body.style.overflow = prev;
      r.abort();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (data && pendingText.current) {
      const t = pendingText.current;
      pendingText.current = "";
      setText("");
      void handle(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [bubbles, conv, interim, result]);

  const say = useCallback(
    async (t: string) => {
      setBubbles((b) => [...b, { who: "ai", text: t }]);
      if (tts) await speak(t);
    },
    [tts],
  );

  const handle = useCallback(
    async (raw: string) => {
      const t = raw.trim();
      if (!t || !data) return;
      setErr("");
      setResult(null);
      setBubbles((b) => [...b, { who: "me", text: t }]);
      setStatus("parsing");
      try {
        // 若上一次已完成儲存，開始新的一輪（保留剛剛的客戶作為上下文）
        const base = conv.phase === "cancelled" ? startConversation(mode) : conv;
        const next = respond(base, t, data, ctx);
        setStatus("organizing");
        setConv(next);
        if (next.phase === "cancelled") {
          setStatus("waiting");
          await say(next.prompt);
          return;
        }
        setStatus(next.phase === "review" ? "confirm" : "asking");
        await say(next.prompt);
      } catch (e) {
        setStatus("error");
        setErr(String((e as Error)?.message ?? e));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, conv, mode, say, lastCustomerId],
  );

  const startListening = (consented = consent) => {
    setErr("");
    if (!speechSupported()) {
      setErr(REC_ERROR_TEXT.unsupported);
      inputRef.current?.focus();
      return;
    }
    if (!consented) {
      setAskConsent(true);
      return;
    }
    stopSpeaking();
    setInterim("");
    setStatus("listening");
    rec.current.start({
      onInterim: (s) => setInterim(s),
      onFinal: (s) => {
        setInterim("");
        void handle(s);
      },
      onError: (e: RecError) => {
        if (e === "aborted") return;
        setErr(REC_ERROR_TEXT[e]);
        setStatus("error");
        if (e === "not-allowed" || e === "unsupported" || e === "network") inputRef.current?.focus();
      },
      onEnd: () => setStatus((s) => (s === "listening" || s === "recognizing" ? "waiting" : s)),
    });
  };

  const micTap = () => {
    if (status === "listening") {
      setStatus("recognizing");
      rec.current.stop();
    } else startListening();
  };

  const giveConsent = async (ok: boolean) => {
    setAskConsent(false);
    setConsent(ok);
    try {
      await saveSettings({ voiceCloudConsent: ok });
    } catch (e) {
      errToast(e);
    }
    if (ok) setTimeout(() => startListening(true), 50);
    else inputRef.current?.focus();
  };

  const toggleTts = async () => {
    const v = !tts;
    setTts(v);
    if (!v) stopSpeaking();
    try {
      await saveSettings({ voiceTts: v });
    } catch {
      /* ignore */
    }
  };

  const submitText = () => {
    if (!text.trim()) return;
    if (!data) {
      // 資料還在載入：先排隊，載入後自動送出
      pendingText.current = text;
      setStatus("parsing");
      return;
    }
    const t = text;
    setText("");
    void handle(t);
  };

  const confirm = async () => {
    if (saving.current) return;
    saving.current = true;
    setStatus("saving");
    try {
      const r = await executeDraft(conv.draft);
      setResult(r);
      if (r.customerId) setLastCustomerId(r.customerId);
      setStatus("done");
      toast(r.already ? "這份內容已經儲存過，沒有重複建立" : "已儲存");
      await say(r.already ? "這份內容已經儲存過了，不會重複建立。" : "已經幫你儲存好了。");
      setData(await loadVoiceData());
      setConv({ ...startConversation(mode === "customer" ? "auto" : mode), phase: "cancelled" });
    } catch (e) {
      setStatus("error");
      setErr(String((e as Error)?.message ?? e));
    } finally {
      saving.current = false;
    }
  };

  const undo = async () => {
    try {
      const op = await undoLastVoiceOp();
      if (!op) {
        toast("沒有可以撤銷的語音操作", "err");
        return;
      }
      toast("已撤銷剛剛的語音操作");
      setResult(null);
      setData(await loadVoiceData());
      await say("已經撤銷剛剛儲存的內容。");
      setStatus("waiting");
    } catch (e) {
      errToast(e);
    }
  };

  const restart = () => {
    rec.current.abort();
    const c = startConversation(mode);
    setConv(c);
    setResult(null);
    setErr("");
    setBubbles([{ who: "ai", text: c.prompt }]);
    setStatus("waiting");
  };

  const toggle = (a: DraftAction) => data && setConv({ ...conv, draft: setOverride(conv.draft, a.key, { enabled: !a.enabled }, data, ctx) });
  const choose = (a: DraftAction, id: ID) => data && setConv({ ...conv, draft: setOverride(conv.draft, a.key, { chosen: id, enabled: true }, data, ctx) });
  const pickTarget = (id: ID) => {
    if (!data) return;
    const d = chooseTarget(conv.draft, id, data, ctx);
    afterCheck(d);
  };
  /** 客戶確認卡片的按鈕：更新草稿，說出下一個問題（或請使用者確認） */
  const afterCheck = (d: Draft, lead = "") => {
    const asking = !!d.question;
    const who = d.target.kind === "existing" || d.target.kind === "new" ? d.target.name : "";
    const prompt = asking ? `${lead}${d.question}` : `${lead || (who ? `好，客戶是「${who}」。` : "")}請確認以下整理結果，確認後才會儲存。`;
    setConv({ ...conv, draft: d, phase: asking ? "asking" : "review", prompt });
    setStatus(asking ? "asking" : "confirm");
    void say(prompt);
  };

  const applyEdit = (texts: string[]) => {
    if (!data) return;
    let c = startConversation(mode === "customer" ? "auto" : mode);
    for (const t of texts.map((x) => x.trim()).filter(Boolean)) c = respond(c, t, data, { ...ctx, forceCreate: mode === "customer" });
    setConv({ ...c, phase: "review" });
    setEditing(false);
    setStatus("confirm");
  };

  const d = conv.draft;
  const showPanel = !result && (conv.intake ? !!conv.intake.name && !conv.intake.nameCheck : conv.phase === "review" || d.actions.length > 0 || !!d.answer || d.target.kind === "ambiguous");
  const progress = conv.intake && conv.phase === "asking" ? intakeProgress(conv.intake) : null;
  const enabledCount = d.actions.filter((a) => a.enabled).length;
  const needCheck = !conv.intake && nameCheckNeeded(d);
  const productOf = (id: ID) => data?.products.find((p) => p.id === id);

  return createPortal(
    <div className="modal-back voice-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal voice-sheet" role="dialog" aria-modal="true" aria-label={MODE_TITLE[mode]}>
        <div className="modal-head">
          <h2>{MODE_TITLE[mode]}</h2>
          <div className="inline" style={{ gap: 2, flexWrap: "nowrap" }}>
            {ttsSupported() && (
              <button className="icon-btn" onClick={toggleTts} aria-label={tts ? "關閉語音回覆" : "開啟語音回覆"} aria-pressed={tts} title={tts ? "語音回覆：開" : "語音回覆：關"}>
                {tts ? <Volume2 size={20} /> : <VolumeX size={20} />}
              </button>
            )}
            <button className="icon-btn" onClick={restart} aria-label="重新開始">
              <RotateCcw size={18} />
            </button>
            <button className="icon-btn" onClick={onClose} aria-label="關閉">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className="modal-body voice-body" ref={bodyRef}>
          {!data ? (
            <p className="muted">
              <Loader2 className="spin" size={16} /> 載入中…
            </p>
          ) : (
            <>
              <div className="voice-chat" aria-live="polite">
                {bubbles.map((b, i) => (
                  <div key={i} className={`bubble bubble-${b.who}`}>
                    {b.text}
                  </div>
                ))}
                {interim && <div className="bubble bubble-me bubble-interim">{interim}</div>}
              </div>

              {askConsent && (
                <div className="card voice-consent" role="alertdialog" aria-label="語音辨識隱私說明">
                  <b>使用語音辨識前請先確認</b>
                  <p className="small">
                    語音辨識由你的瀏覽器提供（例如 Chrome、Safari），聲音<strong>可能會傳送到瀏覽器廠商的伺服器</strong>轉成文字。本系統不會保存錄音，也不會把資料傳到其他 AI 服務。
                    {isDemo ? "目前是示範資料。" : "你目前使用正式資料，說話內容可能包含客戶資訊，請確認可以接受。"}
                  </p>
                  <p className="small muted">不同意也沒關係，可以改用鍵盤上的麥克風聽寫或直接輸入文字，功能完全相同（鍵盤聽寫是否離線，依手機系統而定）。</p>
                  <div className="inline">
                    <button className="btn btn-primary btn-sm" onClick={() => giveConsent(true)}>
                      我了解，使用語音辨識
                    </button>
                    <button className="btn btn-sm" onClick={() => giveConsent(false)}>
                      只用文字輸入
                    </button>
                  </div>
                </div>
              )}

              {err && (
                <div className="voice-err" role="alert">
                  <AlertTriangle size={16} /> {err}
                </div>
              )}

              {conv.intake?.nameCheck && !result && (
                <NameCheck
                  name={conv.intake.nameCheck.name}
                  onPick={(i, ch) => setConv({ ...conv, intake: pickNameChar(conv.intake!, i, ch) })}
                  onType={(n) => setConv({ ...conv, intake: typeName(conv.intake!, n) })}
                  onOk={() => void handle("對")}
                />
              )}

              {needCheck && !result && (
                <CustomerCheck
                  draft={d}
                  data={data}
                  onYes={() => afterCheck(confirmTarget(d, data, ctx))}
                  onNo={() => afterCheck(rejectTarget(d, data, ctx))}
                  onRename={(n) => afterCheck(renameNewTarget(d, n, data, ctx), `改成「${n}」了。`)}
                  onPick={pickTarget}
                />
              )}

              {showPanel && (
                <ConfirmationPanel
                  conv={conv}
                  onToggle={toggle}
                  onChoose={choose}
                  onPickTarget={pickTarget}
                  onNoneOfThem={() => afterCheck(rejectTarget(d, data, ctx), "好。")}
                  productOf={productOf}
                  editing={editing}
                  onEdit={conv.intake ? undefined : () => setEditing(true)}
                  onApplyEdit={applyEdit}
                  onCancelEdit={() => setEditing(false)}
                  currentCustomerId={init.customerId}
                />
              )}

              {result && (
                <div className="card voice-done">
                  <b>
                    <Check size={18} /> {result.already ? "已經儲存過（沒有重複建立）" : "已儲存"}
                  </b>
                  <ul className="small">
                    {result.summary.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                  <div className="inline">
                    {result.customerId && (
                      <a className="btn btn-sm" href={`#/customers/${result.customerId}`} onClick={onClose}>
                        查看客戶
                      </a>
                    )}
                    {!result.already && (
                      <button className="btn btn-sm" onClick={undo}>
                        <Undo2 size={16} /> 撤銷這次操作
                      </button>
                    )}
                    <button className="btn btn-sm btn-primary" onClick={restart}>
                      再說一件事
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        <div className="voice-foot">
          <div className="voice-status" aria-live="polite">
            <span className={`dot dot-${status}`} /> {STATUS_TEXT[status]}
          </div>
          {progress && (
            <div className="intake-bar">
              <button className="btn btn-sm btn-ghost" onClick={() => void handle("修改上一個")} disabled={progress.index <= 1}>
                <ChevronLeft size={16} /> 上一題
              </button>
              <span className="small muted" aria-live="polite">
                第 {progress.index}／{progress.total} 題：{progress.label}
              </span>
              <button className="btn btn-sm btn-ghost" onClick={() => void handle("跳過")}>
                跳過 <SkipForward size={16} />
              </button>
            </div>
          )}
          <div className="voice-controls">
            <button className={`mic-btn ${status === "listening" ? "on" : ""}`} onClick={micTap} disabled={!data || status === "saving"} aria-label={status === "listening" ? "停止聆聽" : "開始說話"}>
              {status === "listening" ? <Square size={30} /> : consent === false || !speechSupported() ? <MicOff size={32} /> : <Mic size={34} />}
              {status === "listening" && <span className="wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>}
            </button>
            {showPanel && !result && (
              <button className="btn btn-primary voice-confirm" onClick={confirm} disabled={status === "saving" || !enabledCount || d.target.kind === "ambiguous" || needCheck} title={needCheck ? "請先確認客戶姓名" : undefined}>
                {status === "saving" ? <Loader2 className="spin" size={18} /> : <Check size={18} />}
                確認儲存{enabledCount ? `（${enabledCount}）` : ""}
              </button>
            )}
          </div>
          <div className="voice-text">
            <Keyboard size={18} className="muted" aria-hidden="true" />
            <textarea
              ref={inputRef}
              rows={1}
              value={text}
              placeholder="或打字／鍵盤聽寫／貼上"
              aria-label="文字輸入"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submitText();
                }
              }}
            />
            <button className="icon-btn" onClick={submitText} disabled={!text.trim()} aria-label="送出文字">
              <Send size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ConfirmationPanel({
  conv,
  onToggle,
  onChoose,
  onPickTarget,
  onNoneOfThem,
  productOf,
  editing,
  onEdit,
  onApplyEdit,
  onCancelEdit,
  currentCustomerId,
}: {
  currentCustomerId?: ID;
  conv: Conversation;
  onToggle: (a: DraftAction) => void;
  onChoose: (a: DraftAction, id: ID) => void;
  onPickTarget: (id: ID) => void;
  onNoneOfThem: () => void;
  productOf: (id: ID) => { name: string; photoIds: ID[] } | undefined;
  editing: boolean;
  onEdit?: () => void;
  onApplyEdit: (t: string[]) => void;
  onCancelEdit: () => void;
}) {
  const d = conv.draft;
  const [edit, setEdit] = useState(d.transcripts.join("\n"));
  useEffect(() => setEdit(d.transcripts.join("\n")), [d.transcripts, editing]);
  return (
    <section className="voice-panel" aria-label="確認內容">
      {d.target.kind === "ambiguous" && (
        <div className="card">
          <b>{d.target.alike ? `名單裡沒有「${d.target.ref}」，是不是這位？` : "請問是哪一位？"}</b>
          {d.target.alike && <p className="small muted">同音字容易聽錯，請點選正確的客戶。</p>}
          <div className="inline" style={{ marginTop: 8 }}>
            {d.target.candidates.map((c) => (
              <button key={c.id} className="btn btn-sm" onClick={() => onPickTarget(c.id)}>
                {c.label}
              </button>
            ))}
            {d.target.alike && (
              <button className="btn btn-sm btn-ghost" onClick={onNoneOfThem}>
                都不是
              </button>
            )}
          </div>
        </div>
      )}
      {d.target.kind === "existing" && d.actions.length > 0 && (
        <p className="small muted">
          客戶：<b>{d.target.name}</b>（{d.target.by}）
        </p>
      )}
      {currentCustomerId && d.actions.length > 0 && ((d.target.kind === "existing" && d.target.id !== currentCustomerId) || d.target.kind === "new") && (
        <div className="voice-err" role="alert">
          <AlertTriangle size={16} /> 注意：這次的操作對象不是目前頁面的客戶。請確認是否要改成處理「{d.target.kind === "existing" || d.target.kind === "new" ? d.target.name : ""}」。
        </div>
      )}
      {d.answer && (
        <div className="card">
          <b>{d.answer.title}</b>
          {d.answer.lines.length > 0 && (
            <ul className="voice-answer">
              {d.answer.lines.map((l, i) => (
                <li key={i}>{l.href ? <a href={l.href}>{l.text}</a> : l.text}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {d.actions.map((a) => (
        <ActionCard key={a.key} a={a} onToggle={() => onToggle(a)} onChoose={(id) => onChoose(a, id)} />
      ))}
      {d.recs.length > 0 && (
        <div className="card">
          <b>可以參考的商品（最多 3 項，不會自動成交或傳送）</b>
          <div className="voice-recs">
            {d.recs.map((r) => {
              const p = productOf(r.productId);
              if (!p) return null;
              return (
                <a key={r.productId} className="voice-rec" href={`#/products/${r.productId}`}>
                  <Photo id={p.photoIds[0]} alt={p.name} className="voice-rec-photo" />
                  <div>
                    <b>{p.name}</b> <span className="badge">{r.level}</span>
                    <div className="small">{r.reasons.slice(0, 2).join("；") || "—"}</div>
                    {r.parts.budget.note && <div className="small muted">預算：{r.parts.budget.note}</div>}
                    {r.risks.length > 0 && <div className="small muted">限制：{r.risks.slice(0, 2).join("；")}</div>}
                    {r.missing.length > 0 && <div className="small muted">待確認：{r.missing.slice(0, 2).join("；")}</div>}
                  </div>
                </a>
              );
            })}
          </div>
          {d.recs.some((r) => r.regulated) && <p className="small muted">{DISCLAIMER}</p>}
        </div>
      )}
      {d.transcripts.length > 0 &&
        (editing ? (
          <div className="card">
            <b>修改文字</b>
            <p className="small muted">每一行是一句話。修改後會重新整理，仍需按「確認儲存」才會寫入。</p>
            <textarea value={edit} onChange={(e) => setEdit(e.target.value)} rows={4} aria-label="修改辨識文字" style={{ width: "100%" }} />
            <div className="inline" style={{ marginTop: 8 }}>
              <button className="btn btn-sm btn-primary" onClick={() => onApplyEdit(edit.split("\n"))}>
                重新整理
              </button>
              <button className="btn btn-sm" onClick={onCancelEdit}>
                取消
              </button>
            </div>
          </div>
        ) : (
          d.actions.length > 0 && onEdit && (
            <p className="small muted">
              辨識錯了？可以直接說「不是兩萬，是一萬五」，或
              <button className="link-btn" onClick={onEdit}>
                點這裡修改文字
              </button>
              。取消勾選的項目不會儲存。
            </p>
          )
        ))}
    </section>
  );
}

function ActionCard({ a, onToggle, onChoose }: { a: DraftAction; onToggle: () => void; onChoose: (id: ID) => void }): ReactNode {
  return (
    <div className={`card voice-action ${a.enabled ? "" : "off"} ${a.suggestion ? "suggest" : ""}`}>
      <label className="check">
        <input type="checkbox" checked={a.enabled} onChange={onToggle} />
        <b>{a.title}</b>
        {a.suggestion && <span className="badge">建議</span>}
      </label>
      {a.lines.length > 0 && (
        <ul className="small">
          {a.lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      {a.choices && a.choices.length > 0 && (
        <div className="inline" role="radiogroup" aria-label="請選擇">
          {a.choices.map((c) => (
            <button key={c.id} className={`chip ${a.chosen === c.id ? "chip-on" : ""}`} role="radio" aria-checked={a.chosen === c.id} onClick={() => onChoose(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      {a.warnings.map((w, i) => (
        <div key={i} className="small voice-warn">
          <AlertTriangle size={14} /> {w}
        </div>
      ))}
    </div>
  );
}

/** 語音說出的客戶要先確認（同音字容易聽錯）：舊客戶「是這位嗎？」、新客戶逐字確認用字 */
function CustomerCheck({ draft, data, onYes, onNo, onRename, onPick }: { draft: Draft; data: VoiceData; onYes: () => void; onNo: () => void; onRename: (n: string) => void; onPick: (id: ID) => void }) {
  const t = draft.target;
  if (t.kind === "existing") {
    const c = data.customers.find((x) => x.id === t.id);
    const others = soundAlikeCustomers(t.name, data.customers).filter((x) => x.id !== t.id);
    return (
      <div className="card name-check customer-check" aria-label="確認客戶">
        <b>是這位客戶嗎？</b>
        <p className="small muted">同音字容易聽錯，儲存前請先確認是哪一位。</p>
        <div className="customer-check-who">
          <span className="name-char">{t.name}</span>
          {c && customerHint(c) && <span className="small muted">{customerHint(c)}</span>}
        </div>
        {others.length > 0 && (
          <div className="inline" style={{ marginTop: 8 }}>
            <span className="small muted">還有發音相近的：</span>
            {others.map((o) => (
              <button key={o.id} type="button" className="chip" onClick={() => onPick(o.id)}>
                {o.name}
              </button>
            ))}
          </div>
        )}
        <div className="inline" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-primary" onClick={onYes}>
            <Check size={18} /> 是這位：{t.name}
          </button>
          <button type="button" className="btn" onClick={onNo}>
            不是這位
          </button>
        </div>
      </div>
    );
  }
  if (t.kind !== "new") return null;
  const existing = soundAlikeCustomers(t.name, data.customers);
  return (
    <>
      <NameCheck
        key={t.name}
        name={t.name}
        onPick={(i, ch) => {
          const chars = [...t.name];
          chars[i] = ch;
          onRename(chars.join(""));
        }}
        onType={(n) => onRename(n.trim())}
        onOk={onYes}
      />
      {existing.length > 0 && (
        <div className="voice-warn small">
          <AlertTriangle size={14} /> 名單裡有發音相近的舊客戶，是要記在他名下嗎？
          {existing.map((o) => (
            <button key={o.id} type="button" className="chip" onClick={() => onPick(o.id)}>
              改選：{o.name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** 姓名用字確認：每個字下方列出同音字，點一下就換 */
function NameCheck({ name, onPick, onType, onOk }: { name: string; onPick: (i: number, ch: string) => void; onType: (n: string) => void; onOk: () => void }) {
  const [typed, setTyped] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // 對話區會自動捲到最下面；姓名卡片出現時改成讓卡片頂端（姓名本身）看得到
    const t = setTimeout(() => ref.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 400);
    return () => clearTimeout(t);
  }, []);
  const sl = surnameLength(name);
  const chars = [...name];
  return (
    <div className="card name-check" aria-label="確認姓名用字" ref={ref}>
      <b>請確認姓名用字</b>
      <p className="small muted">語音容易聽錯同音字，請點選正確的字；都對就按「姓名正確」。</p>
      <div className="name-cols">
        {chars.map((ch, i) => {
          const isHan = /[\u4e00-\u9fff]/u.test(ch);
          const alts = isHan ? homophones(ch, i < Math.max(sl, 1) ? "surname" : "given", 6) : [];
          return (
            <div key={i} className="name-col">
              <div className="name-char">{ch}</div>
              <div className="small muted">{!isHan ? "" : i < Math.max(sl, 1) ? "姓" : "名"}</div>
              <div className="name-alts">
                {alts.map((a) => (
                  <button key={a} type="button" className="chip" onClick={() => onPick(i, a)} aria-label={`第 ${i + 1} 個字改成「${a}」`}>
                    {a}
                  </button>
                ))}
                {isHan && !alts.length && <span className="small muted">沒有常見同音字</span>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="inline" style={{ marginTop: 10, flexWrap: "nowrap" }}>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="或直接輸入正確姓名" aria-label="直接輸入正確姓名" />
        <button
          type="button"
          className="btn btn-sm"
          disabled={!typed.trim()}
          onClick={() => {
            onType(typed);
            setTyped("");
          }}
        >
          套用
        </button>
      </div>
      <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 10 }} onClick={onOk}>
        <Check size={18} /> 姓名正確：{name}
      </button>
    </div>
  );
}
