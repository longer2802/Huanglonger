// 端對端測試（iPhone 13 尺寸）。只用匿名測試資料。
// 用法：npx vite preview --port 4174 & ；BASE=http://localhost:4174/ node e2e/app.e2e.cjs
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE || "http://localhost:4174/";
let pass = 0;
let fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("✓", m)) : (fail++, console.log("✗", m)));

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"], acceptDownloads: true });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const dlg = () => p.getByRole("dialog");
  const seen = (l) => l.first().waitFor({ timeout: 5000 }).then(() => true, () => false);
  const noOverflow = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const go = async (h) => {
    await p.goto(BASE + "#" + h);
    await p.waitForTimeout(150);
  };

  await go("/");
  ok(await seen(p.getByText("歡迎使用進銷存")), "第一次開啟顯示引導");

  // 1. 建立位置、供應商、產品（全部從介面操作）
  await go("/locations");
  for (const n of ["工作台", "冰箱區"]) {
    await p.getByRole("button", { name: "新增區塊" }).click();
    await dlg().getByLabel("區塊名稱").fill(n);
    await dlg().getByRole("button", { name: "儲存" }).click();
    await dlg().waitFor({ state: "detached" });
  }
  ok((await p.locator(".item-name").allTextContents()).join() === "工作台,冰箱區", "新增兩個庫存位置");
  await p.getByRole("button", { name: "冰箱區 往上" }).click();
  await p.waitForTimeout(150);
  ok((await p.locator(".item-name").allTextContents()).join() === "冰箱區,工作台", "位置可以調整順序");

  await go("/suppliers");
  await p.getByRole("button", { name: "新增供應商" }).click();
  await dlg().getByLabel("供應商名稱").fill("測試蔬果行");
  await dlg().getByLabel("電話").fill("0900-000-101");
  await dlg().getByLabel("統編").fill("123");
  await dlg().getByLabel("送貨時間").fill("每天上午");
  await dlg().getByLabel("最低配送金額").fill("1000");
  await dlg().getByRole("button", { name: "儲存" }).click();
  ok(await seen(p.getByText("統編應為 8 位數字")), "統編不是 8 碼會提醒");
  await dlg().getByLabel("統編").fill("12345678");
  await dlg().getByRole("button", { name: "儲存" }).click();
  await dlg().waitFor({ state: "detached" });
  ok(await seen(p.getByText("低消 $1,000")), "供應商顯示最低配送金額");

  const addProduct = async (o) => {
    await go("/products");
    await p.getByRole("button", { name: "新增產品" }).click();
    if (o.cat) await dlg().getByRole("radio", { name: o.cat }).click();
    await dlg().getByLabel("產品名稱").fill(o.name);
    await dlg().getByLabel("單位").fill(o.unit);
    await dlg().getByLabel("目前庫存").fill(String(o.stock));
    await dlg().getByLabel("進貨單價（元）").fill(String(o.price));
    await dlg().getByLabel("供應商").selectOption({ label: "測試蔬果行" });
    await dlg().getByLabel("庫存位置").selectOption({ label: o.loc });
    await dlg().getByLabel("最低警告量").fill(String(o.min));
    await dlg().getByLabel("建議補到量").fill(String(o.par));
    if (o.pack) await dlg().getByLabel("叫貨包裝量").fill(String(o.pack));
    await dlg().getByRole("button", { name: "儲存" }).click();
    await dlg().waitFor({ state: "detached" });
  };
  await addProduct({ name: "測試高麗菜", unit: "顆", stock: 2, price: 40, loc: "冰箱區", min: 3, par: 10 });
  await addProduct({ name: "測試餐盒", unit: "條", stock: 8, price: 100, loc: "工作台", min: 2, par: 10, pack: 5, cat: "耗材" });
  ok((await p.locator(".item").count()) === 2, "新增兩項產品");
  await p.getByRole("button", { name: /耗材 1/ }).click();
  ok((await p.locator(".item").count()) === 1 && (await seen(p.getByText("測試餐盒"))), "依耗材分類篩選");

  // 2. 儀表板
  await go("/");
  ok((await p.locator(".stat").nth(0).innerText()).includes("$880"), "總庫存價值 = 2×40 + 8×100 = $880");
  ok((await p.locator(".stat").nth(2).innerText()).includes("1"), "低庫存 1 項");
  ok(await seen(p.getByText("建議叫 8")), "低庫存建議叫貨 8");

  // 3. 進貨：搜尋廠商、+/-、改單價（調漲）、最低配送提醒、確認、復原
  await p.locator(".stat-warn").click();
  await p.waitForURL(/#\/in/);
  ok((await p.getByLabel("測試高麗菜 數量").inputValue()) === "8", "從低庫存點進來自動帶入建議量");
  ok((await p.locator(".item").count()) === 1, "從低庫存進來只列低庫存");
  await p.getByRole("button", { name: "全部" }).click();
  await p.getByLabel("搜尋產品、廠商或位置").fill("工作台");
  ok((await p.locator(".item").count()) === 1, "可用位置搜尋");
  await p.getByLabel("搜尋產品、廠商或位置").fill("蔬果");
  ok((await p.locator(".item").count()) === 2, "可用廠商搜尋");
  await p.getByLabel("搜尋產品、廠商或位置").fill("");
  await p.getByRole("button", { name: "測試高麗菜 減 1" }).click();
  await p.getByRole("button", { name: "測試高麗菜 減 1" }).click();
  ok((await p.getByLabel("測試高麗菜 數量").inputValue()) === "6", "− 按鈕減少數量");
  await p.getByRole("button", { name: "測試餐盒 加 5" }).click();
  ok((await p.getByLabel("測試餐盒 數量").inputValue()) === "5", "+ 按鈕依包裝量增加");
  await p.getByLabel("測試高麗菜 本次單價").fill("45");
  ok(await seen(p.getByText("調漲")), "單價提高時標示調漲");
  ok(await seen(p.locator(".bar").getByText("$770")), "合計 6×45 + 5×100 = $770");
  await p.getByRole("button", { name: "確認進貨" }).click();
  ok(await seen(dlg().getByText("未達最低配送金額 $1,000")), "未達最低配送金額會提醒");
  await dlg().getByRole("button", { name: "確認入庫" }).click();
  ok(await seen(p.getByText("已進貨 2 項")), "確認進貨");
  await go("/products");
  ok(await seen(p.getByText("8 顆")) && (await seen(p.getByText("13 條"))), "進貨後庫存增加");
  await go("/");
  ok(await seen(p.getByText(/\$40 → \$45/)), "調漲紀錄出現在儀表板");

  // 4. 銷貨：依位置點貨扣庫存，不能超過庫存，復原
  await go("/out");
  await p.getByRole("tab", { name: "冰箱區" }).click();
  ok((await p.locator(".item").count()) === 1 && (await seen(p.getByText("測試高麗菜"))), "冰箱區只顯示冰箱的產品");
  await p.getByRole("button", { name: "測試高麗菜 加 1" }).click();
  await p.getByRole("button", { name: "測試高麗菜 加 1" }).click();
  ok(await seen(p.getByText("扣完剩")), "顯示扣完剩下的數量");
  await p.getByLabel("測試高麗菜 數量").fill("99");
  ok((await p.getByLabel("測試高麗菜 數量").inputValue()) === "8", "不能扣超過庫存（自動改成庫存 8）");
  await p.getByLabel("測試高麗菜 數量").fill("2");
  await p.locator("h1").click();
  await p.getByRole("button", { name: "確認扣庫存" }).click();
  ok(await seen(p.getByText("冰箱區：已扣 1 項庫存")), "確認扣庫存");
  await p.locator(".toast", { hasText: "冰箱區" }).getByRole("button", { name: "復原" }).click();
  ok(await seen(p.getByText("已復原這次扣庫存")), "可以立刻復原");
  await p.getByRole("button", { name: "測試高麗菜 加 1" }).click();
  await p.getByRole("button", { name: "確認扣庫存" }).click();
  await p.getByText("冰箱區：已扣 1 項庫存").waitFor();
  await go("/products");
  ok(await seen(p.getByText("7 顆")), "扣庫存後 8 → 7（復原的那次沒有扣）");

  // 新增區塊（從銷貨頁）＋ 注音輸入不被打斷
  await go("/out");
  await p.getByRole("button", { name: "新增區塊" }).click();
  const inp = dlg().getByLabel("區塊名稱");
  await inp.click();
  const cdp = await ctx.newCDPSession(p);
  for (const c of ["ㄎ", "ㄎㄨ", "ㄎㄨˋ"]) await cdp.send("Input.imeSetComposition", { text: c, selectionStart: c.length, selectionEnd: c.length });
  await cdp.send("Input.insertText", { text: "庫" });
  await p.keyboard.insertText("房");
  ok((await inp.inputValue()) === "庫房" && (await inp.evaluate((e) => document.activeElement === e)), "對話框注音輸入不會被打斷");
  await dlg().getByRole("button", { name: "新增" }).click();
  ok(await seen(p.getByRole("tab", { name: "庫房", selected: true })), "銷貨頁可直接新增區塊並切換過去");

  // 5. 進銷分析
  await go("/analysis");
  const today = await p.locator(".tbl tbody tr").first().innerText();
  ok(/\t11\t1\t/.test(today), "每日分析：今天進貨 11（6+5）、銷貨 1（復原的不算）");
  await p.getByRole("tab", { name: "每週" }).click();
  ok((await p.locator(".tbl").first().locator("tbody tr").count()) === 8, "每週顯示 8 週");
  await p.getByRole("tab", { name: "每月" }).click();
  ok((await p.locator(".tbl").first().locator("tbody tr").count()) === 6, "每月顯示 6 個月");
  ok(await seen(p.getByText("各產品明細")) && (await seen(p.locator(".tbl").nth(1).getByText("測試高麗菜"))), "各產品明細");

  // 6. 盤點：修改庫存 → 盤點調整紀錄；異動紀錄
  await go("/products");
  await p.getByText("測試餐盒").click();
  await dlg().getByLabel("目前庫存").fill("12");
  await dlg().getByRole("button", { name: "儲存" }).click();
  await p.getByRole("dialog", { name: "修改目前庫存" }).getByRole("button", { name: "確認修改" }).click();
  await p.getByRole("dialog").waitFor({ state: "detached" });
  await go("/log");
  ok(await seen(p.locator(".tag-adjust")), "修改庫存記錄為盤點");
  ok((await p.locator(".item.log").count()) === 3, "異動紀錄：進貨、銷貨、盤點共 3 筆（復原的不算）");

  // 7. 設定：高波動條件 → 改 1 次就列入
  await go("/settings");
  await p.getByLabel("次數").fill("1");
  await p.getByRole("button", { name: "儲存" }).first().click();
  ok(await seen(p.getByText("天數至少 1 天、次數至少 2 次")), "高波動次數至少 2");
  await p.getByLabel("次數").fill("2");
  await p.getByRole("button", { name: "儲存" }).first().click();
  await p.getByText("已儲存").waitFor();

  // 8. 備份 → 清除 → 匯入
  await go("/");
  ok(await seen(p.getByText("還沒備份過資料")), "總覽提醒還沒備份");
  await go("/more");
  ok(await seen(p.getByText("還沒備份過，建議現在匯出")), "更多頁第一項是備份・匯出・匯入");
  await go("/settings");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "匯出備份" }).click()]);
  const path = await dl.path();
  ok(/^inventory-backup-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), "匯出備份檔（英文檔名，各種瀏覽器都能正確存檔）");
  await p.getByRole("button", { name: "清除這台裝置上的全部資料" }).click();
  await dlg().getByRole("button", { name: "全部清除" }).click();
  await p.getByRole("dialog", { name: "再確認一次" }).getByRole("button", { name: "確定清除" }).click();
  await p.getByText("已清除").waitFor();
  await go("/");
  ok(await seen(p.getByText("歡迎使用進銷存")), "清除後回到空白");
  await go("/settings");
  ok(await seen(p.getByText(/上次備份：\d+\/\d+（今天）/)), "顯示上次備份日期");
  await p.getByLabel("選擇備份檔").setInputFiles(path);
  await dlg().getByRole("button", { name: "匯入" }).click();
  await p.getByText("匯入完成").waitFor();
  await go("/products");
  ok((await seen(p.getByText("測試高麗菜"))) && (await seen(p.getByText("12 條"))), "匯入後資料回來");
  await p.reload();
  ok(await seen(p.getByText("測試高麗菜")), "重新整理資料仍在");
  await go("/");
  ok(!(await p.getByText("還沒備份過資料").isVisible()), "備份後總覽不再提醒");

  // 8b. Excel 表格：匯出 → 修改 → 匯入
  await go("/settings");
  const fs = require("fs");
  const [dp] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "匯出產品" }).click()]);
  ok(/^products-\d{4}-\d{2}-\d{2}\.csv$/.test(dp.suggestedFilename()), "匯出產品表格（CSV）");
  const csvText = fs.readFileSync(await dp.path(), "utf8");
  ok(csvText.startsWith("\uFEFF產品名稱,分類,單位,目前庫存") && csvText.includes("測試高麗菜"), "表格有 BOM（Excel 中文不亂碼）與產品資料");
  for (const [btn, re] of [["匯出供應商", /^suppliers-/], ["匯出進銷紀錄", /^movements-/]]) {
    const [x] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: btn }).click()]);
    ok(re.test(x.suggestedFilename()), btn);
  }
  const edited = csvText.replace(/^(測試餐盒,耗材,條,)12,/m, "$120,") + "測試醬油,食材,瓶,5,150,測試蔬果行,庫房,2,6,,,\r\n";
  const csvPath = require("path").join(require("os").tmpdir(), "inv-e2e-products.csv");
  fs.writeFileSync(csvPath, edited);
  await p.getByLabel("選擇表格檔").setInputFiles(csvPath);
  ok(await seen(dlg().getByText(/新增 1 項、更新 2 項產品/)), "匯入前顯示摘要");
  await dlg().getByRole("button", { name: "匯入" }).click();
  await p.getByText("已匯入：新增 1、更新 2").waitFor();
  await go("/products");
  ok((await seen(p.getByText("測試醬油"))) && (await seen(p.getByText("20 條"))), "匯入表格：新增產品、更新庫存");
  await go("/log");
  ok(await seen(p.getByText(/測試餐盒 \+8條/)), "表格改庫存記為盤點調整");
  fs.writeFileSync(csvPath, "產品名稱,分類\r\n壞資料,飲料\r\n");
  await go("/settings");
  await p.getByLabel("選擇表格檔").setInputFiles(csvPath);
  ok(await seen(p.getByText("第 2 列分類只能填「食材」或「耗材」：飲料")), "表格有錯會指出第幾列");

  // 9. 範例資料：高波動
  await p.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase("inventory-app"); q.onsuccess = q.onerror = q.onblocked = r; }));
  const p2 = await ctx.newPage();
  p2.on("pageerror", (e) => errors.push(String(e)));
  await p.close();
  await p2.goto(BASE);
  ok(!(await p2.getByText("範例資料").count()), "首頁不再有範例資料按鈕");
  // 範例資料只存在測試程式裡：用 esbuild 產生一份備份檔，從「匯入備份檔」載入
  const os = require("os"), pathm = require("path"), cp = require("child_process");
  const demoJs = pathm.join(os.tmpdir(), "inv-e2e-demo.cjs");
  cp.execFileSync("npx", ["esbuild", pathm.join(__dirname, "../src/test/demo.ts"), "--bundle", "--platform=node", "--format=cjs", "--log-level=error", "--outfile=" + demoJs]);
  const demoPath = pathm.join(os.tmpdir(), "inv-e2e-demo.json");
  fs.writeFileSync(demoPath, require(demoJs).demoBackup());
  await p2.goto(BASE + "#/settings");
  await p2.getByLabel("選擇備份檔").setInputFiles(demoPath);
  await p2.getByRole("dialog").getByRole("button", { name: "匯入" }).click();
  await p2.getByText("匯入完成").waitFor();
  await p2.goto(BASE + "#/");
  ok(await p2.getByText("高麗菜").first().waitFor().then(() => true, () => false), "匯入範例備份檔");
  ok(await p2.locator(".tag", { hasText: "高波動" }).first().isVisible(), "範例：一個月內異動 3 次的高麗菜列為高波動");

  // 10. 每頁都沒有水平溢出
  for (const h of ["/", "/in", "/out", "/products", "/analysis", "/more", "/suppliers", "/locations", "/log", "/settings"]) {
    await p2.goto(BASE + "#" + h);
    await p2.waitForTimeout(200);
    ok(await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${h} 手機寬度沒有水平溢出`);
  }
  await p2.goto(BASE + "#/in");
  await p2.getByRole("button", { name: "帶入建議量" }).click();
  ok((await p2.locator(".item.picked").count()) >= 1, "帶入建議量");
  void noOverflow;

  ok(errors.length === 0, "沒有 JS 錯誤 " + errors.slice(0, 3).join(" | "));
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => (console.error(e), console.log(`\n${pass} passed, ${fail} failed`), process.exit(1)));
