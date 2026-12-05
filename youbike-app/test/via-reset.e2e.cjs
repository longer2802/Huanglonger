// 回報問題重現：規劃有中繼站的路線後，改起終點再規劃，舊中繼站不該被帶進新路線。
//   NODE_PATH=/opt/node22/lib/node_modules node test/via-reset.e2e.cjs
const { chromium, devices } = require('playwright');
const URL0 = process.env.BASE || 'https://bike-path-pilot.base44.app/';
const SHOTS = process.env.SHOTS || '/tmp';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL0, { waitUntil: 'networkidle' });
  await p.waitForTimeout(3000);

  const field = (label) => p.locator(`input[placeholder="搜尋${label}站名或地址"]`);
  const openSheet = async () => {
    if (await field('起點').isVisible().catch(() => false)) return;
    await p.getByRole('button', { name: /設定路線|明細/ }).first().click();
    await field('起點').waitFor({ timeout: 10000 });
    await p.waitForTimeout(400);
  };
  const pick = async (label, name) => {
    await openSheet();
    await field(label).click();
    await field(label).fill(name);
    await p.waitForTimeout(400);
    await p.locator('button:visible', { hasText: name }).filter({ has: p.locator(`span.font-medium:text-is("${name}")`) }).first().click();
    await p.waitForTimeout(300);
  };
  const values = async () => p.locator('input[placeholder^="搜尋"]').evaluateAll((els) => els.map((e) => `${e.placeholder.replace(/^搜尋|站名或地址$/g, '')}=${e.value}`));
  const plan = async () => {
    await openSheet();
    await p.getByRole('button', { name: /規劃路線/ }).first().click();
    await p.getByRole('button', { name: /重新規劃路線/ }).first().waitFor({ timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(4000);
  };
  const summary = async () => {
    const text = await p.locator('body').innerText();
    const km = text.match(/(\d+(?:\.\d+)?)\s*km/g) || [];
    const min = text.match(/(\d+)\s*分/g) || [];
    return { km: km.slice(0, 4), min: min.slice(0, 4) };
  };

  // 步驟 1
  await pick('起點', '屏東轉運站');
  await pick('終點', '屏東公園');
  await p.getByRole('button', { name: /新增中繼站/ }).click();
  await p.waitForTimeout(300);
  await pick('中繼點 1', '屏東環球購物中心');
  console.log('step1 fields:', await values());
  console.log('step1 via summary:', await p.locator('[data-via-summary]').innerText().catch(() => '(none)'));
  console.log('step1 remove buttons:', await p.locator('button[aria-label^="移除中繼點"]:visible').count());
  await plan();
  console.log('step1 summary:', JSON.stringify(await summary()));
  await p.screenshot({ path: `${SHOTS}/yb-step1.png`, fullPage: true });

  // 步驟 2
  await p.screenshot({ path: `${SHOTS}/yb-after1.png` });
  console.log('bar after step1:', (await p.locator('body').innerText()).split('\n').filter((l) => /起點|終點|中繼|km|分/.test(l)).slice(0, 12));
  await openSheet();
  await p.screenshot({ path: `${SHOTS}/yb-step2-open.png`, fullPage: true });
  console.log('fields when reopened:', await values());
  await pick('起點', '捷運大寮站(1號出口)');
  await pick('終點', '台鐵鳳山站(曹公路)');
  console.log('step2 fields before plan:', await values());
  console.log('step2 notice:', await p.locator('[role="status"]').filter({ hasText: '中繼點' }).innerText().catch(() => '(none)'));
  const viaRows = await p.locator('input[placeholder^="搜尋中繼點"]').count();
  const viaVisible = viaRows ? await p.locator('input[placeholder^="搜尋中繼點"]').first().isVisible() : false;
  const viaInView = viaRows ? await p.locator('input[placeholder^="搜尋中繼點"]').first().evaluate((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }) : false;
  console.log('via rows:', viaRows, 'visible:', viaVisible, 'in viewport:', viaInView);
  await p.screenshot({ path: `${SHOTS}/yb-step2-filled.png` });
  await plan();
  const bar = (await p.locator('body').innerText()).split('\n').filter((l) => /→|全程|中繼/.test(l)).slice(0, 8);
  console.log('step2 result:', bar);
  await p.screenshot({ path: `${SHOTS}/yb-step2-result.png` });
  const total = bar.join(' ').match(/全程\s*([\d.]+)\s*km\s*\/\s*(\d+)\s*分/) || bar.join(' ').match(/([\d.]+)\s*km\s*·\s*(\d+)\s*分/);
  const km = total ? Number(total[1]) : NaN;
  console.log(km > 0 && km < 8 ? `PASS route ${km} km (expected ~4.3)` : `FAIL route ${km} km (expected ~4.3)`);
  await b.close();
  console.log('errors:', errs);
  process.exit(km > 0 && km < 8 ? 0 : 1);
})();
