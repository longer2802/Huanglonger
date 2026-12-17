// 端對端測試：node e2e/app.e2e.cjs（BASE 預設 http://localhost:4180）
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const BASE = process.env.BASE || "http://localhost:4180";
const SHOTS = process.env.SHOTS || path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("✓", m); } else { fail++; console.log("✗", m); } };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept(d.type() === "prompt" ? "e2e 版本" : undefined));
  const text = () => page.locator("body").innerText();
  const noBad = async (where) => { const t = await text(); ok(!/NaN|Infinity|undefined/.test(t), `${where}：沒有 NaN / Infinity / undefined`); };
  const noHScroll = async (where) => { const w = await page.evaluate(() => document.documentElement.scrollWidth); ok(w <= 391, `${where}：手機寬度無水平捲動 (${w})`); };
  // 沙箱無法連到 CDN／OSM 圖磚時，以 E2E_ASSETS 目錄內的同版本檔案代答（leaflet.js、leaflet.css、towns-10t.json）
  if (process.env.E2E_ASSETS) {
    const A = process.env.E2E_ASSETS;
    await ctx.route(/(cdn\.jsdelivr\.net|unpkg\.com)\/(npm\/)?(leaflet@1\.9\.4\/dist\/leaflet\.(js|css)|taiwan-atlas@2021\.9\.20\/towns-10t\.json)/, (r) => {
      const f = r.request().url().split("/").pop();
      r.fulfill({ status: 200, contentType: f.endsWith(".js") ? "application/javascript" : f.endsWith(".css") ? "text/css" : "application/json", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(path.join(A, f)) });
    });
    const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64");
    await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: "image/png", body: PNG }));
  }
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true });

  await page.goto(BASE + "/");
  await page.waitForSelector("text=房產投資雷達");
  await page.waitForSelector("text=投資組合");
  ok(await page.locator(".hr-entry, .hr-hero").count() === 0, "首頁改為儀表板（移除入口方塊與橫幅）");
  ok((await text()).includes("房產資料總覽"), "首頁標題為「房產資料總覽」");
  ok((await page.locator(".hr-nav button").allInnerTexts()).join("").replace(/\s/g, "") === "首頁行情房貸試算比較設定", "底部導覽：首頁／行情／房貸試算／比較／設定");
  const icon = await page.evaluate(() => document.querySelector('link[rel~="icon"]')?.href || "");
  ok(icon.startsWith("data:image/svg+xml"), "favicon 為 House ROI Logo");
  await noHScroll("首頁");
  await shot("01-home");

  // 標準測試案例
  await page.getByRole("button", { name: "載入示範資料" }).first().click();
  await page.waitForSelector("text=六大投資報酬率");
  const t1 = await text();
  for (const [s, m] of [["4.80%", "毛租金投報率 4.80%"], ["4.03%", "淨租金投報率 4.03%"], ["3.88%", "全成本淨投報 3.88%"], ["2.09%", "現金報酬率 2.09%"], ["6.79%", "權益報酬率 6.79%"], ["$22,127", "每月房貸本息 22,127"], ["$2,700,000", "初期投入 2,700,000"]]) ok(t1.includes(s), m);
  const cf = t1.match(/年度淨現金流（稅前）\n\$([\d,]+)/);
  ok(cf && Math.abs(+cf[1].replace(/,/g, "") - 56500) < 200, "年度稅前淨現金流約 56,500（" + (cf && cf[1]) + "）");
  const mcf = t1.match(/每月平均淨現金流（稅前）\n\$([\d,]+)/);
  ok(mcf && Math.abs(+mcf[1].replace(/,/g, "") - 4700) < 30, "每月淨現金流約 4,700（" + (mcf && mcf[1]) + "）");
  const pr = t1.match(/本年度償還本金\n\$([\d,]+)/);
  ok(pr && Math.abs(+pr[1].replace(/,/g, "") - 127000) < 1000, "第一年本金約 12.7 萬（" + (pr && pr[1]) + "）");
  ok(t1.includes("示範資料"), "標示為示範資料");
  await noBad("總覽"); await noHScroll("總覽");
  await shot("02-overview");
  await page.locator(".hr-help").first().click();
  ok(await page.locator(".hr-sheet").isVisible(), "問號說明可開啟");
  ok((await page.locator(".hr-sheet").innerText()).includes("不代表實際獲利"), "毛投報說明內容");
  await page.getByRole("button", { name: "關閉" }).click();
  await page.getByRole("button", { name: "初學者：這些投報率差在哪？" }).click();
  ok((await text()).includes("不代表每年能領到 4% 的現金"), "初學者教學說明");

  await page.locator(".hr-flow button", { hasText: "銀行貸款試算" }).click();
  await page.waitForSelector("text=還款明細");
  ok((await text()).includes("第 360 期"), "貸款清償日期（第 360 期）");
  await page.getByRole("tab", { name: "逐月（完整）" }).click();
  ok(await page.locator(".hr-table tbody tr").count() === 360, "完整逐月明細 360 期");
  await noBad("貸款");

  await page.locator(".hr-flow button", { hasText: "合理買價反推" }).click();
  await page.waitForSelector("text=符合目標的最高買入價格");
  ok((await text()).includes("$10,733,333"), "目標淨投報 3% → 最高買價 10,733,333");
  await page.getByRole("tab", { name: "目標現金報酬" }).click();
  await page.getByRole("button", { name: "4%" }).click();
  ok((await text()).includes("需議價"), "目標現金報酬 4% → 需議價");
  await noBad("反推");

  await page.getByRole("button", { name: "損益兩平" }).click();
  await page.waitForSelector("text=損益兩平月租金");
  const be = await text();
  ok(be.includes("$26,867") || be.includes("$26,866"), "損益兩平月租金約 26,867");
  ok(be.includes("6 個月預備金"), "3/6/12 個月預備金");
  await noBad("損益兩平");

  await page.locator(".hr-flow button", { hasText: "長期資產模擬" }).click();
  await page.waitForSelector("text=7. 初期資金與最終回收資金");
  ok(await page.locator(".hr-chart").count() === 7, "長期模擬 7 張圖表");
  await page.getByRole("tab", { name: "30年" }).click();
  await page.locator(".hr-chart svg").nth(2).click({ position: { x: 220, y: 90 } });
  ok(await page.locator(".hr-chart-detail").count() === 1, "點擊圖表顯示詳細數值");
  await noBad("長期模擬"); await noHScroll("長期模擬");
  await shot("03-sim");

  await page.locator(".hr-flow button", { hasText: "風險壓力測試" }).click();
  await page.waitForSelector("text=單項壓力測試");
  const st = await text();
  ok(st.includes("保守") && st.includes("樂觀") && st.includes("DSCR"), "三情境與 DSCR");
  ok(st.includes("房價一次下跌 20%") && st.includes("突發修繕 30 萬"), "單項壓力測試");
  await noBad("壓力測試");

  await page.locator(".hr-flow button", { hasText: "投資健康度" }).click();
  await page.waitForSelector("text=調整權重");
  ok((await text()).includes("評估未完成"), "缺市場資料 → 評估未完成");
  await noBad("健康度");

  // 新增物件流程
  await page.goto(BASE + "/#/home");
  await page.getByRole("button", { name: "新增物件" }).click();
  await page.waitForSelector("text=物件基本資料");
  await page.getByLabel("物件名稱").fill("e2e 測試物件");
  await page.getByLabel("縣市").selectOption("新北市");
  await page.getByLabel("行政區").selectOption("板橋區");
  await page.getByLabel("建物坪數").fill("30");
  await page.getByRole("button", { name: "下一步" }).click();
  await page.getByLabel("預計成交價格").fill("1200");
  await page.getByLabel("其他購入成本").fill("200000");
  await page.getByRole("button", { name: "下一步" }).click();
  const loanF = page.getByLabel("貸款金額", { exact: true });
  ok((await loanF.inputValue()) === "840", "預設 7 成 → 貸款金額 840 萬");
  await loanF.fill("960");
  const loanHint = await page.locator(".hr-field", { has: loanF }).locator(".hr-field-hint").innerText();
  ok(loanHint.includes("貸款成數 80.0%") && loanHint.includes("頭期款 $2,400,000"), "輸入貸款金額 960 萬 → 自動算出成數 80%、頭期款 2,400,000");
  ok((await page.getByLabel("貸款成數").count()) === 0 && (await page.getByLabel("頭期款").count()) === 0, "不再需要輸入頭期款／貸款成數");
  await loanF.fill("1300");
  ok((await page.locator(".hr-field", { has: loanF }).locator(".hr-field-hint").innerText()).includes("貸款成數 100.0%"), "貸款金額超過成交價時以成交價為上限");
  await loanF.fill("960");
  await page.getByLabel("房貸年利率").fill("2");
  await page.getByLabel("寬限期").fill("2");
  const payNoLife = await page.locator(".hr-live b").first().innerText();
  await page.getByLabel("房貸壽險貸款金額").fill("60");
  await page.getByLabel("房貸壽險年期").fill("20");
  await page.getByLabel("房貸壽險年利率").fill("2.2");
  const ql = 0.022 / 12, lifePay = Math.round(600000 * ql / (1 - Math.pow(1 + ql, -240)));
  const lifeTxt = await text();
  ok(lifeTxt.includes("房貸壽險每月還款 $" + lifePay.toLocaleString("en-US")) && lifeTxt.includes("房貸壽險月付"), "房貸壽險 60 萬、20 年、2.2% → 每月 " + lifePay);
  const payLife = await page.locator(".hr-live b").first().innerText();
  const n$ = (t) => +t.replace(/[^\d-]/g, "");
  ok(Math.abs(n$(payLife) - n$(payNoLife) - lifePay) <= 1, "房貸壽險月付計入每月還款（" + payNoLife + " → " + payLife + "）");
  await shot("04a-life-ins");
  await page.getByLabel("房貸壽險貸款金額").fill("0");
  ok(n$(await page.locator(".hr-live b").first().innerText()) === n$(payNoLife), "房貸壽險歸零後月付還原");
  await page.getByRole("button", { name: "下一步" }).click();
  await page.getByLabel("預計每月租金（基準）").fill("28000");
  await page.getByLabel("管理費").fill("24000");
  await page.getByRole("button", { name: "下一步" }).click();
  await page.getByLabel("假設房價年漲跌率").fill("-1");
  await page.getByRole("button", { name: "查看分析結果" }).click();
  await page.waitForSelector("text=六大投資報酬率");
  const t2 = await text();
  ok(t2.includes("$16,000"), "寬限期月付只繳息 16,000");
  ok(t2.includes("2.80%"), "毛投報 2.80%");
  await noBad("新物件總覽");
  await page.screenshot({ path: path.join(SHOTS, "04-new.png") });

  // 錯誤輸入
  await page.goto(BASE + "/#/calc/input/loan");
  await page.getByLabel("貸款年限").fill("2");
  ok((await text()).includes("寬限期必須小於貸款年限"), "寬限期 ≥ 年限顯示錯誤");
  await page.getByLabel("貸款年限").fill("30");

  // 額外貸款：以他屋抵押增貸 100 萬支付自備款
  await page.getByRole("button", { name: "新增額外貸款" }).click();
  await page.getByLabel("貸款名稱").fill("自住屋增貸");
  await page.getByLabel("額外貸款金額").fill("100");
  await page.getByLabel("額外貸款年利率").fill("2.6");
  await page.getByLabel("額外貸款年限").fill("20");
  const tx = await text();
  ok(tx.includes("第 1 期月付 $5,348"), "額外貸款月付 5,348");
  ok(tx.includes("額外貸款月付\n$5,348") && tx.includes("$21,348"), "每月還款合計 16,000 + 5,348 = 21,348");
  ok(tx.includes("$1,600,000") && tx.includes("已扣除額外貸款 $1,000,000"), "初期實際投入資金扣除額外貸款 → 1,600,000");
  await page.getByLabel("還款方式").selectOption("interest");
  ok((await text()).includes("第 20 年底需一次還本剩餘本金"), "只繳息、到期還本提示");
  await page.getByLabel("還款方式").selectOption("annuity");
  // 額外貸款的提前還款
  await page.getByRole("button", { name: "新增此筆提前還款" }).click();
  await page.getByLabel("提前還款：第幾年底").fill("5");
  await page.getByLabel("提前還款金額").fill("30");
  ok((await text()).includes("提前還款於該年最後一期扣除"), "額外貸款提前還款說明");
  await page.getByLabel("提前還款：第幾年底").fill("25");
  ok((await text()).includes("提前還款年份須介於 1～20"), "提前還款年份超過年限顯示錯誤");
  await page.getByLabel("提前還款：第幾年底").fill("5");
  ok((await page.getByLabel("額外貸款金額").inputValue()) === "100" && (await text()).includes("$1,000,000"), "額外貸款金額以「萬」輸入（100 萬 = $1,000,000）");
  await page.getByLabel("提前還款金額").fill("120");
  ok((await text()).includes("超過此筆貸款金額"), "提前還款超過貸款金額時提示");
  await page.getByLabel("提前還款金額").fill("30");
  ok(!(await text()).includes("超過此筆貸款金額"), "提前還款金額合理時不提示");
  await page.goto(BASE + "/#/calc/loan");
  await page.waitForSelector("text=額外貸款：自住屋增貸");
  ok((await text()).includes("每月還款合計（第 1 期）"), "貸款頁顯示還款合計與額外貸款");
  ok((await text()).includes("提前還款合計\n$300,000"), "額外貸款卡顯示提前還款合計");
  await noBad("額外貸款");
  await page.goto(BASE + "/#/calc/overview");
  await page.waitForSelector("text=六大投資報酬率");
  ok((await text()).includes("含額外貸款餘額"), "出售淨回收扣除額外貸款餘額");
  await noBad("額外貸款總覽");
  await shot("04b-extra-loan");

  // 儲存（確認視窗）與首頁編輯
  await page.goto(BASE + "/#/home");
  await page.waitForSelector("text=e2e 測試物件");
  ok(await page.locator(".hr-prop", { hasText: "e2e 測試物件" }).locator(".hr-badge", { hasText: "草稿・未儲存" }).count() === 1, "新增物件未按儲存前標示為草稿");
  ok((await page.locator(".hr-card-h").first().innerText()).trim() === "投資組合" && (await page.locator(".hr-port-sub").innerText()).includes("已購入／裝修／出租／空租／待出售"), "投資組合標題下方顯示狀態說明");
  await page.goto(BASE + "/#/calc/input/basic");
  await page.waitForSelector("text=物件基本資料");
  ok((await text()).includes("尚未儲存"), "輸入頁顯示尚未儲存");
  await page.getByRole("button", { name: "儲存", exact: true }).click();
  ok(await page.locator(".hr-sheet").isVisible() && (await page.locator(".hr-sheet").innerText()).includes("是否儲存「e2e 測試物件」的物件資料"), "按儲存跳出確認視窗");
  await page.getByRole("button", { name: "取消" }).click();
  ok(await page.locator(".hr-sheet").count() === 0 && (await text()).includes("尚未儲存"), "取消後不儲存");
  await page.getByRole("button", { name: "儲存", exact: true }).click();
  await page.getByRole("button", { name: "確認儲存" }).click();
  ok((await text()).includes("已儲存「e2e 測試物件」") && (await text()).includes("上次儲存："), "確認後完成儲存");
  await page.locator(".hr-note button.hr-link", { hasText: "回首頁" }).click();
  await page.waitForSelector("text=投資組合");
  const propCard = page.locator(".hr-prop", { hasText: "e2e 測試物件" });
  ok(await propCard.locator(".hr-badge").count() === 0, "儲存後首頁不再標示草稿");
  await propCard.getByRole("button", { name: "編輯「e2e 測試物件」" }).click();
  await page.waitForSelector("text=物件基本資料");
  ok((await page.getByLabel("物件名稱").inputValue()) === "e2e 測試物件", "首頁「編輯」開啟該物件的輸入頁");
  await noHScroll("儲存列");

  // 首頁儀表板：比較、版本
  await page.goto(BASE + "/#/home");
  await page.waitForSelector("text=投資組合");
  const cmpBtns = page.getByRole("button", { name: "加入比較", exact: true });
  await cmpBtns.first().click(); await cmpBtns.first().click();
  await page.getByRole("button", { name: "版本・實際收益" }).first().click();
  await page.getByRole("button", { name: "儲存目前版本" }).click();
  ok((await text()).includes("e2e 版本"), "儲存歷史試算版本");
  await page.getByLabel("實際月租金").fill("27000");
  ok((await text()).includes("−$1,000"), "預估 vs 實際差異");
  await noBad("儀表板");
  ok(!(await text()).includes("資料備份與隱私"), "儀表板不含設定項目");

  // 房貸試算
  await page.goto(BASE + "/#/loan");
  await page.waitForSelector("text=試算結果");
  const r0 = 0.022 / 12, P0 = 12000000, pay0 = Math.round(P0 * r0 / (1 - Math.pow(1 + r0, -360)));
  ok((await text()).includes("$" + pay0.toLocaleString("en-US")), "預設 1500 萬×8 成、2.2%、30 年 → 月付 " + pay0);
  await page.getByLabel("寬限期（只繳利息）").fill("2");
  const lt = await text();
  ok(lt.includes("寬限期 2 年內每月") && lt.includes("$22,000") && lt.includes("寬限期後每月"), "寬限期月付（只繳利息 22,000）");
  await page.getByRole("tab", { name: "本金平均攤還" }).click();
  ok((await text()).includes("月付最高"), "本金平均攤還");
  await page.getByRole("tab", { name: "直接輸入貸款金額" }).click();
  await page.getByLabel("貸款金額", { exact: true }).fill("500");
  ok((await text()).includes("$5,000,000"), "直接輸入貸款金額（萬）");
  await page.getByLabel("房貸壽險貸款金額").fill("60");
  const lt2 = await text();
  ok(lt2.includes("房貸壽險每月還款") && lt2.includes("每月合計（房貸＋壽險"), "房貸試算：房貸壽險月付與合計");
  await page.getByLabel("房貸壽險貸款金額").fill("0");
  ok(await page.locator(".hr-table tbody tr").count() === 30, "逐年明細 30 列");
  await noBad("房貸試算"); await noHScroll("房貸試算"); await shot("04c-loan");

  // 右上角：初學者／投資者切換
  ok(await page.locator(".hr-who button.on").innerText() === "初學者", "預設為初學者");
  await page.locator(".hr-who button", { hasText: "投資者" }).click();
  await page.waitForTimeout(300);
  ok((await page.locator(".hr-nav button").allInnerTexts()).join("").replace(/\s/g, "") === "首頁行情投資試算比較設定", "投資者：中間分頁改為「投資試算」");
  ok(page.url().includes("#/calc"), "在房貸試算頁切換投資者 → 進入投資試算");
  const flow = (await page.locator(".hr-flow button").allInnerTexts()).map((x) => x.replace(/\s/g, "")).join("|");
  ok(flow.startsWith("1輸入區域物件|2銀行貸款試算|3現金流分析|4合理買價反推|5長期資產模擬|6風險壓力測試|7產生投資評估"), "投資試算 7 個步驟（" + flow + "）");
  await page.locator(".hr-flow button", { hasText: "輸入區域物件" }).click();
  await page.waitForSelector("text=物件名稱");
  ok(page.url().includes("#/calc/input"), "步驟 1 輸入區域物件");
  await page.locator(".hr-flow button", { hasText: "產生投資評估" }).click();
  await page.waitForSelector("text=資料來源、計算公式及免責聲明");
  ok(await page.locator(".hr-nav button.on").innerText() === "投資試算" && await page.locator(".hr-flow button.on").innerText().then((x) => x.includes("產生投資評估")), "步驟 7 產生投資評估報告");
  await noHScroll("投資試算");
  await shot("04d-invest");
  await page.locator(".hr-who button", { hasText: "初學者" }).click();
  await page.waitForTimeout(300);
  ok((await page.locator(".hr-nav button").allInnerTexts()).join("").replace(/\s/g, "") === "首頁行情房貸試算比較設定" && page.url().includes("#/loan"), "切回初學者：中間分頁恢復「房貸試算」");

  // 設定
  await page.goto(BASE + "/#/settings");
  await page.waitForSelector("text=資料備份與隱私");
  const stt = await text();
  ok(stt.includes("匯出備份") && stt.includes("顯示設定") && stt.includes("方案與會員") && !stt.includes("投資組合"), "設定頁：備份、顯示、方案");
  ok(stt.includes("資料來源與串接狀態") && stt.includes("591 租屋行情") && stt.includes("OpenStreetMap"), "資料來源移到設定頁");
  await page.goto(BASE + "/#/compare");
  await page.waitForSelector(".hr-table.cmp");
  ok(await page.locator(".hr-table.cmp thead th").count() === 3, "比較 2 間物件");
  await page.getByRole("button", { name: "IRR 最高" }).click();
  await noBad("比較"); await shot("05-compare");

  // 行情
  await page.goto(BASE + "/#/market");
  await page.getByLabel("縣市").selectOption("臺北市");
  await page.waitForSelector(".hr-maplabel", { timeout: 30000 }).catch(() => {});
  await page.waitForFunction(() => document.querySelectorAll(".hr-maplabel").length === 12, null, { timeout: 10000 }).catch(() => {}); // 先顯示目前物件縣市，切換後舊標籤需移除
  const nLab = await page.locator(".hr-maplabel").count();
  ok(nLab === 12, "OpenStreetMap 地圖顯示臺北市 12 區中位數標籤（" + nLab + "）");
  ok((await page.locator(".leaflet-control-attribution").innerText()).includes("OpenStreetMap"), "地圖標示 OpenStreetMap 來源");
  ok((await page.locator(".hr-maplabel").allInnerTexts()).some((x) => x.includes("大安") && /\d+\.\d/.test(x)), "大安區顯示每坪中位數");
  ok((await text()).includes("內建快照：內政部實價登錄"), "標示內建快照來源與期間");
  await page.waitForTimeout(500);
  await page.locator(".leaflet-interactive").first().click({ force: true });
  await page.waitForSelector("text=住宅行情");
  ok((await text()).includes("每坪單價中位數"), "點地圖行政區顯示細節");
  await noHScroll("行情地圖"); await shot("06a-market-map");
  if (!process.env.SKIP_MOI) {
    await page.getByRole("button", { name: /更新 臺北市 最近 4 季官方資料/ }).click();
    await page.waitForSelector("text=/已取得 臺北市|無法連線|找不到/", { timeout: 180000 });
    const lv = await text();
    ok(/已取得 臺北市 最近 4 季官方資料/.test(lv) && /共 4 季（.*線上更新/.test(lv), "線上下載內政部最近 4 季實價登錄、合併後更新地圖");
    await page.waitForTimeout(500); const nl2 = await page.locator(".hr-maplabel").count(); ok(nl2 === 12, "更新後地圖仍為 12 區（" + nl2 + "）");
    await page.getByRole("button", { name: "改回內建快照" }).click();
    // 自訂實價登錄期間
    await page.getByRole("tab", { name: "自訂年月" }).click();
    await page.getByLabel("開始年份").selectOption("2026");
    await page.getByLabel("開始月份").selectOption("01");
    await page.getByLabel("結束年份").selectOption("2025");
    ok((await text()).includes("開始月份不能晚於結束月份"), "自訂期間：開始晚於結束時提示錯誤");
    await page.getByLabel("開始年份").selectOption("2024");
    await page.getByLabel("結束年份").selectOption("2024");
    await page.getByLabel("結束月份").selectOption("12");
    await page.getByRole("button", { name: /抓取 臺北市 2024\/01～2024\/12 資料/ }).click();
    await page.waitForSelector("text=/已取得 臺北市 交易期間|無法連線|尚未發布/", { timeout: 240000 });
    const rv = await text();
    ok(rv.includes("已取得 臺北市 交易期間 2024/01～2024/12") && rv.includes("交易期間 2024/01～2024/12（"), "自訂期間 2024/01～2024/12：自動下載 5 季並更新地圖");
    await page.waitForTimeout(500); const nl3 = await page.locator(".hr-maplabel").count(); ok(nl3 === 12, "自訂期間地圖 12 區（" + nl3 + "）");
    await shot("06c-market-range");
    await page.getByRole("button", { name: "改回內建快照" }).click();
    await page.getByRole("tab", { name: "最近 4 季" }).click();
  }
  const mt0 = await text();
  ok(!mt0.includes("手動登錄行情") && !mt0.includes("行情紀錄") && !mt0.includes("資料來源與串接狀態"), "行情頁不再顯示手動登錄、行情紀錄與資料來源");
  // 選行政區 → 地圖自動放大到該區
  await page.getByLabel("縣市").selectOption("新北市");
  await page.waitForTimeout(600);
  const selBox = async () => page.evaluate(() => {
    const m = document.querySelector(".hr-map").getBoundingClientRect();
    const p = [...document.querySelectorAll("path.leaflet-interactive")].find((x) => x.getAttribute("stroke") === "#1d4ed8");
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { w: r.width / m.width, h: r.height / m.height };
  });
  await page.getByLabel("行政區").selectOption("板橋區");
  await page.waitForTimeout(800);
  const bx = await selBox();
  ok(bx && Math.max(bx.w, bx.h) > 0.6, "選擇板橋區後地圖自動放大到該區（" + (bx ? Math.round(Math.max(bx.w, bx.h) * 100) + "%" : "無") + "）");
  ok((await text()).includes("新北市板橋區｜住宅行情"), "顯示所選行政區行情");
  ok((await text()).includes("同一天、同總價、同坪數"), "提示同日同價的多筆成交");
  await shot("06b-market-zoom");
  const csv = ["鄉鎮市區,交易標的,土地位置建物門牌,交易年月日,建物型態,建物移轉總面積平方公尺,總價元,單價元平方公尺,車位總價元,車位移轉總面積平方公尺,備註,編號", "The villages and towns urban district,a,b,c,d,e,f,g,h,i,j,k"];
  for (let i = 0; i < 12; i++) csv.push(`板橋區,房地(土地+建物),板橋區某路1~50號,11303${10 + i},住宅大樓(11層含以上有電梯),99.17355,${15000000 + i * 200000},,0,0,,X${i}`);
  const f = path.join(SHOTS, "test_lvr_a.csv");
  fs.writeFileSync(f, csv.join("\n"));
  await page.locator('input[type=file][accept*="csv"]').setInputFiles(f);
  await page.waitForSelector("text=匯入完成");
  const mk = await text();
  ok(mk.includes("保留 12 筆") && mk.includes("匯入檔案 test_lvr_a.csv"), "匯入官方格式 CSV（12 筆）並更新地圖");
  ok(mk.includes("12 筆") && mk.includes("每坪單價中位數"), "匯入後顯示樣本數與中位數");
  await page.getByRole("button", { name: "套用到目前物件" }).first().click();
  await page.getByRole("button", { name: "改回內建快照" }).click();
  await noBad("行情"); await shot("06-market");

  await page.goto(BASE + "/#/calc/health");
  await page.waitForSelector("text=調整權重");
  ok(!(await text()).includes("缺少市場行情或坪數"), "套用行情後市場價格可評分");

  // 報告與分享
  await page.goto(BASE + "/#/report");
  await page.waitForSelector("text=資料來源、計算公式及免責聲明");
  ok(await page.locator(".hr-page").count() === 10, "報告 10 頁");
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV 財務明細" }).click();
  const dlf = (await dl).suggestedFilename(); ok(dlf.endsWith(".csv"), "匯出 CSV " + dlf);
  let pngAlert = "";
  const onPngDialog = (d) => { pngAlert = d.message(); };
  page.on("dialog", onPngDialog);
  const dlPng = page.waitForEvent("download", { timeout: 90000 }).catch(() => null);
  await page.getByRole("button", { name: "PNG 長圖" }).click();
  const pngFile = await dlPng;
  page.off("dialog", onPngDialog);
  ok(pngFile && pngFile.suggestedFilename().endsWith(".png") && !pngAlert, "匯出 PNG 長圖成功" + (pngAlert ? "（" + pngAlert + "）" : ""));
  await page.getByRole("button", { name: "唯讀分享連結" }).click();
  const link = await page.locator(".hr-copy").inputValue();
  ok(link.includes("#/share/"), "產生唯讀連結");
  await noBad("報告");
  const p2 = await ctx.newPage();
  await p2.goto(link);
  await p2.waitForSelector("text=這是唯讀分享報告");
  ok(!(await p2.locator("body").innerText()).includes("匯出報告"), "唯讀報告沒有編輯功能");
  await p2.close();

  // 主動提前還款：營運現金流與實際現金流分開呈現（匿名測試案例）
  {
    const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const q = await ctx3.newPage();
    q.on("pageerror", (e) => errors.push("prepay: " + e.message));
    const prop = { id: "e2e-prepay", name: "提前還款測試物件", status: "已購入", price: 9550000, askingPrice: 9550000, downPayment: 5050000, loanRate: 2.88, loanYears: 30, graceYears: 0, repayType: "annuity",
      rent: 36000, vacancyMonths: 1, opex: { other: 1668 }, capex: 0, rentalTax: 0, rentGrowth: 0, expenseGrowth: 0, appreciation: 0, holdYears: 10, buyCosts: { other: 362500 }, initCosts: {},
      lifeIns: { amount: 200000, years: 20, rate: 2.5 }, extraLoans: [{ name: "他屋增貸", amount: 2500000, rate: 2.88, years: 15, graceYears: 0, type: "annuity", prepayments: [{ year: 1, amount: 1200000 }] }] };
    await q.addInitScript((d) => { if (!localStorage.getItem("house-roi:v1")) localStorage.setItem("house-roi:v1", JSON.stringify({ properties: [d], markets: [], settings: {}, currentId: d.id })); }, prop);
    const qt = () => q.locator("body").innerText();
    await q.goto(BASE + "/#/home"); await q.waitForSelector("text=提前還款測試物件");
    let t = await qt();
    ok(t.includes("貸款合計（含額外貸款、房貸壽險）\n$7,200,000"), "首頁貸款合計併入房貸壽險 → 7,200,000");
    ok(t.includes("一般營運月現金流（不含提前還款）\n-$4,002") || t.includes("一般營運月現金流（不含提前還款）\n−$4,002"), "首頁一般營運月現金流 −4,002");
    ok(/第 1 年實際現金流（含提前還款）\n[-−]\$1,248,019/.test(t) && t.includes("提前還款後月現金流\n$4,686"), "首頁三個數字：營運 −4,002、第 1 年實際 −1,248,019、提前還款後 4,686");
    ok(t.includes("第 1 年含提前還款 $1,200,000") && t.includes("第 2 年起 $4,686／月"), "首頁物件卡標示提前還款與第 2 年起月現金流");
    await q.goto(BASE + "/#/calc/overview"); await q.waitForSelector("text=六大投資報酬率");
    t = await qt();
    ok(/第 1 年實際現金流（含提前還款）\n[-−]\$1,248,019/.test(t), "總覽：第 1 年實際現金流 −1,248,019 並標示原因");
    ok(t.includes("提前還款後第 2 年起月現金流\n$4,686"), "總覽：提前還款後第 2 年起月現金流 4,686");
    ok(/③ 現金報酬率\n[-−]1\.65%/.test(t) && !t.includes("42.85%"), "現金報酬率改用一般營運年（−1.65%）");
    ok(/④ 權益報酬率\n6\.55%/.test(t) && !t.includes("34.65%"), "權益報酬率改用一般營運年（6.55%）");
    ok(t.includes("需自行補足約 $48,019（不含主動提前還款）") && t.includes("DSCR 約 1.17") && !t.includes("1,248,021"), "DSCR 警示改用營運缺口 48,019，並說明第 2 年起 1.17");
    ok(t.includes("提前還款影響說明") && t.includes("不代表房子每年都在虧損") && t.includes("全期共少付利息\n$259,553") && t.includes("每月少 $8,688"), "提前還款影響說明（少付利息 259,553、每月少 8,688）");
    await q.goto(BASE + "/#/calc/sim"); await q.waitForSelector("text=逐年明細");
    const head = (await q.locator(".hr-table th, table th").allInnerTexts()).join("|");
    ok(["營運現金流", "提前還款", "實際現金流", "剩餘貸款", "當年利息"].every((k) => head.includes(k)), "年度表欄位：營運／提前還款／實際／剩餘貸款／當年利息");
    t = await qt();
    ok(t.includes("$5,761,125") && t.includes("$56,234"), "年度表第 1 年剩餘貸款 5,761,125、第 2 年實際現金流 56,234");
    await q.goto(BASE + "/#/report"); await q.waitForSelector("text=投資物件摘要");
    t = await qt();
    ok(t.includes("一般營運月現金流") && t.includes("提前還款影響說明") && t.includes("實際現金流"), "報告同步呈現營運／實際現金流與提前還款說明");
    ok(!/NaN|Infinity|undefined/.test(t), "提前還款報告：沒有 NaN / Infinity / undefined");
    const w = await q.evaluate(() => document.documentElement.scrollWidth);
    ok(w <= 391, `提前還款報告：手機寬度無水平捲動 (${w})`);
    await q.goto(BASE + "/#/calc/overview"); await q.waitForSelector("text=提前還款影響說明");
    await q.screenshot({ path: path.join(SHOTS, "09-prepay-overview.png"), fullPage: true });
    await q.goto(BASE + "/#/home"); await q.waitForSelector("text=投資組合");
    await q.screenshot({ path: path.join(SHOTS, "09-prepay-home.png"), fullPage: true });
    await ctx3.close();
  }

  // 投資模式：選項位置、投資評估方框、價差型反推、步驟列位置（匿名測試案例）
  {
    const ctx4 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const q = await ctx4.newPage();
    q.on("pageerror", (e) => errors.push("mode: " + e.message));
    const prop = { id: "e2e-mode", name: "投資模式測試物件", status: "評估中", mode: "C", price: 10000000, askingPrice: 10000000, downPayment: 3000000, loanRate: 2.2, loanYears: 30, graceYears: 0, repayType: "annuity",
      rent: 40000, vacancyMonths: 1, opex: { other: 30000 }, capex: 0, rentalTax: 0, rentGrowth: 0, expenseGrowth: 0, appreciation: 2, holdYears: 10, buyCosts: { other: 300000 }, initCosts: {},
      targets: { netYield: 3, monthlyCF: 0, coc: 3, flipProfit: 500000, flipYield: 10 } };
    await q.addInitScript((d) => { if (!localStorage.getItem("house-roi:v1")) localStorage.setItem("house-roi:v1", JSON.stringify({ properties: [d], markets: [], settings: {}, currentId: d.id })); }, prop);
    const qt = () => q.locator("body").innerText();
    await q.goto(BASE + "/#/calc/input/basic"); await q.waitForSelector(".hr-mode-pick");
    const prevLabel = await q.evaluate(() => document.querySelector(".hr-mode-pick").previousElementSibling.innerText);
    ok(prevLabel.includes("物件狀態"), "投資模式按鈕位於「物件狀態」正下方");
    await q.locator(".hr-mode-pick button", { hasText: "價差型" }).click();
    ok((await q.locator(".hr-mode-pick").innerText()).includes("低買高賣"), "選價差型顯示說明");
    await q.goto(BASE + "/#/calc/overview"); await q.waitForSelector(".hr-verdict");
    let v = await q.locator(".hr-verdict").innerText();
    ok(v.includes("投資評估｜A 價差型") && v.includes("出售淨利") && v.includes("年化報酬"), "價差型評估方框：出售淨利、年化報酬");
    ok(v.includes("房地合一稅"), "價差型提醒房地合一稅");
    ok(await q.evaluate(() => { const c = document.querySelector(".hr-verdict"); const cards = [...document.querySelectorAll(".hr-card")]; return cards.every((x) => c.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING); }), "評估方框在現金流分析最上方");
    ok(await q.locator(".hr-mode").count() === 0, "總覽頂端的舊模式切換列已移除");
    await q.locator(".hr-verdict button.hr-link", { hasText: "變更投資模式" }).click();
    await q.waitForSelector(".hr-mode-pick");
    ok(q.url().endsWith("#/calc/input/basic"), "「變更投資模式」回到物件基本資料");
    await q.locator(".hr-mode-pick button", { hasText: "收租型" }).click();
    await q.goto(BASE + "/#/calc/overview"); await q.waitForSelector(".hr-verdict");
    v = await q.locator(".hr-verdict").innerText();
    ok(v.includes("B 收租型") && v.includes("DSCR") && v.includes("每月營運現金流"), "收租型評估方框：月現金流、DSCR");
    ok(v.includes("不含增值"), "收租型提示不計增值的 IRR");
    await q.goto(BASE + "/#/calc/input/basic"); await q.locator(".hr-mode-pick button", { hasText: "雙收益" }).click();
    await q.goto(BASE + "/#/calc/overview"); await q.waitForSelector(".hr-verdict");
    v = await q.locator(".hr-verdict").innerText();
    ok(v.includes("C 雙收益") && v.includes("IRR") && v.includes("房價增值") && v.includes("本金償還"), "雙收益評估方框：IRR 與獲利來源");
    ok(/適合|需再評估|不適合/.test(v), "評估方框有結語");
    await q.screenshot({ path: path.join(SHOTS, "10-mode-overview.png"), fullPage: true });
    let w = await q.evaluate(() => document.documentElement.scrollWidth);
    ok(w <= 391, `投資評估：手機寬度無水平捲動 (${w})`);
    // 步驟列：點「產生投資評估」「損益兩平」後保持在目前按鈕附近，不跳回最前面
    const flowOk = () => q.evaluate(() => { const f = document.querySelector(".hr-flow"), b = f.querySelector("button.on"); if (!b) return "no-on"; const fr = f.getBoundingClientRect(), br = b.getBoundingClientRect(); return br.left >= fr.left - 1 && br.right <= fr.right + 1 ? "ok" : `out ${f.scrollLeft}`; });
    await q.locator(".hr-flow button", { hasText: "產生投資評估" }).click();
    await q.waitForSelector("text=投資物件摘要");
    ok(await flowOk() === "ok", "點「產生投資評估」後步驟列停在該按鈕（未跳回最前面）");
    ok(await q.evaluate(() => document.querySelector(".hr-flow").scrollLeft) > 0, "報告頁步驟列保持捲動位置");
    await q.locator(".hr-flow button", { hasText: "損益兩平" }).click();
    await q.waitForSelector("text=損益兩平");
    ok(await flowOk() === "ok", "點「損益兩平」後步驟列停在該按鈕");
    await q.locator(".hr-flow button", { hasText: "產生投資評估" }).click();
    await q.waitForSelector("text=投資物件摘要");
    ok(await flowOk() === "ok", "由損益兩平回報告，步驟列仍停在該按鈕");
    let t = await qt();
    ok(t.includes("投資模式 C 雙收益"), "報告標示完整投資模式名稱");
    ok(await q.evaluate(() => { const pg = document.querySelector(".hr-page"); const vb = pg && pg.querySelector(".hr-verdict"); return !!vb && vb.compareDocumentPosition(pg.querySelector("h2")) & Node.DOCUMENT_POSITION_FOLLOWING; }), "報告第 1 頁「投資物件摘要」最上方是投資評估方框");
    ok(await q.locator(".hr-verdict").count() === 1, "報告只顯示一個投資評估方框");
    ok(!/NaN|Infinity|undefined/.test(t), "投資模式報告：沒有 NaN / Infinity / undefined");
    // 價差型：輸入預估出售總價、兩種反推目標
    await q.goto(BASE + "/#/calc/input/basic"); await q.locator(".hr-mode-pick button", { hasText: "價差型" }).click();
    await q.goto(BASE + "/#/calc/input/exit"); await q.waitForSelector("text=預估出售總價");
    const sp = q.getByLabel("預估出售總價（選填，價差型）");
    await sp.fill("1150"); await sp.blur();
    ok((await qt()).includes("相當於年漲"), "輸入預估出售總價後顯示隱含年漲幅");
    ok((await qt()).includes("價差型目標出售淨利") && (await qt()).includes("價差型目標年化報酬率"), "出售步驟有價差型兩項目標");
    await q.goto(BASE + "/#/calc/maxprice"); await q.waitForSelector("text=符合目標的最高買入價格");
    ok(await q.getByRole("tab", { name: "價差：出售淨利" }).getAttribute("aria-selected") === "true", "價差型預設以出售淨利反推");
    t = await qt();
    ok(/第 10 年出售淨利\n\$/.test(t) && t.includes("年化報酬率"), "反推結果顯示出售淨利與年化報酬");
    await q.getByRole("tab", { name: "價差：年化報酬" }).click();
    ok((await qt()).includes("目標年化報酬率"), "可改以年化報酬率反推");
    ok(!/NaN|Infinity|undefined/.test(await qt()), "價差反推：沒有 NaN / Infinity / undefined");
    await q.goto(BASE + "/#/report"); await q.waitForSelector("text=投資物件摘要");
    t = await qt();
    ok(t.includes("投資模式 A 價差型") && /第 10 年出售淨利/.test(t), "報告第 1 頁指標隨價差型調整");
    await q.screenshot({ path: path.join(SHOTS, "10-mode-report.png"), fullPage: false });
    w = await q.evaluate(() => document.documentElement.scrollWidth);
    ok(w <= 391, `投資模式報告：手機寬度無水平捲動 (${w})`);
    await ctx4.close();
  }

  // 深色模式與重新整理保留資料
  await page.getByRole("button", { name: "切換深色模式" }).click();
  ok(await page.evaluate(() => document.documentElement.dataset.theme) === "dark", "深色模式");
  await page.goto(BASE + "/#/home"); await page.waitForSelector("text=投資組合");
  await page.reload(); await page.waitForSelector("text=投資組合");
  ok((await text()).includes("e2e 測試物件"), "重新整理後資料仍保留");
  ok(await page.evaluate(() => document.documentElement.dataset.theme) === "dark", "深色模式設定保留");
  await shot("07-mine-dark");

  ok(errors.length === 0, "沒有 JavaScript 錯誤 " + errors.join(" | "));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
