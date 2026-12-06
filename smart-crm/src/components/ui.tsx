import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ArrowLeft, Check, Inbox, Loader2, Plus, Search, X } from "lucide-react";
import { createTag } from "../lib/store";
import { usePhotoUrl } from "../lib/hooks";
import type { Customer, Grade, ID, Tag, TagGroup } from "../lib/types";

// ---------------- 通知 ----------------

type ToastItem = { id: number; text: string; kind: "ok" | "err" | "info" };
let toasts: ToastItem[] = [];
const toastListeners = new Set<() => void>();
let toastSeq = 0;

export function toast(text: string, kind: ToastItem["kind"] = "ok") {
  const id = ++toastSeq;
  toasts = [...toasts, { id, text, kind }];
  toastListeners.forEach((f) => f());
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    toastListeners.forEach((f) => f());
  }, kind === "err" ? 5000 : 2600);
}

export function errToast(e: unknown) {
  toast(String((e as Error)?.message ?? e), "err");
}

export function Toasts() {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((x) => x + 1);
    toastListeners.add(f);
    return () => void toastListeners.delete(f);
  }, []);
  return createPortal(
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          {t.kind === "err" ? <AlertTriangle size={16} /> : <Check size={16} />}
          <span>{t.text}</span>
        </div>
      ))}
    </div>,
    document.body,
  );
}

// ---------------- 對話框 ----------------

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // onClose 常是每次 render 都新建的函式；不能放進 effect 依賴，
  // 否則每打一個字就重新執行 effect、把焦點從輸入框搶走（注音／拼音組字會被打斷）。
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !e.isComposing && closeRef.current();
    addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => {
      removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, []);
  return createPortal(
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="關閉">
            <X size={20} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

type AskOpts = { title: string; message: ReactNode; confirmText?: string; danger?: boolean; requireText?: string };
let askState: (AskOpts & { resolve: (v: boolean) => void }) | null = null;
const askListeners = new Set<() => void>();

/** 確認對話框（取代 window.confirm）；requireText 需要輸入指定文字才能確認 */
export function ask(o: AskOpts): Promise<boolean> {
  return new Promise((resolve) => {
    askState = { ...o, resolve };
    askListeners.forEach((f) => f());
  });
}

export function AskHost() {
  const [, set] = useState(0);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    const f = () => {
      setTyped("");
      set((x) => x + 1);
    };
    askListeners.add(f);
    return () => void askListeners.delete(f);
  }, []);
  if (!askState) return null;
  const s = askState;
  const done = (v: boolean) => {
    askState = null;
    s.resolve(v);
    askListeners.forEach((f) => f());
  };
  const blocked = !!s.requireText && typed.trim() !== s.requireText;
  return (
    <Modal
      title={s.title}
      onClose={() => done(false)}
      footer={
        <>
          <button className="btn" onClick={() => done(false)}>
            取消
          </button>
          <button className={`btn ${s.danger ? "btn-danger" : "btn-primary"}`} disabled={blocked} onClick={() => done(true)}>
            {s.confirmText ?? "確定"}
          </button>
        </>
      }
    >
      <div className="ask-msg">{s.message}</div>
      {s.requireText && (
        <label className="field">
          <span>請輸入「{s.requireText}」以確認</span>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="確認文字" />
        </label>
      )}
    </Modal>
  );
}

// ---------------- 表單 ----------------

export function Field({ label, hint, children, required, className }: { label: string; hint?: ReactNode; children: ReactNode; required?: boolean; className?: string }) {
  return (
    <label className={`field ${className ?? ""}`}>
      <span>
        {label}
        {required && <b className="req">*</b>}
      </span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </label>
  );
}

export function numOrNull(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

const GROUP_LABEL: Record<TagGroup, string> = { segment: "族群", need: "需求", interest: "興趣／條件", scenario: "使用情境", custom: "自訂" };
export { GROUP_LABEL };

/** 標籤多選：搜尋、點選、快速新增 */
export function TagPicker({ label, group, value, onChange, tags, groups, hint, highlight, onToggleHighlight }: {
  label: string;
  group: TagGroup;
  value: ID[];
  onChange: (v: ID[]) => void;
  tags: Tag[];
  /** 可選的標籤群組（預設只有 group） */
  groups?: TagGroup[];
  hint?: ReactNode;
  /** 主要需求等標記 */
  highlight?: ID[];
  onToggleHighlight?: (id: ID) => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const gs = groups ?? [group];
  const pool = tags.filter((t) => gs.includes(t.group) && t.active);
  const byId = new Map(tags.map((t) => [t.id, t]));
  const opts = pool.filter((t) => !value.includes(t.id) && (!q || t.name.includes(q.trim())));
  const exact = pool.some((t) => t.name === q.trim());
  const add = async () => {
    try {
      const t = await createTag(q, group);
      onChange([...value, t.id]);
      setQ("");
    } catch (e) {
      errToast(e);
    }
  };
  return (
    <div className="field tagpicker">
      <span>{label}</span>
      <div className="chips">
        {value.map((id) => {
          const t = byId.get(id);
          const hi = highlight?.includes(id);
          return (
            <span key={id} className={`chip chip-on ${hi ? "chip-hi" : ""} ${t && !t.active ? "chip-off" : ""}`}>
              {onToggleHighlight && (
                <button type="button" className="chip-star" onClick={() => onToggleHighlight(id)} aria-label={hi ? "取消主要需求" : "設為主要需求"} title={hi ? "主要需求（點擊取消）" : "設為主要需求"}>
                  {hi ? "★" : "☆"}
                </button>
              )}
              {t?.name ?? "（已刪除）"}
              <button type="button" onClick={() => onChange(value.filter((x) => x !== id))} aria-label={`移除 ${t?.name ?? ""}`}>
                <X size={12} />
              </button>
            </span>
          );
        })}
        <button type="button" className="chip chip-add" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <Plus size={12} /> 選擇
        </button>
      </div>
      {open && (
        <div className="tag-pop">
          <div className="search">
            <Search size={14} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`搜尋或新增${GROUP_LABEL[group]}標籤`} aria-label={`搜尋${label}`} />
          </div>
          <div className="chips">
            {opts.map((t) => (
              <button type="button" key={t.id} className="chip" onClick={() => onChange([...value, t.id])}>
                {t.name}
                {gs.length > 1 && <em className="chip-g">{GROUP_LABEL[t.group]}</em>}
              </button>
            ))}
            {q.trim() && !exact && (
              <button type="button" className="chip chip-new" onClick={add}>
                <Plus size={12} /> 新增「{q.trim()}」
              </button>
            )}
            {!opts.length && !q.trim() && <small className="muted">沒有其他標籤</small>}
          </div>
        </div>
      )}
      {hint && <small className="hint">{hint}</small>}
    </div>
  );
}

/** 文字選項多選 */
export function MultiChoice({ label, options, value, onChange }: { label: string; options: readonly string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="chips">
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <button type="button" key={o} className={`chip ${on ? "chip-on" : ""}`} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}>
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TagList({ ids, tagMap, max = 6 }: { ids: ID[]; tagMap: Map<ID, Tag>; max?: number }) {
  const live = ids.map((id) => tagMap.get(id)).filter((t): t is Tag => !!t && t.active);
  if (!live.length) return null;
  return (
    <div className="chips chips-sm">
      {live.slice(0, max).map((t) => (
        <span key={t.id} className="chip">
          {t.name}
        </span>
      ))}
      {live.length > max && <span className="chip">+{live.length - max}</span>}
    </div>
  );
}

// ---------------- 顯示 ----------------

export function GradeBadge({ grade, status }: { grade: Grade; status?: "pending" | "suggested" | "confirmed" }) {
  if (status === "pending") return <span className="grade grade-P" title={`待分級（暫依 ${grade} 級週期提醒）`}>待分級</span>;
  return <span className={`grade grade-${grade}`}>{grade} 級</span>;
}

export function Avatar({ name, photoId, size = 40 }: { name: string; photoId?: ID | ""; size?: number }) {
  const url = usePhotoUrl(photoId);
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden>
      {url ? <img src={url} alt="" /> : (name.trim()[0] ?? "?")}
    </span>
  );
}

export function Photo({ id, alt, className }: { id?: ID; alt: string; className?: string }) {
  const url = usePhotoUrl(id);
  if (!url) return <div className={`photo-ph ${className ?? ""}`} aria-label={alt} />;
  return <img className={className} src={url} alt={alt} loading="lazy" />;
}

export function Empty({ title, text, action }: { title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={36} />
      <b>{title}</b>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Loading() {
  return (
    <div className="loading" role="status">
      <Loader2 className="spin" size={22} /> 載入中…
    </div>
  );
}

export function ErrorBox({ error }: { error: string }) {
  return (
    <div className="errorbox" role="alert">
      <AlertTriangle size={18} /> 讀取資料失敗：{error}
      <button className="btn btn-sm" onClick={() => location.reload()}>
        重新載入
      </button>
    </div>
  );
}

export function PageHeader({ title, back, actions, sub }: { title: string; back?: string; actions?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="page-head">
      {back && (
        <a className="icon-btn" href={back} aria-label="返回">
          <ArrowLeft size={20} />
        </a>
      )}
      <div className="page-title">
        <h1>{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} className={value === t.id ? "on" : ""} onClick={() => onChange(t.id)}>
          {t.label}
          {t.count != null && t.count > 0 && <em>{t.count}</em>}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="search">
      <Search size={16} />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {value && (
        <button className="icon-btn" onClick={() => onChange("")} aria-label="清除搜尋">
          <X size={14} />
        </button>
      )}
    </div>
  );
}

/** 可搜尋的客戶選擇 */
export function CustomerSelect({ customers, value, onChange, label = "客戶", required, exclude }: { customers: Customer[]; value: ID | ""; onChange: (id: ID) => void; label?: string; required?: boolean; exclude?: ID[] }) {
  const [q, setQ] = useState("");
  const list = useMemo(
    () => customers.filter((c) => !exclude?.includes(c.id) && (!q || c.name.includes(q) || c.code.includes(q.toUpperCase()) || (c.phone ?? "").includes(q))).slice(0, 50),
    [customers, q, exclude],
  );
  const cur = customers.find((c) => c.id === value);
  return (
    <Field label={label} required={required}>
      <div className="cselect">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={cur ? `已選：${cur.name}（輸入可搜尋其他人）` : "輸入姓名、編號或電話搜尋"} aria-label={`搜尋${label}`} />
        <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
          <option value="">— 請選擇 —</option>
          {cur && !list.includes(cur) && <option value={cur.id}>{cur.name}（{cur.code}）</option>}
          {list.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}（{c.code}）
            </option>
          ))}
        </select>
      </div>
    </Field>
  );
}

export function money(n: number | null | undefined, currency = "TWD") {
  if (n == null) return "—";
  return `${currency === "TWD" ? "NT$" : currency + " "}${Math.round(n).toLocaleString("zh-TW")}`;
}

export function pct(x: number | null) {
  return x == null ? "—" : `${Math.round(x * 100)}%`;
}

/** 遮蔽敏感資料：0912-345-678 → 0912-***-678 */
export function maskPhone(p?: string, on = false) {
  if (!p) return "";
  if (!on) return p;
  return p.replace(/(\d{3,4})[-\s]?(\d{3})[-\s]?(\d{3})/, "$1-***-$3");
}
export function maskEmail(e?: string, on = false) {
  if (!e || !on) return e ?? "";
  return e.replace(/^(.).*(@.*)$/, "$1***$2");
}
