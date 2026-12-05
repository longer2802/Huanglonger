// Live check of 截圖補資料 on the quick-add page: a Google Maps screenshot must
// fill only the address, the phone number and the photo; the shop name stays
// empty. The screenshot is not committed (it shows real people); pass its path:
//   SHOT=/path/to/screenshot.png EXPECT_ADDRESS=... EXPECT_PHONE=... node test/screenshot.e2e.cjs
const { chromium, devices } = require('playwright');
const URL0 = process.env.BASE || 'https://app-8427d28d.base44.app/';
const SHOT = process.env.SHOT;
const EXPECT_ADDRESS = process.env.EXPECT_ADDRESS || '';
const EXPECT_PHONE = process.env.EXPECT_PHONE || '';
if (!SHOT) { console.error('set SHOT=<screenshot path>'); process.exit(2); }

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  let pass = 0; let fail = 0;
  const check = (label, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`); ok ? pass++ : fail++; };

  await p.goto(new URL('place/quick', URL0).href, { waitUntil: 'networkidle' });
  const button = p.getByRole('button', { name: /加入截圖/ });
  check('button says address/phone/photo only', /只抓地址、電話、照片/.test(await button.innerText()));
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), button.click()]);
  await chooser.setFiles(SHOT);
  await p.getByText(/已從截圖補上|截圖裡沒找到|截圖讀取失敗/).waitFor({ timeout: 180000 });
  const message = await p.getByText(/已從截圖補上|截圖裡沒找到|截圖讀取失敗/).innerText();
  console.log('message:', message);

  const address = (await p.getByText(/^地址：/).innerText().catch(() => '')).replace(/^地址：/, '');
  const phone = await p.locator('#quick-phone').inputValue();
  const name = await p.locator('#quick-name').inputValue();
  const photo = await p.getByRole('img', { name: '店家照片' }).count();
  check('address filled', EXPECT_ADDRESS ? address === EXPECT_ADDRESS : address.length > 0, address);
  check('phone filled', EXPECT_PHONE ? phone === EXPECT_PHONE : phone.length > 0, phone);
  check('photo filled', photo === 1);
  check('shop name left empty', name === '', name);
  check('message lists only the three fields', /已從截圖補上：地址、電話、照片/.test(message), message);
  check('no page errors', errs.length === 0, errs.join(' | '));
  if (photo) await p.getByRole('img', { name: '店家照片' }).screenshot({ path: process.env.PHOTO_OUT || '/tmp/fm-shot-photo.png' });
  await b.close();
  console.log(`${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})();
