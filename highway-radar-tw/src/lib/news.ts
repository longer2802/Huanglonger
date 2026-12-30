/** 最新消息：高乘載管制、匝道管制（封閉／儀控）與封閉施工。資料來自高公局 RSS 與 TDX 公路局消息，只整理、不改寫內容 */
export type NewsTag = 'hov' | 'ramp' | 'closure'
export interface NewsItem {
  id: string
  source: '高速公路局' | '公路局'
  title: string
  /** 與管制有關的重點句子（官方原文節錄） */
  summary: string
  tags: NewsTag[]
  /** 發布日期（毫秒） */
  at: number
  /** 施工／管制結束日（毫秒，有寫才有） */
  until?: number
  url?: string
}

export const TAG_LABEL: Record<NewsTag, string> = { hov: '高乘載', ramp: '匝道管制', closure: '封閉施工' }

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', middot: '·', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', times: '×' }
export function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
        return Number.isFinite(n) ? String.fromCodePoint(n) : m
      }
      return ENT[e.toLowerCase()] ?? m
    })
}
/** 去掉 HTML 標籤，換行與空白收成單一空格 */
export function plain(s: string) {
  // 高公局 RSS 有時重複編碼（&amp;hellip;），解到不再變化為止
  for (let i = 0; i < 3; i++) {
    const d = decode(s)
    if (d === s) break
    s = d
  }
  return s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t\u3000\r\n]+/g, ' ').trim()
}

export interface RssItem {
  title: string
  link: string
  description: string
  pubDate: string
}
export function parseRss(xml: string, limit = 400): RssItem[] {
  const out: RssItem[] = []
  const re = /<item>([\s\S]*?)<\/item>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml)) && out.length < limit) {
    const it = m[1]
    const g = (k: string) => it.match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`))?.[1] ?? ''
    out.push({ title: plain(g('title')), link: decode(g('link')).trim(), description: plain(g('description')), pubDate: g('pubDate').trim() })
  }
  return out
}

/** 只接受高公局官網的連結 */
export function safeLink(u: string): string | undefined {
  try {
    const x = new URL(u)
    if (x.protocol === 'https:' && /^(www\.)?freeway\.gov\.tw$/i.test(x.hostname)) return `https://www.freeway.gov.tw${x.pathname}${x.search}`
  } catch {}
  return undefined
}

export function tagsOf(text: string): NewsTag[] {
  const t: NewsTag[] = []
  if (/高乘載/.test(text)) t.push('hov')
  // 「封閉…匝道」「匝道…封閉」或儀控才算匝道管制；「封閉主線，建議改下某某匝道」只是改道建議
  const near = [...text.matchAll(/封閉([^，。；,]{0,14})匝道/g)].some((m) => !/建議|改|提前|由/.test(m[1]))
  if (near || /匝道[^，。；,]{0,8}(?:封閉|管制)|儀控/.test(text)) t.push('ramp')
  if (/封閉/.test(text) && !t.includes('ramp')) t.push('closure')
  return t
}

/** 從長新聞稿節錄管制重點：「相關疏導措施包括：…」或含關鍵字的句子 */
export function excerpt(text: string, max = 220): string {
  const m = text.match(/(?:相關)?疏導措施(?:包括|如下)?[：:]\s*([\s\S]*?)(?:[(（](?:如|詳)附圖|。\s|$)/)
  if (m && m[1].length > 10) return clip(m[1].trim(), max)
  const sentences = text.split(/(?<=[。；])/)
  const hit = sentences.filter((s) => /高乘載|匝道|封閉|儀控/.test(s))
  return clip((hit.length ? hit.slice(0, 2).join('') : text).trim(), max)
}
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

const dayEnd = (y: number, m: number, d: number) => Date.parse(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T23:59:59+08:00`)
/**
 * 結束日（當天 23:59，台灣時間）：
 * 「施工日期：2027/01/04(一)～2027/01/08(五)」取後面的日期；
 * 民國年「115年12月23日…至116年01月10日」取文中最晚的日期。
 */
export function endDate(text: string): number | undefined {
  const m = text.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})\D{0,6}[～~至－-]\s*(\d{4})\/(\d{1,2})\/(\d{1,2})/)
  if (m) return dayEnd(+m[4], +m[5], +m[6])
  let max: number | undefined
  for (const r of text.matchAll(/(1\d{2})年(\d{1,2})月(\d{1,2})日/g)) {
    const t = dayEnd(+r[1] + 1911, +r[2], +r[3])
    if (Number.isFinite(t) && (max === undefined || t > max)) max = t
  }
  return max
}

const KEY = /高乘載|匝道|儀控|封閉/
const DAY = 86400_000

/** 高公局「最新消息」RSS：只留最近 14 天、與管制有關的消息 */
export function fromFreewayNews(items: RssItem[], now: number): NewsItem[] {
  const out: NewsItem[] = []
  for (const it of items) {
    const at = Date.parse(it.pubDate)
    if (!Number.isFinite(at) || now - at > 14 * DAY) continue
    // 連假交通疏導新聞稿是當天的措施，三天前的不再列出
    if (/疏導新聞稿/.test(it.title) && now - at > 3 * DAY) continue
    const text = `${it.title} ${it.description}`
    if (!KEY.test(text)) continue
    const summary = excerpt(it.description)
    const tags = tagsOf(`${it.title} ${summary}`)
    if (!tags.length) continue
    out.push({ id: `fw-${it.link.match(/p=(\d+)/)?.[1] ?? it.title}`, source: '高速公路局', title: it.title, summary, tags, at, url: safeLink(it.link) })
  }
  return out
}

/** 高公局「道路施工封閉」RSS：已結束的不列 */
export function fromFreewayClosures(items: RssItem[], now: number): NewsItem[] {
  const out: NewsItem[] = []
  for (const it of items) {
    const at = Date.parse(it.pubDate)
    const until = endDate(it.description) ?? endDate(it.title)
    if (until !== undefined && until < now) continue
    const title = it.title.replace(/-封閉時間\[.*$/, '').replace(/。車道封閉數：/, '・')
    // 這份 RSS 有固定欄位「車道封閉數」：寫「匝道封閉」才算匝道管制，其餘是主線封閉
    const tags: NewsTag[] = /車道封閉數：\s*匝道/.test(it.description) ? ['ramp'] : ['closure']
    out.push({ id: `fwc-${it.link.match(/RID=(\d+)/i)?.[1] ?? it.title}`, source: '高速公路局', title, summary: clip(it.description, 220), tags, at: Number.isFinite(at) ? at : now, until, url: safeLink(it.link) })
  }
  return out
}

/** TDX 公路局（省道、快速公路）消息：只留高乘載與匝道管制 */
export function fromHighwayNews(rows: { NewsID?: string; Title?: string; Description?: string; PublishTime?: string }[], now: number): NewsItem[] {
  const out: NewsItem[] = []
  for (const r of rows) {
    const title = plain(r.Title ?? '')
    const desc = plain(r.Description ?? '')
    // 省道只列快速公路（台61～台88）的封閉；一般省道只列高乘載與匝道管制
    const expressway = /台(6[1-8]|7[2-8]|8[2-8])線/.test(title)
    const tags = tagsOf(`${title} ${desc}`).filter((t) => t !== 'closure' || expressway)
    if (!tags.length) continue
    const until = endDate(desc)
    if (until !== undefined && until < now) continue
    const at = Date.parse(r.PublishTime ?? '')
    out.push({ id: `thb-${r.NewsID ?? title}`, source: '公路局', title: clip(title, 80), summary: clip(desc || title, 260), tags, at: Number.isFinite(at) ? at : now, until })
  }
  return out
}

export function mergeNews(lists: NewsItem[][]): NewsItem[] {
  const seen = new Set<string>()
  // 連假交通疏導新聞稿一天發好幾次，同一個連假只留最新一則
  return lists
    .flat()
    .sort((a, b) => b.at - a.at)
    .filter((x) => {
      const k = /疏導新聞稿/.test(x.title) ? x.title.replace(/交通疏導新聞稿.*$/, '') : x.title
      return seen.has(k) ? false : (seen.add(k), true)
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 80)
}
