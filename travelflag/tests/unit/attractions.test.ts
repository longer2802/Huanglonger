import { afterEach, describe, expect, it, vi } from 'vitest'
import { classify, nearby, score } from '../../src/services/attractions'

describe('景點分類', () => {
  it('依 Wikidata P31 分類', () => {
    expect(classify(['Q44539'], [], '').kinds).toContain('temple')
    expect(classify(['Q23413'], [], '').kinds).toContain('castle')
    expect(classify(['Q33506'], [], '').kinds).toContain('museum')
  })
  it('世界遺產（P1435=Q9259）', () => {
    expect(classify(['Q44539'], ['Q9259'], '').kinds[0]).toBe('heritage')
  })
  it('沒有 P31 時用名稱關鍵字', () => {
    expect(classify([], [], '赤崁樓 古蹟').kinds).toContain('historic')
    expect(classify([], [], 'Tokyo Tower').kinds).toContain('landmark')
    expect(classify([], [], '淺草寺').kinds).toContain('temple')
  })
  it('排除人物、車站、學校', () => {
    expect(classify(['Q5'], [], '某人').excluded).toBe(true)
    expect(classify(['Q55488'], [], '台北車站').excluded).toBe(true)
    expect(classify([], [], '某某國民小學 school').excluded).toBe(true)
  })
  it('排序：知名、近、類型分數高者優先', () => {
    const far = score({ kinds: ['heritage'], sitelinkCount: 80, distance: 900, hasDesc: true, hasThumb: true, titles: 3 }, 1000)
    const near = score({ kinds: ['other'], sitelinkCount: 1, distance: 10, hasDesc: false, hasThumb: false, titles: 1 }, 1000)
    expect(far).toBeGreaterThan(near)
  })
})

/**
 * 以下為「測試用假資料」（test fixture），格式依照 Wikipedia / Wikidata API 的回應結構，
 * 只用來驗證合併、過濾與排序邏輯，不會出現在 App 中。
 */
const geo = (pages: unknown[]) => ({ query: { pages } })
const FIXTURE: Record<string, unknown> = {
  zh: geo([
    { pageid: 1, title: '測試寺', coordinates: [{ lat: 25.0001, lon: 121.0001 }], pageprops: { wikibase_item: 'Q100' }, description: '測試用寺廟' },
    { pageid: 2, title: '測試車站', coordinates: [{ lat: 25.0002, lon: 121.0 }], pageprops: { wikibase_item: 'Q200' } },
  ]),
  en: geo([{ pageid: 11, title: 'Test Temple', coordinates: [{ lat: 25.0001, lon: 121.0001 }], pageprops: { wikibase_item: 'Q100' } }]),
  ja: geo([]),
  wd: {
    entities: {
      Q100: { id: 'Q100', sitelinks: { zhwiki: { title: '測試寺' }, enwiki: { title: 'Test Temple' } }, claims: { P31: [{ mainsnak: { datavalue: { value: { id: 'Q44539' } } } }], P17: [{ mainsnak: { datavalue: { value: { id: 'Q865' } } } }] } },
      Q200: { id: 'Q200', sitelinks: { zhwiki: { title: '測試車站' } }, claims: { P31: [{ mainsnak: { datavalue: { value: { id: 'Q55488' } } } }] } },
    },
  },
}

describe('nearby()（使用測試假資料模擬 API 回應）', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('依 QID 合併多語條目、排除車站、座標降精度', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(u)
      const host = new URL(u).host
      const key = host.startsWith('www.wikidata') ? 'wd' : host.split('.')[0]
      return new Response(JSON.stringify(FIXTURE[key]), { status: 200 })
    })
    const r = await nearby(25.0000123, 121.0000456, 500, 'zh')
    expect(r.items).toHaveLength(1)
    expect(r.items[0].id).toBe('Q100')
    expect(r.items[0].title).toBe('測試寺')
    expect(r.items[0].titles).toEqual({ zh: '測試寺', en: 'Test Temple' })
    expect(r.items[0].kinds).toContain('temple')
    expect(r.items[0].countryQid).toBe('Q865')
    // 送出的座標只到小數點後 3 位
    expect(urls.find((u) => u.includes('ggscoord'))).toContain('ggscoord=25%7C121')
  })
})

import { commonsThumb } from '../../src/services/attractions'
import { fileFromThumb, plain } from '../../src/services/photos'
import { GET, validFile } from '../../api/photo'
describe('景點照片', () => {
  it('只接受 Wikimedia Commons 圖片（不轉用維基百科本地的非自由圖片）', () => {
    expect(commonsThumb('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/330px-X.jpg')).toBe('/api/photo?file=X.jpg&w=330')
    expect(commonsThumb('https://upload.wikimedia.org/wikipedia/zh/a/ab/Logo.png')).toBeUndefined()
  })
  it('從縮圖網址取出 Commons 檔名', () => {
    expect(fileFromThumb('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Taipei_101%2C_2023.jpg/330px-Taipei_101%2C_2023.jpg')).toBe('Taipei_101,_2023.jpg')
    expect(fileFromThumb('https://upload.wikimedia.org/wikipedia/commons/a/ab/X.png')).toBe('X.png')
  })
  it('作者欄位去掉 HTML', () => {
    expect(plain('<a href="//x">王小明</a>&nbsp;(talk)')).toBe('王小明 (talk)')
  })
})

import { parseQuery, searchByName } from '../../src/services/attractions'
describe('名稱搜尋（測試假資料）', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('去掉開頭的國家名稱', () => {
    expect(parseQuery('日本清水寺')).toEqual({ text: '清水寺', countryQid: 'Q17' })
    expect(parseQuery('台北101')).toEqual({ text: '台北101' })
    expect(parseQuery('日本')).toEqual({ text: '日本' })
  })
  it('「日本清水寺」：名稱相符、在日本、知名度高的排第一；簡體標題轉正體', async () => {
    const C = (lat: number, lon: number) => [{ mainsnak: { datavalue: { value: { latitude: lat, longitude: lon, globe: 'http://www.wikidata.org/entity/Q2' } } } }]
    const P = (id: string) => [{ mainsnak: { datavalue: { value: { id } } } }]
    const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`w${i}wiki`, { title: 'x' }]))
    const ents: Record<string, unknown> = {
      Q9001: { id: 'Q9001', labels: { 'zh-tw': { value: '清水寺' } }, sitelinks: { ...many, zhwiki: { title: '清水寺' } }, claims: { P31: P('Q44539'), P17: P('Q17'), P625: C(34.99, 135.78), P18: [{ mainsnak: { datavalue: { value: 'Kiyomizu.jpg' } } }] } },
      Q9002: { id: 'Q9002', labels: { zh: { value: '清水寺' } }, sitelinks: { zhwiki: { title: '清水寺 (台灣)' } }, claims: { P31: P('Q44539'), P17: P('Q865'), P625: C(25.0, 121.5) } },
      Q9003: { id: 'Q9003', labels: { zh: { value: '产宁坂' } }, sitelinks: { zhwiki: { title: '产宁坂' } }, claims: { P17: P('Q17'), P625: C(34.99, 135.78) } },
    }
    vi.stubGlobal('fetch', async (u: string) => {
      const url = new URL(u)
      let body: unknown = { query: { pages: [] } }
      if (url.searchParams.get('action') === 'wbsearchentities') body = { search: url.searchParams.get('language') === 'zh' ? [{ id: 'Q9002' }, { id: 'Q9001' }] : [{ id: 'Q9001' }] }
      else if (url.searchParams.get('action') === 'wbgetentities') body = { entities: Object.fromEntries(url.searchParams.get('ids')!.split('|').filter((i) => ents[i]).map((i) => [i, ents[i]])) }
      else if (url.searchParams.get('generator') === 'search') body = { query: { pages: [{ pageid: 3, title: '产宁坂', index: 1, coordinates: [{ lat: 34.99, lon: 135.78 }], pageprops: { wikibase_item: 'Q9003' } }] } }
      return new Response(JSON.stringify(body), { status: 200 })
    })
    const r = await searchByName('日本清水寺', 'zh')
    expect(r[0].id).toBe('Q9001')
    expect(r[0].title).toBe('清水寺')
    expect(r[0].lat).toBeCloseTo(34.99)
    expect(r[0].thumbnail).toBe('/api/photo?file=Kiyomizu.jpg&w=330')
    expect(r.map((a) => a.title)).toContain('產寧坂')
  })
  it('Wikimedia 縮圖改成標準寬度', async () => {
    const { commonsThumb } = await import('../../src/services/attractions')
    expect(commonsThumb('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/400px-X.jpg')).toBe('/api/photo?file=X.jpg&w=330')
    expect(fileFromThumb('/api/photo?file=Taipei_101%2C_2023.jpg&w=330')).toBe('Taipei_101,_2023.jpg')
  })
})

import { formatAddress, osmKind } from '../../src/services/osm'
describe('OpenStreetMap 地址與類型', () => {
  it('台灣、日本地址用東亞順序；其他國家用西式順序', () => {
    expect(formatAddress({ country_code: 'tw', postcode: '110', state: undefined, city: '臺北市', suburb: '信義區', road: '信義路五段', house_number: '7號' }).label).toBe('110臺北市信義區信義路五段7號')
    expect(formatAddress({ house_number: '174', road: '仁愛街', city_district: '九明村', town: '九如鄉', county: '屏東縣', postcode: '904', country: '臺灣', country_code: 'tw' })).toMatchObject({ label: '904屏東縣九如鄉九明村仁愛街174號', city: '屏東縣', countryCode: 'TW' })
    expect(formatAddress({ road: 'Tokiwa Bridge', suburb: '東山区', city: '京都市', province: '京都府', postcode: '605-0862', country: '日本', country_code: 'jp' }).label).toBe('605-0862京都府京都市東山区Tokiwa Bridge')
    expect(formatAddress({ country_code: 'fr', road: 'Avenue Anatole France', house_number: '5', city: 'Paris', postcode: '75007', country: 'France' }).label).toBe('5 Avenue Anatole France, Paris, 75007, France')
  })
  it('OSM 類別對應景點類型，飯店與道路不算景點', () => {
    expect(osmKind('tourism', 'museum')).toBe('museum')
    expect(osmKind('natural', 'peak')).toBe('mountain')
    expect(osmKind('amenity', 'place_of_worship')).toBe('temple')
    expect(osmKind('tourism', 'hotel')).toBeNull()
    expect(osmKind('highway', 'residential')).toBeNull()
  })
})

import { photoCandidates } from '../../src/components/AttractionPhoto'
describe('景點照片網址（不需 API）', () => {
  it('有 Wikidata 主要照片或 Commons 縮圖時，直接產生可載入的網址', () => {
    const r = photoCandidates({ image: 'Chihkan Tower.jpg', thumbnail: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Chihkan_Tower.jpg/330px-Chihkan_Tower.jpg' })
    expect(r.file).toBe('Chihkan Tower.jpg')
    expect(r.urls[0]).toBe('/api/photo?file=Chihkan_Tower.jpg&w=960')
    expect(photoCandidates({ thumbnail: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Chihkan_Tower.jpg/330px-Chihkan_Tower.jpg' }).urls[0]).toBe('/api/photo?file=Chihkan_Tower.jpg&w=960')
    expect(photoCandidates({}).urls).toHaveLength(0)
  })
})

describe('照片中繼 /api/photo（伺服器端，測試假資料）', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('只接受 Commons 圖片檔名與標準寬度', async () => {
    expect(validFile('Chihkan_Tower.jpg')).toBe(true)
    expect(validFile('../etc/passwd')).toBe(false)
    expect(validFile('x.html')).toBe(false)
    expect((await GET(new Request('https://t/api/photo?file=a.jpg&w=800'))).status).toBe(400)
  })
  it('以 App 名稱的 User-Agent 向 Wikimedia 取圖，回傳圖片並設定 CDN 快取', async () => {
    let seen: { url: string; ua: string | null } | undefined
    vi.stubGlobal('fetch', async (u: string, init: RequestInit) => {
      seen = { url: u, ua: new Headers(init.headers).get('User-Agent') }
      const r = new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/jpeg' } })
      Object.defineProperty(r, 'url', { value: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/A.jpg/960px-A.jpg' })
      return r
    })
    const res = await GET(new Request('https://t/api/photo?file=A%20B.jpg&w=960'))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/jpeg')
    expect(res.headers.get('cache-control')).toContain('s-maxage=2592000')
    expect(seen!.url).toContain('Special:Redirect/file/A_B.jpg&width=960')
    expect(seen!.ua).toMatch(/^TravelFlag\/0\.1 \(https:\/\/travelflag\.vercel\.app/)
  })
  it('Wikimedia 回 429 或非圖片時不轉送內容', async () => {
    vi.stubGlobal('fetch', async () => Object.defineProperty(new Response('busy', { status: 429 }), 'url', { value: 'https://upload.wikimedia.org/x' }))
    expect((await GET(new Request('https://t/api/photo?file=A.jpg&w=330'))).status).toBe(502)
    vi.stubGlobal('fetch', async () => Object.defineProperty(new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }), 'url', { value: 'https://upload.wikimedia.org/x' }))
    expect((await GET(new Request('https://t/api/photo?file=A.jpg&w=330'))).status).toBe(502)
  })
})

import { GET as entitiesGET, slim, validIds } from '../../api/entities'
describe('Wikidata 精簡中繼 /api/entities（測試假資料）', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('只接受 Q 編號（最多 50 個）與固定欄位', async () => {
    expect(validIds('Q1|Q2|Q1')).toEqual(['Q1', 'Q2'])
    expect(validIds('Q1|P31')).toBeNull()
    expect(validIds(Array.from({ length: 51 }, (_, i) => `Q${i + 1}`).join('|'))).toBeNull()
    expect((await entitiesGET(new Request('https://t/api/entities?ids=Q1&props=aliases'))).status).toBe(400)
  })
  it('只留 App 用到的屬性與四個語言的 sitelinks，另附 sitelinks 總數', () => {
    const big = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`w${i}wiki`, { title: 'x', badges: [] }]))
    const s = slim({
      id: 'Q243',
      labels: { zh: { value: '艾菲爾鐵塔' } },
      sitelinks: { ...big, zhwiki: { title: '艾菲爾鐵塔' }, enwiki: { title: 'Eiffel Tower' } },
      claims: {
        P625: [{ mainsnak: { datavalue: { value: { latitude: 48.85, longitude: 2.29 } } }, rank: 'normal' }],
        P31: [{ mainsnak: { datavalue: { value: { id: 'Q1' } } }, rank: 'deprecated' }, { mainsnak: { datavalue: { value: { id: 'Q2' } } }, rank: 'normal' }, { mainsnak: { datavalue: { value: { id: 'Q3' } } }, rank: 'preferred' }],
        P2048: [{ mainsnak: { datavalue: { value: '330 m' } } }],
      },
    }) as { n: number; sitelinks: Record<string, unknown>; claims: Record<string, { mainsnak: { datavalue: { value: { id?: string } } } }[]> }
    expect(s.n).toBe(122)
    expect(Object.keys(s.sitelinks).sort()).toEqual(['enwiki', 'zhwiki'])
    expect(Object.keys(s.claims).sort()).toEqual(['P31', 'P625'])
    expect(s.claims.P31.map((c) => c.mainsnak.datavalue.value.id)).toEqual(['Q3', 'Q2'])
  })
  it('伺服器以 App 名稱向 Wikidata 取資料並設定 CDN 快取；上游失敗回 502', async () => {
    let seen = ''
    vi.stubGlobal('fetch', async (u: string, init: RequestInit) => {
      seen = `${u} ${new Headers(init.headers).get('User-Agent')}`
      return new Response(JSON.stringify({ entities: { Q1: { id: 'Q1', labels: {}, claims: { P17: [{ mainsnak: { datavalue: { value: { id: 'Q17' } } } }], P9999: [] } }, Q2: { id: 'Q2', missing: '' } } }), { status: 200 })
    })
    const res = await entitiesGET(new Request('https://t/api/entities?ids=Q2|Q1&props=claims|labels'))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toContain('s-maxage=604800')
    const j = (await res.json()) as { entities: Record<string, { claims: Record<string, unknown> }> }
    expect(Object.keys(j.entities)).toEqual(['Q1'])
    expect(Object.keys(j.entities.Q1.claims)).toEqual(['P17'])
    expect(seen).toContain('ids=Q1%7CQ2')
    expect(seen).toMatch(/TravelFlag\/0\.1 \(https:\/\/travelflag\.vercel\.app/)
    vi.stubGlobal('fetch', async () => new Response('busy', { status: 429 }))
    expect((await entitiesGET(new Request('https://t/api/entities?ids=Q1'))).status).toBe(502)
  })
  it('App 端：優先走中繼；中繼不能用時改直接向 Wikidata 取', async () => {
    const { entities, _setEntityRelay } = await import('../../src/services/attractions')
    const hits: string[] = []
    vi.stubGlobal('fetch', async (u: string) => {
      hits.push(u.startsWith('/api/') ? 'relay' : 'wikidata')
      if (u.startsWith('/api/')) return new Response(JSON.stringify({ entities: { Q77001: { id: 'Q77001', n: 9 } } }), { status: 200 })
      return new Response(JSON.stringify({ entities: { Q77002: { id: 'Q77002' } } }), { status: 200 })
    })
    _setEntityRelay(true)
    expect(Object.keys(await entities(['Q77001']))).toEqual(['Q77001'])
    vi.stubGlobal('fetch', async (u: string) => {
      hits.push(u.startsWith('/api/') ? 'relay' : 'wikidata')
      if (u.startsWith('/api/')) return new Response('<!doctype html>', { status: 200 })
      return new Response(JSON.stringify({ entities: { Q77002: { id: 'Q77002' } } }), { status: 200 })
    })
    expect(Object.keys(await entities(['Q77002']))).toEqual(['Q77002'])
    await entities(['Q77003']) // 已確認沒有中繼：直接向 Wikidata 取，不再試中繼
    expect(hits).toEqual(['relay', 'relay', 'wikidata', 'wikidata'])
    _setEntityRelay(false)
  })
})
