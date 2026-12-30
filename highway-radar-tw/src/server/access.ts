import 'server-only'
import { haversine } from '@/lib/graph/format'
import { fetchJSON, memo } from './fetchx'

/**
 * 起終點 ↔ 國道出入口的一般道路接駁時間。
 * 使用 FOSSGIS 公益 OSRM 伺服器（routing.openstreetmap.de，OSM 資料、免金鑰、限低用量），
 * 只呼叫 table 服務一次；失敗時改用直線距離 × 1.35 ÷ 35 km/h 粗估，並標示為估算。
 * 兩種都不含一般道路即時路況。
 */
export type AccessSource = 'osrm' | 'straight-line'
const OSRM = 'https://routing.openstreetmap.de/routed-car/table/v1/driving/'
const cache = memo<{ to: number[]; from: number[]; source: AccessSource }>(30 * 60 * 1000)

export const roughSeconds = (m: number) => (m * 1.35) / (35 / 3.6)

export async function accessTimes(origin: [number, number], entries: [number, number][], exits: [number, number][], dest: [number, number]) {
  const key = JSON.stringify([origin, entries, exits, dest].map((x) => JSON.stringify(x)))
  return cache(key, async () => {
    const pts = [origin, ...entries, ...exits, dest]
    const coord = pts.map(([lon, lat]) => `${lon.toFixed(5)},${lat.toFixed(5)}`).join(';')
    const iEntries = entries.map((_, i) => i + 1)
    const iExits = exits.map((_, i) => i + 1 + entries.length)
    const iDest = pts.length - 1
    try {
      const url = `${OSRM}${coord}?sources=${[0, ...iExits].join(';')}&destinations=${[...iEntries, iDest].join(';')}&annotations=duration`
      const r = await fetchJSON<{ code: string; durations: (number | null)[][] }>(url, { timeoutMs: 8000, retries: 1 })
      if (r.code !== 'Ok') throw new Error(r.code)
      const to = iEntries.map((_, j) => r.durations[0][j] ?? roughSeconds(haversine(origin, entries[j])))
      const from = iExits.map((_, j) => r.durations[j + 1][iEntries.length] ?? roughSeconds(haversine(exits[j], dest)))
      return { to, from, source: 'osrm' as AccessSource }
    } catch {
      return { to: entries.map((p) => roughSeconds(haversine(origin, p))), from: exits.map((p) => roughSeconds(haversine(p, dest))), source: 'straight-line' as AccessSource }
    }
  })
}
