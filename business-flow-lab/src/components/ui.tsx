import { Bike, ChefHat, Circle, ClipboardList, Coffee, CupSoda, Flame, Package, Receipt, ShoppingBag, Utensils } from "lucide-react";
import type { LucideProps } from "lucide-react";
import type { ComponentType, ReactNode } from "react";

/** 工作站可選的圖示（和 presets.ts 的 STATION_ICONS 一致）。 */
export const ICONS: Record<string, ComponentType<LucideProps>> = { ClipboardList, Receipt, Package, ChefHat, Flame, ShoppingBag, CupSoda, Coffee, Utensils, Bike };
export const ICON_LABELS: Record<string, string> = { ClipboardList: "點餐單", Receipt: "收銀", Package: "備料", ChefHat: "廚師帽", Flame: "爐火", ShoppingBag: "外帶袋", CupSoda: "飲料", Coffee: "咖啡", Utensils: "餐具", Bike: "外送" };

/** 工作站顏色（平面圖、圖表共用）。 */
export const STATION_COLORS = ["#2F6B4F", "#D97706", "#2563EB", "#9333EA", "#DC2626", "#0D9488", "#CA8A04", "#64748B", "#DB2777", "#0EA5E9"];
export const stationColor = (j: number) => (j >= 0 ? STATION_COLORS[j % STATION_COLORS.length] : "#94A3B8");

export function StationIcon({ name, ...props }: { name: string } & LucideProps) {
  const Icon = ICONS[name] ?? Circle;
  return <Icon {...props} />;
}

export function Section({ title, icon, children, right }: { title: string; icon?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-forest-800">
          {icon}
          {title}
        </h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export function NumField({ label, value, onChange, step = 1, min, suffix, hint }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; suffix?: string; hint?: string }) {
  return (
    <label className="block min-w-0">
      <span className="label">{label}</span>
      <span className="relative block">
        <input
          type="number"
          inputMode="decimal"
          className={`field num ${suffix ? "pr-10" : ""}`}
          value={Number.isFinite(value) ? value : ""}
          step={step}
          min={min}
          onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))}
        />
        {suffix ? <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">{suffix}</span> : null}
      </span>
      {hint ? <span className="mt-0.5 block text-[11px] text-slate-400">{hint}</span> : null}
    </label>
  );
}

export function TextField({ label, value, onChange, placeholder, type = "text" }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <label className="block min-w-0">
      <span className="label">{label}</span>
      <input type={type} className="field" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function Stat({ label, value, sub, tone = "default" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "default" | "good" | "warn" | "bad" }) {
  const color = tone === "good" ? "text-forest-700" : tone === "warn" ? "text-amber-600" : tone === "bad" ? "text-red-600" : "text-slate-800";
  return (
    <div className="min-w-0 rounded-xl border border-cream-200 bg-cream-50 px-3 py-2">
      <div className="truncate text-[11px] font-medium text-slate-500">{label}</div>
      <div className={`num truncate text-lg font-bold ${color}`}>{value}</div>
      {sub ? <div className="truncate text-[11px] text-slate-400">{sub}</div> : null}
    </div>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="min-w-0">
      {label ? <span className="label">{label}</span> : null}
      <div className="inline-flex flex-wrap gap-1 rounded-lg bg-cream-200 p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`rounded-md px-2.5 py-1 text-sm font-semibold ${value === o.value ? "bg-white text-forest-700 shadow-sm" : "text-slate-600"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
