import { createFileRoute } from "@tanstack/react-router";
import { verifyCaller } from "@/lib/auth-middleware";
import { calSig, getSettings, rows } from "@/lib/care.server";
import { buildIcs } from "@/lib/ics";

// 行事曆匯出：只接受 App 內剛產生、15 分鐘內有效的簽章連結，不需要也不會暴露登入權杖
function safeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
const verify = async ({ request }) => {
  const q = new URL(request.url).searchParams;
  const u = q.get("u") || "", e = Number(q.get("e")), s = q.get("s") || "";
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(u) || !Number.isFinite(e) || e < Date.now() || e > Date.now() + 20 * 60000) return null;
  const want = await calSig(u, e);
  return want && safeEqual(s, want) ? { ownerId: u } : null;
};

async function handle({ request, context }) {
  const db = context.getBase44().asServiceRole;
  const { ownerId } = context.caller;
  const [meds, schedules, settings] = await Promise.all([
    rows(db.entities.Medication, { owner_id: ownerId }),
    rows(db.entities.MedicationSchedule, { owner_id: ownerId, status: "active" }),
    getSettings(db, ownerId),
  ]);
  const { ics } = buildIcs({ schedules, meds, hideNames: settings.hide_details_on_lock !== false, appUrl: new URL(request.url).origin });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": "inline; filename=\"med-remember.ics\"",
      "Cache-Control": "no-store",
    },
  });
}

export const Route = createFileRoute("/api/public-routes/calendar")({
  server: { middleware: [verifyCaller(verify)], handlers: { GET: handle } },
});
