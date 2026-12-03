/**
 * 儲存與報告：模擬完按「儲存」→ 重新打開回到分析頁且結果一樣；匯出報告是 PDF；專案檔換裝置匯入後完全還原。
 * node tests/e2e-save-report.cjs [網址] [資料夾]
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");
const URL = process.argv[2] || "http://localhost:5173/";
const OUT = process.argv[3] || "screenshots";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

(async () => {
  const b = await chromium.launch();
  for (const [name, opts] of [["desktop", { viewport: { width: 1280, height: 900 } }], ["mobile", { ...devices["iPhone 13"] }]]) {
    const ctx = await b.newContext({ ...opts, acceptDownloads: true });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();
    check(`${name}：沒模擬前「匯出報告」不能按`, await p.getByRole("button", { name: "匯出報告" }).isDisabled());
    // 改一個參數（場地寬 850）→ 模擬 → 分析
    const w = p.getByRole("spinbutton", { name: /場地寬/ }); await w.fill("850"); await w.press("Enter");
    await p.getByRole("button", { name: /3\s*參數設定/ }).click();
    await p.getByRole("button", { name: "開始模擬" }).click();
    await p.getByRole("button", { name: "快速完成" }).click();
    await p.getByRole("button", { name: /看營運分析/ }).click();
    const score1 = await p.getByLabel("順暢度分數").textContent();
    await p.getByRole("button", { name: "儲存", exact: true }).click();
    check(`${name}：按儲存出現提示`, await p.getByText(/已儲存（/).isVisible());
    // 重新打開
    await p.reload();
    await p.getByLabel("順暢度分數").waitFor({ timeout: 10000 });
    const score2 = await p.getByLabel("順暢度分數").textContent();
    check(`${name}：重新打開直接回到營運分析，結果一樣`, score1 === score2, `${score1} → ${score2}`);
    check(`${name}：設定也還在（場地 850）`, (await p.getByRole("button", { name: /1\s*工作區規劃/ }).count()) === 1 && (await p.evaluate(() => JSON.parse(localStorage.getItem("business-flow-lab:v2")).projects[0].scenarios[0].config.layout.widthCm)) === 850);
    check(`${name}：顯示上次儲存時間`, await p.getByText(/上次儲存：/).isVisible());
    // 匯出報告 PDF
    const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }), p.getByRole("button", { name: "匯出報告" }).click()]);
    const pdfPath = path.join(OUT, `${name}-${dl.suggestedFilename()}`);
    await dl.saveAs(pdfPath);
    const buf = fs.readFileSync(pdfPath);
    const pages = (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    check(`${name}：匯出報告是 PDF 檔`, buf.slice(0, 5).toString() === "%PDF-" && /\.pdf$/.test(dl.suggestedFilename()), `${dl.suggestedFilename()}，${(buf.length / 1024).toFixed(0)} KB，${pages} 頁`);
    check(`${name}：PDF 有多頁內容`, pages >= 2);
    // 專案檔：下載 → 全新裝置匯入
    const [dj] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "下載專案檔" }).click()]);
    const jsonPath = path.join(OUT, `${name}-${dj.suggestedFilename()}`);
    await dj.saveAs(jsonPath);
    const fresh = await (await b.newContext(opts)).newPage();
    await fresh.goto(URL); await fresh.evaluate(() => localStorage.clear()); await fresh.reload();
    await fresh.getByLabel("選擇專案檔").setInputFiles(jsonPath);
    await fresh.getByRole("dialog", { name: "匯入專案檔" }).getByRole("button", { name: "匯入" }).click();
    await fresh.getByLabel("順暢度分數").waitFor({ timeout: 10000 });
    const score3 = await fresh.getByLabel("順暢度分數").textContent();
    const w3 = await fresh.evaluate(() => { const s = JSON.parse(localStorage.getItem("business-flow-lab:v2")); return s.projects[0].scenarios[0].config.layout.widthCm; });
    check(`${name}：另一台裝置匯入專案檔，回到分析頁、結果一樣、設定一樣`, score3 === score1 && w3 === 850, `${score3}，場地 ${w3}`);
    check(`${name}：沒有 JavaScript 錯誤`, errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
  await b.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
