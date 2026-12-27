import type { Attraction } from '../lib/types'
import { claimStr, entities } from './attractions'
import { getJSON, qs } from './http'

/**
 * 景點照片：只用 Wikimedia Commons 的自由授權圖片，並顯示作者與授權（CC BY／BY-SA 要求署名）。
 * 來源順序：Wikidata P18 主要圖片 → 維基百科條目的 Commons 縮圖。都沒有就不顯示照片（不用假圖）。
 */
export interface Photo {
  src: string
  width?: number
  height?: number
  file: string
  pageUrl: string
  artist?: string
  license?: string
  licenseUrl?: string
  /** 不是景點的指定照片，而是在附近拍攝的 Commons 照片 */
  nearby?: boolean
}

const DAY = 86400000
/** Wikimedia 標準縮圖寬度（非標準尺寸可能被拒絕） */
export const PHOTO_WIDTH = 960

/** 從 Commons 縮圖網址取出檔名 */
export function fileFromThumb(u?: string): string | undefined {
  if (!u) return undefined
  const m = u.match(/\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/]+)/)
  return m ? decodeURIComponent(m[1]) : undefined
}

/** 去掉 HTML 標籤（Commons 的作者欄位是 HTML） */
export function plain(html?: string): string | undefined {
  if (!html) return undefined
  const t = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim()
  return t ? t.slice(0, 120) : undefined
}

type Meta = Record<string, { value?: string }>
interface ImageInfo { thumburl?: string; thumbwidth?: number; thumbheight?: number; url?: string; descriptionurl?: string; extmetadata?: Meta }

export async function commonsPhoto(file: string, signal?: AbortSignal): Promise<Photo | null> {
  const name = file.replace(/^File:/i, '').replace(/_/g, ' ')
  const url = `https://commons.wikimedia.org/w/api.php?${qs({
    action: 'query', format: 'json', formatversion: 2, origin: '*', titles: `File:${name}`,
    prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: PHOTO_WIDTH, iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|Credit',
  })}`
  const r = await getJSON<{ query?: { pages?: { missing?: boolean; imageinfo?: (ImageInfo & { mime?: string })[] }[] } }>(url, { signal, cacheMs: 7 * DAY })
  const ii = r.query?.pages?.[0]?.imageinfo?.[0]
  if (!ii || !/^image\/(jpeg|png|webp|gif)/.test(ii.mime ?? 'image/jpeg')) return null
  const src = ii.thumburl ?? ii.url
  if (!src?.startsWith('https://upload.wikimedia.org/')) return null
  const m = ii.extmetadata ?? {}
  return {
    src,
    width: ii.thumbwidth,
    height: ii.thumbheight,
    file: name,
    pageUrl: ii.descriptionurl ?? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(name.replace(/ /g, '_'))}`,
    artist: plain(m.Artist?.value) ?? plain(m.Credit?.value),
    license: plain(m.LicenseShortName?.value),
    licenseUrl: m.LicenseUrl?.value?.startsWith('http') ? m.LicenseUrl.value : undefined,
  }
}

/** 找出景點的照片檔名（不發請求就能知道時直接回傳） */
export async function photoFileFor(a: Attraction, signal?: AbortSignal): Promise<string | undefined> {
  if (a.image) return a.image
  if (a.qid) {
    const e = (await entities([a.qid], signal, 'claims').catch(() => ({})) as Record<string, Parameters<typeof claimStr>[0]>)[a.qid]
    const f = claimStr(e, 'P18')
    if (f) return f
  }
  return fileFromThumb(a.thumbnail)
}

/** Wikimedia Commons 座標搜尋：附近 200 公尺內拍攝的照片檔名 */
export async function nearbyCommonsFile(lat: number, lon: number, signal?: AbortSignal): Promise<string | undefined> {
  const url = `https://commons.wikimedia.org/w/api.php?${qs({ action: 'query', format: 'json', formatversion: 2, origin: '*', list: 'geosearch', gsnamespace: 6, gscoord: `${lat.toFixed(4)}|${lon.toFixed(4)}`, gsradius: 200, gslimit: 10 })}`
  const r = await getJSON<{ query?: { geosearch?: { title: string; dist: number }[] } }>(url, { signal, cacheMs: 7 * DAY })
  return r.query?.geosearch?.find((g) => /\.(jpe?g|png|webp)$/i.test(g.title))?.title.replace(/^File:/, '')
}

export async function photoFor(a: Attraction, signal?: AbortSignal): Promise<Photo | null> {
  const file = await photoFileFor(a, signal)
  if (file) {
    const p = await commonsPhoto(file, signal)
    if (p) return p
  }
  // 沒有指定照片：改用附近拍攝的 Commons 照片，並標示「附近拍攝」
  const near = await nearbyCommonsFile(a.lat, a.lon, signal).catch((e: Error) => (e.name === 'AbortError' ? Promise.reject(e) : undefined))
  if (!near) return null
  const p = await commonsPhoto(near, signal)
  return p && { ...p, nearby: true }
}
