/**
 * 測試 15：手機版實際操作（Playwright，需先 npm run dev）。
 * 用法：node tests/e2e-mobile.cjs [網址] [截圖資料夾]
 * 走完：設定頁 → 開始模擬 → 播放/暫停/單步/拖時間軸 → 快速完成 → 報表
 *      → 複製方案（餐點製作 +1 人 +1 設備）→ 重新模擬 → 方案比較。
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");

const URL = process.argv[2] || "http://localhost:5173/";
const OUT = process.argv[3] || "screenshots";
fs.mkdirSync(OUT, { recursive: true });

const checks = [];
function check(name, ok, detail = "") {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
}

async function noHorizontalScroll(page, label) {
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check(`${label}：沒有水平捲動`, sw <= cw + 1, `scrollWidth ${sw} / 視窗 ${cw}`);
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByText("創業營運流程模擬器").first().waitFor();
  check("首頁載入，預設早餐店範本", (await page.getByLabel("模擬專案名稱").inputValue()).includes("早餐"));
  await noHorizontalScroll(page, "01 設定頁");
  await page.screenshot({ path: `${OUT}/m01-settings.png` });
  await page.screenshot({ path: `${OUT}/m01-settings-full.png`, fullPage: true });

  // 錯誤檢查：人數超過
  check("預設顯示基本設定（店家、營業時間、各站人力與時間）", (await page.getByLabel("每張單作業時間").count()) === 5 && (await page.getByLabel("總工作人員數量").count()) === 0);
  await page.screenshot({ path: `${OUT}/m01-basic.png`, fullPage: true });
  await page.getByRole("radio", { name: "進階設定" }).click();
  await page.screenshot({ path: `${OUT}/m01-advanced.png`, fullPage: true });
  await page.getByLabel("總工作人員數量").fill("3");
  check("人員超出總人數會擋下開始模擬", await page.getByText(/請先修正 \d+ 個問題/).isVisible());
  await page.getByLabel("總工作人員數量").fill("5");
  await page.getByRole("radio", { name: "基本設定" }).click();

  await page.getByRole("button", { name: "開始模擬" }).click();
  await page.getByRole("img", { name: "環形工作流程圖" }).waitFor();
  await page.waitForTimeout(1500);
  const clock1 = await page.locator("svg[aria-label='環形工作流程圖'] text.num").first().textContent();
  check("02 自動開始播放，虛擬時鐘前進", clock1 !== "06:00:00", `時鐘 ${clock1}`);
  await page.getByRole("button", { name: "暫停" }).click();
  const paused = await page.locator("svg[aria-label='環形工作流程圖'] text.num").first().textContent();
  await page.waitForTimeout(600);
  check("暫停後時鐘不動", paused === (await page.locator("svg[aria-label='環形工作流程圖'] text.num").first().textContent()), paused);
  await page.getByRole("button", { name: "單步" }).click();
  const stepped = await page.locator("svg[aria-label='環形工作流程圖'] text.num").first().textContent();
  check("單步跳到下一個事件", stepped !== paused, `${paused} → ${stepped}`);

  // 拖時間軸到 08:00（7200 秒）
  await page.getByLabel("模擬時間軸").evaluate((el) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(el, "7200");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(400);
  const at8 = await page.locator("svg[aria-label='環形工作流程圖'] text.num").first().textContent();
  check("拖時間軸回放到 08:00", at8 === "08:00:00", at8);
  await noHorizontalScroll(page, "02 模擬頁");
  await page.screenshot({ path: `${OUT}/m02-ring-0800.png` });
  await page.locator("[aria-label^='第 3 站']").click();
  check("點工作站顯示詳細", await page.getByText("理論產能").first().isVisible());
  await page.screenshot({ path: `${OUT}/m02-station-detail.png`, fullPage: false });

  await page.getByRole("button", { name: "快速完成" }).click();
  await page.getByText("全天模擬完成").waitFor();
  check("快速完成到模擬結束", true);
  await page.screenshot({ path: `${OUT}/m02-dashboard-full.png`, fullPage: true });

  await page.getByRole("button", { name: /看全天報表/ }).click();
  await page.getByText("營運診斷與改善建議").waitFor();
  const charts = await page.locator("h3", { hasText: /^圖表\d/ }).count();
  check("03 報表 8 張圖表", charts === 8, `${charts} 張`);
  check("診斷指出瓶頸在餐點製作", await page.getByText(/餐點製作/).first().isVisible());
  await noHorizontalScroll(page, "03 報表頁");
  await page.screenshot({ path: `${OUT}/m03-report-full.png`, fullPage: true });

  // CSV 下載
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "匯出報表 CSV" }).click()]);
  const csvPath = `${OUT}/${dl.suggestedFilename()}`;
  await dl.saveAs(csvPath);
  check("匯出報表 CSV", fs.readFileSync(csvPath, "utf8").includes("瓶頸工作站"), dl.suggestedFilename());

  // 改善方案：複製 → 餐點製作 +1 人 +1 設備
  await page.getByRole("button", { name: "複製目前方案並調整參數" }).click();
  await page.getByLabel("配置人員數量").nth(2).fill("2");
  await page.getByRole("radio", { name: "進階設定" }).click();
  check("基本設定加人後總人數自動變 6", (await page.getByLabel("總工作人員數量").inputValue()) === "6");
  await page.getByLabel("設備可同時處理數量").nth(2).fill("2");
  await page.getByRole("button", { name: "開始模擬" }).click();
  await page.getByRole("button", { name: "快速完成" }).click();
  await page.getByRole("button", { name: /看全天報表/ }).click();
  await page.getByText(/方案比較（以 方案A 為基準）/).waitFor();
  check("方案比較表出現（方案A vs 方案B）", true);
  await page.getByText(/方案比較/).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/m03-compare.png` });

  // 重新整理後資料仍在
  await page.reload();
  check("重新整理後專案與方案仍在（LocalStorage）", await page.getByRole("button", { name: "方案B", exact: true }).isVisible());

  check("沒有 JavaScript 錯誤", errors.length === 0, errors.slice(0, 3).join(" | "));

  // 平板與電腦截圖
  for (const [name, vp] of [["tablet", { width: 820, height: 1180 }], ["desktop", { width: 1440, height: 900 }]]) {
    const p2 = await browser.newPage({ viewport: vp });
    await p2.goto(URL);
    await p2.getByRole("button", { name: "開始模擬" }).click();
    await p2.getByLabel("模擬時間軸").evaluate((el) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      set.call(el, "7200");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await p2.waitForTimeout(500);
    await p2.screenshot({ path: `${OUT}/${name}-simulation.png` });
    await p2.close();
  }

  await browser.close();
  const failed = checks.filter((c) => !c.ok);
  console.log(`\n${checks.length - failed.length}/${checks.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
