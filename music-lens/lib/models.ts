// 本機翻譯模型清單（Hugging Face 上的 ONNX 量化模型，下載後存在瀏覽器快取，不經過任何伺服器 API）
export interface ModelInfo {
  id: string
  from: 'en' | 'ja' | 'ko'
  to: 'zh' | 'en'
  sizeMB: number
  license: string
  note: string
}

export const MODELS: Record<string, ModelInfo> = {
  'Xenova/opus-mt-en-zh': { id: 'Xenova/opus-mt-en-zh', from: 'en', to: 'zh', sizeMB: 120, license: 'Apache-2.0（Helsinki-NLP 原始模型）', note: '英文 → 簡體中文，再以 OpenCC 轉為台灣繁體' },
  'Xenova/opus-mt-ja-en': { id: 'Xenova/opus-mt-ja-en', from: 'ja', to: 'en', sizeMB: 115, license: 'Apache-2.0（Helsinki-NLP 原始模型）', note: '日文 → 英文（實驗性：再接英翻中，兩段翻譯品質較差）' },
  'Xenova/opus-mt-ko-en': { id: 'Xenova/opus-mt-ko-en', from: 'ko', to: 'en', sizeMB: 120, license: 'Apache-2.0（Helsinki-NLP 原始模型）', note: '韓文 → 英文（實驗性：再接英翻中，兩段翻譯品質較差）' },
}

/** 某語言翻成繁中需要哪些模型 */
export function modelsFor(lang: string): string[] {
  if (lang === 'en') return ['Xenova/opus-mt-en-zh']
  if (lang === 'ja') return ['Xenova/opus-mt-ja-en', 'Xenova/opus-mt-en-zh']
  if (lang === 'ko') return ['Xenova/opus-mt-ko-en', 'Xenova/opus-mt-en-zh']
  return []
}
