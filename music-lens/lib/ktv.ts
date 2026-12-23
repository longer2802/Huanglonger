// KTV 式歌詞：翻譯排程（從目前這句開始，先往後、再回頭補前面）
/** 這一句需要翻譯嗎？（空行、只有符號的不用） */
export const needsTranslation = (text: string) => !!text.trim() && /\p{L}/u.test(text)

/**
 * 決定下一批要翻譯的句子（回傳句子索引）。
 * done[i] !== undefined 表示已翻好（'' 代表翻不好、不顯示）。
 * 每批都依「當下」唱到的位置重新排序，使用者中途校正時也會跟著新位置走。
 */
export function nextBatch(texts: string[], done: (string | undefined)[], start: number, size: number): number[] {
  const s = Math.max(0, Math.min(start, texts.length - 1))
  const want = (i: number) => done[i] === undefined && needsTranslation(texts[i])
  const out: number[] = []
  const seen = new Set<string>() // 同一批不重複送相同的句子
  const take = (i: number) => {
    if (want(i) && !seen.has(texts[i])) {
      seen.add(texts[i])
      out.push(i)
    }
  }
  for (let i = s; i < texts.length && out.length < size; i++) take(i)
  for (let i = s - 1; i >= 0 && out.length < size; i--) take(i)
  return out
}

/** 用快取（原文 → 中文）一行對一行填回，不改變任何一句的時間或順序 */
export function applyCache(texts: string[], current: (string | undefined)[], cache: Record<string, string>): (string | undefined)[] {
  return texts.map((t, i) => current[i] ?? (Object.prototype.hasOwnProperty.call(cache, t) ? cache[t] : undefined))
}
