import { createFileRoute } from "@tanstack/react-router";
import { secrets } from "base44:runtime";
import { verifyCaller } from "@/lib/auth-middleware";
import { runDispatch, nowIso } from "@/lib/care.server";

// 外部免費排程器（如 cron-job.org）每 1–5 分鐘呼叫一次：/api/public-routes/dispatch?key=CRON_KEY
function safeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
const verify = async ({ request }) => {
  const url = new URL(request.url);
  const key = url.searchParams.get("key") || request.headers.get("x-cron-key") || "";
  return safeEqual(key, secrets.get("CRON_KEY") || "") ? { type: "cron" } : null;
};

async function handle({ request, context }) {
  const db = context.getBase44().asServiceRole;
  const out = await runDispatch(db, { subject: new URL(request.url).origin, budgetMs: 22000 });
  await db.entities.AuditLog.create({ subject_owner_id: "system", actor_id: "cron", actor_name: "外部排程器", action: "dispatch_run", detail: JSON.stringify(out).slice(0, 500), at: nowIso() });
  return Response.json({ ok: true, ...out });
}

export const Route = createFileRoute("/api/public-routes/dispatch")({
  server: { middleware: [verifyCaller(verify)], handlers: { GET: handle, POST: handle } },
});
