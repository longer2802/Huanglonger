'use client'
// 主執行緒端的翻譯介面：包裝 Web Worker
type Listener = (m: WorkerMsg) => void
export type WorkerMsg =
  | { type: 'progress'; model: string; file?: string; loaded?: number; total?: number }
  | { type: 'loaded'; models: string[]; device: string }
  | { type: 'result'; jobId: number; lines: string[]; done: boolean }
  | { type: 'error'; jobId?: number; message: string }

let worker: Worker | null = null
const listeners = new Set<Listener>()
let nextJob = 1

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/translate.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<WorkerMsg>) => listeners.forEach((l) => l(e.data))
  }
  return worker
}

export function onWorker(l: Listener): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function translateLines(models: string[], lines: string[], onPartial: (lines: string[], done: boolean) => void): { cancel: () => void; promise: Promise<string[]> } {
  const jobId = nextJob++
  let off = () => {}
  const promise = new Promise<string[]>((resolve, reject) => {
    off = onWorker((m) => {
      if (m.type === 'result' && m.jobId === jobId) {
        onPartial(m.lines, m.done)
        if (m.done) {
          off()
          resolve(m.lines)
        }
      } else if (m.type === 'error' && (m.jobId === jobId || m.jobId === undefined)) {
        off()
        reject(new Error(m.message))
      }
    })
    getWorker().postMessage({ type: 'translate', jobId, models, lines })
  })
  return { cancel: () => off(), promise }
}

export function toTraditional(lines: string[]): Promise<string[]> {
  const jobId = nextJob++
  return new Promise((resolve, reject) => {
    const off = onWorker((m) => {
      if (m.type === 'result' && m.jobId === jobId) {
        off()
        resolve(m.lines)
      } else if (m.type === 'error' && m.jobId === jobId) {
        off()
        reject(new Error(m.message))
      }
    })
    getWorker().postMessage({ type: 'toTraditional', jobId, lines })
  })
}

/** 已下載的模型檔（瀏覽器 Cache Storage：transformers-cache） */
export async function cachedModelBytes(): Promise<number> {
  if (!('caches' in self)) return 0
  try {
    const c = await caches.open('transformers-cache')
    const keys = await c.keys()
    let total = 0
    for (const k of keys) {
      const r = await c.match(k)
      const len = Number(r?.headers.get('content-length') ?? 0)
      total += len
    }
    return total
  } catch {
    return 0
  }
}

export async function clearModels(): Promise<void> {
  if ('caches' in self) await caches.delete('transformers-cache')
  worker?.terminate()
  worker = null
}

export const MODE_KEY = 'music-lens:translate-mode' // 'server'（預設）或 'local'
export const LOCAL_INFLIGHT_KEY = 'music-lens:local-translating'
export const translateMode = (): 'server' | 'local' => (localStorage.getItem(MODE_KEY) === 'local' ? 'local' : 'server')

/** 伺服器翻譯：每批 16 句依序送出，邊翻邊顯示 */
export function translateViaServer(lang: string, lines: string[], onPartial: (lines: string[], done: boolean) => void): { cancel: () => void; promise: Promise<string[]> } {
  const ac = new AbortController()
  const promise = (async () => {
    const out: string[] = []
    for (let i = 0; i < lines.length; i += 16) {
      const batch = lines.slice(i, i + 16)
      let res: Response | null = null
      for (let attempt = 0; attempt < 3; attempt++) {
        res = await fetch('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang, lines: batch }), signal: ac.signal })
        if (res.status !== 429 && res.status !== 503) break
        await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)))
      }
      if (!res || !res.ok) throw new Error('server_' + (res?.status ?? 0))
      const j = (await res.json()) as { lines: string[] }
      out.push(...j.lines)
      onPartial(out.slice(), i + 16 >= lines.length)
    }
    if (!lines.length) onPartial([], true)
    return out
  })()
  return { cancel: () => ac.abort(), promise }
}
