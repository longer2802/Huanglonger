// 伺服器端翻譯：在 Vercel 函式裡用 Transformers.js（onnxruntime-node）執行 OPUS-MT。
// 不呼叫任何翻譯 API；模型第一次使用時從 Hugging Face 下載到 /tmp，之後同一個執行個體重複使用。
import * as OpenCC from 'opencc-js'
import { cleanTranslation } from './translateGuard'
import { modelsFor } from './models'

type Translate = (text: string, opts: object) => Promise<{ translation_text: string }[]>
const pipes = new Map<string, Promise<Translate>>()
const toTw = OpenCC.Converter({ from: 'cn', to: 'twp' })
const GEN = { repetition_penalty: 1.3, no_repeat_ngram_size: 2, max_new_tokens: 128 }

async function load(id: string): Promise<Translate> {
  let p = pipes.get(id)
  if (!p) {
    p = (async () => {
      const t = await import('@huggingface/transformers')
      t.env.cacheDir = process.env.VERCEL ? '/tmp/hf' : '.cache/hf'
      t.env.allowLocalModels = false
      const pipe = await (t.pipeline as unknown as (task: string, model: string, o: object) => Promise<Translate>)('translation', id, { dtype: 'q8', device: 'cpu' })
      return pipe
    })()
    pipes.set(id, p)
    p.catch(() => pipes.delete(id))
  }
  return p
}

export async function translateServer(lang: string, lines: string[]): Promise<string[]> {
  const chain = await Promise.all(modelsFor(lang).map(load))
  if (!chain.length) return lines.map(() => '')
  const out: string[] = []
  for (const src of lines) {
    if (!src.trim() || !/\p{L}/u.test(src)) {
      out.push('')
      continue
    }
    let text = src
    for (const p of chain) text = (await p(text, GEN))[0]?.translation_text ?? ''
    out.push(cleanTranslation(src, toTw(text)))
  }
  return out
}
