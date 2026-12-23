// 手機版端對端測試（Playwright，iPhone 13 尺寸）。
// 用法：先啟動 next start，再執行 BASE=http://localhost:3311 node e2e/mobile.e2e.cjs
// 標示 [真實網路] 的步驟會真的連到 LRCLIB / Hugging Face，不是模擬回應。
const { chromium, devices } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3311'
const SKIP_MODEL = process.env.SKIP_MODEL === '1'
let pass = 0
let fail = 0
const seen = async (loc, ms = 8000) => loc.first().waitFor({ timeout: ms }).then(() => true, () => false)
const ok = (name, cond, extra = '') => {
  if (cond) pass++
  else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

;(async () => {
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined
  const browser = await chromium.launch({ proxy, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'zh-TW', permissions: ['microphone'] })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|404/.test(m.text()) && errors.push(m.text()))

  await page.goto(BASE)
  ok('首頁標題', (await page.locator('h1').first().textContent()) === '聽歌懂歌')
  ok('四個分頁', (await page.locator('nav[aria-label="主選單"] button').count()) === 4)
  // iPhone：伺服器辨識關閉時，麥克風改用捷徑（Shazam）
  const micBtn = page.getByRole('button', { name: '用 Shazam 辨識' })
  ok('iPhone 麥克風鍵可按（捷徑模式）', (await seen(micBtn)) && (await micBtn.isEnabled()))
  ok('尚未設定時提示設定', await seen(page.getByText('點一下設定 Shazam 辨識')))
  await micBtn.click()
  const setupSheet = page.getByRole('dialog', { name: '設定 Shazam 辨識（只要一次）' })
  ok('第一次按先顯示 3 步驟設定', (await seen(setupSheet.getByText('辨識音樂'))) && (await setupSheet.locator('ol').first().locator('> li').count()) === 3)
  await setupSheet.getByRole('button', { name: '我設定好了，開始辨識' }).click()
  await page.waitForTimeout(300)
  const scUrl = await page.evaluate(() => window.__lastShortcutUrl || '')
  ok('按下後叫出捷徑（x-callback-url）', scUrl.startsWith('shortcuts://x-callback-url/run-shortcut?name=%E8%81%BD%E6%AD%8C%E6%87%82%E6%AD%8C') && scUrl.includes(encodeURIComponent(BASE + '/?from=shortcut')), scUrl.slice(0, 80))
  await page.goto(BASE)
  ok('設定過後顯示「點一下用 Shazam 辨識」', await seen(page.getByText('點一下用 Shazam 辨識')))
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  ok('首頁沒有水平溢出', noOverflow)

  // 示範歌曲
  await page.getByRole('button', { name: '開啟' }).click()
  const player = page.getByRole('dialog', { name: '歌詞播放器' })
  await player.waitFor()
  ok('示範歌曲開啟', await player.getByText('森林裡的晨光（示範）').isVisible())
  ok('雙語歌詞：翻譯顯示', await player.getByText('晨光穿過樹梢灑落').isVisible())
  ok('來源標示', await player.getByText(/歌詞來源：本 App 原創示範歌詞/).isVisible())
  await player.getByRole('button', { name: '播放' }).click()
  await page.waitForTimeout(2600)
  let active = await player.locator('li[data-active]').textContent()
  ok('播放後第一句高亮', active?.includes('Morning light'), active)
  await player.getByRole('button', { name: '暫停' }).click()
  // 點歌詞跳轉
  await player.getByText('Hold on, the wind is calling my name').click()
  await page.waitForTimeout(300)
  active = await player.locator('li[data-active]').textContent()
  ok('點一句歌詞即跳到該句', active?.includes('the wind is calling'), active)
  const t1 = await player.locator('footer span').first().textContent()
  ok('時間顯示跟著跳轉', t1 === '0:20', t1)
  // 校正
  await player.getByRole('button', { name: '歌詞延後 0.5 秒' }).click()
  await player.getByRole('button', { name: '歌詞延後 1 秒' }).click()
  ok('時間校正 +1.5 顯示', await player.getByText(/時間校正 \+1\.5 秒/).isVisible())
  await player.getByRole('button', { name: '歌詞提前 1 秒' }).click()
  await player.getByRole('button', { name: '歌詞提前 0.5 秒' }).click()
  ok('校正歸零', await player.getByText('時間校正 0 秒').isVisible())
  await player.getByRole('button', { name: '歌詞延後 0.5 秒' }).click()
  // 拖曳進度
  await player.getByRole('slider', { name: '播放位置' }).fill('30')
  active = await player.locator('li[data-active]').textContent()
  ok('拖曳進度條跳轉', active?.includes('keep on walking'), active)
  // 重新同步（手動輸入）
  await player.getByRole('button', { name: '重新同步' }).click()
  await page.getByLabel('或輸入歌曲目前播放到的時間').fill('0:12')
  await page.getByRole('button', { name: '對準' }).click()
  await page.waitForTimeout(400)
  active = await player.locator('li[data-active]').textContent()
  ok('手動輸入時間重新同步', active?.includes('Every step'), active)
  // 收藏
  await player.getByRole('button', { name: '加入收藏' }).click()
  await page.getByRole('status').filter({ hasText: '已收藏' }).waitFor()
  ok('收藏成功提示', true)
  await player.getByRole('button', { name: '關閉歌詞' }).click()

  await page.getByRole('button', { name: '收藏', exact: true }).click()
  await page.getByRole('region', { name: '我的收藏' }).waitFor()
  const favText = await page.getByRole('region', { name: '我的收藏' }).textContent()
  ok('收藏清單有示範歌曲、可離線、記住校正', /森林裡的晨光/.test(favText) && /可離線/.test(favText) && /校正 \+0\.5s/.test(favText), favText)

  // 重新整理後仍在（IndexedDB）
  await page.reload()
  await page.getByRole('button', { name: '收藏', exact: true }).click()
  await page.getByRole('region', { name: '我的收藏' }).waitFor()
  ok('重新整理後收藏仍在', true)
  // 從收藏開啟，校正值仍在
  await page.getByRole('region', { name: '我的收藏' }).getByRole('button', { name: /^森林裡的晨光/ }).click()
  ok('從收藏開啟保留校正', await seen(page.getByText(/時間校正 \+0\.5 秒/)))
  await page.getByRole('button', { name: '關閉歌詞' }).click()
  // 匯出
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '匯出備份' }).click()])
  const fs = require('fs')
  const json = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'))
  ok('匯出 JSON 含收藏', json.app === 'music-lens' && json.songs.some((s) => s.favorite))

  // LRC 匯入（貼上）
  await page.getByRole('button', { name: '搜尋' }).click()
  await page.getByRole('button', { name: '貼上歌詞' }).click()
  await page.getByLabel('歌詞內容').fill('[ti:Test Import]\n[ar:Tester]\n[00:01.00]The night is young and so are we\n[00:04.00]Let the music set us free\n')
  await page.getByRole('button', { name: '開啟', exact: true }).click()
  await player.waitFor()
  ok('貼上 LRC 開啟', await player.getByText('Test Import').isVisible())
  ok('英文歌詞開啟時自動詢問下載中文翻譯模型（含大小）', await seen(page.getByText(/約 120 MB/)))

  if (SKIP_MODEL) {
    await page.getByRole('button', { name: '取消', exact: true }).click()
    ok('取消後仍可手動翻譯', await seen(player.getByRole('button', { name: '翻譯英文' })))
  } else {
    // [真實網路] 下載 Hugging Face 模型並在瀏覽器內翻譯
    const t0 = Date.now()
    await page.getByRole('button', { name: '下載並翻譯' }).click()
    try {
      await player.locator('li').nth(1).locator('p').nth(1).waitFor({ timeout: 300000 })
      const tr = await player.locator('li').first().locator('p').first().textContent()
      ok('[真實網路] 本機模型翻譯完成（繁體）', !!tr && /[\u4e00-\u9fff]/.test(tr), `${tr}（${Math.round((Date.now() - t0) / 1000)} 秒）`)
      const first = await player.locator('li').first().locator('p').first().textContent()
      ok('預設中文為主（中文在上、原文在下）', /[\u4e00-\u9fff]/.test(first || ''), first)
      await player.getByRole('button', { name: /改成原文為主/ }).click()
      ok('可切換成原文為主', /night is young/i.test((await player.locator('li').first().locator('p').first().textContent()) || ''))
      await player.getByRole('button', { name: /改成中文為主/ }).click()
    } catch (e) {
      ok('[真實網路] 本機模型翻譯完成', false, String(e).slice(0, 200))
    }
  }
  await player.getByRole('button', { name: '關閉歌詞' }).click()

  // [真實網路] LRCLIB 搜尋
  await page.getByPlaceholder('歌名（必填）').fill('Yesterday')
  await page.getByPlaceholder('歌手（選填，填了更準）').fill('The Beatles')
  await page.getByRole('button', { name: '搜尋歌詞' }).click()
  const results = page.getByRole('region', { name: '搜尋結果' })
  try {
    await results.waitFor({ timeout: 20000 })
    const n = await results.locator('li').count()
    ok('[真實網路] LRCLIB 搜尋有結果', n > 0, `${n} 筆`)
    if (n > 0) {
      await results.locator('li button').first().click()
      await player.waitFor()
      const lines = await player.locator('li').count()
      ok('[真實網路] 開啟搜尋結果顯示歌詞', lines > 3, `${lines} 行`)
      ok('LRCLIB 來源與著作權標示', await player.getByText(/LRCLIB 社群歌詞・著作權屬原權利人/).isVisible())
      await page.waitForTimeout(2500)
      const cover = await player.locator('header img').count()
      ok('[真實網路] MusicBrainz 封面（可有可無）', true, cover ? '有封面' : '沒有找到封面')
      await player.getByRole('button', { name: '歌詞提前 1 秒' }).click()
      await player.getByRole('button', { name: '加入收藏' }).click()
      await player.getByRole('button', { name: '關閉歌詞' }).click()
      await results.locator('li button').first().click()
      ok('再次從搜尋開啟保留收藏與校正', (await seen(player.getByText(/時間校正 -1\.0 秒/))) && (await seen(player.getByRole('button', { name: '取消收藏' }))))
      await player.getByRole('button', { name: '關閉歌詞' }).click()
    }
  } catch (e) {
    ok('[真實網路] LRCLIB 搜尋', false, String(e).slice(0, 200))
  }
  // 空白搜尋
  await page.getByPlaceholder('歌名（必填）').fill('')
  await page.getByRole('button', { name: '搜尋歌詞' }).click()
  ok('未輸入歌名提示', await page.getByText('請輸入歌名').isVisible())

  // 設定頁
  await page.getByRole('button', { name: '設定', exact: true }).click()
  ok('設定頁顯示辨識未開放', await page.getByText('未開放（零成本模式）').isVisible())
  ok('隱私說明', await page.getByText(/本 App 不保存音訊/).isVisible())

  // 離線：收藏仍可看
  await page.getByRole('button', { name: '收藏', exact: true }).click()
  await page.getByRole('region', { name: '我的收藏' }).waitFor()
  await ctx.setOffline(true)
  await page.getByRole('region', { name: '我的收藏' }).getByRole('button', { name: /^森林裡的晨光/ }).click()
  ok('離線開啟已收藏的示範歌詞', await seen(player.getByText('晨光穿過樹梢灑落')))
  await ctx.setOffline(false)
  await player.getByRole('button', { name: '關閉歌詞' }).click()

  // 清除
  await page.getByRole('button', { name: '全部清除' }).click()
  await page.getByRole('button', { name: '確認清除' }).click()
  await page.getByText('還沒有收藏').waitFor()
  ok('全部清除', true)

  // 設定頁的教學
  await page.getByRole('button', { name: '設定', exact: true }).click()
  ok('教學：iPhone 捷徑 3 步驟', await seen(page.getByRole('region', { name: 'iPhone 捷徑設定' }).getByText('停止並輸出')))
  await page.getByRole('tab', { name: 'Android' }).click()
  ok('教學：Android 分享步驟', await seen(page.getByText('搜尋歌曲')))

  // [真實網路] 捷徑辨識完回來（x-success 附 result）
  await page.goto(BASE + '/?from=shortcut&result=' + encodeURIComponent('Hey Jude by The Beatles'))
  ok('[真實網路] 捷徑回傳結果自動開啟歌詞', await seen(player.getByRole('heading', { name: /Hey Jude/i }), 20000))
  await player.getByRole('button', { name: '關閉歌詞' }).click()
  // 捷徑附上歌詞片段 → 立即同步到那句
  await page.goto(BASE + '/?from=shortcut&result=' + encodeURIComponent('Hey Jude by The Beatles\nTake a sad song and make it better'))
  await seen(player.getByRole('heading', { name: /Hey Jude/i }), 20000)
  await page.waitForTimeout(800)
  const act = (await player.locator('li[data-active]').textContent().catch(() => '')) || ''
  ok('[真實網路] 歌詞片段立即同步到正在唱的那句', /sad song/i.test(act), act.slice(0, 60))
  ok('播放中（不必再按播放）', await seen(player.getByRole('button', { name: '暫停' })))
  await player.getByRole('button', { name: '關閉歌詞' }).click()
  await page.getByRole('button', { name: '設定', exact: true }).click()
  const dbgCard = page.getByLabel('捷徑傳回內容')
  ok('設定頁顯示捷徑傳回內容與對準結果', (await seen(dbgCard.getByText('有收到歌詞片段'))) && (await seen(dbgCard.getByText(/對準到/))))
  await page.goto(BASE + '/?from=shortcut')
  ok('Shazam 沒聽出來時提示', await seen(page.getByRole('status').filter({ hasText: '沒有辨識到' })))
  await page.goto(BASE + '/?from=shortcut-cancel')
  ok('取消捷徑時提示', await seen(page.getByRole('status').filter({ hasText: '已取消' })))

  // [真實網路] iPhone 捷徑帶入 → 自動開啟歌詞
  await page.goto(BASE + '/?from=shortcut&title=Yesterday&artist=The%20Beatles')
  ok('[真實網路] 捷徑帶入自動開啟歌詞', await seen(player.getByRole('heading', { name: /Yesterday/i }), 20000))
  ok('帶入後網址清乾淨', new URL(page.url()).search === '')
  await player.getByRole('button', { name: '關閉歌詞' }).click()
  // [真實網路] Android 分享（Shazam 英文分享文字格式）
  await page.goto(BASE + '/?text=' + encodeURIComponent('I used Shazam to discover Let It Be by The Beatles. https://www.shazam.com/track/1'))
  ok('[真實網路] 分享文字帶入自動開啟歌詞', await seen(player.getByRole('heading', { name: /Let It Be/i }), 20000))
  await player.getByRole('button', { name: '關閉歌詞' }).click()
  // 只有歌名
  await page.goto(BASE + '/?text=' + encodeURIComponent('Bohemian Rhapsody'))
  ok('[真實網路] 只有歌名也能找到', (await seen(player, 20000)) || (await seen(page.getByRole('region', { name: '搜尋結果' }))))
  const mf = await (await page.request.get(BASE + '/manifest.webmanifest')).json()
  ok('manifest 有分享目標', mf.share_target?.action === '/' && mf.share_target.params.text === 'text')

  // Android：麥克風打開分享教學
  const actx = await browser.newContext({ ...devices['Pixel 7'], locale: 'zh-TW' })
  const ap = await actx.newPage()
  await ap.goto(BASE)
  await ap.getByRole('button', { name: '用手機內建辨識' }).click()
  const ag = ap.getByRole('dialog', { name: '用手機內建辨識帶入歌曲' })
  ok('Android 按麥克風顯示分享教學（自動選 Android）', await seen(ag.getByText('搜尋歌曲')))
  await actx.close()
  // 電腦：辨識關閉，提供教學與手動搜尋
  const dctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const dp = await dctx.newPage()
  await dp.goto(BASE)
  ok('電腦版麥克風停用並提供手動搜尋', (await seen(dp.getByRole('button', { name: '手動搜尋歌曲' }))) && (await dp.getByRole('button', { name: '音樂辨識未開放' }).isDisabled()))
  await dctx.close()

  ok('沒有頁面錯誤', errors.length === 0, errors.join(' | ').slice(0, 400))
  await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/last.png' : '/dev/null' }).catch(() => {})
  await browser.close()
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
})()
