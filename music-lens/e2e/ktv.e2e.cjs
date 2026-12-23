// KTV 式同步歌詞端對端測試（iPhone 13：390×844）。
// 用法：先啟動 next start，再執行 BASE=http://localhost:3311 SHOTS=<截圖資料夾> node e2e/ktv.e2e.cjs
// 歌詞為 [真實網路] LRCLIB；翻譯為本機 /api/translate（真實模型）。
// 為了拍到「中文還在翻譯中」的畫面，測試會把每次翻譯請求延後 3 秒再送出（只影響測試，不改程式）。
const { chromium, devices } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3311'
const SHOTS = process.env.SHOTS || ''
let pass = 0
let fail = 0
// 時間微調：有主歌／副歌按鈕的歌，微調移到「重新同步」面板裡
const nudge = async (page, player, name) => {
  if (!(await player.getByRole('button', { name }).isVisible().catch(() => false))) await player.getByRole('button', { name: '重新同步', exact: true }).click()
  await player.getByRole('button', { name }).click()
  if (await page.getByRole('dialog', { name: '重新同步歌詞' }).isVisible().catch(() => false)) await page.mouse.click(195, 20)
}
const ok = (name, cond, extra = '') => {
  if (cond) pass++
  else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const CJK = /[\u4e00-\u9fff]/
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` })

;(async () => {
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined
  const browser = await chromium.launch({ proxy })
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'zh-TW' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const reqs = []
  let delayMs = 3000
  await page.route('**/api/translate', async (route) => {
    reqs.push(JSON.parse(route.request().postData() || '{}').lines || [])
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs))
    await route.continue()
  })
  const player = page.getByRole('dialog', { name: '歌詞播放器' })
  const active = player.locator('li[data-active]')

  // 1) 模擬辨識完成：捷徑傳回歌名＋目前唱到的那句
  const url = BASE + '/?from=shortcut&result=' + encodeURIComponent('Let It Be by The Beatles\nAnd when the broken-hearted people')
  await page.goto(url)
  await active.waitFor({ timeout: 20000 })
  const t0 = Date.now()
  // 片段那句在 52.62 秒，捷徑往返補 1.5 秒；下一句 55.56 秒。依載入花的時間，應標亮其中之一，且與時鐘一致
  // 同一瞬間讀秒數與標亮的句子，避免兩次讀取之間歌詞已往下走
  const [pos0, a0] = await page.evaluate(() => [
    document.querySelector('input[aria-label="播放位置"]')?.value || '0',
    (document.querySelector('li[data-active]')?.textContent || ''),
  ])
  // LRCLIB 搜尋可能挑到時間略有差異的版本：換句邊界附近 ±0.4 秒兩句都算對
  const p0 = Number(pos0)
  const expect0 = p0 < 55.16 ? /broken-hearted/ : p0 > 55.96 ? /Living in the world/ : /broken-hearted|Living in the world/
  ok('辨識後立刻標亮正在唱的那一句（不等翻譯，且與目前秒數一致）', expect0.test(a0), `${a0}（${Number(pos0).toFixed(1)} 秒）`)
  ok('翻譯還沒回來時顯示淡色「翻譯中…」', (await player.locator('[data-pending]').count()) > 0)
  await page.waitForTimeout(700)
  const box = await active.boundingBox()
  const vh = page.viewportSize().height
  const center = box ? (box.y + box.height / 2) / vh : -1
  ok('目前這句停在畫面中間偏上', center > 0.25 && center < 0.5, `中心在畫面 ${(center * 100).toFixed(0)}% 高度`)
  await shot(page, '1-原文已同步-中文翻譯中')
  // 第一批送出時唱到哪句就從哪句開始（載入較慢時可能已進到下一句）
  ok('第一批翻譯從目前這句開始', reqs.length > 0 && /broken-hearted|Living in the world/.test(reqs[0][0] || ''), reqs[0]?.[0])

  // 2) 同步不被翻譯擋住：翻譯還在延遲時，下一句照時間軸自己亮起
  await page.waitForFunction(() => /Living in the world/.test(document.querySelector('li[data-active]')?.textContent || ''), null, { timeout: 6000 }).catch(() => {})
  ok('翻譯未完成時歌詞照常往下一句走', /Living in the world/.test(await active.innerText()), `${Math.round((Date.now() - t0) / 100) / 10} 秒後`)

  // 3) 中文出現後，原文與中文一起高亮
  delayMs = 0
  await page.waitForFunction(() => {
    const li = document.querySelector('li[data-active]')
    return li && /[\u4e00-\u9fff]/.test(li.textContent || '') && !li.querySelector('[data-pending]')
  }, null, { timeout: 90000 })
  const ps = active.locator('p')
  const first = await ps.nth(0).innerText()
  const second = await ps.nth(1).innerText()
  const secondCls = (await ps.nth(1).getAttribute('class')) || ''
  ok('目前這句：中文（大字）＋原文一起顯示', CJK.test(first) && /[A-Za-z]/.test(second), `${first} ／ ${second}`)
  ok('原文跟著同一句一起高亮', secondCls.includes('text-teal'))
  ok('已唱過的句子變暗', ((await player.locator('li').first().getAttribute('class')) || '').includes('opacity-35'))
  await page.waitForTimeout(400)
  await shot(page, '2-中文出現-原文中文一起高亮')

  // 4) 等整首翻完，檢查每句仍是一行對一行
  await player.getByText(/背景翻譯中文中/).waitFor({ state: 'detached', timeout: 120000 })
  const nLines = await player.locator('li').count()
  const sent = reqs.flat()
  ok('整首翻完，相同的句子只送翻一次', new Set(sent).size === sent.length && sent.length < nLines, `${reqs.length} 批，共 ${sent.length} 句`)
  ok('最多 16 句一批', reqs.every((b) => b.length <= 16))

  // 5) 時間校正、點句子對準後，原文與中文一起跟著新位置
  await nudge(page, player, '歌詞延後 1 秒')
  const target = player.locator('li').filter({ hasText: 'Mother Mary comes to me' }).first()
  await target.click()
  await page.waitForTimeout(300)
  const at = await active.innerText()
  ok('點句子對準：該句（中文＋原文）變成目前這句', /Mother Mary comes to me/.test(at) && CJK.test(at), at.replace(/\n/g, ' ／ '))
  await nudge(page, player, '歌詞提前 1 秒')

  // 6) 切換「原文為主」：原文大字在上、中文在下，仍一起高亮
  await player.getByRole('button', { name: /改成原文為主/ }).click()
  const o1 = await active.locator('p').nth(0).innerText()
  ok('原文為主：原文在上、中文在下', /[A-Za-z]/.test(o1) && CJK.test(await active.locator('p').nth(1).innerText()))
  await player.getByRole('button', { name: /改成中文為主/ }).click()

  // 7) 第二次打開同一首歌：直接用手機裡的翻譯，不再送翻
  await player.getByRole('button', { name: '關閉歌詞' }).click()
  const before = reqs.length
  delayMs = 3000
  await page.goto(url)
  await active.waitFor({ timeout: 20000 })
  await page.waitForTimeout(800)
  const again = await active.innerText()
  ok('第二次打開：中文直接出現', CJK.test(again) && (await player.locator('[data-pending]').count()) === 0, again.replace(/\n/g, ' ／ '))
  ok('第二次打開：沒有再呼叫翻譯 API', reqs.length === before, `新增 ${reqs.length - before} 次`)
  await shot(page, '3-第二次打開-中文直接出現')
  const stored = await page.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('music-lens-translations')
        r.onsuccess = () => {
          const tx = r.result.transaction('entries').objectStore('entries').getAll()
          tx.onsuccess = () => res(tx.result.map((e) => e.key))
        }
        r.onerror = () => res([])
      }),
  )
  ok('翻譯存在手機 IndexedDB（歌曲＋語言為索引）', stored.some((k) => /\|en\|zh-TW$/.test(k)), stored.join(','))
  // 7b) 重新跟曲：按鈕叫出 Shazam 捷徑（回來網址帶 resync=1）
  await page.evaluate(() => localStorage.setItem('music-lens:shortcut-ready', '1'))
  await player.getByRole('button', { name: '重新跟曲' }).click()
  await page.waitForTimeout(300)
  const rj = await page.evaluate(() => window.__lastShortcutUrl || '')
  ok('「重新跟曲」叫出捷徑，回來網址帶 resync=1', rj.startsWith('shortcuts://x-callback-url/run-shortcut') && decodeURIComponent(rj).includes('/?from=shortcut&resync=1'))
  // 模擬 Shazam 再聽一次後回到 App：唱到後段的另一句
  const before2 = reqs.length
  await page.goto(BASE + '/?from=shortcut&resync=1&result=' + encodeURIComponent('Let It Be by The Beatles\nWhen I find myself in times of trouble'))
  await active.waitFor({ timeout: 20000 })
  await page.waitForTimeout(500)
  const rs = await active.innerText()
  const rpos = Number(await player.getByLabel('播放位置').inputValue())
  ok('重新跟曲後對準新位置（原文＋中文一起）', /times of trouble/.test(rs) && CJK.test(rs) && rpos > 13 && rpos < 17.17, `${rs.replace(/\n/g, ' ／ ')}（${rpos.toFixed(1)} 秒）`)
  const card = player.getByRole('status', { name: 'Shazam 對準結果' })
  const ct = (await card.innerText().catch(() => '')).replace(/\n/g, ' ／ ')
  ok('重新跟曲後：卡片顯示「第幾句、幾秒、Shazam 聽到什麼」', /已重新跟曲：第 1 句（0:1[23]）/.test(ct) && /Shazam 聽到：[\s\S]*「When I find myself in times of trouble」/.test(ct), ct)
  await shot(page, '4-重新跟曲後')
  await page.waitForTimeout(3500)
  ok('對準成功的卡片 3 秒後自動收起', (await card.count()) === 0)
  ok('重新跟曲不需重新翻譯', reqs.length === before2)
  await player.getByRole('button', { name: '關閉歌詞' }).click()

  // 7c) 捷徑沒傳回歌詞片段：明確告知，不假裝對準
  await page.goto(BASE + '/?from=shortcut&result=' + encodeURIComponent('Let It Be by The Beatles'))
  await player.waitFor({ timeout: 20000 })
  await page.waitForTimeout(4000)
  ok('沒有歌詞片段時：說明卡片持續顯示原因', /Shazam 沒有傳回歌詞片段/.test(await player.getByRole('status', { name: 'Shazam 對準結果' }).innerText().catch(() => '')))
  ok('沒有歌詞片段時不假裝同步（停在開頭、未播放）', (await player.getByRole('button', { name: '播放' }).count()) === 1)
  await player.getByRole('button', { name: '關閉歌詞' }).click()

  // 7d) 捷徑傳回的歌名拆不出歌手（整串文字），且沒有片段：也要說明，不能沒反應
  await page.goto(BASE + '/?from=shortcut&result=' + encodeURIComponent('Let It Be The Beatles'))
  await player.waitFor({ timeout: 20000 })
  ok('歌名拆不出歌手時仍說明沒有歌詞片段', /Shazam 沒有傳回歌詞片段/.test(await player.getByRole('status', { name: 'Shazam 對準結果' }).innerText().catch(() => '')))
  await player.getByRole('button', { name: '關閉歌詞' }).click()

  // 7e) 實機回報：捷徑把「標題／藝人／歌詞片段」打成文字 → 仍找得到歌、說明怎麼修
  const T = 'secret base ～君がくれたもの～ (10 years after Ver.)'
  await page.goto(BASE + '/?from=shortcut&result=' + encodeURIComponent(`${T}標題 by${T}藝人\n${T}歌詞片段`))
  await player.waitFor({ timeout: 25000 }).catch(() => {})
  ok('捷徑打字錯誤時仍找到歌詞（secret base）', /secret base/i.test((await player.locator('h1').innerText().catch(() => '')) || '') && (await player.locator('li').count()) > 5)
  ok('捷徑打字錯誤時，卡片說明怎麼修', /捷徑設定要調整/.test(await player.getByRole('status', { name: 'Shazam 對準結果' }).innerText().catch(() => '')))
  await shot(page, '7-捷徑打字錯誤-說明')
  await player.getByRole('button', { name: '關閉歌詞' }).click().catch(() => {})

  // 7f) 實機回報：多行歌詞片段＋副歌重複（secret base），要對到第二次副歌、不是開頭
  await page.goto(BASE + '/?from=shortcut&resync=1&result=' + encodeURIComponent(`${T} by 本間芽衣子（CV.茅野愛衣）\n二人の 秘密の 基地の中\n君と夏の終わり 将来の夢 大きな希望 忘れない`))
  await active.waitFor({ timeout: 25000 }).catch(() => {})
  const ct2 = (await player.getByRole('status', { name: 'Shazam 對準結果' }).innerText().catch(() => '')).replace(/\n/g, ' ')
  const pos2 = Number(await player.getByLabel('播放位置').inputValue().catch(() => '0'))
  ok('多行片段＋副歌重複：對到第二次副歌（約 1:37～1:52）', /已重新跟曲：第 \d+ 句/.test(ct2) && pos2 > 95 && pos2 < 120, `${ct2.slice(0, 40)}…（${pos2.toFixed(1)} 秒）`)
  await shot(page, '8-多行片段-第二次副歌')
  // 7g) 主歌／副歌按鈕：取代 ±1 秒；目前在副歌時再按跳下一次副歌
  const chorusBtn = player.getByRole('button', { name: '跳到副歌' })
  const verseBtn = player.getByRole('button', { name: '跳到主歌' })
  ok('有重複段落的歌：顯示「主歌」「副歌」按鈕，不再顯示 ±1 秒', (await chorusBtn.isVisible()) && (await verseBtn.isVisible()) && !(await player.getByRole('button', { name: '歌詞延後 1 秒' }).isVisible().catch(() => false)))
  await page.waitForTimeout(3500)
  const q0 = Number(await player.getByLabel('播放位置').inputValue())
  const lbl0 = (await chorusBtn.innerText()).replace(/\s+/g, '')
  await chorusBtn.click()
  await page.waitForTimeout(400)
  const q1 = Number(await player.getByLabel('播放位置').inputValue())
  const lbl1 = (await chorusBtn.innerText()).replace(/\s+/g, '')
  ok('在副歌時按「副歌」：跳到下一次副歌，按鈕顯示第幾次', q1 > q0 + 20 && /副歌\d／\d/.test(lbl1) && lbl1 !== lbl0, `${q0.toFixed(0)}→${q1.toFixed(0)} 秒，${lbl0}→${lbl1}`)
  await verseBtn.click()
  await page.waitForTimeout(400)
  const at3 = await active.innerText()
  ok('按「主歌」跳到主歌', /主歌\d／\d/.test((await verseBtn.innerText()).replace(/\s+/g, '')), at3.split('\n')[0])
  await shot(page, '9-主歌副歌按鈕')
  await player.getByRole('button', { name: '重新同步', exact: true }).click()
  ok('±秒微調移到「重新同步」面板', await player.getByRole('button', { name: '歌詞延後 1 秒' }).isVisible())
  await page.mouse.click(195, 20)
  await player.getByRole('button', { name: '關閉歌詞' }).click().catch(() => {})

  // 8) 沒有時間軸的歌詞：不假裝同步
  await page.getByRole('button', { name: '搜尋', exact: true }).click()
  await page.getByRole('button', { name: '貼上歌詞' }).click()
  await page.getByLabel('歌詞內容').fill('Plain test line one\nPlain test line two\n')
  await page.getByRole('button', { name: '開啟', exact: true }).click()
  await player.waitFor()
  ok('無時間軸：顯示「這首歌沒有同步歌詞」', await player.getByText('這首歌沒有同步歌詞').isVisible())
  ok('無時間軸：沒有任何一句被標成正在唱', (await active.count()) === 0)
  ok('無時間軸：沒有播放進度條', (await player.getByLabel('播放位置').count()) === 0)
  await player.getByRole('button', { name: '關閉歌詞' }).click()

  // 8b) 簡體中文歌詞：自動顯示繁體，沒有「轉成繁體字」按鈕
  await page.getByRole('button', { name: '貼上歌詞' }).click()
  await page.getByLabel('歌詞內容').fill('[00:01.00]我们一起听这首歌\n[00:05.00]风吹过门口的时候\n')
  await page.getByRole('button', { name: '開啟', exact: true }).click()
  await player.waitFor()
  await page.waitForTimeout(1500)
  const zhText = await player.locator('li').allInnerTexts()
  ok('簡體歌詞自動顯示繁體', zhText.join('').includes('我們一起聽這首歌') && zhText.join('').includes('風吹過門口的時候'), zhText.join(' ／ '))
  ok('沒有「轉成繁體字」按鈕', (await player.getByRole('button', { name: /轉成繁體/ }).count()) === 0)
  await player.getByRole('button', { name: '關閉歌詞' }).click()

  // 9) 有逐字時間的歌詞：原文逐字變色
  delayMs = 0
  await page.getByRole('button', { name: '貼上歌詞' }).click()
  await page.getByLabel('歌詞內容').fill('[ti:Word Test]\n[ar:Tester]\n[00:00.50]<00:00.50>Shine <00:01.50>bright <00:02.50>tonight <00:03.50>\n[00:04.00]<00:04.00>Hold <00:05.00>on <00:06.00>\n')
  await page.getByRole('button', { name: '開啟', exact: true }).click()
  await player.waitFor()
  // 先切成原文為主（若有中文），再按播放，避免等待按鈕時歌曲已經往下走
  await player.getByRole('button', { name: /改成原文為主/ }).click({ timeout: 3000 }).catch(() => {})
  await player.getByRole('button', { name: '播放' }).click()
  await page.waitForTimeout(1900)
  const spans = active.locator('p').first().locator('span')
  const n = await spans.count()
  const lit = await spans.evaluateAll((els) => els.filter((e) => e.className.includes('text-teal')).length)
  ok('逐字時間：唱到的字變色、還沒唱到的不變', n === 3 && lit >= 1 && lit < 3, `${lit}/${n} 個字已變色`)

  ok('沒有網頁錯誤', errors.length === 0, errors.join(' | '))
  console.log(`${pass} passed, ${fail} failed`)
  await browser.close()
  process.exit(fail ? 1 : 0)
})()
