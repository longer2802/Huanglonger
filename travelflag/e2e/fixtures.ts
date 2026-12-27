import type { Page } from '@playwright/test'

/**
 * 測試用假資料（test fixture）：只在自動化測試中攔截 Wikipedia／Wikidata API。
 * 格式依照真實 API 回應結構；名稱刻意標示「（測試）」，不會出現在正式 App。
 */
export const SPOT = { lat: 25.033611, lon: 121.565 }
const page = (id: number, title: string, lat: number, lon: number, qid: string, description: string) => ({ pageid: id, title, coordinates: [{ lat, lon }], pageprops: { wikibase_item: qid }, description })

export async function mockWiki(p: Page, opts: { geoEmpty?: boolean; fail?: number } = {}) {
  await p.route(/https:\/\/(zh|en|ja)\.wikipedia\.org\/w\/api\.php.*/, async (route) => {
    const u = new URL(route.request().url())
    const lang = u.host.split('.')[0]
    if (opts.fail) return route.fulfill({ status: opts.fail, headers: { 'Retry-After': '0', 'access-control-allow-origin': '*' }, body: '' })
    let body: unknown = { query: { pages: [] } }
    if (u.searchParams.get('generator') === 'geosearch' && !opts.geoEmpty) {
      body = lang === 'zh' ? { query: { pages: [page(1, '測試塔（測試）', SPOT.lat, SPOT.lon, 'Q9990001', '測試用摩天大樓'), page(2, '測試寺（測試）', SPOT.lat + 0.003, SPOT.lon, 'Q9990002', '測試用寺廟')] } } : lang === 'en' ? { query: { pages: [page(11, 'Test Tower (fixture)', SPOT.lat, SPOT.lon, 'Q9990001', 'fixture tower')] } } : { query: { pages: [] } }
    } else if (u.searchParams.get('generator') === 'search') {
      body = lang === 'zh' ? { query: { pages: [{ ...page(3, '搜尋景點（測試）', 22.9975, 120.2025, 'Q9990003', '測試用古蹟'), index: 1 }] } } : { query: { pages: [] } }
    } else if (u.searchParams.get('prop') === 'extracts') {
      const t = u.searchParams.get('titles')
      body = { query: { pages: [lang === 'ja' ? { title: t, missing: true } : { title: t, extract: lang === 'en' ? 'Test Tower is a fixture building used in automated tests. It has many floors.\n== History ==\nIt was described in the fixture.' : `${t}是一座測試用建築。這段文字只用在自動化測試。\n== 歷史 ==\n這是測試用的歷史段落。\n== 參考資料 ==\n測試書目。` }] } }
    }
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
  })
  await p.route(/https:\/\/www\.wikidata\.org\/w\/api\.php.*/, async (route) => {
    const sp = new URL(route.request().url()).searchParams
    if (sp.get('action') === 'wbsearchentities') {
      const hit = /搜尋景點/.test(sp.get('search') ?? '') ? [{ id: 'Q9990003' }] : []
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ search: hit }) })
    }
    const ids = (sp.get('ids') ?? '').split('|')
    const P = (id: string) => [{ mainsnak: { datavalue: { value: { id } } } }]
    const S = (v: string) => [{ mainsnak: { datavalue: { value: v } } }]
    const all: Record<string, unknown> = {
      Q9990001: { id: 'Q9990001', sitelinks: { zhwiki: { title: '測試塔（測試）' }, enwiki: { title: 'Test Tower (fixture)' } }, labels: { 'zh-tw': { value: '測試塔（測試）' } }, claims: { P31: P('Q11303'), P17: P('Q9990100'), P131: P('Q9990101'), P18: S('Test tower fixture.jpg') } },
      Q9990002: { id: 'Q9990002', sitelinks: { zhwiki: { title: '測試寺（測試）' } }, claims: { P31: P('Q44539'), P17: P('Q9990100'), P131: P('Q9990101') } },
      Q9990003: { id: 'Q9990003', sitelinks: { zhwiki: { title: '搜尋景點（測試）' } }, claims: { P31: P('Q839954'), P17: P('Q9990100'), P131: P('Q9990102') } },
      Q9990100: { id: 'Q9990100', labels: { 'zh-tw': { value: '臺灣' } }, claims: { P297: S('TW') } },
      Q9990101: { id: 'Q9990101', labels: { 'zh-tw': { value: '臺北市' } }, claims: {} },
      Q9990102: { id: 'Q9990102', labels: { 'zh-tw': { value: '臺南市' } }, claims: {} },
    }
    const entities = Object.fromEntries(ids.filter((i) => all[i]).map((i) => [i, all[i]]))
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ entities }) })
  })
  // Wikimedia Commons：照片資訊與圖片檔（測試用 1x1 PNG）
  await p.route(/https:\/\/commons\.wikimedia\.org\/w\/api\.php.*/, (route) => {
    const t = new URL(route.request().url()).searchParams.get('titles') ?? ''
    const ok = t === 'File:Test tower fixture.jpg'
    const body = ok
      ? { query: { pages: [{ title: t, imageinfo: [{ mime: 'image/jpeg', thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Test_tower_fixture.jpg/960px-Test_tower_fixture.jpg', thumbwidth: 960, thumbheight: 640, descriptionurl: 'https://commons.wikimedia.org/wiki/File:Test_tower_fixture.jpg', extmetadata: { Artist: { value: '<a href="//x">測試攝影師</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' } } }] }] } }
      : { query: { pages: [{ title: t, missing: true }] } }
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
  })
  await p.route(/(https:\/\/(upload\.wikimedia\.org\/|commons\.wikimedia\.org\/wiki\/Special:FilePath\/)|\/api\/photo\?).*/, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }),
  )
  // OpenStreetMap Nominatim：地址反查與搜尋（測試資料）
  await p.route(/https:\/\/nominatim\.openstreetmap\.org\/.*/, (route) => {
    const u = new URL(route.request().url())
    const body = u.pathname.startsWith('/reverse')
      ? { display_name: '測試地址', address: { country: '臺灣', country_code: 'tw', city: '臺北市', road: '測試路', house_number: '1號', postcode: '110' } }
      : /小眾/.test(u.searchParams.get('q') ?? '')
        ? [{ osm_type: 'node', osm_id: 42, lat: '23.5', lon: '121.4', name: '小眾瀑布（測試）', display_name: '小眾瀑布（測試）, 花蓮縣, 臺灣', category: 'natural', type: 'waterfall', address: { country: '臺灣', country_code: 'tw', county: '花蓮縣' } }]
        : []
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
  })
}
