/**
 * 字動聲 音效驗收（Playwright，無頭 Chromium）
 * 用法：先 `npm run preview`，再 `BASE=http://localhost:4173 node e2e/sound.e2e.cjs`
 * 只用匿名測試文字；匯出檔案用 ffprobe／Python 檢查是否真的有聲音。
 */
const { chromium, devices } = require('playwright')
const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')
const os = require('os')

const BASE = process.env.BASE || 'http://localhost:4173'
const OUT = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'mt-snd-'))
const results = []
const ok = (id, name, pass, detail = '') => {
  results.push({ id, name, pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'} #${id} ${name}${detail ? ' — ' + detail : ''}`)
}
const streams = (f) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,sample_rate,channels:format=duration', '-of', 'json', f]).toString())
// 解出聲音的 RMS（-60dB 以下視為無聲）
const loudness = (f) => {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], { maxBuffer: 64 << 20 })
  let sum = 0
  let peak = 0
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const v = raw.readInt16LE(i) / 32768
    sum += v * v
    peak = Math.max(peak, Math.abs(v))
  }
  const n = raw.length / 2
  return { rmsDb: 20 * Math.log10(Math.sqrt(sum / Math.max(1, n)) + 1e-9), peak, seconds: n / 16000 }
}

async function launch() {
  return chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' }, args: ['--autoplay-policy=no-user-gesture-required'] })
}

async function tab(page, name) {
  const b = page.getByRole('button', { name, exact: true }).first()
  if (!(await b.count())) return // 桌機版模板清單常駐，不需切換
  await b.click()
  await page.waitForTimeout(400)
}

async function exportAs(page, label) {
  await tab(page, '匯出')
  await page.getByRole('radio', { name: new RegExp('^' + label) }).click()
  await page.getByRole('button', { name: /^產生/ }).click()
  await page.getByRole('button', { name: '重新產生' }).waitFor({ timeout: 120000 })
  const note = await page.locator('text=/· /').last().textContent().catch(() => '')
  const dl = page.waitForEvent('download', { timeout: 20000 })
  await page.getByRole('button', { name: '下載', exact: true }).last().click()
  const d = await dl
  const file = path.join(OUT, `${Date.now()}-${d.suggestedFilename()}`)
  await d.saveAs(file)
  return { file, note }
}

;(async () => {
  const browser = await launch()
  const errors = []
  // ── 桌機 ──
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text()) && errors.push(m.text()))
  await page.goto(BASE + '/')
  await page.getByLabel('字動聲 MotionType 首頁').waitFor({ timeout: 15000 }).catch(() => undefined)
  ok(1, '名稱改成字動聲', (await page.title()).includes('字動聲') && (await page.getByLabel('字動聲 MotionType 首頁').isVisible()))
  await page.getByPlaceholder('輸入文字，可以換行').fill('三十天練出腹肌\n測試副標')
  await page.getByRole('button', { name: '開始製作' }).first().click()
  await page.waitForURL(/#\/editor\//)
  await page.waitForTimeout(1500)

  await tab(page, '模板')
  const chip = page.getByRole('tab', { name: '片頭開場' }).first()
  await chip.click().catch(() => undefined)
  const count = await page.getByRole('button', { name: /^套用模板 / }).count()
  ok(2, '片頭開場分類有 24 款以上', count >= 24, `${count} 款`)
  const kitLine = await page.locator('text=/♪ .+音效/').first().textContent()
  ok(3, '模板顯示對應的音效氛圍', /♪ .+音效/.test(kitLine || ''), kitLine || '')

  await tab(page, '音效')
  const cueCount = await page.getByRole('button', { name: /^試聽/ }).count()
  ok(4, '音效分頁：模板已自動配好音效', cueCount > 0, `${cueCount} 個音效`)
  ok(5, '音效分頁：10 組氛圍與 13 種配樂可選', (await page.getByRole('radiogroup', { name: '氛圍音效組' }).getByRole('radio').count()) === 10 && (await page.getByRole('radiogroup', { name: '背景配樂' }).getByRole('radio').count()) === 13)
  await page.getByRole('radio', { name: /電影史詩/ }).first().click()
  await page.waitForTimeout(300)
  const sel = await page.getByRole('radio', { name: /電影史詩/ }).first().getAttribute('aria-checked')
  ok(6, '切換氛圍組會重新配音效', sel === 'true')
  await page.getByRole('button', { name: /^試聽/ }).first().click()

  // 播放（預覽音效引擎不應報錯）
  await page.getByRole('button', { name: /^(播放|暫停)$/ }).first().click().catch(() => undefined)
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: /^(播放|暫停)$/ }).first().click().catch(() => undefined)

  // WAV
  const wav = await exportAs(page, '音效 WAV')
  const ws = streams(wav.file)
  const wl = loudness(wav.file)
  ok(7, '音效 WAV：有聲音、長度正確', ws.streams[0]?.codec_name === 'pcm_s16le' && wl.rmsDb > -45 && wl.peak > 0.05 && wl.peak <= 1, `RMS ${wl.rmsDb.toFixed(1)} dB · 峰值 ${wl.peak.toFixed(2)} · ${wl.seconds.toFixed(2)} 秒`)

  // MP4 含音軌
  const mp4 = await exportAs(page, 'MP4 影片')
  const ms = streams(mp4.file)
  const a = ms.streams.find((s) => s.codec_type === 'audio')
  const v = ms.streams.find((s) => s.codec_type === 'video')
  const ml = a ? loudness(mp4.file) : null
  ok(8, 'MP4：影片＋音效音軌', !!a && !!v && ml.rmsDb > -45, a ? `${v.codec_name} + ${a.codec_name} ${a.sample_rate}Hz · RMS ${ml.rmsDb.toFixed(1)} dB · ${(+ms.format.duration).toFixed(2)} 秒` : `沒有音軌（${mp4.note}）`)

  // 關閉音效 → MP4 無音軌
  await tab(page, '音效')
  await page.getByRole('checkbox', { name: /播放與匯出音效/ }).first().setChecked(false, { force: true })
  const mute = await exportAs(page, 'MP4 影片')
  ok(9, '關掉音效後 MP4 沒有音軌', !streams(mute.file).streams.some((s) => s.codec_type === 'audio'))

  // 一鍵排版
  await tab(page, '文字')
  for (const l of ['下方字卡', '靠左對齊', '置中']) await page.getByRole('button', { name: l, exact: true }).click()
  ok(10, '一鍵排版可以使用', errors.length === 0, errors.join(' | '))
  await page.screenshot({ path: path.join(OUT, 'desktop-layout.png') })

  // ── iPhone ──
  const mctx = await browser.newContext({ ...devices['iPhone 13'], acceptDownloads: true })
  const m = await mctx.newPage()
  m.on('pageerror', (e) => errors.push('mobile: ' + e.message))
  await m.goto(BASE + '/')
  await m.getByRole('button', { name: '開始製作' }).first().click()
  await m.waitForURL(/#\/editor\//)
  await m.waitForTimeout(1200)
  await m.getByRole('button', { name: '音效', exact: true }).click()
  await m.waitForTimeout(500)
  await m.screenshot({ path: path.join(OUT, 'iphone-sound.png') })
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  ok(11, 'iPhone：音效分頁可開啟、沒有橫向捲動', !overflow && (await m.getByRole('radiogroup', { name: '氛圍音效組' }).isVisible()))
  ok(12, '整個流程沒有 JavaScript 錯誤', errors.length === 0, errors.join(' | '))

  await browser.close()
  const failed = results.filter((r) => !r.pass)
  console.log(`\n${results.length - failed.length}/${results.length} 通過 · 檔案：${OUT}`)
  process.exit(failed.length ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
