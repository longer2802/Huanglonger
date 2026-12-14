// 領域操作：所有「會連動」的寫入都集中在這裡（等級變更寫歷程、聯繫紀錄重算定聯日、
// 銷售階段寫歷程、成交只建立一筆交易、服務案件編號等），UI 不直接拼資料。
import { DEFAULT_GRADE_CYCLES, applyContactLogs, computeNextContact } from "./contact";
import { isoToDate, nowIso, today } from "./dates";
import { audit, get, list, save, softDelete } from "./db";
import type {
  Appointment,
  ContactLog,
  Customer,
  CustomerRelationship,
  CustomTask,
  DealStatus,
  Grade,
  ID,
  Product,
  Referral,
  SalesOpportunity,
  ServiceCase,
  Settings,
  Tag,
  TagGroup,
  TaskState,
} from "./types";
import { DEFAULT_PRODUCT_CATEGORIES, DEFAULT_SALES_STAGES, DEFAULT_SERVICE_STAGES } from "./types";
import { validateCustomer, validateOpportunity, validateProduct, validateServiceCase } from "./validate";

// ---------------- 設定 ----------------

export function defaultSettings(): Omit<Settings, keyof import("./types").Meta> {
  return {
    gradeCycles: structuredClone(DEFAULT_GRADE_CYCLES),
    remindDays: 3,
    salesStages: [...DEFAULT_SALES_STAGES],
    serviceStages: [...DEFAULT_SERVICE_STAGES],
    productCategories: [...DEFAULT_PRODUCT_CATEGORIES],
    theme: "system",
    userName: "",
    plan: "free",
    maskSensitive: false,
    customerSeq: 0,
    productSeq: 0,
    caseSeq: 0,
  };
}

export async function getSettings(): Promise<Settings> {
  const all = await list("settings");
  const s = all[0];
  if (s) return { ...defaultSettings(), ...s };
  return save("settings", defaultSettings(), "silent");
}

export async function saveSettings(patch: Partial<Settings>) {
  const s = await getSettings();
  if (patch.gradeCycles) {
    for (const g of ["A", "B", "C", "D"] as Grade[]) {
      const c = patch.gradeCycles[g];
      if (!c || !Number.isInteger(c.n) || c.n < 1 || c.n > 120) throw new Error(`${g} 級週期必須是 1–120 的整數`);
    }
  }
  if (patch.remindDays != null && (patch.remindDays < 0 || patch.remindDays > 60)) throw new Error("提前提醒天數需介於 0–60");
  const next = await save("settings", { ...s, ...patch }, "settings");
  // 週期改變 → 重算所有客戶下次聯繫日
  if (patch.gradeCycles) {
    for (const c of await list("customers")) {
      const nd = computeNextContact(c, next.gradeCycles);
      if (nd !== c.nextContactDate) await save("customers", { ...c, nextContactDate: nd }, "silent");
    }
  }
  return next;
}

/** 依序號產生編號，例如 C00012 */
export async function nextCode(kind: "customerSeq" | "productSeq" | "caseSeq", prefix: string) {
  const s = await getSettings();
  const n = (s[kind] ?? 0) + 1;
  await save("settings", { ...s, [kind]: n }, "silent");
  return `${prefix}${String(n).padStart(5, "0")}`;
}

// ---------------- 標籤 ----------------

export const DEFAULT_SEGMENTS = ["學生", "社會新鮮人", "上班族", "公教人員", "自營商", "企業主", "高資產客戶", "單身族群", "新婚夫妻", "家庭族群", "新手父母", "中年族群", "準退休族群", "退休族群"];
export const DEFAULT_NEEDS = ["醫療保障", "意外保障", "家庭保障", "退休規劃", "資產累積", "資產傳承", "稅務規劃", "教育基金", "置產需求", "首次購屋", "換屋需求", "交通通勤", "汽車換購", "健康管理", "現金流需求", "生活品質", "創業需求", "工作效率", "學習成長"];

export async function ensureDefaultTags() {
  const tags = await list("tags", { includeDeleted: true });
  if (tags.length) return;
  for (const name of DEFAULT_SEGMENTS) await save("tags", { name, group: "segment", active: true } as Tag, "silent");
  for (const name of DEFAULT_NEEDS) await save("tags", { name, group: "need", active: true } as Tag, "silent");
}

export async function createTag(name: string, group: TagGroup): Promise<Tag> {
  const n = name.trim();
  if (!n) throw new Error("請輸入標籤名稱");
  if (n.length > 30) throw new Error("標籤名稱最多 30 字");
  const exist = (await list("tags")).find((t) => t.name === n && t.group === group);
  if (exist) {
    if (!exist.active) return save("tags", { ...exist, active: true });
    return exist;
  }
  return save("tags", { name: n, group, active: true } as Tag);
}

const TAG_FIELDS_CUSTOMER = ["segmentTagIds", "needTagIds", "primaryNeedTagIds", "interestTagIds", "scenarioTagIds"] as const;
const TAG_FIELDS_PRODUCT = ["segmentTagIds", "notSuitableSegmentTagIds", "needTagIds", "excludeTagIds", "requiredTagIds", "scenarioTagIds"] as const;

function replaceId(ids: ID[] | undefined, from: ID, to: ID) {
  if (!ids) return ids;
  const out = ids.map((x) => (x === from ? to : x));
  return [...new Set(out)];
}

/** 合併標籤：所有客戶與商品上的 from 改為 to，from 停用並記錄指向 */
export async function mergeTags(fromId: ID, toId: ID) {
  if (fromId === toId) throw new Error("不能合併到同一個標籤");
  const from = await get("tags", fromId);
  const to = await get("tags", toId);
  if (!from || !to) throw new Error("找不到標籤");
  for (const c of await list("customers")) {
    if (TAG_FIELDS_CUSTOMER.some((f) => c[f]?.includes(fromId))) {
      const patch: Partial<Customer> = {};
      for (const f of TAG_FIELDS_CUSTOMER) patch[f] = replaceId(c[f], fromId, toId);
      await save("customers", { ...c, ...patch }, "silent");
    }
  }
  for (const p of await list("products")) {
    if (TAG_FIELDS_PRODUCT.some((f) => p[f]?.includes(fromId))) {
      const patch: Partial<Product> = {};
      for (const f of TAG_FIELDS_PRODUCT) patch[f] = replaceId(p[f], fromId, toId);
      await save("products", { ...p, ...patch }, "silent");
    }
  }
  await save("tags", { ...from, active: false, mergedInto: toId }, `合併到「${to.name}」`);
}

export function tagUsage(tagId: ID, customers: Customer[], products: Product[]) {
  return {
    customers: customers.filter((c) => TAG_FIELDS_CUSTOMER.some((f) => c[f]?.includes(tagId))).length,
    products: products.filter((p) => TAG_FIELDS_PRODUCT.some((f) => p[f]?.includes(tagId))).length,
  };
}

// ---------------- 客戶 ----------------

export type CustomerInput = Omit<Customer, keyof import("./types").Meta | "code" | "nextContactDate" | "assignedUserId"> & {
  id?: ID;
  code?: string;
  assignedUserId?: ID;
};

export function blankCustomer(): CustomerInput {
  return {
    name: "",
    grade: "C",
    segmentTagIds: [],
    needTagIds: [],
    primaryNeedTagIds: [],
    interestTagIds: [],
    scenarioTagIds: [],
    rejectedCategories: [],
    marketingConsent: true,
    doNotContact: false,
    contactPaused: false,
    budgetCurrency: "TWD",
    budgetPeriod: "once",
    firstContactBase: "",
    lastEffectiveContactAt: "",
    birthday: "",
  };
}

export async function saveCustomer(input: CustomerInput, reason?: string): Promise<Customer> {
  const errs = validateCustomer(input);
  if (errs.length) throw new Error(errs.join("；"));
  const settings = await getSettings();
  const existing = input.id ? await get("customers", input.id) : undefined;
  const clean: CustomerInput = {
    ...input,
    name: input.name.trim(),
    primaryNeedTagIds: input.primaryNeedTagIds.filter((x) => input.needTagIds.includes(x)),
  };
  const code = existing?.code || input.code || (await nextCode("customerSeq", "C"));
  const draft = {
    ...existing,
    ...clean,
    code,
    assignedUserId: existing?.assignedUserId ?? input.assignedUserId ?? "",
    createdAt: existing?.createdAt ?? nowIso(),
  } as Customer;
  draft.nextContactDate = computeNextContact(draft, settings.gradeCycles);
  const saved = await save("customers", draft);
  if (!saved.assignedUserId) await save("customers", { ...saved, assignedUserId: saved.ownerId }, "silent");
  if (!existing || existing.grade !== saved.grade) {
    await save("customerGradeHistory", {
      customerId: saved.id,
      from: existing?.grade ?? null,
      to: saved.grade,
      reason: reason ?? (existing ? "編輯客戶資料" : "建立客戶"),
    } as never, "silent");
  }
  return (await get("customers", saved.id))!;
}

export async function changeGrade(customerId: ID, to: Grade, reason?: string) {
  const c = await get("customers", customerId);
  if (!c) throw new Error("找不到客戶");
  if (c.grade === to && c.gradeStatus !== "pending" && c.gradeStatus !== "suggested") return c;
  // 使用者手動調整 = 已確認等級；語音秘書之後不會自動覆蓋
  return saveCustomer({ ...c, grade: to, gradeStatus: c.gradeStatus ? "confirmed" : c.gradeStatus, gradeReason: reason || c.gradeReason }, reason || "調整等級");
}

/** 批次加標籤 */
export async function batchTag(customerIds: ID[], tagId: ID, field: (typeof TAG_FIELDS_CUSTOMER)[number]) {
  for (const id of customerIds) {
    const c = await get("customers", id);
    if (!c) continue;
    if (!c[field].includes(tagId)) await save("customers", { ...c, [field]: [...c[field], tagId] }, "batch-tag");
  }
}

export async function deleteCustomer(id: ID) {
  await softDelete("customers", id, "刪除客戶（保留聯繫紀錄與案件以便稽核）");
}

// ---------------- 聯繫紀錄 ----------------

export type ContactInput = Omit<ContactLog, keyof import("./types").Meta> & { id?: ID };

export async function saveContactLog(input: ContactInput): Promise<ContactLog> {
  if (!input.customerId) throw new Error("請選擇客戶");
  if (!input.at || Number.isNaN(Date.parse(input.at))) throw new Error("請填寫聯繫時間");
  if (isoToDate(input.at) > today()) throw new Error("聯繫時間不能是未來");
  const before = await get("customers", input.customerId);
  const log = await save("contactLogs", { ...input, attachmentIds: input.attachmentIds ?? [] } as ContactLog);
  await recomputeCustomerContact(input.customerId);
  const after = await get("customers", input.customerId);
  // 有效聯繫讓定聯日期往後推 → 原本那一期的定聯任務標記為完成（保留在「已完成」）
  if (before && after && before.nextContactDate !== after.nextContactDate && input.effective) {
    await setTaskState(`contact:${before.id}:${before.nextContactDate}`, {
      done: true,
      doneAt: nowIso(),
      title: `定聯 ${before.name}（${input.result}）`,
      source: "contact",
      customerId: before.id,
    });
  }
  // 聯繫紀錄連到銷售機會：更新最近追蹤日
  if (input.opportunityId) {
    const o = await get("salesOpportunities", input.opportunityId);
    if (o) await save("salesOpportunities", { ...o, lastFollowUpDate: isoToDate(input.at), nextFollowUpDate: input.nextDate || o.nextFollowUpDate }, "silent");
  }
  return log;
}

export async function deleteContactLog(id: ID) {
  const l = await get("contactLogs", id);
  await softDelete("contactLogs", id);
  if (!l) return;
  // 刪掉的正是目前的最近有效聯繫 → 先清掉，再由剩下的紀錄重算
  const c = await get("customers", l.customerId);
  if (c && l.effective && isoToDate(l.at) === c.lastEffectiveContactAt) await save("customers", { ...c, lastEffectiveContactAt: "" }, "silent");
  await recomputeCustomerContact(l.customerId);
}

export async function recomputeCustomerContact(customerId: ID) {
  const c = await get("customers", customerId);
  if (!c) return;
  const settings = await getSettings();
  const logs = (await list("contactLogs")).filter((l) => l.customerId === customerId);
  const next = applyContactLogs(c, logs, settings);
  if (next.lastEffectiveContactAt !== c.lastEffectiveContactAt || next.nextContactDate !== c.nextContactDate) {
    await save("customers", next, "silent");
  }
}

// ---------------- 銷售機會 ----------------

export type OpportunityInput = Omit<SalesOpportunity, keyof import("./types").Meta> & { id?: ID };

export async function saveOpportunity(input: OpportunityInput, note?: string): Promise<SalesOpportunity> {
  const errs = validateOpportunity(input);
  if (errs.length) throw new Error(errs.join("；"));
  const existing = input.id ? await get("salesOpportunities", input.id) : undefined;
  const closing = input.status === "已成交";
  const rec = { ...existing, ...input } as SalesOpportunity;
  if (closing && !rec.closedAt) rec.closedAt = today();
  if (!closing) rec.closedAt = "";
  const saved = await save("salesOpportunities", rec);
  if (!existing || existing.stage !== saved.stage || existing.status !== saved.status) {
    await save("salesStageHistory", {
      opportunityId: saved.id,
      from: existing?.stage ?? null,
      to: saved.stage,
      statusFrom: existing?.status ?? null,
      statusTo: saved.status,
      at: nowIso(),
    } as never, note ?? "silent");
  }
  await syncTransaction(saved);
  return saved;
}

/** 成交金額只以「交易」計一次：一個機會最多一筆有效交易；取消成交則軟刪除交易 */
async function syncTransaction(o: SalesOpportunity) {
  const txs = (await list("transactions")).filter((t) => t.opportunityId === o.id);
  if (o.status === "已成交" && o.amount != null && o.amount > 0) {
    const t = txs[0];
    const data = { opportunityId: o.id, customerId: o.customerId, productId: o.productId ?? "", amount: o.amount, currency: o.currency, date: o.closedAt || today() };
    if (t) await save("transactions", { ...t, ...data }, "silent");
    else await save("transactions", data as never, "silent");
    for (const extra of txs.slice(1)) await softDelete("transactions", extra.id, "重複交易");
  } else {
    for (const t of txs) await softDelete("transactions", t.id, "機會不再是已成交");
  }
}

export async function moveStage(id: ID, stage: number) {
  const o = await get("salesOpportunities", id);
  if (!o) throw new Error("找不到銷售機會");
  if (stage < 1 || stage > 8) throw new Error("階段不正確");
  return saveOpportunity({ ...o, stage }, `階段 ${o.stage} → ${stage}`);
}

export async function setDealStatus(id: ID, status: DealStatus, extra: Partial<SalesOpportunity> = {}) {
  const o = await get("salesOpportunities", id);
  if (!o) throw new Error("找不到銷售機會");
  return saveOpportunity({ ...o, ...extra, status }, `狀態 ${o.status} → ${status}`);
}

export async function deleteOpportunity(id: ID) {
  await softDelete("salesOpportunities", id);
  for (const t of (await list("transactions")).filter((t) => t.opportunityId === id)) await softDelete("transactions", t.id, "機會已刪除");
}

// ---------------- 服務案件 ----------------

export type CaseInput = Omit<ServiceCase, keyof import("./types").Meta | "code"> & { id?: ID; code?: string };

export async function saveServiceCase(input: CaseInput, logNote?: string): Promise<ServiceCase> {
  const errs = validateServiceCase(input);
  if (input.dueTime && !/^\d{2}:\d{2}$/.test(input.dueTime)) errs.push("時間格式為 HH:MM");
  if (input.dueTime && !input.dueDate) errs.push("有填時間時，請一併選擇預計處理日期");
  if (errs.length) throw new Error(errs.join("；"));
  const existing = input.id ? await get("serviceCases", input.id) : undefined;
  const code = existing?.code || input.code || (await nextCode("caseSeq", "S"));
  const rec = { ...existing, ...input, code } as ServiceCase;
  if (rec.status === "已完成" && !rec.completedAt) rec.completedAt = today();
  if (rec.status !== "已完成") rec.completedAt = "";
  const saved = await save("serviceCases", rec);
  const changed = !existing || existing.stage !== saved.stage || existing.status !== saved.status;
  if (changed || logNote) {
    const parts: string[] = [];
    if (!existing) parts.push("建立案件");
    else {
      if (existing.stage !== saved.stage) parts.push(`階段 ${existing.stage} → ${saved.stage}`);
      if (existing.status !== saved.status) parts.push(`狀態 ${existing.status} → ${saved.status}`);
    }
    if (logNote) parts.push(logNote);
    await save("serviceLogs", { caseId: saved.id, at: nowIso(), note: parts.join("｜"), stage: saved.stage, status: saved.status } as never, "silent");
  }
  return saved;
}

export async function addServiceLog(caseId: ID, note: string) {
  const c = await get("serviceCases", caseId);
  if (!c) throw new Error("找不到案件");
  if (!note.trim()) throw new Error("請輸入處理紀錄");
  return save("serviceLogs", { caseId, at: nowIso(), note: note.trim(), stage: c.stage, status: c.status } as never);
}

// ---------------- 商品 ----------------

export type ProductInput = Omit<Product, keyof import("./types").Meta | "code"> & { id?: ID; code?: string };

export function blankProduct(): ProductInput {
  return {
    name: "",
    category: "其他",
    photoIds: [],
    pricePeriod: "once",
    currency: "TWD",
    segmentTagIds: [],
    notSuitableSegmentTagIds: [],
    lifeStages: [],
    needTagIds: [],
    excludeTagIds: [],
    requiredTagIds: [],
    scenarioTagIds: [],
    status: "active",
  };
}

export async function saveProduct(input: ProductInput): Promise<Product> {
  const errs = validateProduct(input);
  if (errs.length) throw new Error(errs.join("；"));
  const existing = input.id ? await get("products", input.id) : undefined;
  const code = existing?.code || input.code || (await nextCode("productSeq", "P"));
  return save("products", { ...existing, ...input, name: input.name.trim(), code } as Product);
}

// ---------------- 其他 ----------------

export async function saveAppointment(a: Omit<Appointment, keyof import("./types").Meta> & { id?: ID }) {
  if (!a.title.trim()) throw new Error("請輸入預約主題");
  if (!a.date) throw new Error("請選擇日期");
  if (a.time && !/^\d{2}:\d{2}$/.test(a.time)) throw new Error("時間格式為 HH:MM");
  return save("appointments", a as Appointment);
}

export async function saveCustomTask(t: Omit<CustomTask, keyof import("./types").Meta> & { id?: ID }) {
  if (!t.title.trim()) throw new Error("請輸入待辦內容");
  if (!t.dueDate) throw new Error("請選擇日期");
  if (t.dueTime && !/^\d{2}:\d{2}$/.test(t.dueTime)) throw new Error("時間格式為 HH:MM");
  return save("tasks", t as CustomTask);
}

export async function setTaskState(key: string, patch: Partial<TaskState>) {
  const ex = (await list("taskStates")).find((s) => s.key === key);
  return save("taskStates", { ...(ex ?? { key }), ...patch } as TaskState, "silent");
}

export async function saveRelationship(r: Omit<CustomerRelationship, keyof import("./types").Meta> & { id?: ID }) {
  if (!r.fromCustomerId || !r.toCustomerId) throw new Error("請選擇兩位客戶");
  if (r.fromCustomerId === r.toCustomerId) throw new Error("不能和自己建立關係");
  const dup = (await list("customerRelationships")).find(
    (x) => x.id !== r.id && x.type === r.type && ((x.fromCustomerId === r.fromCustomerId && x.toCustomerId === r.toCustomerId) || (x.fromCustomerId === r.toCustomerId && x.toCustomerId === r.fromCustomerId)),
  );
  if (dup) throw new Error("這個關係已經存在");
  return save("customerRelationships", r as CustomerRelationship);
}

export async function saveReferral(r: Omit<Referral, keyof import("./types").Meta> & { id?: ID }) {
  if (!r.referrerId) throw new Error("請選擇介紹人");
  if (!r.referredName.trim()) throw new Error("請輸入被介紹人姓名");
  const rec = { ...r } as Referral;
  // 沒有同意就只能停在「尚未取得聯繫同意」或「暫不聯繫」
  if (!rec.consent && !["尚未取得聯繫同意", "暫不聯繫"].includes(rec.status)) rec.status = "尚未取得聯繫同意";
  const isNew = !r.id;
  const saved = await save("referrals", rec);
  if (isNew) {
    await save("tasks", {
      title: `感謝介紹：轉介 ${saved.referredName}`,
      customerId: saved.referrerId,
      category: "感謝轉介",
      dueDate: today(),
      done: false,
    } as never, "silent");
  }
  return saved;
}

export async function logEvent(action: string, detail: string) {
  await audit(action, "system", undefined, detail);
}
