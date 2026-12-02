/**
 * 跨裝置測試：電腦上改好平面圖 → 下載平面圖 → 用另一台（手機，全新、沒有任何資料）匯入 → 平面圖資料要完全一樣。
 * node tests/e2e-crossdevice.cjs [網址] [資料夾]
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");
const URL = process.argv[2] || "http://localhost:5173/";
const OUT = process.argv[3] || "screenshots";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const layoutOf = (p) => p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("business-flow-lab:v2"));
  const pj = s.projects.find((x) => x.id === s.activeProjectId);
  const sc = pj.scenarios.find((x) => x.id === pj.activeScenarioId);
  return { layout: sc.config.layout, stations: sc.config.stations.map((x) => [x.id, x.name, x.stdSec]) };
});

(async () => {
  const b = await chromium.launch();
  // ── 裝置 A：電腦 ──
  const A = await (await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true })).newPage();
  await A.goto(URL); await A.evaluate(() => localStorage.clear()); await A.reload();
  const planA = A.locator("svg[aria-label^='工作區平面圖']"); await planA.waitFor();
  // 改一些東西：場地尺寸、加椅子、走道、門轉 180°＋鏡像、裝修、鎖定
  const w = A.getByRole("spinbutton", { name: /場地寬/ }); await w.fill("850"); await w.press("Enter");
  await A.getByLabel("選擇要新增的機具設備").selectOption("chair");
  await A.getByRole("button", { name: "新增", exact: true }).first().click();
  await A.getByText("更多設定（名稱、屬於工作站、走道尺寸）").click();
  await A.getByRole("button", { name: "放入走道" }).click();
  const door = planA.locator("g[aria-label^='大門']"); await door.scrollIntoViewIfNeeded();
  const d = await door.locator("rect").first().boundingBox();
  await A.mouse.click(d.x + d.width / 2, d.y + d.height / 2);
  await A.getByRole("dialog").getByRole("button", { name: "取消" }).click();
  await A.getByRole("button", { name: "180°" }).click();
  await A.getByRole("button", { name: "鏡像" }).click();
  await A.getByRole("button", { name: "裝修配置" }).click();
  await A.getByLabel("選擇要新增的裝修配置").selectOption("fx-glass");
  await A.getByRole("button", { name: "新增", exact: true }).nth(1).click();
  await A.getByRole("button", { name: "鎖定尺寸" }).click();
  const before = await layoutOf(A);
  const [dl] = await Promise.all([A.waitForEvent("download"), A.getByRole("button", { name: "下載平面圖" }).click()]);
  const file = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(file);
  const text = fs.readFileSync(file, "utf8");
  check("下載的檔名是英數字（各種裝置都能存）", /^floor-plan-\d+x\d+-\d{4}-\d{2}-\d{2}\.svg$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  check("檔案是可以直接看的 SVG 圖", text.startsWith("<?xml") && text.includes("<svg"));
  check("檔案裡沒有畫面操作用的把手", !text.includes("拖曳調整場地"));

  // ── 裝置 B：手機，全新沒有資料 ──
  const ctxB = await b.newContext({ ...devices["iPhone 13"] });
  const B = await ctxB.newPage();
  await B.goto(URL); await B.evaluate(() => localStorage.clear()); await B.reload();
  await B.locator("svg[aria-label^='工作區平面圖']").waitFor();
  await B.getByLabel("選擇平面圖檔").setInputFiles(file);
  await B.getByText(/要匯入「/).waitFor();
  await B.getByRole("button", { name: /^匯入平面圖/ }).last().click();
  await B.waitForTimeout(300);
  const after = await layoutOf(B);
  check("另一台裝置匯入後，平面圖資料完全一樣", JSON.stringify(after.layout) === JSON.stringify(before.layout));
  const L = after.layout;
  check("包含：場地 850 寬、尺寸鎖定", L.widthCm === 850 && L.sizeLocked === true);
  check("包含：椅子、走道", L.items.some((x) => x.type === "chair") && (L.aisles ?? []).length === 1);
  check("包含：門的 180° 與鏡像、玻璃隔間", L.fixtures.some((f) => f.name === "大門" && f.rot === 180 && f.flip === true) && L.fixtures.some((f) => f.type === "fx-glass"));
  await B.locator("svg[aria-label^='工作區平面圖']").scrollIntoViewIfNeeded();
  await B.screenshot({ path: path.join(OUT, "deviceB-imported.png") });
  await b.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
