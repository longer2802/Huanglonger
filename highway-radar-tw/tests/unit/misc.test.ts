import { describe, expect, it } from 'vitest'
import { googleMapsUrl, appleMapsUrl } from '@/lib/navlinks'
import { congestionOf } from '@/lib/congestion'
import { arriveLabel, dur } from '@/lib/time'
import { refLabel, shortRef, simplify } from '@/lib/graph/format'
import { parseWkt, validSpeed } from '@/server/tdx'

describe('外部導航', () => {
  it('Google Maps 官方 URL：帶起終點、行車模式，途經點最多 3 個', () => {
    const w = Array.from({ length: 6 }, (_, i) => ({ lat: 23 + i / 10, lon: 120.5 }))
    const u = new URL(googleMapsUrl({ lat: 22.7397, lon: 120.4877 }, { lat: 25.0375, lon: 121.5637 }, w))
    expect(u.origin + u.pathname).toBe('https://www.google.com/maps/dir/')
    expect(u.searchParams.get('api')).toBe('1')
    expect(u.searchParams.get('travelmode')).toBe('driving')
    expect(u.searchParams.get('origin')).toBe('22.739700,120.487700')
    expect(u.searchParams.get('waypoints')!.split('|')).toHaveLength(3)
  })
  it('Apple 地圖只帶起終點', () => {
    const u = new URL(appleMapsUrl({ lat: 22.7, lon: 120.4 }, { lat: 25, lon: 121.5 }))
    expect(u.searchParams.get('dirflg')).toBe('d')
    expect(u.searchParams.get('saddr')).toBe('22.700000,120.400000')
  })
})

describe('壅塞分級', () => {
  it('官方等級優先；沒有時用車速÷速限；無資料為 0（灰色）', () => {
    expect(congestionOf(30, 100, 1)).toBe(1)
    expect(congestionOf(90, 100)).toBe(1)
    expect(congestionOf(65, 100)).toBe(2)
    expect(congestionOf(45, 100)).toBe(3)
    expect(congestionOf(25, 100)).toBe(4)
    expect(congestionOf(10, 100)).toBe(5)
    expect(congestionOf(null, 100)).toBe(0)
    expect(congestionOf(-99, 100)).toBe(0)
  })
})

describe('時間（Asia/Taipei）', () => {
  it('跨午夜顯示「隔天」', () => {
    const dep = Date.parse('2026-12-30T22:30:00+08:00')
    expect(arriveLabel(dep, Date.parse('2026-12-31T02:10:00+08:00'))).toBe('隔天 02:10')
    expect(arriveLabel(dep, Date.parse('2026-12-30T23:50:00+08:00'))).toBe('23:50')
    expect(dur(215)).toBe('3 小時 35 分')
  })
})

describe('道路名稱與資料解析', () => {
  it('OSM ref → 台灣用語', () => {
    expect(refLabel('motorway', '1')).toBe('國道1號')
    expect(refLabel('motorway', '3甲')).toBe('國道3甲號')
    expect(refLabel('trunk', '61')).toBe('台61線')
    expect(refLabel('motorway_link')).toBe('匝道')
    expect(shortRef('國道10號')).toBe('國10')
  })
  it('TDX 路段形狀 WKT 與異常車速', () => {
    expect(parseWkt('LINESTRING(120.1 22.5,120.2 22.6)')).toEqual([
      [120.1, 22.5],
      [120.2, 22.6],
    ])
    expect(parseWkt('MULTILINESTRING((1 2,3 4),(5 6,7 8))')).toHaveLength(4)
    expect(validSpeed(-99)).toBe(false)
    expect(validSpeed(0)).toBe(false)
    expect(validSpeed(88)).toBe(true)
  })
  it('折線簡化保留端點', () => {
    const s = simplify(
      [
        [0, 0],
        [1, 0.00001],
        [2, 0],
      ],
      0.001,
    )
    expect(s).toEqual([
      [0, 0],
      [2, 0],
    ])
  })
})

import { nearbyCameras, neighbor, parseMile, safeStreamUrl, type Camera } from '@/lib/cctv'
describe('監視器', () => {
  it('只接受高公局監視器主機的影像網址，http 自動升級為 https', () => {
    expect(safeStreamUrl('https://cctvn.freeway.gov.tw/abs2mjpg/bmjpg?camera=10000')).toBe('https://cctvn.freeway.gov.tw/abs2mjpg/bmjpg?camera=10000')
    expect(safeStreamUrl('http://cctvs.freeway.gov.tw/live-view/mjpg/video.cgi?camera=1')).toBe('https://cctvs.freeway.gov.tw/live-view/mjpg/video.cgi?camera=1')
    expect(safeStreamUrl('https://evil.example.com/x.jpg')).toBeNull()
    expect(safeStreamUrl('https://cctvn.freeway.gov.tw.evil.com/x')).toBeNull()
    expect(safeStreamUrl('javascript:alert(1)')).toBeNull()
    expect(safeStreamUrl(undefined)).toBeNull()
  })
  it('里程解析', () => {
    expect(parseMile('12K+345')).toBeCloseTo(12.345)
    expect(parseMile('0K+070')).toBeCloseTo(0.07)
    expect(parseMile('')).toBeNaN()
  })
  const mk = (id: string, dir: string, km: number, lon: number): Camera => ({ id, lon, lat: 25, road: '國道1號', dir, km, mile: '', section: '', url: 'https://cctvn.freeway.gov.tw/a' })
  const list = [mk('a', 'S', 1, 121.5), mk('b', 'S', 2, 121.51), mk('c', 'N', 1.5, 121.505), mk('d', 'S', 3, 121.52)]
  it('前／後一支：同國道同方向依里程', () => {
    expect(neighbor(list, list[1], 1)?.id).toBe('d')
    expect(neighbor(list, list[1], -1)?.id).toBe('a')
    expect(neighbor(list, list[0], -1)).toBeUndefined()
  })
  it('附近監視器：同國道、依距離排序、3 公里內', () => {
    const r = nearbyCameras(list, [121.506, 25], '國道1號')
    expect(r[0].c.id).toBe('c')
    expect(nearbyCameras(list, [121.506, 25], '國道3號')).toHaveLength(0)
    expect(nearbyCameras(list, [122.5, 25], '國道1號')).toHaveLength(0)
  })
})
describe('監視器道路名稱比對', () => {
  const c = (road: string): Camera => ({ id: road, lon: 121.5, lat: 25, road, dir: 'N', km: 1, mile: '', section: '', url: 'https://cctvn.freeway.gov.tw/a' })
  it('國道1號包含高架道路，但不包含國道10號', () => {
    const r = nearbyCameras([c('國道1號'), c('國道1號五股楊梅高架道路'), c('國道10號')], [121.5, 25], '國道1號').map((x) => x.c.id)
    expect(r).toContain('國道1號五股楊梅高架道路')
    expect(r).not.toContain('國道10號')
  })
})

import { camerasAlong, travelDir } from '@/lib/cctv'
describe('沿途監視器', () => {
  const cam = (id: string, dir: string, lon: number, lat: number, road = '國道1號'): Camera => ({ id, lon, lat, road, dir, km: 0, mile: '', section: '', url: 'https://cctvn.freeway.gov.tw/a' })
  // 往南的一段路（緯度遞減）
  const south: [number, number][] = [
    [120.5, 24.0],
    [120.5, 23.9],
    [120.5, 23.8],
  ]
  it('判斷行進方向', () => {
    expect(travelDir(south)).toBe('S')
    expect(travelDir([...south].reverse())).toBe('N')
    expect(travelDir([[120, 24], [120.2, 24.01]])).toBe('E')
  })
  it('只列同方向、路線附近、同國道，依行進順序', () => {
    const list = [cam('s2', 'S', 120.501, 23.82), cam('s1', 'S', 120.501, 23.98), cam('n1', 'N', 120.501, 23.9), cam('far', 'S', 120.6, 23.9), cam('g3', 'S', 120.5, 23.9, '國道3號')]
    expect(camerasAlong(list, south, '國道1號').map((x) => x.c.id)).toEqual(['s1', 's2'])
  })
  it('沒有同方向的監視器時列出全部；沒有路線座標時回傳空', () => {
    expect(camerasAlong([cam('n1', 'N', 120.501, 23.9)], south, '國道1號').map((x) => x.c.id)).toEqual(['n1'])
    expect(camerasAlong([cam('n1', 'N', 120.501, 23.9)], undefined, '國道1號')).toEqual([])
  })
})

import { endDate, excerpt, fromFreewayClosures, fromFreewayNews, fromHighwayNews, mergeNews, parseRss, plain, safeLink, tagsOf } from '@/lib/news'
describe('最新消息', () => {
  const now = Date.parse('2026-12-30T22:00:00+08:00')
  const rss = (items: string) => `<rss><channel>${items}</channel></rss>`
  const item = (t: string, d: string, link: string, date = 'Sat, 26 Dec 2026 16:00:00 GMT') => `<item><title>${t}</title><link>${link}</link><description><![CDATA[${d}]]></description><pubDate>${date}</pubDate></item>`
  it('解碼重複編碼與 HTML', () => {
    expect(plain('匝道儀控&amp;hellip;等<br>下一行')).toBe('匝道儀控…等 下一行')
  })
  it('分類：高乘載、匝道管制、封閉施工', () => {
    expect(tagsOf('國5頭城北向入口高乘載管制')).toEqual(['hov'])
    expect(tagsOf('封閉國1虎尾北向入口匝道')).toEqual(['ramp'])
    expect(tagsOf('匝道儀控')).toEqual(['ramp'])
    expect(tagsOf('國3中和至土城南向主線全線封閉')).toEqual(['closure'])
    expect(tagsOf('安全帶繫妥再出發')).toEqual([])
    // 封閉主線、建議改下匝道 → 封閉施工，不是匝道管制
    expect(tagsOf('封閉全車道進行瀝青混凝土刨除重鋪施工作業，施工封閉期間建議下林厝匝道改縣道148號')).toEqual(['closure'])
    expect(tagsOf('台74線西向26K太平入口匝道，封閉上匝道進行隔音牆施工')).toEqual(['ramp'])
  })
  it('節錄疏導措施句子', () => {
    expect(excerpt('目前路況正常，今日相關疏導措施包括：13-18時國5頭城北向入口高乘載管制、匝道儀控等(如附圖1)。 預判今日')).toBe('13-18時國5頭城北向入口高乘載管制、匝道儀控等')
  })
  it('結束日期', () => {
    expect(new Date(endDate('施工日期：2027/01/04(一)～2027/01/08(五)')!).toISOString()).toBe('2027-01-08T15:59:59.000Z')
    expect(endDate('沒有日期')).toBeUndefined()
    expect(new Date(endDate('115年12月23日(三)至116年01月10日(日)每日23時')!).toISOString()).toBe('2027-01-10T15:59:59.000Z')
  })
  it('高公局最新消息：只留管制相關、14 天內，連結只接受高公局官網', () => {
    const x = parseRss(rss(item('連假交通疏導新聞稿', '今日相關疏導措施包括：國5頭城北向入口高乘載管制(如附圖1)', 'https://www.Freeway.gov.tw/Publish.aspx?cnid=193&amp;p=9', 'Mon, 28 Dec 2026 16:00:00 GMT') + item('安全帶宣導', '請繫安全帶', 'https://www.freeway.gov.tw/a') + item('舊的匝道封閉', '封閉匝道', 'https://www.freeway.gov.tw/b', 'Mon, 01 Jun 2026 16:00:00 GMT')))
    const r = fromFreewayNews(x, now)
    expect(r).toHaveLength(1)
    expect(r[0].tags).toEqual(['hov'])
    expect(r[0].url).toBe('https://www.freeway.gov.tw/Publish.aspx?cnid=193&p=9')
    expect(safeLink('https://evil.example.com/x')).toBeUndefined()
  })
  it('施工封閉：已結束的不列', () => {
    const x = parseRss(rss(item('國道一號北向交流道：台北交流道。車道封閉數：匝道封閉-封閉時間[x]', '施工日期：2027/01/04(一)～2027/01/08(五)<br>車道封閉數：匝道封閉', 'https://www.freeway.gov.tw/Road.aspx?RID=1') + item('舊施工', '施工日期：2026/12/01(二)～2026/12/02(三) 全線封閉', 'https://www.freeway.gov.tw/Road.aspx?RID=2')))
    const r = fromFreewayClosures(x, now)
    expect(r.map((i) => i.title)).toEqual(['國道一號北向交流道：台北交流道・匝道封閉'])
    expect(r[0].tags).toEqual(['ramp'])
  })
  it('公路局消息只留高乘載與匝道；同一連假的疏導新聞稿只留最新', () => {
    const h = fromHighwayNews([{ NewsID: '1', Title: '台14甲線高乘載管制', Description: '週六日實施高乘載管制', PublishTime: '2026-11-28T12:11:00+08:00' }, { NewsID: '2', Title: '邊坡施工', Description: '每整點放行', PublishTime: '2026-11-28T12:11:00+08:00' }], now)
    expect(h.map((i) => i.id)).toEqual(['thb-1'])
    const old = fromHighwayNews([{ NewsID: '3', Title: '台61線匝道封閉', Description: '自115年12月1日起至115年12月20日止封閉出口匝道', PublishTime: '2026-11-28T12:11:00+08:00' }], now)
    expect(old).toEqual([])
    const ex = fromHighwayNews([{ NewsID: '4', Title: '台76線東向八卦山隧道封閉全車道', Description: '自116年1月4日起封閉全車道', PublishTime: '2026-12-30T12:11:00+08:00' }, { NewsID: '5', Title: '台1丙線封閉車道', Description: '自116年1月4日起封閉車道', PublishTime: '2026-12-30T12:11:00+08:00' }], now)
    expect(ex.map((i) => [i.id, i.tags])).toEqual([['thb-4', ['closure']]])
    const a = { id: 'a', source: '高速公路局' as const, title: 'X連假高速公路交通疏導新聞稿8時', summary: '措施甲', tags: ['hov' as const], at: 2 }
    expect(mergeNews([[a, { ...a, id: 'b', title: 'X連假高速公路交通疏導新聞稿18時', summary: '措施乙', at: 1 }]]).map((i) => i.id)).toEqual(['a'])
  })
})

import { inBox, mergePlaces, relevance, splitCity, twAddress } from '@/lib/placeSearch'
describe('地點搜尋', () => {
  it('拆出開頭的縣市', () => {
    expect(splitCity('高雄瓦城')).toMatchObject({ rest: '瓦城', city: { label: '高雄市' } })
    expect(splitCity('臺北市 市政府')).toMatchObject({ rest: '市政府', city: { label: '臺北市' } })
    expect(splitCity('台中車站').city?.label).toBe('臺中市')
    expect(splitCity('瓦城').city).toBeUndefined()
    expect(splitCity('高雄').city).toBeUndefined()
    expect(splitCity('高雄市').city).toBeUndefined()
  })
  it('台灣式地址', () => {
    expect(twAddress({ city: '高雄市', suburb: '左營區', road: '明誠二路', house_number: '357-1' })).toBe('高雄市左營區明誠二路357-1號')
    expect(twAddress({ 'addr:city': '高雄市', 'addr:district': '苓雅區', 'addr:street': '三多四路', 'addr:housenumber': '21號' })).toBe('高雄市苓雅區三多四路21號')
    expect(twAddress({})).toBe('')
  })
  it('合併去重、縣市內優先', () => {
    const box: [number, number, number, number] = [120.17, 22.46, 121.05, 23.48]
    const a = { name: '瓦城泰式料理', detail: '', lat: 22.666, lon: 120.305 }
    const tp = { name: '瓦城', detail: '', lat: 25.05, lon: 121.52 }
    const r = mergePlaces([[tp, a], [{ ...a, lat: 22.6661 }, { name: '瓦城泰國料理', detail: '', lat: 22.62, lon: 120.31 }]], box)
    expect(r.map((x) => x.name)).toEqual(['瓦城泰式料理', '瓦城泰國料理', '瓦城'])
    expect(inBox(a, box)).toBe(true)
  })
  it('名稱相符的排前面（台／臺視為相同）', () => {
    expect(relevance('臺中車站', '台中車站')).toBe(0)
    expect(relevance('瓦城泰國料理', '瓦城')).toBe(1)
    expect(relevance('追分車站', '台中車站')).toBe(3)
    const r = mergePlaces([[{ name: '追分車站', detail: '', lat: 24.12, lon: 120.57 }, { name: '臺中車站', detail: '', lat: 24.137, lon: 120.687 }]], undefined, 15, ['台中車站', '車站'])
    expect(r[0].name).toBe('臺中車站')
    const w = mergePlaces([[{ name: '高雄小城', detail: '', lat: 22.8, lon: 120.26 }, { name: '瓦城泰國料理', detail: '', lat: 22.61, lon: 120.3 }]], undefined, 15, ['高雄瓦城', '瓦城'])
    expect(w[0].name).toBe('瓦城泰國料理')
  })
})
