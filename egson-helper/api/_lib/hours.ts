import { atLocal, localHM } from "./time.js";

/**
 * 工時與加班計算（固定班別）：
 * - 工時 ＝ 當天最後一次下班卡 − 第一次上班卡。
 * - 加班從「班別下班時間」開始算，每 30 分鐘一段，該段超過 20 分鐘就算 0.5 小時：
 *   晚走 0–19 分＝0、20–49 分＝0.5 小時、50–79 分＝1 小時、80–109 分＝1.5 小時……
 * - 缺上班卡或下班卡的那天不算工時，標示「缺卡」等店長補登。
 */
export const OT_THRESHOLD_MIN = 20;
export const OT_UNIT_MIN = 30;

export function overtimeHours(otMin: number) {
  if (otMin < OT_THRESHOLD_MIN) return 0;
  return (Math.floor((otMin - OT_THRESHOLD_MIN) / OT_UNIT_MIN) + 1) * (OT_UNIT_MIN / 60);
}

export type Punch = { kind: string; at: Date | string; flag: string; note?: string | null; created_by_name?: string | null; distance_m?: number | null };
export type Shift = { start_time: string | null; end_time: string | null } | null;
export type DayRow = {
  date: string;
  in: string | null; out: string | null; out_next_day: boolean;
  in_flag: string | null; out_flag: string | null;
  worked_min: number; ot_min: number; ot_hours: number;
  missing: "in" | "out" | null; working: boolean;
  notes: string[];
};

const ms = (v: Date | string) => (v instanceof Date ? v : new Date(v)).getTime();

export function summarizeDay(date: string, punches: Punch[], shift: Shift, today: string): DayRow {
  const ins = punches.filter((p) => p.kind === "in").sort((a, b) => ms(a.at) - ms(b.at));
  const outs = punches.filter((p) => p.kind === "out").sort((a, b) => ms(a.at) - ms(b.at));
  const first = ins[0], last = outs[outs.length - 1];
  const row: DayRow = {
    date, in: first ? localHM(new Date(ms(first.at))) : null, out: last ? localHM(new Date(ms(last.at))) : null, out_next_day: false,
    in_flag: first?.flag ?? null, out_flag: last?.flag ?? null,
    worked_min: 0, ot_min: 0, ot_hours: 0, missing: null, working: false,
    notes: punches.filter((p) => p.note).map((p) => `${p.kind === "in" ? "上班" : "下班"}補登：${p.note}${p.created_by_name ? `（${p.created_by_name}）` : ""}`),
  };
  if (first && last && ms(last.at) > ms(first.at)) {
    row.worked_min = Math.floor((ms(last.at) - ms(first.at)) / 60000);
    row.out_next_day = new Date(ms(last.at) + 8 * 3600e3).toISOString().slice(0, 10) !== date;
    if (shift?.end_time && shift.start_time) {
      let end = atLocal(date, shift.end_time).getTime();
      if (shift.end_time <= shift.start_time) end += 864e5; // 跨夜班
      row.ot_min = Math.max(0, Math.floor((ms(last.at) - end) / 60000));
      row.ot_hours = overtimeHours(row.ot_min);
    }
  } else if (first && !last) {
    if (date >= today) row.working = true; // 今天還在上班，不算缺卡
    else row.missing = "out";
  } else if (!first && last) row.missing = "in";
  return row;
}

/** 分鐘 → 「8:05」 */
export const hm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
