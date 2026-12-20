// 一句話快速記帳解析器（規則式，無外部服務）

const DIGIT: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 壹: 1, 二: 2, 貳: 2, 兩: 2, 三: 3, 參: 3, 四: 4, 肆: 4,
  五: 5, 伍: 5, 六: 6, 陸: 6, 七: 7, 柒: 7, 八: 8, 捌: 8, 九: 9, 玖: 9,
}
const UNIT: Record<string, number> = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000 }

/** 中文／混合數字轉數值；支援「一萬八」=18000、「四千五」=4500、「2萬2」=22000、「1.8萬」、「兩萬零五百」 */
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
      if (/^0+$/.test(run)) { sawZero = true; num = -1 }
      i = j - 1
      any = true
    } else if (ch in DIGIT) {
      const d = DIGIT[ch]
      if (d === 0) { sawZero = true; num = -1; continue }
      if (num >= 0) { num = num * 10 + d; numIsSingle = false } // 一八 → 18（容錯）
      else { num = d; numIsSingle = true }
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

const NUM_TOKEN = /(?:[0-9.]|[零〇一二兩三四五六七八九十百千萬壹貳參肆伍陸柒捌玖拾佰仟]|(?<=[0-9])[kK])+/g

export interface NumHit { value: number; index: number; end: number }

/** 找出字串中所有金額（阿拉伯、中文、混合如 1.8萬、2萬2、5k） */
export function findNumbers(text: string): NumHit[] {
  const t = normalize(text)
  const hits: NumHit[] = []
  for (const m of t.matchAll(NUM_TOKEN)) {
    const raw = m[0].replace(/^\.+|\.+$/g, '')
    if (!raw) continue
    const value = chineseToNumber(raw)
    if (value !== null && Number.isFinite(value)) {
      hits.push({ value, index: m.index, end: m.index + m[0].length })
    }
  }
  return hits
}

function normalize(s: string): string {
  return s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．。](?=\d)/g, '.')
    .replace(/(\d)[,，](?=\d{3})/g, '$1')
    .replace(/\$|NT|元|塊錢?|圓/g, ' ')
}

const REV_KW = ['營業額', '營收', '賣了', '賣', '收入', '業績', '進帳', '入帳', '收了', '收']
const PUR_KW = ['進貨', '叫貨', '成本', '買料', '採購', '進料', '補貨', '買菜', '貨款']
const DATE_WORDS = /今天|今日|昨天|昨日|前天/g

export interface ParseResult {
  revenue: number | null
  purchase: number | null
  /** 'YYYY-MM-DD'；未指定則為 null（代表今天） */
  date: string | null
}

function kwPositions(t: string, kws: string[]): { index: number; end: number }[] {
  const out: { index: number; end: number }[] = []
  for (const k of kws) {
    let i = t.indexOf(k)
    while (i >= 0) {
      if (!out.some((o) => i >= o.index && i < o.end)) out.push({ index: i, end: i + k.length })
      i = t.indexOf(k, i + k.length)
    }
  }
  return out.sort((a, b) => a.index - b.index)
}

const pad = (n: number) => String(n).padStart(2, '0')
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function parseDate(t: string, today: Date): { date: string | null; strip: string } {
  let strip = t
  let date: string | null = null
  const md = t.match(/(\d{1,2})\s*[/月]\s*(\d{1,2})\s*[日號号]?/)
  if (md) {
    const m = +md[1], d = +md[2]
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      let y = today.getFullYear()
      if (m > today.getMonth() + 1) y -= 1 // 未來月份 → 去年
      date = `${y}-${pad(m)}-${pad(d)}`
      strip = strip.replace(md[0], ' ')
    }
  }
  if (!date) {
    const dn = t.match(/(\d{1,2}|[一二三四五六七八九十]{1,3})\s*[號号日](?!\d)/)
    if (dn) {
      const d = /\d/.test(dn[1]) ? +dn[1] : chineseToNumber(dn[1]) ?? 0
      if (d >= 1 && d <= 31) {
        date = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(d)}`
        strip = strip.replace(dn[0], ' ')
      }
    }
  }
  const w = t.match(/昨天|昨日|前天/)
  if (!date && w) {
    const d = new Date(today)
    d.setDate(d.getDate() - (w[0] === '前天' ? 2 : 1))
    date = ymd(d)
  }
  strip = strip.replace(DATE_WORDS, ' ')
  return { date, strip }
}

/** 解析「今天營收 18500 進貨 6200」「營收一萬八 進貨四千五」等句子 */
export function parseEntry(input: string, today: Date = new Date()): ParseResult {
  const { date, strip } = parseDate(normalize(input), today)
  const t = strip
  const nums = findNumbers(t)
  const rev = kwPositions(t, REV_KW)
  const pur = kwPositions(t, PUR_KW)
  let revenue: number | null = null
  let purchase: number | null = null
  const used = new Set<number>()
  const firstAfter = (pos: number) => {
    const i = nums.findIndex((n, k) => !used.has(k) && n.index >= pos)
    if (i < 0) return null
    used.add(i)
    return nums[i].value
  }
  // 依關鍵字出現順序，各自取其後第一個數字
  const marks = [
    ...rev.map((p) => ({ ...p, kind: 'rev' as const })),
    ...pur.map((p) => ({ ...p, kind: 'pur' as const })),
  ].sort((a, b) => a.index - b.index)
  for (const mk of marks) {
    if (mk.kind === 'rev' && revenue === null) revenue = firstAfter(mk.end)
    if (mk.kind === 'pur' && purchase === null) purchase = firstAfter(mk.end)
  }
  // 沒有關鍵字：第一個數字為營收、第二個為進貨
  const rest = nums.filter((_, k) => !used.has(k))
  if (revenue === null && rev.length === 0 && rest.length) revenue = rest.shift()!.value
  if (purchase === null && pur.length === 0 && rest.length) purchase = rest.shift()!.value
  return { revenue, purchase, date }
}
