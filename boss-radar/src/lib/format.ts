// 新台幣與數字格式
export const fmt = (n: number) => (Number.isFinite(n) ? Math.round(n).toLocaleString('zh-TW') : '—')
export const money = (n: number | null | undefined) =>
  n === null || n === undefined || !Number.isFinite(n) ? '—' : `${n < 0 ? '−' : ''}$${fmt(Math.abs(n))}`
export const signedMoney = (n: number) => (n < 0 ? `−$${fmt(-n)}` : n > 0 ? `+$${fmt(n)}` : '$0')
export const pct = (r: number | null | undefined, digits = 0) =>
  r === null || r === undefined || !Number.isFinite(r) ? '—' : `${(r * 100).toFixed(digits)}%`
