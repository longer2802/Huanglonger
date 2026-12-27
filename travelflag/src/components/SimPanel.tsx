import { FlaskConical } from 'lucide-react'
import { SIM_ENABLED, SIM_SPOTS } from '../services/sim'
import { simulate } from '../services/location'
import { useApp } from '../store/app'

/** 開發者 GPS 模擬（正式環境預設不顯示） */
export default function SimPanel() {
  const simSpot = useApp((s) => s.simSpot)
  if (!SIM_ENABLED) return null
  const end = () => {
    useApp.getState().set({ simSpot: null, position: null, nearby: [], nearbyAt: undefined, nearbyStatus: 'idle', arrived: [] })
  }
  return (
    <details className="card mt-4 border-2 border-dashed border-sunset/60 p-3" data-testid="sim-panel">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold text-sunset">
        <FlaskConical size={16} /> 開發者 GPS 模擬
      </summary>
      <p className="mt-2 text-xs text-muted">只用來測試。模擬時插旗會存在獨立測試空間，不會寫入正式紀錄，也不會同步到雲端。景點仍然向維基百科即時查詢。</p>
      {(['台灣', '日本', '其他國家'] as const).map((r) => (
        <div key={r} className="mt-2">
          <p className="text-xs font-bold text-ocean">{r}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {SIM_SPOTS.filter((s) => s.region === r).map((s) => (
              <button key={s.name} className={`chip ${simSpot === s.name ? '!bg-sunset !text-white' : ''}`} onClick={() => simulate(s.lat, s.lon, s.name)}>
                {s.name}
              </button>
            ))}
          </div>
        </div>
      ))}
      {simSpot && (
        <button className="btn btn-ghost mt-3 w-full" onClick={end}>
          結束模擬
        </button>
      )}
    </details>
  )
}
