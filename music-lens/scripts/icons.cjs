// 由 public/icon.svg 產生 PNG 圖示（開發時執行一次：node scripts/icons.cjs）
const { chromium } = require('playwright')
const fs = require('fs')
const svg = fs.readFileSync(__dirname + '/../public/icon.svg', 'utf8')
;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage()
  const shot = async (size, file, scale = 1, bg = 'transparent') => {
    await p.setViewportSize({ width: size, height: size })
    const inner = Math.round(size * scale)
    await p.setContent(`<html><body style="margin:0;background:${bg};display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</body></html>`)
    await p.screenshot({ path: __dirname + '/../public/' + file, omitBackground: bg === 'transparent' })
  }
  await shot(192, 'icon-192.png')
  await shot(512, 'icon-512.png')
  await shot(512, 'icon-maskable-512.png', 0.8, '#0f1b1e')
  // apple-touch-icon：iOS 自己會加圓角，所以用滿版方形
  await p.setViewportSize({ width: 180, height: 180 })
  await p.setContent(`<html><body style="margin:0">${svg.replace('rx="112"', 'rx="0"').replace('<svg ', '<svg width="180" height="180" ')}</body></html>`)
  await p.screenshot({ path: __dirname + '/../public/apple-touch-icon.png' })
  await b.close()
})()
