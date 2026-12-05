// 按下規劃路線後，人在路線附近（3 km 內）時地圖要拉到目前位置、街道層級（zoom 17）；
// 人在很遠的地方時維持整條路線預覽。
//   NODE_PATH=/opt/node22/lib/node_modules node test/zoom-on-plan.e2e.cjs
const { chromium, devices } = require('playwright');
const URL0 = process.env.BASE || 'https://bike-path-pilot.base44.app/';
const SHOTS = process.env.SHOTS || '/tmp';

async function run(label, geo) {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    ...devices['iPhone 13'], locale: 'zh-TW', timezoneId: 'Asia/Taipei',
    geolocation: geo, permissions: ['geolocation'],
  });
  const p = await ctx.newPage();
  const zooms = [];
  p.on('request', (r) => { const m = r.url().match(/tile\.openstreetmap\.org\/(\d+)\//); if (m) zooms.push(Number(m[1])); });
  await p.goto(URL0, { waitUntil: 'networkidle' });
  await p.waitForTimeout(3000);
  const field = (l) => p.locator(`input[placeholder="搜尋${l}站名或地址"]`);
  const openSheet = async () => {
    if (await field('起點').isVisible().catch(() => false)) return;
    await p.getByRole('button', { name: /設定路線|明細/ }).first().click();
    await field('起點').waitFor({ timeout: 10000 });
    await p.waitForTimeout(400);
  };
  const pick = async (l, name) => {
    await openSheet();
    await field(l).click(); await field(l).fill(name); await p.waitForTimeout(400);
    await p.locator('button:visible', { hasText: name }).filter({ has: p.locator(`span.font-medium:text-is("${name}")`) }).first().click();
    await p.waitForTimeout(300);
  };
  await pick('起點', '捷運大寮站(1號出口)');
  await pick('終點', '台鐵鳳山站(曹公路)');
  zooms.length = 0;
  await p.getByRole('button', { name: /規劃路線/ }).first().click();
  await p.waitForTimeout(8000);
  const max = zooms.length ? Math.max(...zooms) : null;
  const last = zooms.slice(-5);
  await p.screenshot({ path: `${SHOTS}/yb-zoom-${label}.png` });
  await b.close();
  return { max, last };
}

(async () => {
  // 大寮站附近（距起點約 1 km、超過 300 m，不會直接進入騎乘）
  const near = await run('near', { latitude: 22.6100, longitude: 120.3950, accuracy: 10 });
  // 台北（離路線很遠）
  const far = await run('far', { latitude: 25.0478, longitude: 121.5170, accuracy: 10 });
  console.log('near tiles zoom:', near, 'far tiles zoom:', far);
  const ok = near.max === 17 && far.max != null && far.max < 17;
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
