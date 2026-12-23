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
