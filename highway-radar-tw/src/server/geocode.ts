import 'server-only'
import { UA, fetchJSON, memo } from './fetchx'
import { mergePlaces, splitCity, twAddress, type Place } from '@/lib/placeSearch'

export type { Place }

/**
 * 地址／地標搜尋（免費、免金鑰，都是 OpenStreetMap 資料）：
 * 1. Nominatim：地址、地標（官方政策每秒最多 1 次、需標明 App）
 * 2. Overpass：用「名稱包含」找店家與地標（例如「瓦城」也找得到「瓦城泰國料理」各分店）
 * 輸入開頭有縣市（高雄瓦城）時，只在該縣市範圍內找。伺服器端快取 1 天。
 */
const cache = memo<Place[]>(24 * 3600 * 1000)
let lastCall = 0

type NomRow = { name: string; display_name: string; lat: string; lon: string; address?: Record<string, string> }
async function nominatim(q: string, box?: [number, number, number, number]): Promise<Place[]> {
  const wait = lastCall + 1100 - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  lastCall = Date.now()
  const p = new URLSearchParams({ q, format: 'jsonv2', countrycodes: 'tw', limit: '10', 'accept-language': 'zh-TW', addressdetails: '1' })
  if (box) {
    p.set('viewbox', box.join(','))
    p.set('bounded', '1')
  }
  const r = await fetchJSON<NomRow[]>(`https://nominatim.openstreetmap.org/search?${p}`, { timeoutMs: 8000 })
  return r.map((x) => {
    const addr = x.address ? twAddress(x.address) : ''
    return { name: x.name || x.display_name.split(',')[0], detail: addr || x.display_name.split(',').slice(0, 4).join(','), lat: +x.lat, lon: +x.lon }
  })
}

/** Overpass 名稱查詢只接受安全字元（中英文、數字、空白），避免查詢語法被改寫 */
const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 30)
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'] as const

type OvRow = { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }
async function overpass(name: string, box: [number, number, number, number]): Promise<Place[]> {
  const n = safeName(name)
  if (n.length < 2) return []
  const [w, s, e, nn] = box
  const query = `[out:json][timeout:8];nwr["name"~"${n}"](${s},${w},${nn},${e});out center tags 30;`
  for (const url of OVERPASS) {
    try {
      const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(9000), cache: 'no-store' })
      if (!r.ok) continue
      const j = (await r.json()) as { elements?: OvRow[] }
      return (j.elements ?? []).flatMap((x) => {
        const lat = x.lat ?? x.center?.lat
        const lon = x.lon ?? x.center?.lon
        const t = x.tags ?? {}
        if (lat === undefined || lon === undefined || !t.name) return []
        const branch = t.branch && !t.name.includes(t.branch) ? ` ${t.branch}` : ''
        return [{ name: `${t.name}${branch}`, detail: twAddress(t) || '', lat, lon }]
      })
    } catch {}
  }
  return []
}

export async function geocode(q: string): Promise<Place[]> {
  const key = q.trim().toLowerCase()
  return cache(key, async () => {
    const { city, rest } = splitCity(q)
    const box = city?.box
    const [nom, ov] = await Promise.allSettled([
      // 有縣市：先在縣市範圍內找其餘字；找不到再用原字串全台找
      box ? nominatim(rest, box).then(async (r) => (r.length ? r : nominatim(q))) : nominatim(q),
      // 名稱包含查詢只在指定縣市內做（全台查太慢）
      box ? overpass(rest, box) : Promise.resolve([]),
    ])
    if (nom.status === 'rejected' && (ov.status === 'rejected' || !ov.value.length)) throw nom.reason
    const places = mergePlaces([nom.status === 'fulfilled' ? nom.value : [], ov.status === 'fulfilled' ? ov.value : []], box)
    // 沒有地址的店家，補上縣市名稱
    return places.map((p) => ({ ...p, detail: p.detail || city?.label || '' }))
  })
}


/** 診斷（只在預覽環境使用）：Overpass 各伺服器、各請求方式的回應狀態 */
export async function overpassDiag() {
  const query = '[out:json][timeout:8];nwr["name"~"瓦城"](22.46,120.17,23.48,121.05);out center tags 30;'
  const hosts = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
  const out: Record<string, unknown> = {}
  await Promise.all(
    hosts.flatMap((url) =>
      (['get', 'post'] as const).map(async (m) => {
        const t = Date.now()
        try {
          const headers = { 'User-Agent': UA, Accept: 'application/json,*/*' }
          const r = m === 'get' ? await fetch(`${url}?data=${encodeURIComponent(query)}`, { headers, signal: AbortSignal.timeout(9000), cache: 'no-store' }) : await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), headers, signal: AbortSignal.timeout(9000), cache: 'no-store' })
          const text = await r.text()
          out[`${m} ${url}`] = { status: r.status, ms: Date.now() - t, head: text.slice(0, 160) }
        } catch (e) {
          out[`${m} ${url}`] = { error: String((e as Error).message), ms: Date.now() - t }
        }
      }),
    ),
  )
  return out
}
