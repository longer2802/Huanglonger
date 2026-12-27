import { flagCanvas } from '../flags/render'
import type { FlagDesign } from '../flags/model'
import type { Stats } from '../stats/passport'

/** 分享卡（PNG）：9:16（限時動態）或 1:1（貼文）。只含統計數字，不含精確座標。 */
export interface CardOpts {
  ratio: '9:16' | '1:1'
  flag: FlagDesign
  assets: Record<string, string>
  stats: Stats
  nickname?: string
  highlight?: { name: string; date: string; country?: string }
}

const C = { ocean: '#102D46', forest: '#26766B', orange: '#F28C52', white: '#F7F6F2', gold: '#D6AD60' }
const FONT = "'Noto Sans TC','Inter',system-ui,sans-serif"

export async function renderCard(o: CardOpts): Promise<HTMLCanvasElement> {
  const W = 1080
  const H = o.ratio === '9:16' ? 1920 : 1080
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  // 背景：深海藍漸層＋星點（以固定亂數種子，結果穩定）
  const bg = g.createLinearGradient(0, 0, W * 0.4, H)
  bg.addColorStop(0, '#0B2236')
  bg.addColorStop(0.6, C.ocean)
  bg.addColorStop(1, '#174A4E')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 140; i++) {
    g.globalAlpha = 0.2 + rnd() * 0.6
    g.fillStyle = '#fff'
    g.beginPath()
    g.arc(rnd() * W, rnd() * H * 0.6, rnd() * 2.2, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
  // 地球弧線
  const gr = g.createRadialGradient(W / 2, H + W * 0.35, W * 0.2, W / 2, H + W * 0.35, W * 0.95)
  gr.addColorStop(0, C.forest)
  gr.addColorStop(0.8, '#1C5A5B')
  gr.addColorStop(1, 'rgba(38,118,107,0)')
  g.fillStyle = gr
  g.beginPath()
  g.arc(W / 2, H + W * 0.35, W * 0.9, 0, Math.PI * 2)
  g.fill()

  const top = o.ratio === '9:16' ? 150 : 70
  g.fillStyle = C.gold
  g.font = `700 34px ${FONT}`
  g.textAlign = 'center'
  g.fillText('TRAVELFLAG ・ 旅旗', W / 2, top)
  g.fillStyle = C.white
  g.font = `800 ${o.ratio === '9:16' ? 76 : 60}px ${FONT}`
  g.fillText(o.nickname ? `${o.nickname.slice(0, 16)} 的旅行護照` : '我的旅行護照', W / 2, top + (o.ratio === '9:16' ? 110 : 85))

  // 旗幟
  const fc = await flagCanvas(o.flag, o.assets, 2)
  const fw = o.ratio === '9:16' ? 620 : 420
  const fh = (fw * fc.height) / fc.width
  const fy = top + (o.ratio === '9:16' ? 170 : 120)
  g.drawImage(fc, (W - fw) / 2 + fw * 0.04, fy, fw, fh)

  // 數字
  const s = o.stats
  const items: [string, number][] = [
    ['插旗', s.total],
    ['國家', s.countries.length],
    ['城市', s.cities.length],
    ['洲', s.continents.filter((x) => x !== 'AN').length],
  ]
  const by = fy + fh + (o.ratio === '9:16' ? 90 : 40)
  const cw = (W - 160) / items.length
  items.forEach(([label, value], i) => {
    const x = 80 + cw * i + cw / 2
    g.fillStyle = C.white
    g.font = `800 ${o.ratio === '9:16' ? 96 : 76}px Inter, ${FONT}`
    g.fillText(String(value), x, by + 80)
    g.fillStyle = 'rgba(247,246,242,.7)'
    g.font = `500 32px ${FONT}`
    g.fillText(label, x, by + 130)
  })
  let y = by + 200
  if (o.ratio === '9:16') {
    const rows: string[] = []
    if (s.tw.length) rows.push(`台灣縣市 ${s.tw.length} / 22`)
    if (s.jp.length) rows.push(`日本都道府縣 ${s.jp.length} / 47`)
    for (const r of rows) {
      g.fillStyle = 'rgba(255,255,255,.08)'
      roundRect(g, 140, y, W - 280, 84, 42)
      g.fill()
      g.fillStyle = C.white
      g.font = `600 36px ${FONT}`
      g.fillText(r, W / 2, y + 55)
      y += 110
    }
    if (o.highlight) {
      g.fillStyle = C.orange
      g.font = `700 34px ${FONT}`
      g.fillText('最近一次插旗', W / 2, y + 60)
      g.fillStyle = C.white
      g.font = `800 52px ${FONT}`
      g.fillText(o.highlight.name.slice(0, 18), W / 2, y + 130)
      g.fillStyle = 'rgba(247,246,242,.7)'
      g.font = `500 32px ${FONT}`
      g.fillText([o.highlight.country, o.highlight.date].filter(Boolean).join(' ・ '), W / 2, y + 180)
    }
  }
  g.fillStyle = 'rgba(247,246,242,.85)'
  g.font = `600 ${o.ratio === '9:16' ? 38 : 30}px ${FONT}`
  g.fillText('走遍世界，留下屬於自己的旗幟。', W / 2, H - (o.ratio === '9:16' ? 130 : 60))
  return c
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

export async function shareOrDownload(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('圖片產生失敗'))), 'image/png'))
  const file = new File([blob], name, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'TravelFlag 旅旗' })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancel'
    }
  }
  downloadBlob(blob, name)
  return 'downloaded'
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
