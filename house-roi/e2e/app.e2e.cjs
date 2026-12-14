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
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true });

  await page.goto(BASE + "/");
  await page.waitForSelector("text=房產投資雷達");
  ok(await page.locator(".hr-entry").count() === 10, "首頁十大功能入口");
  ok((await page.locator(".hr-nav button").allInnerTexts()).join("") === "首頁行情試算比較我的", "底部導覽五個入口");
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

  await page.getByRole("button", { name: "貸款", exact: true }).click();
  await page.waitForSelector("text=還款明細");
  ok((await text()).includes("第 360 期"), "貸款清償日期（第 360 期）");
  await page.getByRole("tab", { name: "逐月（完整）" }).click();
  ok(await page.locator(".hr-table tbody tr").count() === 360, "完整逐月明細 360 期");
  await noBad("貸款");

  await page.getByRole("button", { name: "反推買價" }).click();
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

  await page.getByRole("button", { name: "長期模擬" }).click();
  await page.waitForSelector("text=7. 初期資金與最終回收資金");
  ok(await page.locator(".hr-chart").count() === 7, "長期模擬 7 張圖表");
  await page.getByRole("tab", { name: "30年" }).click();
  await page.locator(".hr-chart svg").nth(2).click({ position: { x: 220, y: 90 } });
  ok(await page.locator(".hr-chart-detail").count() === 1, "點擊圖表顯示詳細數值");
  await noBad("長期模擬"); await noHScroll("長期模擬");
  await shot("03-sim");

  await page.getByRole("button", { name: "壓力測試" }).click();
  await page.waitForSelector("text=單項壓力測試");
  const st = await text();
  ok(st.includes("保守") && st.includes("樂觀") && st.includes("DSCR"), "三情境與 DSCR");
  ok(st.includes("房價一次下跌 20%") && st.includes("突發修繕 30 萬"), "單項壓力測試");
  await noBad("壓力測試");

  await page.getByRole("button", { name: "健康度" }).click();
  await page.waitForSelector("text=調整權重");
  ok((await text()).includes("評估未完成"), "缺市場資料 → 評估未完成");
  await noBad("健康度");

  // 新增物件流程
  await page.goto(BASE + "/#/home");
  await page.getByRole("button", { name: "新增投資物件" }).click();
  await page.waitForSelector("text=物件基本資料");
  await page.getByLabel("物件名稱").fill("e2e 測試物件");
  await page.getByLabel("縣市").selectOption("新北市");
  await page.getByLabel("行政區").selectOption("板橋區");
  await page.getByLabel("建物坪數").fill("30");
  await page.getByRole("button", { name: "下一步" }).click();
  await page.getByLabel("預計成交價格").fill("1200");
  await page.getByLabel("其他購入成本").fill("200000");
  await page.getByRole("button", { name: "下一步" }).click();
  ok((await page.getByLabel("頭期款").inputValue()) === "3,600,000", "預設 7 成貸款 → 頭期款 3,600,000");
  await page.getByLabel("貸款成數").fill("80");
  ok((await page.getByLabel("頭期款").inputValue()) === "2,400,000", "貸款成數 ↔ 頭期款連動");
  await page.getByLabel("房貸年利率").fill("2");
  await page.getByLabel("寬限期").fill("2");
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
  await page.getByLabel("額外貸款金額").fill("1000000");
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
  await page.getByLabel("提前還款金額").fill("300000");
  ok((await text()).includes("提前還款於該年最後一期扣除"), "額外貸款提前還款說明");
  await page.getByLabel("提前還款：第幾年底").fill("25");
  ok((await text()).includes("提前還款年份須介於 1～20"), "提前還款年份超過年限顯示錯誤");
  await page.getByLabel("提前還款：第幾年底").fill("5");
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

  // 我的：比較、版本
  await page.goto(BASE + "/#/mine");
  await page.waitForSelector("text=投資組合");
  const cmpBtns = page.getByRole("button", { name: "加入比較", exact: true });
  await cmpBtns.first().click(); await cmpBtns.first().click();
  await page.getByRole("button", { name: "版本・實際收益" }).first().click();
  await page.getByRole("button", { name: "儲存目前版本" }).click();
  ok((await text()).includes("e2e 版本"), "儲存歷史試算版本");
  await page.getByLabel("實際月租金").fill("27000");
  ok((await text()).includes("−$1,000"), "預估 vs 實際差異");
  await noBad("我的");
  await page.goto(BASE + "/#/compare");
  await page.waitForSelector(".hr-table.cmp");
  ok(await page.locator(".hr-table.cmp thead th").count() === 3, "比較 2 間物件");
  await page.getByRole("button", { name: "IRR 最高" }).click();
  await noBad("比較"); await shot("05-compare");

  // 行情
  await page.goto(BASE + "/#/market");
  await page.getByLabel("行政區").selectOption("板橋區");
  const csv = ["鄉鎮市區,交易標的,土地位置建物門牌,交易年月日,建物型態,建物移轉總面積平方公尺,總價元,單價元平方公尺,車位總價元,車位移轉總面積平方公尺,備註,編號", "The villages and towns urban district,a,b,c,d,e,f,g,h,i,j,k"];
  for (let i = 0; i < 12; i++) csv.push(`板橋區,房地(土地+建物),板橋區某路1~50號,11303${10 + i},住宅大樓(11層含以上有電梯),99.17355,${15000000 + i * 200000},,0,0,,X${i}`);
  const f = path.join(SHOTS, "test_lvr_a.csv");
  fs.writeFileSync(f, csv.join("\n"));
  await page.getByLabel("縣市").selectOption("新北市");
  await page.getByLabel("行政區").selectOption("板橋區");
  await page.locator('input[type=file][accept*="csv"]').setInputFiles(f);
  await page.waitForSelector("text=匯入完成");
  const mk = await text();
  ok(mk.includes("保留 12 筆"), "匯入官方格式 CSV（12 筆）");
  ok(mk.includes("官方統計") && mk.includes("樣本 12 筆"), "標示來源與樣本數");
  await page.getByRole("button", { name: "套用到目前物件" }).first().click();
  ok(mk.includes("591"), "591 外部連結與說明");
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
  await page.getByRole("button", { name: "唯讀分享連結" }).click();
  const link = await page.locator(".hr-copy").inputValue();
  ok(link.includes("#/share/"), "產生唯讀連結");
  await noBad("報告");
  const p2 = await ctx.newPage();
  await p2.goto(link);
  await p2.waitForSelector("text=這是唯讀分享報告");
  ok(!(await p2.locator("body").innerText()).includes("匯出報告"), "唯讀報告沒有編輯功能");
  await p2.close();

  // 深色模式與重新整理保留資料
  await page.getByRole("button", { name: "切換深色模式" }).click();
  ok(await page.evaluate(() => document.documentElement.dataset.theme) === "dark", "深色模式");
  await page.goto(BASE + "/#/mine"); await page.waitForSelector("text=投資組合");
  await page.reload(); await page.waitForSelector("text=投資組合");
  ok((await text()).includes("e2e 測試物件"), "重新整理後資料仍保留");
  ok(await page.evaluate(() => document.documentElement.dataset.theme) === "dark", "深色模式設定保留");
  await shot("07-mine-dark");

  ok(errors.length === 0, "沒有 JavaScript 錯誤 " + errors.join(" | "));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
