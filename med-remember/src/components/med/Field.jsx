import { AlertTriangle } from "lucide-react";

/** 表單欄位；flag=true 代表辨識不清楚，以橘色標示請使用者核對 */
export default function Field({ label, flag, children, hint }) {
  return (
    <label className={`block rounded-2xl p-3 ${flag ? "border-2 border-warn bg-warn-soft" : ""}`}>
      <span className="mb-1.5 flex items-center gap-2 text-base font-semibold text-foreground/85">
        {label}
        {flag && <span className="inline-flex items-center gap-1 rounded-full bg-warn px-2 py-0.5 text-sm font-bold text-foreground"><AlertTriangle className="h-4 w-4" />辨識不清，請核對</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted-foreground">{hint}</span>}
    </label>
  );
}
export const inputCls = "min-h-[52px] w-full rounded-xl border border-input bg-card px-3.5 text-lg text-foreground shadow-[inset_0_1px_2px_rgb(16_24_20/0.05)] outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";
