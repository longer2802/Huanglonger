import { coarse, distance } from '../lib/geo'
import type { Attraction, AttractionKind } from '../lib/types'
import { HttpError, getJSON, qs } from './http'
import { toTaiwanShort as toTaiwan } from './opencc'
import { searchOsm } from './osm'

/**
 * AttractionService：附近真實景點（Wikipedia Geosearch＋Wikidata）。
 * 流程：各語言維基 geosearch → 取得 Wikidata QID → 依 QID 合併 → 讀 P31／P17／P131／P1435 判斷類型與國家
 * → 過濾非旅遊條目 → 依距離、類型、知名度（語言版本數）、資料完整度排序。
 */
/** 標題與導覽可用的維基語言 */
export const WIKIS = ['zh', 'en', 'ja', 'ko'] as const
export type Wiki = (typeof WIKIS)[number]
/** 附近景點 geosearch 只查這三個語言（控制 API 請求量）；韓文標題由 Wikidata sitelinks 補上 */
export const GEO_WIKIS = ['zh', 'en', 'ja'] as const satisfies readonly Wiki[]
/** 單字之間有空格的語言 */
export const spaced = (w: Wiki) => w === 'en' || w === 'ko'
const DAY = 86400000

// ── Wikidata 類別（P31）對應景點類型；查不到時再用描述關鍵字判斷 ──
const CLASS: Record<string, AttractionKind> = {
  Q9259: 'heritage',
  Q44539: 'temple', Q5393308: 'temple', Q842402: 'temple', Q1370598: 'temple', Q56242215: 'temple', Q160742: 'temple', Q32815: 'temple', Q697295: 'temple',
  Q845945: 'shrine', Q1107656: 'park',
  Q16970: 'church', Q2977: 'church', Q163687: 'church', Q120560: 'church', Q44613: 'church',
  Q23413: 'castle', Q92026: 'castle', Q16560: 'castle', Q57821: 'castle', Q1785071: 'castle', Q53536964: 'castle',
  Q33506: 'museum', Q207694: 'gallery', Q1007870: 'gallery', Q17431399: 'museum', Q2772772: 'museum',
  Q12518: 'building', Q11303: 'building', Q39715: 'landmark', Q12280: 'building', Q4989906: 'landmark', Q179700: 'landmark',
  Q570116: 'landmark', Q2319498: 'landmark', Q1440300: 'building', Q811979: 'building', Q18142: 'building', Q483453: 'landmark',
  Q22698: 'park', Q46169: 'park', Q22746: 'park', Q1144661: 'park', Q15324: 'nature', Q473972: 'nature',
  Q8502: 'mountain', Q8072: 'mountain', Q169358: 'mountain', Q1595289: 'mountain', Q54050: 'mountain',
  Q23397: 'lake', Q131681: 'lake', Q40080: 'coast', Q185113: 'coast', Q23442: 'nature', Q34038: 'nature', Q35509: 'nature', Q39594: 'nature',
  Q839954: 'historic', Q54831: 'historic', Q109607: 'historic', Q676050: 'district', Q15243209: 'historic', Q1081138: 'historic', Q358: 'historic', Q4022: 'nature',
  Q123705: 'district', Q2397583: 'district', Q37654: 'district', Q1357964: 'district', Q1497375: 'district', Q174782: 'district',
}
// 明顯不是景點：人物、公司、學校、車站、醫院、行政區…
const EXCLUDE = new Set([
  'Q5', 'Q4830453', 'Q783794', 'Q6881511', 'Q3914', 'Q3918', 'Q9842', 'Q55488', 'Q928830', 'Q55491', 'Q16917', 'Q327333', 'Q1248784', 'Q16970982',
  'Q515', 'Q1549591', 'Q3957', 'Q532', 'Q486972', 'Q15284', 'Q13226383', 'Q11707', 'Q1802963', 'Q17350442', 'Q13406463', 'Q4167836', 'Q34442',
  'Q431289', 'Q1194970', 'Q7075', 'Q2085381', 'Q163740', 'Q1344', 'Q19832486', 'Q11315', 'Q2001305', 'Q1660815', 'Q1195942',
])
const KEYWORDS: [RegExp, AttractionKind][] = [
  [/世界遺產|世界遺産|World Heritage/i, 'heritage'],
  [/神社|神宮|大社|shrine/i, 'shrine'],
  [/寺|廟|宮|temple|pagoda|塔院/i, 'temple'],
  [/教堂|大聖堂|cathedral|church|basilica|教会/i, 'church'],
  [/城堡|城跡|城$|castle|palace|宮殿|fort/i, 'castle'],
  [/美術館|art museum|gallery/i, 'gallery'],
  [/博物館|museum|紀念館|記念館/i, 'museum'],
  [/古蹟|遺跡|遺址|史跡|historic|ruins|archaeolog/i, 'historic'],
  [/公園|庭園|park|garden/i, 'park'],
  [/山$|岳|峰|mountain|volcano|mount /i, 'mountain'],
  [/湖|lake|pond|潭/i, 'lake'],
  [/海灘|海岸|岬|beach|coast|cape|bay/i, 'coast'],
  [/燈塔|灯台|lighthouse|tower|タワー|鐵塔|大樓|skyscraper|bridge|橋|statue|像|monument|紀念碑/i, 'landmark'],
  [/老街|商店街|夜市|street|district|quarter|market|村$/i, 'district'],
]
const EXCLUDE_WORDS = /車站|駅|station|學校|学校|school|university|大學|大学|公司|company|醫院|病院|hospital|線$|railway line|街道$|行政區|municipality|district of|郵便局|post office|酒店|hotel/i

const KIND_WEIGHT: Record<AttractionKind, number> = {
  heritage: 30, castle: 22, temple: 20, shrine: 20, church: 18, historic: 18, museum: 16, gallery: 15, landmark: 18, building: 12,
  mountain: 16, lake: 12, coast: 12, park: 12, nature: 12, district: 10, other: 0, home: 0,
}
/** 大型景點允許比較大的抵達範圍（公尺） */
const KIND_RADIUS: Partial<Record<AttractionKind, number>> = { park: 500, castle: 400, heritage: 400, mountain: 1500, lake: 800, coast: 600, nature: 800, district: 300, temple: 250, shrine: 250 }

export const KIND_LABEL: Record<AttractionKind, string> = {
  heritage: '世界文化遺產', historic: '歷史古蹟', temple: '寺廟', shrine: '神社', church: '教堂', castle: '城堡', museum: '博物館', gallery: '美術館',
  building: '知名建築', park: '公園', mountain: '山岳', lake: '湖泊', coast: '海岸', landmark: '地標', nature: '自然景觀', district: '特色街區', other: '其他', home: '我的家',
}

interface GeoPage {
  pageid: number
  title: string
  coordinates?: { lat: number; lon: number }[]
  pageprops?: { wikibase_item?: string }
  description?: string
  thumbnail?: { source: string }
}
export interface Entity {
  id: string
  labels?: Record<string, { value: string }>
  descriptions?: Record<string, { value: string }>
  sitelinks?: Record<string, { title: string }>
  /** 精簡中繼回傳的 sitelinks 總數（sitelinks 只留 zh/en/ja/ko） */
  n?: number
  claims?: Record<string, { mainsnak: { datavalue?: { value: unknown } } }[]>
}

const wikiURL = (w: string) => `https://${w}.wikipedia.org/w/api.php`
export const pageURL = (w: string, title: string) => `https://${w}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`

async function geosearch(w: Wiki, lat: number, lon: number, radius: number, signal?: AbortSignal): Promise<GeoPage[]> {
  const url = `${wikiURL(w)}?${qs({
    action: 'query', format: 'json', formatversion: 2, origin: '*',
    generator: 'geosearch', ggscoord: `${coarse(lat)}|${coarse(lon)}`, ggsradius: Math.min(10000, Math.max(10, Math.round(radius))), ggslimit: 50,
    prop: 'coordinates|pageprops|description|pageimages', ppprop: 'wikibase_item', piprop: 'thumbnail', pithumbsize: 330, pilimit: 50, colimit: 50,
    ...(w === 'zh' ? { variant: 'zh-tw' } : {}),
  })}`
  const r = await getJSON<{ query?: { pages?: GeoPage[] } }>(url, { signal, cacheMs: DAY })
  return r.query?.pages ?? []
}

/** 知名度：sitelinks 總數（精簡中繼會給 n） */
export const sitelinkCountOf = (e: Entity | undefined, fallback = 0) => e?.n ?? (e?.sitelinks ? Object.keys(e.sitelinks).length : fallback)

/** 精簡中繼（/api/entities）不能用時（例如本機開發）就改直接向 Wikidata 下載，這次開啟 App 期間不再嘗試 */
let relayOk = typeof location !== 'undefined' && !/^(localhost|127\.)/.test(location.hostname)
export const _setEntityRelay = (on: boolean) => (relayOk = on)

/**
 * Wikidata 實體資料。優先走本 App 的精簡中繼：知名景點完整資料常有數百 KB～1MB，
 * 中繼只回傳用得到的欄位（幾 KB），搜尋快很多；失敗時改直接下載完整資料。
 */
export async function entities(ids: string[], signal?: AbortSignal, props = 'claims|sitelinks|labels|descriptions'): Promise<Record<string, Entity>> {
  const out: Record<string, Entity> = {}
  const uniq = [...new Set(ids)].filter((x) => /^Q\d+$/.test(x)).sort()
  for (let i = 0; i < uniq.length; i += 50) {
    const chunk = uniq.slice(i, i + 50).join('|')
    let r: { entities?: Record<string, Entity> } | undefined
    if (relayOk) {
      try {
        r = await getJSON<{ entities?: Record<string, Entity> }>(`/api/entities?${qs({ ids: chunk, props })}`, { signal, cacheMs: 7 * DAY, retries: 0 })
        if (!r || typeof r !== 'object' || !('entities' in r)) throw new Error('bad relay')
      } catch (e) {
        if ((e as Error).name === 'AbortError') throw e
        r = undefined
        // 伺服器暫時錯誤只改走直連這一次；沒有中繼（回傳不是 JSON、404）就整段期間停用
        if (!(e instanceof HttpError && (e.status === 0 || e.status >= 500))) relayOk = false
      }
    }
    r ??= await getJSON<{ entities?: Record<string, Entity> }>(`https://www.wikidata.org/w/api.php?${qs({ action: 'wbgetentities', format: 'json', origin: '*', ids: chunk, props, languages: 'zh-tw|zh-hant|zh|en|ja|ko' })}`, { signal, cacheMs: 7 * DAY })
    Object.assign(out, r.entities ?? {})
  }
  return out
}

/** 只使用 Wikimedia Commons 的自由授權圖片（維基百科本地上傳的圖片可能是非自由的合理使用圖片，不轉用） */
/** 從 Commons 圖片網址（或本 App 的照片中繼網址）取出檔名 */
export function fileFromThumb(u?: string): string | undefined {
  if (!u) return undefined
  if (u.startsWith('/api/photo?')) return new URLSearchParams(u.slice(11)).get('file') ?? undefined
  const m = u.match(/\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/)
  return m ? decodeURIComponent(m[1]) : undefined
}
/**
 * 照片一律經過本 App 的照片中繼（/api/photo，Vercel CDN 快取）：
 * Wikimedia 常對其他網站直接嵌入的圖片回 HTTP 429，手機上會顯示不出來。
 */
export const relayPhoto = (file: string, w: 120 | 250 | 330 | 500 | 960 | 1280 = 330) => `/api/photo?file=${encodeURIComponent(file.replace(/ /g, '_'))}&w=${w}`
/** 只使用 Wikimedia Commons 的自由授權圖片（維基百科本地上傳的圖片可能是非自由的合理使用圖片，不轉用） */
export const commonsThumb = (u?: string) => {
  if (!u || !(u.startsWith('https://upload.wikimedia.org/wikipedia/commons/') || u.startsWith('/api/photo?'))) return undefined
  const f = fileFromThumb(u)
  return f ? relayPhoto(f, 330) : undefined
}

const claimIds = (e: Entity | undefined, p: string): string[] =>
  (e?.claims?.[p] ?? []).map((c) => (c.mainsnak.datavalue?.value as { id?: string } | undefined)?.id).filter((x): x is string => !!x)
export const claimStr = (e: Entity | undefined, p: string): string | undefined => {
  const v = e?.claims?.[p]?.[0]?.mainsnak.datavalue?.value
  return typeof v === 'string' ? v : undefined
}

export function label(e: Entity | undefined, prefer: Wiki = 'zh'): string | undefined {
  const l = e?.labels
  if (!l) return undefined
  const order = prefer === 'zh' ? ['zh-tw', 'zh-hant', 'zh', 'en', 'ja'] : prefer === 'ja' ? ['ja', 'en', 'zh-tw', 'zh'] : prefer === 'ko' ? ['ko', 'en', 'zh-tw', 'zh', 'ja'] : ['en', 'ja', 'zh-tw', 'zh']
  for (const k of order) if (l[k]) return l[k].value
  return undefined
}

/** 純函式：判斷類型（方便單元測試） */
export function classify(p31: string[], heritage: string[], text: string): { kinds: AttractionKind[]; excluded: boolean } {
  const kinds = new Set<AttractionKind>()
  if (heritage.includes('Q9259')) kinds.add('heritage')
  for (const q of p31) if (CLASS[q]) kinds.add(CLASS[q])
  if (!kinds.size) for (const [re, k] of KEYWORDS) if (re.test(text)) kinds.add(k)
  const excluded = (p31.length > 0 && p31.every((q) => EXCLUDE.has(q))) || (!kinds.size && EXCLUDE_WORDS.test(text))
  return { kinds: [...kinds].slice(0, 4), excluded }
}

/** 純函式：綜合排序分數 */
export function score(a: { kinds: AttractionKind[]; sitelinkCount: number; distance: number; hasDesc: boolean; hasThumb: boolean; titles: number }, radius: number): number {
  const kind = Math.max(0, ...a.kinds.map((k) => KIND_WEIGHT[k]))
  const fame = Math.log2(1 + a.sitelinkCount) * 8 // 語言版本越多越知名
  const complete = (a.hasDesc ? 4 : 0) + (a.hasThumb ? 4 : 0) + a.titles * 3
  const near = 25 * (1 - Math.min(1, a.distance / Math.max(radius, 50)))
  return Math.round(kind + fame + complete + near)
}

export interface NearbyResult {
  items: Attraction[]
  queried: { lat: number; lon: number; radius: number; at: number }
  errors: string[]
}

/** 附近景點（radius 公尺）；prefer＝標題偏好語言 */
export async function nearby(lat: number, lon: number, radius: number, prefer: Wiki = 'zh', signal?: AbortSignal): Promise<NearbyResult> {
  const searchR = Math.max(radius, 1000) // 先抓大一點的範圍，排序時再看距離
  const errors: string[] = []
  const results = await Promise.all(
    GEO_WIKIS.map((w) =>
      geosearch(w, lat, lon, searchR, signal).catch((e: Error) => {
        if (e.name === 'AbortError') throw e
        errors.push(`${w}: ${e.message}`)
        return [] as GeoPage[]
      }),
    ),
  )
  if (errors.length === GEO_WIKIS.length) throw new Error(errors[0].replace(/^\w+: /, ''))
  // 依 QID 合併；沒有 QID 的條目保留（以 wiki:lang:pageid 為 id）
  const merged = new Map<string, { qid?: string; pages: { w: Wiki; p: GeoPage }[] }>()
  results.forEach((pages, i) => {
    for (const p of pages) {
      if (!p.coordinates?.length) continue
      const qid = p.pageprops?.wikibase_item
      const key = qid ?? `wiki:${GEO_WIKIS[i]}:${p.pageid}`
      const m = merged.get(key) ?? { qid, pages: [] }
      m.pages.push({ w: GEO_WIKIS[i], p })
      merged.set(key, m)
    }
  })
  const ents = await entities([...merged.values()].flatMap((m) => (m.qid ? [m.qid] : [])), signal).catch(() => ({}) as Record<string, Entity>)
  const items: Attraction[] = []
  for (const [key, m] of merged) {
    const e = m.qid ? ents[m.qid] : undefined
    const main = m.pages.find((x) => x.w === prefer) ?? m.pages[0]
    const c = main.p.coordinates![0]
    const d = distance(lat, lon, c.lat, c.lon)
    const titles: Attraction['titles'] = {}
    for (const w of WIKIS) {
      const sl = e?.sitelinks?.[`${w}wiki`]?.title ?? m.pages.find((x) => x.w === w)?.p.title
      if (sl) titles[w] = sl
    }
    const desc = main.p.description ?? e?.descriptions?.['zh-tw']?.value ?? e?.descriptions?.en?.value
    const text = [main.p.title, desc ?? '', ...Object.values(titles)].join(' ')
    const { kinds, excluded } = classify(claimIds(e, 'P31'), claimIds(e, 'P1435'), text)
    const sitelinkCount = sitelinkCountOf(e, m.pages.length)
    if (excluded) continue
    // 沒有類型也不太知名的條目不當成景點（避免把附近所有條目都誤認）
    if (!kinds.length && sitelinkCount < 12) continue
    const finalKinds: AttractionKind[] = kinds.length ? kinds : ['landmark']
    const zhTitle = titles.zh ? titles.zh : undefined
    const prefTitle = titles[prefer] ?? label(e, prefer) ?? main.p.title
    items.push({
      id: key,
      qid: m.qid,
      title: prefer === 'zh' && zhTitle ? zhTitle : prefTitle,
      titles,
      lat: c.lat,
      lon: c.lon,
      distance: d,
      kinds: finalKinds,
      sitelinkCount,
      description: desc,
      countryQid: claimIds(e, 'P17')[0],
      adminQid: claimIds(e, 'P131')[0],
      thumbnail: commonsThumb(m.pages.find((x) => commonsThumb(x.p.thumbnail?.source))?.p.thumbnail?.source),
      image: claimStr(e, 'P18'),
      radius: Math.max(...finalKinds.map((k) => KIND_RADIUS[k] ?? 150)),
      score: score({ kinds: finalKinds, sitelinkCount, distance: d, hasDesc: !!desc, hasThumb: m.pages.some((x) => x.p.thumbnail), titles: Object.keys(titles).length }, radius),
      source: { lang: main.w, pageid: main.p.pageid, url: pageURL(main.w, main.p.title) },
    })
  }
  items.sort((a, b) => b.score - a.score)
  // 中文標題常是簡體（維基條目名稱不做繁簡轉換），轉成台灣正體
  if (prefer === 'zh') for (const it of items) it.title = await toTaiwan(it.title)
  return { items, queried: { lat, lon, radius, at: Date.now() }, errors }
}

// ── 國家與行政區（插旗時解析，結果快取 30 天） ──
export interface Place {
  countryCode?: string
  countryName?: string
  adminRegion?: string
  city?: string
  /** 往上 4 層的行政區名稱（判斷台灣縣市、日本都道府縣） */
  adminChain: string[]
}

export async function resolvePlace(a: Pick<Attraction, 'countryQid' | 'adminQid'>, signal?: AbortSignal): Promise<Place> {
  const place: Place = { adminChain: [] }
  try {
    if (a.countryQid) {
      const ce = (await entities([a.countryQid], signal, 'claims|labels'))[a.countryQid]
      place.countryCode = claimStr(ce, 'P297')
      place.countryName = label(ce, 'zh')
    }
    let q = a.adminQid
    for (let i = 0; q && i < 4; i++) {
      const e = (await entities([q], signal, 'claims|labels'))[q]
      const name = label(e, 'zh')
      if (name) place.adminChain.push(name, label(e, 'ja') ?? '', label(e, 'en') ?? '')
      if (i === 0) place.city = name
      const next = claimIds(e, 'P131')[0]
      if (!next || next === a.countryQid) break
      q = next
    }
    place.adminRegion = place.adminChain.filter(Boolean).find((n, i) => i > 0 && n !== place.city) ?? place.city
  } catch {
    /* 解析失敗不影響插旗 */
  }
  return place
}

// ── 景點名稱搜尋 ──
/** 查詢開頭常見的國家／地區名稱 → Wikidata 國家 QID（用來優先排序，例如「日本清水寺」） */
const COUNTRY_PREFIX: [RegExp, string][] = [
  [/^(日本|Japan)\s*/i, 'Q17'], [/^(台灣|臺灣|Taiwan)\s*/i, 'Q865'], [/^(韓國|南韓|Korea)\s*/i, 'Q884'], [/^(中國|大陸|China)\s*/i, 'Q148'],
  [/^(香港|Hong Kong)\s*/i, 'Q8646'], [/^(美國|USA?)\s*/i, 'Q30'], [/^(英國|UK)\s*/i, 'Q145'], [/^(法國|France)\s*/i, 'Q142'], [/^(德國|Germany)\s*/i, 'Q183'],
  [/^(義大利|意大利|Italy)\s*/i, 'Q38'], [/^(西班牙|Spain)\s*/i, 'Q29'], [/^(泰國|Thailand)\s*/i, 'Q869'], [/^(越南|Vietnam)\s*/i, 'Q881'],
  [/^(新加坡|Singapore)\s*/i, 'Q334'], [/^(馬來西亞|Malaysia)\s*/i, 'Q833'], [/^(澳洲|澳大利亞|Australia)\s*/i, 'Q408'], [/^(加拿大|Canada)\s*/i, 'Q16'],
]
export function parseQuery(q: string): { text: string; countryQid?: string } {
  const t = q.trim().replace(/\s+/g, ' ')
  for (const [re, qid] of COUNTRY_PREFIX) {
    const rest = t.replace(re, '').trim()
    if (rest !== t && rest.length >= 2) return { text: rest, countryQid: qid }
  }
  return { text: t }
}
const isLatin = (s: string) => /^[\p{Script=Latin}\d\s'’.,&()-]+$/u.test(s)

async function wikidataSearch(text: string, language: string, signal?: AbortSignal): Promise<string[]> {
  const url = `https://www.wikidata.org/w/api.php?${qs({ action: 'wbsearchentities', format: 'json', origin: '*', search: text, language, uselang: language, type: 'item', limit: 15 })}`
  const r = await getJSON<{ search?: { id: string }[] }>(url, { signal, cacheMs: DAY })
  return (r.search ?? []).map((x) => x.id)
}
async function wikiSearch(w: Wiki, text: string, signal?: AbortSignal): Promise<(GeoPage & { index?: number })[]> {
  const url = `${wikiURL(w)}?${qs({
    action: 'query', format: 'json', formatversion: 2, origin: '*', generator: 'search', gsrsearch: text, gsrlimit: 10,
    prop: 'coordinates|pageprops|description|pageimages', ppprop: 'wikibase_item', piprop: 'thumbnail', pithumbsize: 330, colimit: 10,
    ...(w === 'zh' ? { variant: 'zh-tw' } : {}),
  })}`
  const r = await getJSON<{ query?: { pages?: (GeoPage & { index?: number })[] } }>(url, { signal, cacheMs: DAY })
  return r.query?.pages ?? []
}
/** Wikidata P625 座標（只取地球上的） */
export function coordOf(e: Entity | undefined): { lat: number; lon: number } | undefined {
  const v = e?.claims?.P625?.[0]?.mainsnak.datavalue?.value as { latitude?: number; longitude?: number; globe?: string } | undefined
  if (!v || typeof v.latitude !== 'number' || typeof v.longitude !== 'number') return undefined
  if (v.globe && !v.globe.endsWith('/Q2')) return undefined
  return { lat: v.latitude, lon: v.longitude }
}
export const filePathThumb = (file: string, width: 330 | 500 | 960 = 330) => relayPhoto(file, width)

/**
 * 用名稱搜尋景點：Wikidata 名稱搜尋（多語言）＋維基百科全文搜尋，依 QID 合併，
 * 排序：名稱完全相符 → 指定國家 → 知名度（語言版本數）→ 搜尋順序。
 */
export async function searchByName(q: string, w: Wiki = 'zh', signal?: AbortSignal): Promise<Attraction[]> {
  const { text, countryQid } = parseQuery(q)
  if (!text) return []
  const langs = isLatin(text) ? ['en'] : /[\uac00-\ud7af]/.test(text) ? ['ko'] : /[\u3040-\u30ff]/.test(text) ? ['ja'] : ['zh', 'ja']
  const order = new Map<string, number>()
  const pagesByQid = new Map<string, GeoPage>()
  const loose: { w: Wiki; p: GeoPage & { index?: number } }[] = []
  const wikiFor: Wiki = langs[0] === 'en' ? 'en' : langs[0] === 'ko' ? 'ko' : langs[0] === 'ja' ? 'ja' : 'zh'
  const [wd, wp] = await Promise.all([
    Promise.all(langs.map((l) => wikidataSearch(text, l, signal).catch((e: Error) => (e.name === 'AbortError' ? Promise.reject(e) : [] as string[])))),
    wikiSearch(wikiFor, text, signal).catch((e: Error) => (e.name === 'AbortError' ? Promise.reject(e) : [] as (GeoPage & { index?: number })[])),
  ])
  wd.forEach((ids) => ids.forEach((id, i) => order.set(id, Math.min(order.get(id) ?? 99, i))))
  for (const p of wp) {
    const qid = p.pageprops?.wikibase_item
    if (qid) {
      pagesByQid.set(qid, p)
      order.set(qid, Math.min(order.get(qid) ?? 99, 3 + (p.index ?? 10)))
    } else if (p.coordinates?.length) loose.push({ w: wikiFor, p })
  }
  const ents = await entities([...order.keys()].slice(0, 30), signal).catch(() => ({}) as Record<string, Entity>)
  const norm = (s?: string) => (s ?? '').toLowerCase().replace(/[\s・·（）()]/g, '')
  const want = norm(text)
  const out: (Attraction & { _rank: number })[] = []
  for (const [qid, ord] of order) {
    const e = ents[qid]
    const page = pagesByQid.get(qid)
    const c = coordOf(e) ?? (page?.coordinates?.[0] ? { lat: page.coordinates[0].lat, lon: page.coordinates[0].lon } : undefined)
    if (!c) continue
    const titles: Attraction['titles'] = {}
    for (const x of WIKIS) {
      const t = e?.sitelinks?.[`${x}wiki`]?.title
      if (t) titles[x] = t
    }
    const labels = Object.values(e?.labels ?? {}).map((l) => l.value)
    const desc = e?.descriptions?.['zh-tw']?.value ?? e?.descriptions?.['zh-hant']?.value ?? e?.descriptions?.zh?.value ?? page?.description ?? e?.descriptions?.en?.value ?? e?.descriptions?.ja?.value
    const { kinds, excluded } = classify(claimIds(e, 'P31'), claimIds(e, 'P1435'), `${labels.join(' ')} ${desc ?? ''}`)
    const sitelinkCount = sitelinkCountOf(e, 1)
    // 人物、公司、行政區等不是景點；但很有名又有座標的仍保留（例如城市地標）
    if (excluded && sitelinkCount < 30) continue
    const exact = [...labels, ...Object.values(titles)].some((t) => norm(t).replace(/\(.*\)$/, '') === want || norm(t) === want)
    const inCountry = !!countryQid && claimIds(e, 'P17').includes(countryQid)
    const zhLabel = e?.labels?.['zh-tw']?.value ?? e?.labels?.['zh-hant']?.value ?? e?.labels?.zh?.value
    const title = (w === 'zh' ? zhLabel ?? titles.zh : titles[w] ?? label(e, w)) ?? label(e, 'zh') ?? labels[0] ?? page?.title ?? qid
    const srcWiki: Wiki = (titles[w] ? w : (WIKIS.find((x) => titles[x]) ?? w)) as Wiki
    const image = claimStr(e, 'P18')
    out.push({
      id: qid,
      qid,
      title,
      titles,
      lat: c.lat,
      lon: c.lon,
      kinds: kinds.length ? kinds : ['landmark'],
      sitelinkCount,
      description: desc,
      countryQid: claimIds(e, 'P17')[0],
      adminQid: claimIds(e, 'P131')[0],
      thumbnail: commonsThumb(page?.thumbnail?.source) ?? (image ? filePathThumb(image) : undefined),
      image,
      score: 0,
      source: { lang: srcWiki, pageid: page?.pageid ?? 0, url: titles[srcWiki] ? pageURL(srcWiki, titles[srcWiki]!) : `https://www.wikidata.org/wiki/${qid}` },
      _rank: (exact ? 1000 : 0) + (inCountry ? 500 : countryQid ? -200 : 0) + Math.min(200, sitelinkCount * 2) + (kinds.length ? 40 : 0) - ord * 6,
    })
  }
  for (const { w: lw, p } of loose) {
    const c = p.coordinates![0]
    const { kinds } = classify([], [], `${p.title} ${p.description ?? ''}`)
    out.push({ id: `wiki:${lw}:${p.pageid}`, title: p.title, titles: { [lw]: p.title }, lat: c.lat, lon: c.lon, kinds: kinds.length ? kinds : ['landmark'], sitelinkCount: 1, description: p.description, thumbnail: commonsThumb(p.thumbnail?.source), score: 0, source: { lang: lw, pageid: p.pageid, url: pageURL(lw, p.title) }, _rank: -100 - (p.index ?? 0) })
  }
  out.sort((a, b) => b._rank - a._rank)
  // 維基資料不足時，用 OpenStreetMap 補充（含地址；整個 App 每秒最多 1 次）
  if (out.length < 5) {
    const osm = await searchOsm(q, signal).catch((e: Error) => (e.name === 'AbortError' ? Promise.reject(e) : []))
    const near = (a: { lat: number; lon: number }) => out.some((b) => distance(a.lat, a.lon, b.lat, b.lon) < 150)
    const fresh = osm.filter((o) => !(o.osmWikidata && out.some((b) => b.id === o.osmWikidata)) && !near(o))
    const qids = fresh.flatMap((o) => (o.osmWikidata ? [o.osmWikidata] : []))
    const oe = qids.length ? await entities(qids, signal).catch(() => ({}) as Record<string, Entity>) : {}
    fresh.forEach((o, i) => {
      const { osmWikidata: qid, ...a } = o
      const e = qid ? oe[qid] : undefined
      const titles: Attraction['titles'] = {}
      for (const x of WIKIS) {
        const t = e?.sitelinks?.[`${x}wiki`]?.title
        if (t) titles[x] = t
      }
      const image = claimStr(e, 'P18')
      const srcWiki = WIKIS.find((x) => titles[x])
      out.push({
        ...a,
        ...(e && qid
          ? {
              id: qid,
              qid,
              titles,
              image,
              thumbnail: image ? filePathThumb(image) : undefined,
              sitelinkCount: sitelinkCountOf(e),
              countryQid: claimIds(e, 'P17')[0],
              adminQid: claimIds(e, 'P131')[0],
              source: srcWiki ? { lang: srcWiki, pageid: 0, url: pageURL(srcWiki, titles[srcWiki]!) } : a.source,
            }
          : {}),
        _rank: -300 - i,
      })
    })
  }
  return Promise.all(
    out.slice(0, 12).map(async (x) => {
      const a: Attraction & { _rank?: number } = { ...x }
      delete a._rank
      return { ...a, title: await toTaiwan(a.title), description: a.description ? await toTaiwan(a.description) : undefined }
    }),
  )
}
