/** "06:30" → 23400 秒（從 00:00 起算） */
export function clockToSec(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59) return NaN;
  return h * 3600 + min * 60;
}

/** 營業開始後 t 秒 → "08:30" 或 "08:30:15" */
export function simClock(openTime: string, t: number, withSeconds = false): string {
  const total = Math.max(0, Math.round(clockToSec(openTime) + t));
  const h = Math.floor(total / 3600) % 24;
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const hh = String(h).padStart(2, "0");
  const mm = String(m).padStart(2, "0");
  return withSeconds ? `${hh}:${mm}:${String(s).padStart(2, "0")}` : `${hh}:${mm}`;
}

/** 175 → "2分55秒" */
export function duration(sec: number): string {
  if (!Number.isFinite(sec)) return "—";
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}秒`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h}小時${m}分`;
  return r ? `${m}分${r}秒` : `${m}分`;
}

export function money(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const v = Math.round(n);
  return `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("zh-TW")}`;
}

export function pct(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return "—";
  return `${(n * 100).toFixed(digits)}%`;
}

export function int(n: number): string {
  return Number.isFinite(n) ? Math.round(n).toLocaleString("zh-TW") : "—";
}
