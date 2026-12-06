/**
 * V3.2 線上 AI 生成穿搭 端到端測試：真的連到 FASHN VTON 官方 Hugging Face 免費 Space。
 * node tests/e2e-online.cjs <網址> <人物照片> <輸出資料夾> --top=<上衣> [--bottom=<褲子>] [--bottom-type=model] [--min=逾時分鐘]
 * 選用環境變數 HF_TOKEN：自己 Hugging Face 免費帳號的 Read token（增加免費額度）。
 * 會消耗免費額度；額度用完時測試會記錄官方的錯誤訊息，並確認 App 沒有拿假結果冒充。
 */
const { chromium } = require("playwright");
const fs = require("fs");
const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const [BASE, PERSON, OUT] = args.filter((a) => !a.startsWith("--"));
const MIN = Number(opt.min ?? 15);
if (!BASE || !PERSON || !OUT || !(opt.top || opt.bottom)) throw new Error("用法：node tests/e2e-online.cjs <網址> <人物照片> <輸出資料夾> --top=<上衣> [--bottom=<褲子>]");
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = await ctx.newPage();
  const hosts = new Set();
  p.on("request", (r) => { const u = new URL(r.url()); if (!u.href.startsWith(BASE) && !/^(data|blob):/.test(r.url())) hosts.add(u.host); });
  await p.goto(BASE);

  await p.getByLabel("全身照片（相簿）").setInputFiles(PERSON);
  await p.getByText("AI 生成穿搭會直接參考這張照片").waitFor();
  await p.getByRole("button", { name: /下一步/ }).click();
  await p.getByLabel("暱稱").fill("線上測試");
  for (const [k, v] of [["身高", 170], ["體重", 55], ["肩寬", 39], ["胸圍", 84], ["腰圍", 66], ["臀圍", 90]]) await p.getByLabel(k, { exact: true }).fill(String(v));
  await p.getByRole("button", { name: /下一步/ }).click();
  await p.getByRole("button", { name: "完成，進入試衣間" }).click();

  if (process.env.HF_TOKEN) {
    await p.getByRole("button", { name: "線上生成設定" }).click();
    await p.getByLabel("Hugging Face token").fill(process.env.HF_TOKEN);
    await p.getByRole("button", { name: "儲存" }).click();
    await p.keyboard.press("Escape");
  }

  let n = 0;
  for (const [slot, file, type] of [["top", opt.top, opt["top-type"]], ["bottom", opt.bottom, opt["bottom-type"]]]) {
    if (!file) continue;
    await p.getByRole("button", { name: slot === "top" ? "匯入上衣" : "匯入褲子", exact: true }).click();
    await p.getByLabel("商品照片（相簿）").setInputFiles(file);
    await p.locator("canvas[aria-label^='去背預覽']").waitFor();
    await p.waitForTimeout(500);
    await p.getByRole("button", { name: "完成，開始試穿" }).click();
    const row = p.getByLabel(/^已選 /).nth(n++);
    await row.waitFor();
    if (type) await p.getByLabel(`${(await row.getAttribute("aria-label")).replace(/^已選 /, "")} 商品照片類型`).selectOption(type);
  }
  check("同意前沒有連到 Hugging Face", ![...hosts].some((h) => /huggingface|hf\.space/.test(h)), [...hosts].join(" "));
  await p.screenshot({ path: `${OUT}/online-1-ready.png` });

  const t0 = Date.now();
  await p.getByRole("button", { name: "AI 生成穿搭", exact: true }).click();
  await p.getByRole("alertdialog").waitFor();
  check("上傳前徵求同意並說明第三方與額度", /Hugging Face/.test(await p.getByRole("alertdialog").innerText()) && /額度/.test(await p.getByRole("alertdialog").innerText()));
  await p.getByRole("button", { name: "同意並生成" }).click();

  const states = new Set();
  const img = p.getByRole("img", { name: "AI 生成穿搭照片" });
  const deadline = Date.now() + MIN * 60000;
  let shot = false;
  while (Date.now() < deadline) {
    if (await img.isVisible().catch(() => false)) break;
    if (await p.getByRole("alert").isVisible().catch(() => false)) break;
    const st = await p.getByRole("status", { name: "生成狀態" }).innerText().catch(() => "");
    if (st) { states.add(st); if (!shot) { await p.screenshot({ path: `${OUT}/online-2-progress.png` }); shot = true; } }
    await p.waitForTimeout(1000);
  }
  const secs = Math.round((Date.now() - t0) / 1000);
  console.log("STATES", [...states].join(" | "));
  console.log("HOSTS", [...hosts].join(" "));
  check("瀏覽器真的連到官方 Space", [...hosts].some((h) => /hf\.space/.test(h)));
  if (await img.isVisible()) {
    check("線上真實生成完成", true, `${secs} 秒`);
    await p.screenshot({ path: `${OUT}/online-3-result.png` });
    const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "下載圖片" }).click()]);
    fs.copyFileSync(await dl.path(), `${OUT}/online-result.${dl.suggestedFilename().split(".").pop()}`);
    check("下載結果", fs.statSync(`${OUT}/online-result.${dl.suggestedFilename().split(".").pop()}`).size > 10000);
  } else {
    const msg = await p.getByRole("alert").innerText().catch(() => "（逾時）");
    console.log("ERROR", msg);
    await p.screenshot({ path: `${OUT}/online-3-error.png` });
    check("沒有生成時如實顯示失敗、沒有假結果", /生成失敗/.test(msg) && (await img.count()) === 0, msg.replace(/\s+/g, " ").slice(0, 160));
    check("線上真實生成完成", false, `${secs} 秒，未生成（見 ERROR）`);
  }
  await b.close();
  const pass = results.filter(Boolean).length;
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
