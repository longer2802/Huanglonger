/**
 * 壅塞分級（0 資料不足、1 順暢、2 車多、3 壅塞、4 嚴重壅塞、5 極度壅塞）
 * 優先使用官方壅塞等級；沒有官方等級時才用「車速 ÷ 速限」比例分類（備援，門檻見 README）。
 */
export const LEVELS = [
  { k: 0, label: '資料不足', color: '#9CA3AF', icon: 'help' },
  { k: 1, label: '順暢', color: '#16A34A', icon: 'check' },
  { k: 2, label: '車多', color: '#EAB308', icon: 'minus' },
  { k: 3, label: '壅塞', color: '#F97316', icon: 'alert' },
  { k: 4, label: '嚴重壅塞', color: '#DC2626', icon: 'octagon' },
  { k: 5, label: '極度壅塞', color: '#991B1B', icon: 'stop' },
] as const

export function congestionOf(kmh: number | null, limit: number, official?: number): number {
  if (official !== undefined && Number.isInteger(official) && official >= 1 && official <= 5) return official
  if (kmh === null || !Number.isFinite(kmh) || kmh <= 0 || !limit) return 0
  const r = kmh / limit
  return r >= 0.8 ? 1 : r >= 0.6 ? 2 : r >= 0.4 ? 3 : r >= 0.2 ? 4 : 5
}
