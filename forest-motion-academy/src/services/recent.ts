/** 最近出過的題目（避免連續幾局重複），只存題目 ID */
const KEY = 'fma.recent'
export function recentIds(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}
export function pushRecent(ids: string[]) {
  const all = [...ids, ...recentIds()].slice(0, 300)
  localStorage.setItem(KEY, JSON.stringify(all))
}
