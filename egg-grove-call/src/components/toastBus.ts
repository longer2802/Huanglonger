type T = { id: number; text: string; tone: 'ok' | 'err' | 'info' }
let sink: ((t: T) => void) | null = null
let n = 0
export function create(f: (t: T) => void) { sink = f; return () => { if (sink === f) sink = null } }
export const toast = {
  ok: (text: string) => sink?.({ id: ++n, text, tone: 'ok' }),
  err: (text: string) => sink?.({ id: ++n, text, tone: 'err' }),
  info: (text: string) => sink?.({ id: ++n, text, tone: 'info' }),
}
export function buzz(ms = 15) { try { navigator.vibrate?.(ms) } catch { /* 不支援 */ } }
