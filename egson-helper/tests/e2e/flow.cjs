/**
 * 瀏覽器端到端測試（模擬 iPhone 14，假定位）。
 * 需先以 EGSON_DEV_AUTH=1、LINE_CHANNEL_ACCESS_TOKEN=mock 啟動 dev server，並清空測試資料庫。
 * 用法：BASE=http://localhost:5190 SHOTS=/path/ node tests/e2e/flow.cjs
 */
const { chromium, devices } = require("playwright");
const S = process.env.SHOTS || "/tmp/";
const BASE = process.env.BASE || "http://localhost:5190";
const STORE = { latitude: 25.0418, longitude: 121.5437, accuracy: 12 };
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const mk = async (user, geo = STORE) => {
    const ctx = await b.newContext({ ...devices["iPhone 14"], geolocation: geo, permissions: ["geolocation"] });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => { console.log("PAGEERR", user, e.message); fails++; });
    p.open = (path) => p.goto(`${BASE}${path}${path.includes("?") ? "&" : "?"}dev=${user}`);
    return p;
  };
  const txt = (p) => p.locator("body").innerText();

  const o = await mk("Uowner");
  await o.open("/");
  await o.getByText("我是老闆").click();
  await o.locator("input").nth(0).fill("黃老闆");
  await o.locator("input").nth(2).fill("egson-setup-123");
  await o.getByRole("button", { name: "送出綁定" }).click();
  await o.getByText("黃老闆 你好").waitFor();
  ok(true, "老闆用設定碼綁定後進首頁");

  await o.open("/admin?tab=stores");
  await o.getByRole("button", { name: "新增店面" }).click();
  await o.locator(".fixed input").first().fill("艾格森總店");
  await o.getByRole("button", { name: /用我現在的位置/ }).click();
  await o.getByText("緯度 25.0418").waitFor();
  await o.getByRole("button", { name: "儲存店面" }).click();
  await o.getByText("打卡範圍 100 公尺").waitFor();
  ok(true, "建立店面並用目前位置設定打卡座標");
  await o.getByText("＋ 新增班別").click();
  await o.locator(".fixed input").first().fill("正常班");
  await o.getByRole("button", { name: "儲存班別" }).click();
  await o.getByText("10:00–19:00").waitFor();
  ok(true, "新增固定班 10:00–19:00");
  await o.screenshot({ path: S + "e_stores.png" });

  const s = await mk("Ustaff");
  await s.open("/");
  await s.locator("input").nth(0).fill("王小明");
  await s.getByRole("button", { name: "送出綁定" }).click();
  await s.getByText("已收到你的綁定申請").waitFor();
  ok(true, "員工綁定後顯示等待開通");
  await s.screenshot({ path: S + "e_pending.png" });

  await o.open("/admin?tab=employees");
  await o.getByRole("button", { name: /王小明/ }).click();
  await o.locator(".fixed select").nth(0).selectOption("active");
  await o.locator(".fixed select").nth(1).selectOption({ label: "艾格森總店" });
  await o.locator(".fixed select").nth(2).selectOption({ index: 1 });
  await o.screenshot({ path: S + "e_emp_edit.png" });
  await o.getByRole("button", { name: "儲存", exact: true }).click();
  await o.getByText("已儲存，已通知員工帳號開通").waitFor();
  ok(true, "老闆開通員工、指派店面與班別（並通知員工）");

  await s.open("/checkin");
  await s.getByRole("button", { name: "上班打卡" }).click();
  await s.getByText(/上班打卡成功 \d\d:\d\d/).first().waitFor();
  await s.getByRole("button", { name: "下班打卡" }).waitFor();
  ok(true, "員工在店內上班打卡成功，按鈕變成下班打卡");
  await s.screenshot({ path: S + "e_checkin.png" });

  const fp = await mk("Ustaff", { latitude: 25.06, longitude: 121.5437, accuracy: 10 });
  await fp.open("/checkin");
  await fp.getByRole("button", { name: "下班打卡" }).click();
  await fp.getByText(/需在店面 100 公尺內才能打卡/).waitFor();
  ok(true, "離店約 2 公里無法打卡，並顯示距離");
  await fp.screenshot({ path: S + "e_far.png" });

  await s.open("/leave");
  const minv = await s.locator('input[type="date"]').first().getAttribute("min");
  await s.locator("textarea").fill("回老家");
  await s.getByRole("button", { name: "送出請假申請" }).click();
  await s.getByText("待審核").first().waitFor();
  ok(true, `提前 7 天申請 ${minv} 事假成功（待審核）`);
  await s.locator('input[type="date"]').first().evaluate((el) => { el.removeAttribute("min"); });
  await s.screenshot({ path: S + "e_leave.png", fullPage: true });

  await o.open("/admin");
  await o.getByText("回老家").waitFor();
  await o.getByRole("button", { name: "核准", exact: true }).click();
  await o.getByText("沒有待審核的假單").waitFor();
  ok(true, "店長後台核准假單");
  await s.open("/leave");
  await s.getByText("已核准").first().waitFor();
  ok(true, "員工看到假單已核准");

  await o.getByRole("button", { name: "幫員工登記臨時假" }).click();
  await o.locator(".fixed select").first().selectOption({ label: "王小明" });
  await o.locator(".fixed select").nth(1).selectOption({ label: "病假" });
  await o.locator(".fixed textarea").fill("發燒，已打電話說明");
  await o.getByRole("button", { name: "登記並通知員工" }).click();
  await o.getByText("已登記並通知員工").waitFor();
  ok((await txt(o)).includes("臨時"), "店長代登記臨時病假（標示臨時）");
  await o.screenshot({ path: S + "e_admin_leaves.png", fullPage: true });

  await o.getByRole("button", { name: "制度・獎勵" }).click();
  await o.getByRole("button", { name: /新增制度規範/ }).click();
  await o.locator(".fixed input").first().fill("請假規定");
  await o.locator(".fixed textarea").fill("1. 請假需提前 7 天在小幫手申請。\n2. 臨時請假請親自向店長說明原因。\n<b>這段不會變粗體</b>");
  await o.getByRole("button", { name: "儲存" }).click();
  await o.getByText("已儲存").first().waitFor();
  await s.open("/rules");
  await s.getByText("<b>這段不會變粗體</b>", { exact: false }).waitFor();
  ok(true, "員工看到制度文章，HTML 以純文字顯示");
  await s.screenshot({ path: S + "e_rules.png" });

  await o.open("/admin?tab=report");
  await o.locator("table").waitFor();
  ok((await txt(o)).includes("王小明"), "出勤報表列出員工");
  await o.screenshot({ path: S + "e_report.png" });

  await s.open("/admin");
  await s.getByText("只有店長或老闆").waitFor();
  ok(true, "員工打不開店長後台");
  await s.open("/");
  await s.getByText("王小明 你好").waitFor();
  ok(!(await txt(s)).includes("店長後台"), "員工首頁沒有店長後台入口");
  await s.screenshot({ path: S + "e_staff_home.png" });
  await o.open("/");
  await o.getByText("黃老闆 你好").waitFor();
  await o.screenshot({ path: S + "e_owner_home.png" });

  await b.close();
  console.log(fails ? `FAILED ${fails}` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL exception:", e.message.split("\n").slice(0, 3).join(" | ")); process.exit(1); });
