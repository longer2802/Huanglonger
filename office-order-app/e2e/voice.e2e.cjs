// 看圖語音建立菜單：實測（語音辨識用測試替身，模擬瀏覽器送出的辨識事件）
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:4173/';
const log = (...a) => console.log(...a);
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); log('  ✓', m); };

// 測試替身：行為和瀏覽器的 SpeechRecognition 一樣（onstart / onresult / onerror / onend）
const FAKE_SPEECH = () => {
  class FakeRec {
    constructor() { this.results = []; window.__rec = this; window.__recCount = (window.__recCount || 0) + 1; }
    start() { window.__recActive = true; setTimeout(() => this.onstart && this.onstart(), 5); }
    stop() { window.__recActive = false; setTimeout(() => this.onend && this.onend(), 5); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = FakeRec;
  window.__say = (text, isFinal) => {
    const r = window.__rec;
    const item = { 0: { transcript: text }, length: 1, isFinal };
    // 把前一個「還沒完成」的結果換成新的（瀏覽器的行為）
    if (r.results.length && !r.results[r.results.length - 1].isFinal) r.results[r.results.length - 1] = item;
    else r.results.push(item);
    r.onresult && r.onresult({ resultIndex: r.results.length - 1, results: r.results });
  };
  window.__browserEnd = () => window.__rec.onend && window.__rec.onend();
  window.__error = (code) => { window.__rec.onerror && window.__rec.onerror({ error: code }); window.__rec.onend && window.__rec.onend(); };
};

(async () => {
  const b = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(FAKE_SPEECH);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.goto(BASE, { waitUntil: 'networkidle' });

  log('1. 菜單區按鈕');
  await p.getByRole('button', { name: '＋ 開新訂單' }).click();
  const meal = p.getByRole('region', { name: '餐點菜單' });
  await meal.getByRole('button', { name: '🎙️ 看圖語音建立菜單' }).waitFor();
  assert(await meal.getByText('📷 拍照').count() === 0 && await meal.getByText('🖼 上傳照片').count() === 0, '移除「拍照」「上傳照片」');
  assert(await meal.getByRole('button', { name: '🎙️ 看圖語音建立菜單' }).count() === 1, '新增「看圖語音建立菜單」');
  assert(await meal.getByRole('button', { name: '📋 貼上文字' }).count() === 1 && await meal.getByRole('button', { name: '＋ 手動新增品項' }).count() === 1, '保留貼上文字、手動新增');
  assert(await p.getByRole('button', { name: /菜單好了，下一步/ }).count() === 0, '移除和底部列重疊的「下一步」按鈕');
  await meal.getByLabel('餐點店家').fill('幸福便當');

  log('2. 開啟全螢幕、上傳圖片');
  await meal.getByRole('button', { name: '🎙️ 看圖語音建立菜單' }).click();
  const vb = p.getByRole('dialog', { name: '看圖語音建立餐點菜單' });
  await vb.waitFor();
  await vb.getByLabel('從相簿選菜單圖片').setInputFiles('e2e/fixtures/menu-bento.jpg');
  await vb.getByTestId('menu-image').waitFor();
  const img = await vb.locator('.vb-image').boundingBox();
  const panel = await vb.locator('.vb-panel').boundingBox();
  const ratio = img.height / (img.height + panel.height);
  assert(ratio > 0.66 && ratio < 0.74 && img.y < panel.y, `手機直式：圖片在上方約 ${Math.round(ratio * 100)}%`);
  await p.screenshot({ path: 'shots/v-portrait.png' });

  log('3. 縮放與拖曳');
  await vb.getByRole('button', { name: '放大' }).click();
  await vb.getByRole('button', { name: '放大' }).click();
  assert((await vb.getByTestId('zoom-level').innerText()) === '196%', '放大按鈕');
  const before = await vb.getByTestId('menu-image').evaluate((e) => e.style.transform);
  const box = await vb.getByTestId('menu-image-box').boundingBox();
  await p.mouse.move(box.x + 150, box.y + 200); await p.mouse.down(); await p.mouse.move(box.x + 80, box.y + 120, { steps: 5 }); await p.mouse.up();
  const after = await vb.getByTestId('menu-image').evaluate((e) => e.style.transform);
  assert(before !== after, '拖曳移動圖片');
  assert(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, '放大時頁面不會橫向溢出');
  await vb.getByRole('button', { name: '恢復原始比例' }).click();
  assert((await vb.getByTestId('zoom-level').innerText()) === '100%', '恢復原始比例');

  log('4. 語音連續輸入');
  await vb.getByRole('button', { name: '開始語音輸入' }).click();
  await p.waitForFunction(() => document.querySelector('[data-testid=mic-state]').textContent.includes('聆聽中'));
  assert(true, '顯示聆聽中');
  await p.evaluate(() => window.__say('雞腿飯一百', false));
  assert((await vb.getByTestId('interim').innerText()).includes('雞腿飯一百'), '即時顯示辨識文字');
  assert((await vb.getByTestId('item-count').innerText()) === '0 項', '未完成的文字不會新增品項');
  await p.evaluate(() => window.__say('雞腿飯一百一十元，排骨飯九十五元', true));
  await p.evaluate(() => window.__say('三杯雞飯一百二十元然後八寶冰六十', true));
  const rows = async () => vb.getByTestId('draft-item').evaluateAll((els) => els.map((e) => (e.querySelector('[data-testid=draft-name]')?.textContent ?? e.querySelector('input')?.value) + '|' + (e.querySelector('[data-testid=draft-price]')?.textContent ?? '')));
  log('   ', (await rows()).join('、'));
  assert((await rows()).join(',') === '雞腿飯|$110,排骨飯|$95,三杯雞飯|$120,八寶冰|$60', '一次聆聽連續加入 4 項，品名內數字不誤判');

  log('5. 瀏覽器自己停止、錯誤');
  const before2 = await p.evaluate(() => window.__recCount);
  await p.evaluate(() => window.__browserEnd());
  await p.waitForFunction((n) => window.__recCount > n, before2);
  await p.waitForFunction(() => document.querySelector('[data-testid=mic-state]').textContent.includes('聆聽中'));
  assert(true, '瀏覽器停止時自動接著聽，狀態如實顯示');
  await p.evaluate(() => window.__error('not-allowed'));
  await vb.getByText(/沒有麥克風權限/).waitFor();
  assert(await vb.getByRole('button', { name: '開始語音輸入' }).count() === 1, '權限被拒：顯示原因與「重試」，不假裝在錄音');

  log('6. 鍵盤聽寫備援');
  const ta = vb.getByLabel('輸入或聽寫菜單文字');
  await ta.fill('滷肉飯 六十五 紅茶');
  await vb.getByRole('button', { name: '加入', exact: true }).click();
  await ta.fill('二十五元');
  await vb.getByRole('button', { name: '加入', exact: true }).click();
  log('   ', (await rows()).join('、'));
  assert((await rows()).slice(-2).join(',') === '滷肉飯|$65,紅茶|$25', '文字輸入解析；只說價格會補到上一個缺價品項');

  log('7. 編輯、刪除、復原、重複');
  await vb.getByRole('button', { name: '編輯排骨飯' }).click();
  await vb.getByLabel('排骨飯價格').fill('100');
  await vb.getByRole('button', { name: '完成編輯' }).click();
  assert((await rows()).includes('排骨飯|$100'), '編輯價格');
  await vb.getByRole('button', { name: '刪除八寶冰' }).click();
  assert(!(await rows()).some((r) => r.startsWith('八寶冰')), '刪除');
  await vb.getByRole('button', { name: '↶ 復原' }).click();
  assert((await rows()).some((r) => r.startsWith('八寶冰')), '復原上一筆');
  await ta.fill('雞腿飯110');
  await vb.getByRole('button', { name: '加入', exact: true }).click();
  assert(await vb.getByText('待確認：重複的品項').count() >= 2, '重複品項提醒');
  await vb.getByRole('button', { name: '刪除雞腿飯' }).last().click();
  await vb.getByRole('button', { name: '清除全部' }).click();
  await vb.getByRole('button', { name: '取消' }).click();
  assert((await vb.getByTestId('item-count').innerText()) === '6 項', '清除全部需要二次確認（取消後不清除）');

  log('8. 更換圖片不清除品項');
  await vb.getByLabel('新增圖片').click().catch(() => {});
  await vb.getByLabel('從相簿選菜單圖片').setInputFiles('e2e/fixtures/menu-poster-dark.jpg');
  await vb.getByRole('button', { name: '2', exact: true }).waitFor();
  await vb.getByRole('button', { name: '1', exact: true }).click();
  await vb.getByLabel('更換菜單圖片').setInputFiles('e2e/fixtures/drink-table-light.jpg');
  await p.waitForTimeout(400);
  assert((await vb.getByTestId('item-count').innerText()) === '6 項', '新增／切換／更換圖片後品項還在');

  log('9. 缺價不能匯入、匯入到餐點');
  await vb.getByRole('button', { name: '＋ 手動新增' }).click();
  await vb.getByLabel('品項名稱').last().fill('炸醬麵');
  await vb.getByTestId('import-btn').click();
  await p.getByText(/還有 1 項缺品名或價格/).waitFor();
  assert(await p.evaluate(() => +getComputedStyle(document.querySelector('.toasts')).zIndex > +getComputedStyle(document.querySelector('.vb')).zIndex), '提示訊息顯示在全螢幕畫面上方');
  assert(await vb.isVisible(), '缺價時不匯入、提示修正');
  await vb.getByLabel('炸醬麵價格').fill('80');
  await vb.getByTestId('import-btn').click();
  await vb.waitFor({ state: 'detached' });
  await p.getByText('已匯入 7 個餐點品項').waitFor();
  assert((await meal.innerText()).includes('7 項'), '匯入餐點菜單，數量更新');
  await meal.getByRole('button', { name: /存成店家模板/ }).click();
  await p.getByText(/已存成模板「幸福便當」/).waitFor();
  assert(true, '原有「存成店家模板」正常');

  log('10. 飲料區匯入不混到餐點');
  await p.getByRole('checkbox', { name: '訂飲料' }).check();
  const drink = p.getByRole('region', { name: '飲料菜單' });
  await drink.getByRole('button', { name: '🎙️ 看圖語音建立菜單' }).click();
  const vd = p.getByRole('dialog', { name: '看圖語音建立飲料菜單' });
  await vd.waitFor();
  assert(await vd.getByText('先放一張菜單圖片').count() === 1, '飲料區有自己的圖片（不混到餐點）');
  await vd.getByRole('button', { name: '開始語音輸入' }).click();
  await p.waitForFunction(() => document.querySelector('[data-testid=mic-state]').textContent.includes('聆聽中'));
  await p.evaluate(() => window.__say('珍珠奶茶六十五塊 大杯紅茶三十 中杯紅茶二十五', true));
  await vd.getByTestId('import-btn').click();
  await vd.waitFor({ state: 'detached' });
  assert((await drink.innerText()).includes('3 項') && (await meal.innerText()).includes('7 項'), '飲料匯入飲料菜單、餐點不變');
  await p.screenshot({ path: 'shots/v-after-import.png', fullPage: true });

  log('11. 頁首固定');
  await p.mouse.wheel(0, 900); await p.waitForTimeout(300);
  const head = await p.locator('.editor-head').boundingBox();
  assert(head && Math.abs(head.y) < 2, '捲動後步驟列固定在上方（不會跑到狀態列底下）');
  const bar = await p.locator('.bottom-bar').evaluate((e) => getComputedStyle(e).backgroundColor);
  assert(bar === 'rgb(255, 255, 255)', '底部操作列不透明');

  log('12. 橫式、電腦版');
  for (const [w, h, name] of [[844, 390, '手機橫式'], [1280, 800, '電腦']]) {
    await p.setViewportSize({ width: w, height: h });
    await meal.getByRole('button', { name: '🎙️ 看圖語音建立菜單' }).click();
    const v = p.getByRole('dialog', { name: '看圖語音建立餐點菜單' });
    await v.waitFor();
    await p.waitForTimeout(200);
    const ib = await v.locator('.vb-image').boundingBox();
    const pb = await v.locator('.vb-panel').boundingBox();
    const share = pb.width / (pb.width + ib.width);
    assert(pb.x < ib.x && share > 0.25 && share < 0.4, `${name}：左側語音約 ${Math.round(share * 100)}%、右側圖片`);
    await p.screenshot({ path: `shots/v-${w}.png` });
    await v.getByRole('button', { name: '關閉' }).click();
  }
  log('errors', errs);

  log('13. 不支援語音的瀏覽器');
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  await ctx2.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined }); Object.defineProperty(window, 'SpeechRecognition', { value: undefined }); });
  const p2 = await ctx2.newPage();
  await p2.goto(BASE, { waitUntil: 'networkidle' });
  await p2.getByRole('button', { name: '＋ 開新訂單' }).click();
  await p2.getByRole('button', { name: '🎙️ 看圖語音建立菜單' }).click();
  const v2 = p2.getByRole('dialog');
  assert(await v2.getByRole('button', { name: '開始語音輸入' }).count() === 0 && (await v2.getByTestId('mic-state').innerText()).includes('沒有語音辨識'), '沒有語音辨識時不顯示麥克風按鈕，如實說明');
  await v2.getByLabel('輸入或聽寫菜單文字').fill('雞腿飯一百一十元，排骨飯九十五元');
  await v2.getByRole('button', { name: '加入', exact: true }).click();
  assert((await v2.getByTestId('item-count').innerText()) === '2 項', '改用鍵盤聽寫／打字一樣能解析');
  await p2.screenshot({ path: 'shots/v-nospeech.png' });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
