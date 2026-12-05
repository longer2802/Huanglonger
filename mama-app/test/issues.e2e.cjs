// 媽媽手冊E版：回報問題 A～D 的重現／回歸測試（用「兩個寶寶範例」，不碰真實資料）
//   NODE_PATH=/opt/node22/lib/node_modules node test/issues.e2e.cjs
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'https://app-5a7d2e40.base44.app';
const SHOTS = process.env.SHOTS || '/tmp';
const out = {};

(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['iPhone 13'], locale: 'zh-TW', timezoneId: 'Asia/Taipei' })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const calm = async () => {
    for (let i = 0; i < 12; i++) {
      let hit = false;
      for (const name of ['先繼續看範例', '之後再問我', '知道了']) {
        const btn = p.getByRole('button', { name, exact: true });
        if (await btn.first().isVisible().catch(() => false)) { await btn.first().click(); await p.waitForTimeout(400); hit = true; break; }
      }
      if (hit) continue;
      const overlay = p.locator('div[role="presentation"].fixed');
      if (await overlay.first().isVisible().catch(() => false)) {
        const close = overlay.first().locator('button[aria-label*="關"]');
        if (await close.first().isVisible().catch(() => false)) { await close.first().click(); await p.waitForTimeout(400); continue; }
        await p.keyboard.press('Escape'); await p.waitForTimeout(400); continue;
      }
      break;
    }
  };
  const go = async (path) => { await p.goto(BASE + path, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200); await calm(); };
  const body = async () => p.locator('body').innerText();
  const handbookPages = async () => {
    await go('/handbook');
    const pages = [];
    for (let i = 0; i < 25; i++) {
      const t = await body();
      const m = t.match(/— (\d+) \/ (\d+) —/);
      pages.push({ n: m ? Number(m[1]) : i + 1, text: t, ymax: await p.locator('svg[role="img"] text').evaluateAll((els) => { const v = els.map((e) => Number(e.textContent)).filter(Number.isFinite); return v.length ? Math.max(...v) : null; }) });
      if (!m || m[1] === m[2]) break;
      await p.getByRole('button', { name: '下一頁' }).click();
      await p.waitForTimeout(500);
    }
    return pages;
  };
  const timelineCount = async () => { await go('/record?tab=timeline'); return (await body()).split('\n').filter((l) => l.includes('（無內容）')).length; };

  await p.goto(BASE + '/', { waitUntil: 'networkidle' });
  await p.getByText('兩個寶寶範例').click();
  await p.waitForTimeout(2000); await calm();

  // A：身長 -5、體重 800
  await go('/record?kind=growth&subject=baby-demo-bean');
  await p.getByLabel('身長').fill('-5');
  await p.getByLabel('體重').fill('800');
  await p.getByRole('button', { name: '儲存', exact: true }).click();
  await p.waitForTimeout(1200);
  const confirmA = p.getByRole('button', { name: /確定|仍要儲存/ });
  out.A_confirmShown = await confirmA.first().isVisible().catch(() => false);
  out.A_alert = await p.locator('[role="alert"]').innerText().catch(() => '');
  await p.screenshot({ path: `${SHOTS}/mama-A-form.png` });
  out.A_savedOnTimeline = (await (async () => { await go('/record?tab=timeline'); return (await body()).includes('800 kg'); })());

  // A2：體重 30 kg（偏高但可能）應該要問「確定嗎？」
  await go('/record?kind=growth&subject=baby-demo-bean');
  await p.getByLabel('體重').fill('30');
  await p.getByRole('button', { name: '儲存', exact: true }).click();
  await p.waitForTimeout(1000);
  out.A2_confirmShown = await p.getByRole('button', { name: '確定，儲存' }).isVisible().catch(() => false);
  out.A2_body = (await body()).split('\n').filter((l) => /確定嗎|明顯|範圍/.test(l)).slice(0, 4);
  await p.screenshot({ path: `${SHOTS}/mama-A2.png` });
  await p.getByRole('button', { name: '取消' }).last().click().catch(() => {});
  await go('/record?tab=timeline');
  out.A2_notSavedWithoutConfirm = !(await body()).includes('30 kg');

  // 手冊成長曲線
  const pagesA = await handbookPages();
  const p8 = pagesA.find((x) => x.n === 8) || {};
  out.A_page8_99 = (p8.text || '').includes('高於第 99 百分位');
  out.A_page8_ymax = p8.ymax;
  out.A_page8_lines = (p8.text || '').split('\n').filter((l) => /不合理|超出|請確認|800|百分位/.test(l)).slice(0, 8);
  await p.screenshot({ path: `${SHOTS}/mama-A-handbook.png`, fullPage: true });

  // B：空白成長表單
  const before = await timelineCount();
  await go('/record?kind=growth&subject=baby-demo-bean');
  await p.getByRole('button', { name: '儲存', exact: true }).click();
  await p.waitForTimeout(1200);
  out.B_alert = await p.locator('[role="alert"]').innerText().catch(() => '');
  out.B_emptyCards = `${before} -> ${await timelineCount()}`;

  // C：行事曆標完成 B 肝第 3 劑
  await go('/calendar');
  const vax = p.getByRole('button', { name: /B 型肝炎疫苗 第 3 劑/ });
  out.C_todoFound = await vax.count();
  const tlBefore = (await (async () => { await go('/record?tab=timeline'); return (await body()).match(/B 型肝炎疫苗・第 3 劑/g) || []; })()).length;
  await go('/calendar');
  // 可能被收在折疊區
  for (const t of await p.getByRole('button', { name: /^展開/ }).all()) await t.click().catch(() => {});
  await p.waitForTimeout(400);
  out.C_todoFound = await vax.count();
  await vax.first().click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: '已完成', exact: true }).click();
  await p.waitForTimeout(800);
  const dateInput = p.getByLabel('實際接種日期');
  out.C_datePicker = await dateInput.isVisible().catch(() => false);
  if (out.C_datePicker) {
    await dateInput.fill(process.env.VAX_DATE || '2026-12-01');
    await p.getByLabel('接種院所').fill('測試小兒科');
    await p.getByRole('button', { name: '確認完成' }).click();
    await p.waitForTimeout(1200);
  }
  await p.screenshot({ path: `${SHOTS}/mama-C.png` });
  await go('/record?tab=timeline');
  const tl = await body();
  out.C_timeline = `${tlBefore} -> ${(tl.match(/B 型肝炎疫苗・第 3 劑/g) || []).length}`;
  out.C_timelineLine = tl.split('\n').filter((l) => l.includes('第 3 劑')).slice(0, 3);
  await go('/handbook');
  for (let i = 0; i < 2; i++) { await p.getByRole('button', { name: '下一頁' }).click(); await p.waitForTimeout(300); }
  out.C_handbookLine = (await p.locator('tr', { hasText: 'B 型肝炎疫苗 第 3 劑' }).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));

  // 舊資料：直接寫入一筆不合理的成長紀錄 + 一個舊標題（髋）的待辦，模擬修正前已存的資料
  await p.evaluate(() => new Promise((res, rej) => {
    const req = indexedDB.open('sprout-family');
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(['records', 'todos'], 'readwrite');
      tx.objectStore('records').put({ id: 'rec-legacy-bad', subjectId: 'baby-demo-bean', kind: 'growth', date: '2026-11-20', time: '', fields: { length: -5, weight: 800 }, source: 'family', createdAt: new Date().toISOString(), history: [{ at: new Date().toISOString(), action: 'create' }] });
      const g = tx.objectStore('todos').getAll();
      g.onsuccess = () => { for (const t of g.result) if (/髖/.test(t.title || '')) tx.objectStore('todos').put({ ...t, title: t.title.replace(/髖/g, '髋') }); };
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    };
    req.onerror = () => rej(req.error);
  }));
  const pagesL = await handbookPages();
  const p8L = pagesL.find((x) => x.n === 8) || {};
  out.L_page8_ymax = p8L.ymax;
  out.L_page8_99 = (p8L.text || '').includes('高於第 99 百分位');
  out.L_list = (p8L.text || '').split('\n').filter((l) => /超出合理範圍|沒有畫進曲線|不會自動更改|-5|800/.test(l)).slice(0, 6);
  await go('/handbook');
  for (let i = 0; i < 7; i++) { await p.getByRole('button', { name: '下一頁' }).click(); await p.waitForTimeout(300); }
  await p.screenshot({ path: `${SHOTS}/mama-legacy-page8.png`, fullPage: true });
  await go('/record?tab=timeline');
  out.L_recordKept = (await body()).includes('800');

  // D：錯字
  const typo = {};
  const count = (t) => ({ simplified: (t.match(/髋/g) || []).length, traditional: (t.match(/髖/g) || []).length });
  for (const path of ['/', '/calendar']) { await go(path); for (const t of await p.getByRole('button', { name: /^展開/ }).all()) await t.click().catch(() => {}); typo[path] = count(await body()); }
  typo['/handbook (all pages)'] = count((await handbookPages()).map((x) => x.text).join('\n'));
  out.D = typo;

  out.D_ok = Object.values(typo).every((c) => c.simplified === 0);
  const verdict = {
    A_blocked: !!out.A_alert && /不能是 0 或負數/.test(out.A_alert) && /超出合理範圍/.test(out.A_alert) && !out.A_savedOnTimeline,
    A2_confirm: out.A2_confirmShown && out.A2_notSavedWithoutConfirm,
    A_handbookOk: !out.A_page8_99 && (out.A_page8_ymax ?? 0) < 100,
    B_blocked: /至少填寫一項/.test(out.B_alert) && out.B_emptyCards.split(' -> ')[0] === out.B_emptyCards.split(' -> ')[1],
    C_datePicker: out.C_datePicker,
    C_timelineAdded: Number(out.C_timeline.split(' -> ')[1]) === Number(out.C_timeline.split(' -> ')[0]) + 1 && out.C_timelineLine.some((l) => l.includes('測試小兒科')),
    C_handbookDone: out.C_handbookLine.join('\n').includes('已完成'),
    L_chartOk: !out.L_page8_99 && (out.L_page8_ymax ?? 0) < 100,
    L_listed: out.L_list.some((l) => /超出合理範圍|沒有畫進曲線/.test(l)),
    L_recordKept: out.L_recordKept,
    D_noSimplified: out.D_ok,
    no_page_errors: errs.length === 0,
  };
  out.verdict = verdict;
  console.log(JSON.stringify(out, null, 2));
  console.log('errors:', errs);
  await b.close();
})();
