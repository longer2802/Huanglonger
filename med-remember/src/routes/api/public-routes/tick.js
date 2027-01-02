import { createFileRoute } from "@tanstack/react-router";
import { verifyCaller } from "@/lib/auth-middleware";
import { armClock, nowIso, runDispatch } from "@/lib/care.server";

// Base44 Actor 定時器醒來時呼叫。以一次性 nonce 回頭向 Actor 驗證，確認請求真的來自該定時器
const verify = async ({ request, context }) => {
  const body = await request.json().catch(() => null);
  const room = String(body?.room || "");
  const nonce = String(body?.nonce || "");
  if (!/^rc-[A-Za-z0-9_-]{6,64}$/.test(room) || nonce.length < 20 || nonce.length > 100) return null;
  try {
    const ok = await context.getBase44().asServiceRole.actors.ReminderClock(room).verify({ nonce });
    return ok?.valid ? { room, ownerId: room.slice(3) } : null;
  } catch {
    return null;
  }
};

export const Route = createFileRoute("/api/public-routes/tick")({
  server: {
    middleware: [verifyCaller(verify)],
    handlers: {
      POST: async ({ request, context }) => {
        const db = context.getBase44().asServiceRole;
        const { ownerId } = context.caller;
        const origin = new URL(request.url).origin;
        const out = await runDispatch(db, { ownerId, subject: origin, budgetMs: 20000 });
        const clock = await armClock(db, ownerId, origin);
        await db.entities.AuditLog.create({ subject_owner_id: "system", actor_id: "clock", actor_name: "Actor 定時器", action: "clock_tick", detail: JSON.stringify({ ...out, next: clock.at ? new Date(clock.at).toISOString() : clock.error }).slice(0, 500), at: nowIso() });
        return Response.json({ ok: true, next: clock.at || null });
      },
    },
  },
});
