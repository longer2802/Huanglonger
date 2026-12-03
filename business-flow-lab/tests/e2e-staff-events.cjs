/**
 * 人員站位拖曳、主要／附屬工作站、前一天預訂單、特殊狀況（爆單、網路湧入）。
 * node tests/e2e-staff-events.cjs [網址] [資料夾]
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
    await p.getByRole("button", { name: /2\s*人員配置/ }).click();

    // 拖曳 P02 站位
    const g = p.locator("g[aria-label='人員 P02 站位']");
    await g.scrollIntoViewIfNeeded();
    const box = await g.boundingBox();
    const sx = box.x + box.width / 2, sy = box.y + box.height / 2;
    if (name === "mobile") {
      await g.dispatchEvent("pointerdown", { clientX: sx, clientY: sy, pointerId: 1, bubbles: true });
      const svg = p.locator("svg[aria-label='人員站位平面圖']");
      for (let k = 1; k <= 5; k++) await svg.dispatchEvent("pointermove", { clientX: sx + k * 8, clientY: sy + k * 6, pointerId: 1, bubbles: true });
      await svg.dispatchEvent("pointerup", { clientX: sx + 40, clientY: sy + 30, pointerId: 1, bubbles: true });
    } else {
      await p.mouse.move(sx, sy); await p.mouse.down();
      await p.mouse.move(sx + 40, sy + 30, { steps: 6 }); await p.mouse.up();
    }
    await p.waitForTimeout(700);
    let c = await cfg(p);
    const p2 = c.staff.find((s) => s.id === "P02");
    check(`${name}：拖曳人員改站位並儲存`, !!p2.pos, JSON.stringify(p2.pos));
    check(`${name}：顯示「恢復自動站位」`, await p.getByRole("button", { name: "恢復自動站位" }).isVisible());
    check(`${name}：附屬工作站一直顯示（不必切換模式）`, (await p.getByText("附屬工作站：", { exact: true }).count()) === c.staff.length);
    await p.locator("svg[aria-label='人員站位平面圖']").screenshot({ path: `${OUT}/${name}-staff-drag.png` });

    // P02 勾附屬工作站「3. 餐點製作」
    const card = p.locator("div.rounded-xl", { has: p.locator("input[value='P02']") }).last();
    await card.getByRole("button", { name: /3\. 餐點製作/ }).click();
    await p.waitForTimeout(700);
    c = await cfg(p);
    check(`${name}：設定附屬工作站`, c.staff.find((s) => s.id === "P02").supportStationIds.includes("s3"));
    await card.scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${OUT}/${name}-staff-list.png` });
    await p.getByRole("button", { name: "恢復自動站位" }).click();
    await p.waitForTimeout(700);
    check(`${name}：恢復自動站位`, !(await cfg(p)).staff.find((s) => s.id === "P02").pos);

    // 參數：前一天預訂
    await p.getByRole("button", { name: "下一步：參數設定" }).click();
    const pre = p.getByLabel("07:00 到 08:00 的前一天網路預訂單");
    await pre.fill("5");
    await p.waitForTimeout(700);
    check(`${name}：前一天網路預訂欄位`, (await cfg(p)).demand[0].preorders === 5);
    check(`${name}：合計含預訂`, await p.getByText(/含前一天預訂 19/).isVisible());

    // 進階：特殊狀況
    await p.getByRole("radio", { name: "進階設定" }).click();
    check(`${name}：瞬間爆單選項已移除`, (await p.getByRole("button", { name: "瞬間爆單" }).count()) === 0);
    check(`${name}：示範有一個網路湧入`, await p.getByLabel("第 1 個特殊狀況類型").inputValue() === "online");
    await p.getByRole("button", { name: "現場爆單" }).click();
    await p.getByLabel("第 2 個特殊狀況類型").waitFor();
    await p.waitForTimeout(700);
    c = await cfg(p);
    check(`${name}：新增現場爆單`, c.events.length === 2 && c.events[1].kind === "rush", JSON.stringify(c.events[1]));
    // 進單類型：現場馬上做、線上與前日預訂取餐前幾分鐘做
    const grp = p.getByRole("group", { name: "進單類型與開始製作時間" });
    await grp.scrollIntoViewIfNeeded();
    check(`${name}：現場進單排單馬上做`, await grp.getByText("排單馬上做").isVisible());
    const leads = grp.getByRole("spinbutton", { name: /取餐前幾分鐘做/ });
    check(`${name}：線上與前日預訂各有取餐前分鐘`, (await leads.count()) === 2 && (await leads.nth(0).inputValue()) === "15" && (await leads.nth(1).inputValue()) === "20");
    await leads.nth(0).fill("25");
    await grp.getByRole("spinbutton", { name: /外帶中線上點餐/ }).fill("50");
    await p.waitForTimeout(700);
    c = await cfg(p);
    check(`${name}：修改線上進單設定`, c.onlineLeadMin === 25 && c.onlineTakeoutPct === 50);
    await grp.screenshot({ path: `${OUT}/${name}-intake.png` });
    await p.getByText(/特殊狀況模擬（/).scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${OUT}/${name}-events.png` });

    // 模擬 → 分析：有特殊狀況與預訂的診斷
    await p.getByRole("button", { name: "開始模擬" }).click();
    await p.getByRole("button", { name: "快速完成" }).click();
    await p.getByRole("button", { name: /看營運分析/ }).click();
    await p.getByLabel("順暢度分數").waitFor();
    check(`${name}：分析出現前一天預訂`, (await p.getByText("前一天預訂").count()) > 0);
    check(`${name}：分析出現特殊狀況診斷`, (await p.getByText(/網路訂單湧入|現場爆單/).count()) > 0);
    const src = await p.getByRole("table", { name: "進單類型" }).locator("tbody tr").allInnerTexts();
    check(`${name}：分析列出三種進單類型`, src.length === 3 && src[0].startsWith("現場進單") && src[1].includes("取餐前 25 分") && src[2].startsWith("前日預訂單"), src.map((x) => x.replace(/\s+/g, " ")).join(" | "));
    check(`${name}：沒有 JavaScript 錯誤`, errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
  await b.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
