// 號碼與中文讀音。001～999，三位數顯示。

export const MIN_NO = 1
export const MAX_NO = 999

/** 畫面顯示用：1～99 顯示兩碼（01、58），100 以上顯示三碼 */
export function showNo(n: number): string {
  return n < 100 ? String(n).padStart(2, '0') : String(n)
}

export function pad3(n: number): string {
  return String(n).padStart(3, '0')
}

export function validNo(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= MIN_NO && n <= MAX_NO
}

const DIGIT = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'] as const

/** 讀音片段的鍵（錄音包也用同一組鍵） */
export type ClipKey =
  | 'intro' | 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
  | 'ten' | 'hundred' | 'hao' | 'outro'

export const CLIP_LABEL: Record<ClipKey, string> = {
  intro: '開場語音', d0: '零', d1: '一', d2: '二', d3: '三', d4: '四', d5: '五', d6: '六', d7: '七', d8: '八', d9: '九',
  ten: '十', hundred: '百', hao: '號', outro: '結尾語音',
}
export const CLIP_KEYS = Object.keys(CLIP_LABEL) as ClipKey[]

/** 數字本身的讀音片段（不含「號」）：58 → 五十八、105 → 一百零五、110 → 一百一十、10 → 十 */
export function numberClips(n: number): ClipKey[] {
  if (!validNo(n)) throw new RangeError(`號碼超出範圍：${n}`)
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), o = n % 10
  const d = (x: number) => `d${x}` as ClipKey
  const out: ClipKey[] = []
  if (h > 0) {
    out.push(d(h), 'hundred')
    if (t === 0) {
      if (o > 0) out.push('d0', d(o))
    } else {
      out.push(d(t), 'ten')
      if (o > 0) out.push(d(o))
    }
    return out
  }
  if (t > 0) {
    if (t > 1) out.push(d(t))
    out.push('ten')
    if (o > 0) out.push(d(o))
    return out
  }
  return [d(o)]
}

const CLIP_CHAR: Partial<Record<ClipKey, string>> = { ten: '十', hundred: '百', hao: '號' }
for (let i = 0; i < 10; i++) CLIP_CHAR[`d${i}` as ClipKey] = DIGIT[i]

/** 58 → 五十八 */
export function toChinese(n: number): string {
  return numberClips(n).map((k) => CLIP_CHAR[k]).join('')
}

/** 播報用的完整片段：開場＋數字＋號＋結尾 */
export function announceClips(n: number, opt: { intro?: boolean; outro?: boolean } = {}): ClipKey[] {
  return [...(opt.intro === false ? [] : ['intro' as const]), ...numberClips(n), 'hao', ...(opt.outro === false ? [] : ['outro' as const])]
}

export const DEFAULT_TEMPLATE = '叮咚！{number}號，您的餐點已經完成，可以過來取餐囉！'

/** 套用文字模板：{number} 換成中文數字，{no} 換成三位數 */
export function speechText(template: string, n: number): string {
  const t = template.trim() || DEFAULT_TEMPLATE
  const s = t.replaceAll('{number}', toChinese(n)).replaceAll('{no}', pad3(n))
  return s.includes(toChinese(n)) || s.includes(pad3(n)) ? s : `${toChinese(n)}號，${s}`
}

/** 數字鍵盤輸入：最多 3 位，回傳新的字串 */
export function keypad(cur: string, key: string): string {
  if (key === 'clear') return ''
  if (key === 'back') return cur.slice(0, -1)
  if (!/^\d$/.test(key)) return cur
  const next = (cur + key).replace(/^0+(?=\d)/, '')
  return next.length > 3 ? cur : next
}
