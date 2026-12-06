/**
 * FitMe 第一階段驗收測試（Playwright，桌機＋iPhone 13 模擬）。
 * node tests/e2e.cjs [網址] [截圖資料夾]
 * 測試圖片是程式畫的匿名假人與商品（tests/fixtures），不含真人照片。
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");
const URL = process.argv[2] || "http://localhost:5174/";
const OUT = process.argv[3] || "test-shots";
const FIX = path.join(__dirname, "fixtures");
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

const idb = (p, key) => p.evaluate((k) => new Promise((r) => {
  const q = indexedDB.open("fitme");
  q.onsuccess = () => {
    const db = q.result;
    if (!db.objectStoreNames.contains("kv")) return (db.close(), r(null));
    const g = db.transaction("kv").objectStore("kv").get(k);
    g.onsuccess = () => { r(JSON.parse(JSON.stringify(g.result ?? null, (kk, v) => (v instanceof Blob ? `[blob ${v.size}]` : v)))); db.close(); };
  };
}), key);
const garmentsCount = (p) => p.evaluate(() => new Promise((r) => {
  const q = indexedDB.open("fitme");
  q.onsuccess = () => { const db = q.result; if (!db.objectStoreNames.contains("garments")) return (db.close(), r(0)); const g = db.transaction("garments").objectStore("garments").count(); g.onsuccess = () => (r(g.result), db.close()); };
}));
const pixel = (p, sel, x, y) => p.evaluate(([s, x, y]) => Array.from(document.querySelector(s).getContext("2d").getImageData(x, y, 1, 1).data), [sel, x, y]);
const STAGE = "canvas[aria-label^='穿搭預覽']";
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

(async () => {
  const b = await chromium.launch();
  for (const [name, opts] of [["mobile", { ...devices["iPhone 13"] }], ["desktop", { viewport: { width: 1280, height: 900 } }]]) {
    const ctx = await b.newContext({ ...opts, acceptDownloads: true });
    const p = await ctx.newPage();
    const errors = [];
    const external = [];
    let hfBeforeConsent = -1;
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("request", (r) => { const u = r.url(); if (!/^(https?:\/\/(localhost|127\.0\.0\.1)|data:|blob:)/.test(u)) external.push(u); });
    p.on("dialog", (d) => d.accept());
    await p.goto(URL);

    // 1. 上傳全身照片
    await p.getByLabel("全身照片（相簿）").setInputFiles(path.join(FIX, "mannequin.jpg"));
    await p.getByText("AI 生成穿搭會直接參考這張照片，不需要調整任何定位點。").waitFor();
    check(`${name}：V3.1 主流程不需要對齊定位點`, !(await p.getByLabel("人體定位點（可拖曳校正）").isVisible()));
    await p.getByRole("button", { name: "2D 基礎模式定位點（選用）" }).click();
    await p.getByLabel("人體定位點（可拖曳校正）").waitFor();
    check(`${name}：1 上傳全身照片並找到人體輪廓`, await p.getByText(/已依人體輪廓估算定位點/).isVisible());
    // 手動校正：拖曳一個肩膀點
    const pt = p.getByRole("button", { name: "定位點 shoulderL" });
    const bb = await pt.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await p.mouse.down();
    await p.mouse.move(bb.x + bb.width / 2 - 6, bb.y + bb.height / 2 + 2, { steps: 4 });
    await p.mouse.up();
    check(`${name}：7 定位點可手動校正`, await p.getByText(/已手動校正定位點/).isVisible());
    await p.screenshot({ path: `${OUT}/${name}-1-photo.png` });
    await p.getByRole("button", { name: /下一步/ }).click();

    // 2. 身形資料
    check(`${name}：身高體重未填不能下一步`, await p.getByRole("button", { name: /下一步/ }).isDisabled());
    await p.getByLabel("暱稱").fill("測試");
    for (const [k, v] of [["身高", 170], ["體重", 62], ["肩寬", 44], ["胸圍", 90], ["腰圍", 76], ["臀圍", 94], ["上半身長度", 66], ["腿長", 100]]) await p.getByLabel(k, { exact: true }).fill(String(v));
    await p.screenshot({ path: `${OUT}/${name}-2-measure.png`, fullPage: true });
    await p.getByRole("button", { name: /下一步/ }).click();
    await p.getByRole("radio", { name: /一般舒適/ }).click();
    await p.getByRole("button", { name: "完成，進入試衣間" }).click();
    // V3.2：預設是 AI 生成穿搭（線上）；還沒選商品時不能生成
    await p.getByRole("radio", { name: "AI 生成穿搭" }).waitFor();
    check(`${name}：預設 AI 生成穿搭模式`, (await p.getByRole("radio", { name: "AI 生成穿搭" }).getAttribute("aria-checked")) === "true");
    check(`${name}：線上生成狀態顯示未登入`, await p.getByRole("status", { name: /線上生成：未登入/ }).isVisible());
    check(`${name}：沒選商品時不能生成`, await p.getByRole("button", { name: "AI 生成穿搭", exact: true }).isDisabled());
    for (const b of ["我的全身照", "匯入上衣", "匯入褲子", "尺寸推薦"]) if (!(await p.getByRole("button", { name: b, exact: true }).isVisible())) check(`${name}：V3.1 主要按鈕 ${b}`, false);
    check(`${name}：V3.1 AI 模式沒有拖曳／縮放／旋轉／透明度控制`, (await p.getByLabel("透明度").count()) === 0 && (await p.locator("canvas[aria-label^='穿搭預覽']").count()) === 0);
    await p.getByRole("radio", { name: "基礎模式（2D）" }).click();
    await p.locator(STAGE).waitFor();
    await p.waitForTimeout(800);
    const prof = await idb(p, "profile");
    check(`${name}：2 身形資料存進 IndexedDB`, prof?.m?.chest === 90 && prof.preference === "regular" && prof.nickname === "測試");

    // 3. 重新開啟仍可讀取
    await p.reload();
    await p.locator(STAGE).waitFor();
    check(`${name}：3 重新開啟後仍讀到資料`, await p.getByText("嗨，測試").isVisible());

    // 4. 短袖上衣：去背、手動修正
    await p.getByRole("button", { name: "匯入上衣" }).click();
    await p.getByLabel("商品照片（相簿）").setInputFiles(path.join(FIX, "tee.png"));
    const prev = "canvas[aria-label^='去背預覽']";
    await p.locator(prev).waitFor();
    await p.waitForTimeout(300);
    const corner = await pixel(p, prev, 3, 3);
    const body = await pixel(p, prev, 250, 300);
    check(`${name}：4/6 短袖去背（背景透明、衣服保留）`, corner[3] === 0 && body[3] === 255 && body[0] > 150, `${corner} / ${body}`);
    const cv = await p.locator(prev).boundingBox();
    await p.mouse.move(cv.x + cv.width * 0.5, cv.y + cv.height * 0.6);
    await p.mouse.down();
    await p.mouse.move(cv.x + cv.width * 0.55, cv.y + cv.height * 0.62, { steps: 3 });
    await p.mouse.up();
    const erased = await pixel(p, prev, 250, 312);
    await p.getByRole("button", { name: "復原" }).click();
    await p.waitForTimeout(150);
    const restored = await pixel(p, prev, 250, 312);
    check(`${name}：6 手動擦除與復原`, erased[3] === 0 && restored[3] === 255, `${erased[3]} → ${restored[3]}`);
    check(`${name}：未完成類型標示尚未支援`, await p.getByRole("button", { name: /襯衫（尚未支援）/ }).isVisible());
    await p.screenshot({ path: `${OUT}/${name}-3-cutout.png` });
    await p.getByRole("button", { name: "完成，開始試穿" }).click();
    await p.waitForTimeout(700);
    const chest = await pixel(p, STAGE, 300, 320);
    check(`${name}：8 上衣自動定位到胸前`, chest[0] > 150 && chest[2] < 110, String(chest));

    // 5. 長褲
    await p.getByRole("button", { name: "匯入褲子" }).click();
    await p.getByLabel("商品照片（相簿）").setInputFiles(path.join(FIX, "pants.jpg"));
    await p.locator(prev).waitFor();
    await p.waitForTimeout(300);
    await p.getByRole("button", { name: "完成，開始試穿" }).click();
    await p.waitForTimeout(700);
    const leg = await pixel(p, STAGE, 250, 700);
    check(`${name}：5/8 長褲自動定位到腿部`, leg[2] > 80 && leg[0] < 80, String(leg));
    const thumbs = await p.locator("button[aria-label^='試穿 '] img").evaluateAll((els) => els.map((i) => i.complete && i.naturalWidth > 0));
    check(`${name}：商品縮圖正常顯示`, thumbs.length === 2 && thumbs.every(Boolean), String(thumbs));
    check(`${name}：兩件商品存進本機`, (await garmentsCount(p)) === 2);
    await p.screenshot({ path: `${OUT}/${name}-4-tryon.png` });

    // 9. 手動調整：拖曳＋復原
    await p.getByRole("radio", { name: "上衣" }).click();
    const s0 = (await idb(p, "session")).transforms.top;
    await p.locator(STAGE).scrollIntoViewIfNeeded();
    const st = await p.locator(STAGE).boundingBox();
    const k = st.width / 600;
    await p.mouse.move(st.x + 300 * k, st.y + 320 * k);
    await p.mouse.down();
    await p.mouse.move(st.x + 330 * k, st.y + 340 * k, { steps: 5 });
    await p.mouse.up();
    await p.waitForTimeout(600);
    const s1 = (await idb(p, "session")).transforms.top;
    check(`${name}：9 在照片上拖曳移動上衣`, Math.abs(s1.cx - s0.cx - 30) < 3 && Math.abs(s1.cy - s0.cy - 20) < 3, `${Math.round(s1.cx - s0.cx)},${Math.round(s1.cy - s0.cy)}`);
    await p.getByLabel("衣長").fill("1.2");
    await p.waitForTimeout(500);
    check(`${name}：9 衣長滑桿`, Math.abs((await idb(p, "session")).transforms.top.sy - 1.2) < 0.01);
    await p.getByRole("button", { name: "復原" }).click();
    await p.getByRole("button", { name: "復原" }).click();
    await p.waitForTimeout(500);
    const s2 = (await idb(p, "session")).transforms.top;
    check(`${name}：9 復原兩步回到原位`, Math.abs(s2.cx - s0.cx) < 0.5 && s2.sy === 1);
    await p.getByRole("button", { name: "重做" }).click();
    await p.waitForTimeout(500);
    check(`${name}：9 重做`, Math.abs((await idb(p, "session")).transforms.top.cx - s1.cx) < 0.5);
    await p.getByRole("button", { name: "恢復自動定位" }).click();
    await p.waitForTimeout(500);
    check(`${name}：9 恢復自動定位`, Math.abs((await idb(p, "session")).transforms.top.cx - s0.cx) < 0.5);

    // 10–13. 尺寸推薦
    await p.getByRole("button", { name: "尺寸推薦" }).click();
    const sheet = p.getByRole("dialog", { name: /尺寸推薦/ });
    await sheet.getByLabel("貼上尺寸表文字").fill("尺寸 肩寬 胸寬 衣長\nS 42 46 64\nM 44 50 67\nL 46 53 70\n平量 cm");
    await sheet.getByRole("button", { name: "解析文字到下方表格" }).click();
    check(`${name}：10 解析尺寸表並判定平量`, (await sheet.getByLabel("尺寸表量法").inputValue()) === "garmentFlat" && (await sheet.getByLabel("M 胸圍").inputValue()) === "50");
    check(`${name}：10 未確認前不推薦`, await sheet.getByRole("alert").filter({ hasText: "請先確認" }).isVisible());
    await sheet.getByLabel("M 胸圍").fill("50");
    await sheet.getByRole("checkbox").check();
    const best = await sheet.getByTestId("best-size").textContent();
    check(`${name}：11 推薦尺寸計算正確（胸圍 50×2=100，鬆量 10 → M）`, best === "M", best);
    await sheet.getByLabel("推薦尺寸卡片").screenshot({ path: `${OUT}/${name}-5-size.png` });
    await sheet.getByRole("button", { name: /✓ 胸圍/ }).click();
    check(`${name}：12 缺少胸圍時顯示資料不足、不推薦`, (await sheet.getByRole("alert").filter({ hasText: "資料不足" }).isVisible()) && (await sheet.getByTestId("best-size").count()) === 0);
    await sheet.getByRole("button", { name: /＋胸圍/ }).click();
    for (const s of ["S", "M", "L"]) await sheet.getByLabel(`${s} 胸圍`).fill("40");
    await sheet.getByRole("checkbox").check();
    check(`${name}：13 沒有合適尺寸時正確提示`, await sheet.getByRole("alert").filter({ hasText: "沒有合適尺寸" }).isVisible());
    for (const [s, v] of [["S", "46"], ["M", "50"], ["L", "53"]]) await sheet.getByLabel(`${s} 胸圍`).fill(v);
    await sheet.getByRole("checkbox").check();
    await sheet.getByRole("button", { name: "關閉" }).click();
    await p.waitForTimeout(400);

    // 14. 比較
    await p.getByRole("radio", { name: "原圖" }).first().click();
    await p.waitForTimeout(200);
    const orig = await pixel(p, STAGE, 300, 320);
    await p.getByRole("radio", { name: "前後比較" }).first().click();
    check(`${name}：14 原圖／前後比較`, orig[0] < 120 && (await p.getByLabel("前後比較滑桿").isVisible()), String(orig));
    await p.screenshot({ path: `${OUT}/${name}-6-compare.png` });
    await p.getByRole("radio", { name: "試穿", exact: true }).first().click();

    // 15. 下載
    await p.getByRole("button", { name: "下載" }).click();
    const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "下載 PNG" }).click()]);
    const f = await dl.path();
    const magic = fs.readFileSync(f).subarray(0, 4).toString("hex");
    check(`${name}：15 下載穿搭 PNG`, magic === "89504e47" && fs.statSync(f).size > 10000, `${dl.suggestedFilename()} ${fs.statSync(f).size} bytes`);
    if (name === "mobile") fs.copyFileSync(f, `${OUT}/download-sample.png`);

    // 17. 購物收藏 → 已購買 → 移入衣櫃（16）
    await p.getByRole("button", { name: "收藏", exact: true }).click();
    await p.waitForTimeout(400);
    await p.getByRole("button", { name: "購物收藏" }).click();
    const tee = p.getByLabel(/^收藏 tee/);
    await p.waitForTimeout(300);
    const favImgs = await p.locator("[aria-label^='收藏 '] img").evaluateAll((els) => els.map((i) => i.complete && i.naturalWidth > 0));
    check(`${name}：收藏的穿搭預覽圖正常顯示`, favImgs.length === 2 && favImgs.every(Boolean));
    check(`${name}：17 收藏含商品、預覽、推薦尺寸`, (await p.getByLabel(/^收藏 /).count()) === 2 && (await tee.getByText(/推薦 M/).isVisible()));
    check(`${name}：19 收藏頁沒有橫向溢出`, await noOverflow(p));
    await tee.getByLabel(/購買狀態/).selectOption("bought");
    await tee.getByRole("button", { name: "移入衣櫃" }).click();
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/${name}-7-fav.png`, fullPage: true });
    await p.getByRole("button", { name: "我的衣櫃" }).click();
    check(`${name}：16 已購買移入電子衣櫃`, (await p.getByLabel(/^衣櫃 /).count()) === 1);
    check(`${name}：19 衣櫃頁沒有橫向溢出`, await noOverflow(p));
    await p.getByRole("button", { name: "我的試衣間" }).click();
    check(`${name}：19 試衣間沒有橫向溢出`, await noOverflow(p));

    // V3.2 線上生成：同意前不得連到 Hugging Face；連不上時要誠實顯示失敗，不能拿 2D 疊圖冒充
    await p.route(/huggingface\.co|hf\.space/, (r) => r.abort());
    await p.getByRole("radio", { name: "AI 生成穿搭" }).click();
    await p.getByRole("button", { name: "AI 生成穿搭", exact: true }).click();
    await p.getByRole("alertdialog").waitFor();
    check(`${name}：上傳照片到線上 Demo 前先徵求同意`, (await p.getByRole("alertdialog").innerText()).includes("Hugging Face"));
    hfBeforeConsent = external.filter((u) => /huggingface\.co|hf\.space/.test(u)).length;
    await p.getByRole("button", { name: "同意並生成" }).click();
    await p.getByRole("alert").filter({ hasText: "生成失敗" }).waitFor({ timeout: 20000 });
    check(`${name}：線上服務連不上時顯示生成失敗`, await p.getByText(/生成失敗，沒有產生穿搭照片/).isVisible());
    check(`${name}：失敗時沒有任何假結果`, (await p.getByRole("img", { name: "AI 生成穿搭照片" }).count()) === 0);
    check(`${name}：同意前沒有連到 Hugging Face`, hfBeforeConsent === 0);
    await p.getByRole("radio", { name: "基礎模式（2D）" }).click();

    // 18. 備份、刪除、還原
    await p.getByRole("button", { name: "個人身形" }).click();
    check(`${name}：19 個人身形頁沒有橫向溢出`, await noOverflow(p));
    await p.getByRole("button", { name: "匯出完整備份" }).click();
    const [bk] = await Promise.all([p.waitForEvent("download"), p.getByRole("alertdialog").getByRole("button", { name: "匯出" }).click()]);
    const bkPath = await bk.path();
    const bkJson = JSON.parse(fs.readFileSync(bkPath, "utf8"));
    check(`${name}：匯出備份含照片與衣物`, bkJson.app === "FitMe" && !!bkJson.bodyPhoto?.blob?.__blob && bkJson.garments.length === 2);
    await p.getByRole("button", { name: "清除所有資料" }).click();
    check(`${name}：清除前先在頁面內確認`, await p.getByRole("alertdialog").getByText(/無法復原/).isVisible());
    await p.getByRole("alertdialog").getByRole("button", { name: "全部清除" }).click();
    await p.getByLabel("全身照片（相簿）").waitFor();
    check(`${name}：18 清除所有資料`, (await idb(p, "profile")) === null && (await garmentsCount(p)) === 0);
    await p.reload();
    check(`${name}：18 清除後重開回到建檔`, await p.getByText("步驟 1｜拍攝全身照片").isVisible());

    const other = external.filter((u) => !/huggingface\.co|hf\.space/.test(u));
    check(`${name}：20 除了使用者同意的線上生成外沒有呼叫外部服務`, other.length === 0, other.slice(0, 3).join(" "));
    check(`${name}：沒有 JavaScript 錯誤`, errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
  await b.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
