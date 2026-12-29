/**
 * Wikidata 精簡中繼（Vercel Function，免費方案內）：
 * 景點搜尋需要 Wikidata 的座標、類型、國家等少數欄位，但 wbgetentities 只能整筆下載，
 * 知名景點一筆就有數百 KB～1MB 以上（大量屬性與參考資料），手機 4G 上搜尋要等很久。
 * 這裡由伺服器下載完整資料，只回傳 App 用得到的欄位（通常只剩幾 KB），並用 Vercel CDN 快取。
 *
 * 只接受 Q 開頭的 Wikidata 編號（最多 50 個）與固定的欄位種類；只轉送公開資料。
 */
const UA = 'TravelFlag/0.1 (https://travelflag.vercel.app; https://github.com/longer2802/Huanglonger) entity-relay'
/** App 用到的屬性：座標、類型、文化資產、國家、行政區、圖片、國家代碼 */
export const KEEP_CLAIMS = ['P625', 'P31', 'P1435', 'P17', 'P131', 'P18', 'P297'] as const
const KEEP_SITES = ['zhwiki', 'enwiki', 'jawiki', 'kowiki']
const PROPS = ['claims', 'sitelinks', 'labels', 'descriptions']
const LANGS = 'zh-tw|zh-hant|zh|en|ja|ko'

type Raw = {
  id?: string
  missing?: string
  labels?: Record<string, { value: string }>
  descriptions?: Record<string, { value: string }>
  sitelinks?: Record<string, { title: string }>
  claims?: Record<string, { mainsnak?: { datavalue?: { value: unknown } }; rank?: string }[]>
}

export function validIds(s: string | null): string[] | null {
  if (!s) return null
  const ids = [...new Set(s.split('|'))]
  if (!ids.length || ids.length > 50 || !ids.every((x) => /^Q\d{1,10}$/.test(x))) return null
  return ids.sort()
}

/** 只留 App 需要的欄位；sitelinks 只留四個語言的標題，另附總數 n（用來估計知名度） */
export function slim(e: Raw) {
  const out: Record<string, unknown> = { id: e.id }
  if (e.labels) out.labels = e.labels
  if (e.descriptions) out.descriptions = e.descriptions
  if (e.sitelinks) {
    out.n = Object.keys(e.sitelinks).length
    out.sitelinks = Object.fromEntries(Object.entries(e.sitelinks).filter(([k]) => KEEP_SITES.includes(k)).map(([k, v]) => [k, { title: v.title }]))
  }
  if (e.claims) {
    const c: Record<string, unknown[]> = {}
    for (const p of KEEP_CLAIMS) {
      const list = (e.claims[p] ?? []).filter((x) => x.rank !== 'deprecated')
      // 偏好（preferred）的值排前面；每個屬性最多 8 筆
      list.sort((a, b) => (b.rank === 'preferred' ? 1 : 0) - (a.rank === 'preferred' ? 1 : 0))
      if (list.length) c[p] = list.slice(0, 8).map((x) => ({ mainsnak: { datavalue: x.mainsnak?.datavalue } }))
    }
    out.claims = c
  }
  return out
}

const reply = (status: number, body: unknown, cacheS: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${Math.min(cacheS, 86400)}, s-maxage=${cacheS}, stale-while-revalidate=86400`,
      'x-content-type-options': 'nosniff',
    },
  })

export async function GET(request: Request): Promise<Response> {
  const u = new URL(request.url)
  const ids = validIds(u.searchParams.get('ids'))
  if (!ids) return reply(400, { error: 'invalid ids' }, 86400)
  const props = (u.searchParams.get('props') ?? PROPS.join('|')).split('|')
  if (!props.length || !props.every((p) => PROPS.includes(p))) return reply(400, { error: 'invalid props' }, 86400)

  const src = `https://www.wikidata.org/w/api.php?${new URLSearchParams({ action: 'wbgetentities', format: 'json', ids: ids.join('|'), props: props.join('|'), languages: LANGS })}`
  let res: Response
  try {
    res = await fetch(src, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip' }, signal: AbortSignal.timeout(15000) })
  } catch {
    return reply(504, { error: 'upstream timeout' }, 10)
  }
  if (!res.ok) return reply(502, { error: `upstream ${res.status}` }, res.status === 429 ? 10 : 60)
  let data: { entities?: Record<string, Raw> }
  try {
    data = await res.json()
  } catch {
    return reply(502, { error: 'bad upstream json' }, 60)
  }
  const entities: Record<string, unknown> = {}
  for (const [k, e] of Object.entries(data.entities ?? {})) if (!('missing' in e) && /^Q\d+$/.test(k)) entities[k] = slim(e)
  return reply(200, { entities }, 7 * 86400)
}
