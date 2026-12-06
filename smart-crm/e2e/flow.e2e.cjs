// 核心流程端對端測試（正式資料空間，從空白開始）
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");
const BASE = process.env.BASE || "http://localhost:4173/";
const TMP = process.env.TMPDIR_E2E || "/tmp/claude-0";
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("✓", m)) : (fail++, console.log("✗", m)));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["Pixel 7"], locale: "zh-TW", timezoneId: "Asia/Taipei", acceptDownloads: true });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  const seen = (l) => l.first().waitFor({ timeout: 5000 }).then(() => true, () => false);
  const dlg = () => p.getByRole("dialog");
  const field = (scope, label) => scope.locator(".field", { has: p.locator(`span:text-is("${label}")`) }).locator("input,select,textarea").first();

  await p.goto(BASE);
  await p.getByText("今日工作").waitFor();

  // 1. 新增 A 級客戶，起算日 10 天前 → 已逾期
  await p.goto(BASE + "#/customers/new");
  await field(p, "姓名").fill("測試甲");
  await field(p, "電話").fill("0900-111-222");
  await field(p, "客戶等級").selectOption("A");
  const d10 = await p.evaluate(() => { const d = new Date(Date.now() - 10 * 864e5); return d.toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" }); });
  await field(p, "首次聯繫起算日").fill(d10);
  await p.getByRole("button", { name: "儲存" }).click();
  await p.waitForFunction(() => /#\/customers\/cus_/.test(location.hash));
  await p.getByText(/已逾期 3 天/).first().waitFor({ timeout: 5000 }).catch(() => {});
  ok(await p.getByText(/已逾期 3 天/).first().isVisible(), "A 級 7 天週期：起算 10 天前 → 已逾期 3 天");
  const custUrl = p.url();

  // 2. 未接電話不重算
  await p.getByRole("button", { name: "記錄聯繫" }).first().click();
  await field(dlg(), "聯繫結果").selectOption("未接電話");
  ok(!(await dlg().getByRole("checkbox", { name: /算作有效聯繫/ }).isChecked()), "未接電話預設不是有效聯繫");
  await dlg().getByRole("button", { name: "儲存" }).click();
  await dlg().waitFor({ state: "detached" });
  ok(await seen(p.getByText(/已逾期 3 天/)), "未接電話後仍是已逾期");

  // 3. 有效聯繫 → 下次聯繫日 = 今天 + 7
  await p.getByRole("button", { name: "記錄聯繫" }).first().click();
  await dlg().getByRole("button", { name: "儲存" }).click();
  await dlg().waitFor({ state: "detached" });
  const next7 = await p.evaluate(() => { const d = new Date(Date.now() + 7 * 864e5); const s = d.toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" }); const [y, m, dd] = s.split("-").map(Number); return `${y}/${m}/${dd}`; });
  ok(await seen(p.getByText(`下次聯繫 ${next7}`)), `有效聯繫後下次聯繫 = ${next7}`);

  // 4. 調整等級 D → 6 個月
  await p.getByRole("button", { name: "調整等級" }).click();
  await dlg().getByRole("button", { name: "D 級" }).click();
  await dlg().getByRole("button", { name: "儲存" }).click();
  await dlg().waitFor({ state: "detached" });
  ok(await seen(p.locator(".grade-D").first()), "等級改為 D");
  ok(await seen(p.getByText("A → D")), "等級歷程有 A → D");

  // 5. 新增兩個銷售機會、成交一個
  for (const n of ["機會一", "機會二"]) {
    await p.getByRole("tab", { name: /^銷售機會/ }).click();
    await p.getByRole("button", { name: "新增銷售機會" }).click();
    await field(dlg(), "機會名稱").fill(n);
    await field(dlg(), "預估金額").fill("1000");
    await dlg().getByRole("button", { name: "儲存" }).click();
    await dlg().waitFor({ state: "detached" });
  }
  ok((await p.locator(".item", { hasText: "機會" }).count()) === 2, "一位客戶兩個銷售機會");
  await p.locator(".item", { hasText: "機會一" }).click();
  await p.getByRole("button", { name: /5\s*解決方案/ }).click();
  await p.getByRole("button", { name: /3\s*需求分析/ }).click();
  await p.getByRole("button", { name: "已成交", exact: true }).click();
  await p.getByRole("button", { name: /7\s*成交見證/ }).click();
  await p.getByRole("button", { name: /8\s*要求轉介介紹/ }).click();
  await p.waitForTimeout(300);
  ok(await p.getByText("（跳階）").first().isVisible(), "歷程顯示跳階");
  ok(await p.getByText("（退回）").first().isVisible(), "歷程顯示退回");
  await p.goto(BASE + "#/reports?period=month");
  await p.getByText("成交件數").first().waitFor();
  const deals = await p.locator(".stat", { hasText: "成交件數" }).locator(".value").textContent();
  const rev = await p.locator(".stat", { hasText: /^成交金額/ }).first().locator(".value").textContent();
  ok(deals === "1" && rev.includes("1,000"), `成交見證／轉介不重複計營收（件數 ${deals}、金額 ${rev}）`);

  // 6. 拒絕行銷 → 無定聯任務，但服務任務仍在
  await p.goto(BASE + "#/customers/new");
  await field(p, "姓名").fill("測試乙");
  await field(p, "首次聯繫起算日").fill("2020-01-01");
  await p.getByRole("checkbox", { name: "客戶同意接收行銷聯繫" }).uncheck();
  await p.getByRole("button", { name: "儲存" }).click();
  await p.waitForFunction(() => /#\/customers\/cus_/.test(location.hash));
  await p.getByRole("tab", { name: /^服務案件/ }).click();
  await p.getByRole("button", { name: "新增服務案件" }).click();
  await field(dlg(), "案件主旨").fill("售後回訪");
  await field(dlg(), "優先程度").selectOption("P1");
  await dlg().getByRole("button", { name: "儲存" }).click();
  await dlg().waitFor({ state: "detached" });
  await p.goto(BASE + "#/tasks");
  await p.waitForTimeout(400);
  ok(!(await p.getByText("定聯 測試乙").count()), "拒絕行銷客戶沒有定聯任務");
  ok(await seen(p.getByText("服務 售後回訪")), "拒絕行銷客戶仍有服務任務");

  // 7. 商品＋照片，重新整理後照片仍在
  const png = path.join(TMP, "e2e-photo.png");
  { const q = await ctx.newPage(); await q.setContent('<div style="width:300px;height:200px;background:linear-gradient(#39866A,#173F35);color:#fff;font-size:40px">商品</div>'); await q.locator("div").screenshot({ path: png }); await q.close(); }
  await p.goto(BASE + "#/products/new");
  await p.locator('input[type=file][accept="image/*"]').setInputFiles(png);
  await p.locator(".thumb img").first().waitFor({ timeout: 5000 }).catch(async () => console.log("toast:", await p.locator(".toast").allTextContents()));
  await field(p, "商品名稱").fill("測試商品");
  await field(p, "價格").fill("500");
  await p.getByRole("button", { name: "儲存" }).click();
  await p.waitForFunction(() => /#\/products\/pro_/.test(location.hash));
  await p.reload();
  await p.locator("img.hero-photo").waitFor({ timeout: 5000 }).catch(() => {});
  ok(await seen(p.locator("img.hero-photo")), "重新整理後商品照片仍在");

  // 8. 重新整理後客戶資料仍在
  await p.goto(custUrl);
  await p.reload();
  ok(await seen(p.getByRole("heading", { name: "測試甲" })), "重新整理後客戶資料仍在");

  // 9. CSV 匯入：錯誤與重複
  const csv = path.join(TMP, "e2e-import.csv");
  fs.writeFileSync(csv, "姓名,電話,等級\n新客丙,0900-333-444,B\n,0900-555-666,A\n重複甲,0900111222,C\n新客丁,0900-777-888,Z\n");
  await p.goto(BASE + "#/customers");
  await p.getByRole("button", { name: "匯入" }).click();
  await dlg().locator('input[type=file]').setInputFiles(csv);
  await dlg().getByRole("button", { name: "檢查資料" }).click();
  ok(await seen(dlg().getByText("可匯入 1")), "CSV：可匯入 1 筆");
  ok(await seen(dlg().getByText("重複 1")), "CSV：偵測到與既有客戶重複");
  ok(await seen(dlg().getByText("錯誤 2")), "CSV：偵測到 2 筆錯誤");
  await dlg().getByRole("button", { name: "匯入 1 位" }).click();
  await dlg().waitFor({ state: "detached" });
  ok(await seen(p.getByText("新客丙")), "CSV 匯入成功");
  ok(!(await p.getByText("重複甲").count()), "重複資料沒有被匯入、既有客戶未被覆蓋");

  // 10. CSV 匯出（公式注入防護）
  const [down] = await Promise.all([p.waitForEvent("download"), (async () => { await p.getByRole("button", { name: "匯出" }).click(); await dlg().getByRole("button", { name: "匯出" }).click(); })()]);
  const text = fs.readFileSync(await down.path(), "utf8");
  ok(text.includes("測試甲") && text.startsWith("﻿"), "CSV 匯出含 BOM 與資料");

  // 11. 備份 → 清除 → 還原
  await p.goto(BASE + "#/backup");
  const [bk] = await Promise.all([p.waitForEvent("download"), (async () => { await p.getByRole("button", { name: "匯出完整備份" }).click(); await dlg().getByRole("button", { name: "匯出" }).click(); })()]);
  const bkPath = path.join(TMP, "e2e-backup.json");
  await bk.saveAs(bkPath);
  ok(JSON.parse(fs.readFileSync(bkPath, "utf8")).files.length >= 1, "備份檔含照片");
  await p.goto(BASE + "#/settings");
  await p.getByRole("button", { name: "清除本機所有資料" }).click();
  // 回歸測試：手機一個字一個字輸入（含注音組字）時，焦點不能被對話框搶走
  const confirmInput = dlg().getByLabel("確認文字");
  await confirmInput.click();
  const cdp = await p.context().newCDPSession(p);
  for (const comp of ["ㄑ", "ㄑㄧ", "ㄑㄧㄥ"]) await cdp.send("Input.imeSetComposition", { text: comp, selectionStart: comp.length, selectionEnd: comp.length });
  await cdp.send("Input.insertText", { text: "清" });
  for (const ch of ["除", "資", "料"]) await p.keyboard.insertText(ch);
  const focusKept = await confirmInput.evaluate((el) => document.activeElement === el);
  ok(focusKept && (await confirmInput.inputValue()) === "清除資料", "注音逐字輸入「清除資料」不會被打斷");
  ok(await dlg().getByRole("button", { name: "永久清除" }).isEnabled(), "輸入正確後可以按永久清除");
  await dlg().getByRole("button", { name: "永久清除" }).click();
  await p.getByText("今日工作").waitFor();
  await p.goto(BASE + "#/customers");
  ok(await seen(p.getByText("還沒有客戶")), "清除後沒有客戶");
  await p.goto(BASE + "#/backup");
  p.locator('input[type=file][accept*="json"]').setInputFiles(bkPath);
  await dlg().getByRole("button", { name: "還原" }).click();
  await p.getByText(/還原完成/).waitFor();
  await p.goto(BASE + "#/customers");
  ok(await seen(p.getByText("測試甲")), "還原後客戶回來");
  await p.goto(BASE + "#/products");
  await p.locator(".pcard img").first().waitFor({ timeout: 5000 }).catch(() => {});
  ok(await p.locator(".pcard img").count() >= 1, "還原後照片回來");

  // 12. 示範資料與正式資料隔離
  await p.goto(BASE + "#/backup");
  await p.getByRole("button", { name: "載入示範資料" }).click();
  await dlg().getByRole("button", { name: "載入" }).click();
  await p.waitForFunction(() => location.hash === "#/");
  await p.goto(BASE + "#/customers");
  ok(!(await p.getByText("測試甲").count()) && (await seen(p.getByText("陳示範"))), "示範空間看不到正式資料");
  await p.locator(".ws-pill").click();
  await dlg().getByRole("button", { name: "切換" }).click();
  await p.waitForFunction(() => location.hash === "#/");
  await p.locator(".ws-pill", { hasText: "正式資料" }).waitFor();
  await p.goto(BASE + "#/customers");
  ok((await seen(p.getByText("測試甲"))) && !(await p.getByText("陳示範").count()), "正式空間看不到示範資料");

  ok(errors.length === 0, "沒有 JS 錯誤 " + errors.slice(0, 3).join(" | "));
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => (console.error(e), console.log(`\n${pass} passed, ${fail} failed`), process.exit(1)));
