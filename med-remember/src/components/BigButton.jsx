import { cn } from "@/lib/utils";

const TONES = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  ok: "bg-ok text-primary-foreground hover:bg-ok/90",
  warn: "bg-warn text-foreground hover:bg-warn/90",
  care: "bg-care text-primary-foreground hover:bg-care/90",
  soft: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
  outline: "border-2 border-primary/40 bg-card text-foreground hover:bg-secondary",
  danger: "bg-danger text-primary-foreground hover:bg-danger/90",
};

/** 長輩友善大按鈕：高度至少 60px */
export default function BigButton({ icon: Icon, children, tone = "primary", className, sub, ...rest }) {
  return (
    <button type="button" className={cn("flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-5 py-3 text-left text-lg font-bold shadow-sm transition-colors disabled:opacity-50", TONES[tone], className)} {...rest}>
      {Icon && <Icon className="h-7 w-7 shrink-0" aria-hidden="true" />}
      <span className="flex flex-col">
        <span>{children}</span>
        {sub && <span className="text-sm font-medium opacity-90">{sub}</span>}
      </span>
    </button>
  );
}
