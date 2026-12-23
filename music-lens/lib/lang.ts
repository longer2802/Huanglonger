// 以文字特徵判斷歌詞語言（不需 AI）
export type Lang = 'en' | 'ja' | 'ko' | 'zh' | 'other'

export function detectLang(lines: string[]): Lang {
  const s = lines.join(' ').slice(0, 4000)
  const count = (re: RegExp) => (s.match(re) ?? []).length
  const kana = count(/[\u3040-\u30ff]/g)
  const hangul = count(/[\uac00-\ud7af\u1100-\u11ff]/g)
  const han = count(/[\u4e00-\u9fff]/g)
  const latin = count(/[A-Za-z]/g)
  const total = kana + hangul + han + latin || 1
  if (kana / total > 0.1) return 'ja'
  if (hangul / total > 0.2) return 'ko'
  if (han / total > 0.4) return 'zh'
  if (latin / total > 0.5) {
    // 粗略排除常見非英語拉丁語系（西、法、德、葡）字母
    const accents = count(/[áéíóúñçãõàèùâêîôûäöüß]/gi)
    return accents / (latin || 1) > 0.02 ? 'other' : 'en'
  }
  return 'other'
}

export const LANG_LABEL: Record<Lang, string> = { en: '英文', ja: '日文', ko: '韓文', zh: '中文', other: '其他語言' }
