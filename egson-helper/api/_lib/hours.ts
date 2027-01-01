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

export type Punch = { id?: string; kind: string; at: Date | string; flag: string; note?: string | null; created_by_name?: string | null; distance_m?: number | null };
export type Shift = { start_time: string | null; end_time: string | null } | null;
export type DayRow = {
  date: string;
  in: string | null; out: string | null; out_next_day: boolean;
  in_flag: string | null; out_flag: string | null;
  worked_min: number; ot_min: number; ot_hours: number;
  missing: "in" | "out" | null; working: boolean;
  notes: string[];
  in_id: string | null; out_id: string | null;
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
    in_id: first?.id ?? null, out_id: last?.id ?? null,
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

/**
 * 打卡異常判斷（只給店長核對，不會自動改資料）：
 * - 缺上班卡或缺下班卡
 * - 上班卡早於「開店前 N 分鐘」、下班卡晚於「打烊後 N 分鐘」（店長補登、修正過的卡不判斷）
 * - 單日工時超過上限
 */
export type BizHours = { open: string | null; close: string | null; margin_min: number; max_work_min: number };
export const DEFAULT_BIZ: BizHours = { open: null, close: null, margin_min: 60, max_work_min: 720 };

/** 團隊管理（排班系統）裡這位夥伴當天的工作時間：label 例如「平日」「假日」 */
export type TeamWindow = { label: string; window: { start: string; end: string } | "off" };

export function dayAnomalies(date: string, row: DayRow, punches: Punch[], bh: BizHours, team?: TeamWindow | null): string[] {
  const out: string[] = [];
  if (row.missing) out.push(row.missing === "in" ? "缺上班卡" : "缺下班卡");
  const ins = punches.filter((p) => p.kind === "in").sort((a, b) => ms(a.at) - ms(b.at));
  const outs = punches.filter((p) => p.kind === "out").sort((a, b) => ms(a.at) - ms(b.at));
  const first = ins[0], last = outs[outs.length - 1];
  const auto = (p?: Punch) => !!p && p.flag !== "manual"; // 店長補登、修正過的卡不判斷
  // 有對應團隊管理的夥伴：依他自己的平日／假日工作時間；否則用店的營業時間
  const win = team ? (team.window === "off" ? null : team.window) : bh.open && bh.close ? { start: bh.open, end: bh.close } : null;
  if (team?.window === "off" && (auto(first) || auto(last))) out.push(`團隊管理設定${team.label}不排班，但這天有打卡`);
  if (win) {
    const open = atLocal(date, win.start).getTime();
    let close = atLocal(date, win.end).getTime();
    if (win.end <= win.start) close += 864e5;
    const src = team ? `團隊管理${team.label} ${win.start}–${win.end}` : `營業 ${win.start}–${win.end}`;
    const [a, b] = team ? ["上班前", "下班後"] : ["開店前", "打烊後"];
    if (auto(first) && ms(first.at) < open - bh.margin_min * 60e3) out.push(`上班卡 ${row.in} 太早（${src}，${a} ${bh.margin_min} 分內才正常）`);
    if (auto(first) && ms(first.at) > close) out.push(`上班卡 ${row.in} 在${team ? "下班時間" : "打烊"}之後（${src}）`);
    if (auto(last) && ms(last.at) > close + bh.margin_min * 60e3) out.push(`下班卡 ${row.out} 太晚（${src}，${b} ${bh.margin_min} 分內才正常）`);
  }
  if (row.worked_min > bh.max_work_min) out.push(`單日工時 ${hm(row.worked_min)} 超過 ${bh.max_work_min / 60} 小時`);
  return out;
}

