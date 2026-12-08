// ActionExecutor：使用者確認後才執行草稿。
// - 同一份草稿只會執行一次（voiceOps 以 draftId 記錄；重複點擊、重新整理後再送都不會重複建立）。
// - 執行前後比對資料快照，記下「新增了哪些、修改前是什麼」；任何一步失敗就整批復原。
// - 最近一次語音操作可以撤銷；撤銷也會寫入操作紀錄（稽核）。
import { addMonths, daysInMonth, isoToDate, make, nowIso, parts, today } from "../lib/dates";
import { audit, get, list, save, softDelete } from "../lib/db";
import {
  createTag,
  recomputeCustomerContact,
  saveAppointment,
  saveContactLog,
  saveCustomer,
  saveCustomTask,
  saveOpportunity,
  saveReferral,
  saveServiceCase,
  blankCustomer,
} from "../lib/store";
import type { Collection, Customer, Grade, ID, Meta, ProfileChange, TagGroup, VoiceOp } from "../lib/types";
import { nameCheckNeeded, type Draft, type DraftAction } from "./draft";

/** 會被語音操作影響、需要能復原的資料表 */
const TRACKED: Collection[] = [
  "customers",
  "customerGradeHistory",
  "contactLogs",
  "appointments",
  "tasks",
  "taskStates",
  "serviceCases",
  "serviceLogs",
  "salesOpportunities",
  "salesStageHistory",
  "transactions",
  "referrals",
  "tags",
];

type Snap = Map<Collection, Map<ID, Meta>>;

async function snapshot(): Promise<Snap> {
  const m: Snap = new Map();
  for (const c of TRACKED) m.set(c, new Map((await list(c, { includeDeleted: true })).map((r) => [r.id, r as Meta])));
  return m;
}

function diff(before: Snap, after: Snap) {
  const created: VoiceOp["created"] = [];
  const updated: VoiceOp["updated"] = [];
  for (const c of TRACKED) {
    const b = before.get(c)!;
    for (const [id, r] of after.get(c)!) {
      const old = b.get(id);
      if (!old) created.push({ collection: c, id });
      else if (old.version !== r.version) updated.push({ collection: c, id, before: old });
    }
  }
  return { created, updated };
}

const running = new Set<string>();

export interface ExecResult {
  already: boolean;
  summary: string[];
  customerId?: ID;
  opId?: ID;
}

export async function findOp(draftId: string) {
  return (await list("voiceOps", { includeDeleted: true })).find((o) => o.draftId === draftId);
}

export async function executeDraft(draft: Draft): Promise<ExecResult> {
  const done = await findOp(draft.id);
  if (done && done.status === "done") return { already: true, summary: done.summary, opId: done.id };
  if (running.has(draft.id)) return { already: true, summary: ["這份草稿正在儲存中"] };
  const enabled = draft.actions.filter((a) => a.enabled);
  if (!enabled.length) throw new Error("沒有要儲存的項目");
  const needCust = enabled.some((a) => a.type !== "createCustomer" && JSON.stringify(a.data).includes('"$new"')) || enabled.some((a) => a.data.customerId === "");
  if (draft.target.kind === "ambiguous") throw new Error("請先選擇是哪一位客戶");
  if (nameCheckNeeded(draft)) throw new Error("請先確認客戶姓名（同音字容易聽錯）");
  if (needCust && draft.target.kind === "none") throw new Error("請先說明是哪一位客戶");
  if (draft.target.kind === "new" && !enabled.some((a) => a.type === "createCustomer") && enabled.some((a) => JSON.stringify(a.data).includes('"$new"')))
    throw new Error("這些項目需要先新增客戶，請勾選「新增客戶」");

  running.add(draft.id);
  const before = await snapshot();
  const summary: string[] = [];
  let customerId: ID | undefined = draft.target.kind === "existing" ? draft.target.id : undefined;
  try {
    const tagIds = new Map<string, ID>();
    const resolveTag = async (ref: string) => {
      if (!ref.startsWith("$tag:")) return ref;
      if (tagIds.has(ref)) return tagIds.get(ref)!;
      const [, group, name] = ref.split(":");
      const t = await createTag(name, group as TagGroup);
      tagIds.set(ref, t.id);
      return t.id;
    };
    const ids = async (refs: unknown) => Promise.all(((refs as string[]) ?? []).map(resolveTag));
    const sub = (v: unknown) => (v === "$new" ? customerId ?? "" : (v as string));
    const order = (a: DraftAction) => ["createCustomer", "updateCustomer", "conflict", "setGrade", "logContact", "createService", "updateService", "createAppointment", "createTask", "completeTask", "rescheduleTask", "cancelAppointment", "recordDeal", "createOpportunity", "advanceStage", "recordReferral"].indexOf(a.type);

    for (const a of [...enabled].sort((x, y) => order(x) - order(y))) {
      const d = a.data as Record<string, unknown>;
      switch (a.type) {
        case "createCustomer": {
          const p = d.profile as Record<string, unknown>;
          const g = enabled.find((x) => x.type === "setGrade")?.data as { grade: Grade | null; status: Customer["gradeStatus"]; reason: string } | undefined;
          const input = {
            ...blankCustomer(),
            name: d.name as string,
            ...p,
            ageKnownOn: p.ageKnown ? today() : "",
            budgetCurrency: "TWD" as const,
            segmentTagIds: await ids(d.segmentTagIds),
            needTagIds: await ids(d.needTagIds),
            primaryNeedTagIds: await ids(d.primaryNeedTagIds),
            referrerId: (d.referrerId as string) || "",
            source: (p.source as string) || (d.referrerName ? `${d.referrerName}介紹` : ""),
            grade: g?.grade ?? "B",
            gradeStatus: g ? (g.grade ? g.status : "pending") : "pending",
            gradeReason: g?.reason ?? "",
            profileHistory: [{ field: "建立", from: null, to: d.name, source: "voice", at: nowIso(), confirmed: true }] as ProfileChange[],
          };
          const c = await saveCustomer(input as never, `語音建立：${g?.reason ?? "待分級"}`);
          customerId = c.id;
          summary.push(`已新增客戶 ${c.name}（${c.code}）`);
          break;
        }
        case "updateCustomer": {
          const c = await get("customers", customerId!);
          if (!c) throw new Error("找不到客戶");
          const fill = d.fill as Record<string, unknown>;
          const hist: ProfileChange[] = Object.entries(fill).map(([field, to]) => ({ field, from: (c as unknown as Record<string, unknown>)[field] ?? null, to, source: "voice", at: nowIso(), confirmed: true }));
          const next: Customer = {
            ...c,
            ...fill,
            ageKnownOn: fill.ageKnown ? today() : c.ageKnownOn,
            segmentTagIds: [...new Set([...c.segmentTagIds, ...(await ids(d.addSegmentTagIds))])],
            needTagIds: [...new Set([...c.needTagIds, ...(await ids(d.addNeedTagIds))])].filter((x) => !(d.removeNeedTagIds as string[]).includes(x)),
            primaryNeedTagIds: c.primaryNeedTagIds.filter((x) => !(d.removeNeedTagIds as string[]).includes(x)),
            profileHistory: [...(c.profileHistory ?? []), ...hist],
          };
          if (!next.primaryNeedTagIds.length && next.needTagIds.length) next.primaryNeedTagIds = [next.needTagIds[0]];
          if (d.optOut) {
            next.marketingConsent = false;
            next.profileHistory!.push({ field: "marketingConsent", from: c.marketingConsent, to: false, source: "voice", at: nowIso(), confirmed: true, note: "客戶拒絕行銷聯繫" });
          }
          await saveCustomer(next, "語音補充資料");
          summary.push(`已更新 ${c.name} 的資料${d.optOut ? "（停止行銷定聯）" : ""}`);
          break;
        }
        case "conflict": {
          const c = await get("customers", customerId!);
          if (!c) throw new Error("找不到客戶");
          const field = d.field as string;
          const patch: Record<string, unknown> = { [field]: d.to };
          if (field === "budgetMax" && d.budgetPeriod) patch.budgetPeriod = d.budgetPeriod;
          if (field === "ageKnown") patch.ageKnownOn = today();
          await saveCustomer({ ...c, ...patch, profileHistory: [...(c.profileHistory ?? []), { field, from: d.from, to: d.to, source: "voice", at: nowIso(), confirmed: true, note: "使用者確認更新" }] }, "語音更新（已確認）");
          summary.push(`已更新 ${c.name} 的${a.title.split("：")[1] ?? field}`);
          break;
        }
        case "setGrade": {
          if (enabled.some((x) => x.type === "createCustomer")) break; // 已在建立時套用
          const c = await get("customers", customerId!);
          if (!c) throw new Error("找不到客戶");
          const g = d.grade as Grade | null;
          await saveCustomer({ ...c, grade: g ?? c.grade, gradeStatus: g ? (d.status === "pending" ? "pending" : "confirmed") : "pending", gradeReason: d.reason as string }, g ? `語音調整等級：${d.reason}` : "改為待分級");
          summary.push(g ? `${c.name} 分級：${g} 級` : `${c.name} 改為待分級`);
          break;
        }
        case "logContact": {
          const cid = sub(d.customerId);
          const at = isoToDate(nowIso()) === d.date ? nowIso() : `${d.date}T04:00:00.000Z`;
          await saveContactLog({
            customerId: cid,
            at,
            stage: (d.stage as number) ?? null,
            activityStages: d.activityStages as number[],
            channel: d.channel as string,
            result: d.result as never,
            effective: !!d.effective,
            content: d.content as string,
            reaction: d.reaction as string,
            needs: d.needs as string,
            concerns: d.concerns as string,
            nextAction: d.nextAction as string,
            nextDate: (d.nextDate as string) || "",
            attachmentIds: [],
            source: "voice",
          });
          summary.push(`已新增定聯紀錄（${d.result}${d.effective ? "，有效聯繫" : "，不重置定聯日"}）`);
          break;
        }
        case "createService": {
          const s = await saveServiceCase({
            customerId: sub(d.customerId),
            title: d.title as string,
            category: d.category as string,
            description: d.description as string,
            stage: d.stage as number,
            priority: d.priority as never,
            status: "待處理",
            openedAt: today(),
            dueDate: (d.dueDate as string) || "",
            gifts: [],
            attachmentIds: [],
          }, "語音建立");
          summary.push(`已新增服務案件 ${s.code} ${s.title}（${s.priority}）`);
          break;
        }
        case "updateService": {
          const s = await get("serviceCases", d.caseId as ID);
          if (!s) throw new Error("找不到服務案件");
          await saveServiceCase({ ...s, status: "已完成", completedAt: today() }, "語音：處理完成");
          summary.push(`服務案件 ${s.code} 已完成`);
          break;
        }
        case "createAppointment": {
          await saveAppointment({ title: d.title as string, customerId: sub(d.customerId), date: d.date as string, time: (d.time as string) || "", timeTbd: !!d.timeTbd });
          summary.push(`已建立行程：${d.date} ${d.time || "（時間待確認）"} ${d.title}`);
          break;
        }
        case "createTask": {
          await saveCustomTask({
            title: d.title as string,
            customerId: sub(d.customerId),
            category: "自訂待辦",
            dueDate: d.dueDate as string,
            ...(d.dueTime ? { dueTime: d.dueTime as string } : {}),
            done: false,
            unscheduled: !!d.unscheduled,
            windowStart: (d.windowStart as string) || "",
            kind: d.kind as never,
            repeatMonthlyDay: (d.repeatMonthlyDay as number) ?? null,
          });
          summary.push(`已新增待辦：${d.title}${d.unscheduled ? "（待安排）" : `（${d.dueDate}）`}`);
          break;
        }
        case "completeTask": {
          const t = await get("tasks", d.taskId as ID);
          if (!t) throw new Error("找不到待辦");
          await completeCustomTask(t.id);
          summary.push(`已完成待辦：${t.title}`);
          break;
        }
        case "rescheduleTask": {
          const ref = d.ref as string;
          if (ref.startsWith("t:")) {
            const t = await get("tasks", ref.slice(2));
            if (!t) throw new Error("找不到待辦");
            await saveCustomTask({ ...t, dueDate: d.date as string, unscheduled: false });
            summary.push(`「${t.title}」改到 ${d.date}`);
          } else {
            const ap = await get("appointments", ref.slice(2));
            if (!ap) throw new Error("找不到行程");
            await saveAppointment({ ...ap, date: d.date as string, time: (d.time as string) || ap.time });
            summary.push(`行程「${ap.title}」改到 ${d.date}`);
          }
          break;
        }
        case "cancelAppointment": {
          const ap = await get("appointments", d.appointmentId as ID);
          if (!ap) throw new Error("找不到行程");
          await saveAppointment({ ...ap, cancelled: true });
          summary.push(`已取消行程：${ap.title}`);
          break;
        }
        case "recordDeal": {
          const amount = (d.amount as number | null) ?? null;
          if (d.opportunityId) {
            const o = await get("salesOpportunities", d.opportunityId as ID);
            if (!o) throw new Error("找不到銷售機會");
            await saveOpportunity({ ...o, status: "已成交", stage: Math.max(o.stage, 6), amount: amount ?? o.amount }, "語音確認成交");
          } else {
            await saveOpportunity({ name: d.name as string, customerId: sub(d.customerId), stage: 6, status: "已成交", amount, currency: "TWD" }, "語音確認成交");
          }
          summary.push(`已記錄成交${amount ? ` ${amount.toLocaleString()} 元` : ""}`);
          break;
        }
        case "createOpportunity": {
          await saveOpportunity({ name: d.name as string, customerId: sub(d.customerId), productId: (d.productId as string) ?? "", stage: (d.stage as number) || 1, status: "進行中", currency: "TWD" });
          summary.push(`已建立銷售機會：${d.name}`);
          break;
        }
        case "advanceStage": {
          const o = await get("salesOpportunities", d.opportunityId as ID);
          if (!o) throw new Error("找不到銷售機會");
          await saveOpportunity({ ...o, stage: d.stage as number }, `語音：階段 ${o.stage} → ${d.stage}`);
          summary.push(`銷售階段推進到 ${d.stage}`);
          break;
        }
        case "recordReferral": {
          await saveReferral({ referrerId: sub(d.referrerId), referredName: d.referredName as string, status: "尚未取得聯繫同意", consent: false });
          summary.push(`已記錄轉介紹：${d.referredName}`);
          break;
        }
      }
    }
    const after = await snapshot();
    const ch = diff(before, after);
    const op = await save("voiceOps", { draftId: draft.id, transcript: draft.transcripts.join("\n"), status: "done", summary, created: ch.created, updated: ch.updated } as never, "語音操作");
    await audit("voice", "voiceOps", op.id, summary.join("；"));
    return { already: false, summary, customerId, opId: op.id };
  } catch (e) {
    // 整批復原
    try {
      const after = await snapshot();
      await revert(diff(before, after));
    } catch {
      /* 復原失敗時保留錯誤訊息給使用者 */
    }
    await save("voiceOps", { draftId: draft.id, transcript: draft.transcripts.join("\n"), status: "failed", summary: [], created: [], updated: [], error: String((e as Error)?.message ?? e) } as never, "silent");
    throw e;
  } finally {
    running.delete(draft.id);
  }
}

async function revert(ch: { created: VoiceOp["created"]; updated: VoiceOp["updated"] }) {
  const touchedCustomers = new Set<ID>();
  for (const u of [...ch.updated].reverse()) {
    await save(u.collection, u.before as never, "silent");
    if (u.collection === "customers") touchedCustomers.add(u.id);
  }
  for (const c of [...ch.created].reverse()) {
    const r = (await get(c.collection, c.id)) as (Meta & { customerId?: ID }) | undefined;
    if (!r || r.deletedAt) continue;
    await softDelete(c.collection, c.id, "撤銷語音操作");
    if (c.collection === "contactLogs" && r.customerId) touchedCustomers.add(r.customerId);
  }
  for (const id of touchedCustomers) await recomputeCustomerContact(id);
}

/** 撤銷最近一次語音操作 */
export async function undoLastVoiceOp(): Promise<VoiceOp | null> {
  const ops = (await list("voiceOps")).filter((o) => o.status === "done").sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const op = ops[0];
  if (!op) return null;
  await revert(op);
  await save("voiceOps", { ...op, status: "undone" }, "撤銷語音操作");
  await audit("voice-undo", "voiceOps", op.id, op.summary.join("；"));
  return op;
}

/** 完成自訂待辦；每月固定日的待辦會自動產生下個月的一筆 */
export async function completeCustomTask(id: ID) {
  const t = await get("tasks", id);
  if (!t) throw new Error("找不到待辦");
  await saveCustomTask({ ...t, done: true, doneAt: nowIso() });
  if (t.repeatMonthlyDay) {
    const [y, m] = parts(t.dueDate);
    const next = addMonths(make(y, m, 1), 1);
    const [ny, nm] = parts(next);
    const due = make(ny, nm, Math.min(t.repeatMonthlyDay, daysInMonth(ny, nm)));
    const exists = (await list("tasks")).some((x) => x.title === t.title && x.dueDate === due && !x.done);
    if (!exists) await saveCustomTask({ ...t, id: undefined, done: false, doneAt: "", dueDate: due } as never);
  }
}

