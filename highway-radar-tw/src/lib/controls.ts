/**
 * 交通管制（會影響能不能走）：
 * - 高公局「道路施工封閉」RSS：固定格式的匝道封閉、主線全線封閉、車道封閉，含日期與每日時段
 * - 高公局連假「交通疏導新聞稿」：「12-21時封閉國1虎尾、埔鹽系統北向入口；13-18時國5蘇澳…之北向入口高乘載管制」
 * 這裡只做解析（純函式，可測試）；對應到路網在 server/controls.ts。
 */
import type { RssItem } from './news'

export type Dir = 'N' | 'S' | 'E' | 'W'
export type ControlKind = 'ramp' | 'mainline' | 'lanes' | 'hov'
export interface Control {
  id: string
  /** ramp＝匝道封閉、mainline＝主線全線封閉、lanes＝部分車道封閉（仍可通行）、hov＝高乘載管制（未滿 3 人不能進） */
  kind: ControlKind
  road: string
  dir: Dir
  /** 交流道名稱；主線封閉為 [起, 迄] */
  junctions: string[]
  /** 匝道／高乘載：影響入口、出口或兩者 */
  io: ('entry' | 'exit')[]
  /** 管制時段（毫秒，[開始, 結束]） */
  windows: [number, number][]
  /** 給人看的一句話 */
  text: string
  source: '高公局施工封閉' | '高公局疏導措施'
  url?: string
}

export const DIR_LABEL: Record<Dir, string> = { N: '北向', S: '南向', E: '東向', W: '西向' }
const DIRS: Record<string, Dir> = { 北: 'N', 南: 'S', 東: 'E', 西: 'W' }
const NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }

/** 國道一號 → 國道1號、國道三甲 → 國道3甲號、國5 → 國道5號 */
export function roadName(s: string): string | undefined {
  const m = s.match(/^國(?:道)?([一二三四五六七八九十\d]+)(甲)?號?$/)
  if (!m) return undefined
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : m[1] === '十' ? 10 : m[1].startsWith('十') ? 10 + NUM[m[1][1]] : NUM[m[1]]
  return n ? `國道${n}${m[2] ?? ''}號` : undefined
}

/** 交流道名稱正規化：臺→台；「埔鹽系統」→「埔鹽系統交流道」、「虎尾」→「虎尾交流道」 */
export function junctionName(s: string): string {
  const t = s.trim().replace(/臺/g, '台')
  if (/(交流道|轉接道|端|服務區)$/.test(t)) return t
  return t + '交流道'
}

/** 台北時間 → 毫秒 */
const tpe = (y: number, mo: number, d: number, h: number, mi = 0) => Date.parse(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:00+08:00`)
const DAY = 86400_000

/** 每日時段展開成多個區間（跨午夜的時段結束在隔天）；只保留 now 前 1 天到後 15 天 */
export function dailyWindows(y0: number, m0: number, d0: number, y1: number, m1: number, d1: number, from: [number, number], to: [number, number], continuous: boolean, now: number): [number, number][] {
  const start = tpe(y0, m0, d0, ...from)
  const lastDay = tpe(y1, m1, d1, 0)
  if (!Number.isFinite(start) || !Number.isFinite(lastDay)) return []
  const overnight = to[0] * 60 + to[1] <= from[0] * 60 + from[1]
  if (continuous) {
    const end = lastDay + (to[0] * 60 + to[1]) * 60_000 + (overnight && lastDay === tpe(y0, m0, d0, 0) ? DAY : 0)
    return end > now - DAY ? [[start, end]] : []
  }
  const out: [number, number][] = []
  for (let day = tpe(y0, m0, d0, 0); day <= lastDay; day += DAY) {
    const s = day + (from[0] * 60 + from[1]) * 60_000
    const e = day + (to[0] * 60 + to[1]) * 60_000 + (overnight ? DAY : 0)
    if (e < now - DAY || s > now + 15 * DAY) continue
    out.push([s, e])
  }
  return out
}

/** 說明欄有寫「北入」「南出」「入口」「出口」就只影響那一側，沒寫就兩側都算 */
function ioOf(text: string, dir: Dir): ('entry' | 'exit')[] {
  const d = Object.keys(DIRS).find((k) => DIRS[k] === dir)!
  const entry = new RegExp(`${d}入|入口|${d}行入`).test(text)
  const exit = new RegExp(`${d}出|出口`).test(text)
  return entry === exit ? ['entry', 'exit'] : entry ? ['entry'] : ['exit']
}

const TITLE = /^國道(.+?)(北|南|東|西)向(交流道|主線)：(.+?)。車道封閉數：(.+?)-封閉時間\[(\d{4})\/(\d{1,2})\/(\d{1,2})\(.\)[～~](\d{4})\/(\d{1,2})\/(\d{1,2})\(.\)(每日|連續)(\d{1,2}):(\d{2})[~～](\d{1,2}):(\d{2})\]/

/** 高公局「道路施工封閉」RSS */
export function fromClosureRss(items: RssItem[], now: number): Control[] {
  const out: Control[] = []
  for (const it of items) {
    const m = it.title.replace(/臺/g, '台').match(TITLE)
    if (!m) continue
    const road = roadName(`國道${m[1]}`)
    if (!road) continue
    const dir = DIRS[m[2]]
    const where = m[4].replace(/。$/, '')
    const lanes = m[5]
    const kind: ControlKind = m[3] === '交流道' ? (lanes.includes('匝道') ? 'ramp' : 'lanes') : /全線|全部/.test(lanes) ? 'mainline' : 'lanes'
    const range = where.match(/^從(.+?)到(.+)$/)
    const junctions = (range ? [range[1], range[2]] : where.split(/[、及]/)).map(junctionName)
    const windows = dailyWindows(+m[6], +m[7], +m[8], +m[9], +m[10], +m[11], [+m[13], +m[14]], [+m[15], +m[16]], m[12] === '連續', now)
    if (!windows.length || windows.every((w) => w[1] < now)) continue
    const note = it.description.match(/說明：\s*([^<]*?)(?:\s*工程名稱|$)/)?.[1]?.trim() ?? ''
    const io = kind === 'ramp' ? ioOf(note, dir) : []
    const what = kind === 'ramp' ? `${io.length === 2 ? '匝道' : io[0] === 'entry' ? '入口匝道' : '出口匝道'}封閉` : kind === 'mainline' ? '主線全線封閉' : lanes
    out.push({
      id: `c-${it.link.match(/RID=(\d+)/i)?.[1] ?? it.title}`,
      kind,
      road,
      dir,
      junctions,
      io,
      windows,
      text: `${road.replace(/^國道(.+)號$/, '國$1')}${DIR_LABEL[dir]} ${range ? `${junctions[0].replace(/交流道$/, '')}－${junctions[1].replace(/交流道$/, '')}` : junctions.join('、')} ${what}（${m[12] === '連續' ? '連續' : '每日'} ${m[13]}:${m[14]}～${m[15]}:${m[16]}）`,
      source: '高公局施工封閉',
      url: it.link,
    })
  }
  return out
}

/** 新聞稿標題的發布時間：「…新聞稿115年12月27日8時」→ 台北時間 */
export function pressDate(title: string): { y: number; m: number; d: number } | undefined {
  const r = title.match(/(1\d{2})年(\d{1,2})月(\d{1,2})日\d{1,2}時/)
  return r ? { y: +r[1] + 1911, m: +r[2], d: +r[3] } : undefined
}

const CLAUSE = /^\s*(\d{1,2})-(\d{1,2})時(封閉)?(國\d+甲?)(.+?)之?(北|南|東|西)向(入口|出口)(高乘載管制)?\s*$/

/** 連假交通疏導新聞稿：「今日／明日相關疏導措施包括：…」裡的封閉入口與高乘載管制 */
export function fromPressRelease(it: RssItem, now: number): Control[] {
  const pd = pressDate(it.title)
  if (!pd) return []
  const base = tpe(pd.y, pd.m, pd.d, 0)
  if (now - base > 3 * DAY) return []
  const out: Control[] = []
  for (const m of it.description.matchAll(/(今日|明日)(?:國道)?相關疏導措施包括[：:]\s*([\s\S]*?)(?:…|\.\.\.|等[(（。]|\(如|（如|$)/g)) {
    const day = base + (m[1] === '明日' ? DAY : 0)
    for (const clause of m[2].split(/[；;]/)) {
      const c = clause.match(CLAUSE)
      if (!c) continue
      const hov = Boolean(c[8])
      if (!hov && !c[3]) continue
      const road = roadName(c[4])
      if (!road) continue
      const dir = DIRS[c[6]]
      const junctions = c[5].split(/[、及與]/).filter(Boolean).map(junctionName)
      const window: [number, number] = [day + +c[1] * 3600_000, day + +c[2] * 3600_000]
      if (window[1] < now) continue
      const io: ('entry' | 'exit')[] = [c[7] === '入口' ? 'entry' : 'exit']
      out.push({
        id: `p-${hov ? 'hov' : 'ramp'}-${road}-${dir}-${junctions.join('')}-${window[0]}`,
        kind: hov ? 'hov' : 'ramp',
        road,
        dir,
        junctions,
        io,
        windows: [window],
        text: `${c[1]}-${c[2]}時 ${c[4]} ${junctions.map((j) => j.replace(/交流道$/, '')).join('、')} ${DIR_LABEL[dir]}${c[7]}${hov ? '高乘載管制（未滿 3 人不能進）' : '封閉'}`,
        source: '高公局疏導措施',
        url: it.link,
      })
    }
  }
  return out
}

/** 同一項措施在多則新聞稿重複出現，只留一則 */
export function mergeControls(lists: Control[][]): Control[] {
  const seen = new Map<string, Control>()
  for (const c of lists.flat()) if (!seen.has(c.id)) seen.set(c.id, c)
  return [...seen.values()]
}

export const activeAt = (c: Control, t: number) => c.windows.some(([s, e]) => t >= s && t < e)
export const overlaps = (c: Control, a: number, b: number) => c.windows.some(([s, e]) => s < b && e > a)
/** 會擋住路的管制（車道封閉仍可通行；高乘載看車上人數） */
export const blocks = (c: Control, hov: boolean) => c.kind === 'ramp' || c.kind === 'mainline' || (c.kind === 'hov' && !hov)
