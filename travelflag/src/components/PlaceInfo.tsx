import { useEffect, useState } from 'react'
import { MapPin, Navigation } from 'lucide-react'
import { OSM_ATTRIBUTION, reverseGeocode, type OsmAddress } from '../services/osm'
import type { Attraction } from '../lib/types'

/** 景點地址（OpenStreetMap）、GPS 座標、用地圖 App 導航 */
export default function PlaceInfo({ a }: { a: Attraction }) {
  const [addr, setAddr] = useState<OsmAddress | null | undefined>(a.address ? { label: a.address } : undefined)
  useEffect(() => {
    if (a.address) return setAddr({ label: a.address })
    setAddr(undefined)
    const ctl = new AbortController()
    reverseGeocode(a.lat, a.lon, ctl.signal)
      .then(setAddr)
      .catch((e: Error) => e.name !== 'AbortError' && setAddr(null))
    return () => ctl.abort()
  }, [a.address, a.lat, a.lon])

  const ll = `${a.lat.toFixed(6)},${a.lon.toFixed(6)}`
  return (
    <section className="card mt-3 p-3 text-sm" aria-label="地址與導航">
      <p className="flex gap-2 text-ocean">
        <MapPin size={16} className="mt-0.5 shrink-0 text-forest" />
        <span>
          {addr === undefined ? <span className="text-muted">正在查詢地址…</span> : addr ? addr.label : <span className="text-muted">查不到地址</span>}
          <span className="block text-xs text-muted">GPS {ll}</span>
        </span>
      </p>
      <div className="mt-2 flex gap-2">
        <a className="btn btn-ghost h-9 min-h-0 flex-1 px-2 text-sm" href={`https://maps.apple.com/?daddr=${ll}&q=${encodeURIComponent(a.title)}`} target="_blank" rel="noopener noreferrer">
          <Navigation size={15} /> Apple 地圖
        </a>
        <a className="btn btn-ghost h-9 min-h-0 flex-1 px-2 text-sm" href={`https://www.google.com/maps/dir/?api=1&destination=${ll}`} target="_blank" rel="noopener noreferrer">
          <Navigation size={15} /> Google 地圖
        </a>
      </div>
      {addr && <p className="mt-1 text-[11px] text-muted">地址資料 {OSM_ATTRIBUTION}</p>}
    </section>
  )
}
