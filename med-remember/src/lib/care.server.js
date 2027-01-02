// 藥記得後端核心：授權檢查、排程展開、分段推播、家人通知、庫存與回診提醒
import { secrets } from "base44:runtime";
import { getRequest } from "@tanstack/react-start/server";
import { sendWebPush } from "@/lib/webpush.server";
import { occurrences, stagePlan } from "@/lib/schedule";
import { addDays, taipeiParts, todayTaipei } from "@/lib/time";

const MIN = 60000;
export const secret = (name) => secrets.get(name);
export const origin = () => {
  const o = getRequest()?.headers.get("origin") || "";
  return /^https:\/\/[a-z0-9.-]+$/i.test(o) ? o : "";
};
/** 行事曆匯出連結的簽章（HMAC-SHA256，金鑰只在後端） */
export async function calSig(uid, exp) {
  const k = secrets.get("CRON_KEY");
  if (!k) return "";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`cal:${k}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`cal|${uid}|${exp}`)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export const nowIso = () => new Date().toISOString();
const iso = (ms) => new Date(ms).toISOString();

export async function rows(entity, query = {}, opts = {}) {
  const r = await entity.filter(query, { limit: 500, ...opts });
  return Array.isArray(r) ? r : r?.items || [];
}
export async function first(entity, query, opts = {}) {
  return (await rows(entity, query, { limit: 1, ...opts }))[0] || null;
}
const modified = (r) => {
  const n = r?.modified_count ?? r?.modifiedCount ?? r?.updated_count ?? r?.updated ?? r?.count ?? r?.matched_count;
  return typeof n === "number" ? n > 0 : true;
};

export function vapid(subject) {
  const publicKey = secrets.get("VAPID_PUBLIC_KEY");
  const privateJwk = secrets.get("VAPID_PRIVATE_JWK");
  if (!publicKey || !privateJwk) return null;
  return { publicKey, privateJwk, subject: subject || "https://base44.app" };
}

export async function audit(db, { subject, actor, action, targetType, targetId, detail }) {
  await db.entities.AuditLog.create({
    subject_owner_id: subject, actor_id: actor?.id || "system", actor_name: actor?.name || "系統",
    action, target_type: targetType || "", target_id: targetId || "", detail: String(detail || "").slice(0, 2000), at: nowIso(),
  });
}

/** 確認 user 是否可操作 subjectId 的資料。perm：view / confirm / manage / record */
export async function authorize(db, user, subjectId, perm = "view") {
  const me = { id: user.id, name: user.full_name || user.email?.split("@")[0] || "使用者" };
  const profile = await first(db.entities.UserProfile, { created_by_id: user.id });
  if (profile?.display_name) me.name = profile.display_name;
  if (!subjectId || subjectId === user.id) return { ownerId: user.id, actor: me, self: true };
  const m = await first(db.entities.FamilyMember, { recipient_id: subjectId, user_id: user.id, status: "active" });
  const flag = { view: "can_view", confirm: "can_confirm", manage: "can_manage", record: "can_record" }[perm];
  if (!m || !m[flag]) throw Object.assign(new Error("沒有取得本人授權，無法查看或修改"), { status: 403 });
  return { ownerId: subjectId, actor: { ...me, name: `${me.name}（${m.relation || "家人"}）` }, self: false, member: m };
}

export async function getSettings(db, ownerId) {
  return (await first(db.entities.NotificationSettings, { owner_id: ownerId })) || { stage_offsets: [0, 10, 20], family_after_min: 30, snooze_min: 10, hide_details_on_lock: true, require_interaction: true, family_alerts: true, inventory_alerts: true, appointment_alerts: true };
}
async function profileOf(db, ownerId) {
  return first(db.entities.UserProfile, { created_by_id: ownerId });
}

/* ---------------- 排程展開（冪等） ---------------- */
async function canonicalEvent(db, key) {
  const list = await rows(db.entities.MedicationEvent, { event_key: key }, { sort: "created_date", limit: 10 });
  for (const dup of list.slice(1)) {
    const items = await rows(db.entities.MedicationEventItem, { event_id: dup.id });
    for (const it of items) await db.entities.MedicationEventItem.update(it.id, { event_id: list[0].id });
    await db.entities.MedicationEvent.delete(dup.id);
  }
  return list[0] || null;
}

export async function recount(db, ev) {
  const items = (await rows(db.entities.MedicationEventItem, { event_id: ev.id })).filter((i) => i.status !== "cancelled");
  const done = items.filter((i) => i.status === "taken" || i.status === "skipped").length;
  const patch = { item_count: items.length, done_count: done };
  if (!items.length) Object.assign(patch, { status: "cancelled", next_notify_at: null });
  else if (done === items.length && ev.status !== "confirmed") Object.assign(patch, { status: "confirmed", next_notify_at: null, confirmed_at: ev.confirmed_at || nowIso() });
  else if (ev.status === "cancelled") Object.assign(patch, { status: "upcoming" });
  await db.entities.MedicationEvent.update(ev.id, patch);
  return { ...ev, ...patch, items };
}

export async function materialize(db, ownerId, days = 3) {
  const settings = await getSettings(db, ownerId);
  const plan = stagePlan(settings);
  const today = todayTaipei();
  const target = addDays(today, days - 1);
  const schedules = await rows(db.entities.MedicationSchedule, { owner_id: ownerId, status: "active", enabled: true });
  const meds = new Map((await rows(db.entities.Medication, { owner_id: ownerId, status: "active" })).map((m) => [m.id, m]));
  const profile = await profileOf(db, ownerId);
  let created = 0;
  for (const s of schedules) {
    if (s.materialized_until && s.materialized_until >= target) continue;
    const med = meds.get(s.medication_id);
    if (!med || med.prn || !med.confirmed) continue;
    const since = Date.parse(s.activated_at || 0) - MIN;
    for (const o of occurrences(s, today, days)) {
      if (Date.parse(o.at) < since) continue;
      const key = `${ownerId}:${o.date}:${o.time}`;
      let ev = await canonicalEvent(db, key);
      if (!ev) {
        ev = await db.entities.MedicationEvent.create({
          owner_id: ownerId, event_key: key, date: o.date, time: o.time, label: slotLabel(o.time, profile), scheduled_at: o.at,
          status: "upcoming", reminder_stage: 0, next_notify_at: iso(Date.parse(o.at) + plan.stages[0] * MIN), expires_at: iso(Date.parse(o.at) + 12 * 60 * MIN),
        });
        ev = (await canonicalEvent(db, key)) || ev;
        created++;
      }
      const itemKey = `${key}:${s.id}`;
      const existing = await first(db.entities.MedicationEventItem, { item_key: itemKey });
      const dose = `${s.dose_amount ?? med.dose_amount ?? ""} ${med.dose_unit || ""}`.trim();
      if (!existing) {
        await db.entities.MedicationEventItem.create({ owner_id: ownerId, event_id: ev.id, item_key: itemKey, medication_id: med.id, schedule_id: s.id, med_name: med.name, dose_text: dose, status: "pending" });
      } else if (existing.status === "cancelled" && Date.parse(o.at) > Date.now()) {
        await db.entities.MedicationEventItem.update(existing.id, { status: "pending", med_name: med.name, dose_text: dose });
      }
      await recount(db, ev);
    }
    await db.entities.MedicationSchedule.update(s.id, { materialized_until: target });
  }
  return { created };
}

export function slotLabel(time, p) {
  const m = (t) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
  const x = m(time);
  const near = (t, label) => (t && Math.abs(m(t) - x) <= 90 ? label : null);
  if (p?.sleep_time && x >= m(p.sleep_time) - 60) return "睡前";
  return near(p?.breakfast_time, x < m(p.breakfast_time) ? "早餐前" : "早餐後") || near(p?.lunch_time, x < m(p.lunch_time) ? "午餐前" : "午餐後") || near(p?.dinner_time, x < m(p.dinner_time) ? "晚餐前" : "晚餐後") || "指定時間";
}

/** 排程修改、暫停或結束時：取消未來尚未確認的項目，再重新展開 */
export async function rescheduleFuture(db, ownerId, scheduleId) {
  const items = await rows(db.entities.MedicationEventItem, { schedule_id: scheduleId, status: "pending" });
  const touched = new Set();
  for (const it of items) {
    const ev = await db.entities.MedicationEvent.get(it.event_id).catch(() => null);
    if (!ev || Date.parse(ev.scheduled_at) <= Date.now()) continue;
    await db.entities.MedicationEventItem.update(it.id, { status: "cancelled" });
    touched.add(ev.id);
  }
  for (const id of touched) await recount(db, await db.entities.MedicationEvent.get(id));
  await db.entities.MedicationSchedule.update(scheduleId, { materialized_until: null });
  await materialize(db, ownerId);
}

/* ---------------- 推播 ---------------- */
export async function pushToUser(db, ownerId, payload, { kind, eventId, stage, dedupeKey, subscriptionId, subject, retry = true } = {}) {
  const keys = vapid(subject);
  const subs = subscriptionId
    ? [await db.entities.PushSubscription.get(subscriptionId).catch(() => null)].filter((s) => s && s.status === "active")
    : await rows(db.entities.PushSubscription, { owner_id: ownerId, status: "active" });
  const results = [];
  if (!keys) {
    await db.entities.NotificationLog.create({ owner_id: ownerId, kind, event_id: eventId || "", stage, status: "skipped", error: "伺服器尚未設定 VAPID 金鑰", dedupe_key: dedupeKey || "", title: payload.title, at: nowIso() });
    return { sent: 0, total: 0, results, error: "VAPID 未設定" };
  }
  if (!subs.length) {
    await db.entities.NotificationLog.create({ owner_id: ownerId, kind, event_id: eventId || "", stage, status: "skipped", error: "此帳號沒有任何有效推播訂閱", dedupe_key: dedupeKey || "", title: payload.title, at: nowIso() });
  }
  for (const sub of subs) {
    const r = await sendWebPush(sub, payload, keys, { ttl: kind === "test" ? 600 : 3600, topic: payload.tag });
    results.push({ subscription_id: sub.id, device: sub.device_label, ...r });
    await db.entities.NotificationLog.create({
      owner_id: ownerId, kind, event_id: eventId || "", stage, subscription_id: sub.id, channel: "webpush",
      status: r.ok ? "sent" : r.gone ? "gone" : "failed", http_status: r.status, error: r.error || "", dedupe_key: dedupeKey || "", title: payload.title, at: nowIso(),
    });
    if (r.ok) await db.entities.PushSubscription.update(sub.id, { last_success_at: nowIso(), fail_count: 0, last_status: r.status, last_error: "" });
    else if (r.gone) await db.entities.PushSubscription.update(sub.id, { status: "dead", last_status: r.status, last_error: "訂閱已失效（裝置已取消或重新安裝）" });
    else {
      const fails = (sub.fail_count || 0) + 1;
      await db.entities.PushSubscription.update(sub.id, { fail_count: fails, last_status: r.status, last_error: r.error || "", ...(fails >= 8 ? { status: "dead" } : {}) });
      if (retry) {
        await db.entities.NotificationQueue.create({
          owner_id: ownerId, kind: "retry", send_at: iso(Date.now() + 2 * MIN), expires_at: iso(Date.now() + 30 * MIN),
          payload: JSON.stringify({ ...payload, _kind: kind, _eventId: eventId || null, _stage: stage ?? null }), subscription_id: sub.id, dedupe_key: `${dedupeKey || kind}:retry:${sub.id}`, status: "pending", attempts: 1,
        });
      }
    }
  }
  return { sent: results.filter((r) => r.ok).length, total: subs.length, results };
}

function reminderPayload(ev, items, profile, settings, stage) {
  const who = profile?.family_title || profile?.display_name || "";
  const p = taipeiParts();
  const greet = p.hour < 11 ? "早安" : p.hour < 18 ? "午安" : "晚安";
  const pending = items.filter((i) => i.status === "pending");
  const names = settings.hide_details_on_lock === false ? `：${pending.map((i) => i.med_name).join("、")}` : "";
  const first = stage === 0;
  return {
    title: first ? "藥記得｜用藥時間到了" : "藥記得｜請確認用藥狀況",
    body: first
      ? `${who}${greet}，請查看 ${ev.time} 的用藥資訊（共 ${pending.length} 項${names}），並確認是否已經服用。`
      : `${ev.time} 的用藥還有 ${pending.length} 項尚未確認${names}，請打開確認用藥狀況。`,
    url: `/event/${ev.id}?ring=1`, tag: `ev-${ev.id}`, id: ev.id, kind: "reminder", requireInteraction: settings.require_interaction !== false,
  };
}

async function notifyFamily(db, ownerId, { type, eventId, message, url, dedupeKey, subject }) {
  const settings = await getSettings(db, ownerId);
  if (settings.family_alerts === false && type !== "help") return { members: 0 };
  const members = await rows(db.entities.FamilyMember, { recipient_id: ownerId, status: "active", receive_alerts: true });
  const profile = await profileOf(db, ownerId);
  const name = profile?.display_name || "家人";
  if (dedupeKey && (await first(db.entities.CareAlert, { dedupe_key: dedupeKey }))) return { members: members.length, duplicate: true };
  const alert = await db.entities.CareAlert.create({ owner_id: ownerId, owner_name: name, type, event_id: eventId || "", message, recipients: members.map((m) => m.user_id), status: "open", dedupe_key: dedupeKey || "" });
  for (const m of members) {
    await pushToUser(db, m.user_id, { title: `藥記得｜${name}需要關心`, body: message, url: url || `/family?alert=${alert.id}`, tag: `alert-${alert.id}`, id: alert.id, kind: "family", requireInteraction: true }, { kind: "family", eventId, dedupeKey: `${dedupeKey}:${m.user_id}`, subject });
  }
  return { members: members.length, alert };
}
export { notifyFamily };

/** 處理一個到期事件（發送前重新檢查所有條件） */
async function handleDueEvent(db, ev, subject) {
  const now = Date.now();
  if (!["upcoming", "waiting", "partial"].includes(ev.status)) return "skip-status";
  if (ev.expires_at && Date.parse(ev.expires_at) < now) {
    await db.entities.MedicationEvent.update(ev.id, { status: "overdue", next_notify_at: null });
    return "expired";
  }
  const items = await rows(db.entities.MedicationEventItem, { event_id: ev.id });
  for (const it of items.filter((i) => i.status === "pending")) {
    const s = await db.entities.MedicationSchedule.get(it.schedule_id).catch(() => null);
    const m = await db.entities.Medication.get(it.medication_id).catch(() => null);
    if (!s || s.status !== "active" || !s.enabled || !m || m.status !== "active" || (!s.long_term && s.end_date && ev.date > s.end_date)) {
      await db.entities.MedicationEventItem.update(it.id, { status: "cancelled" });
      it.status = "cancelled";
    }
  }
  const live = items.filter((i) => i.status !== "cancelled");
  if (!live.some((i) => i.status === "pending")) {
    await recount(db, ev);
    return "nothing-pending";
  }
  const settings = await getSettings(db, ev.owner_id);
  const plan = stagePlan(settings);
  const stage = Number(ev.reminder_stage || 0);
  const at = Date.parse(ev.scheduled_at);
  const isFamily = stage >= plan.stages.length;
  const next = isFamily ? null : stage + 1 < plan.stages.length ? iso(at + plan.stages[stage + 1] * MIN) : iso(at + plan.familyAfter * MIN);
  // 以 reminder_stage 做樂觀鎖，避免兩個排程器同時送出同一則提醒
  const claim = await db.entities.MedicationEvent.updateMany(
    { id: ev.id, reminder_stage: stage, status: ev.status },
    { $set: { reminder_stage: stage + 1, next_notify_at: next, status: isFamily ? "overdue" : ev.status === "partial" ? "partial" : stage === 0 && Date.now() < at ? "upcoming" : "waiting" } },
  );
  if (!modified(claim)) return "claimed-elsewhere";
  const dedupe = `${ev.id}:s${stage}`;
  if (await first(db.entities.NotificationLog, { dedupe_key: dedupe, status: "sent" })) return "dup";
  if (isFamily) {
    await db.entities.MedicationEvent.update(ev.id, { family_notified: true });
    const profile = await profileOf(db, ev.owner_id);
    await notifyFamily(db, ev.owner_id, {
      type: "missed", eventId: ev.id, dedupeKey: `${ev.id}:missed`, subject,
      message: `${profile?.display_name || "家人"} ${ev.date.slice(5).replace("-", "/")} ${ev.time} 的用藥尚未確認（${live.filter((i) => i.status === "pending").length} 項），請關心一下。`,
    });
    return "family";
  }
  const profile = await profileOf(db, ev.owner_id);
  await pushToUser(db, ev.owner_id, reminderPayload(ev, live, profile, settings, stage), { kind: stage === 0 ? "reminder" : "followup", eventId: ev.id, stage, dedupeKey: dedupe, subject });
  return "sent";
}

async function processQueue(db, ownerId, subject) {
  const q = { status: "pending", send_at: { $lte: nowIso() }, ...(ownerId ? { owner_id: ownerId } : {}) };
  let n = 0;
  for (const job of await rows(db.entities.NotificationQueue, q, { limit: 50, sort: "send_at" })) {
    const claim = await db.entities.NotificationQueue.updateMany({ id: job.id, status: "pending" }, { $set: { status: "sent", attempts: (job.attempts || 0) + 1 } });
    if (!modified(claim)) continue;
    if (job.expires_at && Date.parse(job.expires_at) < Date.now()) {
      await db.entities.NotificationQueue.update(job.id, { status: "expired" });
      continue;
    }
    const payload = JSON.parse(job.payload || "{}");
    if (payload._eventId) {
      const ev = await db.entities.MedicationEvent.get(payload._eventId).catch(() => null);
      if (!ev || !["upcoming", "waiting", "partial"].includes(ev.status)) {
        await db.entities.NotificationQueue.update(job.id, { status: "cancelled", last_error: "事件已確認或取消，不再重試" });
        continue;
      }
    }
    const { _kind, _eventId, _stage, ...clean } = payload;
    const r = await pushToUser(db, job.owner_id, clean, { kind: _kind || job.kind, eventId: _eventId, stage: _stage, dedupeKey: job.dedupe_key, subscriptionId: job.subscription_id || undefined, subject, retry: false });
    if (r.total && !r.sent) {
      const attempts = (job.attempts || 0) + 1;
      if (attempts < 3) await db.entities.NotificationQueue.create({ ...pick(job), send_at: iso(Date.now() + attempts * 3 * MIN), attempts, status: "pending" });
      await db.entities.NotificationQueue.update(job.id, { status: "failed", last_error: r.results.map((x) => x.error || x.status).join("; ").slice(0, 300) });
    }
    n++;
  }
  return n;
}
const pick = (j) => ({ owner_id: j.owner_id, kind: j.kind, expires_at: j.expires_at, payload: j.payload, subscription_id: j.subscription_id, dedupe_key: j.dedupe_key });

async function processAppointments(db, ownerId, subject) {
  let n = 0;
  for (const [field, flag, word] of [["remind_day_before_at", "reminded_day_before", "明天"], ["remind_same_day_at", "reminded_same_day", "今天"]]) {
    const q = { status: "scheduled", [flag]: false, [field]: { $lte: nowIso() }, ...(ownerId ? { owner_id: ownerId } : {}) };
    for (const a of await rows(db.entities.Appointment, q, { limit: 50 })) {
      const claim = await db.entities.Appointment.updateMany({ id: a.id, [flag]: false }, { $set: { [flag]: true } });
      if (!modified(claim)) continue;
      if (a.at && Date.parse(a.at) < Date.now() - 60 * MIN) continue;
      const settings = await getSettings(db, a.owner_id);
      if (settings.appointment_alerts === false) continue;
      const what = a.kind === "pickup" ? "領藥" : "回診";
      const where = settings.hide_details_on_lock === false ? `${a.hospital || ""}${a.department || ""}` : "";
      await pushToUser(db, a.owner_id, { title: `藥記得｜${word}要${what}`, body: `${word} ${a.time || ""} ${where}${what}，記得帶健保卡與藥袋。`.replace(/\s+/g, " "), url: "/appointments", tag: `appt-${a.id}`, id: a.id, kind: "appointment" }, { kind: "appointment", dedupeKey: `${a.id}:${flag}`, subject });
      n++;
    }
  }
  return n;
}

/** 下一次需要醒來的時間（給 Actor 定時器） */
export async function nextWakeAt(db, ownerId) {
  const cands = [Date.now() + 6 * 60 * MIN];
  const ev = await first(db.entities.MedicationEvent, { owner_id: ownerId, status: { $in: ["upcoming", "waiting", "partial"] }, next_notify_at: { $gt: "2000" } }, { sort: "next_notify_at" });
  if (ev?.next_notify_at) cands.push(Date.parse(ev.next_notify_at));
  const job = await first(db.entities.NotificationQueue, { owner_id: ownerId, status: "pending" }, { sort: "send_at" });
  if (job?.send_at) cands.push(Date.parse(job.send_at));
  for (const f of ["remind_day_before_at", "remind_same_day_at"]) {
    const flag = f === "remind_day_before_at" ? "reminded_day_before" : "reminded_same_day";
    const a = await first(db.entities.Appointment, { owner_id: ownerId, status: "scheduled", [flag]: false, [f]: { $gt: "2000" } }, { sort: f });
    if (a?.[f]) cands.push(Date.parse(a[f]));
  }
  return Math.max(Date.now() + 20000, Math.min(...cands));
}

export const roomFor = (ownerId) => `rc-${ownerId}`;

/** 通知 Actor 定時器在下一次到期時間醒來（失敗不影響主流程，外部排程與前景補送仍可運作） */
export async function armClock(db, ownerId, origin) {
  try {
    const at = await nextWakeAt(db, ownerId);
    await db.actors.ReminderClock(roomFor(ownerId)).arm({ at, origin, room: roomFor(ownerId) });
    return { ok: true, at };
  } catch (e) {
    return { ok: false, error: String(e?.message || e).slice(0, 200) };
  }
}

/** 一輪排程：ownerId 為空時處理所有人（給外部 cron），否則只處理該使用者 */
export async function runDispatch(db, { ownerId, subject, budgetMs = 20000 } = {}) {
  const t0 = Date.now();
  const out = { queue: 0, events: {}, materialized: 0, appointments: 0 };
  out.queue = await processQueue(db, ownerId, subject);
  // 展開排程（每人只在需要時才產生）
  const target = addDays(todayTaipei(), 2);
  const stale = await rows(db.entities.MedicationSchedule, { status: "active", enabled: true, ...(ownerId ? { owner_id: ownerId } : {}), $or: [{ materialized_until: { $lt: target } }, { materialized_until: null }] }, { limit: 100 });
  for (const owner of [...new Set(stale.map((s) => s.owner_id))]) {
    if (Date.now() - t0 > budgetMs) break;
    out.materialized += (await materialize(db, owner)).created;
  }
  const due = await rows(db.entities.MedicationEvent, { status: { $in: ["upcoming", "waiting", "partial"] }, next_notify_at: { $lte: nowIso() }, ...(ownerId ? { owner_id: ownerId } : {}) }, { limit: 100, sort: "next_notify_at" });
  for (const ev of due) {
    if (Date.now() - t0 > budgetMs) break;
    const r = await handleDueEvent(db, ev, subject);
    out.events[r] = (out.events[r] || 0) + 1;
  }
  out.appointments = await processAppointments(db, ownerId, subject);
  out.ms = Date.now() - t0;
  return out;
}

/* ---------------- 庫存 ---------------- */
export function perDay(s, dose) {
  const n = (s.times || []).length * (Number(s.dose_amount ?? dose) || 1);
  if (s.pattern === "daily") return n;
  if (s.pattern === "weekdays") return (n * (s.weekdays || []).length) / 7;
  if (s.pattern === "interval") return n / Math.max(1, Number(s.interval_days) || 1);
  return 0;
}

export async function changeInventory(db, ownerId, medicationId, change, reason, refKey, actorName, subject) {
  const inv = await first(db.entities.MedicationInventory, { owner_id: ownerId, medication_id: medicationId });
  if (!inv) return null;
  if (refKey && (await first(db.entities.InventoryTransaction, { ref_key: refKey }))) return inv;
  const left = Math.max(0, Math.round(((inv.quantity_left || 0) + change) * 100) / 100);
  const patch = { quantity_left: left, ...(reason === "taken" ? { taken_total: (inv.taken_total || 0) - change } : {}), ...(reason === "refill" || reason === "count" ? { last_alert_level: null, last_count_at: nowIso() } : {}) };
  await db.entities.MedicationInventory.update(inv.id, patch);
  await db.entities.InventoryTransaction.create({ owner_id: ownerId, inventory_id: inv.id, medication_id: medicationId, change, reason, ref_key: refKey || "", actor_name: actorName || "", at: nowIso() });
  const next = { ...inv, ...patch };
  if (reason === "taken" && next.per_day > 0) {
    const daysLeft = left / next.per_day;
    const levels = (next.alert_days?.length ? next.alert_days : [7, 3, 1]).map(Number).sort((a, b) => a - b);
    const level = levels.find((l) => daysLeft <= l);
    if (level != null && (next.last_alert_level == null || level < next.last_alert_level)) {
      await db.entities.MedicationInventory.update(inv.id, { last_alert_level: level });
      const med = await db.entities.Medication.get(medicationId).catch(() => null);
      const settings = await getSettings(db, ownerId);
      if (settings.inventory_alerts !== false) {
        const nm = settings.hide_details_on_lock === false ? med?.name || "藥物" : "有一項藥物";
        const body = `${nm}預估剩約 ${Math.max(0, Math.floor(daysLeft))} 天，請安排領藥或回診。`;
        await pushToUser(db, ownerId, { title: "藥記得｜藥快吃完了", body, url: "/inventory", tag: `inv-${inv.id}`, kind: "inventory" }, { kind: "inventory", dedupeKey: `${inv.id}:lvl${level}:${left}`, subject });
        await notifyFamily(db, ownerId, { type: "low_stock", message: body, url: "/family", dedupeKey: `${inv.id}:lvl${level}:${todayTaipei()}`, subject });
      }
    }
  }
  return next;
}
