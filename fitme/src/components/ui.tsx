import { X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

/** 全螢幕（手機）／置中（桌機）的面板 */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = o;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="pt-safe flex max-h-[100dvh] w-full max-w-lg flex-col overflow-hidden bg-cream-50 sm:max-h-[90vh] sm:rounded-2xl" style={{ height: "100dvh" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-cream-200 px-4 py-3">
          <h2 className="text-base font-bold text-forest-900">{title}</h2>
          <button className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-slate-500 hover:bg-cream-200" aria-label="關閉" onClick={onClose}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-4">{children}</div>
        {footer ? <div className="pb-safe border-t border-cream-200 bg-white px-4 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

export function NumField({ label, value, onChange, suffix, hint, estimated, required, onFocus }: { label: string; value?: number; onChange: (v?: number) => void; suffix?: string; hint?: string; estimated?: boolean; required?: boolean; onFocus?: () => void }) {
  return (
    <label className="block">
      <span className="label">
        {label}
        {required ? <span className="text-red-500"> *</span> : null}
        {estimated ? <span className="chip ml-1 bg-amber-100 text-amber-800">估算</span> : null}
      </span>
      <div className="relative">
        <input
          className="field num pr-11"
          type="number"
          inputMode="decimal"
          aria-label={label}
          onFocus={onFocus}
          value={value ?? ""}
          onChange={(e) => {
            const v = e.target.value === "" ? undefined : Number(e.target.value);
            onChange(v !== undefined && Number.isFinite(v) && v > 0 ? v : undefined);
          }}
        />
        {suffix ? <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{suffix}</span> : null}
      </div>
      {hint ? <span className="mt-0.5 block text-[11px] text-slate-400">{hint}</span> : null}
    </label>
  );
}

export function TextField({ label, value, onChange, placeholder, type = "text" }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input className="field" type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-cream-200 p-1">
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={`min-h-[40px] flex-1 rounded-lg px-2 text-sm font-semibold transition ${value === v ? "bg-white text-forest-800 shadow-sm" : "text-slate-500"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** Blob → 物件網址（自動釋放） */
export function useBlobURL(b?: Blob | null) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!b) return setUrl(undefined);
    const u = URL.createObjectURL(b);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [b]);
  return url;
}

export function Toast({ msg, onDone }: { msg: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  return (
    <div role="status" className="fixed inset-x-0 bottom-24 z-[60] mx-auto w-fit max-w-[90vw] rounded-full bg-forest-900/90 px-4 py-2 text-sm text-white shadow-lg">
      {msg}
    </div>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const node = msg ? <Toast msg={msg} onDone={() => setMsg(null)} /> : null;
  return [node, setMsg] as const;
}

/** 選圖片：相簿／拍照兩顆按鈕＋拖曳區 */
export function PickImage({ onFile, camera = "environment", label = "選擇圖片", compact }: { onFile: (f: File) => void; camera?: "user" | "environment"; label?: string; compact?: boolean }) {
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
      className={`rounded-2xl border-2 border-dashed ${over ? "border-forest-500 bg-forest-50" : "border-cream-300 bg-white"} ${compact ? "p-3" : "p-5"} text-center`}
    >
      <div className="flex flex-wrap justify-center gap-2">
        <label className="btn-primary cursor-pointer">
          相簿上傳
          <input type="file" accept="image/*" className="sr-only" aria-label={`${label}（相簿）`} onChange={(e) => (e.target.files?.[0] && onFile(e.target.files[0]), (e.target.value = ""))} />
        </label>
        <label className="btn-ghost cursor-pointer">
          拍照
          <input type="file" accept="image/*" capture={camera} className="sr-only" aria-label={`${label}（拍照）`} onChange={(e) => (e.target.files?.[0] && onFile(e.target.files[0]), (e.target.value = ""))} />
        </label>
      </div>
      <p className="mt-2 text-xs text-slate-400">JPG、PNG、WebP・電腦可拖曳圖片到這裡，或直接貼上（Ctrl/⌘＋V）</p>
    </div>
  );
}

/* ---------- 頁面內的確認視窗（不使用瀏覽器 confirm，嵌入式預覽中也能用） ---------- */
type Ask = { msg: string; ok: string; danger?: boolean; resolve: (v: boolean) => void };
let pushAsk: ((a: Ask) => void) | null = null;

export function askConfirm(msg: string, ok = "確定", danger = false): Promise<boolean> {
  return new Promise((resolve) => (pushAsk ? pushAsk({ msg, ok, danger, resolve }) : resolve(window.confirm(msg))));
}

export function ConfirmHost() {
  const [a, setA] = useState<Ask | null>(null);
  useEffect(() => {
    pushAsk = setA;
    return () => void (pushAsk = null);
  }, []);
  if (!a) return null;
  const done = (v: boolean) => (a.resolve(v), setA(null));
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-6" onClick={() => done(false)}>
      <div role="alertdialog" aria-modal="true" aria-label="確認" className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <p className="text-[15px] leading-relaxed text-slate-700">{a.msg}</p>
        <div className="mt-4 flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => done(false)}>取消</button>
          <button className={`${a.danger ? "btn bg-red-600 text-white" : "btn-primary"} flex-1`} onClick={() => done(true)}>{a.ok}</button>
        </div>
      </div>
    </div>
  );
}
