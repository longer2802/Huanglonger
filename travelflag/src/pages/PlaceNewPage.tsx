import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft, Camera, Crosshair, House, Loader2, MapPin, MapPinPlus, X } from 'lucide-react'
import { useApp } from '../store/app'
import PlacePicker from '../components/PlacePicker'
import { processPhoto } from '../flags/image'
import { addPlace, placeToAttraction } from '../lib/repo'
import { validLatLon } from '../lib/geo'
import { locateOnce } from '../services/location'
import { KIND_LABEL } from '../services/attractions'
import { openAttraction } from '../components/ArrivalSheet'
import { geoErrorText } from '../components/geoText'
import { OSM_ATTRIBUTION, reverseGeocode } from '../services/osm'
import type { AttractionKind } from '../lib/types'

const KINDS: AttractionKind[] = ['home', 'landmark', 'temple', 'shrine', 'park', 'nature', 'mountain', 'coast', 'lake', 'historic', 'museum', 'building', 'district', 'other']
export const COUNTRIES: [string, string][] = [
  ['TW', '臺灣'], ['JP', '日本'], ['KR', '韓國'], ['CN', '中國'], ['HK', '香港'], ['MO', '澳門'], ['TH', '泰國'], ['VN', '越南'], ['SG', '新加坡'], ['MY', '馬來西亞'],
  ['PH', '菲律賓'], ['ID', '印尼'], ['US', '美國'], ['CA', '加拿大'], ['GB', '英國'], ['FR', '法國'], ['DE', '德國'], ['IT', '義大利'], ['ES', '西班牙'], ['CH', '瑞士'],
  ['AU', '澳洲'], ['NZ', '紐西蘭'], ['TR', '土耳其'], ['AE', '阿聯'], ['IN', '印度'],
]
const DEFAULT = { lat: 25.033964, lon: 121.564468 }

export default function PlaceNewPage() {
  const nav = useNavigate()
  const s = useApp()
  const [params] = useSearchParams()
  const homeMode = params.get('home') === '1'
  const [name, setName] = useState(() => (homeMode ? '我的家' : (params.get('name') ?? '').slice(0, 80)))
  const [kind, setKind] = useState<AttractionKind>(homeMode ? 'home' : 'landmark')
  const isHome = kind === 'home'
  const toggleHome = () => {
    if (isHome) {
      setKind('landmark')
      if (name === '我的家') setName('')
    } else {
      setKind('home')
      if (!name.trim()) setName('我的家')
    }
  }
  const [country, setCountry] = useState('TW')
  const [city, setCity] = useState('')
  const [note, setNote] = useState('')
  const [pos, setPos] = useState(() => (s.position ? { lat: +s.position.lat.toFixed(6), lon: +s.position.lon.toFixed(6) } : DEFAULT))
  const [photo, setPhoto] = useState<{ dataUrl: string; width: number; height: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [address, setAddress] = useState('')
  const [looking, setLooking] = useState(false)

  /** 依目前選的位置查地址（OpenStreetMap），自動填入國家與城市 */
  const lookup = async (p = pos) => {
    setLooking(true)
    try {
      const a = await reverseGeocode(p.lat, p.lon)
      if (!a) return s.notify('這個位置查不到地址', 'error')
      setAddress(a.label)
      if (a.countryCode) setCountry(COUNTRIES.some((c) => c[0] === a.countryCode) ? a.countryCode : '')
      if (a.city) setCity(a.city)
    } catch (e) {
      s.notify('查詢地址失敗：' + (e as Error).message, 'error')
    } finally {
      setLooking(false)
    }
  }

  const useHere = async () => {
    if (await locateOnce()) {
      const p = useApp.getState().position!
      const v = { lat: +p.lat.toFixed(6), lon: +p.lon.toFixed(6) }
      setPos(v)
      void lookup(v)
    } else s.notify(geoErrorText(useApp.getState().geoError), 'error')
  }
  const pick = async (f?: File) => {
    if (!f) return
    setErr(null)
    try {
      setPhoto(await processPhoto(f))
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const save = async (plant: boolean) => {
    if (!name.trim()) return setErr('請輸入地標名稱')
    if (!validLatLon(pos.lat, pos.lon)) return setErr('座標不正確')
    setBusy(true)
    try {
      const p = await addPlace({ name, lat: pos.lat, lon: pos.lon, kind, countryCode: country || undefined, countryName: COUNTRIES.find((c) => c[0] === country)?.[1], address: address || undefined, city: city.trim() || undefined, note, photo: photo?.dataUrl, photoWidth: photo?.width, photoHeight: photo?.height })
      openAttraction(placeToAttraction(p))
      s.notify(isHome ? '已設定我的家' : '已建立地標', 'ok')
      nav(plant ? '/plant?from=attraction' : '/attraction', { replace: true })
    } catch (e) {
      setErr('建立失敗：' + (e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page">
      <button className="btn btn-ghost -ml-2 h-10 min-h-0 px-3" onClick={() => nav(-1)}>
        <ArrowLeft size={18} /> 返回
      </button>
      <h1 className="mt-2 flex items-center gap-2 text-2xl font-black text-ocean">
        {isHome ? <House size={24} /> : <MapPinPlus size={24} />} {isHome ? '設定我的家' : '建立自己的地標'}
      </h1>
      <p className="mt-1 text-sm text-muted">找不到的地方，可以自己建立：取個名字、對準位置、放上自己的照片，再插上旗子。地標只存在這台裝置，會包含在 JSON 備份中。</p>

      <button type="button" role="switch" aria-checked={isHome} onClick={toggleHome} className={`card mt-4 flex w-full items-center gap-3 p-4 text-left ${isHome ? 'ring-2 ring-sunset' : ''}`}>
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${isHome ? 'bg-sunset text-white' : 'bg-sunset/15 text-sunset'}`}>
          <House size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-ocean">這是我的家</span>
          <span className="block text-xs text-muted">標示成「我的家」，在清單、景點頁和插旗清單用房子圖示顯示。</span>
        </span>
        <span className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition ${isHome ? 'bg-sunset' : 'bg-black/15'}`}>
          <span className={`block h-6 w-6 rounded-full bg-white shadow transition ${isHome ? 'translate-x-5' : ''}`} />
        </span>
      </button>
      {isHome && (
        <p className="mt-2 rounded-xl bg-ocean/[.05] p-3 text-xs leading-relaxed text-muted">
          隱私：「我的家」這個地標和地址只存在這台裝置，不會上傳；分享卡只會出現名稱「{name.trim() || '我的家'}」，不會出現地址或座標。在家插旗的旅行紀錄會含位置，若你有登入雲端同步，只會同步到你自己的帳號。建議在家裡按「用目前位置」定位最準。
        </p>
      )}

      <section className="card mt-4 p-4">
        <label className="block text-sm font-bold text-ocean">
          地標名稱
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={isHome ? '例如：我的家、臺南老家' : '例如：阿嬤家的老榕樹'} className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-base font-normal text-ink" />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="text-sm font-bold text-ocean">
            類型
            <select value={kind} onChange={(e) => setKind(e.target.value as AttractionKind)} className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-2 text-base font-normal text-ink">
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold text-ocean">
            國家／地區
            <select value={country} onChange={(e) => setCountry(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-2 text-base font-normal text-ink">
              {COUNTRIES.map(([c, n]) => (
                <option key={c} value={c}>
                  {n}
                </option>
              ))}
              <option value="">其他</option>
            </select>
          </label>
        </div>
        <label className="mt-3 block text-sm font-bold text-ocean">
          城市（可略過）
          <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={40} placeholder="例如：臺南市" className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-base font-normal text-ink" />
        </label>
      </section>

      <section className="card mt-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-ocean">位置</h2>
          <button className="btn btn-ghost h-9 min-h-0 px-3 text-sm" onClick={useHere} disabled={s.locating}>
            {s.locating ? <Loader2 size={16} className="animate-spin" /> : <Crosshair size={16} />} 用目前位置
          </button>
        </div>
        <p className="mt-1 text-xs text-muted">拖動地圖，讓中央的十字對準地標。</p>
        <PlacePicker value={pos} onChange={(v) => (setPos(v), setAddress(''))} />
        <button className="btn btn-ghost mt-2 h-9 min-h-0 w-full text-sm" onClick={() => void lookup()} disabled={looking}>
          {looking ? <Loader2 size={16} className="animate-spin" /> : <MapPin size={16} />} 依位置填入地址、國家與城市
        </button>
        {address && (
          <p className="mt-2 text-sm text-ocean">
            {address}
            <span className="block text-[11px] text-muted">地址資料 {OSM_ATTRIBUTION}</span>
          </p>
        )}
      </section>

      <section className="card mt-3 p-4">
        <h2 className="font-bold text-ocean">照片（可略過）</h2>
        {photo ? (
          <div className="relative mt-2">
            <img src={photo.dataUrl} alt="地標照片預覽" className="max-h-64 w-full rounded-2xl object-cover" />
            <button className="absolute top-2 right-2 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white" aria-label="移除照片" onClick={() => setPhoto(null)}>
              <X size={18} />
            </button>
          </div>
        ) : (
          <label className="mt-2 flex h-28 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-black/15 text-sm font-semibold text-muted">
            <Camera size={20} /> 從相簿選擇或拍照
            <input type="file" accept="image/*" aria-label="選擇地標照片" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
        )}
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} placeholder="簡單介紹（可略過）" aria-label="地標介紹" className="mt-3 w-full rounded-xl border border-black/10 bg-white p-3 text-base" />
      </section>

      {err && (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {err}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="btn btn-ghost" disabled={busy} onClick={() => void save(false)}>
          只建立地標
        </button>
        <button className="btn btn-primary" disabled={busy} onClick={() => void save(true)}>
          {busy && <Loader2 size={18} className="animate-spin" />} 建立並插旗
        </button>
      </div>
    </main>
  )
}
