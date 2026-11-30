import { clockToSec } from "../lib/time";
import { eligibleStaff } from "./simulate";
import type { ProjectConfig } from "./types";

export interface ValidationResult {
  errors: string[];
  warnings: string[];
}

const isInt = (n: number) => Number.isFinite(n) && Math.floor(n) === n;

/** 參數檢查：有 errors 就不能開始模擬。 */
export function validateConfig(c: ProjectConfig): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const open = clockToSec(c.openTime);
  const close = clockToSec(c.closeTime);

  if (!Number.isFinite(open) || !Number.isFinite(close)) errors.push("營業時間格式不正確，請用 06:00 這種格式。");
  else if (close <= open) errors.push("營業結束時間必須晚於營業開始時間。");

  if (c.stations.length < 1 || c.stations.length > 10) errors.push("工作站數量必須是 1～10 站。");
  if (!(c.avgTicket >= 0)) errors.push("平均每張訂單金額不可為負數。");
  if (!(c.materialRate >= 0 && c.materialRate <= 100)) errors.push("原物料成本率必須在 0%～100% 之間。");
  if (!(c.hourlyWage >= 0)) errors.push("每小時人事成本不可為負數。");
  if (!(c.fixedDailyCost >= 0)) errors.push("每日固定營運成本不可為負數。");
  if (!(c.targetSec > 0)) errors.push("目標出單時間必須大於 0 秒。");
  if (!isInt(c.seed)) errors.push("模擬亂數種子必須是整數。");
  if (!isInt(c.totalStaff) || c.totalStaff < 1) errors.push("總工作人員數量至少 1 人。");

  c.stations.forEach((s, i) => {
    const label = `第 ${i + 1} 站「${s.name || "未命名"}」`;
    if (!s.name.trim()) errors.push(`${label}：請填工作站名稱。`);
    if (!(s.stdSec > 0)) errors.push(`${label}：標準作業秒數必須大於 0。`);
    if (!(s.minSec > 0)) errors.push(`${label}：最短作業秒數必須大於 0。`);
    if (!(s.maxSec > 0)) errors.push(`${label}：最長作業秒數必須大於 0。`);
    if (s.minSec > s.stdSec || s.stdSec > s.maxSec) errors.push(`${label}：秒數必須是 最短 ≤ 標準 ≤ 最長。`);
    if (!isInt(s.equipment) || s.equipment < 1) errors.push(`${label}：設備可同時處理數量至少 1（不可為 0）。`);
    if (!isInt(s.staffPerOrder) || s.staffPerOrder < 1) errors.push(`${label}：每筆訂單所需人員至少 1 人。`);
    if (!isInt(s.queueCapacity) || s.queueCapacity < 0) errors.push(`${label}：等候區容量必須是 0 以上的整數（0＝不限）。`);
    if (!(s.moveSec >= 0)) errors.push(`${label}：移動秒數不可為負數。`);
    if (!isInt(s.alertQueue) || s.alertQueue < 1) errors.push(`${label}：積單警戒數量至少 1。`);
    const el = eligibleStaff(c, i);
    const available = el.home.length + el.support.length;
    if (available < s.staffPerOrder) errors.push(`${label}：可用人員 ${available} 人，少於每筆訂單所需的 ${s.staffPerOrder} 人，這站永遠無法開工。`);
    else if (Math.floor(available / s.staffPerOrder) < s.equipment) warnings.push(`${label}：有 ${s.equipment} 組設備，但人員只夠同時做 ${Math.floor(available / s.staffPerOrder)} 筆，部分設備會閒置。`);
    else if (Math.floor(el.home.length / s.staffPerOrder) > s.equipment) warnings.push(`${label}：固定人員 ${el.home.length} 人，但只有 ${s.equipment} 組設備，多的人員無法增加產能。`);
  });

  const ids = new Set<string>();
  for (const p of c.staff) {
    if (!p.id.trim()) errors.push("每位人員都需要 ID。");
    else if (ids.has(p.id)) errors.push(`人員 ID「${p.id}」重複，同一個人不能重複配置。`);
    ids.add(p.id);
    if (p.homeStationId && !c.stations.some((s) => s.id === p.homeStationId)) errors.push(`人員 ${p.id} 指定的工作站不存在。`);
  }
  if (c.staff.length > c.totalStaff) errors.push(`已配置 ${c.staff.length} 位人員，超過總工作人員數量 ${c.totalStaff} 人。`);
  else if (c.staff.length < c.totalStaff) warnings.push(`總人數 ${c.totalStaff} 人，只配置了 ${c.staff.length} 人；沒配置的人仍計入人事成本。`);

  const slotTimes: [number, number][] = [];
  c.demand.forEach((d, i) => {
    const s = clockToSec(d.start);
    const e = clockToSec(d.end);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) errors.push(`第 ${i + 1} 個客流時段時間不正確。`);
    else if (s < open || e > close) errors.push(`客流時段 ${d.start}～${d.end} 超出營業時間。`);
    else slotTimes.push([s, e]);
    if (!isInt(d.orders) || d.orders < 0) errors.push(`客流時段 ${d.start}～${d.end} 的進單量必須是 0 以上的整數。`);
  });
  slotTimes.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < slotTimes.length; i++) if (slotTimes[i][0] < slotTimes[i - 1][1]) errors.push("客流時段之間有重疊。");
  if (c.arrivalMode === "burst") {
    const b = clockToSec(c.burst.time);
    if (!Number.isFinite(b) || b < open || b >= close) errors.push("瞬間爆單時間必須在營業時間內。");
    if (!isInt(c.burst.count) || c.burst.count < 1) errors.push("瞬間爆單數量至少 1 張。");
  }
  if (!c.stations.some((s) => s.id === c.materialStationId)) errors.push("請指定原物料成本認列的工作站。");

  return { errors: [...new Set(errors)], warnings };
}
