import { coarse, distance } from '../lib/geo'
import type { Attraction, AttractionKind } from '../lib/types'
import { getJSON, qs } from './http'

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
  mountain: 16, lake: 12, coast: 12, park: 12, nature: 12, district: 10, other: 0,
}
/** 大型景點允許比較大的抵達範圍（公尺） */
const KIND_RADIUS: Partial<Record<AttractionKind, number>> = { park: 500, castle: 400, heritage: 400, mountain: 1500, lake: 800, coast: 600, nature: 800, district: 300, temple: 250, shrine: 250 }

export const KIND_LABEL: Record<AttractionKind, string> = {
  heritage: '世界文化遺產', historic: '歷史古蹟', temple: '寺廟', shrine: '神社', church: '教堂', castle: '城堡', museum: '博物館', gallery: '美術館',
  building: '知名建築', park: '公園', mountain: '山岳', lake: '湖泊', coast: '海岸', landmark: '地標', nature: '自然景觀', district: '特色街區', other: '其他',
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

export async function entities(ids: string[], signal?: AbortSignal, props = 'claims|sitelinks|labels|descriptions'): Promise<Record<string, Entity>> {
  const out: Record<string, Entity> = {}
  const uniq = [...new Set(ids)].filter((x) => /^Q\d+$/.test(x)).sort()
  for (let i = 0; i < uniq.length; i += 50) {
    const url = `https://www.wikidata.org/w/api.php?${qs({ action: 'wbgetentities', format: 'json', origin: '*', ids: uniq.slice(i, i + 50).join('|'), props, languages: 'zh-tw|zh-hant|zh|en|ja|ko' })}`
    const r = await getJSON<{ entities?: Record<string, Entity> }>(url, { signal, cacheMs: 7 * DAY })
    Object.assign(out, r.entities ?? {})
  }
  return out
}

/** 只使用 Wikimedia Commons 的自由授權圖片（維基百科本地上傳的圖片可能是非自由的合理使用圖片，不轉用） */
export const commonsThumb = (u?: string) => (u && u.startsWith('https://upload.wikimedia.org/wikipedia/commons/') ? u : undefined)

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
    const sitelinkCount = e?.sitelinks ? Object.keys(e.sitelinks).length : m.pages.length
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

// ── 景點名稱搜尋（手動備援） ──
export async function searchByName(q: string, w: Wiki = 'zh', signal?: AbortSignal): Promise<Attraction[]> {
  const url = `${wikiURL(w)}?${qs({
    action: 'query', format: 'json', formatversion: 2, origin: '*', generator: 'search', gsrsearch: q, gsrlimit: 10,
    prop: 'coordinates|pageprops|description|pageimages', ppprop: 'wikibase_item', piprop: 'thumbnail', pithumbsize: 330, colimit: 10,
    ...(w === 'zh' ? { variant: 'zh-tw' } : {}),
  })}`
  const r = await getJSON<{ query?: { pages?: (GeoPage & { index?: number })[] } }>(url, { signal, cacheMs: DAY })
  const pages = (r.query?.pages ?? []).filter((p) => p.coordinates?.length).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
  const ents = await entities(pages.flatMap((p) => (p.pageprops?.wikibase_item ? [p.pageprops.wikibase_item] : [])), signal).catch(() => ({}) as Record<string, Entity>)
  return pages.map((p) => {
    const qid = p.pageprops?.wikibase_item
    const e = qid ? ents[qid] : undefined
    const titles: Attraction['titles'] = {}
    for (const x of WIKIS) {
      const t = e?.sitelinks?.[`${x}wiki`]?.title ?? (x === w ? p.title : undefined)
      if (t) titles[x] = t
    }
    const { kinds } = classify(claimIds(e, 'P31'), claimIds(e, 'P1435'), `${p.title} ${p.description ?? ''}`)
    const c = p.coordinates![0]
    return {
      id: qid ?? `wiki:${w}:${p.pageid}`,
      qid,
      title: p.title,
      titles,
      lat: c.lat,
      lon: c.lon,
      kinds: kinds.length ? kinds : ['landmark'],
      sitelinkCount: e?.sitelinks ? Object.keys(e.sitelinks).length : 1,
      description: p.description,
      countryQid: claimIds(e, 'P17')[0],
      adminQid: claimIds(e, 'P131')[0],
      thumbnail: commonsThumb(p.thumbnail?.source),
      image: claimStr(e, 'P18'),
      score: 0,
      source: { lang: w, pageid: p.pageid, url: pageURL(w, p.title) },
    }
  })
}
