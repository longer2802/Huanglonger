// 擋掉明顯錯誤的機器翻譯（亂碼、重複、夾雜大量英文），寧可不顯示也不要顯示錯的
export function cleanTranslation(source: string, out: string): string {
  const t = out.trim()
  if (!t) return ''
  const han = (t.match(/[\u4e00-\u9fff]/g) ?? []).length
  const latinWords = (t.match(/[A-Za-z]{2,}/g) ?? []).length
  const srcLen = source.replace(/\s+/g, '').length || 1
  // 1. 幾乎沒有中文
  if (han < 1 || han / t.replace(/\s+/g, '').length < 0.5) return ''
  // 2. 夾雜很多英文單字，或出現原文沒有的英文字、數字（亂碼特徵）
  if (latinWords >= 3) return ''
  const srcLower = source.toLowerCase()
  if ((t.match(/[A-Za-z]{2,}/g) ?? []).some((w) => !srcLower.includes(w.toLowerCase()))) return ''
  if ((t.match(/\d{2,}/g) ?? []).some((d) => !source.includes(d))) return ''
  // 3. 比原文長太多（模型失控）
  if (t.length > srcLen * 2.5 + 10) return ''
  // 4. 同一個字連續重複 4 次以上
  if (/(.)\1{3,}/u.test(t)) return ''
  return twPunct(t)
}

/** 台灣中文標點：中文字旁的半形標點改成全形 */
export function twPunct(t: string): string {
  const map: Record<string, string> = { ',': '，', ';': '；', '?': '？', '!': '！', ':': '：' }
  return t.replace(/(?<=[\u4e00-\u9fff])\s*([,;?!:])\s*/g, (_, p: string) => map[p]).trim()
}
