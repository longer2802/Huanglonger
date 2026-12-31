import { useEffect, useState } from 'react'

type T = { id: number; text: string; tone: 'ok' | 'err' }
let push: (t: Omit<T, 'id'>) => void = () => {}
export const toast = { ok: (text: string) => push({ text, tone: 'ok' }), err: (text: string) => push({ text, tone: 'err' }) }

export function Toasts() {
  const [list, setList] = useState<T[]>([])
  useEffect(() => {
    let n = 0
    push = (t) => {
      const id = ++n
      setList((l) => [...l, { ...t, id }])
      setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 2600)
    }
  }, [])
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-4">
      {list.map((t) => (
        <div key={t.id} role="status" className={`fade-in rounded-full px-4 py-2 text-sm font-semibold text-white shadow-lg ${t.tone === 'ok' ? 'bg-ink' : 'bg-neg'}`}>
          {t.text}
        </div>
      ))}
    </div>
  )
}
