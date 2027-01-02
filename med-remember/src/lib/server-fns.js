import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  armClock, audit, origin, secret, authorize, changeInventory, first, getSettings, materialize, notifyFamily, nowIso,
  pushToUser, recount, rescheduleFuture, rows, runDispatch, vapid, calSig,
} from "@/lib/care.server";
import { eventsWithItems, saveImage, syncPerDay } from "@/lib/fn-helpers.server";
import { isAllowedPushEndpoint } from "@/lib/webpush.server";
import { validateSchedule } from "@/lib/schedule";
import { addDays, taipeiParts, todayTaipei, toUtcIso } from "@/lib/time";

const svc = (context) => context.getBase44().asServiceRole;
const str = (n = 200) => z.string().max(n);
const opt = (n = 200) => z.string().max(n).optional().nullable();
const subj = { subjectId: opt(64) };
const fail = (msg, status = 400) => { throw Object.assign(new Error(msg), { status }); };
const MAX_IMG = 180000;
const MAX_AUDIO = 700000;

/* ============ 推播訂閱與測試 ============ */
export const getPushConfig = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object({}).optional()).handler(async () => ({ publicKey: secret("VAPID_PUBLIC_KEY") || null }));

export const registerPush = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ endpoint: str(1000), p256dh: str(200), auth: str(100), device_label: opt(80), platform: opt(40), standalone: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    if (!isAllowedPushEndpoint(data.endpoint)) fail("不支援的推播服務網址");
    const db = svc(context);
    const uid = context.user.id;
    const same = await rows(db.entities.PushSubscription, { endpoint: data.endpoint });
    for (const s of same.filter((s) => s.owner_id !== uid)) await db.entities.PushSubscription.update(s.id, { status: "dead", last_error: "此裝置已改由其他帳號使用" });
    const mine = same.find((s) => s.owner_id === uid);
    const rec = { owner_id: uid, endpoint: data.endpoint, p256dh: data.p256dh, auth: data.auth, device_label: data.device_label || "", platform: data.platform || "", standalone: !!data.standalone, status: "active", fail_count: 0 };
    const saved = mine ? await db.entities.PushSubscription.update(mine.id, rec) : await db.entities.PushSubscription.create(rec);
    await audit(db, { subject: uid, actor: { id: uid, name: "本人" }, action: "push_subscribe", targetType: "PushSubscription", targetId: saved.id || mine?.id, detail: data.device_label });
    return { id: saved.id || mine?.id };
  });

export const unregisterPush = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ endpoint: str(1000) })).handler(async ({ data, context }) => {
  const db = svc(context);
  for (const s of await rows(db.entities.PushSubscription, { endpoint: data.endpoint, owner_id: context.user.id })) await db.entities.PushSubscription.update(s.id, { status: "dead", last_error: "使用者已關閉此裝置提醒" });
  return { ok: true };
});

export const sendTestPush = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ delaySec: z.number().int().min(0).max(600) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const uid = context.user.id;
  const recent = await rows(db.entities.NotificationLog, { owner_id: uid, kind: "test", at: { $gt: new Date(Date.now() - 60000).toISOString() } });
  if (recent.length >= 6) fail("測試太頻繁，請一分鐘後再試", 429);
  const payload = { title: "藥記得｜測試通知", body: `這是${data.delaySec ? "排程" : "立即"}測試通知（${taipeiParts().time} 建立）。看到這則代表推播正常，請回 App 按「我有收到」。`, url: "/settings/push?received=1", tag: `test-${Date.now()}`, kind: "test" };
  if (!data.delaySec) {
    const r = await pushToUser(db, uid, payload, { kind: "test", dedupeKey: `test:${Date.now()}`, subject: origin(), retry: false });
    return { mode: "now", ...r, results: r.results.map(({ device, ok, status, error, gone }) => ({ device, ok, status, error, gone })) };
  }
  const sendAt = new Date(Date.now() + data.delaySec * 1000).toISOString();
  await db.entities.NotificationQueue.create({ owner_id: uid, kind: "test", send_at: sendAt, expires_at: new Date(Date.now() + (data.delaySec + 900) * 1000).toISOString(), payload: JSON.stringify(payload), dedupe_key: `test:${sendAt}`, status: "pending", attempts: 0 });
  const clock = await armClock(db, uid, origin());
  return { mode: "delay", sendAt, clock };
});

export const ackTestReceived = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({})).handler(async ({ context }) => {
  const db = context.getBase44();
  const p = await first(db.entities.UserProfile, { created_by_id: context.user.id });
  if (p) await db.entities.UserProfile.update(p.id, { test_push_received: true });
  return { ok: true };
});

/* ============ 啟動：展開排程、前景補送、設定定時器 ============ */
export const bootstrap = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({})).handler(async ({ context }) => {
  const db = svc(context);
  const uid = context.user.id;
  if (!(await first(db.entities.NotificationSettings, { owner_id: uid }))) {
    await db.entities.NotificationSettings.create({ owner_id: uid, stage_offsets: [0, 10, 20], family_after_min: 30, snooze_min: 10, hide_details_on_lock: true, require_interaction: true, family_alerts: true, inventory_alerts: true, appointment_alerts: true });
  }
  const run = await runDispatch(db, { ownerId: uid, subject: origin(), budgetMs: 8000 });
  const clock = await armClock(db, uid, origin());
  return { run, clock };
});

export const getNotificationSettings = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object(subj)).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, "view");
  return getSettings(db, a.ownerId);
});

export const saveNotificationSettings = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({
  stage_offsets: z.array(z.number().int().min(0).max(240)).min(1).max(6), family_after_min: z.number().int().min(1).max(480), snooze_min: z.number().int().min(5).max(60),
  hide_details_on_lock: z.boolean(), require_interaction: z.boolean(), family_alerts: z.boolean(), inventory_alerts: z.boolean(), appointment_alerts: z.boolean(),
})).handler(async ({ data, context }) => {
  const db = svc(context);
  const uid = context.user.id;
  const s = await first(db.entities.NotificationSettings, { owner_id: uid });
  const rec = { ...data, stage_offsets: [...new Set(data.stage_offsets)].sort((a, b) => a - b), owner_id: uid };
  if (rec.family_after_min <= rec.stage_offsets.at(-1)) fail("通知家人的時間必須晚於最後一次提醒");
  if (s) await db.entities.NotificationSettings.update(s.id, rec);
  else await db.entities.NotificationSettings.create(rec);
  await audit(db, { subject: uid, actor: { id: uid, name: "本人" }, action: "settings_update", targetType: "NotificationSettings", detail: JSON.stringify(rec.stage_offsets) });
  return { ok: true };
});

/* ============ 藥物 ============ */
const medSchema = z.object({
  name: str(120).min(1), english_name: opt(160), strength: opt(80), hospital: opt(120), prescribed_date: opt(10), dose_amount: z.number().min(0).max(100).nullable().optional(), dose_unit: opt(20),
  frequency_text: opt(120), meal_relation: z.enum(["before", "after", "with", "bedtime", "any", "unknown"]).optional(), days: z.number().int().min(0).max(3650).nullable().optional(),
  start_date: opt(10), end_date: opt(10), total_quantity: z.number().min(0).max(100000).nullable().optional(), instructions: opt(1000), warnings: opt(1000), family_note: opt(500),
  source: z.enum(["manual", "ocr"]).optional(), uncertain_fields: z.array(str(40)).max(30).optional(), prn: z.boolean().optional(),
});
const imgSchema = z.string().max(MAX_IMG).regex(/^data:image\/(jpeg|png|webp);base64,/).optional().nullable();


export const saveMedication = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ ...subj, id: opt(64), med: medSchema, confirmed: z.literal(true), bag_photo: imgSchema, pill_photo: imgSchema, force_duplicate: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const a = await authorize(db, context.user, data.subjectId, data.subjectId ? "manage" : "view");
    const rec = { ...data.med, owner_id: a.ownerId, confirmed: true, confirmed_at: nowIso(), created_by_name: a.actor.name };
    if (!data.id && !data.force_duplicate) {
      const actives = await rows(db.entities.Medication, { owner_id: a.ownerId, status: { $in: ["active", "paused"] } });
      const norm = (s) => String(s || "").replace(/\s|（.*?）|\(.*?\)/g, "").toLowerCase();
      const dup = actives.filter((m) => norm(m.name) === norm(rec.name) || (rec.english_name && norm(m.english_name) === norm(rec.english_name)));
      if (dup.length) return { duplicate: dup.map((m) => ({ id: m.id, name: m.name, hospital: m.hospital, strength: m.strength })) };
    }
    const bag = await saveImage(db, a.ownerId, "bag", data.bag_photo);
    const pill = await saveImage(db, a.ownerId, "pill", data.pill_photo);
    if (bag) rec.bag_photo_id = bag;
    if (pill) rec.pill_photo_id = pill;
    let med;
    if (data.id) {
      const old = await db.entities.Medication.get(data.id);
      if (old.owner_id !== a.ownerId) fail("無權限", 403);
      med = { ...old, ...rec };
      await db.entities.Medication.update(data.id, rec);
      for (const s of await rows(db.entities.MedicationSchedule, { medication_id: data.id, status: "active", enabled: true })) await rescheduleFuture(db, a.ownerId, s.id);
    } else {
      med = await db.entities.Medication.create({ ...rec, status: "active" });
      if (rec.total_quantity) await db.entities.MedicationInventory.create({ owner_id: a.ownerId, medication_id: med.id, initial_quantity: rec.total_quantity, quantity_left: rec.total_quantity, taken_total: 0, per_day: 0, alert_days: [7, 3, 1], refill_date: rec.prescribed_date || todayTaipei() });
    }
    await audit(db, { subject: a.ownerId, actor: a.actor, action: data.id ? "medication_update" : "medication_create", targetType: "Medication", targetId: med.id, detail: rec.name });
    return { id: med.id };
  });

export const setMedicationStatus = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ ...subj, id: str(64), status: z.enum(["active", "paused", "ended"]) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, data.subjectId ? "manage" : "view");
  const med = await db.entities.Medication.get(data.id);
  if (med.owner_id !== a.ownerId) fail("無權限", 403);
  await db.entities.Medication.update(med.id, { status: data.status });
  for (const s of await rows(db.entities.MedicationSchedule, { medication_id: med.id })) {
    if (data.status !== "active" && s.status === "active") await db.entities.MedicationSchedule.update(s.id, { status: data.status === "ended" ? "ended" : "paused" });
    if (data.status === "active" && s.status === "paused") await db.entities.MedicationSchedule.update(s.id, { status: "active" });
    await rescheduleFuture(db, a.ownerId, s.id);
  }
  await audit(db, { subject: a.ownerId, actor: a.actor, action: `medication_${data.status}`, targetType: "Medication", targetId: med.id, detail: med.name });
  await armClock(db, a.ownerId, origin());
  return { ok: true };
});

export const getMedications = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object(subj)).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, "view");
  const meds = await rows(db.entities.Medication, { owner_id: a.ownerId }, { sort: "-created_date" });
  const schedules = await rows(db.entities.MedicationSchedule, { owner_id: a.ownerId, status: { $ne: "ended" } });
  const inventory = await rows(db.entities.MedicationInventory, { owner_id: a.ownerId });
  return { ownerId: a.ownerId, self: a.self, meds, schedules, inventory };
});

export const getMedication = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object({ ...subj, id: str(64) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, "view");
  const med = await db.entities.Medication.get(data.id).catch(() => null);
  if (!med || med.owner_id !== a.ownerId) return null;
  const photos = {};
  for (const k of ["bag_photo_id", "pill_photo_id"]) if (med[k]) photos[k] = (await db.entities.MediaFile.get(med[k]).catch(() => null))?.data_url || null;
  const schedules = await rows(db.entities.MedicationSchedule, { medication_id: med.id, status: { $ne: "ended" } });
  const inventory = await first(db.entities.MedicationInventory, { medication_id: med.id });
  return { med, photos, schedules, inventory };
});

/* ============ 排程 ============ */
const schedSchema = z.object({
  pattern: z.enum(["daily", "weekdays", "interval", "dates", "prn"]), weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(), interval_days: z.number().int().min(2).max(90).nullable().optional(),
  dates: z.array(str(10)).max(120).optional(), times: z.array(str(5)).max(8), time_labels: z.array(str(20)).max(8).optional(), start_date: str(10), end_date: opt(10), long_term: z.boolean(), dose_amount: z.number().min(0).max(100).nullable().optional(),
});

export const saveSchedule = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ ...subj, id: opt(64), medication_id: str(64), schedule: schedSchema })).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, data.subjectId ? "manage" : "view");
  const med = await db.entities.Medication.get(data.medication_id);
  if (med.owner_id !== a.ownerId) fail("無權限", 403);
  const errs = validateSchedule(data.schedule);
  if (errs.length) fail(errs.join("；"));
  let id = data.id;
  if (id) {
    const old = await db.entities.MedicationSchedule.get(id);
    if (old.owner_id !== a.ownerId) fail("無權限", 403);
    await db.entities.MedicationSchedule.update(id, { ...data.schedule, version: (old.version || 1) + 1 });
    if (old.enabled) await rescheduleFuture(db, a.ownerId, id);
  } else {
    id = (await db.entities.MedicationSchedule.create({ ...data.schedule, owner_id: a.ownerId, medication_id: med.id, status: "active", enabled: false })).id;
  }
  await syncPerDay(db, a.ownerId, med);
  await audit(db, { subject: a.ownerId, actor: a.actor, action: data.id ? "schedule_update" : "schedule_create", targetType: "MedicationSchedule", targetId: id, detail: `${med.name} ${data.schedule.times.join(",")}` });
  await armClock(db, a.ownerId, origin());
  return { id };
});


export const activateSchedules = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ ...subj, ids: z.array(str(64)).min(1).max(100) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, data.subjectId ? "manage" : "view");
  let n = 0;
  for (const id of data.ids) {
    const s = await db.entities.MedicationSchedule.get(id).catch(() => null);
    if (!s || s.owner_id !== a.ownerId || s.enabled) continue;
    const med = await db.entities.Medication.get(s.medication_id).catch(() => null);
    if (!med?.confirmed) continue;
    await db.entities.MedicationSchedule.update(id, { enabled: true, status: "active", activated_at: nowIso(), materialized_until: null });
    n++;
  }
  const r = await materialize(db, a.ownerId);
  await audit(db, { subject: a.ownerId, actor: a.actor, action: "schedules_activate", targetType: "MedicationSchedule", detail: `啟用 ${n} 個排程，建立 ${r.created} 個用藥事件` });
  const clock = await armClock(db, a.ownerId, origin());
  return { activated: n, created: r.created, clock };
});

export const setScheduleStatus = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ ...subj, id: str(64), status: z.enum(["active", "paused", "ended"]) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, data.subjectId ? "manage" : "view");
  const s = await db.entities.MedicationSchedule.get(data.id);
  if (s.owner_id !== a.ownerId) fail("無權限", 403);
  await db.entities.MedicationSchedule.update(s.id, { status: data.status, ...(data.status === "ended" && !s.end_date ? { end_date: todayTaipei(), long_term: false } : {}) });
  await rescheduleFuture(db, a.ownerId, s.id);
  const med = await db.entities.Medication.get(s.medication_id).catch(() => null);
  if (med) await syncPerDay(db, a.ownerId, med);
  await audit(db, { subject: a.ownerId, actor: a.actor, action: `schedule_${data.status}`, targetType: "MedicationSchedule", targetId: s.id });
  await armClock(db, a.ownerId, origin());
  return { ok: true };
});

/* ============ 首頁與事件 ============ */

export const getToday = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object(subj)).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, "view");
  const today = todayTaipei();
  const events = await eventsWithItems(db, a.ownerId, today, today);
  const next = (await eventsWithItems(db, a.ownerId, today, addDays(today, 2))).find((e) => ["upcoming", "waiting", "partial", "overdue"].includes(e.status) && e.items.some((i) => i.status === "pending"));
  const subs = await rows(db.entities.PushSubscription, { owner_id: a.ownerId, status: "active" });
  const alerts = await rows(db.entities.CareAlert, { owner_id: a.ownerId, status: "open" }, { limit: 5, sort: "-created_date" });
  const profile = await first(db.entities.UserProfile, { created_by_id: a.ownerId });
  return { ownerId: a.ownerId, self: a.self, today, events, next: next || null, activeDevices: subs.length, alerts, profile };
});

export const getEvent = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object({ id: str(64) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const ev = await db.entities.MedicationEvent.get(data.id).catch(() => null);
  if (!ev) return null;
  const a = await authorize(db, context.user, ev.owner_id, "view").catch(() => null);
  if (!a) return null;
  const items = (await rows(db.entities.MedicationEventItem, { event_id: ev.id })).filter((i) => i.status !== "cancelled");
  const meds = {};
  for (const it of items) {
    const m = await db.entities.Medication.get(it.medication_id).catch(() => null);
    if (!m) continue;
    const photo = async (id) => (id ? (await db.entities.MediaFile.get(id).catch(() => null))?.data_url || null : null);
    meds[m.id] = { name: m.name, english_name: m.english_name, strength: m.strength, instructions: m.instructions, warnings: m.warnings, family_note: m.family_note, meal_relation: m.meal_relation, bag: await photo(m.bag_photo_id), pill: await photo(m.pill_photo_id) };
  }
  const recs = await rows(db.entities.VoiceRecording, { owner_id: ev.owner_id }, { sort: "-created_date", limit: 20 });
  const voices = recs.filter((r) => !r.slot || r.slot === "all" || r.slot === ev.time).slice(0, 3);
  const logs = await rows(db.entities.MedicationLog, { event_id: ev.id }, { sort: "-at", limit: 30 });
  const profile = await first(db.entities.UserProfile, { created_by_id: ev.owner_id });
  return { event: ev, items, meds, voices, logs, self: a.self, canConfirm: a.self || !!a.member?.can_confirm, profile: profile ? { display_name: profile.display_name, family_title: profile.family_title, emergency_name: profile.emergency_name, emergency_phone: profile.emergency_phone } : null };
});

export const confirmEvent = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({
  id: str(64), action: z.enum(["all", "items", "snooze", "uncertain", "help"]), itemIds: z.array(str(64)).max(30).optional(), clientActionId: str(80), offline: z.boolean().optional(), note: opt(300),
})).handler(async ({ data, context }) => {
  const db = svc(context);
  const ev = await db.entities.MedicationEvent.get(data.id);
  const a = await authorize(db, context.user, ev.owner_id, "confirm");
  const dupAction = await first(db.entities.MedicationLog, { client_action_id: data.clientActionId });
  if (dupAction) return { ok: true, repeated: true, event: ev };
  const items = (await rows(db.entities.MedicationEventItem, { event_id: ev.id })).filter((i) => i.status !== "cancelled");
  const now = nowIso();
  const log = (action, extra = {}) => db.entities.MedicationLog.create({ owner_id: ev.owner_id, event_id: ev.id, action, before_status: ev.status, actor_id: a.actor.id, actor_name: a.actor.name, at: now, client_action_id: data.clientActionId, offline: !!data.offline, note: data.note || "", ...extra });
  if (data.action === "all" || data.action === "items") {
    const targets = data.action === "all" ? items : items.filter((i) => (data.itemIds || []).includes(i.id));
    const already = targets.filter((i) => i.status === "taken");
    const todo = targets.filter((i) => i.status === "pending" || i.status === "uncertain");
    if (!todo.length && already.length) return { ok: true, already: { at: already[0].taken_at, by: already[0].taken_by_name } };
    for (const it of todo) {
      // 以狀態做樂觀鎖：同一項不會被記錄兩次
      const r = await db.entities.MedicationEventItem.updateMany({ id: it.id, status: it.status }, { $set: { status: "taken", taken_at: now, taken_by: a.actor.id, taken_by_name: a.actor.name } });
      if (r && (r.modified_count === 0 || r.updated_count === 0)) continue;
      await log(a.self ? "taken" : "family_confirm", { item_id: it.id, medication_id: it.medication_id, after_status: "taken" });
      const med = await db.entities.Medication.get(it.medication_id).catch(() => null);
      const dose = Number(String(it.dose_text).match(/[\d.]+/)?.[0]) || med?.dose_amount || 1;
      await changeInventory(db, ev.owner_id, it.medication_id, -dose, "taken", `take:${it.id}`, a.actor.name, origin());
    }
    const updated = await recount(db, ev);
    if (updated.status !== "confirmed") await db.entities.MedicationEvent.update(ev.id, { status: "partial" });
    else await db.entities.MedicationEvent.update(ev.id, { confirmed_by: a.actor.id, confirmed_by_name: a.actor.name, confirmed_at: now, next_notify_at: null });
    for (const q of await rows(db.entities.NotificationQueue, { owner_id: ev.owner_id, status: "pending", kind: "retry" })) if (String(q.payload).includes(ev.id)) await db.entities.NotificationQueue.update(q.id, { status: "cancelled" });
  } else if (data.action === "snooze") {
    const s = await getSettings(db, ev.owner_id);
    if ((ev.snooze_count || 0) >= 3) fail("已延後 3 次，請直接確認或聯絡家人");
    await db.entities.MedicationEvent.update(ev.id, { next_notify_at: new Date(Date.now() + (s.snooze_min || 10) * 60000).toISOString(), snooze_count: (ev.snooze_count || 0) + 1, status: ev.status === "upcoming" ? "waiting" : ev.status });
    await log("snooze");
  } else {
    await db.entities.MedicationEvent.update(ev.id, { status: data.action === "help" ? "help" : "uncertain", next_notify_at: null });
    for (const it of items.filter((i) => i.status === "pending")) await db.entities.MedicationEventItem.update(it.id, { status: "uncertain" });
    await log(data.action === "help" ? "help" : "uncertain", { after_status: data.action });
    const profile = await first(db.entities.UserProfile, { created_by_id: ev.owner_id });
    await notifyFamily(db, ev.owner_id, {
      type: data.action === "help" ? "help" : "uncertain", eventId: ev.id, dedupeKey: `${ev.id}:${data.action}`, subject: origin(),
      message: data.action === "help" ? `${profile?.display_name || "家人"}需要協助（${ev.time} 的用藥），請盡快聯絡。` : `${profile?.display_name || "家人"}不確定 ${ev.time} 的藥有沒有吃，請先協助核對，不要自行補吃。`,
    });
  }
  await audit(db, { subject: ev.owner_id, actor: a.actor, action: `event_${data.action}`, targetType: "MedicationEvent", targetId: ev.id, detail: `${ev.date} ${ev.time}${data.offline ? "（離線補送）" : ""}` });
  await armClock(db, ev.owner_id, origin());
  return { ok: true, event: await db.entities.MedicationEvent.get(ev.id) };
});

export const correctItem = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ itemId: str(64), status: z.enum(["pending", "taken", "skipped"]), reason: str(300).min(2), clientActionId: str(80) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const it = await db.entities.MedicationEventItem.get(data.itemId);
  const a = await authorize(db, context.user, it.owner_id, "confirm");
  if (await first(db.entities.MedicationLog, { client_action_id: data.clientActionId })) return { ok: true, repeated: true };
  if (it.status === data.status) return { ok: true };
  await db.entities.MedicationEventItem.update(it.id, { status: data.status, ...(data.status === "taken" ? { taken_at: nowIso(), taken_by: a.actor.id, taken_by_name: a.actor.name } : { taken_at: null, taken_by: null, taken_by_name: null }) });
  await db.entities.MedicationLog.create({ owner_id: it.owner_id, event_id: it.event_id, item_id: it.id, medication_id: it.medication_id, action: "correct", before_status: it.status, after_status: data.status, note: data.reason, actor_id: a.actor.id, actor_name: a.actor.name, at: nowIso(), client_action_id: data.clientActionId });
  if (it.status === "taken" && data.status !== "taken") await changeInventory(db, it.owner_id, it.medication_id, Number(String(it.dose_text).match(/[\d.]+/)?.[0]) || 1, "correct", `undo:${it.id}:${Date.now()}`, a.actor.name);
  const ev = await db.entities.MedicationEvent.get(it.event_id);
  const r = await recount(db, ev);
  if (r.status !== "confirmed" && r.done_count < r.item_count) await db.entities.MedicationEvent.update(ev.id, { status: r.done_count ? "partial" : "waiting", confirmed_at: null });
  await audit(db, { subject: it.owner_id, actor: a.actor, action: "log_correct", targetType: "MedicationEventItem", targetId: it.id, detail: `${it.med_name}：${it.status} → ${data.status}（${data.reason}）` });
  return { ok: true };
});

export const logPrn = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ ...subj, medicationId: str(64), note: opt(200), clientActionId: str(80) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, data.subjectId ? "confirm" : "view");
  const med = await db.entities.Medication.get(data.medicationId);
  if (med.owner_id !== a.ownerId) fail("無權限", 403);
  if (await first(db.entities.MedicationLog, { client_action_id: data.clientActionId })) return { ok: true, repeated: true };
  await db.entities.MedicationLog.create({ owner_id: a.ownerId, medication_id: med.id, action: "prn_taken", note: data.note || "", actor_id: a.actor.id, actor_name: a.actor.name, at: nowIso(), client_action_id: data.clientActionId });
  await changeInventory(db, a.ownerId, med.id, -(med.dose_amount || 1), "taken", `prn:${data.clientActionId}`, a.actor.name, origin());
  return { ok: true };
});

export const getRecords = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object({ ...subj, from: str(10), to: str(10) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, "view");
  if (data.to < data.from || data.from < addDays(data.to, -400)) fail("日期範圍不正確");
  const events = await eventsWithItems(db, a.ownerId, data.from, data.to);
  const logs = await rows(db.entities.MedicationLog, { owner_id: a.ownerId, at: { $gte: toUtcIso(data.from), $lte: toUtcIso(addDays(data.to, 1)) } }, { sort: "-at", limit: 500 });
  const profile = await first(db.entities.UserProfile, { created_by_id: a.ownerId });
  return { events, logs, name: profile?.display_name || "" };
});

/* ============ 家庭照護 ============ */
const code6 = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");

export const getFamily = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object({}).optional()).handler(async ({ context }) => {
  const db = svc(context);
  const uid = context.user.id;
  const group = await first(db.entities.FamilyGroup, { owner_id: uid });
  const members = group ? await rows(db.entities.FamilyMember, { recipient_id: uid, status: "active" }) : [];
  const caring = await rows(db.entities.FamilyMember, { user_id: uid, status: "active" });
  const today = todayTaipei();
  const recipients = [];
  for (const m of caring) {
    const rid = m.recipient_id;
    const p = await first(db.entities.UserProfile, { created_by_id: rid });
    const base = { memberId: m.id, recipientId: rid, name: p?.display_name || m.recipient_name, avatar: p?.avatar || "", relation: m.relation, perms: { view: m.can_view, confirm: m.can_confirm, manage: m.can_manage, record: m.can_record, alerts: m.receive_alerts } };
    if (!m.can_view) { recipients.push(base); continue; }
    const evs = await eventsWithItems(db, rid, today, addDays(today, 1));
    const todays = evs.filter((e) => e.date === today);
    const lastConfirmed = todays.map((e) => e.confirmed_at).filter(Boolean).sort().at(-1) || null;
    const next = evs.find((e) => ["upcoming", "waiting", "partial"].includes(e.status));
    const inv = await rows(db.entities.MedicationInventory, { owner_id: rid });
    const low = inv.filter((i) => i.per_day > 0 && i.quantity_left / i.per_day <= 7).length;
    const appt = await first(db.entities.Appointment, { owner_id: rid, status: "scheduled", date: { $gte: today } }, { sort: "date" });
    const subs = await rows(db.entities.PushSubscription, { owner_id: rid, status: "active" });
    const alerts = await rows(db.entities.CareAlert, { owner_id: rid, status: "open" }, { sort: "-created_date", limit: 10 });
    recipients.push({
      ...base, totalItems: todays.reduce((n, e) => n + e.items.length, 0), doneItems: todays.reduce((n, e) => n + e.items.filter((i) => i.status === "taken").length, 0),
      pending: todays.filter((e) => ["waiting", "overdue", "partial", "uncertain", "help"].includes(e.status)).map((e) => ({ id: e.id, time: e.time, status: e.status })),
      lastConfirmed, next: next ? { id: next.id, date: next.date, time: next.time } : null, lowStock: low, nextAppointment: appt ? { date: appt.date, time: appt.time, hospital: appt.hospital } : null, devices: subs.length, alerts,
    });
  }
  return { group: group ? { id: group.id, name: group.name, invite_code: group.invite_code, invite_expires_at: group.invite_expires_at } : null, members, recipients };
});

export const createInvite = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({})).handler(async ({ context }) => {
  const db = svc(context);
  const uid = context.user.id;
  const p = await first(db.entities.UserProfile, { created_by_id: uid });
  let g = await first(db.entities.FamilyGroup, { owner_id: uid });
  const rec = { invite_code: code6(), invite_expires_at: new Date(Date.now() + 72 * 3600000).toISOString(), owner_name: p?.display_name || "" };
  if (g) await db.entities.FamilyGroup.update(g.id, rec);
  else g = await db.entities.FamilyGroup.create({ ...rec, owner_id: uid, name: `${p?.display_name || "我"}的照護群組`, member_ids: [] });
  await audit(db, { subject: uid, actor: { id: uid, name: "本人" }, action: "invite_create", targetType: "FamilyGroup", targetId: g.id, detail: "產生新邀請碼（72 小時有效）" });
  return { code: rec.invite_code, expires: rec.invite_expires_at };
});

export const joinFamily = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ code: str(12).min(6), relation: str(20), display_name: str(40) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const uid = context.user.id;
  const g = await first(db.entities.FamilyGroup, { invite_code: data.code.trim().toUpperCase() });
  if (!g || Date.parse(g.invite_expires_at) < Date.now()) fail("邀請碼無效或已過期，請請家人重新產生");
  if (g.owner_id === uid) fail("這是你自己的邀請碼");
  const exist = await first(db.entities.FamilyMember, { recipient_id: g.owner_id, user_id: uid });
  const rec = { group_id: g.id, recipient_id: g.owner_id, recipient_name: g.owner_name, user_id: uid, display_name: data.display_name, relation: data.relation, status: "active", joined_at: nowIso(),
    can_view: true, can_confirm: false, can_manage: false, can_record: true, receive_alerts: true };
  if (exist) await db.entities.FamilyMember.update(exist.id, rec);
  else await db.entities.FamilyMember.create(rec);
  await db.entities.FamilyGroup.update(g.id, { member_ids: [...new Set([...(g.member_ids || []), uid])], invite_code: code6() });
  await audit(db, { subject: g.owner_id, actor: { id: uid, name: data.display_name }, action: "member_join", targetType: "FamilyGroup", targetId: g.id, detail: `${data.display_name}（${data.relation}）以邀請碼加入，預設可查看、錄音、接收通知` });
  await pushToUser(db, g.owner_id, { title: "藥記得｜家人已加入", body: `${data.display_name}（${data.relation}）加入了你的照護群組，可到「家庭照護」調整權限。`, url: "/family", kind: "family" }, { kind: "family", dedupeKey: `join:${g.id}:${uid}`, subject: origin() });
  return { ok: true, recipient: g.owner_name };
});

export const updateMember = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ id: str(64), can_view: z.boolean(), can_confirm: z.boolean(), can_manage: z.boolean(), can_record: z.boolean(), receive_alerts: z.boolean() })).handler(async ({ data, context }) => {
  const db = svc(context);
  const m = await db.entities.FamilyMember.get(data.id);
  if (m.recipient_id !== context.user.id) fail("只有本人可以調整授權", 403);
  const { id, ...perms } = data;
  await db.entities.FamilyMember.update(id, perms);
  await audit(db, { subject: m.recipient_id, actor: { id: context.user.id, name: "本人" }, action: "member_permissions", targetType: "FamilyMember", targetId: id, detail: `${m.display_name}：${JSON.stringify(perms)}` });
  return { ok: true };
});

export const removeMember = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ id: str(64) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const m = await db.entities.FamilyMember.get(data.id);
  const uid = context.user.id;
  if (m.recipient_id !== uid && m.user_id !== uid) fail("無權限", 403);
  await db.entities.FamilyMember.update(m.id, { status: "removed", can_view: false, can_confirm: false, can_manage: false, can_record: false, receive_alerts: false });
  const g = await db.entities.FamilyGroup.get(m.group_id).catch(() => null);
  if (g) await db.entities.FamilyGroup.update(g.id, { member_ids: (g.member_ids || []).filter((x) => x !== m.user_id) });
  for (const al of await rows(db.entities.CareAlert, { owner_id: m.recipient_id, recipients: m.user_id })) await db.entities.CareAlert.update(al.id, { recipients: (al.recipients || []).filter((x) => x !== m.user_id) });
  await audit(db, { subject: m.recipient_id, actor: { id: uid, name: uid === m.recipient_id ? "本人" : m.display_name }, action: "member_remove", targetType: "FamilyMember", targetId: m.id, detail: `取消 ${m.display_name} 的授權` });
  return { ok: true };
});

export const ackAlert = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ id: str(64), resolve: z.boolean().optional() })).handler(async ({ data, context }) => {
  const db = svc(context);
  const al = await db.entities.CareAlert.get(data.id);
  const uid = context.user.id;
  if (al.owner_id !== uid && !(al.recipients || []).includes(uid)) fail("無權限", 403);
  const p = await first(db.entities.UserProfile, { created_by_id: uid });
  await db.entities.CareAlert.update(al.id, { status: data.resolve ? "resolved" : "ack", ack_by: uid, ack_by_name: p?.display_name || "", ack_at: nowIso() });
  await audit(db, { subject: al.owner_id, actor: { id: uid, name: p?.display_name || "" }, action: data.resolve ? "alert_resolve" : "alert_ack", targetType: "CareAlert", targetId: al.id });
  return { ok: true };
});

export const requestHelp = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ message: opt(200) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const uid = context.user.id;
  const p = await first(db.entities.UserProfile, { created_by_id: uid });
  const r = await notifyFamily(db, uid, { type: "help", message: `${p?.display_name || "家人"}按了「聯絡家人」${data.message ? `：${data.message}` : ""}，請盡快聯絡。`, dedupeKey: `help:${uid}:${Math.floor(Date.now() / 120000)}`, subject: origin() });
  return { members: r.members || 0 };
});

/* ============ 錄音 ============ */
export const listRecordings = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object(subj)).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, "view");
  return rows(db.entities.VoiceRecording, { owner_id: a.ownerId }, { sort: "-created_date", limit: 50 });
});

export const saveRecording = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ ...subj, title: str(60).min(1), language: z.enum(["zh-TW", "nan-TW", "tts"]), slot: opt(5), audio_data: z.string().max(MAX_AUDIO).regex(/^data:audio\/[a-z0-9.+-]+(;[a-z0-9=.+-]+)*;base64,/i).optional().nullable(), tts_text: opt(300), duration_sec: z.number().min(0).max(60).optional(), mime: opt(60) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const a = await authorize(db, context.user, data.subjectId, data.subjectId ? "record" : "view");
    if (!data.audio_data && !data.tts_text) fail("請錄音或輸入朗讀文字");
    const rec = await db.entities.VoiceRecording.create({ owner_id: a.ownerId, recorder_id: a.actor.id, recorder_name: a.actor.name, title: data.title, language: data.language, slot: data.slot || "all", audio_data: data.audio_data || "", tts_text: data.tts_text || "", duration_sec: data.duration_sec || 0, mime: data.mime || "" });
    await audit(db, { subject: a.ownerId, actor: a.actor, action: "voice_create", targetType: "VoiceRecording", targetId: rec.id, detail: data.title });
    return { id: rec.id };
  });

export const deleteRecording = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ id: str(64) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const r = await db.entities.VoiceRecording.get(data.id);
  const uid = context.user.id;
  if (r.owner_id !== uid && r.recorder_id !== uid) fail("無權限", 403);
  await db.entities.VoiceRecording.delete(r.id);
  await audit(db, { subject: r.owner_id, actor: { id: uid, name: "" }, action: "voice_delete", targetType: "VoiceRecording", targetId: r.id, detail: r.title });
  return { ok: true };
});

/* ============ 庫存 ============ */
export const adjustInventory = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ ...subj, medicationId: str(64), mode: z.enum(["refill", "count", "setup"]), quantity: z.number().min(0).max(100000), alert_days: z.array(z.number().int().min(1).max(60)).max(5).optional(), expiry_date: opt(10), next_pickup_date: opt(10) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const a = await authorize(db, context.user, data.subjectId, data.subjectId ? "manage" : "view");
    const med = await db.entities.Medication.get(data.medicationId);
    if (med.owner_id !== a.ownerId) fail("無權限", 403);
    let inv = await first(db.entities.MedicationInventory, { medication_id: med.id });
    if (!inv) inv = await db.entities.MedicationInventory.create({ owner_id: a.ownerId, medication_id: med.id, initial_quantity: 0, quantity_left: 0, taken_total: 0, per_day: 0, alert_days: [7, 3, 1] });
    const extra = { ...(data.alert_days ? { alert_days: data.alert_days } : {}), ...(data.expiry_date !== undefined ? { expiry_date: data.expiry_date || null } : {}), ...(data.next_pickup_date !== undefined ? { next_pickup_date: data.next_pickup_date || null } : {}) };
    if (Object.keys(extra).length) await db.entities.MedicationInventory.update(inv.id, extra);
    if (data.mode === "refill") {
      await changeInventory(db, a.ownerId, med.id, data.quantity, "refill", `refill:${Date.now()}`, a.actor.name);
      await db.entities.MedicationInventory.update(inv.id, { refill_date: todayTaipei() });
    } else if (data.mode === "count") await changeInventory(db, a.ownerId, med.id, data.quantity - (inv.quantity_left || 0), "count", `count:${Date.now()}`, a.actor.name);
    await syncPerDay(db, a.ownerId, med);
    await audit(db, { subject: a.ownerId, actor: a.actor, action: `inventory_${data.mode}`, targetType: "MedicationInventory", targetId: inv.id, detail: `${med.name} ${data.quantity}` });
    return { ok: true };
  });

export const getInventory = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object(subj)).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, "view");
  const meds = await rows(db.entities.Medication, { owner_id: a.ownerId, status: { $ne: "ended" } });
  const inv = await rows(db.entities.MedicationInventory, { owner_id: a.ownerId });
  const tx = await rows(db.entities.InventoryTransaction, { owner_id: a.ownerId }, { sort: "-at", limit: 50 });
  return { meds, inventory: inv, transactions: tx };
});

/* ============ 回診 ============ */
const apptSchema = z.object({ kind: z.enum(["visit", "pickup"]), hospital: opt(80), department: opt(40), doctor: opt(40), date: str(10), time: opt(5), ticket_no: opt(20), notes: opt(500), pickup_date: opt(10) });
export const saveAppointment = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ ...subj, id: opt(64), appt: apptSchema })).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, data.subjectId ? "manage" : "view");
  const t = data.appt.time || "09:00";
  const at = toUtcIso(data.appt.date, t);
  const rec = { ...data.appt, owner_id: a.ownerId, at, remind_day_before_at: toUtcIso(addDays(data.appt.date, -1), "19:00"), remind_same_day_at: new Date(Math.max(Date.parse(toUtcIso(data.appt.date, "07:00")), Date.parse(at) - 3 * 3600000)).toISOString(), reminded_day_before: false, reminded_same_day: false, status: "scheduled" };
  let id = data.id;
  if (id) {
    const old = await db.entities.Appointment.get(id);
    if (old.owner_id !== a.ownerId) fail("無權限", 403);
    await db.entities.Appointment.update(id, rec);
  } else id = (await db.entities.Appointment.create(rec)).id;
  await audit(db, { subject: a.ownerId, actor: a.actor, action: data.id ? "appointment_update" : "appointment_create", targetType: "Appointment", targetId: id, detail: `${data.appt.date} ${data.appt.hospital || ""}` });
  await armClock(db, a.ownerId, origin());
  return { id };
});
export const deleteAppointment = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ ...subj, id: str(64) })).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, data.subjectId ? "manage" : "view");
  const ap = await db.entities.Appointment.get(data.id);
  if (ap.owner_id !== a.ownerId) fail("無權限", 403);
  await db.entities.Appointment.update(ap.id, { status: "cancelled" });
  await audit(db, { subject: a.ownerId, actor: a.actor, action: "appointment_cancel", targetType: "Appointment", targetId: ap.id });
  return { ok: true };
});
export const getAppointments = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object(subj)).handler(async ({ data, context }) => {
  const db = svc(context);
  const a = await authorize(db, context.user, data.subjectId, "view");
  return rows(db.entities.Appointment, { owner_id: a.ownerId, status: "scheduled", date: { $gte: addDays(todayTaipei(), -30) } }, { sort: "date" });
});

/* ============ 個資：下載與刪除 ============ */
const OWNED = ["Medication", "MedicationSchedule", "MedicationEvent", "MedicationEventItem", "MedicationLog", "PushSubscription", "NotificationQueue", "NotificationLog", "MedicationInventory", "InventoryTransaction", "Appointment", "NotificationSettings", "MediaFile"];
export const exportMyData = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({})).handler(async ({ context }) => {
  const db = svc(context);
  const uid = context.user.id;
  const out = { exported_at: nowIso(), note: "藥記得個人資料匯出（照片與錄音為 data URL）" };
  out.UserProfile = await rows(db.entities.UserProfile, { created_by_id: uid });
  for (const n of OWNED) out[n] = (await rows(db.entities[n], { owner_id: uid }, { limit: 5000 })).map((r) => (n === "PushSubscription" ? { ...r, p256dh: "[已遮蔽]", auth: "[已遮蔽]" } : r));
  out.VoiceRecording = await rows(db.entities.VoiceRecording, { owner_id: uid });
  out.FamilyMember = await rows(db.entities.FamilyMember, { recipient_id: uid });
  out.CareAlert = await rows(db.entities.CareAlert, { owner_id: uid });
  out.AuditLog = await rows(db.entities.AuditLog, { subject_owner_id: uid }, { limit: 5000 });
  return out;
});

export const deleteMyData = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({ confirm: z.literal("刪除我的資料") })).handler(async ({ context }) => {
  const db = svc(context);
  const uid = context.user.id;
  let n = 0;
  for (const name of [...OWNED, "VoiceRecording", "CareAlert"]) n += (await rows(db.entities[name], { owner_id: uid }, { limit: 5000 })).length, await db.entities[name].deleteMany({ owner_id: uid });
  await db.entities.FamilyMember.deleteMany({ recipient_id: uid });
  await db.entities.FamilyMember.updateMany({ user_id: uid }, { $set: { status: "removed", can_view: false, receive_alerts: false } });
  await db.entities.FamilyGroup.deleteMany({ owner_id: uid });
  await db.entities.UserProfile.deleteMany({ created_by_id: uid });
  await db.entities.AuditLog.create({ subject_owner_id: uid, actor_id: uid, actor_name: "本人", action: "data_delete", detail: `刪除 ${n} 筆資料`, at: nowIso() });
  return { deleted: n };
});

/* ============ 診斷 ============ */
export const getDiagnostics = createServerFn({ method: "GET" }).middleware([requireUser]).validator(z.object({}).optional()).handler(async ({ context }) => {
  const db = svc(context);
  const uid = context.user.id;
  const isAdmin = context.user.role === "admin";
  const subs = await rows(db.entities.PushSubscription, { owner_id: uid }, { sort: "-updated_date", limit: 20 });
  const logs = await rows(db.entities.NotificationLog, { owner_id: uid }, { sort: "-at", limit: 30 });
  const lastRun = await first(db.entities.AuditLog, { action: "dispatch_run" }, { sort: "-at" });
  const lastClock = await first(db.entities.AuditLog, { action: "clock_tick" }, { sort: "-at" });
  const p = await first(db.entities.UserProfile, { created_by_id: uid });
  const cronKey = secret("CRON_KEY");
  return {
    vapid: !!vapid(), cron: !!cronKey, line: !!(secret("LINE_CHANNEL_SECRET") && secret("LINE_CHANNEL_ACCESS_TOKEN")),
    subs: subs.map(({ id, device_label, platform, standalone, status, last_success_at, last_error, last_status, fail_count, updated_date }) => ({ id, device_label, platform, standalone, status, last_success_at, last_error, last_status, fail_count, updated_date })),
    logs: logs.map(({ kind, status, http_status, error, title, at, stage }) => ({ kind, status, http_status, error, title, at, stage })),
    lastRun: lastRun ? { at: lastRun.at, detail: lastRun.detail } : null, lastClock: lastClock ? { at: lastClock.at, detail: lastClock.detail } : null,
    testReceived: !!p?.test_push_received, isAdmin, cronUrl: isAdmin && cronKey && origin() ? `${origin()}/api/public-routes/dispatch?key=${encodeURIComponent(cronKey)}` : null,
  };
});

export const calendarLink = createServerFn({ method: "POST" }).middleware([requireUser]).validator(z.object({})).handler(async ({ context }) => {
  const uid = context.user.id;
  const exp = Date.now() + 15 * 60000;
  const sig = await calSig(uid, exp);
  if (!sig) fail("行事曆匯出尚未設定完成");
  return { path: `/api/public-routes/calendar?u=${encodeURIComponent(uid)}&e=${exp}&s=${sig}` };
});
