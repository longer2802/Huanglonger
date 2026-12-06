/**
 * V3 AI 擬真試穿 端到端測試：用真的 FitMe AI 主機（CatVTON 真實推論）＋同源網頁。
 * node tests/e2e-ai.cjs <主機網址> <人物照片> <商品照片> <輸出資料夾> [逾時分鐘]
 * 需要先啟動 AI 主機（ai-backend/start.sh，或 python -m fitme_ai）並建置網頁（npm run build）。
 * 沒有 GPU 時可用 --allow-cpu --profile cpu-test 啟動主機做流程驗證（很慢）。
 */
const { chromium } = require("playwright");
const fs = require("fs");
const [URL, PERSON, CLOTH, OUT, MIN = "30"] = process.argv.slice(2);
if (!URL || !PERSON || !CLOTH || !OUT) throw new Error("用法：node tests/e2e-ai.cjs <網址> <人物照片> <商品照片> <輸出資料夾>");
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
  await p.getByLabel("人體定位點（可拖曳校正）").waitFor();
  await p.screenshot({ path: `${OUT}/ai-0-landmarks.png` });
  await p.getByRole("button", { name: /下一步/ }).click();
  await p.getByLabel("暱稱").fill("AI 測試");
  for (const [k, v] of [["身高", 170], ["體重", 55], ["肩寬", 39], ["胸圍", 84], ["腰圍", 66], ["臀圍", 90]]) await p.getByLabel(k, { exact: true }).fill(String(v));
  await p.getByRole("button", { name: /下一步/ }).click();
  await p.getByRole("button", { name: "完成，進入試衣間" }).click();

  // 同源：網頁由 AI 主機提供，不用填位址，應自動連上
  await p.getByRole("status", { name: "AI 主機狀態：可以使用" }).first().waitFor({ timeout: 60000 });
  check("同源自動連上 AI 主機，狀態＝可以使用", true);

  await p.getByRole("button", { name: "匯入一件短袖上衣或長褲" }).click();
  await p.getByLabel("商品照片（相簿）").setInputFiles(CLOTH);
  await p.locator("canvas[aria-label^='去背預覽']").waitFor();
  await p.waitForTimeout(500);
  await p.getByRole("button", { name: "完成，開始試穿" }).click();
  await p.locator("canvas[aria-label^='服裝替換遮罩']").waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/ai-1-mask.png`, fullPage: true });

  // 選用：模擬使用者用畫筆／橡皮擦修正遮罩。MASK_FIX="add:x0,y0,x1,y1;erase:x0,y0,x1,y1"（0～1 相對座標）
  if (process.env.MASK_FIX) {
    const cv = p.locator("canvas[aria-label^='服裝替換遮罩']");
    for (const part of process.env.MASK_FIX.split(";")) {
      const [tool, rect] = part.split(":");
      const [x0, y0, x1, y1] = rect.split(",").map(Number);
      await p.getByRole("radio", { name: tool === "add" ? "畫筆" : "橡皮擦" }).click();
      await p.getByLabel("筆刷大小").fill("0.05");
      const bb = await cv.boundingBox();
      const step = 0.025;
      for (let y = y0; y <= y1 + 1e-9; y += step) {
        await p.mouse.move(bb.x + bb.width * x0, bb.y + bb.height * y);
        await p.mouse.down();
        await p.mouse.move(bb.x + bb.width * x1, bb.y + bb.height * y, { steps: 6 });
        await p.mouse.up();
      }
    }
    await p.screenshot({ path: `${OUT}/ai-1b-mask-fixed.png`, fullPage: true });
    check("手動修正遮罩（畫筆＋橡皮擦）", true, process.env.MASK_FIX);
  }

  const t0 = Date.now();
  await p.getByRole("button", { name: "開始 AI 生成" }).click();
  await p.getByRole("alertdialog").waitFor();
  check("傳送照片前先徵求同意", (await p.getByRole("alertdialog").innerText()).includes("不會拿去訓練模型"));
  await p.getByRole("button", { name: "同意並生成" }).click();

  const steps = new Set();
  let shot = false;
  const deadline = Date.now() + Number(MIN) * 60000;
  while (Date.now() < deadline) {
    if (await p.getByRole("img", { name: "AI 試穿結果" }).isVisible().catch(() => false)) break;
    const bar = p.getByRole("progressbar", { name: "生成進度" });
    if (await bar.isVisible().catch(() => false)) {
      steps.add(Number(await bar.getAttribute("aria-valuenow")));
      if (!shot && steps.size >= 3) { await p.screenshot({ path: `${OUT}/ai-2-progress.png` }); shot = true; }
    }
    if (await p.getByRole("alert").isVisible().catch(() => false)) break;
    await p.waitForTimeout(1500);
  }
  const ok = await p.getByRole("img", { name: "AI 試穿結果" }).isVisible();
  const secs = Math.round((Date.now() - t0) / 1000);
  check("真實 CatVTON 生成完成", ok, `${secs} 秒`);
  check("進度來自後端真實步數（觀察到多個不同步數）", steps.size >= 3, [...steps].sort((a, b) => a - b).join(","));
  if (!ok) {
    await p.screenshot({ path: `${OUT}/ai-fail.png`, fullPage: true });
  } else {
    await p.screenshot({ path: `${OUT}/ai-3-result.png` });
    console.log("INFO", await p.getByText(/步・seed/).innerText());
    await p.getByRole("radio", { name: "前後比較" }).click();
    await p.getByLabel("前後比較滑桿").fill("0.5");
    await p.screenshot({ path: `${OUT}/ai-4-compare.png` });
    const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "下載" }).click()]);
    const f = await dl.path();
    check("下載 AI 結果 PNG", fs.readFileSync(f).subarray(0, 4).toString("hex") === "89504e47", `${fs.statSync(f).size} bytes`);
    fs.copyFileSync(f, `${OUT}/ai-result-download.png`);
    await p.getByRole("button", { name: "存到收藏" }).click();
    await p.getByText("已把 AI 試穿圖存到購物收藏").waitFor();
    await p.getByRole("button", { name: "購物收藏" }).click();
    check("收藏頁標示 AI 生成", await p.getByText("AI 生成・僅供參考").first().isVisible());
    await p.screenshot({ path: `${OUT}/ai-5-favorites.png` });
    await p.getByRole("button", { name: "我的試衣間" }).click();
  }

  // 舊版 2D 疊圖對照（同一張人物照、同一件商品）
  await p.getByRole("radio", { name: "快速試穿（2D）" }).click();
  await p.locator("canvas[aria-label^='穿搭預覽']").waitFor();
  await p.waitForTimeout(800);
  await p.locator("canvas[aria-label^='穿搭預覽']").screenshot({ path: `${OUT}/2d-overlay.png` });
  check("沒有連到 AI 主機以外的外部網址", external.length === 0, external.slice(0, 3).join(" "));

  await b.close();
  const pass = results.filter(Boolean).length;
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
