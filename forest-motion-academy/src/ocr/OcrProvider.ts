/**
 * OCR 擴充介面（第一版只有架構，尚未內建任何 OCR 引擎）。
 *
 * 規則：
 * - 只能在本機辨識（例如自行架設語言檔的 Tesseract.js），不得把照片上傳到外部服務。
 * - 辨識結果一律先進入「家長確認」畫面，不能直接變成題目。
 * - 未來若加入引擎，實作 OcrProvider 並在 registerOcr() 登記即可。
 */
export interface OcrResult {
  text: string
  /** 0~1，引擎提供時才有 */
  confidence?: number
}

export interface OcrProvider {
  id: string
  name: string
  /** 是否已下載好語言資料、可以離線使用 */
  ready(): Promise<boolean>
  recognize(image: Blob, lang: 'chi_tra' | 'eng'): Promise<OcrResult>
}

let provider: OcrProvider | null = null
export const registerOcr = (p: OcrProvider) => (provider = p)
export const ocrProvider = () => provider

/**
 * 把一段文字（OCR 結果或家長手動貼上）拆成題目草稿。
 * 支援格式：
 *   1. 題目文字
 *   (A) 選項 (B) 選項 (C) 選項 (D) 選項
 *   答案：B
 */
export interface DraftQuestion {
  question: string
  options: string[]
  answer: string
}

export function textToDrafts(text: string): DraftQuestion[] {
  const blocks = text
    .replace(/\r/g, '')
    .split(/\n(?=\s*\d+\s*[.、．)])/)
    .map((b) => b.trim())
    .filter(Boolean)
  const out: DraftQuestion[] = []
  for (const b of blocks) {
    const ansM = b.match(/(?:答案|正解|Ans(?:wer)?)\s*[:：]\s*([A-Da-d]|.+)$/m)
    const body = ansM ? b.slice(0, ansM.index).trim() : b
    const optRe = /[（(]\s*([A-Da-d])\s*[)）]\s*([^（(\n]+)/g
    const options: string[] = []
    let m: RegExpExecArray | null
    while ((m = optRe.exec(body))) options.push(m[2].trim())
    const firstOpt = body.search(/[（(]\s*[A-Da-d]\s*[)）]/)
    const question = (firstOpt >= 0 ? body.slice(0, firstOpt) : body).replace(/^\s*\d+\s*[.、．)]\s*/, '').trim()
    if (!question) continue
    let answer = ansM?.[1].trim() ?? ''
    if (/^[A-Da-d]$/.test(answer)) answer = options['ABCD'.indexOf(answer.toUpperCase())] ?? ''
    out.push({ question, options, answer })
  }
  return out
}
