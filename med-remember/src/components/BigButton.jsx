import { cn } from "@/lib/utils";

const TONES = {
  primary: ["bg-primary text-primary-foreground hover:bg-primary/90", "bg-white/10 ring-1 ring-white/20"],
  ok: ["bg-ok text-white hover:bg-ok/90 dark:text-background", "bg-white/15 ring-1 ring-white/20"],
  warn: ["bg-warn text-foreground hover:bg-warn/90", "bg-white/40"],
  care: ["bg-care text-white hover:bg-care/90 dark:text-background", "bg-white/15 ring-1 ring-white/20"],
  soft: ["bg-secondary text-secondary-foreground hover:bg-secondary/70", "bg-card text-primary ring-1 ring-primary/10"],
  outline: ["border border-border bg-card text-foreground shadow-card hover:border-primary/40", "bg-secondary text-primary"],
  danger: ["bg-danger text-white hover:bg-danger/90 dark:text-background", "bg-white/15 ring-1 ring-white/20"],
};

/** 主要按鈕：高度至少 60px，圖示放在圓角方塊內 */
export default function BigButton({ icon: Icon, children, tone = "primary", className, sub, ...rest }) {
  const [base, tile] = TONES[tone] || TONES.primary;
  return (
    <button type="button" className={cn("flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl px-4 py-3 text-left text-lg font-semibold tracking-wide transition-colors disabled:opacity-50", base, className)} {...rest}>
      {Icon && <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", tile)}><Icon className="h-[22px] w-[22px]" strokeWidth={1.9} aria-hidden="true" /></span>}
      <span className="flex min-w-0 flex-col">
        <span>{children}</span>
        {sub && <span className="text-sm font-normal opacity-80">{sub}</span>}
      </span>
    </button>
  );
}
