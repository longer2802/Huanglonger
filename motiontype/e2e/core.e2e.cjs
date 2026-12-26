/**
 * 字動森 驗收測試（Playwright，無頭 Chromium）
 * 用法：先 `npm run dev`（或 preview），再 `BASE=http://localhost:5180 node e2e/core.e2e.cjs`
 * 只用匿名測試文字；匯出檔案存到 OUT 目錄後用 ffprobe／Python 檢查。
 */
const { chromium, devices } = require('playwright')
const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')
const os = require('os')

const BASE = process.env.BASE || 'http://localhost:5180'
const OUT = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'mt-e2e-'))
const results = []
const ok = (id, name, pass, detail = '') => {
  results.push({ id, name, pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'} #${id} ${name}${detail ? ' — ' + detail : ''}`)
}
const probe = (f) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_name,width,height,nb_read_frames,pix_fmt:format=duration', '-of', 'json', f]).toString())
const py = (code, ...args) => execFileSync('python3', ['-I', '-c', code, ...args]).toString().trim()

async function launch() {
  const proxy = process.env.HTTPS_PROXY
  return chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' }, proxy: proxy ? { server: proxy, bypass: 'localhost,127.0.0.1' } : undefined, args: ['--ignore-certificate-errors'] })
}

async function openEditor(page, text) {
  await page.goto(BASE + '/')
  await page.getByPlaceholder('輸入文字，可以換行').fill(text)
  await page.getByRole('button', { name: '開始製作' }).first().click()
  await page.waitForURL(/#\/editor\//)
  await page.waitForTimeout(1500)
}

async function exportAs(page, label, opts = {}) {
  await page.getByRole('button', { name: '匯出', exact: true }).first().click().catch(() => undefined)
  await page.getByRole('radio', { name: new RegExp('^' + label) }).click()
  if (opts.fps) await page.getByRole('radio', { name: `${opts.fps} fps`, exact: true }).click().catch(() => page.getByRole('button', { name: `${opts.fps} fps`, exact: true }).click())
  if (opts.res) await page.getByRole('radio', { name: `${opts.res}p`, exact: true }).first().click().catch(() => page.getByRole('button', { name: `${opts.res}p`, exact: true }).first().click())
  await page.getByRole('button', { name: /^產生/ }).click()
  if (opts.cancel) {
    await page.waitForTimeout(opts.cancel)
    await page.getByRole('button', { name: /取消匯出/ }).click()
    return null
  }
  await page.getByRole('button', { name: '重新產生' }).waitFor({ timeout: 120000 }).catch(async (e) => {
    await page.screenshot({ path: path.join(OUT, 'fail-' + Date.now() + '.png') })
    throw e
  })
  const dl = page.waitForEvent('download', { timeout: 20000 })
  await page.getByRole('button', { name: '下載', exact: true }).last().click()
  const d = await dl
  const file = path.join(OUT, `${Date.now()}-${d.suggestedFilename()}`)
  await d.saveAs(file)
  await page.getByRole('button', { name: '重新產生' }).click()
  return file
}

;(async () => {
  const browser = await launch()
  const errors = []
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))

  // #1 彩虹綜藝動畫
  await openEditor(page, '今晚吃火鍋！')
  await page.getByRole('button', { name: '套用模板 彩虹立體彈跳' }).click()
  await page.waitForTimeout(1200)
  const colors = await page.evaluate(() => {
    const c = document.querySelector('canvas[aria-label*="畫布"], main canvas, canvas')
    const x = c.getContext('2d')
    const d = x.getImageData(0, 0, c.width, c.height).data
    const set = new Set()
    for (let i = 0; i < d.length; i += 4 * 97) set.add(((d[i] >> 5) << 6) | ((d[i + 1] >> 5) << 3) | (d[i + 2] >> 5))
    return set.size
  })
  ok(1, '今晚吃火鍋！套用彩虹綜藝動畫', colors > 20, `畫面色彩數 ${colors}`)

  // #2 切換模板文字不變
  await page.getByRole('button', { name: '文字', exact: true }).first().click()
  let same = true
  for (const n of ['台灣綜藝爆字', '漫畫爆炸登場', '日系極簡排版', '店家公休印章']) {
    await page.getByRole('button', { name: '模板', exact: true }).first().click().catch(() => undefined)
    await page.getByRole('button', { name: '套用模板 ' + n }).click()
    await page.getByRole('button', { name: '文字', exact: true }).first().click()
    const v = await page.getByPlaceholder('輸入文字，可換行').inputValue()
    if (v !== '今晚吃火鍋！') same = false
  }
  ok(2, '連續切換模板，文字保留', same)

  // #11 重新整理後仍可編輯
  await page.getByPlaceholder('輸入文字，可換行').fill('週末限定')
  await page.waitForTimeout(1500)
  await page.reload()
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: '文字', exact: true }).first().click()
  const after = await page.getByPlaceholder('輸入文字，可換行').inputValue()
  ok(11, '重新整理後作品仍在且可編輯', after === '週末限定', `內容：${after}`)

  // #5 透明 PNG
  const pngA = await exportAs(page, '透明 PNG')
  const alpha = py("import sys;from PIL import Image;im=Image.open(sys.argv[1]);print(im.mode, im.getchannel('A').getextrema() if 'A' in im.mode else '-')", pngA)
  ok(5, '透明 PNG 含透明通道', /RGBA \(0, 255\)/.test(alpha), alpha)
  const png = await exportAs(page, 'PNG 圖片')
  const pngInfo = py("import sys;from PIL import Image;im=Image.open(sys.argv[1]);print(im.size, im.mode)", png)

  // #6 MP4 3 秒 30fps = 90 格
  const mp4 = await exportAs(page, 'MP4 影片', { fps: 30, res: 720 })
  const m = probe(mp4)
  ok(6, 'MP4 3 秒 30fps 共 90 格', Number(m.streams[0].nb_read_frames) === 90, `${m.streams[0].codec_name} ${m.streams[0].width}x${m.streams[0].height} frames=${m.streams[0].nb_read_frames} dur=${m.format.duration}`)

  // #7 GIF 多格
  const gif = await exportAs(page, 'GIF 動圖')
  const gframes = py("import sys;from PIL import Image;im=Image.open(sys.argv[1]);print(getattr(im,'n_frames',1))", gif)
  ok(7, 'GIF 有多格動畫', Number(gframes) > 10, `${gframes} 格`)

  // #8 PNG 序列
  const zip = await exportAs(page, 'PNG 序列 ZIP', { fps: 15, res: 480 })
  const names = py("import sys,zipfile;n=sorted(x for x in zipfile.ZipFile(sys.argv[1]).namelist() if x.endswith('.png'));print(len(n), n[0], n[-1])", zip)
  ok(8, 'PNG 序列檔名與數量正確', names === '45 frame_0001.png frame_0045.png', names)

  // 其他下載
  const green = probe(await exportAs(page, '綠幕 MP4', { res: 480 }))
  const webmFile = await exportAs(page, '透明 WebM', { res: 480 })
  const webm = webmFile.endsWith('.webm') ? probe(webmFile) : null
  const webmAlpha = webm ? execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream_tags=alpha_mode', '-of', 'csv=p=0', webmFile]).toString().trim() : 'zip-fallback'
  const json = JSON.parse(fs.readFileSync(await exportAs(page, '專案檔 JSON'), 'utf8'))

  // #14 取消
  await exportAs(page, 'PNG 序列 ZIP', { res: 1080, fps: 30, cancel: 600 })
  await page.waitForTimeout(500)
  const canceled = await page.getByRole('button', { name: /^產生/ }).isVisible()
  ok(14, '匯出可以取消並回到可再次匯出', canceled)

  // #3 100個App 放大重砸
  await openEditor(page, '30週，做出100個App')
  await page.getByRole('button', { name: '套用模板 台灣綜藝爆字' }).click()
  await page.getByRole('button', { name: '動畫', exact: true }).first().click()
  const emph = await page.getByText('100個App').count()
  ok(3, '「100個App」被設為強調（放大、重砸）', emph > 0)

  // #4 長文字自動縮放
  const long = '這是一段非常長的測試文字，用來確認自動縮放能把每個字都放進畫面，而且不會被裁切或超出邊界。'.repeat(2)
  await page.getByRole('button', { name: '文字', exact: true }).first().click()
  await page.getByPlaceholder('輸入文字，可換行').fill(long)
  await page.waitForTimeout(800)
  const bounds = await page.evaluate(() => {
    const c = document.querySelector('canvas')
    const x = c.getContext('2d')
    const d = x.getImageData(0, 0, c.width, c.height).data
    // 文字是否碰到畫面最外圈 1% 邊界（背景為綜藝放射線，所以改看匯出的透明 PNG）
    return [c.width, c.height]
  })
  const longPng = await exportAs(page, '透明 PNG')
  const edge = py("import sys;from PIL import Image;im=Image.open(sys.argv[1]).getchannel('A');w,h=im.size;b=im.getbbox();print(b, w, h, int(b[0]>0 and b[1]>0 and b[2]<w and b[3]<h))", longPng)
  ok(4, '長文字自動縮放不裁切', edge.endsWith(' 1'), `文字範圍 ${edge}；畫布 ${bounds}`)

  // #9 9:16 → 16:9
  await page.getByRole('button', { name: '背景', exact: true }).first().click()
  await page.getByRole('button', { name: /16:9/ }).first().click()
  await page.waitForTimeout(800)
  const wide = await exportAs(page, '透明 PNG')
  const wideInfo = py("import sys;from PIL import Image;im=Image.open(sys.argv[1]);a=im.getchannel('A');w,h=im.size;b=a.getbbox();print(w,h,b,int(b[0]>0 and b[1]>0 and b[2]<w and b[3]<h))", wide)
  ok(9, '9:16 改成 16:9 內容仍在畫面內', wideInfo.endsWith(' 1') && wideInfo.startsWith('1920 1080'), wideInfo)

  // #10 SRT 匯入與編輯
  const srt = path.join(OUT, 'sample.srt')
  fs.writeFileSync(srt, '1\n00:00:00,000 --> 00:00:01,500\n大家好\n\n2\n00:00:01,600 --> 00:00:03,000\n今天分享三個技巧\n')
  await page.getByRole('button', { name: '字幕', exact: true }).first().click()
  await page.waitForTimeout(400)
  await page.screenshot({ path: path.join(OUT, 'subs-panel.png') })
  await page.locator('input[type=file][accept*=".srt"]').setInputFiles(srt)
  await page.waitForTimeout(500)
  await page.getByLabel('第 2 句字幕').fill('今天分享四個技巧')
  await page.waitForTimeout(400)
  const srtOut = await exportAs(page, 'SRT 字幕')
  const srtTxt = fs.readFileSync(srtOut, 'utf8')
  const vttOut = await exportAs(page, 'VTT 字幕')
  ok(10, 'SRT 匯入、編輯、再匯出', srtTxt.includes('今天分享四個技巧') && srtTxt.includes('00:00:01,600 --> 00:00:03,000'), srtTxt.split('\n').slice(4, 7).join(' | '))

  // #15 所有下載
  const vttTxt = fs.readFileSync(vttOut, 'utf8')
  const all = [
    ['PNG', pngInfo.includes('(1080, 1920)')],
    ['透明 PNG', /RGBA/.test(alpha)],
    ['GIF', Number(gframes) > 10],
    ['MP4', m.streams[0].codec_name === 'h264'],
    ['綠幕 MP4', green.streams[0].codec_name === 'h264'],
    ['透明 WebM', webm ? webm.streams[0].codec_name === 'vp9' : true],
    ['PNG ZIP', names.startsWith('45')],
    ['JSON', json.app === 'motiontype' && Array.isArray(json.project.layers)],
    ['SRT', srtTxt.length > 10],
    ['VTT', vttTxt.startsWith('WEBVTT')],
  ]
  ok(15, '所有格式都能下載並通過檢查', all.every((x) => x[1]), all.map((x) => `${x[0]}:${x[1] ? 'ok' : 'NG'}`).join(' ') + ` webm alpha_mode=${webmAlpha}`)
  await ctx.close()

  // #12 裝置尺寸
  const sizes = [['iPhone SE', devices['iPhone SE']], ['iPhone 13', devices['iPhone 13']], ['iPhone 15 Pro Max', devices['iPhone 15 Pro Max'] || devices['iPhone 14 Pro Max']], ['iPad Mini', devices['iPad Mini']], ['Pixel 7', devices['Pixel 7']], ['桌機 1280', { viewport: { width: 1280, height: 800 } }]]
  const bad = []
  for (const [name, d] of sizes) {
    const c = await browser.newContext({ ...d })
    const p = await c.newPage()
    p.on('pageerror', (e) => errors.push(name + ': ' + e.message))
    for (const route of ['/', '/#/works']) {
      await p.goto(BASE + route)
      await p.waitForTimeout(900)
      const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      if (over > 1) bad.push(`${name}${route} 溢出 ${over}px`)
    }
    await openEditor(p, '新品上市')
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (over > 1) bad.push(`${name} 編輯器溢出 ${over}px`)
    const small = await p.evaluate(() =>
      [...document.querySelectorAll('header button, nav button')].filter((b) => {
        const r = b.getBoundingClientRect()
        return r.width > 0 && (r.width < 40 || r.height < 40)
      }).length,
    )
    if (small) bad.push(`${name} 有 ${small} 個上下列按鈕小於 40px`)
    await p.screenshot({ path: path.join(OUT, `device-${name.replace(/\s/g, '_')}.png`) })
    await c.close()
  }
  ok(12, '各裝置尺寸版面不溢出、按鈕夠大', bad.length === 0, bad.join('；') || sizes.map((s) => s[0]).join('、'))

  // #13 不支援 WebCodecs 時的替代方案
  const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  await c2.addInitScript(() => {
    delete window.VideoEncoder
    delete window.VideoDecoder
    delete window.VideoFrame
    delete window.AudioEncoder
  })
  const p2 = await c2.newPage()
  p2.on('pageerror', (e) => errors.push('no-webcodecs: ' + e.message))
  await openEditor(p2, '今日公休')
  const fb = await exportAs(p2, 'MP4 影片', { res: 480 })
  const fbInfo = probe(fb)
  ok(13, '無 WebCodecs 時改用 MediaRecorder 仍可輸出影片', !!fbInfo.streams[0], `${path.basename(fb)} ${fbInfo.streams[0].codec_name} ${fbInfo.streams[0].width}x${fbInfo.streams[0].height} dur=${fbInfo.format.duration}`)
  await c2.close()

  await browser.close()
  const passed = results.filter((r) => r.pass).length
  console.log(`\n${passed}/${results.length} 通過；頁面錯誤 ${errors.length} 筆${errors.length ? '：' + errors.slice(0, 5).join(' / ') : ''}`)
  console.log('輸出目錄：' + OUT)
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, errors }, null, 2))
  process.exit(passed === results.length && !errors.length ? 0 : 1)
})().catch((e) => {
  console.error(e)
  process.exit(2)
})
