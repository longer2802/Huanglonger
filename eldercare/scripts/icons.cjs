// 產生 App 圖示：node scripts/icons.cjs（用預裝的 Playwright Chromium 把 SVG 轉成 PNG）
const { chromium } = require('playwright')
const path = require('path')
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" rx="${pad ? 0 : 112}" fill="#b4532a"/>
<g transform="translate(256 262) scale(${pad ? 0.72 : 0.9}) translate(-256 -262)">
<path d="M256 420C160 356 92 296 92 214c0-52 40-92 90-92 32 0 58 16 74 42 16-26 42-42 74-42 50 0 90 40 90 92 0 82-68 142-164 206z" fill="#fbf6ee"/>
<path d="M188 250h48v-48h40v48h48v40h-48v48h-40v-48h-48z" fill="#b4532a"/>
</g></svg>`
;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage()
  for (const [name, size, pad] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['apple-touch-icon.png', 180, true], ['icon-maskable-512.png', 512, true]]) {
    await p.setViewportSize({ width: size, height: size })
    await p.setContent(`<style>*{margin:0}body{width:${size}px;height:${size}px}</style>${svg(pad).replace('<svg ', `<svg width="${size}" height="${size}" `)}`)
    await p.screenshot({ path: path.join(__dirname, '..', 'public', name), omitBackground: !pad })
  }
  await b.close()
  console.log('icons ok')
})()
