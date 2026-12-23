/// <reference lib="webworker" />
// 翻譯 Web Worker：模型在使用者瀏覽器內執行（WebGPU 優先，否則 WASM），不呼叫任何翻譯 API。
import { env, pipeline as rawPipeline, type TranslationPipeline } from '@huggingface/transformers'
import * as OpenCC from 'opencc-js'

env.allowLocalModels = false
env.useBrowserCache = true
if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = '/ort/'

type Translate = (text: string, opts: object) => Promise<unknown>
const pipeline = rawPipeline as unknown as (task: 'translation', model: string, opts: object) => Promise<TranslationPipeline>

const toTw = OpenCC.Converter({ from: 'cn', to: 'twp' })
const pipes = new Map<string, Promise<TranslationPipeline>>()
let device: 'webgpu' | 'wasm' = 'wasm'

type InMsg =
  | { type: 'load'; models: string[] }
  | { type: 'translate'; jobId: number; models: string[]; lines: string[] }
  | { type: 'toTraditional'; jobId: number; lines: string[] }

const post = (m: unknown) => (self as unknown as Worker).postMessage(m)

async function hasWebGPU() {
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
    return !!(gpu && (await gpu.requestAdapter()))
  } catch {
    return false
  }
}

function load(id: string): Promise<TranslationPipeline> {
  let p = pipes.get(id)
  if (!p) {
    p = (async () => {
      const opts = {
        dtype: 'q8' as const,
        progress_callback: (e: { status: string; file?: string; loaded?: number; total?: number }) => {
          if (e.status === 'progress') post({ type: 'progress', model: id, file: e.file, loaded: e.loaded, total: e.total })
        },
      }
      if (await hasWebGPU()) {
        try {
          const pp = (await pipeline('translation', id, { ...opts, device: 'webgpu' })) as TranslationPipeline
          device = 'webgpu'
          return pp
        } catch {
          /* 退回 WASM */
        }
      }
      device = 'wasm'
      return (await pipeline('translation', id, { ...opts, device: 'wasm' })) as TranslationPipeline
    })()
    pipes.set(id, p)
    p.catch(() => pipes.delete(id))
  }
  return p
}

const GEN = { repetition_penalty: 1.3, no_repeat_ngram_size: 2, max_new_tokens: 128 }

self.onmessage = async (ev: MessageEvent<InMsg>) => {
  const msg = ev.data
  try {
    if (msg.type === 'load') {
      for (const m of msg.models) await load(m)
      post({ type: 'loaded', models: msg.models, device })
    } else if (msg.type === 'toTraditional') {
      post({ type: 'result', jobId: msg.jobId, lines: msg.lines.map((l) => toTw(l)), done: true })
    } else if (msg.type === 'translate') {
      const chain = await Promise.all(msg.models.map(load))
      post({ type: 'loaded', models: msg.models, device })
      const out: string[] = []
      for (let i = 0; i < msg.lines.length; i++) {
        let text = msg.lines[i]
        if (text.trim() && /[\p{L}]/u.test(text)) {
          for (const p of chain) {
            const r = (await (p as unknown as Translate)(text, GEN)) as { translation_text: string }[]
            text = r[0]?.translation_text ?? ''
          }
          text = toTw(text)
        } else text = ''
        out.push(text)
        if (i % 4 === 3 || i === msg.lines.length - 1) post({ type: 'result', jobId: msg.jobId, lines: out.slice(), done: i === msg.lines.length - 1 })
      }
      if (!msg.lines.length) post({ type: 'result', jobId: msg.jobId, lines: [], done: true })
    }
  } catch (e) {
    post({ type: 'error', jobId: 'jobId' in msg ? msg.jobId : undefined, message: e instanceof Error ? e.message : String(e) })
  }
}
