import 'server-only'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GraphFile } from '@/lib/graph/format'
import { buildGraph, type Graph } from '@/lib/graph/router'

let cached: Graph | undefined
/** 讀取離線預處理好的有向路網（同一個 Function 實例只讀一次） */
export function graph(): Graph {
  if (!cached) cached = buildGraph(JSON.parse(readFileSync(join(process.cwd(), 'data/graph.json'), 'utf8')) as GraphFile)
  return cached
}
