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
describe('景點照片', () => {
  it('只接受 Wikimedia Commons 圖片（不轉用維基百科本地的非自由圖片）', () => {
    expect(commonsThumb('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/330px-X.jpg')).toBeTruthy()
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
