/**
 * 手機標題列、工作站機台增減／指定、品項大類（路線與製作時間依品項）。
 * node tests/e2e-menu.cjs [網址] [資料夾]
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const URL = process.argv[2] || "http://localhost:5173/";
const OUT = process.argv[3] || "screenshots";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const cfg = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("business-flow-lab:v2")).projects[0].scenarios[0].config);

(async () => {
  const b = await chromium.launch();
  for (const [name, opts] of [["desktop", { viewport: { width: 1280, height: 900 } }], ["mobile", { ...devices["iPhone 13"] }]]) {
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();

    // 標題列：標題完整、按鈕在標題下方（手機）不重疊
    const h1 = p.locator("h1");
    const hb = await h1.boundingBox();
    const sb = await p.getByRole("button", { name: "儲存", exact: true }).boundingBox();
    const full = await h1.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    check(`${name}：標題完整顯示`, full);
    if (name === "mobile") check(`${name}：儲存、匯出報告在標題下方`, sb.y >= hb.y + hb.height - 1, `標題底 ${Math.round(hb.y + hb.height)}、按鈕頂 ${Math.round(sb.y)}`);
    else check(`${name}：桌機按鈕在標題右側`, sb.x > hb.x + hb.width);
    await p.screenshot({ path: `${OUT}/${name}-header.png`, clip: { x: 0, y: 0, width: opts.viewport?.width ?? 390, height: name === "mobile" ? 260 : 160 } });

    // 工作站機台
    const items = p.locator("svg[aria-label^='工作區平面圖'] g[role=button][aria-label$='公分']");
    const n0 = await items.count();
    check(`${name}：示範有飲料吧台（飲料製作站）`, (await p.getByRole("button", { name: "飲料製作・飲料吧台" }).count()) + (await p.getByRole("button", { name: "飲料吧台" }).count()) > 0);
    const cookRow = p.locator("li", { has: p.getByLabel("第 3 站名稱") });
    const chipNames = await cookRow.locator("span.rounded-full button:first-child").allInnerTexts();
    check(`${name}：餐點製作站列出操作機具`, chipNames.join() === "煎台,瓦斯爐台", chipNames.join());
    await cookRow.getByRole("button", { name: "減少" }).click();
    check(`${name}：按「減少」少一台`, (await items.count()) === n0 - 1 && (await cookRow.getByText("1 台機具").count()) === 1);
    await cookRow.getByRole("button", { name: "新增" }).click();
    check(`${name}：按「新增」多一台`, (await items.count()) === n0);
    await cookRow.getByRole("button", { name: "刪除機具 煎台" }).click();
    check(`${name}：機具旁的 ✕ 可以刪除那一台`, (await items.count()) === n0 - 1 && (await cookRow.getByRole("button", { name: "煎台", exact: true }).count()) === 0);
    // 把冰箱指定給餐點製作
    await cookRow.getByLabel("指定現有機具給第 3 站").selectOption({ label: "雙門冰箱（未指定）" });
    await p.waitForTimeout(700);
    let c = await cfg(p);
    check(`${name}：指定現有機具給這一站`, c.layout.items.find((it) => it.id === "i-fridge").stationId === "s3");
    await cookRow.scrollIntoViewIfNeeded();
    await cookRow.screenshot({ path: `${OUT}/${name}-station-items.png` });
    // 共用：出餐檯給包裝站也能用
    const packRow = p.locator("li", { has: p.getByLabel("第 5 站名稱") });
    await packRow.getByLabel("指定現有機具給第 5 站").selectOption({ label: "出餐檯（和出餐送餐共用）" });
    await p.waitForTimeout(700);
    c = await cfg(p);
    const pass = c.layout.items.find((it) => it.id === "i-pass");
    check(`${name}：機具可以兩站共用`, pass.stationId === "s5" && (pass.shareStationIds || []).includes("s4"), JSON.stringify([pass.stationId, pass.shareStationIds]));
    check(`${name}：兩站都列出這台並標示共用`, (await packRow.locator("span.bg-amber-100").count()) === 1 && (await p.locator("li", { has: p.getByLabel("第 6 站名稱") }).locator("span.bg-amber-100").count()) === 1);
    check(`${name}：平面圖上出餐檯有兩個站號`, (await p.locator("svg[aria-label^='工作區平面圖'] g[aria-label^='出餐檯'] circle").count()) === 2);
    await packRow.scrollIntoViewIfNeeded();
    await p.locator("li", { has: p.getByLabel("第 5 站名稱") }).screenshot({ path: `${OUT}/${name}-station-share.png` });
    const n1 = await items.count();
    await packRow.getByRole("button", { name: "包裝不再使用 出餐檯" }).click();
    await p.waitForTimeout(700);
    c = await cfg(p);
    const pass2 = c.layout.items.find((it) => it.id === "i-pass");
    check(`${name}：取消共用只移除這站、機具保留`, (await items.count()) === n1 && pass2.stationId === "s5" && !(pass2.shareStationIds || []).length);

    // 品項大類
    await p.getByRole("button", { name: /3\s*參數設定/ }).click();
    await p.getByRole("radio", { name: "進階設定" }).click();
    check(`${name}：品項大類預設啟用`, await p.getByLabel("啟用品項大類").isChecked());
    check(`${name}：主餐／飲料／點心`, (await p.getByLabel("品項大類", { exact: true }).evaluateAll((els) => els.map((e) => e.value))).join() === "主餐,飲料,點心");
    const drink = p.locator("div.rounded-xl", { has: p.getByLabel("飲料在飲料製作的製作秒數") }).last();
    const all = (await drink.innerText()).replace(/\s+/g, "");
    const flow = all.slice(all.search(/(內用)?流程：/));
    check(`${name}：飲料的流程經過飲料站、不經過餐點製作`, flow.includes("飲料製作") && !flow.includes("餐點製作"), flow.slice(flow.indexOf("流程"), flow.indexOf("流程") + 60));
    await p.getByLabel("飲料在飲料製作的製作秒數").fill("90");
    await p.waitForTimeout(700);
    c = await cfg(p);
    check(`${name}：修改品項秒數`, c.menu.find((m) => m.name === "飲料").stationSec.s6 === 90);
    const batchInputs = p.getByRole("spinbutton", { name: /單批份數/ });
    check(`${name}：每個品項都有「單批份數」，預設 1`, (await batchInputs.count()) === 3 && (await batchInputs.first().inputValue()) === "1");
    await batchInputs.first().fill("4");
    await p.waitForTimeout(700);
    c = await cfg(p);
    check(`${name}：修改單批份數`, c.menu.find((m) => m.name === "主餐").batchSize === 4);
    await p.getByRole("button", { name: "新增品項" }).click();
    await p.getByLabel("品項4在餐點製作的製作秒數").fill("45");
    await p.waitForTimeout(700);
    c = await cfg(p);
    check(`${name}：新增品項`, c.menu.length === 4 && c.menu[3].stationSec.s3 === 45);
    await drink.scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${OUT}/${name}-menu.png` });

    // 模擬：訂單有品項
    await p.getByRole("button", { name: "開始模擬" }).click();
    await p.getByRole("button", { name: "快速完成" }).click();
    await p.getByRole("button", { name: /看營運分析/ }).click();
    await p.getByLabel("順暢度分數").waitFor();
    check(`${name}：模擬完成`, Number(await p.getByLabel("順暢度分數").textContent()) > 0);
    const itemTable = p.getByRole("table", { name: "品項出單分析" });
    await itemTable.scrollIntoViewIfNeeded();
    const rows = await itemTable.locator("tbody tr").allInnerTexts();
    check(`${name}：營運分析列出各品項出單`, rows.length === 4 && rows[0].startsWith("主餐") && /餐點製作|分單備料|接單結帳|飲料製作|包裝|出餐送餐/.test(rows.join()), rows.map((x) => x.replace(/\s+/g, " ")).join(" | ").slice(0, 160));
    check(`${name}：指出最容易卡的品項`, await p.getByText(/目前最容易卡的是/).isVisible());
    await p.locator("section", { has: itemTable }).screenshot({ path: `${OUT}/${name}-items-report.png` });

    // 關閉品項大類
    await p.getByRole("button", { name: /3\s*參數設定/ }).click();
    await p.getByRole("radio", { name: "進階設定" }).click();
    await p.getByLabel("啟用品項大類").uncheck();
    await p.waitForTimeout(700);
    check(`${name}：可以關閉品項大類`, (await cfg(p)).menuEnabled === false && (await p.getByText(/目前每張單都經過所有工作站/).isVisible()));
    check(`${name}：沒有 JavaScript 錯誤`, errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
  await b.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
