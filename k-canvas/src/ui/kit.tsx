import type { ReactNode, ButtonHTMLAttributes } from "react";

export function Btn({ label, icon, on, children, className = "", tip, ...rest }: { label: string; icon?: ReactNode; on?: boolean; tip?: string; children?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" title={tip ?? label} aria-label={label} aria-pressed={on === undefined ? undefined : on} className={`kbtn ${icon && !children ? "icon" : ""} ${className}`} {...rest}>
      {icon}
      {children}
    </button>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="border-b border-[var(--line)] px-3 py-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mb-2 block">
      <span className="klabel mb-1 block">{label}</span>
      {children}
    </label>
  );
}

export function NumIn({ value, onChange, step = 0.01, min, max, placeholder }: { value: number | undefined; onChange: (v: number | undefined) => void; step?: number; min?: number; max?: number; placeholder?: string }) {
  return (
    <input
      className="kinput tabnum"
      type="number"
      inputMode="decimal"
      step={step}
      min={min}
      max={max}
      placeholder={placeholder}
      value={value ?? ""}
      onChange={(e) => {
        const v = e.target.value === "" ? undefined : Number(e.target.value);
        onChange(v != null && Number.isFinite(v) ? v : undefined);
      }}
    />
  );
}

export const fmtP = (n: number | undefined, d = 2) => (n == null || !Number.isFinite(n) ? "—" : n.toLocaleString("zh-TW", { minimumFractionDigits: d, maximumFractionDigits: d }));
export const fmtD = (t: number) => new Date(t).toLocaleString("zh-TW", { hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
