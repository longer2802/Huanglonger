/** 地點搜尋的純函式：縣市前綴、台灣式地址、合併去重（伺服器與測試共用） */
export interface Place {
  name: string
  detail: string
  lat: number
  lon: number
}

/** 縣市範圍 [西, 南, 東, 北]（大致外框，用來限制搜尋範圍） */
export const CITIES: { names: string[]; label: string; box: [number, number, number, number] }[] = [
  { names: ['台北', '臺北'], label: '臺北市', box: [121.45, 24.96, 121.67, 25.21] },
  { names: ['新北'], label: '新北市', box: [121.28, 24.67, 122.01, 25.3] },
  { names: ['基隆'], label: '基隆市', box: [121.62, 25.05, 121.8, 25.2] },
  { names: ['桃園'], label: '桃園市', box: [120.98, 24.59, 121.48, 25.13] },
  { names: ['新竹'], label: '新竹', box: [120.88, 24.43, 121.43, 25.0] },
  { names: ['苗栗'], label: '苗栗縣', box: [120.6, 24.25, 121.27, 24.75] },
  { names: ['台中', '臺中'], label: '臺中市', box: [120.45, 23.99, 121.46, 24.45] },
  { names: ['彰化'], label: '彰化縣', box: [120.22, 23.78, 120.69, 24.21] },
  { names: ['南投'], label: '南投縣', box: [120.62, 23.43, 121.35, 24.26] },
  { names: ['雲林'], label: '雲林縣', box: [120.12, 23.5, 120.74, 23.84] },
  { names: ['嘉義'], label: '嘉義', box: [120.1, 23.16, 120.91, 23.65] },
  { names: ['台南', '臺南'], label: '臺南市', box: [120.03, 22.88, 120.66, 23.42] },
  { names: ['高雄'], label: '高雄市', box: [120.17, 22.46, 121.05, 23.48] },
  { names: ['屏東'], label: '屏東縣', box: [120.39, 21.89, 120.93, 22.88] },
  { names: ['宜蘭'], label: '宜蘭縣', box: [121.31, 24.3, 121.96, 24.99] },
  { names: ['花蓮'], label: '花蓮縣', box: [121.27, 23.09, 121.75, 24.38] },
  { names: ['台東', '臺東'], label: '臺東縣', box: [120.73, 21.94, 121.61, 23.45] },
  { names: ['澎湖'], label: '澎湖縣', box: [119.3, 23.18, 119.73, 23.8] },
  { names: ['金門'], label: '金門縣', box: [118.13, 24.36, 118.5, 24.55] },
  { names: ['連江', '馬祖'], label: '連江縣', box: [119.9, 25.93, 120.52, 26.4] },
]

/** 「高雄瓦城」→ { city: 高雄市, rest: 瓦城 }；只有縣市名稱本身時不拆 */
export function splitCity(q: string) {
  const s = q.trim()
  for (const c of CITIES)
    for (const n of c.names) {
      const m = s.match(new RegExp(`^${n}(?:市|縣)?\\s*(.+)$`))
      if (m && m[1].trim().length >= 1 && !/^(市|縣)$/.test(m[1].trim())) return { city: c, rest: m[1].trim() }
    }
  return { city: undefined, rest: s }
}

export const inBox = (p: { lat: number; lon: number }, b: [number, number, number, number]) => p.lon >= b[0] && p.lon <= b[2] && p.lat >= b[1] && p.lat <= b[3]

/** OSM 地址欄位 → 「高雄市左營區明誠二路357-1號」 */
export function twAddress(a: Record<string, string | undefined>): string {
  const city = a['addr:city'] ?? a.city ?? a.county ?? a.state ?? ''
  const dist = a['addr:district'] ?? a.city_district ?? a.suburb ?? a.town ?? a.village ?? ''
  const road = a['addr:street'] ?? a.road ?? ''
  let no = a['addr:housenumber'] ?? a.house_number ?? ''
  if (no && !/號$/.test(no)) no += '號'
  return [city, dist === city ? '' : dist, road, road ? no : ''].join('')
}

const R = 6371000
function dist(a: Place, b: Place) {
  const k = Math.PI / 180
  const x = (b.lon - a.lon) * k * Math.cos(((a.lat + b.lat) / 2) * k)
  const y = (b.lat - a.lat) * k
  return Math.sqrt(x * x + y * y) * R
}

const norm = (s: string) => s.replace(/臺/g, '台').replace(/\s+/g, '').toLowerCase()
/** 名稱和查詢字的相符程度：0 完全相同、1 開頭相同、2 包含、3 都不是 */
export function relevance(name: string, q: string) {
  const n = norm(name)
  const k = norm(q)
  if (!k) return 3
  return n === k ? 0 : n.startsWith(k) ? 1 : n.includes(k) ? 2 : 3
}

/** 合併多個來源：同名且 150 公尺內視為同一點；名稱越相符越前面，再來是縣市內的優先 */
export function mergePlaces(lists: Place[][], box?: [number, number, number, number], limit = 15, q: string | string[] = ''): Place[] {
  const out: Place[] = []
  for (const p of lists.flat()) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue
    if (out.some((q) => q.name === p.name && dist(p, q) < 150)) continue
    out.push(p)
  }
  const inside = (p: Place) => (box && !inBox(p, box) ? 1 : 0)
  const qs = Array.isArray(q) ? q : [q]
  // 依序比較：先看和完整查詢字的相符程度，同分再看拆掉縣市後的字
  const cmp = (a: Place, b: Place) => {
    for (const k of qs) {
      const d = relevance(a.name, k) - relevance(b.name, k)
      if (d) return d
    }
    return 0
  }
  out.sort((a, b) => cmp(a, b) || inside(a) - inside(b))
  return out.slice(0, limit)
}
