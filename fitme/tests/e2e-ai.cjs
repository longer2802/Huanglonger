/**
 * V3.1 AI 生成穿搭 端到端測試：用真的 FitMe AI 主機（預設 FASHN VTON v1.5 真實推論）＋同源網頁。
 * node tests/e2e-ai.cjs <主機網址> <人物照片> <輸出資料夾> --top=<上衣照片> [--bottom=<褲子照片>]
 *      [--top-type=flat-lay|model] [--bottom-type=flat-lay|model] [--min=逾時分鐘]
 * 需要先啟動 AI 主機（ai-backend/start.sh，或 python -m fitme_ai）並建置網頁（npm run build）。
 * 沒有 GPU 時可用 --allow-cpu 啟動主機做流程驗證（很慢）。
 */
const { chromium } = require("playwright");
const fs = require("fs");
const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const [URL, PERSON, OUT] = args.filter((a) => !a.startsWith("--"));
const MIN = Number(opt.min ?? 60);
if (!URL || !PERSON || !OUT || !(opt.top || opt.bottom)) throw new Error("用法：node tests/e2e-ai.cjs <網址> <人物照片> <輸出資料夾> --top=<上衣> [--bottom=<褲子>]");
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = await ctx.newPage();
  const external = [];
  p.on("request", (r) => { const u = r.url(); if (!u.startsWith(URL) && !/^(data|blob):/.test(u)) external.push(u); });
  await p.goto(URL);

  await p.getByLabel("全身照片（相簿）").setInputFiles(PERSON);
  await p.getByText("AI 生成穿搭會直接參考這張照片").waitFor();
  check("主流程不需要調整定位點", !(await p.getByLabel("人體定位點（可拖曳校正）").isVisible().catch(() => false)));
  await p.getByRole("button", { name: /下一步/ }).click();
  await p.getByLabel("暱稱").fill("AI 測試");
  for (const [k, v] of [["身高", 170], ["體重", 55], ["肩寬", 39], ["胸圍", 84], ["腰圍", 66], ["臀圍", 90]]) await p.getByLabel(k, { exact: true }).fill(String(v));
  await p.getByRole("button", { name: /下一步/ }).click();
  await p.getByRole("button", { name: "完成，進入試衣間" }).click();

  await p.getByRole("status", { name: "AI 主機狀態：可以使用" }).first().waitFor({ timeout: 120000 });
  check("同源自動連上 AI 主機，狀態＝可以使用", true);

  const garments = [];
  for (const [slot, file, type] of [["top", opt.top, opt["top-type"]], ["bottom", opt.bottom, opt["bottom-type"]]]) {
    if (!file) continue;
    await p.getByRole("button", { name: slot === "top" ? "匯入上衣" : "匯入褲子", exact: true }).click();
    await p.getByLabel("商品照片（相簿）").setInputFiles(file);
    await p.locator("canvas[aria-label^='去背預覽']").waitFor();
    await p.waitForTimeout(500);
    await p.getByRole("button", { name: "完成，開始試穿" }).click();
    const row = p.getByLabel(/^已選 /).nth(garments.length);
    await row.waitFor();
    const name = (await row.getAttribute("aria-label")).replace(/^已選 /, "");
    if (type) await p.getByLabel(`${name} 商品照片類型`).selectOption(type);
    garments.push({ slot, name, type: type ?? "flat-lay" });
  }
  check("已選商品", (await p.getByLabel(/^已選 /).count()) === garments.length, garments.map((g) => `${g.slot}:${g.type}`).join(" "));
  check("AI 主流程沒有手動調整控制（透明度／縮放／遮罩編輯）", (await p.getByLabel(/透明度|縮放|旋轉/).count()) === 0 && (await p.locator("canvas[aria-label^='服裝替換遮罩']").count()) === 0);
  await p.screenshot({ path: `${OUT}/ai-1-ready.png`, fullPage: true });

  const t0 = Date.now();
  await p.getByRole("button", { name: "AI 生成穿搭", exact: true }).click();
  await p.getByRole("alertdialog").waitFor();
  check("傳送照片前先徵求同意", (await p.getByRole("alertdialog").innerText()).includes("不會拿去訓練模型"));
  await p.getByRole("button", { name: "同意並生成" }).click();

  const steps = new Set();
  const stages = new Set();
  let shot = false;
  const deadline = Date.now() + MIN * 60000;
  const resultImg = p.getByRole("img", { name: "AI 生成穿搭照片" });
  while (Date.now() < deadline) {
    if (await resultImg.isVisible().catch(() => false)) break;
    const bar = p.getByRole("progressbar", { name: "生成進度" });
    if (await bar.isVisible().catch(() => false)) {
      steps.add(Number(await bar.getAttribute("aria-valuenow")));
      const st = await p.locator("[aria-live='polite'] p").first().innerText().catch(() => "");
      if (st) stages.add(st.trim());
      if (!shot && steps.size >= 3) { await p.screenshot({ path: `${OUT}/ai-2-progress.png` }); shot = true; }
    }
    if (await p.getByRole("alert").isVisible().catch(() => false)) break;
    await p.waitForTimeout(3000);
  }
  const ok = await resultImg.isVisible();
  const secs = Math.round((Date.now() - t0) / 1000);
  check("真實 AI 生成完成", ok, `${secs} 秒`);
  check("進度來自後端真實步數（觀察到多個不同步數）", steps.size >= 3, [...steps].sort((a, b) => a - b).join(","));
  if (garments.length > 1) check("上衣＋褲子分兩階段", [...stages].some((s) => s.includes("第 2／2 階段")), [...stages].slice(0, 4).join(" | "));
  if (!ok) {
    await p.screenshot({ path: `${OUT}/ai-fail.png`, fullPage: true });
  } else {
    await p.screenshot({ path: `${OUT}/ai-3-result.png` });
    console.log("INFO", await p.getByText(/步.*seed/).innerText());
    check("結果標示 AI 穿搭視覺模擬", await p.getByText(/^AI 穿搭視覺模擬・/).isVisible());
    await p.getByRole("radio", { name: "前後比較" }).first().click();
    await p.getByLabel("前後比較滑桿").fill("0.5");
    check("檢視切換為前後比較", (await p.getByRole("radio", { name: "前後比較" }).first().getAttribute("aria-checked")) === "true");
    await p.waitForTimeout(400); // 等切換按鈕的底色動畫結束再截圖
    await p.screenshot({ path: `${OUT}/ai-4-compare.png` });
    await p.getByRole("radio", { name: "AI 穿搭" }).first().click();
    const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "下載圖片" }).click()]);
    const f = await dl.path();
    check("下載 AI 結果 PNG", fs.readFileSync(f).subarray(0, 4).toString("hex") === "89504e47", `${fs.statSync(f).size} bytes`);
    fs.copyFileSync(f, `${OUT}/ai-result-download.png`);
    await p.getByRole("button", { name: "儲存穿搭" }).click();
    await p.getByText("已儲存穿搭").waitFor();
    await p.getByRole("button", { name: "商品收藏" }).click();
    await p.getByText("已把商品與 AI 穿搭照加入購物收藏").waitFor();
    await p.getByRole("button", { name: "購物收藏" }).click();
    check("收藏頁有「我的 AI 穿搭」", await p.getByText("我的 AI 穿搭").isVisible());
    check("收藏標示 AI 穿搭視覺模擬", await p.getByText("AI 穿搭視覺模擬").first().isVisible());
    await p.screenshot({ path: `${OUT}/ai-5-favorites.png`, fullPage: true });
    await p.getByRole("button", { name: "我的試衣間" }).click();
  }

  // 2D 基礎模式仍可單獨使用，且不會冒充 AI 結果
  await p.getByRole("radio", { name: "基礎模式（2D）" }).click();
  await p.locator("canvas[aria-label^='穿搭預覽']").waitFor();
  await p.waitForTimeout(800);
  await p.locator("canvas[aria-label^='穿搭預覽']").screenshot({ path: `${OUT}/2d-basic.png` });
  check("沒有連到 AI 主機以外的外部網址", external.length === 0, external.slice(0, 3).join(" "));

  await b.close();
  const pass = results.filter(Boolean).length;
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
