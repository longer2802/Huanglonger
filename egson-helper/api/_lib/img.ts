import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "./db.js";

/**
 * 文章圖片用「限時簽名網址」提供：只有登入小幫手的員工拿得到網址，外流也會在 6–12 小時後失效。
 * 多頁訊息的封面圖要給 LINE 伺服器抓取、並留在聊天紀錄裡，所以封面網址的有效期較長（30–60 天）。
 * 簽名金鑰由伺服器端的 LINE_CHANNEL_SECRET 衍生，不會出現在前端。
 */
const BUCKET = 6 * 3600;

function sign(id: string, exp: number) {
  const key = process.env.LINE_CHANNEL_SECRET;
  if (!key) throw new Error("LINE_CHANNEL_SECRET 未設定");
  return createHmac("sha256", `egson-img:${key}`).update(`${id}.${exp}`).digest("base64url").slice(0, 32);
}

/** 到期時間對齊 6 小時，同一時段內網址不變，手機可以快取圖片 */
export function imageUrl(id: string, now = new Date(), bucket = BUCKET) {
  const exp = (Math.ceil(now.getTime() / 1000 / bucket) + 1) * bucket;
  return `/api/img?id=${id}&e=${exp}&s=${sign(id, exp)}`;
}

export async function handleImg(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id") ?? "", e = Number(u.searchParams.get("e")), s = u.searchParams.get("s") ?? "";
  const bad = (status: number, text: string) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(e) || s.length !== 32) return bad(400, "網址不正確");
  if (e * 1000 < Date.now()) return bad(403, "圖片網址已過期，請重新打開頁面");
  const want = Buffer.from(sign(id, e)), got = Buffer.from(s);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return bad(403, "網址不正確");
  const [row] = await db()`select mime, data from egson_article_images where id = ${id}`;
  if (!row) return bad(404, "找不到圖片");
  const data = row.data as Buffer;
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": row.mime as string,
      "Content-Length": String(data.length),
      "Cache-Control": `private, max-age=${Math.max(60, e - Math.floor(Date.now() / 1000))}`,
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

/** 由檔案開頭判斷真正格式，不相信前端說的類型 */
export function sniffImage(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}
