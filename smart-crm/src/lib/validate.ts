// 輸入驗證：寫入資料庫前一律檢查，錯誤訊息用繁體中文。
import { isDateStr, today } from "./dates";
import type { Customer, Product, SalesOpportunity, ServiceCase } from "./types";

const PHONE = /^[0-9+\-()#\s]{6,20}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function optDate(v: unknown, label: string, errs: string[]) {
  if (v && !isDateStr(v)) errs.push(`${label}格式不正確`);
}
function optNum(v: unknown, label: string, errs: string[], min = 0) {
  if (v == null || v === "") return;
  if (typeof v !== "number" || !Number.isFinite(v) || v < min) errs.push(`${label}必須是 ${min} 以上的數字`);
}
function maxLen(v: string | undefined, n: number, label: string, errs: string[]) {
  if (v && v.length > n) errs.push(`${label}最多 ${n} 字`);
}

export function validateCustomer(c: Partial<Customer>): string[] {
  const e: string[] = [];
  if (!c.name || !c.name.trim()) e.push("請輸入客戶姓名");
  maxLen(c.name, 50, "姓名", e);
  if (c.phone && !PHONE.test(c.phone)) e.push("電話格式不正確");
  if (c.email && !EMAIL.test(c.email)) e.push("Email 格式不正確");
  if (!c.grade || !["A", "B", "C", "D"].includes(c.grade)) e.push("請選擇客戶等級");
  optDate(c.birthday, "生日", e);
  if (c.birthday && c.birthday > today()) e.push("生日不能是未來");
  optDate(c.firstContactBase, "首次聯繫起算日", e);
  optNum(c.budgetMin, "預算下限", e);
  optNum(c.budgetMax, "預算上限", e);
  if (c.budgetMin != null && c.budgetMax != null && c.budgetMin > c.budgetMax) e.push("預算下限不能大於上限");
  maxLen(c.note, 2000, "備註", e);
  return e;
}

export function validateProduct(p: Partial<Product>): string[] {
  const e: string[] = [];
  if (!p.name || !p.name.trim()) e.push("請輸入商品名稱");
  maxLen(p.name, 80, "商品名稱", e);
  if (!p.category) e.push("請選擇商品類別");
  optNum(p.price, "價格", e);
  optNum(p.priceMin, "最低價格", e);
  optNum(p.priceMax, "最高價格", e);
  if (p.priceMin != null && p.priceMax != null && p.priceMin > p.priceMax) e.push("最低價格不能大於最高價格");
  optNum(p.ageMin, "最低年齡", e);
  optNum(p.ageMax, "最高年齡", e);
  if (p.ageMin != null && p.ageMax != null && p.ageMin > p.ageMax) e.push("最低年齡不能大於最高年齡");
  if (p.link && !/^https?:\/\//i.test(p.link)) e.push("連結必須以 http:// 或 https:// 開頭");
  optDate(p.dataUpdatedAt, "資料更新日期", e);
  return e;
}

export function validateOpportunity(o: Partial<SalesOpportunity>): string[] {
  const e: string[] = [];
  if (!o.name || !o.name.trim()) e.push("請輸入機會名稱");
  if (!o.customerId) e.push("請選擇客戶");
  if (!o.stage || o.stage < 1 || o.stage > 8) e.push("銷售階段不正確");
  optNum(o.amount, "預估金額", e);
  if (o.probability != null && (o.probability < 0 || o.probability > 100)) e.push("成交機率需介於 0–100");
  optDate(o.expectedCloseDate, "預計成交日", e);
  optDate(o.nextFollowUpDate, "下次追蹤日", e);
  if (o.status === "已成交" && (o.amount == null || o.amount <= 0)) e.push("已成交需填寫成交金額");
  return e;
}

export function validateServiceCase(c: Partial<ServiceCase>): string[] {
  const e: string[] = [];
  if (!c.title || !c.title.trim()) e.push("請輸入案件主旨");
  if (!c.customerId) e.push("請選擇客戶");
  if (!c.stage || c.stage < 1 || c.stage > 6) e.push("服務階段不正確");
  optDate(c.openedAt, "建立日期", e);
  optDate(c.dueDate, "預計完成日", e);
  if (c.satisfaction != null && (c.satisfaction < 1 || c.satisfaction > 5)) e.push("滿意度需介於 1–5");
  return e;
}
