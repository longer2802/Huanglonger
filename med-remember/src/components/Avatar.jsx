import { avatarById } from "@/components/avatars";
import { cn } from "@/lib/utils";

/** 人物頭像：原創插畫；找不到時以姓名首字顯示 */
export default function Avatar({ id, name, size = 56, className }) {
  const a = avatarById(id);
  const style = { width: size, height: size };
  if (a) return <span role="img" aria-label={a.label} style={style} className={cn("inline-block shrink-0 overflow-hidden rounded-full ring-1 ring-black/5", className)} dangerouslySetInnerHTML={{ __html: a.svg }} />;
  return <span aria-hidden="true" style={{ ...style, fontSize: size * 0.42 }} className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground", className)}>{(name || "藥").trim().slice(0, 1)}</span>;
}
