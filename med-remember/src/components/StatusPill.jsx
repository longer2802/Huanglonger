import { AlertTriangle, BellRing, CheckCircle2, CircleDashed, Clock, HelpCircle, MinusCircle } from "lucide-react";
import { STATUS } from "@/lib/schedule";
import { cn } from "@/lib/utils";

const ICONS = { Clock, BellRing, CircleDashed, AlertTriangle, CheckCircle2, HelpCircle, MinusCircle };
export const TONE = {
  green: "bg-ok-soft text-ok border-ok/40",
  orange: "bg-warn-soft text-warn-strong border-warn/60",
  red: "bg-danger-soft text-danger-strong border-danger/50",
  grey: "bg-idle-soft text-idle border-idle/30",
  purple: "bg-care-soft text-care-strong border-care/40",
};

/** 狀態一律同時呈現顏色、圖示與文字 */
export default function StatusPill({ status, className, big }) {
  const s = STATUS[status] || STATUS.upcoming;
  const Icon = ICONS[s.icon];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold", big ? "px-4 py-2 text-lg" : "px-3 py-1 text-sm", TONE[s.tone], className)}>
      <Icon className={big ? "h-5 w-5" : "h-4 w-4"} aria-hidden="true" />
      {s.label}
    </span>
  );
}
