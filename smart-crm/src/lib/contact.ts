// ABCD 分級定聯：下次應聯繫日 = 最近有效聯繫日（沒有則用首次起算日或建立日）+ 等級週期。
// A／B 以天數計算；C／D 以「日曆月份」計算（月底自動對齊、跨年度進位），不是固定 90／180 天。
import { addDays, addMonths, diffDays, isDateStr, isoToDate, today } from "./dates";
import type { ContactLog, Customer, DateStr, Grade, GradeCycle, Settings } from "./types";

export const DEFAULT_GRADE_CYCLES: Record<Grade, GradeCycle> = {
  A: { unit: "day", n: 7 },
  B: { unit: "day", n: 14 },
  C: { unit: "month", n: 3 },
  D: { unit: "month", n: 6 },
};

export function cycleLabel(c: GradeCycle) {
  return c.unit === "day" ? `每 ${c.n} 天` : `每 ${c.n} 個月`;
}

export function addCycle(base: DateStr, c: GradeCycle): DateStr {
  return c.unit === "day" ? addDays(base, c.n) : addMonths(base, c.n);
}

/** 起算日：最近有效聯繫日 → 指定首次起算日 → 建立日期 */
export function contactBase(c: Pick<Customer, "lastEffectiveContactAt" | "firstContactBase" | "createdAt">): DateStr {
  if (c.lastEffectiveContactAt && isDateStr(c.lastEffectiveContactAt)) return c.lastEffectiveContactAt;
  if (c.firstContactBase && isDateStr(c.firstContactBase)) return c.firstContactBase;
  return isoToDate(c.createdAt);
}

export function computeNextContact(
  c: Pick<Customer, "grade" | "lastEffectiveContactAt" | "firstContactBase" | "createdAt">,
  cycles: Record<Grade, GradeCycle> = DEFAULT_GRADE_CYCLES,
): DateStr {
  return addCycle(contactBase(c), cycles[c.grade] ?? DEFAULT_GRADE_CYCLES[c.grade]);
}

export type ContactStatus = "尚未到期" | "即將到期" | "今日應聯繫" | "已逾期" | "暫停聯繫" | "拒絕聯繫";

/** 是否應產生「行銷定聯」任務：拒絕聯繫、不同意行銷、暫停聯繫都不產生 */
export function marketingContactAllowed(c: Pick<Customer, "doNotContact" | "marketingConsent" | "contactPaused" | "deletedAt">) {
  return !c.deletedAt && !c.doNotContact && c.marketingConsent && !c.contactPaused;
}

export function contactStatus(
  c: Pick<Customer, "doNotContact" | "marketingConsent" | "contactPaused" | "nextContactDate" | "deletedAt">,
  remindDays = 3,
  on: DateStr = today(),
): ContactStatus {
  if (c.doNotContact || !c.marketingConsent) return "拒絕聯繫";
  if (c.contactPaused) return "暫停聯繫";
  const d = diffDays(on, c.nextContactDate);
  if (d < 0) return "已逾期";
  if (d === 0) return "今日應聯繫";
  if (d <= remindDays) return "即將到期";
  return "尚未到期";
}

export function overdueDays(c: Pick<Customer, "nextContactDate">, on: DateStr = today()) {
  return Math.max(0, diffDays(c.nextContactDate, on));
}

/** 只有業務確認「有效」的聯繫紀錄才算；未接、未讀、已讀未回預設不是有效聯繫 */
export function defaultEffective(result: ContactLog["result"]) {
  return result === "聯繫成功";
}

/** 依所有有效聯繫紀錄重新計算客戶最近有效聯繫日與下次應聯繫日 */
export function applyContactLogs(customer: Customer, logs: ContactLog[], settings: Pick<Settings, "gradeCycles">): Customer {
  const eff = logs
    .filter((l) => l.customerId === customer.id && l.effective && !l.deletedAt)
    .map((l) => isoToDate(l.at))
    .sort();
  // 沒有任何有效聯繫紀錄時，保留手動輸入／匯入的最近有效聯繫日（未接電話等無效聯繫不會重置週期）
  const last = eff.length ? eff[eff.length - 1] : customer.lastEffectiveContactAt || "";
  const next = { ...customer, lastEffectiveContactAt: last };
  next.nextContactDate = computeNextContact(next, settings.gradeCycles);
  return next;
}
