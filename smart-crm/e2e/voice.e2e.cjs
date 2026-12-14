// 語音秘書 e2e：用模擬的 SpeechRecognition（不需要真的麥克風）驗證完整流程。
// 皆為匿名虛構資料。
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE || "http://localhost:4173/";
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("✓", m)) : (fail++, console.log("✗", m)));
const SHOTS = process.env.SHOTS || "/tmp/claude-0";

// mode: "ok" 正常辨識；"denied" 麥克風被拒；"none" 瀏覽器不支援
const fakeSpeech = (mode) => {
  window.__next = "";
  window.speechSynthesis && (window.speechSynthesis.speak = (u) => setTimeout(() => u.onend && u.onend(), 10));
  if (mode === "none") {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined });
    return;
  }
  class FakeRec {
    start() {
      window.__listening = true;
      if (mode === "denied") setTimeout(() => (this.onerror && this.onerror({ error: "not-allowed" }), this.onend && this.onend()), 50);
      else setTimeout(() => this.onresult && this.onresult({ results: [Object.assign([{ transcript: "…" }], { isFinal: false })] }), 50);
    }
    stop() {
      window.__listening = false;
      const t = window.__next;
      setTimeout(() => {
        if (t) this.onresult && this.onresult({ results: [Object.assign([{ transcript: t }], { isFinal: true })] });
        this.onend && this.onend();
      }, 30);
    }
    abort() {
      window.__listening = false;
      setTimeout(() => this.onend && this.onend(), 10);
    }
  }
  window.SpeechRecognition = FakeRec;
  window.webkitSpeechRecognition = FakeRec;
};

(async () => {
  const b = await chromium.launch();
  const mk = async (mode) => {
    const ctx = await b.newContext({ ...devices["iPhone 13"], locale: "zh-TW", timezoneId: "Asia/Taipei" });
    await ctx.addInitScript(fakeSpeech, mode);
    const p = await ctx.newPage();
    p.errors = [];
    p.on("pageerror", (e) => p.errors.push(String(e)));
    p.on("console", (m) => m.type() === "error" && p.errors.push(m.text()));
    return p;
  };
  const seen = (loc, t = 4000) => loc.first().waitFor({ timeout: t }).then(() => true, () => false);
  const noHScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth <= 0);

  // ---------- 正常語音流程 ----------
  const p = await mk("ok");
  const sheet = () => p.getByRole("dialog");
  const speakText = async (t) => {
    await sheet().getByRole("button", { name: "開始說話" }).click();
    await p.waitForFunction(() => window.__listening === true);
    await p.evaluate((x) => (window.__next = x), t);
    await sheet().getByRole("button", { name: "停止聆聽" }).click();
    await p.waitForFunction(() => window.__listening === false);
    await p.waitForTimeout(250);
  };
  await p.goto(BASE);
  await p.getByText("今日工作").waitFor();
  ok(await p.getByRole("button", { name: "開始語音助理" }).isVisible(), "首頁有大型語音按鈕");
  for (const q of ["語音建立客戶", "語音定聯紀錄", "語音客戶服務", "語音行程安排"]) ok(await p.getByRole("button", { name: q }).isVisible(), `首頁快捷：${q}`);
  const nav = await p.locator(".bottomnav > *").allTextContents();
  ok(JSON.stringify(nav.map((x) => x.replace(/\d+/g, ""))) === JSON.stringify(["首頁", "客戶", "語音助理", "任務", "更多"]), "底部選單：首頁／客戶／語音助理／任務／更多 " + nav.join(","));
  ok((await p.locator(".topbar .brand").textContent()).includes("智能客戶管理系統CRM"), "App 名稱已改為 智能客戶管理系統CRM");
  ok((await p.title()) === "智能客戶管理系統CRM", "網頁標題已改名");
  await p.screenshot({ path: `${SHOTS}/voice-home.png` });

  await p.getByRole("button", { name: "開始語音助理" }).click();
  await sheet().waitFor();
  await sheet().getByRole("button", { name: "開始說話" }).click();
  ok(await seen(p.getByText("使用語音辨識前請先確認")), "第一次使用先顯示隱私同意說明");
  await p.getByRole("button", { name: "我了解，使用語音辨識" }).click();
  await p.waitForFunction(() => window.__listening === true);
  ok(await seen(p.getByText("聆聽中")), "狀態：聆聽中");
  await p.evaluate(() => (window.__next = "新增王志明，45歲，企業主，朋友介紹，想規劃退休。"));
  await sheet().getByRole("button", { name: "停止聆聽" }).click();
  ok(await seen(sheet().getByText("年齡：45")), "案例1：整理出年齡 45");
  ok(await seen(sheet().getByText("需求：退休規劃")), "案例1：整理出需求 退休規劃");
  ok(await seen(sheet().getByText(/等待補充|等待確認/)), "狀態：等待確認姓名（尚未寫入）");
  await speakText("他每個月預算兩萬元，下週三要見面。");
  ok(await seen(sheet().getByText(/每月 20,000 元/)), "案例2：延續上下文，預算每月 20,000");
  ok(await seen(sheet().getByText(/時間待確認/)), "案例2：下週三沒有時間 → 時間待確認");
  await speakText("不是兩萬，是一萬五。");
  ok(await seen(sheet().getByText(/每月 15,000 元/)), "案例3：金額修正為 15,000");
  ok(!(await sheet().getByText(/每月 20,000 元/).count()), "案例3：舊金額已移除");
  ok(await noHScroll(p), "語音面板無水平捲動");
  await p.screenshot({ path: `${SHOTS}/voice-confirm.png` });
  const btn = sheet().getByRole("button", { name: /確認儲存/ });
  ok(await seen(sheet().getByText("請確認姓名用字")), "新客戶：先顯示姓名用字確認（同音字）");
  ok(await btn.isDisabled(), "姓名確認前不能按確認儲存");
  await sheet().getByRole("button", { name: "姓名正確：王志明" }).click();
  ok(await seen(sheet().getByText(/好，客戶是「王志明」/)), "確認姓名後才進入下一步");
  await Promise.all([btn.click({ timeout: 3000 }).catch(() => {}), btn.click({ force: true, timeout: 3000 }).catch(() => {})]);
  ok(await seen(sheet().getByText("已儲存", { exact: true })), "確認後儲存成功");
  await p.screenshot({ path: `${SHOTS}/voice-done.png` });
  // 刪掉了嗎？到客戶列表看只有一位
  await sheet().getByRole("button", { name: "關閉", exact: true }).click();
  await p.goto(BASE + "#/customers");
  await p.getByText("王志明").first().waitFor();
  ok((await p.locator(".item", { hasText: "王志明" }).count()) === 1, "案例12：連按確認也只建立一位客戶");
  await p.locator(".item", { hasText: "王志明" }).click();
  ok(await seen(p.getByText(/主要需求/)), "客戶詳情：簡化摘要");
  for (const q of ["語音紀錄", "電話聯繫", "新增服務", "安排行程"]) ok(await p.locator(".cust-actions4").getByText(q).isVisible(), `客戶詳情按鈕：${q}`);
  ok(await seen(p.getByText(/行程 .*12\/09|行程 2026\/12\/09|（時間待確認）/)), "客戶摘要顯示下週三行程");
  ok(await noHScroll(p), "客戶詳情無水平捲動");
  await p.screenshot({ path: `${SHOTS}/voice-customer.png` });

  // 客戶頁開語音：自動帶入客戶；未接電話不重置
  await p.locator(".cust-actions4").getByText("語音紀錄").click();
  await sheet().waitFor();
  ok(await seen(sheet().getByRole("heading", { name: "語音定聯紀錄" })), "從客戶頁開啟語音定聯");
  await speakText("今天打電話給他，但是沒有接。");
  ok(await seen(sheet().getByText(/客戶：王志明/)), "自動帶入目前客戶");
  ok(await seen(sheet().getByText(/未接電話/)), "案例4：結果＝未接電話");
  ok(await seen(sheet().getByText(/不會重置/)), "案例4：提示不會重置定聯週期");
  await sheet().getByRole("button", { name: /確認儲存/ }).click();
  await seen(sheet().getByText("已儲存", { exact: true }));
  await sheet().getByRole("button", { name: "撤銷這次操作" }).click();
  ok(await seen(p.getByText("已撤銷剛剛的語音操作")), "可以撤銷最近一次語音操作");
  await sheet().getByRole("button", { name: "關閉", exact: true }).click();
  await p.getByRole("tab", { name: /^聯繫紀錄/ }).click();
  ok(await seen(p.getByText("還沒有聯繫紀錄").or(p.getByText("尚無聯繫紀錄"))), "撤銷後聯繫紀錄已移除");

  // 兩位王先生 → 詢問
  await p.goto(BASE + "#/customers/new");
  await p.locator(".field", { has: p.locator('span:text-is("姓名")') }).locator("input").first().fill("王建明");
  await p.locator(".field", { has: p.locator('span:text-is("縣市")') }).locator("input,select").first().fill("高雄").catch(async () => {});
  await p.locator(".field", { has: p.locator('span:text-is("電話")') }).locator("input").first().fill("0900-000-321");
  await p.getByRole("button", { name: "儲存" }).click();
  await p.waitForFunction(() => /#\/customers\/cus_/.test(location.hash), null, { timeout: 5000 }).catch(async () => console.log("form errors:", await p.locator(".errorbox").allTextContents()));
  await p.goto(BASE);
  await p.getByRole("button", { name: "語音定聯紀錄" }).click();
  await sheet().waitFor();
  await sheet().getByRole("textbox", { name: "文字輸入" }).fill("今天跟王先生見面聊退休規劃");
  await sheet().getByRole("button", { name: "送出文字" }).click();
  const q9 = await seen(sheet().getByText("請問是哪一位？"));
  if (!q9) console.log("dialog:", (await sheet().innerText()).slice(0, 400), "| customers:", await p.evaluate(() => document.title));
  ok(q9, "案例9：兩位王先生會先詢問");
  ok((await sheet().getByRole("button", { name: /確認儲存/ }).isDisabled()), "案例9：選定前不能儲存");
  await sheet().getByRole("button", { name: /王志明/ }).first().click();
  ok(await seen(sheet().getByText(/客戶：王志明/)), "案例9：選定後帶入");
  await sheet().getByRole("button", { name: "關閉", exact: true }).click();

  // 查詢：只依實際資料
  await p.getByRole("button", { name: "開始語音助理" }).click();
  await sheet().getByRole("textbox", { name: "文字輸入" }).fill("幫我看看今天有哪些A級客戶需要聯繫");
  await sheet().getByRole("textbox", { name: "文字輸入" }).press("Enter");
  const a10 = await seen(sheet().getByText(/A 級客戶：\d+ 位/));
  if (!a10) console.log("dialog10:", (await sheet().innerText()).slice(0, 500));
  ok(a10, "案例10：A 級查詢依實際資料回答");
  await sheet().getByRole("button", { name: "關閉", exact: true }).click();

  // 商品語音建檔
  await p.goto(BASE + "#/products/new");
  await p.getByRole("textbox", { name: "商品口述內容" }).fill("商品名稱是安心醫療險，類別保險，每月保費一千五百元，優點是住院有日額，缺點是有等待期，適合新手父母");
  await p.getByRole("button", { name: "整理成欄位" }).click();
  ok(await seen(p.getByText(/商品名稱.*安心醫療險/)), "商品語音建檔：整理出商品名稱");
  await p.getByRole("button", { name: "填入勾選的欄位" }).click();
  ok((await p.locator(".field", { has: p.locator('span:text-is("商品名稱")') }).locator("input").inputValue()) === "安心醫療險", "商品語音建檔：填入表單（仍需按儲存）");
  ok(p.errors.length === 0, "沒有 JS 錯誤 " + p.errors.slice(0, 3).join(" | "));

  // ---------- 語音建立客戶：逐題引導、姓名同音字、數字不明確再問 ----------
  {
    const g = await mk("ok");
    await g.goto(BASE);
    await g.getByRole("button", { name: "語音建立客戶" }).first().click();
    const dlg = g.getByRole("dialog");
    await dlg.waitFor();
    const sayG = async (t) => {
      await dlg.getByRole("button", { name: "開始說話" }).click();
      const consentBtn = g.getByRole("button", { name: "我了解，使用語音辨識" });
      if (await consentBtn.isVisible().catch(() => false)) {
        await consentBtn.click();
      }
      await g.waitForFunction(() => window.__listening === true);
      await g.evaluate((x) => (window.__next = x), t);
      await dlg.getByRole("button", { name: "停止聆聽" }).click();
      await g.waitForFunction(() => window.__listening === false);
      await g.waitForTimeout(250);
    };
    const typeG = async (t) => {
      await dlg.getByRole("textbox", { name: "文字輸入" }).fill(t);
      await dlg.getByRole("button", { name: "送出文字" }).click();
      await g.waitForTimeout(150);
    };
    const lastAi = () => dlg.locator(".bubble-ai").last().innerText();
    ok(await seen(dlg.getByText(/第 1／12 題：姓名/)), "引導建檔：顯示題目進度");
    await sayG("程志偉");
    ok(await seen(dlg.getByLabel("確認姓名用字")), "引導建檔：姓名顯示同音字卡片");
    ok(await seen(dlg.getByRole("button", { name: "第 1 個字改成「陳」" })), "姓氏列出同音字（程→陳）");
    ok(await seen(dlg.getByRole("button", { name: "第 3 個字改成「瑋」" })), "名字列出同音字（偉→瑋）");
    await dlg.getByRole("button", { name: "第 1 個字改成「陳」" }).click();
    await dlg.getByRole("button", { name: "第 3 個字改成「瑋」" }).click();
    ok(await seen(dlg.getByRole("button", { name: "姓名正確：陳志瑋" })), "點選後姓名更新為陳志瑋");
    ok(await noHScroll(g), "同音字卡片無水平捲動");
    await g.screenshot({ path: `${SHOTS}/voice-intake-name.png` });
    await dlg.getByRole("button", { name: "姓名正確：陳志瑋" }).click();
    ok(await seen(dlg.getByText(/先生還是小姐/)), "確認姓名後問稱謂");
    await sayG("先生");
    await sayG("零九零零零零零一二");
    ok(/9 碼/.test(await lastAi()), "電話碼數不對會再問一次");
    await sayG("零九零零 零零零 一二三");
    ok(/0900-000-123.*對嗎/.test(await lastAi()), "電話唸回來請使用者確認");
    await sayG("對");
    await typeG("跟電話一樣");
    await sayG("三十幾歲");
    ok(/不太明確/.test(await lastAi()), "年齡不明確（三十幾歲）會再問");
    await sayG("三月五號");
    ok(/哪一年/.test(await lastAi()), "只說月日會再問年份");
    await sayG("民國75年");
    ok(/1986 年 3 月 5 日/.test(await lastAi()), "生日換算西元並請確認");
    await sayG("對");
    for (const t of ["業務", "新北", "未婚", "活動認識", "想規劃退休"]) await sayG(t);
    await sayG("兩三萬");
    ok(/範圍/.test(await lastAi()), "預算是範圍（兩三萬）會再問");
    await sayG("每月兩萬");
    await sayG("跳過");
    ok(await seen(dlg.getByText("新增客戶：陳志瑋")), "問完後出現確認卡片");
    for (const t of ["電話：0900-000-123", "生日：1986-03-05", "城市：新北", "LINE：0900000123"]) ok(await seen(dlg.getByText(t)), `確認卡片：${t}`);
    await g.screenshot({ path: `${SHOTS}/voice-intake-review.png` });
    await dlg.getByRole("button", { name: /確認儲存/ }).click();
    ok(await seen(dlg.getByText("已儲存", { exact: true })), "引導建檔：儲存成功");
    ok(g.errors.length === 0, "沒有 JS 錯誤（引導建檔）" + g.errors.slice(0, 3).join(" | "));
  }

  // ---------- 麥克風被拒 → 文字輸入照常 ----------
  const q = await mk("denied");
  await q.goto(BASE);
  await q.getByRole("button", { name: "開始語音助理" }).click();
  await q.getByRole("dialog").getByRole("button", { name: "開始說話" }).click();
  await q.getByRole("button", { name: "我了解，使用語音辨識" }).click();
  ok(await seen(q.getByText(/沒有麥克風權限/)), "案例11：麥克風權限被拒有清楚提示");
  await q.getByRole("dialog").getByRole("textbox", { name: "文字輸入" }).fill("新增林小華，朋友介紹，想存教育基金");
  await q.getByRole("dialog").getByRole("button", { name: "送出文字" }).click();
  ok(await seen(q.getByRole("dialog").getByText("需求：教育基金")), "案例11：改用文字輸入仍可整理");
  await q.getByRole("dialog").getByRole("button", { name: "姓名正確：林小華" }).click();
  await q.getByRole("dialog").getByRole("button", { name: /確認儲存/ }).click();
  ok(await seen(q.getByRole("dialog").getByText("已儲存", { exact: true })), "案例11：文字輸入可儲存");

  // ---------- 不支援語音辨識的瀏覽器 ----------
  const r = await mk("none");
  await r.goto(BASE);
  await r.getByRole("button", { name: "開始語音助理" }).click();
  await r.getByRole("dialog").getByRole("button", { name: "開始說話" }).click();
  ok(await seen(r.getByText(/不支援語音辨識/)), "不支援語音辨識時提示改用鍵盤聽寫／文字");
  ok(q.errors.length === 0 && r.errors.length === 0, "沒有 JS 錯誤（備援情境）" + [...q.errors, ...r.errors].slice(0, 3).join(" | "));

  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => (console.error(e), process.exit(1)));
