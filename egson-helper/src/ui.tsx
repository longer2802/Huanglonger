import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";

export const go = (path: string) => {
  history.pushState(null, "", path);
  dispatchEvent(new PopStateEvent("popstate"));
};

export function Page({ title, children, back = true, right }: { title: string; children: ReactNode; back?: boolean; right?: ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-xl pb-10">
      <header className="sticky top-0 z-10 flex h-14 items-center gap-1 border-b border-[var(--line)] bg-[var(--bg)]/95 px-2 backdrop-blur">
        {back ? (
          <button className="flex h-11 w-11 items-center justify-center rounded-full active:bg-black/5" onClick={() => go("/")} aria-label="回首頁">
            <ChevronLeft size={24} />
          </button>
        ) : <div className="w-3" />}
        <h1 className="flex-1 text-lg font-bold">{title}</h1>
        {right}
      </header>
      <main className="space-y-4 p-4">{children}</main>
    </div>
  );
}

export const Spinner = ({ text = "載入中…" }: { text?: string }) => (
  <div className="flex items-center justify-center gap-2 py-10 text-[var(--mute)]"><Loader2 className="animate-spin" size={20} />{text}</div>
);

export const ErrorBox = ({ text, retry }: { text: string; retry?: () => void }) => (
  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
    {text}
    {retry && <button className="ml-2 font-semibold underline" onClick={retry}>再試一次</button>}
  </div>
);

type Toast = { text: string; kind: "ok" | "err" } | null;
const ToastCtx = createContext<(text: string, kind?: "ok" | "err") => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<Toast>(null);
  const show = useCallback((text: string, kind: "ok" | "err" = "ok") => {
    setT({ text, kind });
    setTimeout(() => setT((cur) => (cur?.text === text ? null : cur)), kind === "err" ? 6000 : 3000);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {t && (
        <div role="status" className={`fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md rounded-xl px-4 py-3 text-center text-sm font-medium text-white shadow-lg ${t.kind === "ok" ? "bg-[var(--brand)]" : "bg-red-600"}`}
          onClick={() => setT(null)}>{t.text}</div>
      )}
    </ToastCtx.Provider>
  );
}

export const FLAG: Record<string, { text: string; cls: string }> = {
  ok: { text: "準時", cls: "bg-emerald-100 text-emerald-800" },
  late: { text: "遲到", cls: "bg-orange-100 text-orange-800" },
  early: { text: "早退", cls: "bg-orange-100 text-orange-800" },
  manual: { text: "補登", cls: "bg-sky-100 text-sky-800" },
};
export const LEAVE_STATUS: Record<string, { text: string; cls: string }> = {
  pending: { text: "待審核", cls: "bg-amber-100 text-amber-800" },
  approved: { text: "已核准", cls: "bg-emerald-100 text-emerald-800" },
  rejected: { text: "未核准", cls: "bg-red-100 text-red-800" },
  cancelled: { text: "已取消", cls: "bg-gray-100 text-gray-600" },
};
export const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const WD = "日一二三四五六";
export const wd = (d: string) => WD[new Date(d + "T00:00:00Z").getUTCDay()];
export const span = (l: { start_date: string; end_date: string; start_time: string | null; end_time: string | null }) =>
  (l.start_date === l.end_date ? `${md(l.start_date)}（${wd(l.start_date)}）` : `${md(l.start_date)}（${wd(l.start_date)}）– ${md(l.end_date)}（${wd(l.end_date)}）`) +
  (l.start_time ? ` ${l.start_time}–${l.end_time}` : " 全天");
export const thisMonth = (today: string) => today.slice(0, 7);
export const shiftMonth = (m: string, n: number) => {
  const [y, mo] = m.split("-").map(Number);
  const t = y * 12 + (mo - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};

/**
 * 數字輸入框：用文字框＋數字鍵盤，可以整個清空重打，不會留下開頭的 0。
 * 空白時回傳 null，超出範圍會在下方提示（儲存按鈕請用 numOk 判斷）。
 */
export const numOk = (v: number | null | undefined, min: number, max: number) => v != null && Number.isFinite(v) && v >= min && v <= max;
export function NumInput({ value, onChange, min, max, unit }: { value: number | null | undefined; onChange: (v: number | null) => void; min: number; max: number; unit?: string }) {
  const bad = value != null && !numOk(value, min, max);
  return (
    <>
      <div className="relative">
        <input className={`input ${unit ? "pr-14" : ""} ${bad || value == null ? "border-red-300" : ""}`} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off"
          value={value ?? ""} onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => { const t = e.target.value.replace(/\D/g, "").slice(0, 5); onChange(t === "" ? null : Number(t)); }} />
        {unit && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-[var(--mute)]">{unit}</span>}
      </div>
      {(bad || value == null) && <p className="mt-1 text-xs text-red-600">請輸入 {min}–{max} 之間的數字</p>}
    </>
  );
}
