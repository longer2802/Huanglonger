import { AppError } from "./db.js";
import { verifySignature, verifyIdToken, reply, push, liffUrl } from "./line.js";
import { actions, loadEmployee, reviewLeaveAction, isMgr, type Ctx } from "./core.js";
import { setupRichMenu } from "./richmenu.js";
import { articlesCarousel, sopCarousel, CAT_NAME, RULES_NAME, type Cat } from "./carousel.js";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

/** App（LIFF 頁面）呼叫的單一入口：POST /api/app {action, input}，以 LINE ID token 驗證身分 */
export async function handleApp(req: Request) {
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  const raw = await req.text();
  // 一般操作 64 KB；上傳圖片允許到約 1.5 MB（圖片在手機端已先壓縮到 1 MB 內）
  if (raw.length > 1600 * 1024) return json({ ok: false, error: "資料太大" }, 413);
  let body: { action?: string; input?: Record<string, unknown> };
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: "資料格式不正確" }, 400);
  }
  if (body?.action !== "uploadArticleImage" && raw.length > 64 * 1024) return json({ ok: false, error: "資料太大" }, 413);
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ ok: false, error: "請從 LINE 開啟小幫手", code: "no_token" }, 401);
  try {
    const user = await verifyIdToken(token);
    if (!user) return json({ ok: false, error: "登入已過期，請關閉後從 LINE 選單重新開啟", code: "bad_token" }, 401);
    const emp = await loadEmployee(user.sub);
    const ctx: Ctx = { user, emp, now: new Date(), origin: new URL(req.url).origin };
    const action = body.action ?? "";
    if (action === "setupRichMenu") {
      if (!emp || emp.status !== "active" || emp.role !== "owner") throw new AppError("只有老闆可以建立圖文選單", 403);
      return json({ ok: true, data: await setupRichMenu(ctx.origin) });
    }
    const fn = Object.prototype.hasOwnProperty.call(actions, action) ? actions[action] : undefined;
    if (!fn) return json({ ok: false, error: "未知的操作" }, 400);
    const input = body.input && typeof body.input === "object" ? body.input : {};
    return json({ ok: true, data: await fn(ctx, input) });
  } catch (e) {
    if (e instanceof AppError) return json({ ok: false, error: e.message, code: e.code }, e.status);
    console.error("app error", e);
    return json({ ok: false, error: "系統暫時發生錯誤，請稍後再試", code: "server" }, 500);
  }
}

type LineEvent = {
  type: string; replyToken?: string; source?: { userId?: string; type?: string };
  message?: { type: string; text?: string }; postback?: { data: string };
};

const linkMsg = (text: string, label: string, path: string) => {
  const uri = liffUrl(path);
  if (!uri) return { type: "text", text };
  return {
    type: "template", altText: text,
    template: { type: "buttons", text: text.slice(0, 160), actions: [{ type: "uri", label, uri }] },
  };
};

async function onEvent(ev: LineEvent, origin: string) {
  const uid = ev.source?.userId;
  const rt = ev.replyToken;
  if (!uid || !rt) return;
  if (ev.type === "follow") {
    const emp = await loadEmployee(uid);
    await reply(rt, [emp?.status === "active"
      ? { type: "text", text: `歡迎回來，${emp.name}！點下方選單就能打卡、請假。` }
      : linkMsg("歡迎加入艾格森小幫手！\n員工請先完成綁定，店長開通後就能打卡和請假。", "員工綁定", "/")]);
    return;
  }
  if (ev.type === "postback" && ev.postback) {
    const p = new URLSearchParams(ev.postback.data);
    const menu = p.get("menu");
    if (menu === "rules" || menu === "rewards") return void (await sendArticles(menu, uid, rt, origin));
    if (menu === "sop") return void (await sendSop(uid, rt, origin));
    if (p.get("leave")) {
      const emp = await loadEmployee(uid);
      if (!isMgr(emp)) return void (await reply(rt, [{ type: "text", text: "只有店長或老闆可以審核假單。" }]));
      try {
        const r = await reviewLeaveAction({ user: { sub: uid, name: "" }, emp, now: new Date(), origin: "" },
          { id: p.get("id"), decision: p.get("leave") });
        await reply(rt, [{ type: "text", text: `已${r.leave.status === "approved" ? "核准" : "退回"} ${r.leave.employee_name} 的${r.leave.type_name}。${r.notified ? "已通知員工。" : "⚠️ 通知員工失敗，請另外告知。"}` }]);
      } catch (e) {
        await reply(rt, [{ type: "text", text: e instanceof AppError ? e.message : "處理失敗，請改到店長後台操作。" }]);
        if (!(e instanceof AppError)) console.error(e);
      }
    }
    return;
  }
  if (ev.type === "message" && ev.message?.type === "text") {
    const t = (ev.message.text ?? "").trim();
    // 只回應固定關鍵字，其他訊息留給店長手動聊天
    if (/^(打卡|上班|下班)$/.test(t)) await reply(rt, [linkMsg("點下面按鈕開啟打卡頁面（需在店內並開啟定位）", "打卡", "/checkin")]);
    else if (/^請假$/.test(t)) await reply(rt, [linkMsg("點下面按鈕開啟請假頁面", "請假", "/leave")]);
    else if (/^(SOP|工作站|新人培訓|培訓)$/i.test(t)) await sendSop(uid, rt, origin);
    else if (/^(艾格森の小約定|艾格森的小約定|小約定|約定|制度|規範|流程)$/i.test(t)) await sendArticles("rules", uid, rt, origin);
    else if (/^(獎勵活動|獎勵|活動|獎金)$/.test(t)) await sendArticles("rewards", uid, rt, origin);
    else if (/^(選單|小幫手|help)$/i.test(t)) await reply(rt, [linkMsg(`艾格森小幫手：打卡、請假、出勤紀錄、${RULES_NAME}、獎勵活動，都在下方選單。`, "開啟小幫手", "/")]);
  }
}

/** 多頁訊息只給已開通的夥伴（內部資料，不給一般好友看） */
async function sendArticles(cat: Cat, uid: string, rt: string, origin: string) {
  const emp = await loadEmployee(uid);
  if (emp?.status !== "active") return void (await reply(rt, [linkMsg(`「${CAT_NAME[cat]}」是夥伴專屬內容，請先完成員工綁定並由店長開通。`, "員工綁定", "/")]));
  const r = await reply(rt, [await articlesCarousel(cat, origin)]);
  // 多頁訊息被 LINE 拒收時，一定要回點東西，不要讓夥伴以為壞掉（replyToken 用過就失效，改用推播）
  if (!r.ok) await push(uid, [linkMsg(`${CAT_NAME[cat]}暫時無法顯示成多頁訊息，請點下面按鈕查看。`, "查看內容", cat === "rules" ? "/rules" : "/rewards")]);
}

/** 新人培訓 SOP 多頁訊息（夥伴專屬） */
async function sendSop(uid: string, rt: string, origin: string) {
  const emp = await loadEmployee(uid);
  if (emp?.status !== "active") return void (await reply(rt, [linkMsg("「新人培訓 SOP」是夥伴專屬內容，請先完成員工綁定並由店長開通。", "員工綁定", "/")]));
  const r = await reply(rt, [sopCarousel(origin)]);
  if (!r.ok) await push(uid, [linkMsg("工作站 SOP 暫時無法顯示成多頁訊息，請點下面按鈕進入學習進度。", "進入學習進度", "/sop")]);
}

/** LINE 平台呼叫的 webhook：先驗證簽章，確定是 LINE 送來的才處理 */
export async function handleWebhook(req: Request) {
  if (req.method !== "POST") return new Response("ok");
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-line-signature"))) {
    // 常見原因：Vercel 的 LINE_CHANNEL_SECRET 跟 LINE 後台這個頻道的 Channel secret 不一樣
    console.warn("webhook bad signature", { hasSig: !!req.headers.get("x-line-signature"), len: raw.length });
    return new Response("bad signature", { status: 401 });
  }
  let events: LineEvent[] = [];
  try {
    events = (JSON.parse(raw).events ?? []) as LineEvent[];
  } catch {
    return new Response("bad json", { status: 400 });
  }
  // LINE 只接受 https 圖片網址（本機測試除外）
  const u = new URL(req.url);
  const origin = `${u.hostname === "localhost" ? u.protocol : "https:"}//${u.host}`;
  console.log("webhook events", events.map((e) => e.type).join(",") || "(verify)");
  for (const ev of events) {
    try {
      await onEvent(ev, origin);
    } catch (e) {
      console.error("webhook event error", e);
    }
  }
  return new Response("ok");
}

/** 部署後的健康檢查：只回報有沒有設定，不回傳任何金鑰內容 */
export async function handleHealth() {
  const env = (k: string) => !!process.env[k];
  let dbOk = false, dbError = "";
  try {
    const { db } = await import("./db.js");
    const [r] = await db()`select count(*)::int as n from egson_leave_types`;
    dbOk = r.n >= 0;
  } catch (e) {
    dbError = (e as Error).message.slice(0, 200);
  }
  return json({
    db: dbOk, dbError,
    LINE_CHANNEL_SECRET: env("LINE_CHANNEL_SECRET"), LINE_CHANNEL_ACCESS_TOKEN: env("LINE_CHANNEL_ACCESS_TOKEN"),
    LINE_LOGIN_CHANNEL_ID: env("LINE_LOGIN_CHANNEL_ID"), VITE_LIFF_ID: env("VITE_LIFF_ID"), ADMIN_SETUP_CODE: env("ADMIN_SETUP_CODE"),
    FIREBASE_SERVICE_ACCOUNT: env("FIREBASE_SERVICE_ACCOUNT"),
  });
}
