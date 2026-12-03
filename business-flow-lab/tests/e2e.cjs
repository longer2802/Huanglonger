/**
 * 實機操作測試（Playwright，需先 npm run dev）：node tests/e2e.cjs [網址] [截圖資料夾]
 * 手機走完 5 個步驟＋改善方案比較；電腦版截圖與檢查。
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const URL = process.argv[2] || "http://localhost:5173/";
const OUT = process.argv[3] || "screenshots";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const noHScroll = async (p, label) => {
  const d = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`${label}：沒有水平捲動`, d <= 1, `${d}px`);
};
const plan = (p) => p.locator("svg[aria-label^='工作區平面圖']");

(async () => {
  const b = await chromium.launch();
  for (const [name, opts] of [["mobile", { ...devices["iPhone 13"] }], ["desktop", { viewport: { width: 1440, height: 1000 } }]]) {
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await p.goto(URL);
    await p.evaluate(() => localStorage.clear());
    await p.reload();

    // 1 工作區
    await plan(p).waitFor();
    const items = plan(p).locator("g[role=button][aria-label$='公分']");
    check(`${name} 1 工作區：示範店 12 件機具與桌位`, (await items.count()) === 12);
    await noHScroll(p, `${name} 1 工作區`);
    await p.screenshot({ path: `${OUT}/${name}-1-layout.png`, fullPage: name === "mobile" });
    const box = await items.nth(1).boundingBox();
    const x0 = await items.nth(1).locator("rect").getAttribute("x");
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 5, { steps: 6 });
    await p.mouse.up();
    check(`${name} 1 拖曳機具`, (await items.nth(1).locator("rect").getAttribute("x")) !== x0);
    await p.getByRole("button", { name: "下一步：人員配置" }).click();

    // 2 人員
    await p.locator("svg[aria-label='人員站位平面圖']").waitFor();
    check(`${name} 2 人員：6 人、成年人預設`, (await p.locator("svg[aria-label='人員站位平面圖'] ellipse").count()) === 6 && (await p.getByText("一般成年人", { exact: true }).isVisible()));
    await noHScroll(p, `${name} 2 人員`);
    await p.screenshot({ path: `${OUT}/${name}-2-staff.png`, fullPage: name === "mobile" });
    await p.getByRole("button", { name: "下一步：參數設定" }).click();

    // 3 參數
    await p.getByRole("radio", { name: "進階設定" }).click();
    check(`${name} 3 進階：內用外帶外送比例`, (await p.getByRole("spinbutton", { name: /內用/ }).inputValue()) === "40");
    await noHScroll(p, `${name} 3 參數`);
    await p.screenshot({ path: `${OUT}/${name}-3-params.png`, fullPage: name === "mobile" });
    await p.getByRole("radio", { name: "基本設定" }).click();
    await p.getByRole("button", { name: "開始模擬" }).click();

    // 4 動態模擬
    await p.locator("svg[aria-label='即時營運平面圖']").waitFor();
    await p.waitForTimeout(800);
    await p.getByRole("button", { name: "暫停" }).click();
    // 拖時間軸逐秒檢查 08:00～08:05，人員位置要有變化（走路一段只有幾秒）
    const seen = new Set();
    for (let s = 3600; s <= 3900; s += 2) {
      await p.getByLabel("模擬時間軸").evaluate((el, v) => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        set.call(el, String(v));
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }, s);
      seen.add(await p.locator("svg[aria-label='即時營運平面圖'] ellipse").evaluateAll((els) => els.map((e) => Math.round(e.getAttribute("cx")) + "," + Math.round(e.getAttribute("cy"))).join("|")));
    }
    check(`${name} 4 人員在工作區走動`, seen.size > 3, `${seen.size} 種不同站位組合`);
    await p.getByLabel("模擬時間軸").evaluate((el) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      set.call(el, "16200");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await p.waitForTimeout(400);
    await noHScroll(p, `${name} 4 模擬`);
    await p.screenshot({ path: `${OUT}/${name}-4-sim-1130.png`, fullPage: false });
    await p.getByRole("button", { name: "快速完成" }).click();
    await p.getByRole("button", { name: /看營運分析/ }).click();

    // 5 分析
    await p.getByText("流程順暢度").first().waitFor();
    const score = await p.getByLabel("順暢度分數").textContent();
    check(`${name} 5 順暢度分數`, Number(score) > 0, score);
    check(`${name} 5 最大接單量`, await p.getByText(/單／小時/).isVisible());
    check(`${name} 5 碰撞熱點圖`, await p.locator("svg[aria-label='碰撞熱點圖']").isVisible());
    await noHScroll(p, `${name} 5 分析`);
    await p.screenshot({ path: `${OUT}/${name}-5-report.png`, fullPage: name === "mobile" });

    if (name === "mobile") {
      // 改善方案：多一台煎台＋一位廚師
      await p.getByRole("button", { name: "複製目前方案並調整" }).click();
      await p.getByLabel("選擇要新增的機具設備").selectOption("griddle");
      await p.getByText("更多設定（名稱、屬於工作站、走道尺寸）").click();
      await p.locator("#add-to").selectOption({ label: "3. 餐點製作" });
      await p.getByRole("button", { name: "新增", exact: true }).first().click();
      await p.getByRole("button", { name: "下一步：人員配置" }).click();
      await p.getByRole("button", { name: "新增人員" }).click();
      await p.getByLabel("主要工作站").last().selectOption({ label: "3. 餐點製作" });
      await p.getByRole("button", { name: "下一步：參數設定" }).click();
      await p.getByRole("button", { name: "開始模擬" }).click();
      await p.getByRole("button", { name: "快速完成" }).click();
      await p.getByRole("button", { name: /看營運分析/ }).click();
      await p.getByText(/方案比較（以 方案A 為基準）/).waitFor();
      const row = await p.locator("tr", { hasText: "最大接單量" }).innerText();
      check(`${name} 改善方案：方案比較出現`, true, row.replace(/\s+/g, " "));
      await p.getByText(/方案比較（以/).scrollIntoViewIfNeeded();
      await p.screenshot({ path: `${OUT}/${name}-6-compare.png` });
      await p.reload();
      check(`${name} 重新整理後方案仍在`, await p.getByRole("button", { name: "方案B", exact: true }).isVisible());
    }
    check(`${name} 沒有 JavaScript 錯誤`, errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
  await b.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
