import { AnimatePresence, motion } from 'motion/react'
import { Flag, Headphones, MapPin, X } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useApp } from '../store/app'
import { formatDistance } from '../lib/geo'
import { KIND_LABEL } from '../services/attractions'
import type { Attraction } from '../lib/types'

export function openAttraction(a: Attraction) {
  useApp.getState().set({ selected: a })
  try {
    sessionStorage.setItem('tf:selected', JSON.stringify(a))
  } catch {
    /* 略過 */
  }
}

/** 抵達景點時跳出的卡片：只有使用者按「插旗」才會建立紀錄 */
export default function ArrivalSheet() {
  const arrived = useApp((s) => s.arrived)
  const dismiss = useApp((s) => s.dismissArrival)
  const nav = useNavigate()
  const go = (a: Attraction, to: 'guide' | 'plant') => {
    openAttraction(a)
    dismiss()
    nav(to === 'guide' ? '/attraction' : '/plant?from=arrival')
  }
  const main = arrived[0]
  return (
    <AnimatePresence>
      {main && (
        <motion.section
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          className="card fixed inset-x-3 z-50 mx-auto max-w-md p-4"
          style={{ bottom: 'calc(var(--nav-h) + 12px)' }}
          role="dialog"
          aria-label="你已抵達景點"
        >
          <button className="absolute top-2 right-2 grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-black/5" onClick={dismiss} aria-label="稍後再說">
            <X size={20} />
          </button>
          <p className="flex items-center gap-1 text-xs font-bold text-sunset">
            <MapPin size={14} /> 你已抵達
          </p>
          {arrived.length === 1 ? (
            <>
              <h2 className="mt-1 pr-10 text-xl font-extrabold text-ocean">{main.title}</h2>
              <p className="mt-1 text-sm text-muted">
                {main.kinds.map((k) => KIND_LABEL[k]).join('・')}・距離約 {formatDistance(main.distance)}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button className="btn btn-ocean" onClick={() => go(main, 'guide')}>
                  <Headphones size={18} /> 收聽導覽
                </button>
                <button className="btn btn-primary" onClick={() => go(main, 'plant')}>
                  <Flag size={18} /> 插旗
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 className="mt-1 pr-10 text-lg font-extrabold text-ocean">附近有 {arrived.length} 個景點，你在哪一個？</h2>
              <ul className="mt-2 max-h-64 divide-y divide-black/5 overflow-auto">
                {arrived.slice(0, 6).map((a) => (
                  <li key={a.id} className="flex items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-ocean">{a.title}</p>
                      <p className="text-xs text-muted">{formatDistance(a.distance)}・{KIND_LABEL[a.kinds[0]]}</p>
                    </div>
                    <button className="btn btn-ghost h-10 min-h-0 px-3 text-sm" onClick={() => go(a, 'guide')} aria-label={`收聽 ${a.title} 導覽`}>
                      <Headphones size={16} />
                    </button>
                    <button className="btn btn-primary h-10 min-h-0 px-3 text-sm" onClick={() => go(a, 'plant')} aria-label={`在 ${a.title} 插旗`}>
                      <Flag size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </motion.section>
      )}
    </AnimatePresence>
  )
}
