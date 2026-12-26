import { bumpFontEpoch, graphemes } from './layout'
import type { Project, TextStyle } from './types'

export interface FontInfo {
  family: string
  label: string
  axis: string // Google Fonts css2 參數
  group: '中文黑體' | '中文明體' | '中文手寫圓體' | '日文' | '英文'
  license: string
}

/** 皆為 SIL Open Font License 1.1，可商用、可嵌入影片 */
export const FONTS: FontInfo[] = [
  { family: 'Noto Sans TC', label: '思源黑體', axis: 'wght@100..900', group: '中文黑體', license: 'OFL-1.1' },
  { family: 'Noto Serif TC', label: '思源宋體', axis: 'wght@200..900', group: '中文明體', license: 'OFL-1.1' },
  { family: 'LXGW WenKai TC', label: '霞鶩文楷', axis: 'wght@300;400;700', group: '中文手寫圓體', license: 'OFL-1.1' },
  { family: 'Chiron GoRound TC', label: '昭源圓體', axis: 'wght@200..900', group: '中文手寫圓體', license: 'OFL-1.1' },
  { family: 'Huninn', label: '粉圓體', axis: '', group: '中文手寫圓體', license: 'OFL-1.1' },
  { family: 'Iansui', label: '芫荽', axis: '', group: '中文手寫圓體', license: 'OFL-1.1' },
  { family: 'Cactus Classical Serif', label: '仙人掌明體', axis: '', group: '中文明體', license: 'OFL-1.1' },
  { family: 'Noto Sans JP', label: 'Noto Sans JP', axis: 'wght@100..900', group: '日文', license: 'OFL-1.1' },
  { family: 'Zen Maru Gothic', label: 'Zen Maru Gothic', axis: 'wght@300;400;500;700;900', group: '日文', license: 'OFL-1.1' },
  { family: 'Dela Gothic One', label: 'Dela Gothic One', axis: '', group: '日文', license: 'OFL-1.1' },
  { family: 'Reggae One', label: 'Reggae One', axis: '', group: '日文', license: 'OFL-1.1' },
  { family: 'Rampart One', label: 'Rampart One', axis: '', group: '日文', license: 'OFL-1.1' },
  { family: 'Anton', label: 'Anton', axis: '', group: '英文', license: 'OFL-1.1' },
  { family: 'Bebas Neue', label: 'Bebas Neue', axis: '', group: '英文', license: 'OFL-1.1' },
  { family: 'Space Grotesk', label: 'Space Grotesk', axis: 'wght@300..700', group: '英文', license: 'OFL-1.1' },
  { family: 'Playfair Display', label: 'Playfair Display', axis: 'ital,wght@0,400..900;1,400..900', group: '英文', license: 'OFL-1.1' },
  { family: 'Bungee', label: 'Bungee', axis: '', group: '英文', license: 'OFL-1.1' },
  { family: 'Permanent Marker', label: 'Permanent Marker', axis: '', group: '英文', license: 'OFL-1.1' },
]

const linked = new Set<string>()
const loaded = new Set<string>()
/** 使用者上傳的字型（只存在這台裝置） */
export const userFonts = new Set<string>()

function linkFont(family: string) {
  if (linked.has(family) || userFonts.has(family) || typeof document === 'undefined') return
  const info = FONTS.find((f) => f.family === family)
  if (!info) return
  linked.add(family)
  const l = document.createElement('link')
  l.rel = 'stylesheet'
  l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}${info.axis ? ':' + info.axis : ''}&display=swap`
  document.head.appendChild(l)
}

function styleFamilies(s: TextStyle | undefined, text: string, out: Map<string, { weights: Set<string>; text: string }>) {
  if (!s) return
  const e = out.get(s.font) ?? { weights: new Set<string>(), text: '' }
  e.weights.add(`${s.italic ? 'italic ' : ''}${s.weight}`)
  e.text += text
  out.set(s.font, e)
}

/** 收集作品用到的字型與文字 */
export function collectFonts(p: Project) {
  const out = new Map<string, { weights: Set<string>; text: string }>()
  for (const l of p.layers) if (l.kind === 'text') styleFamilies(l.style, l.text + (l.counter ? '0123456789.,-%$' + l.counter.prefix + l.counter.suffix : '') + (l.style.box?.perChar ? 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789' : ''), out)
  if (p.subtitles) styleFamilies(p.subtitles.style, p.subtitles.cues.map((c) => c.text).join(''), out)
  // 裝飾用驚嘆號
  if (p.decor.some((d) => d.type === 'exclaim' && d.enabled)) styleFamilies({ font: 'Noto Sans TC', weight: 900 } as TextStyle, '！', out)
  return out
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))])
}

/**
 * 確保字型已下載（匯出前一定要呼叫）。
 * 回傳載入失敗的字型名稱；失敗時畫面會改用系統字型，不會讓匯出卡住。
 */
export async function ensureFonts(p: Project, timeout = 10000): Promise<string[]> {
  if (typeof document === 'undefined' || !document.fonts) return []
  const need = collectFonts(p)
  const failed: string[] = []
  let changed = false
  await Promise.all(
    [...need].map(async ([family, { weights, text }]) => {
      linkFont(family)
      const sample = [...new Set(graphemes(text))].join('').slice(0, 400) || '字A'
      for (const w of weights) {
        const key = `${family}|${w}|${sample}`
        if (loaded.has(key)) continue
        try {
          const r = await withTimeout(document.fonts.load(`${w} 40px "${family}"`, sample), timeout)
          if (r && r.length) {
            loaded.add(key)
            changed = true
          } else if (!userFonts.has(family) && r === null) failed.push(family)
          else loaded.add(key)
        } catch {
          failed.push(family)
        }
      }
    }),
  )
  if (changed) bumpFontEpoch()
  return [...new Set(failed)]
}

/** 只預先下載某字型（字型選單預覽用） */
export function preloadFont(family: string, text = '字動聲 Aa') {
  linkFont(family)
  return document.fonts?.load(`400 32px "${family}"`, text).then((r) => {
    if (r.length) bumpFontEpoch()
  })
}

/** 載入使用者上傳的字型檔（只在本機使用，不上傳） */
export async function registerUserFont(name: string, data: ArrayBuffer) {
  const face = new FontFace(name, data)
  await face.load()
  document.fonts.add(face)
  userFonts.add(name)
  bumpFontEpoch()
}
