/**
 * 工作區規劃工具測試（Playwright，需先 npm run dev）：node tests/e2e-layout.cjs [網址] [截圖資料夾]
 * 回復上一動、畫走道（手機用觸控、電腦用滑鼠）、輸入尺寸放走道、工作站排版與上移下移、暫時儲存、下載後再匯入平面圖。
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");
const URL = process.argv[2] || "http://localhost:5173/";
const OUT = process.argv[3] || "screenshots";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

/** 平面圖公分座標 → 螢幕座標 */
const toScreen = (p, x, y) => p.locator("svg[aria-label^='工作區平面圖']").evaluate((svg, [x, y]) => {
  const pt = svg.createSVGPoint(); pt.x = x; pt.y = y;
  const s = pt.matrixTransform(svg.getScreenCTM()); return { x: s.x, y: s.y };
}, [x, y]);

(async () => {
  const b = await chromium.launch();
  for (const [name, opts] of [["mobile", { ...devices["iPhone 13"] }], ["desktop", { viewport: { width: 1440, height: 1000 }, acceptDownloads: true }]]) {
    const ctx = await b.newContext({ ...opts, acceptDownloads: true });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(URL);
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    const plan = p.locator("svg[aria-label^='工作區平面圖']");
    await plan.waitFor();
    const items = plan.locator("g[aria-label$='公分'][role=button]");
    const undoBtn = p.getByRole("button", { name: "回復上一動" });
    check(`${name}：一開始「回復上一動」不能按`, await undoBtn.isDisabled());

    // 工具列只有圖示：手機按住才出現名稱（放開不執行），電腦滑鼠停留出現名稱
    const rot = p.getByRole("button", { name: "旋轉場地" });
    check(`${name}：工具列按鈕只有圖示（沒有文字）`, ((await rot.innerText()).trim() === "") && (await p.getByRole("tooltip").count()) === 0);
    const rb = await rot.boundingBox();
    if (name === "mobile") {
      const cdp = await ctx.newCDPSession(p);
      const pt = { x: rb.x + rb.width / 2, y: rb.y + rb.height / 2 };
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt] });
      await p.waitForTimeout(650);
      const tip = await p.getByRole("tooltip").innerText().catch(() => "");
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await p.waitForTimeout(150);
      check(`${name}：按住圖示出現「旋轉場地」，放開不會旋轉`, tip === "旋轉場地" && (await p.getByText(/場地 800 × 600 公分/).isVisible()), tip);
    } else {
      await p.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
      await p.waitForTimeout(500);
      check(`${name}：滑鼠停在圖示上出現「旋轉場地」`, (await p.getByRole("tooltip").innerText().catch(() => "")) === "旋轉場地");
      await p.mouse.move(5, 5);
    }

    // 回復上一動：拖曳冰箱後回復
    const fridge = plan.locator("g[aria-label^='雙門冰箱']");
    const x0 = await fridge.locator("rect").getAttribute("x");
    const a = await toScreen(p, 60, 37); const bpt = await toScreen(p, 60, 137);
    await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(bpt.x + 60, bpt.y, { steps: 6 }); await p.mouse.up();
    const x1 = await fridge.locator("rect").getAttribute("x");
    await undoBtn.click();
    const x2 = await fridge.locator("rect").getAttribute("x");
    check(`${name}：拖曳後回復上一動`, x1 !== x0 && x2 === x0, `${x0} → ${x1} → ${x2}`);

    // 畫走道：手機用手指（觸控事件），電腦用滑鼠
    await p.getByRole("radio", { name: "畫走道" }).click();
    await plan.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const s1 = await toScreen(p, 330, 120); const s2 = await toScreen(p, 480, 330);
    if (name === "mobile") {
      const cdp = await ctx.newCDPSession(p);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: s1.x, y: s1.y }] });
      for (let k = 1; k <= 8; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: s1.x + ((s2.x - s1.x) * k) / 8, y: s1.y + ((s2.y - s1.y) * k) / 8 }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      await p.mouse.move(s1.x, s1.y); await p.mouse.down(); await p.mouse.move(s2.x, s2.y, { steps: 8 }); await p.mouse.up();
    }
    const aisle = plan.locator("g[aria-label^='走道1']");
    check(`${name}：在圖上${name === "mobile" ? "用手指" : "用滑鼠"}畫出長方形走道`, (await aisle.count()) === 1, await aisle.getAttribute("aria-label").catch(() => "沒有"));
    // 回到選取模式，點一下走道會跳出編輯視窗
    await p.getByRole("radio", { name: "選取／移動" }).click();
    await aisle.scrollIntoViewIfNeeded();
    const ac = await aisle.locator("rect").boundingBox();
    await p.mouse.click(ac.x + 10, ac.y + 10);
    check(`${name}：點走道跳出編輯視窗`, await p.getByRole("dialog", { name: "編輯走道" }).isVisible());
    await p.getByRole("dialog").getByRole("button", { name: "取消" }).click();
    await p.screenshot({ path: `${OUT}/${name}-aisle-drawn.png`, fullPage: false });
    // 點機具 → 跳出視窗改長寬高 → 儲存
    const counter = plan.locator("g[aria-label^='點餐櫃檯']");
    await counter.scrollIntoViewIfNeeded();
    const cb = await counter.locator("rect").boundingBox();
    await p.mouse.click(cb.x + cb.width / 2, cb.y + cb.height / 2);
    const dlg = p.getByRole("dialog", { name: "編輯機具" });
    check(`${name}：點機具跳出編輯視窗（長寬高）`, (await dlg.isVisible()) && (await dlg.getByRole("spinbutton", { name: "高 cm" }).inputValue()) === "85");
    await dlg.getByRole("spinbutton", { name: "寬 cm" }).fill("150");
    await dlg.getByRole("button", { name: "取消" }).click();
    check(`${name}：按取消不會改`, (await counter.locator("rect").getAttribute("width")) === "120");
    await p.mouse.click(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await dlg.getByRole("spinbutton", { name: "寬 cm" }).fill("150");
    await dlg.getByRole("spinbutton", { name: "高 cm" }).fill("100");
    await dlg.getByRole("button", { name: "儲存" }).click();
    check(`${name}：按儲存後機具尺寸更新`, (await counter.locator("rect").getAttribute("width")) === "150" && !(await dlg.isVisible()));
    await undoBtn.click();
    // 一列新增機具：選機具 → 長寬高 → 新增
    await p.getByLabel("選擇要新增的機具設備").selectOption("steamer");
    check(`${name}：選機具自動帶入尺寸`, (await p.getByRole("spinbutton", { name: "寬（cm）", exact: true }).inputValue()) === "80");
    await p.getByRole("spinbutton", { name: "深（cm）", exact: true }).fill("65");
    const before = await items.count();
    await p.getByRole("button", { name: "新增", exact: true }).first().click();
    check(`${name}：一列新增機具（蒸櫃 80×65）`, (await items.count()) === before + 1 && (await plan.locator("g[aria-label^='蒸櫃 80×65']").count()) === 1);
    await undoBtn.click();
    // 更多設定裡輸入寬長放走道
    await p.getByText("更多設定（名稱、屬於工作站、走道尺寸）").click();
    await p.getByRole("spinbutton", { name: "走道寬（cm）" }).fill("100");
    await p.getByRole("spinbutton", { name: "走道長（cm）" }).fill("250");
    await p.getByRole("button", { name: "放入走道" }).click();
    check(`${name}：輸入寬長放入走道`, (await plan.locator("g[aria-label^='走道2 100×250']").count()) === 1);
    check(`${name}：配置檢查顯示 2 條走道`, await p.getByText("2 條").isVisible());

    // 工作站列：名稱與圖示同一列、新增／上移／下移
    const nameBox = await p.getByLabel("第 1 站名稱").boundingBox();
    const iconBox = await p.getByLabel("第 1 站圖示").boundingBox();
    check(`${name}：工作站名稱和圖示在同一列`, Math.abs(nameBox.y - iconBox.y) < 4, `y ${Math.round(nameBox.y)} / ${Math.round(iconBox.y)}`);
    check(`${name}：按鈕寫「新增」「上移」「下移」`, (await p.getByRole("button", { name: "新增", exact: true }).count()) === 7 && (await p.getByRole("button", { name: "上移" }).count()) === 6 && (await p.getByRole("button", { name: "下移" }).count()) === 6);
    await p.getByRole("button", { name: "下移" }).first().click();
    check(`${name}：下移後第 1、2 站交換`, (await p.getByLabel("第 1 站名稱").inputValue()) === "分單備料");
    await undoBtn.click();
    check(`${name}：回復上一動也能還原工作站順序`, (await p.getByLabel("第 1 站名稱").inputValue()) === "接單結帳");
    const sw = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${name}：沒有水平捲動`, sw <= 1, `${sw}px`);

    // 量尺寸：從左牆量到點餐櫃檯左邊（會自動貼齊牆與機具邊）
    await p.getByRole("radio", { name: /量尺寸/ }).click();
    await plan.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const m1 = await toScreen(p, 4, 385); const m2 = await toScreen(p, 57, 387);
    await p.mouse.move(m1.x, m1.y); await p.mouse.down(); await p.mouse.move(m2.x, m2.y, { steps: 6 }); await p.mouse.up();
    const ml = await plan.locator("g[aria-label^='量測']").getAttribute("aria-label").catch(() => "沒有");
    check(`${name}：量尺寸（牆到櫃檯 60 公分）`, ml === "量測 60 公分", ml);
    await p.screenshot({ path: `${OUT}/${name}-measure.png`, fullPage: false });
    // 再量一條（櫃檯到出餐檯），兩條都顯示，只刪第 1 條
    const m3 = await toScreen(p, 180, 380); const m4 = await toScreen(p, 515, 382);
    await p.mouse.move(m3.x, m3.y); await p.mouse.down(); await p.mouse.move(m4.x, m4.y, { steps: 6 }); await p.mouse.up();
    const chips = () => p.locator("button[aria-label$='條量測']").count();
    check(`${name}：量測可以留兩條以上`, (await chips()) === 2 && (await plan.locator("g[aria-label^='量測']").count()) === 2);
    // 點數字輸入精準長度：第 2 條改成 300 cm（起點不動）
    await plan.getByRole("button", { name: "修改第 2 條量測長度" }).click();
    const md = p.getByRole("dialog", { name: "修改量測長度" });
    await md.getByRole("spinbutton").fill("300");
    await md.getByRole("button", { name: "套用" }).click();
    check(`${name}：點數字輸入 300 公分，量測線縮短到 300`, (await plan.locator("g[aria-label='量測 300 公分']").count()) === 1);
    // 從下方標籤也能改：第 1 條延伸到 123.5（終點不動）
    await p.getByRole("button", { name: /修改第 1 條量測長度（目前/ }).click();
    await md.getByRole("spinbutton").fill("123.5");
    await md.getByRole("radio", { name: "終點不動" }).click();
    await md.getByRole("button", { name: "套用" }).click();
    check(`${name}：從標籤輸入 123.5 公分（終點不動）`, (await plan.locator("g[aria-label='量測 123.5 公分']").count()) === 1);
    await p.getByRole("button", { name: "刪除第 1 條量測" }).click();
    const left = await plan.locator("g[aria-label^='量測']").getAttribute("aria-label");
    check(`${name}：只刪除選的那一條量測（留下第 2 條）`, (await chips()) === 1 && left === "量測 300 公分", left);
    await p.getByRole("button", { name: "刪除第 1 條量測" }).click();
    await p.getByRole("radio", { name: "選取／移動" }).click();
    // 選取四人桌後按工具列的旋轉：只轉這張桌子，場地不變
    const t2 = plan.locator("g[aria-label^='四人桌2']");
    await t2.scrollIntoViewIfNeeded();
    const tb = await t2.locator("rect").boundingBox();
    await p.mouse.click(tb.x + tb.width / 2, tb.y + tb.height / 2);
    await p.getByRole("dialog").getByRole("button", { name: "取消" }).click();
    await p.getByRole("button", { name: "旋轉「四人桌2」" }).click();
    const t2r = t2.locator("rect");
    check(`${name}：選取機具時旋轉鈕只轉該機具（場地不變）`, (await t2r.getAttribute("width")) === "75" && (await t2r.getAttribute("height")) === "120" && (await p.getByText(/場地 800 × 600 公分/).isVisible()));
    await undoBtn.click();
    await p.getByRole("button", { name: "取消選取", exact: true }).click().catch(() => {});
    await p.keyboard.press("Escape");
    // 沒有選取時：旋轉場地
    await plan.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const bg = await toScreen(p, 760, 300);
    await p.mouse.click(bg.x, bg.y);
    await p.getByRole("button", { name: "旋轉場地" }).click();
    check(`${name}：旋轉場地後變成 600×800`, await p.getByText(/場地 600 × 800 公分/).isVisible());
    await p.screenshot({ path: `${OUT}/${name}-rotated.png`, fullPage: false });
    await undoBtn.click();
    check(`${name}：回復上一動轉回 800×600`, await p.getByText(/場地 800 × 600 公分/).isVisible());

    // 場地寬深可自由輸入（打字過程不會被擋），也能拖曳邊框調整
    const wField = p.getByRole("spinbutton", { name: /場地寬/ });
    await wField.fill("");
    await wField.type("1000");
    await wField.press("Enter");
    check(`${name}：場地寬自由輸入 1000`, await p.getByText(/場地 1000 × 600 公分/).isVisible());
    await undoBtn.click();
    await p.waitForTimeout(300);
    await plan.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const handle = plan.getByRole("button", { name: "拖曳調整場地深" });
    const hb = await handle.boundingBox();
    await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await p.mouse.down();
    await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + 40, { steps: 6 }); await p.mouse.up();
    const deep = await p.getByRole("spinbutton", { name: /場地深/ }).inputValue();
    check(`${name}：拖曳邊框把場地拉深`, Number(deep) > 600, `深 ${deep}`);
    await undoBtn.click();
    // 椅子物件
    await p.getByLabel("選擇要新增的機具設備").selectOption("chair");
    await p.getByRole("button", { name: "新增", exact: true }).first().click();
    check(`${name}：新增椅子 45×45`, (await plan.locator("g[aria-label^='椅子 45×45']").count()) === 1);
    await undoBtn.click();

    // 標題括號只留坪數
    check(`${name}：場地標題只顯示坪數`, (await p.getByText(/^場地 800 × 600 公分（約 14\.5 坪）$/).count()) === 1);
    // 裝修配置：按鈕打開新增列 → 新增隔間牆 → 點門編輯 → 拖門靠牆自動貼齊 → Delete 刪除
    await p.getByRole("button", { name: "裝修配置" }).click();
    const fxSel = p.getByLabel("選擇要新增的裝修配置");
    check(`${name}：裝修配置列出現在機具設備下方`, await fxSel.isVisible());
    await fxSel.selectOption("fx-wall");
    await p.getByRole("button", { name: "新增", exact: true }).nth(1).click();
    const wallG = plan.locator("g[aria-label^='隔間牆 200×12']");
    check(`${name}：新增隔間牆`, (await wallG.count()) === 1 && (await p.getByRole("button", { name: "刪除 隔間牆" }).isVisible()));
    await p.getByRole("button", { name: "刪除 隔間牆" }).click();
    const doorG = plan.locator("g[aria-label^='大門']");
    await doorG.scrollIntoViewIfNeeded();
    const db = await doorG.locator("rect").first().boundingBox();
    await p.mouse.click(db.x + db.width / 2, db.y + db.height / 2);
    check(`${name}：點門跳出「編輯裝修配置」`, await p.getByRole("dialog", { name: "編輯裝修" }).isVisible());
    await p.getByRole("dialog").getByRole("button", { name: "取消" }).click();
    // 門：180° 改成往外開（開門範圍超出場地）、鏡像換邊
    await doorG.scrollIntoViewIfNeeded();
    const dbx = await doorG.locator("rect").first().boundingBox();
    await p.mouse.click(dbx.x + dbx.width / 2, dbx.y + dbx.height / 2);
    await p.getByRole("dialog").getByRole("button", { name: "取消" }).click();
    const leafPath = () => doorG.locator("path").first().getAttribute("d");
    const before180 = await leafPath();
    await p.getByRole("button", { name: "180°" }).click();
    const after180 = await leafPath();
    const maxY = (d) => Math.max(...d.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 1));
    check(`${name}：門轉 180° 往外開（開門弧線超出場地）`, maxY(after180) > 600, `${before180} → ${after180}`);
    await p.getByRole("button", { name: "鏡像" }).click();
    const mirrored = await leafPath();
    check(`${name}：鏡像後鉸鏈換到另一邊`, mirrored.split(" ")[0] !== after180.split(" ")[0], `${after180.split(" ")[0]} → ${mirrored.split(" ")[0]}`);
    await undoBtn.click(); await undoBtn.click();

    // 門拖到牆邊不會自動貼齊（停在放開的位置、方向不變）
    await p.keyboard.press("Escape");
    await doorG.scrollIntoViewIfNeeded();
    const db2 = await doorG.locator("rect").first().boundingBox();
    const target = await toScreen(p, 740, 300);
    await p.mouse.move(db2.x + db2.width / 2, db2.y + db2.height / 2); await p.mouse.down(); await p.mouse.move(target.x, target.y, { steps: 8 }); await p.mouse.up();
    const dr = await doorG.locator("rect").nth(1).evaluate((el) => ({ x: +el.getAttribute("x"), y: +el.getAttribute("y"), w: +el.getAttribute("width"), h: +el.getAttribute("height") }));
    check(`${name}：門拖到牆邊不會自動貼齊`, dr.x + dr.w < 800 && dr.w > dr.h && dr.y < 590, JSON.stringify(dr));
    await undoBtn.click();

    // 鎖定場地尺寸：欄位停用、把手消失；解鎖後恢復
    await p.getByRole("button", { name: "鎖定尺寸" }).click();
    check(`${name}：鎖定後寬深欄位不能改、邊框把手消失`, (await p.getByRole("spinbutton", { name: /場地寬/ }).isDisabled()) && (await plan.getByRole("button", { name: "拖曳調整場地深" }).count()) === 0);
    await p.reload();
    await plan.waitFor();
    check(`${name}：重新整理後仍是鎖定`, await p.getByRole("button", { name: "尺寸已鎖定" }).isVisible());
    await p.getByRole("button", { name: "尺寸已鎖定" }).click();
    check(`${name}：解除鎖定後可以再改`, !(await p.getByRole("spinbutton", { name: /場地寬/ }).isDisabled()) && (await plan.getByRole("button", { name: "拖曳調整場地深" }).count()) === 1);

    // Delete 快速刪除：點機具（跳出視窗）直接按 Delete
    const sinkG = plan.locator("g[aria-label^='水槽']");
    await sinkG.scrollIntoViewIfNeeded();
    const sb = await sinkG.locator("rect").boundingBox();
    await p.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2);
    await p.keyboard.press("Delete");
    check(`${name}：按 Delete 刪除機具`, (await sinkG.count()) === 0 && !(await p.getByRole("dialog").isVisible()));
    await undoBtn.click();
    check(`${name}：回復上一動救回刪除的機具`, (await sinkG.count()) === 1);
    // 拖曳後選取列的「刪除」按鈕（平板沒有鍵盤時）
    const fr = plan.locator("g[aria-label^='雙門冰箱']");
    await fr.scrollIntoViewIfNeeded();
    const fb = await fr.locator("rect").boundingBox();
    await p.mouse.move(fb.x + fb.width / 2, fb.y + fb.height / 2); await p.mouse.down(); await p.mouse.move(fb.x + fb.width / 2 + 20, fb.y + fb.height / 2 + 20, { steps: 4 }); await p.mouse.up();
    await p.getByRole("button", { name: "刪除", exact: true }).click();
    check(`${name}：選取列的「刪除」按鈕`, (await fr.count()) === 0);
    await undoBtn.click(); await undoBtn.click();

    // 暫時儲存 → 重新整理仍在
    await p.getByRole("button", { name: "暫時儲存" }).click();
    check(`${name}：暫時儲存提示`, await p.getByText(/已暫時儲存在這台裝置/).isVisible());
    await p.reload();
    await plan.waitFor();
    check(`${name}：重新打開後接著原本的平面圖（含走道）`, (await plan.locator("g[aria-label^='走道']").count()) === 2 && (await p.getByText(/上次暫時儲存/).isVisible()));
    await p.screenshot({ path: `${OUT}/${name}-layout-tools.png`, fullPage: name === "mobile" });

    // 下載平面圖 → 清空 → 匯入
    const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "下載平面圖" }).click()]);
    const file = path.join(OUT, `${name}-${dl.suggestedFilename()}`);
    await dl.saveAs(file);
    const svgText = fs.readFileSync(file, "utf8");
    check(`${name}：下載的平面圖是 SVG 且內含工作區資料`, svgText.startsWith("<?xml") && svgText.includes("business-flow-lab-plan"), dl.suggestedFilename());
    await p.getByRole("button", { name: "清空場地" }).click();
    await p.getByRole("button", { name: "確定" }).click();
    check(`${name}：清空後沒有機具`, (await items.count()) === 0);
    await p.getByLabel("選擇平面圖檔").setInputFiles(file);
    await p.getByText(/要匯入「/).waitFor();
    await p.getByRole("button", { name: /^匯入平面圖/ }).last().click();
    check(`${name}：匯入後機具、走道都回來`, (await items.count()) === 15 && (await plan.locator("g[aria-label^='走道']").count()) === 2, `${await items.count()} 件`);
    // 匯入不是本 App 的檔案
    fs.writeFileSync(path.join(OUT, "bad.svg"), "<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    await p.getByLabel("選擇平面圖檔").setInputFiles(path.join(OUT, "bad.svg"));
    const badMsg = await p.getByText(/匯入失敗：這張圖不是從本 App 下載的平面圖/).waitFor({ timeout: 3000 }).then(() => true, () => false);
    check(`${name}：不是本 App 的圖會說明原因`, badMsg);
    check(`${name}：沒有 JavaScript 錯誤`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
  await b.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
