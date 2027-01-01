import { createHmac, timingSafeEqual } from "node:crypto";

/** 測試用：LINE_CHANNEL_ACCESS_TOKEN=mock 時，訊息只記在這裡，不送出 */
export const outbox: { to: string; messages: unknown[]; kind: "push" | "reply" }[] = [];

export function verifySignature(body: string, signature: string | null) {
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret || !signature) return false;
  const expect = createHmac("sha256", secret).update(body).digest();
  let got: Buffer;
  try {
    got = Buffer.from(signature, "base64");
  } catch {
    return false;
  }
  return got.length === expect.length && timingSafeEqual(got, expect);
}

async function call(path: string, body: unknown, host = "api.line.me") {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) return { ok: false, status: 0, error: "尚未設定 LINE_CHANNEL_ACCESS_TOKEN" };
  const r = await fetch(`https://${host}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  return { ok: r.ok, status: r.status, error: r.ok ? "" : text.slice(0, 300), text };
}

export async function reply(replyToken: string, messages: unknown[]) {
  if (process.env.LINE_CHANNEL_ACCESS_TOKEN === "mock") {
    outbox.push({ to: replyToken, messages, kind: "reply" });
    return { ok: true, status: 200, error: "" };
  }
  const r = await call("/v2/bot/message/reply", { replyToken, messages });
  if (!r.ok) console.error("reply failed", r.status, r.error);
  return r;
}

/** 主動推播會用到官方帳號每月免費則數，只在必要的通知使用 */
export async function push(to: string, messages: unknown[]) {
  if (process.env.LINE_CHANNEL_ACCESS_TOKEN === "mock") {
    outbox.push({ to, messages, kind: "push" });
    return { ok: true, status: 200, error: "" };
  }
  const r = await call("/v2/bot/message/push", { to, messages });
  if (!r.ok) console.error("push failed", r.status, r.error);
  return r;
}

export async function lineApi(method: string, path: string, body?: unknown, contentType = "application/json", host = "api.line.me") {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token || token === "mock") throw new Error("尚未設定 LINE_CHANNEL_ACCESS_TOKEN");
  const r = await fetch(`https://${host}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { "Content-Type": contentType } : {}) },
    body: body === undefined ? undefined : contentType === "application/json" ? JSON.stringify(body) : (body as BodyInit),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`LINE API ${path} ${r.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

export type LineUser = { sub: string; name: string };

/** 驗證 LIFF 的 ID token，取得真正的 LINE 使用者 ID（不信任前端自己傳的 ID） */
export async function verifyIdToken(token: string): Promise<LineUser | null> {
  if (process.env.EGSON_DEV_AUTH === "1" && !process.env.VERCEL && token.startsWith("dev:")) {
    const [, sub, name] = token.split(":");
    return { sub, name: name ?? sub };
  }
  const clientId = process.env.LINE_LOGIN_CHANNEL_ID;
  if (!clientId) return null;
  const r = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ id_token: token, client_id: clientId }),
  });
  if (!r.ok) return null;
  const j = (await r.json()) as { sub?: string; name?: string };
  return j.sub ? { sub: j.sub, name: j.name ?? "" } : null;
}

export const liffUrl = (path = "") => {
  const id = process.env.VITE_LIFF_ID;
  return id ? `https://liff.line.me/${id}${path}` : "";
};
