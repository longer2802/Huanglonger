import type { Lang } from '../lib/types'
import { GUIDE_LANGS } from '../lib/types'
import { getJSON, qs } from './http'
import { pageURL, spaced, type Wiki } from './attractions'
import { toTaiwan } from './opencc'

/**
 * GuideContentService：把維基百科文章整理成適合聆聽的導覽。
 * 只做「擷取式」整理：清理、分句、挑段落；不改寫、不補充任何文章裡沒有的內容。
 */
export type GuideLength = 'quick' | 'standard' | 'deep'
export const LENGTHS: { key: GuideLength; label: string; seconds: number }[] = [
  { key: 'quick', label: '快速認識', seconds: 30 },
  { key: 'standard', label: '標準導覽', seconds: 120 },
  { key: 'deep', label: '深度導覽', seconds: 300 },
]

export type SectionKind = 'intro' | 'history' | 'feature' | 'people' | 'culture' | 'trivia' | 'detail'
export const SECTION_LABEL: Record<SectionKind, string> = {
  intro: '你現在所在的位置',
  history: '歷史背景與由來',
  feature: '建築與自然特色',
  people: '歷史人物',
  culture: '文化意義',
  trivia: '有來源的小故事',
  detail: '值得觀察的細節',
}

export interface Segment {
  kind: SectionKind
  heading: string
  text: string
  chars: number
}

export interface Guide {
  title: string
  lang: Lang
  wiki: Wiki
  url: string
  segments: Segment[]
  estSeconds: number
  fullChars: number
  source: string
  license: string
  licenseUrl: string
  modification: string
  retrievedAt: number
  converted?: boolean
}

export interface Article {
  title: string
  wiki: Wiki
  extract: string // explaintext + exsectionformat=wiki
  url: string
  retrievedAt: number
}

const SKIP = /參考|参考|外部|參見|参见|關連|関連|注釋|注释|註釋|脚注|腳注|出典|文獻|文献|延伸閱讀|交通|アクセス|ギャラリー|圖集|图集|画像|References|External links|See also|Notes|Bibliography|Further reading|Gallery|Sources|Citations|Footnotes|Access|Transport|각주|참고 문헌|참고문헌|외부 링크|같이 보기|교통/i
const KIND_RULES: [RegExp, SectionKind][] = [
  [/역사|연혁|유래|歷史|历史|歴史|沿革|由來|由来|起源|創建|创建|History|Origins?|Background|Etymology|名稱|名称|名稱由來/i, 'history'],
  [/건축|구조|특징|지리|建築|建筑|構造|构造|設計|设计|特色|特徵|特征|地形|地質|地质|自然|景觀|景观|伽藍|境内|Architecture|Design|Structure|Features|Geography|Geology|Layout|Description/i, 'feature'],
  [/人物|創建者|開山|Founder|People|Notable/i, 'people'],
  [/문화|종교|의의|文化|宗教|信仰|祭|意義|意义|象徵|象征|影響|影响|Culture|Religio|Significance|Legacy|Symbol|Festival/i, 'culture'],
  [/逸話|軼事|轶事|傳說|传说|伝説|故事|Trivia|Anecdote|Legend|In popular culture|大眾文化|大众文化/i, 'trivia'],
  [/文化財|文物|收藏|所藏|展示|Collection|Exhibit|Monuments|Buildings|主要|境内/i, 'detail'],
]

const CPS: Record<Lang, number> = { 'zh-TW': 4.6, 'ja-JP': 6.5, 'en-US': 14, 'ko-KR': 7 } // 每秒字元（語速 1.0）

export function estimateSeconds(chars: number, lang: Lang, rate = 1): number {
  return Math.round(chars / (CPS[lang] * rate))
}

/** 清理單段文字：移除註腳、多餘括號內容（讀音、外文）、不適合朗讀的符號 */
export function cleanText(s: string, wiki: Wiki): string {
  let t = s
    .replace(/<[^>]+>/g, '')
    .replace(/\[\s*(?:\d+|[a-z]|註\s*\d+|注\s*\d+|note \d+|citation needed|需要[^\]]*|要出典[^\]]*)\s*\]/gi, '')
    .replace(/\^/g, '')
    .replace(/[\u200b\u200e\u200f]/g, '')
  // 空括號、只有外文讀音的括號
  t = t.replace(/[（(]\s*[;；,，、]?\s*[)）]/g, '')
  if (!spaced(wiki)) t = t.replace(/[（(][^（）()]{0,80}?(?:[:：]|拼音|羅馬字|ローマ字|英語|英文|英:|英：|Pinyin|IPA)[^（）()]*[)）]/g, '')
  else t = t.replace(/\s*\((?:[^()]*?(?:pronounced|listen|IPA|\/)[^()]*?)\)/gi, '')
  return t
    .replace(/[*#•▪◆◇■□►]/g, ' ')
    .replace(/\s*\n\s*/g, spaced(wiki) ? ' ' : '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/** 分句（不切斷句子；處理中文、日文、英文的句尾） */
export function splitSentences(s: string, wiki: Wiki): string[] {
  if (!s) return []
  if (spaced(wiki)) {
    const out: string[] = []
    const re = /[^.!?]+(?:[.!?]+["')\]]*|$)/g
    let buf = ''
    for (const m of s.match(re) ?? []) {
      buf += m
      // 避免在縮寫（St. / Mt. / U.S. / c.）或小數處切斷
      if (/\b(?:St|Mt|Mr|Mrs|Dr|Jr|Sr|vs|c|ca|No|U\.S|e\.g|i\.e)\.$/i.test(buf.trim()) || /\d\.$/.test(buf.trim())) continue
      if (buf.trim()) out.push(buf.trim())
      buf = ''
    }
    if (buf.trim()) out.push(buf.trim())
    return out
  }
  return (s.match(/[^。！？!?]+[。！？!?」』）)]*|[^。！？!?]+$/g) ?? []).map((x) => x.trim()).filter(Boolean)
}

interface RawSection {
  heading: string
  level: number
  text: string
}
export function parseSections(extract: string): RawSection[] {
  const out: RawSection[] = [{ heading: '', level: 1, text: '' }]
  for (const line of extract.split('\n')) {
    const m = /^(={2,6})\s*(.+?)\s*\1\s*$/.exec(line)
    if (m) out.push({ heading: m[2], level: m[1].length, text: '' })
    else out[out.length - 1].text += line + '\n'
  }
  // 子章節繼承上層是否略過
  let skipLevel = 0
  return out.filter((s) => {
    if (skipLevel && s.level > skipLevel) return false
    skipLevel = 0
    if (SKIP.test(s.heading)) {
      skipLevel = s.level
      return false
    }
    return s.text.trim().length > 0
  })
}

export function sectionKind(heading: string, parent?: SectionKind): SectionKind {
  if (!heading) return 'intro'
  for (const [re, k] of KIND_RULES) if (re.test(heading)) return k
  return parent ?? 'detail'
}

const norm = (s: string) => s.replace(/[\s\p{P}]/gu, '').toLowerCase()

/**
 * 依長度挑選句子：先放導言，再依「歷史→特色→人物→文化→小故事→細節」各取一部分，
 * 字數到了就停；不會從句子中間截斷。資料不足時導覽就短一點。
 */
export function buildGuide(a: Article, lang: Lang, length: GuideLength, place?: { distance?: number; where?: string }): Guide {
  const target = LENGTHS.find((l) => l.key === length)!.seconds
  const budget = target * CPS[lang]
  const sections = parseSections(a.extract)
  const pool: Record<SectionKind, { heading: string; sentences: string[] }[]> = { intro: [], history: [], feature: [], people: [], culture: [], trivia: [], detail: [] }
  let parent: SectionKind | undefined
  for (const s of sections) {
    const kind = sectionKind(s.heading, s.level > 2 ? parent : undefined)
    if (s.level <= 2) parent = kind
    const sentences = splitSentences(cleanText(s.text, a.wiki), a.wiki).filter((x) => x.length >= (a.wiki === 'en' ? 25 : a.wiki === 'ko' ? 12 : 8) && !/^(?:參見|参见|See also|画像|File:|Category:)/.test(x))
    if (sentences.length) pool[kind].push({ heading: s.heading, sentences })
  }
  const seen = new Set<string>()
  const segments: Segment[] = []
  let used = 0
  const take = (kind: SectionKind, share: number) => {
    const limit = budget * share
    let got = 0
    const parts: string[] = []
    let heading = ''
    for (const sec of pool[kind]) {
      for (const sent of sec.sentences) {
        const k = norm(sent)
        if (seen.has(k)) continue
        if (got + sent.length > limit && got > 0) break
        if (used + sent.length > budget * 1.1 && used > 0) break
        seen.add(k)
        parts.push(sent)
        got += sent.length
        used += sent.length
        heading ||= sec.heading
      }
      if (got >= limit) break
    }
    if (parts.length) segments.push({ kind, heading: heading || SECTION_LABEL[kind], text: parts.join(spaced(a.wiki) ? ' ' : ''), chars: got })
  }
  const shares: [SectionKind, number][] =
    length === 'quick'
      ? [['intro', 1]]
      : length === 'standard'
        ? [['intro', 0.4], ['history', 0.25], ['feature', 0.2], ['culture', 0.1], ['trivia', 0.05]]
        : [['intro', 0.22], ['history', 0.22], ['feature', 0.18], ['people', 0.08], ['culture', 0.12], ['trivia', 0.08], ['detail', 0.1]]
  for (const [k, s] of shares) take(k, s)
  // 還有預算：再從各段補（依原順序）
  if (length !== 'quick' && used < budget * 0.8) for (const [k] of shares) take(k, (budget - used) / budget)
  // 開場「你現在所在的位置」：只用真實資料（景點名稱、距離、地區）
  const where = place?.where ? (lang === 'en-US' ? ` in ${place.where}` : lang === 'ja-JP' ? `（${place.where}）` : `，位於${place.where}`) : ''
  const near = place?.distance !== undefined ? (lang === 'en-US' ? ` You are about ${Math.round(place.distance)} meters away.` : lang === 'ja-JP' ? `現在地から約${Math.round(place.distance)}メートルです。` : `距離你大約 ${Math.round(place.distance)} 公尺。`) : ''
  const opening = lang === 'en-US' ? `This is ${a.title}${where}.${near}` : lang === 'ja-JP' ? `ここは${a.title}${where}です。${near}` : `這裡是${a.title}${where}。${near}`
  if (segments[0]?.kind === 'intro') segments[0] = { ...segments[0], text: `${opening}${lang === 'en-US' ? ' ' : ''}${segments[0].text}` }
  const total = segments.reduce((n, s) => n + s.text.length, 0)
  return {
    title: a.title,
    lang,
    wiki: a.wiki,
    url: a.url,
    segments,
    estSeconds: estimateSeconds(total, lang),
    fullChars: a.extract.length,
    source: `Wikipedia（${a.wiki}.wikipedia.org）`,
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hant',
    modification: '由 TravelFlag 擷取原文段落、移除註腳與讀音標註並分段；未改寫內容。',
    retrievedAt: a.retrievedAt,
  }
}

/** 取得指定語言的文章（找不到時回傳 null，不會用別的語言冒充） */
export async function fetchArticle(wiki: Wiki, title: string, signal?: AbortSignal): Promise<Article | null> {
  const url = `https://${wiki}.wikipedia.org/w/api.php?${qs({
    action: 'query', format: 'json', formatversion: 2, origin: '*', prop: 'extracts', explaintext: 1, exsectionformat: 'wiki', redirects: 1, titles: title,
    ...(wiki === 'zh' ? { variant: 'zh-tw' } : {}),
  })}`
  const r = await getJSON<{ query?: { pages?: { title: string; missing?: boolean; extract?: string }[] } }>(url, { signal, cacheMs: 14 * 86400000 })
  const p = r.query?.pages?.[0]
  if (!p || p.missing || !p.extract?.trim()) return null
  let extract = p.extract
  let t = p.title
  if (wiki === 'zh') {
    extract = await toTaiwan(extract)
    t = await toTaiwan(t)
  }
  return { title: t, wiki, extract, url: pageURL(wiki, p.title), retrievedAt: Date.now() }
}

export const wikiOf = (lang: Lang): Wiki => GUIDE_LANGS.find((l) => l.code === lang)!.wiki
