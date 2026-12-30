import { parseBank } from './parse'
import type { Question, Subject } from '../types/question'

const files = import.meta.glob('./data/*.txt', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

let cache: Question[] | null = null

/** 內建題庫（打包進程式，離線可用） */
export function builtinQuestions(): Question[] {
  if (cache) return cache
  const out: Question[] = []
  for (const [path, text] of Object.entries(files)) {
    const name = path.split('/').pop()!.replace('.txt', '')
    if (name === 'README') continue
    out.push(...parseBank(name as Subject, text, name).questions)
  }
  cache = out
  return out
}
