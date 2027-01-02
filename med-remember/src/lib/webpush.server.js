// Web Push（RFC 8291 aes128gcm 加密 + RFC 8292 VAPID），只用 Web Crypto，可在 Cloudflare Workers 執行
const enc = new TextEncoder();

export function b64uToBytes(s) {
  const b = String(s).replace(/-/g, "+").replace(/_/g, "/");
  const pad = b.length % 4 ? "=".repeat(4 - (b.length % 4)) : "";
  const bin = atob(b + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function bytesToB64u(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < u.length; i++) bin += String.fromCharCode(u[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

async function hkdf(salt, ikm, info, bytes) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8));
}

/** 把 payload 加密成 aes128gcm 內容（單一 record） */
export async function encryptPayload(payload, p256dh, auth, opts = {}) {
  const uaPublic = b64uToBytes(p256dh);
  const authSecret = b64uToBytes(auth);
  if (uaPublic.length !== 65 || authSecret.length !== 16) throw new Error("訂閱金鑰格式不正確");
  const local = opts.localKeyPair || (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]));
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = opts.salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const plain = concat(enc.encode(typeof payload === "string" ? payload : JSON.stringify(payload)), new Uint8Array([2]));
  if (plain.length > 3993) throw new Error("推播內容太長");
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, plain));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

/** VAPID JWT（ES256），私鑰以 JWK 字串保存在後端 Secrets */
export async function vapidAuthHeader(endpoint, vapid) {
  const aud = new URL(endpoint).origin;
  const jwk = typeof vapid.privateJwk === "string" ? JSON.parse(vapid.privateJwk) : vapid.privateJwk;
  const key = await crypto.subtle.importKey("jwk", { ...jwk, key_ops: ["sign"], ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const header = bytesToB64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const exp = Math.floor((vapid.now ?? Date.now()) / 1000) + 12 * 3600;
  const claims = bytesToB64u(enc.encode(JSON.stringify({ aud, exp, sub: vapid.subject })));
  const data = `${header}.${claims}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(data)));
  return `vapid t=${data}.${bytesToB64u(sig)}, k=${vapid.publicKey}`;
}

/**
 * 送出一則推播。回傳 { ok, status, gone, error }
 * gone=true 代表訂閱已失效（404/410），呼叫端應停用該訂閱
 */
export async function sendWebPush(sub, payload, vapid, { ttl = 1800, urgency = "high", topic } = {}) {
  try {
    const body = await encryptPayload(payload, sub.p256dh, sub.auth);
    const headers = {
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(ttl),
      Urgency: urgency,
      Authorization: await vapidAuthHeader(sub.endpoint, vapid),
    };
    if (topic) headers.Topic = topic.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);
    const res = await fetch(sub.endpoint, { method: "POST", headers, body, signal: AbortSignal.timeout(10000) });
    const text = res.ok ? "" : (await res.text().catch(() => "")).slice(0, 300);
    return { ok: res.status >= 200 && res.status < 300, status: res.status, gone: res.status === 404 || res.status === 410, error: text || null };
  } catch (e) {
    return { ok: false, status: 0, gone: false, error: String(e?.message || e).slice(0, 300) };
  }
}

/** 產生 VAPID 金鑰（只在初次設定時使用） */
export async function generateVapidKeys() {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  return { publicKey: bytesToB64u(pub), privateJwk: JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }) };
}

/** 只允許已知的推播服務網域，避免被當成任意網址的轉送工具 */
export function isAllowedPushEndpoint(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    return [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.googleapis\.com$/, /\.notify\.windows\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.push\.services\.mozilla\.com$/].some((r) => r.test(u.hostname));
  } catch { return false; }
}
