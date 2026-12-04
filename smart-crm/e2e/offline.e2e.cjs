// 離線測試：第一次開啟後斷網、重新整理，App 仍可開啟並顯示離線提示（Service Worker 只在 production build 啟用）。
// 用法：先 npm run build && npx vite preview --port 4173，再 node e2e/offline.e2e.cjs；或 BASE=網址 node e2e/offline.e2e.cjs
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:4173/";
let pass = 0, fail = 0;
const check = (ok, name) => { console.log(`${ok ? "✓" : "✗"} ${name}`); ok ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext();
  const p = await c.newPage();
  await p.goto(BASE);
  const sw = await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 30000 }).then(() => true).catch(() => false);
  check(sw, "Service Worker 已接手");
  await p.waitForTimeout(2000);
  await c.setOffline(true);
  await p.reload().catch(() => {});
  await p.waitForTimeout(3000);
  check(await p.getByText("客戶").first().isVisible().catch(() => false), "離線重新整理後 App 可開啟");
  check(await p.getByText("目前離線").isVisible().catch(() => false), "顯示離線提示");
  await c.setOffline(false);
  await p.waitForTimeout(1000);
  check((await p.getByText("目前離線").count()) === 0, "恢復連線後提示消失");
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
