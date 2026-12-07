// 共用元件：對話框、通知（含復原）、數量加減、迷你走勢圖。
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, X } from "lucide-react";
import { qtyText } from "./lib/logic";

// ---------------- 通知 ----------------
type ToastItem = { id: number; text: string; err?: boolean; action?: { label: string; run: () => void } };
let toasts: ToastItem[] = [];
const tl = new Set<() => void>();
let seq = 0;

export function toast(text: string, opt: { err?: boolean; action?: ToastItem["action"] } = {}) {
  const id = ++seq;
  toasts = [...toasts.slice(-2), { id, text, ...opt }];
  tl.forEach((f) => f());
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    tl.forEach((f) => f());
  }, opt.action ? 7000 : opt.err ? 5000 : 2500);
}
export const errToast = (e: unknown) => toast(String((e as Error)?.message ?? e), { err: true });

export function Toasts() {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((x) => x + 1);
    tl.add(f);
    return () => void tl.delete(f);
  }, []);
  return createPortal(
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.err ? "toast-err" : ""}`}>
          <span>{t.text}</span>
          {t.action && (
            <button
              onClick={() => {
                toasts = toasts.filter((x) => x.id !== t.id);
                tl.forEach((f) => f());
                t.action!.run();
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>,
    document.body,
  );
}

// ---------------- 對話框 ----------------
export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // onClose 放在 ref：不能讓 effect 每次 render 重跑（會把焦點從輸入框搶走、打斷注音輸入）
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !e.isComposing && close.current();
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
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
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

type AskOpts = { title: string; message: ReactNode; ok?: string; danger?: boolean };
let askState: (AskOpts & { resolve: (v: boolean) => void }) | null = null;
const al = new Set<() => void>();
export function ask(o: AskOpts): Promise<boolean> {
  return new Promise((resolve) => {
    askState = { ...o, resolve };
    al.forEach((f) => f());
  });
}
export function AskHost() {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((x) => x + 1);
    al.add(f);
    return () => void al.delete(f);
  }, []);
  if (!askState) return null;
  const s = askState;
  const done = (v: boolean) => {
    askState = null;
    s.resolve(v);
    al.forEach((f) => f());
  };
  return (
    <Modal
      title={s.title}
      onClose={() => done(false)}
      footer={
        <>
          <button className="btn" onClick={() => done(false)}>
            取消
          </button>
          <button className={`btn ${s.danger ? "btn-danger" : "btn-primary"}`} onClick={() => done(true)}>
            {s.ok ?? "確定"}
          </button>
        </>
      }
    >
      <div className="ask-msg">{s.message}</div>
    </Modal>
  );
}

// ---------------- 輸入 ----------------
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

export const numOrNull = (v: string): number | null => {
  if (v.trim() === "") return null;
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};

/** 數量加減：− [數字] + */
export function Stepper({ value, onChange, max, step = 1, label }: { value: number; onChange: (v: number) => void; max?: number; step?: number; label: string }) {
  const [text, setText] = useState(value ? String(value) : "");
  const [editing, setEditing] = useState(false);
  const shown = editing ? text : value ? qtyText(value) : "";
  const clamp = (n: number) => Math.max(0, max != null ? Math.min(max, n) : n);
  return (
    <div className={`stepper ${value > 0 ? "on" : ""}`}>
      <button type="button" onClick={() => onChange(clamp(Math.round((value - step) * 100) / 100))} disabled={value <= 0} aria-label={`${label} 減 ${step}`}>
        <Minus size={18} />
      </button>
      <input
        inputMode="decimal"
        value={shown}
        placeholder="0"
        aria-label={`${label} 數量`}
        onFocus={() => {
          setText(value ? String(value) : "");
          setEditing(true);
        }}
        onChange={(e) => {
          const n = numOrNull(e.target.value);
          const v = n == null ? 0 : clamp(n);
          // 超過上限（例如超過庫存）時直接顯示上限，不讓畫面和實際數字不一致
          setText(n != null && v !== n ? String(v) : e.target.value);
          onChange(v);
        }}
        onBlur={() => setEditing(false)}
      />
      <button type="button" onClick={() => onChange(clamp(Math.round((value + step) * 100) / 100))} disabled={max != null && value >= max} aria-label={`${label} 加 ${step}`}>
        <Plus size={18} />
      </button>
    </div>
  );
}

/** 迷你價格走勢圖 */
export function Spark({ points, w = 96, h = 28 }: { points: number[]; w?: number; h?: number }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const sx = (i: number) => (i / (points.length - 1)) * (w - 4) + 2;
  const sy = (v: number) => (max === min ? h / 2 : h - 3 - ((v - min) / (max - min)) * (h - 6));
  const d = points.map((v, i) => `${i ? "L" : "M"}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join(" ");
  const up = points[points.length - 1] >= points[0];
  return (
    <svg className={`spark ${up ? "up" : "down"}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={d} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Pct({ v }: { v: number | null }) {
  if (v == null) return null;
  return <span className={v > 0 ? "up-txt" : v < 0 ? "down-txt" : "muted"}>{v > 0 ? "▲" : v < 0 ? "▼" : ""}{Math.abs(v)}%</span>;
}
