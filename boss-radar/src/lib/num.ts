// 中文口語金額轉換（規則式，無外部服務）

export const DIGIT: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 壹: 1, 二: 2, 貳: 2, 兩: 2, 三: 3, 參: 3, 四: 4, 肆: 4,
  五: 5, 伍: 5, 六: 6, 陸: 6, 七: 7, 柒: 7, 八: 8, 捌: 8, 九: 9, 玖: 9,
}
export const UNIT: Record<string, number> = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000 }

/**
 * 中文／混合數字轉數值。
 * 支援：三千五=3500、一萬兩千=12000、兩萬三=23000、一千零五十=1050、2萬2=22000、1.8萬、5k
 */
export function chineseToNumber(s: string): number | null {
  let total = 0
  let section = 0
  let num = -1 // -1 = 尚未出現數字
  let numIsSingle = false
  let lastUnit = 0
  let sawZero = false
  let any = false
  const chars = [...s]
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]
    if (/[0-9.]/.test(ch)) {
      let j = i
      while (j < chars.length && /[0-9.]/.test(chars[j])) j++
      const run = chars.slice(i, j).join('')
      const v = parseFloat(run)
      if (!Number.isFinite(v)) return null
      num = v
      numIsSingle = /^[1-9]$/.test(run)
      if (/^0+$/.test(run)) {
        sawZero = true
        num = -1
      }
      i = j - 1
      any = true
    } else if (ch in DIGIT) {
      const d = DIGIT[ch]
      if (d === 0) {
        sawZero = true
        num = -1
        continue
      }
      if (num >= 0) {
        num = num * 10 + d
        numIsSingle = false
      } else {
        num = d
        numIsSingle = true
      }
      any = true
    } else if (ch in UNIT || ch === 'k' || ch === 'K') {
      const u = ch in UNIT ? UNIT[ch] : 1000
      section += (num < 0 ? 1 : num) * u
      num = -1
      lastUnit = u
      sawZero = false
      any = true
    } else if (ch === '萬') {
      section += num < 0 ? 0 : num
      total += (section || 1) * 10000
      section = 0
      num = -1
      lastUnit = 10000
      sawZero = false
      any = true
    } else return null
  }
  if (!any) return null
  if (num >= 0) {
    // 結尾單一數字的口語省略：一萬八 → 8×1000；四千五 → 5×100
    if (!sawZero && lastUnit >= 10 && numIsSingle) section += num * (lastUnit / 10)
    else section += num
  }
  return Math.round(total + section)
}

/** 全形轉半形、千分位、金額符號 */
export function normalizeText(s: string): string {
  return s
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．](?=\d)/g, '.')
    .replace(/(\d)[,，](?=\d{3}(?!\d))/g, '$1')
    .replace(/NT\$|\$|＄/gi, ' ')
}
