// 冒煙測試：載入示範資料後逐頁開啟，檢查沒有錯誤、沒有水平捲動
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE || "http://localhost:4173/";
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("✓", m)) : (fail++, console.log("✗", m)));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"], locale: "zh-TW", timezoneId: "Asia/Taipei" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(BASE);
  await p.getByText("今日工作").waitFor();
  ok(true, "首頁載入");
  await p.goto(BASE + "#/backup");
  await p.getByRole("button", { name: "載入示範資料" }).click();
  await p.getByRole("dialog").getByRole("button", { name: "載入" }).click();
  await p.getByText("示範資料", { exact: true }).first().waitFor();
  await p.waitForFunction(() => location.hash === "#/");
  await p.getByText("今日優先處理").waitFor();
  ok(await p.locator(".demo-banner").isVisible(), "已切到示範資料");
  const pages = ["#/", "#/customers", "#/tasks", "#/products", "#/reports", "#/more", "#/opportunities", "#/service", "#/calendar", "#/referrals", "#/tags", "#/backup", "#/team", "#/settings"];
  for (const h of pages) {
    await p.goto(BASE + h);
    await p.waitForTimeout(400);
    const ow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const heading = await p.locator("h1").first().textContent().catch(() => "");
    ok(ow <= 0, `${h} 無水平捲動（${ow}）${heading ? "・" + heading : ""}`);
  }
  // 客戶詳情 8 分頁
  await p.goto(BASE + "#/customers");
  await p.locator(".item").first().click();
  for (const t of ["總覽", "聯繫紀錄", "銷售機會", "服務案件", "商品推薦", "已購買商品", "人脈關係", "附件與備註"]) {
    await p.getByRole("tab", { name: new RegExp("^" + t) }).click();
    await p.waitForTimeout(150);
    const ow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(ow <= 0, `客戶分頁「${t}」無水平捲動`);
  }
  ok(errors.length === 0, "沒有 JS 錯誤 " + errors.slice(0, 3).join(" | "));
  await p.screenshot({ path: process.env.SHOT || "/tmp/claude-0/smoke.png", fullPage: false });
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => (console.error(e), process.exit(1)));
