/** 工作區規劃實機操作：node tests/e2e-layout.cjs [網址] [截圖資料夾] */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const URL = process.argv[2] || "http://localhost:5173/";
const OUT = process.argv[3] || "screenshots";
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (n, ok, d = "") => { checks.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

(async () => {
  const b = await chromium.launch();
  for (const [name, opts] of [["mobile", { ...devices["iPhone 13"] }], ["desktop", { viewport: { width: 1440, height: 1000 } }]]) {
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(URL);
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    await p.getByRole("button", { name: /工作區規劃/ }).click();
    await p.getByLabel("場地寬（左右）").fill("600");
    await p.getByLabel("場地深（前後）").fill("400");
    await p.getByRole("button", { name: /產生建議配置/ }).click();
    const items = p.locator("svg[aria-label^='工作區平面圖'] g[role=button]");
    check(`${name}：建議配置放了 5 台機具`, (await items.count()) === 5);
    check(`${name}：沒有重疊或超出`, await p.getByText("沒有重疊、超出場地或過窄的走道").isVisible());
    await p.screenshot({ path: `${OUT}/${name}-layout-suggest.png`, fullPage: name === "mobile" });

    // 拖曳第一台
    const first = items.first();
    const box = await first.boundingBox();
    const before = await first.locator("rect").getAttribute("x");
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 60, { steps: 8 });
    await p.mouse.up();
    const after = await first.locator("rect").getAttribute("x");
    check(`${name}：拖曳機具會移動`, before !== after, `x ${before} → ${after}`);
    check(`${name}：拖曳後出現選取編輯`, await p.getByText("選取的機具").isVisible());
    await p.getByRole("button", { name: "完成" }).click();

    // 內建機具 + 自訂機具
    await p.getByRole("button", { name: /雙門冰箱/ }).click();
    check(`${name}：新增內建機具（雙門冰箱 120×75）`, (await items.count()) === 6 && (await p.getByRole("spinbutton", { name: "寬 cm", exact: true }).inputValue()) === "120");
    await p.getByRole("button", { name: "完成" }).click();
    await p.getByPlaceholder("例如：蒸櫃").fill("蒸櫃");
    await p.getByRole("spinbutton", { name: "寬 cm", exact: true }).fill("85");
    await p.getByRole("spinbutton", { name: "深 cm", exact: true }).fill("65");
    await p.getByRole("button", { name: "放入場地" }).click();
    check(`${name}：新增自訂尺寸機具（蒸櫃 85×65）`, (await items.count()) === 7 && (await p.getByRole("textbox", { name: "名稱", exact: true }).inputValue()) === "蒸櫃" && (await p.getByRole("spinbutton", { name: "寬 cm", exact: true }).inputValue()) === "85");
    await p.getByRole("button", { name: "旋轉 90°" }).click();
    const last = items.last().locator("rect");
    check(`${name}：旋轉後寬深互換`, (await last.getAttribute("width")) === "65" && (await last.getAttribute("height")) === "85");
    await p.getByRole("button", { name: "完成" }).click();

    await p.getByRole("button", { name: "套用到模擬的移動時間" }).click();
    check(`${name}：套用移動時間`, await p.getByText(/已把動線距離換算的移動秒數套用/).isVisible());
    const sw = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${name}：沒有水平捲動`, sw <= 1, `${sw}px`);
    await p.screenshot({ path: `${OUT}/${name}-layout-edited.png`, fullPage: name === "mobile" });
    await p.reload();
    await p.getByRole("button", { name: /工作區規劃/ }).click();
    check(`${name}：重新整理後配置還在`, (await items.count()) === 7);
    // 模擬參數有套用到
    await p.getByRole("button", { name: /數據參數設定/ }).click();
    await p.getByRole("radio", { name: "進階設定" }).click();
    const mv = await p.getByLabel("移動至下一站").first().inputValue();
    check(`${name}：第 1 站移動秒數已更新`, mv !== "0", `${mv} 秒`);
    check(`${name}：沒有 JavaScript 錯誤`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
  await b.close();
  const failed = checks.filter((x) => !x).length;
  console.log(`\n${checks.length - failed}/${checks.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
