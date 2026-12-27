/**
 * 繁簡轉換（OpenCC，延遲載入）。只在文字明顯是簡體時才轉換成台灣正體＋台灣用語，
 * 避免把已經是繁體的文字誤轉。
 */
type Conv = (s: string) => string
let conv: Promise<Conv> | null = null

function load(): Promise<Conv> {
  conv ??= import('opencc-js/cn2t').then((m) => m.Converter({ from: 'cn', to: 'twp' }) as Conv)
  return conv
}

/** 只用簡體才有的常見字判斷（繁體文章幾乎不會出現） */
const SIMPLIFIED = /[们这说时国过对发会来经还没为东车门问间见长头样书学实现开关电话动认让应该觉进专业产广场岛历终录写区县馆园楼图团]/g

export function looksSimplified(s: string): boolean {
  const n = (s.match(SIMPLIFIED) ?? []).length
  return n >= 3 && n / Math.max(1, s.length) > 0.002
}

export async function toTaiwan(s: string): Promise<string> {
  if (!looksSimplified(s)) return s
  try {
    return (await load())(s)
  } catch {
    return s
  }
}

/** 短文字（景點名稱、描述）：只要出現簡體特有字就轉換 */
export async function toTaiwanShort(s: string): Promise<string> {
  if (!s.match(SIMPLIFIED)) return s
  try {
    return (await load())(s)
  } catch {
    return s
  }
}
