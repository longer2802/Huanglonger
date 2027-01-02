// 排程規則（前後端共用的純函式）
import { addDays, daysBetween, dowOf, isValidDate, isValidTime, toUtcIso } from "@/lib/time";

export const PATTERNS = {
  daily: "每天",
  weekdays: "每週指定日",
  interval: "每隔幾天",
  dates: "指定日期",
  prn: "需要時才吃",
};
export const DEFAULT_STAGES = [0, 10, 20];
export const DEFAULT_FAMILY_AFTER = 30;

/** 這個排程在某一天（台灣日期）是否要吃 */
export function occursOn(s, date) {
  if (!s || s.status !== "active" || !s.enabled) return false;
  if (s.pattern === "prn") return false;
  if (s.start_date && date < s.start_date) return false;
  if (!s.long_term && s.end_date && date > s.end_date) return false;
  switch (s.pattern) {
    case "daily":
      return true;
    case "weekdays":
      return (s.weekdays || []).map(Number).includes(dowOf(date));
    case "interval": {
      const n = Math.max(1, Number(s.interval_days) || 1);
      const d = daysBetween(s.start_date || date, date);
      return d >= 0 && d % n === 0;
    }
    case "dates":
      return (s.dates || []).includes(date);
    default:
      return false;
  }
}

/** 產生 [from, from+days) 之間的所有服藥時刻 */
export function occurrences(s, from, days) {
  const out = [];
  const times = [...new Set((s.times || []).filter(isValidTime))].sort();
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    if (!occursOn(s, date)) continue;
    for (const time of times) out.push({ date, time, at: toUtcIso(date, time) });
  }
  return out;
}

/** 驗證排程輸入，回傳錯誤訊息陣列（空陣列代表可以存） */
export function validateSchedule(s) {
  const e = [];
  if (!PATTERNS[s.pattern]) e.push("請選擇吃藥頻率");
  if (s.pattern !== "prn" && !(s.times || []).some(isValidTime)) e.push("請至少設定一個吃藥時間");
  if (!isValidDate(s.start_date)) e.push("請設定開始日期");
  if (!s.long_term && s.end_date && s.end_date < s.start_date) e.push("結束日期不能早於開始日期");
  if (s.pattern === "weekdays" && !(s.weekdays || []).length) e.push("請選擇星期幾要吃");
  if (s.pattern === "interval" && !(Number(s.interval_days) >= 2)) e.push("間隔天數至少 2 天");
  if (s.pattern === "dates" && !(s.dates || []).some(isValidDate)) e.push("請加入至少一個日期");
  return e;
}

export function describeSchedule(s) {
  const t = (s.times || []).slice().sort().join("、");
  const map = {
    daily: `每天 ${t}`,
    weekdays: `每週${(s.weekdays || []).map((d) => "日一二三四五六"[d]).join("、")} ${t}`,
    interval: `每 ${s.interval_days} 天 ${t}`,
    dates: `${(s.dates || []).length} 個指定日期 ${t}`,
    prn: "需要時才吃（不自動提醒）",
  };
  const end = s.long_term ? "長期服用" : s.end_date ? `至 ${s.end_date}` : "";
  return [map[s.pattern] || "", end].filter(Boolean).join("・");
}

/** 依提醒設定算出每一階段的時間（分鐘偏移） */
export function stagePlan(settings) {
  const stages = (settings?.stage_offsets?.length ? settings.stage_offsets : DEFAULT_STAGES)
    .map(Number)
    .filter((n) => n >= 0 && n <= 240)
    .sort((a, b) => a - b);
  const fam = Number(settings?.family_after_min ?? DEFAULT_FAMILY_AFTER);
  return { stages: stages.length ? stages : [0], familyAfter: Math.max(fam, (stages.at(-1) || 0) + 1) };
}

/** 事件狀態→畫面顯示（一律同時有顏色、圖示名稱與文字） */
export const STATUS = {
  upcoming: { label: "還沒到", tone: "grey", icon: "Clock" },
  waiting: { label: "等待確認", tone: "orange", icon: "BellRing" },
  partial: { label: "部分完成", tone: "orange", icon: "CircleDashed" },
  overdue: { label: "已逾時", tone: "red", icon: "AlertTriangle" },
  confirmed: { label: "已確認", tone: "green", icon: "CheckCircle2" },
  uncertain: { label: "需要家人協助", tone: "purple", icon: "HelpCircle" },
  help: { label: "需要家人協助", tone: "purple", icon: "HelpCircle" },
  skipped: { label: "未服用", tone: "grey", icon: "MinusCircle" },
};
