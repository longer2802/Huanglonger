import { createFileRoute } from "@tanstack/react-router";
import { secrets } from "base44:runtime";

// LINE Messaging API Webhook（預留）：未設定 Channel Secret 時回覆「尚未串接」，不影響 PWA 推播
async function validSignature(body, signature, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  const expected = btoa(String.fromCharCode(...mac));
  if (!signature || expected.length !== signature.length) return false;
  let x = 0;
  for (let i = 0; i < expected.length; i++) x |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return x === 0;
}

export const Route = createFileRoute("/api/public-routes/line-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = secrets.get("LINE_CHANNEL_SECRET");
        if (!secret) return Response.json({ status: "尚未串接", message: "LINE_CHANNEL_SECRET 尚未設定" }, { status: 503 });
        const body = await request.text();
        if (!(await validSignature(body, request.headers.get("x-line-signature"), secret))) return Response.json({ error: "簽章驗證失敗" }, { status: 401 });
        // 目前只確認簽章與接收事件；帳號綁定與訊息回覆待取得正式憑證後實作
        const events = JSON.parse(body || "{}").events || [];
        return Response.json({ ok: true, received: events.length });
      },
    },
  },
});
