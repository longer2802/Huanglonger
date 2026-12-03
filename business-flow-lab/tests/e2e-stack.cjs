/**
 * 重疊與圖層：機具放在工作台（平台）上不算重疊、平台變灰色、上層／下層調整。
 * node tests/e2e-stack.cjs [網址] [資料夾]
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const URL = process.argv[2] || "http://localhost:5173/";
const OUT = process.argv[3] || "screenshots";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

(async () => {
  const b = await chromium.launch();
  for (const [name, opts] of [["desktop", { viewport: { width: 1280, height: 900 } }], ["mobile", { ...devices["iPhone 13"] }]]) {
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();
    const plan = p.locator("svg[aria-label^='工作區平面圖']");
    const order = () => plan.locator("g[role=button][aria-label$='公分']").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label").split(" ")[0]));

    // 新增烤麵包機，放到備料台上
    await p.getByLabel("選擇要新增的機具設備").selectOption("toaster");
    await p.getByRole("button", { name: "新增", exact: true }).first().click();
    await p.getByRole("button", { name: "編輯", exact: true }).click();
    const dlg = p.getByRole("dialog", { name: "編輯機具" });
    await dlg.getByText(/更多設定/).click();
    await dlg.getByRole("spinbutton", { name: /距左牆/ }).fill("200");
    await dlg.getByRole("spinbutton", { name: /距上牆/ }).fill("210");
    await dlg.getByRole("button", { name: "儲存" }).click();
    await p.waitForTimeout(400);
    const prepFill = await plan.locator("g[aria-label^='備料台'] rect").first().getAttribute("fill");
    const issues = await p.getByText(/「烤麵包機」和「備料台」重疊|「備料台」和「烤麵包機」重疊/).count();
    check(`${name}：機具放在工作台上不算重疊`, issues === 0);
    check(`${name}：上面有機具的工作台變灰色`, prepFill === "#94A3B8", prepFill);
    let o = await order();
    check(`${name}：機具畫在工作台上面`, o.indexOf("烤麵包機") > o.indexOf("備料台"));
    await plan.scrollIntoViewIfNeeded();
    await plan.screenshot({ path: `${OUT}/${name}-stack.png` });

    // 下層 → 被工作台蓋住；上層 → 回到上面
    await p.getByRole("button", { name: "下層" }).click();
    o = await order();
    check(`${name}：按「下層」移到最下面`, o[0] === "烤麵包機", o.slice(0, 3).join());
    await p.getByRole("button", { name: "上層" }).click();
    o = await order();
    check(`${name}：按「上層」移到最上面`, o[o.length - 1] === "烤麵包機");

    // 兩台一般機具重疊仍然提醒
    await p.getByRole("button", { name: "編輯", exact: true }).click();
    await dlg.getByText(/更多設定/).click();
    await dlg.getByRole("spinbutton", { name: /距左牆/ }).fill("160");
    await dlg.getByRole("spinbutton", { name: /距上牆/ }).fill("10");
    await dlg.getByRole("button", { name: "儲存" }).click();
    await p.waitForTimeout(400);
    check(`${name}：一般機具互相重疊仍會提醒`, (await p.getByText(/烤麵包機.*重疊|重疊.*烤麵包機/).count()) > 0);
    // 當作平台的勾選
    await p.getByRole("button", { name: "編輯", exact: true }).click();
    await dlg.getByText(/更多設定/).click();
    check(`${name}：編輯視窗有「當作平台」`, !(await dlg.getByRole("checkbox", { name: /當作平台/ }).isChecked()));
    await dlg.getByRole("button", { name: "取消" }).click();
    check(`${name}：沒有 JavaScript 錯誤`, errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
  await b.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
