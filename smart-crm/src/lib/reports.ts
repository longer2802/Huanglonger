// 報表計算：每個指標都寫明公式（見 FORMULAS），金額只加總「交易」表，一個機會最多一筆交易，
// 成交見證與轉介不會重複計算營收；不同幣別分開加總，不做換算。
import { marketingContactAllowed } from "./contact";
import { addDays, addMonths, diffDays, endOfMonth, isoToDate, startOfMonth, startOfQuarter, startOfWeek, startOfYear, today } from "./dates";
import type { ContactLog, Currency, Customer, DateStr, Grade, ID, Referral, SalesOpportunity, SalesStageHistory, ServiceCase, Transaction } from "./types";

export type Period = "day" | "week" | "month" | "quarter" | "year" | "custom";

export function periodRange(p: Period, on: DateStr = today(), custom?: { from: DateStr; to: DateStr }): { from: DateStr; to: DateStr } {
  switch (p) {
    case "day":
      return { from: on, to: on };
    case "week":
      return { from: startOfWeek(on), to: addDays(startOfWeek(on), 6) };
    case "month":
      return { from: startOfMonth(on), to: endOfMonth(on) };
    case "quarter": {
      const f = startOfQuarter(on);
      return { from: f, to: endOfMonth(addMonths(f, 2)) };
    }
    case "year":
      return { from: startOfYear(on), to: on.slice(0, 4) + "-12-31" };
    default:
      return custom && custom.from <= custom.to ? custom : { from: on, to: on };
  }
}

export interface ReportData {
  customers: Customer[];
  contactLogs: ContactLog[];
  opportunities: SalesOpportunity[];
  stageHistory: SalesStageHistory[];
  transactions: Transaction[];
  cases: ServiceCase[];
  referrals: Referral[];
}

export const FORMULAS: Record<string, string> = {
  新增客戶: "建立日期在期間內的客戶數（不含已刪除）",
  有效聯繫: "期間內被確認為「有效」的聯繫紀錄筆數",
  定聯完成率: "期間內完成有效聯繫的應聯繫客戶 ÷（該數量 ＋ 目前已到期或逾期、期間內尚未有效聯繫的客戶）；只計同意行銷且未暫停的客戶",
  成交件數: "交易日期在期間內的交易筆數（一個銷售機會最多一筆交易）",
  成交金額: "期間內交易金額加總，依幣別分開，不做匯率換算",
  成交率: "期間內轉為「已成交」的機會 ÷（期間內轉為已成交 ＋ 轉為未成交的機會）",
  銷售漏斗: "期間內建立的機會，依階段歷程取「曾經到達的最高階段」，計算到達各階段的機會數",
  平均處理天數: "期間內完成的服務案件，完成日 − 建立日 的平均",
  轉介成交金額: "被介紹人（已建檔）在期間內的交易金額，依幣別加總；與一般成交是同一筆交易，不另外加總到營收",
};

const inP = (d: string | undefined | null, r: { from: DateStr; to: DateStr }) => !!d && d >= r.from && d <= r.to;

function sumByCurrency(txs: Transaction[]) {
  const m = new Map<Currency, { count: number; amount: number }>();
  for (const t of txs) {
    const x = m.get(t.currency) ?? { count: 0, amount: 0 };
    x.count++;
    x.amount += t.amount;
    m.set(t.currency, x);
  }
  return [...m.entries()].map(([currency, v]) => ({ currency, ...v }));
}

export function customerReport(d: ReportData, r: { from: DateStr; to: DateStr }, on: DateStr = today()) {
  const live = d.customers.filter((c) => !c.deletedAt);
  const byGrade: Record<Grade, number> = { A: 0, B: 0, C: 0, D: 0 };
  live.forEach((c) => byGrade[c.grade]++);
  const logs = d.contactLogs.filter((l) => !l.deletedAt && inP(isoToDate(l.at), r));
  const eff = logs.filter((l) => l.effective);
  const marketable = live.filter(marketingContactAllowed);
  const effIds = new Set(eff.map((l) => l.customerId));
  const done = marketable.filter((c) => effIds.has(c.id));
  const cut = r.to < on ? r.to : on;
  const pending = marketable.filter((c) => !effIds.has(c.id) && c.nextContactDate <= cut);
  const denom = done.length + pending.length;
  return {
    total: live.length,
    newCount: live.filter((c) => inP(isoToDate(c.createdAt), r)).length,
    byGrade,
    contactCount: logs.length,
    effectiveCount: eff.length,
    completionDone: done.length,
    completionPending: pending.length,
    completionRate: denom ? done.length / denom : null,
    refusedMarketing: live.filter((c) => c.doNotContact || !c.marketingConsent).length,
  };
}

/** 每個機會在期間內最後一次狀態變化 */
function statusChangesIn(h: SalesStageHistory[], r: { from: DateStr; to: DateStr }) {
  const last = new Map<ID, SalesStageHistory>();
  for (const x of h) {
    if (x.deletedAt || !inP(isoToDate(x.at), r) || !x.statusTo || x.statusTo === x.statusFrom) continue;
    const cur = last.get(x.opportunityId);
    if (!cur || cur.at < x.at) last.set(x.opportunityId, x);
  }
  return [...last.values()];
}

export function maxStageReached(o: SalesOpportunity, h: SalesStageHistory[]) {
  let m = o.stage;
  for (const x of h) if (x.opportunityId === o.id && !x.deletedAt) m = Math.max(m, x.to, x.from ?? 0);
  return m;
}

export function salesReport(d: ReportData, r: { from: DateStr; to: DateStr }, stageNames: string[]) {
  const opps = d.opportunities.filter((o) => !o.deletedAt);
  const oppIds = new Set(opps.map((o) => o.id));
  const txs = d.transactions.filter((t) => !t.deletedAt && oppIds.has(t.opportunityId) && inP(t.date, r));
  const changes = statusChangesIn(d.stageHistory.filter((x) => oppIds.has(x.opportunityId)), r);
  const won = changes.filter((x) => x.statusTo === "已成交").length;
  const lost = changes.filter((x) => x.statusTo === "未成交").length;
  const cohort = opps.filter((o) => inP(isoToDate(o.createdAt), r));
  const funnel = stageNames.map((name, i) => ({
    stage: i + 1,
    name,
    count: cohort.filter((o) => maxStageReached(o, d.stageHistory) >= i + 1).length,
  }));
  const active = opps.filter((o) => o.status === "進行中");
  const pipeline = stageNames.map((name, i) => ({ stage: i + 1, name, count: active.filter((o) => o.stage === i + 1).length }));
  const revenue = sumByCurrency(txs);
  return {
    newCount: cohort.length,
    dealCount: txs.length,
    revenue,
    avgDeal: revenue.map((x) => ({ currency: x.currency, avg: x.count ? x.amount / x.count : 0 })),
    winRate: won + lost ? won / (won + lost) : null,
    won,
    lost,
    funnel,
    pipeline,
    activeCount: active.length,
  };
}

export function serviceReport(d: ReportData, r: { from: DateStr; to: DateStr }, on: DateStr = today()) {
  const cs = d.cases.filter((c) => !c.deletedAt);
  const done = cs.filter((c) => c.status === "已完成" && inP(c.completedAt, r));
  const days = done.map((c) => Math.max(0, diffDays(c.openedAt, c.completedAt!)));
  const sat = done.map((c) => c.satisfaction).filter((x): x is number => x != null);
  const open = cs.filter((c) => c.status !== "已完成" && c.status !== "已取消");
  return {
    newCount: cs.filter((c) => inP(c.openedAt, r)).length,
    doneCount: done.length,
    avgDays: days.length ? days.reduce((a, b) => a + b, 0) / days.length : null,
    avgSatisfaction: sat.length ? sat.reduce((a, b) => a + b, 0) / sat.length : null,
    openCount: open.length,
    overdueOpen: open.filter((c) => c.dueDate && c.dueDate < on).length,
    byPriority: (["P1", "P2", "P3", "P4"] as const).map((p) => ({ priority: p, count: open.filter((c) => c.priority === p).length })),
  };
}

export function referralReport(d: ReportData, r: { from: DateStr; to: DateStr }) {
  const refs = d.referrals.filter((x) => !x.deletedAt);
  const inPeriod = refs.filter((x) => inP(isoToDate(x.createdAt), r));
  const referred = new Set(refs.map((x) => x.referredCustomerId).filter(Boolean) as ID[]);
  const txs = d.transactions.filter((t) => !t.deletedAt && referred.has(t.customerId) && inP(t.date, r));
  const rank = new Map<ID, number>();
  for (const x of inPeriod) rank.set(x.referrerId, (rank.get(x.referrerId) ?? 0) + 1);
  const names = new Map(d.customers.map((c) => [c.id, c.name]));
  return {
    newCount: inPeriod.length,
    consentRate: inPeriod.length ? inPeriod.filter((x) => x.consent).length / inPeriod.length : null,
    wonCount: refs.filter((x) => x.status === "已成交").length,
    revenue: sumByCurrency(txs),
    topReferrers: [...rank.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ id, name: names.get(id) ?? "?", count: n })),
  };
}

/** 本月成交（首頁用） */
export function monthDeals(transactions: Transaction[], on: DateStr = today()) {
  return sumByCurrency(transactions.filter((t) => !t.deletedAt && inP(t.date, { from: startOfMonth(on), to: endOfMonth(on) })));
}
