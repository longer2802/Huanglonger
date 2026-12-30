'use client'
import { useId, useRef, useState } from 'react'
import { LocateFixed, Loader2, MapPin } from 'lucide-react'
import type { NamedPlace } from '@/lib/store'

interface Hit {
  name: string
  detail: string
  lat: number
  lon: number
}

/** 地點輸入：打字搜尋（OpenStreetMap；開頭加縣市可縮小範圍，例如「高雄瓦城」）或使用目前 GPS 位置 */
export default function PlaceInput({ label, value, onChange, allowGps }: { label: string; value: NamedPlace | null; onChange: (p: NamedPlace | null) => void; allowGps?: boolean }) {
  const id = useId()
  const [text, setText] = useState(value?.name ?? '')
  const [hits, setHits] = useState<Hit[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const search = (q: string) => {
    clearTimeout(timer.current)
    if (q.trim().length < 2) return setHits([])
    timer.current = setTimeout(async () => {
      setBusy(true)
      setMsg(null)
      try {
        const r = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`)
        const j = await r.json()
        if (!r.ok) throw new Error(j.error)
        setHits(j.places)
        setOpen(true)
        if (!j.places.length) setMsg('找不到這個地點，換個說法試試（例如：高雄瓦城、台中車站、台北市政府）')
      } catch (e) {
        setMsg((e as Error).message || '地址搜尋暫時無法使用')
      } finally {
        setBusy(false)
      }
    }, 600)
  }

  const gps = () => {
    if (!navigator.geolocation) return setMsg('這個瀏覽器不支援定位，請直接輸入地點')
    setBusy(true)
    setMsg(null)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setBusy(false)
        onChange({ name: '目前位置', lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5) })
      },
      (e) => {
        setBusy(false)
        setMsg(e.code === e.PERMISSION_DENIED ? '你沒有允許定位，請直接輸入地點（之後可在瀏覽器設定開啟）' : '暫時無法取得位置，請直接輸入地點')
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block text-sm font-bold sub">
        {label}
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 sub" size={20} aria-hidden />
          <input
            id={id}
            className="field pl-10"
            value={value ? value.name : text}
            placeholder="地址、地標或店名（例：高雄瓦城）"
            autoComplete="off"
            role="combobox"
            aria-expanded={open && hits.length > 0}
            aria-controls={`${id}-list`}
            onChange={(e) => {
              setText(e.target.value)
              if (value) onChange(null)
              search(e.target.value)
            }}
            onFocus={() => hits.length && setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 200)}
          />
          {busy && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin sub" size={20} aria-label="搜尋中" />}
        </div>
        {allowGps && (
          <button type="button" className="btn btn-ghost w-12 !px-0" onClick={gps} aria-label="使用目前位置">
            <LocateFixed size={22} />
          </button>
        )}
      </div>
      {open && hits.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="card absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto p-1 shadow-lg">
          {hits.map((h, i) => (
            <li key={i} role="option" aria-selected={false}>
              <button
                type="button"
                className="w-full rounded-lg px-3 py-2.5 text-left hover:bg-black/5"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange({ name: h.name, lat: h.lat, lon: h.lon })
                  setOpen(false)
                }}
              >
                <span className="block font-bold">{h.name}</span>
                <span className="block truncate text-sm sub">{h.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && (
        <p className="mt-1 text-sm text-bad" role="status">
          {msg}
        </p>
      )}
    </div>
  )
}
