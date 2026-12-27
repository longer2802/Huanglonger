import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { ImageIcon } from 'lucide-react'
import { allPhotos } from '../lib/repo'
import type { Visit, VisitPhoto } from '../lib/types'
import type { Stats } from '../stats/passport'

/** 足跡分布圖：以經緯度（等距圓柱投影）畫出每個插旗點，資料完全來自紀錄 */
export function FootprintMap({ visits, onOpenGlobe }: { visits: Visit[]; onOpenGlobe: () => void }) {
  const W = 360
  const H = 180
  const pts = visits.map((v) => ({ id: v.id, x: v.longitude + 180, y: 90 - v.latitude, name: v.attractionName }))
  return (
    <section className="card mt-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-ocean">足跡分布</h2>
        <button className="text-sm font-bold text-forest underline" onClick={onOpenGlobe}>
          在 3D 地球查看
        </button>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full rounded-xl bg-ocean" role="img" aria-label={`世界地圖上共有 ${pts.length} 個插旗點`}>
        {[-60, -30, 0, 30, 60].map((lat) => (
          <line key={lat} x1={0} x2={W} y1={90 - lat} y2={90 - lat} stroke="rgba(255,255,255,.12)" strokeWidth={lat === 0 ? 0.8 : 0.4} />
        ))}
        {[-120, -60, 0, 60, 120].map((lon) => (
          <line key={lon} y1={0} y2={H} x1={lon + 180} x2={lon + 180} stroke="rgba(255,255,255,.12)" strokeWidth={0.4} />
        ))}
        {pts.map((p) => (
          <circle key={p.id} cx={p.x} cy={p.y} r={2.6} fill="#E8833A" stroke="#fff" strokeWidth={0.8}>
            <title>{p.name}</title>
          </circle>
        ))}
      </svg>
      <p className="mt-1 text-[11px] text-muted">經緯度示意圖（每 30° 一條格線）；要看海岸線與國界請開啟 3D 地球。</p>
    </section>
  )
}

/** 年度統計＋旅遊時間軸 */
export function TimelineTab({ visits, stats }: { visits: Visit[]; stats: Stats }) {
  const nav = useNavigate()
  const years = Object.keys(stats.byYear).sort().reverse()
  const byMonth = useMemo(() => {
    const m = new Map<string, Visit[]>()
    for (const v of [...visits].sort((a, b) => b.visitedAt - a.visitedAt)) {
      const k = v.localDate.slice(0, 7)
      m.set(k, [...(m.get(k) ?? []), v])
    }
    return [...m.entries()]
  }, [visits])
  if (!visits.length) return <p className="card mt-3 p-4 text-sm text-muted">還沒有插旗紀錄。</p>
  const max = Math.max(...years.map((y) => stats.byYear[y]))
  return (
    <>
      <section className="card mt-3 p-4">
        <h2 className="font-bold text-ocean">年度旅行</h2>
        <p className="text-[11px] text-muted">「旅行次數」：插旗日期相隔超過 2 天就算新的一趟</p>
        <ul className="mt-2 space-y-2">
          {years.map((y) => (
            <li key={y} className="text-sm">
              <div className="flex justify-between">
                <span className="font-bold text-ocean">{y}</span>
                <span className="text-muted">
                  旅行 <b className="text-ocean">{stats.tripsByYear[y] ?? 0}</b> 次・插旗 <b className="text-ocean">{stats.byYear[y]}</b> 面
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-black/5">
                <div className="h-full rounded-full bg-forest" style={{ width: `${(stats.byYear[y] / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-3" aria-label="旅遊時間軸">
        <ol className="relative ml-3 border-l-2 border-forest/30">
          {byMonth.map(([month, list]) => (
            <li key={month} className="mb-4 ml-4">
              <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full bg-sunset" />
              <p className="text-sm font-black text-ocean">{month.replace('-', ' 年 ')} 月</p>
              <ul className="mt-1 space-y-1">
                {list.map((v) => (
                  <li key={v.id}>
                    <button className="w-full rounded-xl bg-white/70 px-3 py-2 text-left text-sm" onClick={() => nav(`/visit/${v.id}`)}>
                      <span className="font-bold text-ocean">{v.attractionName}</span>
                      <span className="ml-2 text-xs text-muted">
                        {v.localDate.slice(5)}・{[v.countryName, v.city].filter(Boolean).join('・')}
                        {v.rating ? `・${'★'.repeat(v.rating)}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}

/** 旅行照片回顧（只顯示這台裝置上的照片） */
export function PhotosTab({ visits }: { visits: Visit[] }) {
  const nav = useNavigate()
  const [photos, setPhotos] = useState<VisitPhoto[] | null>(null)
  useEffect(() => {
    void allPhotos().then(setPhotos)
  }, [visits])
  const names = useMemo(() => Object.fromEntries(visits.map((v) => [v.id, v])), [visits])
  if (!photos) return <p className="mt-3 text-sm text-muted">載入中…</p>
  const list = photos.filter((p) => names[p.visitId])
  if (!list.length)
    return (
      <p className="card mt-3 flex items-center gap-2 p-4 text-sm text-muted">
        <ImageIcon size={18} /> 還沒有旅行照片。打開任一筆插旗紀錄即可加入照片。
      </p>
    )
  return (
    <ul className="mt-3 grid grid-cols-3 gap-1.5">
      {list.map((p) => (
        <li key={p.id}>
          <button className="relative block aspect-square w-full overflow-hidden rounded-xl" onClick={() => nav(`/visit/${p.visitId}`)}>
            <img src={p.dataUrl} alt={names[p.visitId].attractionName} className="h-full w-full object-cover" loading="lazy" />
            <span className="absolute inset-x-0 bottom-0 truncate bg-black/45 px-1.5 py-0.5 text-[10px] text-white">{names[p.visitId].attractionName}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
