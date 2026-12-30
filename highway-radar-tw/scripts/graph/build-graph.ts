/**
 * 國道先知：把 OSM 國道／快速公路資料建成「有向道路圖」（離線預處理）
 *
 * 輸入：data/osm/freeway-ways.json.gz（GitHub Actions 由 Geofabrik 台灣圖資抽出）
 * 輸出：data/graph.json（伺服器路線規劃用）
 *
 * - 節點：路段端點、兩條以上道路共用的點、交流道節點（motorway_junction）
 * - 邊：依 OSM 單行標記決定方向（oneway=yes 順向、-1 反向、no 雙向；motorway 預設單向）
 * - 速度：只有 OSM 速限（maxspeed）或道路等級預設值，明確標示為「速限估算」，不是即時資料
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CLASS, type GraphFile, refLabel, haversine, simplify } from '../../src/lib/graph/format'

type Way = { id: number; tags: Record<string, string>; nodes: number[]; coords: [number, number][] }
type Raw = { source: string; ways: Way[]; junctions: Record<string, { name?: string; ref?: string; lon: number; lat: number }> }

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const raw: Raw = JSON.parse(gunzipSync(readFileSync(resolve(root, 'data/osm/freeway-ways.json.gz'))).toString('utf8'))

export const DEFAULT_KMH: Record<string, number> = { motorway: 100, motorway_link: 40, trunk: 80, trunk_link: 40 }
const kmhOf = (t: Record<string, string>) => {
  const m = Number.parseInt(t.maxspeed ?? '', 10)
  return Number.isFinite(m) && m >= 20 && m <= 130 ? m : DEFAULT_KMH[t.highway]
}

/** 這條路可以往哪個方向開：1 順向、-1 反向、0 雙向 */
function direction(t: Record<string, string>): 1 | -1 | 0 {
  if (t.oneway === 'yes' || t.oneway === '1' || t.oneway === 'true') return 1
  if (t.oneway === '-1' || t.oneway === 'reverse') return -1
  if (t.oneway === 'no') return 0
  if (t.junction === 'roundabout') return 1
  return t.highway === 'motorway' || t.highway === 'motorway_link' ? 1 : 0
}

// 1. 找出要當節點的 OSM 點
const seen = new Map<number, number>()
for (const w of raw.ways) for (const n of w.nodes) seen.set(n, (seen.get(n) ?? 0) + 1)
const isNode = (w: Way, i: number) => i === 0 || i === w.nodes.length - 1 || (seen.get(w.nodes[i]) ?? 0) > 1 || raw.junctions[String(w.nodes[i])] !== undefined

const nodeIdx = new Map<number, number>()
const nodes: [number, number][] = []
const osmIds: number[] = []
const idx = (osm: number, c: [number, number]) => {
  let i = nodeIdx.get(osm)
  if (i === undefined) {
    i = nodes.length
    nodeIdx.set(osm, i)
    nodes.push([+c[0].toFixed(6), +c[1].toFixed(6)])
    osmIds.push(osm)
  }
  return i
}

const refs: string[] = []
const refIndex = new Map<string, number>()
const refOf = (label: string) => {
  let i = refIndex.get(label)
  if (i === undefined) refIndex.set(label, (i = refs.push(label) - 1))
  return i
}

const g: GraphFile = {
  meta: { source: raw.source, builtAt: new Date().toISOString(), osmWays: raw.ways.length, note: '速度欄位只是速限或道路等級預設值，不是即時資料' },
  refs,
  nodes,
  junctions: {},
  edges: { from: [], to: [], len: [], cls: [], ref: [], kmh: [], way: [], g0: [], g1: [] },
  coords: [],
}

let skippedAccess = 0
for (const w of raw.ways) {
  const t = w.tags
  if (t.access === 'no' || t.motor_vehicle === 'no' || t.access === 'private') {
    skippedAccess++
    continue
  }
  const dir = direction(t)
  const cls = CLASS.indexOf(t.highway as (typeof CLASS)[number])
  const r = refOf(refLabel(t.highway, t.ref, t.name))
  const kmh = kmhOf(t)
  let start = 0
  for (let i = 1; i < w.nodes.length; i++) {
    if (!isNode(w, i)) continue
    const pts = w.coords.slice(start, i + 1)
    let len = 0
    for (let k = 1; k < pts.length; k++) len += haversine(pts[k - 1], pts[k])
    const a = idx(w.nodes[start], w.coords[start])
    const b = idx(w.nodes[i], w.coords[i])
    if (a !== b && len > 0) {
      const simple = simplify(pts, 0.00004)
      const add = (from: number, to: number, line: [number, number][]) => {
        const e = g.edges
        e.from.push(from)
        e.to.push(to)
        e.len.push(Math.round(len))
        e.cls.push(cls)
        e.ref.push(r)
        e.kmh.push(kmh)
        e.way.push(w.id)
        e.g0.push(g.coords.length / 2)
        for (const [x, y] of line) g.coords.push(+x.toFixed(5), +y.toFixed(5))
        e.g1.push(g.coords.length / 2)
      }
      if (dir >= 0) add(a, b, simple)
      if (dir <= 0) add(b, a, [...simple].reverse())
    }
    start = i
  }
}

for (const [osm, j] of Object.entries(raw.junctions)) {
  const i = nodeIdx.get(Number(osm))
  if (i !== undefined && j.name) g.junctions[i] = j.ref ? `${j.name}` : j.name
}

const out = resolve(root, 'data/graph.json')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(g))
console.log(`nodes=${nodes.length} edges=${g.edges.from.length} refs=${refs.length} junctions=${Object.keys(g.junctions).length} coords=${g.coords.length / 2} skippedAccess=${skippedAccess} bytes=${JSON.stringify(g).length}`)
