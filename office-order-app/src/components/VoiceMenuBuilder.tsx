import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { createPortal } from "react-dom";
import { deletePhoto, getPhoto, putPhoto } from "../lib/db";
import { uid } from "../lib/id";
import { isValidPrice } from "../lib/pricing";
import { KIND_LABEL, type Kind, type MenuItem, type Order } from "../lib/types";
import { duplicateNotes, parseSpokenMenu, type DraftItem } from "../lib/voiceMenu";
import { MenuDictation, speechCtor, type DictationState } from "../lib/webSpeech";
import type { Update } from "./OrderEditor";
import { PriceInput, useObjectUrl, useToast } from "./ui";
import "../voice.css";

// 看圖語音建立菜單：一邊看菜單照片、一邊用說的（或鍵盤聽寫）建立品項。
// 照片只存在這台裝置（IndexedDB），不做 OCR、不上傳；品項與價格用本地規則解析，不用 AI。

interface Utterance {
  id: string;
  text: string;
  itemIds: string[];
}

interface Draft {
  items: DraftItem[];
  utterances: Utterance[];
}

const draftKey = (orderId: string, kind: Kind) => `office-voice-draft:${orderId}:${kind}`;

function loadDraft(orderId: string, kind: Kind): Draft {
  try {
    const raw = localStorage.getItem(draftKey(orderId, kind));
    if (raw) {
      const d = JSON.parse(raw) as Draft;
      if (Array.isArray(d.items) && Array.isArray(d.utterances)) return d;
    }
  } catch {
    /* 私密模式或被封鎖：不保存草稿 */
  }
  return { items: [], utterances: [] };
}

function saveDraft(orderId: string, kind: Kind, d: Draft | null) {
  try {
    if (d && (d.items.length || d.utterances.length)) localStorage.setItem(draftKey(orderId, kind), JSON.stringify(d));
    else localStorage.removeItem(draftKey(orderId, kind));
  } catch {
    /* 忽略 */
  }
}

// ---------------- 圖片檢視（雙指縮放、拖曳、按鈕縮放） ----------------

function ImageViewer({ blob, resetKey }: { blob: Blob | null; resetKey: string }) {
  const url = useObjectUrl(blob);
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const box = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; s: number; cx: number; cy: number; x: number; y: number } | null>(null);

  useEffect(() => setView({ s: 1, x: 0, y: 0 }), [resetKey]);

  const clamp = (s: number) => Math.min(6, Math.max(1, s));
  // 以畫面上某一點為中心縮放
  const zoomAt = useCallback((factor: number, px?: number, py?: number) => {
    setView((v) => {
      const s = clamp(v.s * factor);
      const rect = box.current?.getBoundingClientRect();
      const cx = px ?? (rect ? rect.width / 2 : 0);
      const cy = py ?? (rect ? rect.height / 2 : 0);
      const k = s / v.s;
      const x = s === 1 ? 0 : cx - (cx - v.x) * k;
      const y = s === 1 ? 0 : cy - (cy - v.y) * k;
      return { s, x, y };
    });
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const local = (e: RPointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onDown = (e: RPointerEvent) => {
    box.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), s: view.s, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, x: view.x, y: view.y };
    }
  };
  const onMove = (e: RPointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const now = local(e);
    pointers.current.set(e.pointerId, now);
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const p = pinch.current;
      const s = clamp((p.s * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(1, p.dist));
      const k = s / p.s;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      setView({ s, x: s === 1 ? 0 : mx - (p.cx - p.x) * k, y: s === 1 ? 0 : my - (p.cy - p.y) * k });
    } else if (pointers.current.size === 1) {
      setView((v) => (v.s === 1 ? v : { ...v, x: v.x + now.x - prev.x, y: v.y + now.y - prev.y }));
    }
  };
  const onUp = (e: RPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  return (
    <div className="vb-viewer">
      <div
        ref={box}
        className="vb-canvas"
        data-testid="menu-image-box"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={(e) => {
          const r = box.current!.getBoundingClientRect();
          if (view.s > 1) setView({ s: 1, x: 0, y: 0 });
          else zoomAt(2.2, e.clientX - r.left, e.clientY - r.top);
        }}
      >
        {url ? (
          <img
            src={url}
            alt="菜單圖片"
            draggable={false}
            data-testid="menu-image"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
          />
        ) : null}
      </div>
      {url ? (
        <div className="vb-zoom" role="group" aria-label="縮放">
          <button type="button" aria-label="放大" onClick={() => zoomAt(1.4)}>
            ＋
          </button>
          <button type="button" aria-label="縮小" onClick={() => zoomAt(1 / 1.4)}>
            −
          </button>
          <button type="button" aria-label="恢復原始比例" onClick={() => setView({ s: 1, x: 0, y: 0 })}>
            ⟲
          </button>
          <span className="vb-zoom-level" data-testid="zoom-level">
            {Math.round(view.s * 100)}%
          </span>
        </div>
      ) : null}
    </div>
  );
}

// ---------------- 主畫面 ----------------

const STATE_TEXT: Record<DictationState, string> = {
  idle: "尚未開始",
  starting: "準備麥克風…",
  listening: "聆聽中，請說品名和價格",
  restarting: "瀏覽器暫停了，正在接著聽…",
  stopped: "已停止",
  error: "無法使用語音",
};

export default function VoiceMenuBuilder({ kind, order, update, onClose }: { kind: Kind; order: Order; update: Update; onClose: (imported: number) => void }) {
  const toast = useToast();
  const label = KIND_LABEL[kind];
  const photoIds = order[kind].photoIds;
  const [photoIdx, setPhotoIdx] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [draft, setDraft] = useState<Draft>(() => loadDraft(order.id, kind));
  const history = useRef<Draft[]>([]);
  const [state, setState] = useState<DictationState>("idle");
  const [stateMsg, setStateMsg] = useState("");
  const [interim, setInterim] = useState("");
  const [typed, setTyped] = useState("");
  const [listOpen, setListOpen] = useState(() => loadDraft(order.id, kind).items.length > 0);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [typing, setTyping] = useState(false);
  const dictation = useRef<MenuDictation | null>(null);
  const supported = useMemo(() => speechCtor() !== null, []);
  const albumInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);

  const safeIdx = Math.min(photoIdx, Math.max(0, photoIds.length - 1));
  const photoId = photoIds[safeIdx];

  useEffect(() => {
    let alive = true;
    if (!photoId) {
      setBlob(null);
      return;
    }
    getPhoto(photoId).then((p) => alive && setBlob(p?.blob ?? null));
    return () => {
      alive = false;
    };
  }, [photoId]);

  // 草稿存在這台裝置，不小心關掉也不會不見
  useEffect(() => saveDraft(order.id, kind, draft), [draft, order.id, kind]);

  // 手機鍵盤開啟時，畫面高度跟著可視區域縮小，輸入框不會被鍵盤蓋住
  useEffect(() => {
    const vv = window.visualViewport;
    const apply = () => document.documentElement.style.setProperty("--vb-vh", `${Math.round(vv ? vv.height : window.innerHeight)}px`);
    apply();
    vv?.addEventListener("resize", apply);
    window.addEventListener("resize", apply);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      vv?.removeEventListener("resize", apply);
      window.removeEventListener("resize", apply);
      document.body.style.overflow = prev;
      dictation.current?.stop();
    };
  }, []);

  const commit = (fn: (d: Draft) => Draft) => {
    setDraft((d) => {
      history.current = [...history.current.slice(-29), d];
      return fn(d);
    });
  };

  /** 加入一段「已完成」的文字（語音最終結果或手動輸入） */
  const addText = useCallback((text: string) => {
    const parsed = parseSpokenMenu(text);
    if (!parsed.length) return 0;
    setDraft((d) => {
      history.current = [...history.current.slice(-29), d];
      const items = [...d.items];
      const ids: string[] = [];
      for (const p of parsed) {
        // 只說了價格：補到上一筆還沒有價格的品項
        if (!p.name && p.price !== null) {
          const last = items[items.length - 1];
          if (last && last.price === null) {
            items[items.length - 1] = { ...last, price: p.price, issues: last.issues.filter((x) => x !== "沒有聽到價格") };
            continue;
          }
        }
        const it: DraftItem = { id: uid("vi"), ...p };
        items.push(it);
        ids.push(it.id);
      }
      return { items, utterances: [...d.utterances, { id: uid("u"), text, itemIds: ids }].slice(-20) };
    });
    setListOpen(true);
    return parsed.length;
  }, []);

  const startMic = () => {
    setStateMsg("");
    if (!dictation.current)
      dictation.current = new MenuDictation({
        onState: (s, msg) => {
          setState(s);
          if (msg !== undefined || s === "listening") setStateMsg(msg ?? "");
        },
        onInterim: setInterim,
        onFinal: (t) => {
          const n = addText(t);
          if (!n) toast(`沒有從「${t}」找到品項，可以在下方修改後重新加入`, "error");
        },
      });
    dictation.current.start();
  };
  const stopMic = () => dictation.current?.stop();
  const listening = state === "listening" || state === "starting" || state === "restarting";

  const addPhotos = async (files: FileList | null, replace = false) => {
    if (!files?.length) return;
    const ok = Array.from(files).filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
    if (!ok.length) return toast("請選擇 JPG、PNG 或 WebP 圖片", "error");
    const ids: string[] = [];
    for (const f of ok) {
      const id = uid("ph");
      await putPhoto({ id, orderId: order.id, kind, name: f.name || "菜單.jpg", blob: f });
      ids.push(id);
    }
    if (replace && photoId) {
      await deletePhoto(photoId);
      update((o) => void (o[kind].photoIds = o[kind].photoIds.map((x) => (x === photoId ? ids[0] : x)).concat(ids.slice(1))));
    } else {
      update((o) => void (o[kind].photoIds = [...o[kind].photoIds, ...ids]));
      setPhotoIdx(photoIds.length);
    }
  };

  const notes = duplicateNotes(draft.items);
  const incomplete = draft.items.filter((i) => !i.name.trim() || !isValidPrice(i.price));
  const flagged = draft.items.filter((i) => i.issues.length || notes.has(i.id));

  const importAll = () => {
    if (!draft.items.length) return toast("還沒有品項", "error");
    if (incomplete.length) {
      setListOpen(true);
      return toast(`還有 ${incomplete.length} 項缺品名或價格（紅框），請補上或刪除`, "error");
    }
    if (flagged.length && !window.confirm(`有 ${flagged.length} 項標示「待確認」（例如重複或價格偏高）。確定都匯入嗎？`)) return;
    const items: MenuItem[] = draft.items.map((i) => ({ id: uid("i"), category: "", name: i.name.trim(), variants: [{ id: uid("v"), label: "", price: i.price as number }], flags: [] }));
    update((o) => void o[kind].menu.items.push(...items));
    saveDraft(order.id, kind, null);
    dictation.current?.stop();
    onClose(items.length);
  };

  // 編輯不計入復原紀錄（復原針對「新增一筆」這類動作）
  const editItem = (id: string, patch: Partial<DraftItem>) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((i) =>
        i.id === id
          ? { ...i, ...patch, issues: i.issues.filter((x) => !(patch.price !== undefined && /價格/.test(x)) && !(patch.name !== undefined && /品名/.test(x))) }
          : i,
      ),
    }));

  // 用 portal 掛到 body：避免外層卡片的樣式讓 position: fixed 偏移
  return createPortal(
    <div className={`vb ${typing ? "vb-typing" : ""}`} role="dialog" aria-modal="true" aria-label={`看圖語音建立${label}菜單`}>
      <header className="vb-head">
        <button type="button" className="icon-btn" aria-label="關閉" onClick={() => onClose(0)}>
          ✕
        </button>
        <h2 className="grow">
          🎙️ 看圖語音建立{label}菜單
        </h2>
        <span className="chip draft" data-testid="item-count">
          {draft.items.length} 項
        </span>
      </header>

      <div className="vb-body">
        {/* 菜單圖片 */}
        <section className="vb-image" aria-label="菜單圖片">
          {photoIds.length ? (
            <>
              <ImageViewer blob={blob} resetKey={photoId ?? ""} />
              <div className="vb-photos" role="group" aria-label="切換菜單圖片">
                {photoIds.map((id, i) => (
                  <button key={id} type="button" aria-pressed={i === safeIdx} onClick={() => setPhotoIdx(i)}>
                    {i + 1}
                  </button>
                ))}
                <button type="button" aria-label="新增圖片" onClick={() => albumInput.current?.click()}>
                  ＋
                </button>
                <button type="button" aria-label="更換這張圖片" className="wide" onClick={() => replaceInput.current?.click()}>
                  更換
                </button>
              </div>
            </>
          ) : (
            <div className="vb-empty">
              <p className="bold">先放一張菜單圖片，方便一邊看一邊唸</p>
              <p className="hint">圖片只存在這台裝置，用來給你看，不會辨識文字、也不會上傳。</p>
              <div className="row" style={{ justifyContent: "center" }}>
                <button type="button" className="btn primary" onClick={() => cameraInput.current?.click()}>
                  📷 開相機拍菜單
                </button>
                <button type="button" className="btn" onClick={() => albumInput.current?.click()}>
                  🖼 從相簿選圖片
                </button>
              </div>
              <p className="hint">支援 JPG、PNG、WebP，可以一次選多張。沒有圖片也可以直接用說的。</p>
            </div>
          )}
          <input ref={albumInput} type="file" accept="image/jpeg,image/png,image/webp,image/*" multiple hidden aria-label="從相簿選菜單圖片" onChange={(e) => (addPhotos(e.target.files), (e.target.value = ""))} />
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden aria-label="拍菜單" onChange={(e) => (addPhotos(e.target.files), (e.target.value = ""))} />
          <input ref={replaceInput} type="file" accept="image/jpeg,image/png,image/webp,image/*" hidden aria-label="更換菜單圖片" onChange={(e) => (addPhotos(e.target.files, true), (e.target.value = ""))} />
        </section>

        {/* 語音與品項 */}
        <section className="vb-panel" aria-label="語音輸入與品項">
          <div className="vb-mic-row">
            {supported ? (
              <button
                type="button"
                className={`vb-mic ${listening ? "on" : ""}`}
                aria-pressed={listening}
                aria-label={listening ? "停止語音輸入" : state === "stopped" ? "繼續說" : "開始語音輸入"}
                onClick={listening ? stopMic : startMic}
              >
                <span aria-hidden="true">{listening ? "■" : "🎙️"}</span>
                {listening ? "停止" : state === "stopped" || state === "error" ? (state === "error" ? "重試" : "繼續說") : "開始說"}
              </button>
            ) : null}
            <div className="grow" role="status" aria-live="polite">
              <div className={`vb-state ${listening ? "live" : ""}`} data-testid="mic-state">
                {supported ? STATE_TEXT[state] : "這個瀏覽器沒有語音辨識"}
              </div>
              <div className="vb-interim" data-testid="interim">
                {interim || "例：雞腿飯一百一十元，排骨飯九十五元"}
              </div>
            </div>
          </div>
          {stateMsg ? <div className="banner warn small">{stateMsg}</div> : null}
          <p className="hint small">先唸品名，再唸價格；可以一次唸很多項，用停頓或「然後」隔開。</p>

          <div className="vb-type">
            <textarea
              aria-label="輸入或聽寫菜單文字"
              rows={2}
              value={typed}
              onFocus={() => setTyping(true)}
              onBlur={(e) => {
                // 按「加入」時不要先收起版面（否則按鈕會移位、點不到）
                const box = e.currentTarget.parentElement;
                setTimeout(() => {
                  if (!box?.contains(document.activeElement)) setTyping(false);
                }, 200);
              }}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={supported ? "也可以點這裡，用鍵盤上的麥克風聽寫或打字" : "點這裡，用鍵盤上的麥克風聽寫：雞腿飯110、排骨飯95"}
            />
            <button
              type="button"
              className="btn primary"
              disabled={!typed.trim()}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                const n = addText(typed);
                if (n) setTyped("");
                else toast("沒有讀到品項，格式例如「雞腿飯110」", "error");
              }}
            >
              加入
            </button>
          </div>

          {draft.utterances.length ? (
            <details className="vb-log">
              <summary>修正辨識文字（最近 {Math.min(3, draft.utterances.length)} 句）</summary>
              {draft.utterances.slice(-3).map((u) => (
                <UtteranceEditor
                  key={u.id}
                  u={u}
                  onReplace={(text) =>
                    commit((d) => {
                      const parsed = parseSpokenMenu(text).map((p) => ({ id: uid("vi"), ...p }));
                      const pos = d.items.findIndex((i) => u.itemIds.includes(i.id));
                      const rest = d.items.filter((i) => !u.itemIds.includes(i.id));
                      const at = pos < 0 ? rest.length : pos;
                      return {
                        items: [...rest.slice(0, at), ...parsed, ...rest.slice(at)],
                        utterances: d.utterances.map((x) => (x.id === u.id ? { ...x, text, itemIds: parsed.map((p) => p.id) } : x)),
                      };
                    })
                  }
                />
              ))}
            </details>
          ) : null}

          <div className="vb-list-head">
            <button type="button" className="btn sm" aria-expanded={listOpen} onClick={() => setListOpen((v) => !v)}>
              已建立 {draft.items.length} 項 {listOpen ? "▾" : "▸"}
            </button>
            {flagged.length ? <span className="chip flag">{flagged.length} 項待確認</span> : null}
            <span className="grow" />
            <button type="button" className="btn sm ghost" disabled={!history.current.length} onClick={() => {
              const prev = history.current.pop();
              if (prev) setDraft(prev);
            }}>
              ↶ 復原
            </button>
          </div>

          {listOpen ? (
            <ul className="vb-items" aria-label="已建立的品項">
              {draft.items.map((it) => {
                const bad = !it.name.trim() || !isValidPrice(it.price);
                const issues = [...it.issues, ...(notes.has(it.id) ? [notes.get(it.id)!] : [])];
                const isEditing = editing === it.id || bad;
                return (
                  <li key={it.id} className={`vb-item ${bad ? "bad" : ""} ${issues.length ? "warn" : ""}`} data-testid="draft-item">
                    {isEditing ? (
                      <div className="vb-item-edit">
                        <input type="text" aria-label="品項名稱" placeholder="品名" value={it.name} onChange={(e) => editItem(it.id, { name: e.target.value })} />
                        <PriceInput label={`${it.name || "品項"}價格`} value={it.price} onChange={(p) => editItem(it.id, { price: p })} />
                        {!bad ? (
                          <button type="button" className="icon-btn" aria-label="完成編輯" onClick={() => setEditing(null)}>
                            ✓
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <div className="vb-item-view">
                        <span className="grow" data-testid="draft-name">{it.name}</span>
                        <span className="money bold" data-testid="draft-price">
                          ${it.price}
                        </span>
                        <button type="button" className="icon-btn" aria-label={`編輯${it.name}`} onClick={() => setEditing(it.id)}>
                          ✎
                        </button>
                      </div>
                    )}
                    <div className="row" style={{ gap: 4 }}>
                      {issues.map((x) => (
                        <span key={x} className="chip flag">
                          待確認：{x}
                        </span>
                      ))}
                      <span className="grow" />
                      <button type="button" className="btn sm ghost danger" aria-label={`刪除${it.name || "品項"}`} onClick={() => commit((d) => ({ ...d, items: d.items.filter((x) => x.id !== it.id) }))}>
                        刪除
                      </button>
                    </div>
                  </li>
                );
              })}
              <li className="row" style={{ padding: "6px 0" }}>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    const it: DraftItem = { id: uid("vi"), name: "", price: null, issues: [] };
                    commit((d) => ({ ...d, items: [...d.items, it] }));
                    setEditing(it.id);
                  }}
                >
                  ＋ 手動新增
                </button>
                <span className="grow" />
                {draft.items.length ? (
                  confirmClear ? (
                    <>
                      <button type="button" className="btn sm ghost" onClick={() => setConfirmClear(false)}>
                        取消
                      </button>
                      <button
                        type="button"
                        className="btn sm danger"
                        onClick={() => {
                          commit(() => ({ items: [], utterances: [] }));
                          setConfirmClear(false);
                        }}
                      >
                        確定清除全部
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn sm ghost danger" onClick={() => setConfirmClear(true)}>
                      清除全部
                    </button>
                  )
                ) : null}
              </li>
            </ul>
          ) : null}
          <p className="tiny muted vb-privacy">
            {supported
              ? "語音由瀏覽器的語音辨識服務處理（可能會傳到 Apple 或 Google 的伺服器），App 不錄音、不保存聲音。菜單圖片只存在這台裝置。"
              : "菜單圖片只存在這台裝置。用鍵盤麥克風聽寫時，語音由手機的輸入法處理。"}
          </p>
        </section>
      </div>

      <footer className="vb-foot">
        <button type="button" className="btn primary block" onClick={importAll} disabled={!draft.items.length} data-testid="import-btn">
          確認並匯入{label}菜單（{draft.items.length} 項）
        </button>
      </footer>
    </div>
    , document.body);
}

function UtteranceEditor({ u, onReplace }: { u: Utterance; onReplace: (text: string) => void }) {
  const [text, setText] = useState(u.text);
  useEffect(() => setText(u.text), [u.text]);
  return (
    <div className="vb-utter">
      <input type="text" aria-label="辨識文字" value={text} onChange={(e) => setText(e.target.value)} />
      <button type="button" className="btn sm" disabled={!text.trim() || text === u.text} onClick={() => onReplace(text)}>
        更新
      </button>
    </div>
  );
}
