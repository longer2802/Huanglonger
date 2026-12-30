// 端對端冒煙測試：node tests/e2e/smoke.cjs [baseURL]
// 行情使用 mock.cjs 的「測試用模擬資料」，只在測試中攔截 /api，不會進入正式 App。
const { chromium, devices } = require("playwright");
const { install } = require("./mock.cjs");
const base = process.argv[2] || "http://localhost:5181/";
const out = process.env.SHOTS || "/tmp/";
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await install(page);
  await page.goto(base);
  await page.waitForSelector('[data-testid="last-price"]', { timeout: 30000 });
  await page.waitForTimeout(800);
  const ob = await page.locator('[data-testid="overlay"]').boundingBox();
  const S = () => page.evaluate(() => { const s = __kc.get(); return { n: s.drawings.length, kinds: s.drawings.map((d) => d.kind), sel: s.selected, panel: s.panel, ind: s.indicators.map((i) => i.type), replay: s.replay, bars: s.bars.length }; });

  // 搜尋
  await page.fill('[data-testid="search"]', "0050");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => __kc.get().stock?.code === "0050" && !__kc.get().loading, null, { timeout: 30000 });
  ok((await page.textContent('[data-testid="stock-name"]')).includes("元大台灣50"), "搜尋 0050 並載入");

  // W底：用模擬資料中的實際K棒點位
  await page.click('button:has-text("型態")');
  await page.click('[data-testid="pattern-wbottom"]');
  const pts = await page.evaluate(() => {
    const s = __kc.get(), m = __kcChart.current.mapper(), n = s.bars.length;
    const lo = (a, z) => { let k = a; for (let i = a; i < z; i++) if (s.bars[i].low < s.bars[k].low) k = i; return k; };
    const hi = (a, z) => { let k = a; for (let i = a; i < z; i++) if (s.bars[i].high > s.bars[k].high) k = i; return k; };
    const i1 = lo(n - 60, n - 40), i2 = hi(i1 + 1, n - 20), i3 = lo(i2 + 1, n - 8);
    return [[i1, s.bars[i1].low], [i2, s.bars[i2].high], [i3, s.bars[i3].low]].map(([i, p]) => m.toPx(m.idxAnchor(i, p)));
  });
  for (const p of pts) { await page.mouse.click(ob.x + p.x, ob.y + p.y); await page.waitForTimeout(120); }
  let st = await S();
  ok(st.kinds.includes("pattern"), "W底建立（3 個點）");
  ok(st.panel === "props", "W底建立後打開型態設定");
  const status = await page.textContent('[data-testid="pattern-status"]').catch(() => "");
  ok(["手動假設", "等待確認", "符合確認條件", "符合失效條件", "資料不足"].includes(status), "W底狀態：" + status);
  await page.screenshot({ path: out + "smoke-wbottom.png" });

  // 指標
  await page.click('button:has-text("指標")');
  await page.selectOption('[data-testid="ind-select"]', "MACD");
  await page.click('[data-testid="ind-add"]');
  await page.selectOption('[data-testid="ind-select"]', "BOLL");
  await page.click('[data-testid="ind-add"]');
  await page.selectOption('[data-testid="ind-select"]', "KD");
  await page.click('[data-testid="ind-add"]');
  await page.waitForTimeout(500);
  st = await S();
  ok(st.ind.includes("MACD") && st.ind.includes("BOLL") && st.ind.includes("KD"), "加入 MACD、布林、KD");
  await page.screenshot({ path: out + "smoke-indicators.png" });

  // 未來劇本（多段線，按完成）
  await page.click('button:has-text("未來推演")');
  await page.click('[data-testid="tool-bull"]');
  const lastX = await page.evaluate(() => { const m = __kcChart.current.mapper(); return m.x(m.last); });
  for (const [dx, dy] of [[0, 260], [40, 220], [80, 240], [130, 160]]) { await page.mouse.click(ob.x + lastX + dx, ob.y + dy); await page.waitForTimeout(400); }
  await page.click('[data-testid="finish"]');
  st = await S();
  ok(st.kinds.includes("bull"), "多頭劇本畫在未來區域");
  const fut = await page.evaluate(() => __kc.get().drawings.find((d) => d.kind === "bull").pts.map((a) => a.o));
  ok(fut[fut.length - 1] > 1, "劇本終點以「最後交易日＋未來第 n 根」儲存（o=" + fut[fut.length - 1].toFixed(1) + "）");
  await page.click('button:has-text("未來推演")');
  await page.click('[data-testid="sim-hammer"]');
  st = await S();
  ok(st.kinds.includes("simbar"), "加入模擬K棒（錘子線）");
  ok(st.bars === (await page.evaluate(() => __kc.get().bars.length)), "模擬K棒沒有改動真實K棒數量");
  await page.screenshot({ path: out + "smoke-future.png" });

  // 文字
  await page.click('[data-testid="group-base"]');
  await page.click('[data-testid="tool-text"]');
  await page.mouse.click(ob.x + 300, ob.y + 120);
  await page.fill('[data-testid="text-input"]', "<img src=x onerror=alert(1)> 觀察 520 支撐");
  await page.waitForTimeout(300);
  ok(!(await page.$("img[src=x]")), "文字以純文字顯示（不渲染 HTML）");

  // 選取、刪除、復原
  await page.click('[data-testid="tool-select"]');
  const before = (await S()).n;
  await page.keyboard.press("Delete");
  ok((await S()).n === before - 1, "Delete 刪除選取物件");
  await page.keyboard.press("Control+z");
  ok((await S()).n === before, "Ctrl+Z 復原");

  // 筆記、提交判斷
  await page.click('button:has-text("筆記")');
  await page.fill('[data-testid="note-input"]', "測試筆記");
  await page.click('button:has-text("看多")');
  await page.selectOption('select:near(:text("驗證期限"))', "20").catch(() => {});
  await page.evaluate(() => __kc.set({ horizon: 20, targetPrice: 999 }));
  await page.waitForTimeout(200);
  await page.click('[data-testid="commit"]');
  await page.waitForTimeout(800);
  ok((await page.textContent('[data-testid="toast"]').catch(() => "")).includes("已提交"), "正式提交判斷");

  // 匯出 JSON / PNG
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('button[aria-label="匯出"]').then(() => page.click('text=匯出這張分析 JSON'))]);
  const p = await dl.path();
  const j = JSON.parse(require("fs").readFileSync(p, "utf8"));
  ok(j.app === "k-canvas" && j.data.drawings.length > 3 && j.data.drawings.every((d) => d.pts.every((a) => /^\d{4}-\d{2}-\d{2}$/.test(a.d) && typeof a.p === "number")), "匯出 JSON：座標為日期＋價格");
  const [dl2] = await Promise.all([page.waitForEvent("download"), page.click('button[aria-label="匯出"]').then(() => page.click('text=匯出 PNG 圖片'))]);
  ok((await dl2.suggestedFilename()).endsWith(".png"), "匯出 PNG");

  // 匯入 JSON（含惡意欄位）
  const bad = { ...j, data: { ...j.data, title: "匯入測試", drawings: [...j.data.drawings, { kind: "line", pts: [{ d: "x", o: 0, p: 1 }] }] } };
  require("fs").writeFileSync(out + "bad.json", JSON.stringify(bad));
  await page.click('button:has-text("圖庫")');
  await page.setInputFiles('input[type=file][accept*="json"]', out + "bad.json");
  await page.waitForTimeout(600);
  ok((await page.textContent('[data-testid="toast"]')).includes("匯入失敗"), "格式錯誤的 JSON 會被拒絕");
  require("fs").writeFileSync(out + "good.json", JSON.stringify({ ...j, data: { ...j.data, title: "匯入測試" } }));
  await page.setInputFiles('input[type=file][accept*="json"]', out + "good.json");
  await page.waitForTimeout(800);
  ok((await page.textContent('[data-testid="library-list"]')).includes("匯入測試"), "匯入 JSON 出現在圖庫");
  await page.screenshot({ path: out + "smoke-library.png" });

  // 回放
  await page.click('button:has-text("回放")');
  await page.click('[data-testid="replay-start"]');
  const c1 = (await S()).replay.cut;
  await page.click('[data-testid="replay-next"]');
  ok((await S()).replay.cut === c1 + 1, "回放：下一根");
  await page.screenshot({ path: out + "smoke-replay.png" });
  await page.click('button:has-text("結束")');

  // 統計
  await page.click('[data-testid="stats-run"]');
  await page.waitForTimeout(1500);
  ok((await page.textContent('[data-testid="drawer"]')).includes("尚未到期"), "驗證統計：剛提交的判斷為尚未到期，不計入分母");

  // 白色模式＋美股顏色
  await page.evaluate(() => __kc.set({ settings: { ...__kc.get().settings, theme: "light", colorMode: "us" }, panel: "" }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + "smoke-light.png" });
  await page.evaluate(() => __kc.set({ settings: { ...__kc.get().settings, theme: "dark", colorMode: "tw" } }));

  // 手機（iPhone）＋觸控
  const ctx = await b.newContext({ ...devices["iPhone 14"] });
  const mp = await ctx.newPage();
  await install(mp);
  await mp.goto(base);
  await mp.waitForSelector('[data-testid="last-price"]', { timeout: 30000 });
  await mp.waitForTimeout(800);
  await mp.screenshot({ path: out + "smoke-phone.png" });
  // iPad 橫向
  const ipad = await b.newContext({ ...devices["iPad Pro 11 landscape"] });
  const ip = await ipad.newPage();
  await install(ip);
  await ip.goto(base);
  await ip.waitForSelector('[data-testid="last-price"]', { timeout: 30000 });
  await ip.waitForTimeout(800);
  const ib = await ip.locator('[data-testid="overlay"]').boundingBox();
  const vp = ip.viewportSize();
  ok((ib.width * ib.height) / (vp.width * vp.height) > 0.5, `iPad 主圖區占畫面 ${Math.round((ib.width * ib.height) / (vp.width * vp.height) * 100)}%（不含副圖與座標軸）`);
  await ip.screenshot({ path: out + "smoke-ipad.png" });

  ok(errs.length === 0, "沒有頁面錯誤 " + errs.join(" | "));
  await b.close();
})();
