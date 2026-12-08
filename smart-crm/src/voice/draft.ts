// DraftActionManager：把一句或多句口述整理成「待確認的操作草稿」。
// 草稿只存在記憶體中，使用者按「確認儲存」後才由 executor.ts 寫入資料庫。
// 同一份草稿可以一直補充（例如先說客戶基本資料，再說預算與約訪），也可以用語音修正。
import { addDays, ageOn, today } from "../lib/dates";
import { deriveTasks, filterTasks, sortTasks } from "../lib/tasks";
import { contactStatus, marketingContactAllowed } from "../lib/contact";
import { recommendForCustomer, type RecResult } from "../lib/recommend";
import type { Appointment, CaseStatus, ContactLog, Customer, CustomTask, Grade, ID, Product, SalesOpportunity, ServiceCase, Settings, Tag, TaskState } from "../lib/types";
import { DEFAULT_SALES_STAGES, GRADE_LABEL } from "../lib/types";
import { classifyContactStage, classifyService, lifeStageOf, matchTags, suggestGrade, type TagMatch } from "./classify";
import { dateLabel, nowTimeTaipei, type ParsedWhen } from "./datetime";
import { INTENT_LABEL, parseUtterance, type Entities, type Intent, type ParseResult, type ScheduleItem } from "./intent";
import { candidateLabel, customerHint, pickCandidate, resolveCustomer } from "./resolver";

export interface VoiceData {
  customers: Customer[];
  tags: Tag[];
  products: Product[];
  cases: ServiceCase[];
  opportunities: SalesOpportunity[];
  appointments: Appointment[];
  customTasks: CustomTask[];
  states: TaskState[];
  logs: ContactLog[];
  settings: Pick<Settings, "remindDays" | "salesStages" | "serviceStages">;
}

export type ActionType =
  | "createCustomer"
  | "updateCustomer"
  | "conflict"
  | "setGrade"
  | "logContact"
  | "createAppointment"
  | "cancelAppointment"
  | "createTask"
  | "completeTask"
  | "rescheduleTask"
  | "createService"
  | "updateService"
  | "createOpportunity"
  | "advanceStage"
  | "recordDeal"
  | "recordReferral";

export interface Choice {
  id: ID;
  label: string;
}

export interface DraftAction {
  key: string;
  type: ActionType;
  enabled: boolean;
  title: string;
  lines: string[];
  warnings: string[];
  /** 建議性的操作（預設不勾選，需使用者主動確認） */
  suggestion?: boolean;
  /** 需要從多筆中選一筆 */
  choices?: Choice[];
  chosen?: ID;
  data: Record<string, unknown>;
}

export type Target =
  | { kind: "existing"; id: ID; name: string; by: string }
  | { kind: "new"; name: string }
  | { kind: "ambiguous"; ref: string; candidates: Choice[]; alike?: boolean }
  | { kind: "none" };

export interface Facts {
  entities: Entities;
  intents: Intent[];
  schedule: ScheduleItem[];
  serviceText: string;
  needAdd: string[];
  needRemove: string[];
  budgetOverride?: number;
  drop: Set<string>;
  reschedule?: ParseResult["reschedule"];
  cancelWhat?: ParseResult["cancelWhat"];
  newName?: string;
}

export interface Draft {
  id: string;
  now: string;
  nowTime: string;
  transcripts: string[];
  parses: ParseResult[];
  target: Target;
  /** 使用者手動調整（勾選／選擇） */
  overrides: Record<string, { enabled?: boolean; chosen?: ID }>;
  actions: DraftAction[];
  recs: RecResult[];
  question?: string;
  /** 查詢或搜尋的回答（不需要寫入） */
  answer?: { title: string; lines: { text: string; href?: string }[]; speech: string };
  understood: string[];
  unknown: boolean;
  /** 引導式建檔逐題確認過的欄位（優先於自由口述推導出的值） */
  intake?: { name?: string; profile: Record<string, unknown> };
  /** 使用者已確認過的客戶（targetKey）。語音說出的客戶姓名都要先確認，才能儲存 */
  nameOk?: string;
  /** 使用者說「不是這位」的客戶，不再用「目前頁面／上一句」自動帶回 */
  rejected?: ID;
}

/** 用來比對「確認的是不是同一個對象」 */
export function targetKey(t: Target): string {
  return t.kind === "existing" ? `ex:${t.id}` : t.kind === "new" ? `new:${t.name}` : "";
}
/** 不是從說出的姓名找到的（目前頁面、上一句、使用者自己點選），不必再問 */
const NO_CHECK_BY = new Set(["目前頁面的客戶", "上一句提到的客戶", "你的選擇"]);
function checkNeeded(d: Draft, target: Target, hasActions: boolean): boolean {
  if (!hasActions || d.intake) return false;
  if (target.kind === "new") return d.nameOk !== targetKey(target);
  if (target.kind === "existing" && !NO_CHECK_BY.has(target.by)) return d.nameOk !== targetKey(target);
  return false;
}
/** 這份草稿是否還在等使用者確認客戶姓名（同音字容易聽錯，確認前不能儲存） */
export function nameCheckNeeded(d: Draft): boolean {
  return checkNeeded(d, d.target, d.actions.length > 0);
}
/** 使用者確認「是這位」／「姓名正確」 */
export function confirmTarget(draft: Draft, data: VoiceData, ctx: Ctx = {}): Draft {
  return rebuild({ ...draft, nameOk: targetKey(draft.target) }, data, ctx);
}
/** 使用者說「不是這位」：清掉對象，請他再說一次 */
export function rejectTarget(draft: Draft, data: VoiceData, ctx: Ctx = {}): Draft {
  return rebuild({ ...draft, target: { kind: "none" }, nameOk: undefined, rejected: draft.target.kind === "existing" ? draft.target.id : draft.rejected }, data, ctx);
}
/** 新客戶的姓名改字（點選同音字、輸入或說「是陳不是程」） */
export function renameNewTarget(draft: Draft, name: string, data: VoiceData, ctx: Ctx = {}): Draft {
  const n = name.trim();
  if (!n || draft.target.kind !== "new") return draft;
  return rebuild({ ...draft, target: { kind: "new", name: n } }, data, ctx);
}

export interface Ctx {
  currentCustomerId?: ID;
  lastCustomerId?: ID;
  /** 引導模式強制新增客戶 */
  forceCreate?: boolean;
  /** 快速入口：contact / service / schedule */
  mode?: "auto" | "customer" | "contact" | "service" | "schedule";
}

let seq = 0;
export function newDraftId() {
  seq++;
  return `vd_${Date.now().toString(36)}_${seq}_${Math.random().toString(36).slice(2, 7)}`;
}

export function emptyDraft(now = today(), nowTime = nowTimeTaipei()): Draft {
  return { id: newDraftId(), now, nowTime, transcripts: [], parses: [], target: { kind: "none" }, overrides: {}, actions: [], recs: [], understood: [], unknown: false };
}

/** 加入一句口述，回傳新的草稿（不修改原物件） */
export function addUtterance(draft: Draft, raw: string, data: VoiceData, ctx: Ctx = {}): Draft {
  const p = parseUtterance(raw, draft.now);
  const d: Draft = { ...draft, transcripts: [...draft.transcripts, p.text], parses: [...draft.parses, p], answer: undefined, question: undefined };

  // 回答「請問是哪一位」
  if (d.target.kind === "ambiguous") {
    const cands = d.target.candidates.map((c) => data.customers.find((x) => x.id === c.id)).filter(Boolean) as Customer[];
    const pick = pickCandidate(p.text, cands);
    if (pick) {
      d.target = { kind: "existing", id: pick.id, name: pick.name, by: "你的選擇" };
      d.nameOk = `ex:${pick.id}`;
    }
  }
  if (d.target.kind === "none" || (d.target.kind === "existing" && p.newCustomerName)) {
    d.target = resolveTarget(p, data, ctx, d);
  } else if (d.target.kind === "new" && p.newCustomerName && !d.parses.slice(0, -1).some((x) => x.newCustomerName)) {
    d.target = { kind: "new", name: p.newCustomerName };
  }
  return rebuild(d, data, ctx);
}

function resolveTarget(p: ParseResult, data: VoiceData, ctx: Ctx, d: Draft): Target {
  if (p.intents.includes("CREATE_CUSTOMER") || ctx.forceCreate) {
    const name = p.newCustomerName ?? p.names[0]?.raw;
    if (name) {
      return { kind: "new", name };
    }
    if (ctx.forceCreate) return { kind: "none" };
  }
  const skip = d.rejected;
  const r = resolveCustomer(p.text, p.names, data.customers, { currentId: ctx.currentCustomerId === skip ? undefined : ctx.currentCustomerId, lastId: ctx.lastCustomerId === skip ? undefined : ctx.lastCustomerId, tags: data.tags });
  if (r.status === "found") return { kind: "existing", id: r.customer.id, name: r.customer.name, by: r.by };
  if (r.status === "ambiguous") {
    const tm = new Map(data.tags.map((t) => [t.id, t]));
    return { kind: "ambiguous", ref: r.ref, alike: r.alike, candidates: r.candidates.map((c) => ({ id: c.id, label: candidateLabel(c, tm) })) };
  }
  void d;
  return { kind: "none" };
}

/** 使用者點選候選客戶 */
export function chooseTarget(draft: Draft, id: ID, data: VoiceData, ctx: Ctx = {}): Draft {
  const c = data.customers.find((x) => x.id === id);
  if (!c) return draft;
  return rebuild({ ...draft, target: { kind: "existing", id, name: c.name, by: "你的選擇" }, nameOk: `ex:${id}` }, data, ctx);
}

/** 引導式建檔：寫入逐題確認過的姓名與欄位，並重新推導草稿 */
export function setIntake(draft: Draft, intake: NonNullable<Draft["intake"]>, data: VoiceData, ctx: Ctx = {}): Draft {
  return rebuild({ ...draft, intake, target: intake.name ? { kind: "new", name: intake.name } : draft.target }, data, ctx);
}

export function setOverride(draft: Draft, key: string, patch: { enabled?: boolean; chosen?: ID }, data: VoiceData, ctx: Ctx = {}): Draft {
  return rebuild({ ...draft, overrides: { ...draft.overrides, [key]: { ...draft.overrides[key], ...patch } } }, data, ctx);
}

// ---------------- 事實累積（含語音修正） ----------------

export function collectFacts(parses: ParseResult[]): Facts {
  const f: Facts = { entities: {}, intents: [], schedule: [], serviceText: "", needAdd: [], needRemove: [], drop: new Set() };
  for (const p of parses) {
    for (const [k, v] of Object.entries(p.entities)) if (v !== undefined) (f.entities as Record<string, unknown>)[k] = v;
    for (const i of p.intents) if (!f.intents.includes(i) && i !== "UNKNOWN") f.intents.push(i);
    if (p.newCustomerName) f.newName = p.newCustomerName;
    if (p.serviceText) f.serviceText = f.serviceText ? `${f.serviceText}，${p.serviceText}` : p.serviceText;
    if (p.reschedule) f.reschedule = p.reschedule;
    if (p.cancelWhat) f.cancelWhat = p.cancelWhat;
    for (const x of p.drop) f.drop.add(x);
    const isRes = p.intents.includes("RESCHEDULE_TASK");
    f.schedule.push(...p.schedule);
    for (const c of p.corrections) {
      if (c.field === "budget" && typeof c.value === "number") {
        f.budgetOverride = c.value;
        if (f.entities.budget) f.entities.budget = { ...f.entities.budget, amount: c.value };
      } else if (c.field === "needs") {
        if (c.remove) f.needRemove.push(c.remove);
        if (c.add) f.needAdd.push(c.add);
      } else if (c.field === "time" && !isRes) {
        const last = [...f.schedule].reverse().find((s) => s.kind === "appointment");
        if (last?.when) last.when = { ...last.when, time: c.value as string, label: `${dateLabel(last.when.date ?? last.when.windowStart!)} ${c.value}` };
      } else if (c.field === "date" && !isRes) {
        const last = [...f.schedule].reverse().find((s) => s.when);
        const w = c.value as ParsedWhen;
        if (last && w) last.when = { ...w, time: w.time ?? last.when?.time, label: w.time || !last.when?.time ? w.label : `${dateLabel(w.date ?? w.windowStart!)} ${last.when.time}` };
      } else if (c.field === "grade") f.entities.grade = c.value as Grade;
    }
  }
  if (f.drop.has("appointment")) f.schedule = f.schedule.filter((s) => s.kind !== "appointment");
  if (f.drop.has("task")) f.schedule = f.schedule.filter((s) => s.kind !== "task");
  return f;
}

// ---------------- 草稿重建 ----------------

const PERIOD_LABEL = { month: "每月", year: "每年", once: "一次" } as const;
const money = (n: number) => `${n.toLocaleString("zh-TW")} 元`;

function rebuild(d: Draft, data: VoiceData, ctx: Ctx): Draft {
  const f = collectFacts(d.parses);
  const now = d.now;
  const actions: DraftAction[] = [];
  const allText = d.transcripts.join("，");
  const understood: string[] = f.intents.map((i) => INTENT_LABEL[i]);
  const target: Target = d.intake?.name ? { kind: "new", name: d.intake.name } : d.target;
  const cust = target.kind === "existing" ? data.customers.find((c) => c.id === target.id) : undefined;
  const custName = target.kind === "existing" || target.kind === "new" ? target.name : "（尚未確定客戶）";
  const custId = cust?.id ?? (target.kind === "new" ? "$new" : "");
  const needsCustomer = f.intents.some((i) => !["QUERY_TODAY_TASKS", "SEARCH_CUSTOMER", "UNKNOWN"].includes(i));

  // ---- 查詢、搜尋：直接回答 ----
  const last = d.parses[d.parses.length - 1];
  if (last && last.intents.includes("QUERY_TODAY_TASKS")) {
    return { ...d, actions: [], recs: [], understood: ["查詢工作"], unknown: false, answer: answerQuery(last.query ?? "summary", data, now) };
  }
  if (last && last.intents.includes("SEARCH_CUSTOMER")) {
    const q = last.searchText ?? "";
    const hits = data.customers.filter((c) => !c.deletedAt && (c.name.includes(q) || q.includes(c.name) || (q.length >= 1 && c.name.startsWith(q.slice(0, 1)) && /先生|小姐|董|總/.test(q))));
    return {
      ...d,
      actions: [],
      recs: [],
      understood: ["搜尋客戶"],
      unknown: false,
      answer: { title: `找到 ${hits.length} 位客戶`, lines: hits.slice(0, 10).map((c) => ({ text: `${c.name}（${GRADE_LABEL[c.grade]}）`, href: `#/customers/${c.id}` })), speech: hits.length ? `找到 ${hits.length} 位，第一位是${hits[0].name}` : "找不到符合的客戶" },
    };
  }

  // ---- 客戶資料 ----
  const e = f.entities;
  const tagMatches = matchTags(allText.replace(/不是[^，。]*?[，,]?\s*(而)?是/g, "是"), data.tags);
  const removeTags = new Set(f.needRemove.flatMap((t) => matchTags(t, data.tags).map((m) => m.name)));
  const addTags = f.needAdd.flatMap((t) => matchTags(t, data.tags));
  const needs = dedupe([...tagMatches.filter((m) => m.group === "need"), ...addTags.filter((m) => m.group === "need")]).filter((m) => !removeTags.has(m.name));
  const segs = dedupe([...tagMatches.filter((m) => m.group === "segment"), ...addTags.filter((m) => m.group === "segment")]).filter((m) => !removeTags.has(m.name));
  const lifeStage = lifeStageOf(allText);
  const budget = e.budget ? { ...e.budget, amount: f.budgetOverride ?? e.budget.amount } : f.budgetOverride ? { amount: f.budgetOverride, period: "month" as const } : undefined;
  const serviceOnly = f.intents.includes("CREATE_SERVICE") && !needs.length;
  const profile: Record<string, unknown> = {};
  if (e.age) profile.ageKnown = e.age;
  if (e.occupation) profile.occupation = e.occupation;
  if (e.company) profile.company = e.company;
  if (e.family) profile.family = e.family;
  if (e.children) profile.children = e.children;
  if (e.source) profile.source = e.source;
  if (e.phone) profile.phone = e.phone;
  if (e.email) profile.email = e.email;
  if (e.city) profile.city = e.city;
  if (lifeStage) profile.lifeStage = lifeStage;
  if (e.needText && !serviceOnly) profile.needSummary = e.needText;
  if (e.concerns) profile.concerns = e.concerns;
  if (budget) {
    profile.budgetMax = budget.amount;
    profile.budgetPeriod = budget.period === "once" && cust?.budgetPeriod ? cust.budgetPeriod : budget.period;
  }
  if (d.intake) {
    Object.assign(profile, d.intake.profile);
    if (profile.birthday) delete profile.ageKnown;
  }
  const referrer = e.referrerName ? data.customers.find((c) => !c.deletedAt && (c.name === e.referrerName || c.name.startsWith(e.referrerName!.slice(0, 1)) && e.referrerName!.length > 2 && c.name === e.referrerName)) : undefined;

  const newTagWarn = (ms: TagMatch[]) => ms.filter((m) => m.suggestNew).map((m) => `標籤庫沒有「${m.name}」，確認後會新增這個標籤`);
  const profileLines = (p: Record<string, unknown>) =>
    Object.entries(p).map(([k, v]) => {
      if (k === "budgetMax") return `預算：${PERIOD_LABEL[(p.budgetPeriod as "month") ?? "once"]} ${money(v as number)}`;
      if (k === "budgetPeriod") return "";
      return `${FIELD_LABEL[k] ?? k}：${String(v)}`;
    }).filter(Boolean);

  const openOpps = cust ? data.opportunities.filter((o) => !o.deletedAt && o.customerId === cust.id && o.status === "進行中") : [];
  const stageRes = classifyContactStage(allText, openOpps[0]?.stage ?? null);
  const apptSoon = f.schedule.some((s) => s.kind === "appointment" && s.when?.date && s.when.date <= addDays(now, 14)) || (cust ? data.appointments.some((a) => !a.deletedAt && !a.cancelled && a.customerId === cust.id && a.date >= now && a.date <= addDays(now, 14)) : false);

  if (target.kind === "new") {
    const segIds = segs.map((m) => m.tagId ?? `$tag:segment:${m.name}`);
    const needIds = needs.map((m) => m.tagId ?? `$tag:need:${m.name}`);
    const lines = [`姓名：${target.name}`, ...profileLines(profile)];
    if (segs.length) lines.push(`族群：${segs.map((m) => m.name).join("、")}`);
    if (needs.length) lines.push(`需求：${needs.map((m) => m.name).join("、")}（主要：${needs[0].name}）`);
    if (e.referrerName) lines.push(`推薦人：${e.referrerName}${referrer ? "（已在客戶名單）" : "（尚未建檔，記在來源）"}`);
    const missing = completenessMissing({ ...profile, needTagIds: needIds });
    actions.push({
      key: "customer",
      type: "createCustomer",
      enabled: true,
      title: `新增客戶：${target.name}`,
      lines,
      warnings: [...newTagWarn([...segs, ...needs]), ...(missing.length ? [`待補充：${missing.join("、")}（之後聯繫時再補即可）`] : [])],
      data: { name: target.name, profile, segmentTagIds: segIds, needTagIds: needIds, primaryNeedTagIds: needIds.slice(0, 1), referrerId: referrer?.id ?? "", referrerName: e.referrerName ?? "", newTags: [...segs, ...needs].filter((m) => m.suggestNew).map((m) => ({ name: m.name, group: m.group })) },
    });
    // 分級：明講 → 確認；否則系統建議（資料不足 → 待分級）
    const g =
      e.grade === "none"
        ? { grade: null, status: "pending" as const, reason: "你表示暫時不用分級" }
        : e.grade
          ? { grade: e.grade as Grade, status: "confirmed" as const, reason: `你指定 ${e.grade} 級` }
          : suggestGrade({ text: allText, needCount: needs.length, hasBudget: !!budget, appointmentSoon: apptSoon, planDiscussion: false });
    actions.push(gradeAction(g, true));
  } else if (cust) {
    // 漸進式補充：空白欄位直接補；與原資料不同 → 衝突，預設不勾選
    const fill: Record<string, unknown> = {};
    const conflicts: DraftAction[] = [];
    for (const [k, v] of Object.entries(profile)) {
      if (k === "budgetPeriod") continue;
      const before = currentValue(cust, k);
      // 自由文字（需求描述、煩惱、顧慮）換句話說不算衝突，原文會留在聯繫紀錄裡
      if ((k === "needSummary" || k === "painPoints" || k === "concerns") && before) continue;
      if (before === "" || before == null) fill[k] = v;
      else if (String(before) !== String(v)) {
        const budgetChange = k === "budgetMax" && /(改成|改為|調整|變成|不是)/.test(allText);
        conflicts.push({
          key: `conflict:${k}`,
          type: "conflict",
          enabled: budgetChange,
          title: `${budgetChange ? "更新" : "資料不一致"}：${FIELD_LABEL[k] ?? k}`,
          lines: [`原本：${fmtVal(k, before, cust)}`, `這次：${fmtVal(k, v, { ...cust, budgetPeriod: profile.budgetPeriod as never })}`],
          warnings: budgetChange ? ["你在口述中明確修改了這個欄位"] : ["和原本的資料不同，請確認是否要以這次的內容更新"],
          data: { field: k, from: before, to: v, budgetPeriod: profile.budgetPeriod },
        });
      }
    }
    const addSeg = segs.filter((m) => !m.tagId || !cust.segmentTagIds.includes(m.tagId));
    const addNeed = needs.filter((m) => !m.tagId || !cust.needTagIds.includes(m.tagId));
    const remNeedIds = [...removeTags].map((n) => data.tags.find((t) => t.name === n && t.group === "need")?.id).filter((x): x is string => !!x && cust.needTagIds.includes(x));
    const optOut = !!e.optOut;
    if (Object.keys(fill).length || addSeg.length || addNeed.length || remNeedIds.length || optOut) {
      const lines = profileLines(fill);
      if (addSeg.length) lines.push(`加上族群：${addSeg.map((m) => m.name).join("、")}`);
      if (addNeed.length) lines.push(`加上需求：${addNeed.map((m) => m.name).join("、")}`);
      if (remNeedIds.length) lines.push(`移除需求：${remNeedIds.map((id) => data.tags.find((t) => t.id === id)?.name).join("、")}`);
      if (optOut) lines.push("客戶拒絕行銷聯繫：停止產生行銷定聯任務（服務照常）");
      actions.push({
        key: "update",
        type: "updateCustomer",
        enabled: true,
        title: `更新客戶資料：${cust.name}`,
        lines,
        warnings: newTagWarn([...addSeg, ...addNeed]),
        data: {
          fill,
          addSegmentTagIds: addSeg.map((m) => m.tagId ?? `$tag:segment:${m.name}`),
          addNeedTagIds: addNeed.map((m) => m.tagId ?? `$tag:need:${m.name}`),
          removeNeedTagIds: remNeedIds,
          optOut,
          newTags: [...addSeg, ...addNeed].filter((m) => m.suggestNew).map((m) => ({ name: m.name, group: m.group })),
        },
      });
    }
    actions.push(...conflicts);
    if (e.grade === "none") actions.push(gradeAction({ grade: null, status: "pending", reason: "你表示暫時不用分級" }, true));
    else if (e.grade) actions.push(gradeAction({ grade: e.grade as Grade, status: "confirmed", reason: `你指定 ${e.grade} 級` }, true, cust.grade));
    else if (f.intents.includes("LOG_CONTACT") && !f.drop.has("grade")) {
      const sug = suggestGrade({ text: allText, needCount: cust.needTagIds.length + addNeed.length, hasBudget: !!(budget || cust.budgetMax), appointmentSoon: apptSoon, planDiscussion: openOpps.some((o) => o.stage >= 5) });
      if (sug.grade && sug.grade !== cust.grade) {
        const a = gradeAction(sug, false, cust.grade);
        if (cust.gradeStatus === undefined || cust.gradeStatus === "confirmed") a.warnings.push("目前分級是你確認過的，系統不會自動覆蓋；要調整請勾選");
        actions.push(a);
      } else if (!sug.grade && cust.gradeStatus === "pending") {
        actions.push({ ...gradeAction(sug, false), lines: [sug.reason] });
      }
    }
  }

  // ---- 定聯紀錄 ----
  if (f.intents.includes("LOG_CONTACT") && !f.drop.has("contact")) {
    const result = e.contactResult ?? "聯繫成功";
    const effective = result === "聯繫成功";
    const atDate = /昨天|昨日/.test(allText) ? addDays(now, -1) : now;
    const nextItems = f.schedule.filter((s) => s.when);
    const nextDate = nextItems.map((s) => s.when!.date ?? s.when!.windowEnd!).sort()[0] ?? "";
    const dealNeg = /(沒有|沒|尚未|還沒)\s*(成交|簽約|簽)/.test(allText);
    const lines = [
      `客戶：${custName}`,
      `日期：${dateLabel(atDate)}・${e.channel ?? "其他"}`,
      `結果：${result}${effective ? "（有效聯繫，會重新計算下次定聯日）" : "（不算有效聯繫，不會重置定聯日期）"}`,
      stageRes.primary ? `定聯階段：${stageRes.primary}. ${data.settings.salesStages[stageRes.primary - 1] ?? DEFAULT_SALES_STAGES[stageRes.primary - 1]}${stageRes.activities.length > 1 ? `（同時涉及：${stageRes.activities.map((s) => data.settings.salesStages[s - 1]).join("、")}）` : ""}` : "定聯階段：未判斷（可之後補）",
    ];
    if (e.needText && !serviceOnly) lines.push(`需求：${e.needText}`);
    if (e.concerns) lines.push(`疑慮：${e.concerns}`);
    if (e.reaction) lines.push(`反應：${e.reaction}`);
    if (dealNeg) lines.push("成交狀態：尚未成交（不會記成交）");
    if (budget) lines.push(`預算：${PERIOD_LABEL[budget.period]} ${money(budget.amount)}`);
    if (nextDate) lines.push(`下次追蹤：${dateLabel(nextDate)}`);
    actions.push({
      key: "contact",
      type: "logContact",
      enabled: true,
      title: `新增定聯紀錄：${custName}`,
      lines,
      warnings: [...(stageRes.reason.includes("先建議") ? [stageRes.reason] : []), ...(target.kind === "none" || target.kind === "ambiguous" ? ["請先確認是哪一位客戶"] : [])],
      data: {
        customerId: custId,
        date: atDate,
        channel: e.channel ?? "其他",
        result,
        effective,
        stage: stageRes.primary,
        activityStages: stageRes.activities,
        content: d.transcripts.join("\n"),
        reaction: e.reaction ?? (dealNeg ? "尚未成交" : ""),
        needs: serviceOnly ? "" : e.needText ?? "",
        concerns: e.concerns ?? "",
        nextAction: f.schedule.map((s) => scheduleTitle(s, custName)).join("；"),
        nextDate,
      },
    });
    // 銷售階段推進：只作建議，預設不勾選
    if (stageRes.primary && openOpps.length === 1 && stageRes.primary > openOpps[0].stage && effective) {
      const o = openOpps[0];
      actions.push({
        key: "stage",
        type: "advanceStage",
        enabled: false,
        suggestion: true,
        title: `建議推進銷售階段：${o.name}`,
        lines: [`${o.stage}. ${data.settings.salesStages[o.stage - 1]} → ${stageRes.primary}. ${data.settings.salesStages[stageRes.primary - 1]}`],
        warnings: ["不會只因關鍵字自動推進；要推進請勾選"],
        data: { opportunityId: o.id, stage: stageRes.primary },
      });
    }
  }

  // ---- 服務案件 ----
  if (f.intents.includes("CREATE_SERVICE") && !f.drop.has("service")) {
    const hasSchedule = f.schedule.some((s) => s.when?.date);
    const sv = classifyService(allText, hasSchedule);
    const due = f.schedule.map((s) => s.when?.date).filter(Boolean).sort()[0] ?? "";
    actions.push({
      key: "service",
      type: "createService",
      enabled: true,
      title: `新增服務案件：${sv.type}`,
      lines: [`客戶：${custName}`, `服務類型：${sv.type}（售後服務，與銷售機會分開管理）`, `優先級：${sv.priority}${sv.priority === "P1" ? " 緊急" : ""}`, `服務階段：${sv.stage}. ${data.settings.serviceStages[sv.stage - 1]}`, "狀態：待處理", ...(due ? [`處理日期：${dateLabel(due)}`] : [])],
      warnings: ["只記錄你說的內容，不會推測病情或病歷", ...(target.kind !== "existing" && target.kind !== "new" ? ["請先確認是哪一位客戶"] : [])],
      data: { customerId: custId, title: sv.type, category: sv.type, description: f.serviceText || allText, priority: sv.priority, stage: sv.stage, dueDate: due },
    });
    const todo = SERVICE_TODO[sv.type];
    if (todo && !f.drop.has("task")) {
      const appt = f.schedule.find((s) => s.when?.date);
      const dueT = appt?.when?.date ? (appt.when.date > now ? addDays(appt.when.date, -1) < now ? now : addDays(appt.when.date, -1) : now) : now;
      actions.push({ key: "service-todo", type: "createTask", enabled: true, title: `新增待辦：${todo}`, lines: [`期限：${dateLabel(dueT)}`, `客戶：${custName}`], warnings: [], data: { title: `${todo}（${custName}）`, customerId: custId, dueDate: dueT, kind: "service", category: "自訂待辦" } });
    }
  }
  if (f.intents.includes("UPDATE_SERVICE") && cust) {
    const open = data.cases.filter((c) => !c.deletedAt && c.customerId === cust.id && !["已完成", "已取消"].includes(c.status));
    const kw = allText.match(/理賠|保單|資料|維修|客訴|售後|文件/)?.[0];
    const match = kw ? open.filter((c) => `${c.title}${c.category}${c.description}`.includes(kw)) : open;
    const list = match.length ? match : open;
    const chosen = d.overrides["service-done"]?.chosen ?? (list.length === 1 ? list[0].id : undefined);
    actions.push({
      key: "service-done",
      type: "updateService",
      enabled: !!chosen,
      title: "服務案件標示完成",
      lines: chosen ? [`案件：${list.find((c) => c.id === chosen)?.code} ${list.find((c) => c.id === chosen)?.title}`, `完成日期：${dateLabel(now)}`, "狀態：處理中 → 已完成"] : [],
      warnings: !list.length ? [`${cust.name} 沒有未完成的服務案件`] : list.length > 1 && !chosen ? [`${cust.name} 有 ${list.length} 件未完成的案件，請選是哪一件`] : [],
      choices: list.length > 1 ? list.map((c) => ({ id: c.id, label: `${c.code} ${c.title}（${c.status}）` })) : undefined,
      chosen,
      data: { caseId: chosen, status: "已完成" as CaseStatus },
    });
  }

  // ---- 行程與待辦 ----
  let ai = 0;
  let ti = 0;
  for (const s of f.schedule) {
    if (s.taskKind === "service" && s.kind === "task") continue;
    const w = s.when;
    if (s.kind === "appointment" && w?.date) {
      const key = `appt:${ai++}`;
      const title = s.taskKind === "service" || f.intents.includes("CREATE_SERVICE") ? `服務：${classifyService(allText, true).type}（${custName}）` : `約訪 ${custName}`;
      const overlap = data.appointments.filter((a) => !a.deletedAt && !a.cancelled && a.date === w.date && w.time && a.time && Math.abs(toMin(a.time) - toMin(w.time)) < 60);
      actions.push({
        key,
        type: "createAppointment",
        enabled: true,
        title: `建立行程：${title}`,
        lines: [`時間：${w.label}`, `客戶：${custName}`],
        warnings: [...w.warnings, ...(w.time ? [] : ["沒有說時間，先建立全天行程，時間待確認"]), ...overlap.map((a) => `和「${a.title}」${a.time} 時間重疊`)],
        data: { title, customerId: custId, date: w.date, time: w.time ?? "", timeTbd: !w.time },
      });
      if (cust || target.kind === "new") {
        const cyc = cust ? contactDeadlineWarning(cust, w.date) : "";
        if (cyc) actions[actions.length - 1].warnings.push(cyc);
      }
    } else {
      const key = `task:${ti++}`;
      const title = scheduleTitle(s, custName);
      const prepBefore = s.taskKind === "prepare" && !w ? f.schedule.find((x) => x.kind === "appointment" && x.when?.date)?.when?.date : undefined;
      let dueDate = now;
      let windowStart = "";
      let unscheduled = false;
      let when = "";
      if (w?.kind === "exact" && w.date) {
        dueDate = w.date;
        when = w.label;
      } else if (w?.kind === "window") {
        dueDate = w.windowEnd!;
        windowStart = w.windowStart!;
        unscheduled = true;
        when = w.label;
      } else if (prepBefore) {
        dueDate = addDays(prepBefore, -1) < now ? now : addDays(prepBefore, -1);
        when = `${dateLabel(dueDate)}（約訪前一天）`;
      } else {
        unscheduled = true;
        when = "未指定日期（待安排）";
      }
      actions.push({
        key,
        type: "createTask",
        enabled: true,
        title: `新增待辦：${title}`,
        lines: [`期限：${when}`, `客戶：${custName}`],
        warnings: [...(w?.warnings ?? []), ...(unscheduled && w?.kind === "window" ? ["只有大概期間，不會自動指定日期"] : [])],
        data: { title, customerId: custId, dueDate, ...(w?.kind === "exact" && w.date && w.time ? { dueTime: w.time } : {}), windowStart, unscheduled, kind: s.taskKind ?? "follow", category: "自訂待辦", repeatMonthlyDay: w?.monthlyDay ?? null },
      });
      // 有明確日期＋時間的待辦：提供「同時排進行程」（預設勾選，可取消）
      if (w?.kind === "exact" && w.date && w.time && !w.monthlyDay) {
        const dup = actions.some((a) => a.type === "createAppointment" && (a.data as { date?: string; time?: string }).date === w.date && (a.data as { time?: string }).time === w.time);
        if (!dup) {
          const overlap = data.appointments.filter((a) => !a.deletedAt && !a.cancelled && a.date === w.date && a.time && Math.abs(toMin(a.time) - toMin(w.time!)) < 60);
          actions.push({
            key: `${key}:appt`,
            type: "createAppointment",
            enabled: true,
            title: `同時排進行程：${title}`,
            lines: [`時間：${w.label}（預設 60 分鐘）`, `客戶：${custName}`],
            warnings: overlap.map((a) => `和「${a.title}」${a.time} 時間重疊`),
            data: { title, customerId: custId, date: w.date, time: w.time, timeTbd: false },
          });
        }
      }
    }
  }

  // ---- 完成、改期、取消 ----
  if (f.intents.includes("COMPLETE_TASK")) {
    const open = data.customTasks.filter((t) => !t.deletedAt && !t.done && (!cust || t.customerId === cust.id));
    const kw = allText.match(/建議書|報價|資料|文件|試算/)?.[0];
    const list = kw ? open.filter((t) => t.title.includes(kw)) : [];
    if (list.length) {
      const chosen = d.overrides["complete"]?.chosen ?? (list.length === 1 ? list[0].id : undefined);
      actions.push({ key: "complete", type: "completeTask", enabled: !!chosen, title: "完成待辦", lines: chosen ? [list.find((t) => t.id === chosen)!.title] : [], warnings: list.length > 1 && !chosen ? ["有多筆符合，請選一筆"] : [], choices: list.length > 1 ? list.map((t) => ({ id: t.id, label: `${t.title}（${t.dueDate}）` })) : undefined, chosen, data: { taskId: chosen } });
    } else if (f.intents.includes("LOG_CONTACT") && cust) {
      // 「已經聯繫完成」：完成任務與有效聯繫分開判斷 → 由上面的定聯紀錄處理，這裡只提示
      const c = actions.find((a) => a.key === "contact");
      if (c) c.warnings.push("定聯任務會在有效聯繫存檔後自動標示完成；若只是任務完成而不算有效聯繫，請把「結果」改成未接或取消勾選");
    }
  }
  if (f.intents.includes("RESCHEDULE_TASK") && f.reschedule) {
    const from = f.reschedule.from?.date;
    const to = f.reschedule.to;
    const kw = f.reschedule.what.match(/建議書|報價|資料|文件|約訪|見面|行程/)?.[0] ?? "";
    const tasks = data.customTasks.filter((t) => !t.deletedAt && !t.done && (!from || t.dueDate === from) && (!kw || t.title.includes(kw) || /約訪|見面|行程/.test(kw)) && (!cust || t.customerId === cust.id));
    const appts = /約訪|見面|行程/.test(kw) ? data.appointments.filter((a) => !a.deletedAt && !a.cancelled && (!from || a.date === from) && (!cust || a.customerId === cust.id)) : [];
    const all = [...tasks.map((t) => ({ id: `t:${t.id}`, label: `待辦：${t.title}（${t.dueDate}）` })), ...appts.map((a) => ({ id: `a:${a.id}`, label: `行程：${a.title}（${a.date} ${a.time ?? ""}）` }))];
    const chosen = d.overrides["reschedule"]?.chosen ?? (all.length === 1 ? all[0].id : undefined);
    actions.push({
      key: "reschedule",
      type: "rescheduleTask",
      enabled: !!chosen && !!to?.date,
      title: "改期",
      lines: [chosen ? all.find((x) => x.id === chosen)!.label : "", to?.date ? `改到：${to.label}` : "新的日期不清楚"].filter(Boolean),
      warnings: !all.length ? ["找不到符合的待辦或行程"] : all.length > 1 && !chosen ? ["有多筆符合，請選一筆"] : [],
      choices: all.length > 1 ? all : undefined,
      chosen,
      data: { ref: chosen, date: to?.date, time: to?.time },
    });
  }
  if (f.intents.includes("CANCEL_APPOINTMENT") && f.cancelWhat) {
    const w = f.cancelWhat.when;
    const day = w?.date ?? now;
    const pm = /下午|晚上/.test(f.cancelWhat.what);
    const am = /上午|早上/.test(f.cancelWhat.what);
    const list = data.appointments.filter((a) => !a.deletedAt && !a.cancelled && a.date === day && (!cust || a.customerId === cust.id) && (!pm || (a.time ?? "") >= "12:00") && (!am || ((a.time ?? "") < "12:00" && !!a.time)));
    const chosen = d.overrides["cancel"]?.chosen ?? (list.length === 1 ? list[0].id : undefined);
    actions.push({
      key: "cancel",
      type: "cancelAppointment",
      enabled: !!chosen,
      title: "取消行程",
      lines: chosen ? [`${list.find((a) => a.id === chosen)!.title}（${dateLabel(day)} ${list.find((a) => a.id === chosen)!.time ?? ""}）`] : [],
      warnings: !list.length ? [`${dateLabel(day)}${pm ? "下午" : ""}沒有找到行程`] : list.length > 1 && !chosen ? ["有多筆行程，請選要取消哪一筆"] : [],
      choices: list.length > 1 ? list.map((a) => ({ id: a.id, label: `${a.time ?? "全天"} ${a.title}` })) : undefined,
      chosen,
      data: { appointmentId: chosen },
    });
  }

  // ---- 成交、轉介、銷售機會 ----
  if (f.intents.includes("RECORD_DEAL")) {
    const list = cust ? data.opportunities.filter((o) => !o.deletedAt && o.customerId === cust.id && o.status === "進行中") : [];
    const chosen = d.overrides["deal"]?.chosen ?? (list.length === 1 ? list[0].id : undefined);
    actions.push({
      key: "deal",
      type: "recordDeal",
      enabled: !!cust && (list.length <= 1 || !!chosen),
      title: "記錄成交",
      lines: [`客戶：${custName}`, chosen ? `銷售機會：${list.find((o) => o.id === chosen)?.name}` : list.length ? "" : "沒有進行中的銷售機會，確認後會建立一筆並標示已成交", e.dealAmount ? `金額：${money(e.dealAmount)}` : "金額：未提到（可之後補）"].filter(Boolean),
      warnings: ["請確認客戶「確實已成交」再儲存", ...(list.length > 1 && !chosen ? ["有多筆進行中的機會，請選一筆"] : [])],
      choices: list.length > 1 ? list.map((o) => ({ id: o.id, label: `${o.name}（階段 ${o.stage}）` })) : undefined,
      chosen,
      data: { opportunityId: chosen ?? "", customerId: custId, amount: e.dealAmount ?? null, name: `${custName} 成交` },
    });
  }
  if (f.intents.includes("RECORD_REFERRAL") && e.referralName) {
    actions.push({ key: "referral", type: "recordReferral", enabled: true, title: `記錄轉介紹：${e.referralName}`, lines: [`介紹人：${custName}`, `被介紹人：${e.referralName}`, "狀態：尚未取得聯繫同意（取得同意前不會進入行銷）"], warnings: [], data: { referrerId: custId, referredName: e.referralName } });
  }
  if (f.intents.includes("CREATE_OPPORTUNITY")) {
    actions.push({ key: "opp", type: "createOpportunity", enabled: true, title: "建立銷售機會", lines: [`客戶：${custName}`, `名稱：${custName} ${needs[0]?.name ?? "規劃"}`, `階段：${stageRes.primary ?? 1}`], warnings: [], data: { customerId: custId, name: `${custName} ${needs[0]?.name ?? "規劃"}`, stage: stageRes.primary ?? 1 } });
  }

  // 套用使用者勾選
  for (const a of actions) {
    const o = d.overrides[a.key];
    if (o?.enabled !== undefined) a.enabled = o.enabled;
  }

  // ---- 商品媒合（只顯示，不自動建立成交或寄送） ----
  let recs: RecResult[] = [];
  if ((needs.length || budget || f.intents.includes("RECOMMEND_PRODUCT")) && (target.kind === "new" || cust)) {
    const base = cust ?? ({ id: "$new", name: custName, grade: "B", segmentTagIds: [], needTagIds: [], primaryNeedTagIds: [], interestTagIds: [], scenarioTagIds: [], rejectedCategories: [], birthday: "" } as unknown as Customer);
    const virtual: Customer = {
      ...base,
      needTagIds: [...new Set([...(base.needTagIds ?? []), ...needs.filter((m) => m.tagId).map((m) => m.tagId!)])].filter((id) => !removeTags.has(data.tags.find((t) => t.id === id)?.name ?? "")),
      segmentTagIds: [...new Set([...(base.segmentTagIds ?? []), ...segs.filter((m) => m.tagId).map((m) => m.tagId!)])],
      budgetMax: budget?.amount ?? base.budgetMax,
      budgetPeriod: (profile.budgetPeriod as never) ?? base.budgetPeriod,
      lifeStage: lifeStage ?? base.lifeStage,
      birthday: base.birthday || (e.age ? `${Number(now.slice(0, 4)) - e.age}-01-01` : ""),
    };
    if (!virtual.primaryNeedTagIds?.length && virtual.needTagIds.length) virtual.primaryNeedTagIds = [virtual.needTagIds[0]];
    recs = recommendForCustomer(virtual, data.products, data.tags, now)
      .filter((r) => !r.excluded && r.score > 0)
      .slice(0, 3);
  }

  // ---- 需要問的問題 ----
  let question: string | undefined;
  if (needsCustomer && target.kind === "ambiguous") {
    question = target.alike
      ? `名單裡沒有「${target.ref}」，你是不是說${target.candidates.map((c) => `「${c.label}」`).join("，還是")}？同音字容易聽錯，請點選或說出正確的人。`
      : `請問是${target.candidates.map((c) => c.label).join("，還是")}？`;
  } else if (needsCustomer && target.kind === "none" && actions.length) question = d.rejected ? "好，請說正確的客戶全名。" : "請問是哪一位客戶？";
  else if (checkNeeded(d, target, actions.length > 0)) {
    if (target.kind === "existing") {
      const hint = cust ? customerHint(cust) : "";
      question = `要處理的客戶是「${target.name}」${hint ? `（${hint}）` : ""}嗎？同音字容易聽錯，請說「對」或點「是這位」。`;
    } else if (target.kind === "new") {
      question = `新客戶的姓名是「${target.name}」嗎？同音字容易聽錯，請說「對」，或說「是陳不是程」「耳東陳」修正。`;
    }
  }
  const unknown = !actions.length && !d.answer && f.intents.length === 0;
  if (unknown) question = "我還聽不太懂，可以換個方式說嗎？例如「今天跟王先生見面，聊退休規劃」。";
  void ctx;
  return { ...d, actions, recs, question, understood, unknown };
}

const SERVICE_TODO: Record<string, string> = {
  理賠協助: "確認理賠所需資料",
  保單變更: "確認變更所需文件",
  客訴處理: "了解問題經過",
  售後服務: "確認問題狀況",
  資料協助: "準備所需資料",
};

export const FIELD_LABEL: Record<string, string> = {
  gender: "性別",
  birthday: "生日",
  line: "LINE",
  note: "備註",
  ageKnown: "年齡",
  occupation: "職業",
  company: "公司",
  family: "家庭狀況",
  children: "子女",
  source: "來源",
  phone: "電話",
  email: "Email",
  city: "城市",
  lifeStage: "人生階段",
  needSummary: "主要需求",
  concerns: "疑慮",
  budgetMax: "預算",
};

function currentValue(c: Customer, k: string): unknown {
  if (k === "ageKnown") return c.ageKnown ?? (c.birthday ? ageOn(c.birthday) : "") ?? "";
  return (c as unknown as Record<string, unknown>)[k] ?? "";
}
function fmtVal(k: string, v: unknown, c: Partial<Customer>) {
  if (k === "budgetMax") return `${PERIOD_LABEL[(c.budgetPeriod as "month") ?? "once"] ?? ""} ${money(Number(v))}`;
  if (k === "ageKnown") return `${v} 歲`;
  return String(v);
}

function dedupe(ms: TagMatch[]) {
  const seen = new Set<string>();
  return ms.filter((m) => (seen.has(m.group + m.name) ? false : (seen.add(m.group + m.name), true)));
}

function gradeAction(g: { grade: Grade | null; status: "pending" | "suggested" | "confirmed"; reason: string }, enabled: boolean, from?: Grade): DraftAction {
  return {
    key: "grade",
    type: "setGrade",
    enabled,
    suggestion: !enabled,
    title: g.grade ? `${g.status === "confirmed" ? "分級" : "分級建議"}：${g.grade} 級${from && from !== g.grade ? `（原 ${from} 級）` : ""}` : "分級：待分級",
    lines: [g.reason, ...(g.status === "suggested" ? ["可以說「確認 A 級」或「先幫我放 B 級」修改"] : [])],
    warnings: g.grade ? [] : ["待分級客戶暫時以 14 天提醒一次，請盡快確認分級"],
    data: { grade: g.grade, status: g.status, reason: g.reason },
  };
}

function scheduleTitle(s: ScheduleItem, name: string) {
  const c = s.clause.replace(/^(記得|提醒我|先|幫我|要|再)+/, "");
  if (s.taskKind === "prepare") {
    const noun = c.match(/建議書|報價單?|資料|文件|試算表?|規劃書|簡報/)?.[0];
    return noun ? `準備${noun}（${name}）` : `${c.replace(/(幫|給)?(他|她)/g, "").slice(0, 20)}（${name}）`;
  }
  if (s.taskKind === "contact") return `聯繫 ${name}`;
  if (s.kind === "appointment") return `約訪 ${name}`;
  return `${c.replace(/(他|她)/g, name).slice(0, 24)}`;
}

function toMin(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** A 級 7 天要聯繫一次：預約排在截止日之後，要提醒先聯繫 */
export function contactDeadlineWarning(c: Customer, apptDate: string): string {
  if (c.doNotContact || !c.marketingConsent || c.contactPaused) return "";
  if (apptDate > c.nextContactDate) return `定聯截止日是 ${dateLabel(c.nextContactDate)}，這個預約在截止日之後，截止前仍需先聯繫一次（不會因為有預約就延後定聯）`;
  return "";
}

/** 客戶資料完整度（只作內部提示，不要求為了 100% 蒐集不必要的個資） */
export function completenessMissing(p: Record<string, unknown>): string[] {
  const miss: string[] = [];
  if (!p.phone && !p.email && !p.line) miss.push("聯繫方式");
  if (!p.source) miss.push("來源");
  if (!p.occupation && !p.company) miss.push("職業");
  if (!(p.needTagIds as unknown[] | undefined)?.length && !p.needSummary) miss.push("主要需求");
  return miss;
}

export function profileCompleteness(c: Customer): { score: number; missing: string[] } {
  const checks: [string, boolean][] = [
    ["聯繫方式", !!(c.phone || c.email || c.line)],
    ["來源", !!c.source],
    ["年齡或生日", !!(c.birthday || c.ageKnown)],
    ["職業", !!(c.occupation || c.company)],
    ["家庭狀況", !!(c.family || c.children)],
    ["主要需求", c.needTagIds.length > 0 || !!c.needSummary],
    ["預算", c.budgetMax != null || c.budgetMin != null],
    ["分級確認", c.gradeStatus === undefined || c.gradeStatus === "confirmed"],
  ];
  return { score: Math.round((checks.filter(([, ok]) => ok).length / checks.length) * 100), missing: checks.filter(([, ok]) => !ok).map(([n]) => n) };
}

// ---------------- 查詢 ----------------

export function answerQuery(kind: NonNullable<ParseResult["query"]>, data: VoiceData, now: string): NonNullable<Draft["answer"]> {
  const tasks = deriveTasks({ customers: data.customers, opportunities: data.opportunities, cases: data.cases, appointments: data.appointments.filter((a) => !a.cancelled), customTasks: data.customTasks, states: data.states, settings: data.settings }, now, 7);
  const name = (id?: string) => data.customers.find((c) => c.id === id)?.name ?? "";
  if (kind === "overdueA" || kind === "contactToday") {
    const list = data.customers.filter((c) => !c.deletedAt && marketingContactAllowed(c) && (kind === "contactToday" || c.grade === "A") && ["今日應聯繫", "已逾期"].includes(contactStatus(c, data.settings.remindDays, now)));
    const title = kind === "overdueA" ? `今天需要聯繫的 A 級客戶：${list.length} 位` : `今天要聯繫的客戶：${list.length} 位`;
    return { title, lines: list.map((c) => ({ text: `${c.name}（${GRADE_LABEL[c.grade]}・應聯繫日 ${c.nextContactDate}${c.nextContactDate < now ? "，已逾期" : ""}）`, href: `#/customers/${c.id}` })), speech: list.length ? `${title}，${list.slice(0, 5).map((c) => c.name).join("、")}` : "目前沒有需要聯繫的客戶" };
  }
  if (kind === "service") {
    const list = data.cases.filter((c) => !c.deletedAt && !["已完成", "已取消"].includes(c.status));
    return { title: `還沒處理完的服務：${list.length} 件`, lines: list.map((c) => ({ text: `${c.priority} ${c.title}・${name(c.customerId)}・${c.status}`, href: `#/service/${c.id}` })), speech: list.length ? `還有 ${list.length} 件服務沒處理完` : "服務案件都處理完了" };
  }
  if (kind === "weekAppointments") {
    const end = addDays(now, 6);
    const list = data.appointments.filter((a) => !a.deletedAt && !a.cancelled && a.date >= now && a.date <= end).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
    return { title: `這週的約訪：${list.length} 個`, lines: list.map((a) => ({ text: `${dateLabel(a.date)} ${a.time ?? "全天"} ${a.title}`, href: "#/calendar" })), speech: list.length ? `這週有 ${list.length} 個約訪` : "這週沒有約訪" };
  }
  const today = sortTasks(filterTasks(tasks, "today", now));
  return { title: `今天的工作：${today.length} 項`, lines: today.slice(0, 20).map((t) => ({ text: `${t.bucketLabel}｜${t.title}${t.detail ? `・${t.detail}` : ""}`, href: t.href })), speech: today.length ? `今天有 ${today.length} 項工作，最優先的是${today[0].title}` : "今天沒有待辦工作" };
}

