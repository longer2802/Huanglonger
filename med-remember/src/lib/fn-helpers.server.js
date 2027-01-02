import { first, perDay, rows } from "@/lib/care.server";

export async function saveImage(db, ownerId, kind, dataUrl) {
  if (!dataUrl) return null;
  const rec = await db.entities.MediaFile.create({ owner_id: ownerId, kind, data_url: dataUrl, bytes: dataUrl.length });
  return rec.id;
}


export async function syncPerDay(db, ownerId, med) {
  const inv = await first(db.entities.MedicationInventory, { medication_id: med.id });
  if (!inv) return;
  const scheds = await rows(db.entities.MedicationSchedule, { medication_id: med.id, status: "active" });
  const pd = scheds.reduce((n, s) => n + perDay(s, med.dose_amount), 0);
  await db.entities.MedicationInventory.update(inv.id, { per_day: Math.round(pd * 100) / 100 });
}


export async function eventsWithItems(db, ownerId, from, to) {
  const evs = await rows(db.entities.MedicationEvent, { owner_id: ownerId, date: { $gte: from, $lte: to }, status: { $ne: "cancelled" } }, { sort: "scheduled_at" });
  const items = evs.length ? await rows(db.entities.MedicationEventItem, { owner_id: ownerId, event_id: { $in: evs.map((e) => e.id) } }, { limit: 2000 }) : [];
  return evs.map((e) => ({ ...e, items: items.filter((i) => i.event_id === e.id && i.status !== "cancelled") }));
}
