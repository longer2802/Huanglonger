import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ArrowLeft, Camera, ExternalLink, Loader2, Save, Star, Trash2, X } from 'lucide-react'
import FlagImage from '../components/FlagImage'
import { useData, refreshData } from '../hooks/useData'
import { addPhoto, deletePhoto, deleteVisit, getVisit, listPhotos, updateVisit } from '../lib/repo'
import { processPhoto } from '../flags/image'
import { useApp } from '../store/app'
import { KIND_LABEL } from '../services/attractions'
import type { Visit, VisitPhoto } from '../lib/types'

export default function VisitPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const notify = useApp((s) => s.notify)
  const { flags, flagMap, assets } = useData()
  const [v, setV] = useState<Visit | null | undefined>(undefined)
  const [note, setNote] = useState('')
  const [flagId, setFlagId] = useState('')
  const [rating, setRating] = useState(0)
  const [date, setDate] = useState('')
  const [photos, setPhotos] = useState<VisitPhoto[]>([])
  const [uploading, setUploading] = useState(false)
  const [viewing, setViewing] = useState<VisitPhoto | null>(null)

  useEffect(() => {
    void getVisit(id).then((x) => {
      setV(x ?? null)
      setNote(x?.note ?? '')
      setFlagId(x?.flagId ?? '')
      setRating(x?.rating ?? 0)
      setDate(x?.localDate ?? '')
    })
    void listPhotos(id).then(setPhotos)
  }, [id])

  if (v === undefined) return <main className="page text-muted">載入中…</main>
  if (v === null)
    return (
      <main className="page text-center">
        <p className="mt-20 font-bold text-ocean">找不到這筆紀錄</p>
        <button className="btn btn-primary mt-4" onClick={() => nav('/passport')}>
          回旅遊成就
        </button>
      </main>
    )

  const save = async () => {
    const patch: Parameters<typeof updateVisit>[1] = { note: note.trim() || undefined, flagId, rating: rating || undefined }
    // 只有手動補登的紀錄可以改日期（GPS 抵達的日期是當時的實際時間）
    if (v.visitType !== 'gps' && /^\d{4}-\d{2}-\d{2}$/.test(date) && date !== v.localDate) {
      if (date > new Date().toISOString().slice(0, 10)) return notify('日期不能在未來', 'error')
      Object.assign(patch, { localDate: date, visitedAt: new Date(`${date}T12:00:00`).getTime() })
    }
    await updateVisit(v.id, patch)
    setV({ ...v, ...patch })
    refreshData()
    notify('已儲存', 'ok')
  }
  const onPhotos = async (files: FileList | null) => {
    if (!files?.length) return
    setUploading(true)
    try {
      for (const f of [...files].slice(0, 10)) {
        await addPhoto(v.id, await processPhoto(f))
      }
      setPhotos(await listPhotos(v.id))
      refreshData()
    } catch (e) {
      notify((e as Error).message, 'error')
    } finally {
      setUploading(false)
    }
  }
  const removePhoto = async (p: VisitPhoto) => {
    if (!confirm('確定刪除這張照片？')) return
    await deletePhoto(p.id)
    setPhotos(await listPhotos(v.id))
    setViewing(null)
  }
  const remove = async () => {
    if (!confirm(`確定刪除「${v.attractionName}」的插旗紀錄？`)) return
    await deleteVisit(v.id)
    refreshData()
    notify('已刪除紀錄')
    nav('/passport')
  }

  return (
    <main className="page">
      <button className="btn btn-ghost -ml-2 h-10 min-h-0 px-3" onClick={() => nav(-1)}>
        <ArrowLeft size={18} /> 返回
      </button>
      <div className="mt-3 flex items-center gap-4">
        {flagMap[flagId] && <FlagImage design={flagMap[flagId].design} assets={assets} className="h-24 w-28 object-contain" />}
        <div className="min-w-0">
          <h1 className="text-2xl font-black text-ocean">{v.attractionName}</h1>
          {v.localName && v.localName !== v.attractionName && <p className="text-sm text-muted" lang="ja">{v.localName}</p>}
          <p className="mt-1 text-sm text-muted">{[v.countryName, v.adminRegion, v.city !== v.adminRegion ? v.city : undefined].filter(Boolean).join('・')}</p>
        </div>
      </div>
      <dl className="card mt-4 grid grid-cols-2 gap-3 p-4 text-sm">
        <div>
          <dt className="text-xs text-muted">日期</dt>
          <dd className="font-bold text-ocean">
            {v.visitType === 'gps' ? (
              v.localDate
            ) : (
              <input type="date" aria-label="旅遊日期" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} className="w-full rounded-lg border border-black/10 bg-white px-2 py-1 text-sm" />
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">紀錄方式</dt>
          <dd className={`font-bold ${v.visitType === 'gps' ? 'text-forest' : 'text-ocean'}`}>{v.visitType === 'gps' ? `GPS 抵達${v.accuracy ? `（±${v.accuracy}m）` : ''}` : '手動補登'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">類型</dt>
          <dd className="font-bold text-ocean">{(v.kinds ?? []).map((k) => KIND_LABEL[k]).join('・') || '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">座標</dt>
          <dd className="font-bold text-ocean">
            {v.latitude.toFixed(4)}, {v.longitude.toFixed(4)}
          </dd>
        </div>
      </dl>
      {v.sourceUrl && (
        <a href={v.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-forest underline">
          維基百科條目 <ExternalLink size={13} />
        </a>
      )}
      <section className="card mt-4 p-4" aria-label="旅行照片">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-ocean">照片（{photos.length}）</p>
          <label className={`btn btn-ghost h-10 min-h-0 cursor-pointer px-3 text-sm ${uploading ? 'pointer-events-none opacity-60' : ''}`}>
            {uploading ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />} 加入照片
            <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple className="sr-only" onChange={(e) => { void onPhotos(e.target.files); e.target.value = '' }} />
          </label>
        </div>
        {photos.length > 0 ? (
          <ul className="mt-2 grid grid-cols-3 gap-1.5">
            {photos.map((p) => (
              <li key={p.id}>
                <button className="block aspect-square w-full overflow-hidden rounded-xl" onClick={() => setViewing(p)} aria-label="放大照片">
                  <img src={p.dataUrl} alt="" className="h-full w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-xs text-muted">照片會壓縮後存在這台裝置（不會上傳），記得定期匯出備份。</p>
        )}
      </section>
      {viewing && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4" role="dialog" aria-label="照片" style={{ paddingTop: 'calc(var(--safe-t) + 12px)', paddingBottom: 'calc(var(--safe-b) + 12px)' }}>
          <div className="flex justify-between">
            <button className="btn btn-ghost h-10 min-h-0 bg-white/10 px-3 text-sm text-white" onClick={() => void removePhoto(viewing)}>
              <Trash2 size={16} /> 刪除
            </button>
            <button className="btn btn-ghost h-10 min-h-0 bg-white/10 px-3 text-white" onClick={() => setViewing(null)} aria-label="關閉">
              <X size={18} />
            </button>
          </div>
          <img src={viewing.dataUrl} alt="" className="m-auto max-h-[80vh] max-w-full object-contain" />
        </div>
      )}
      <section className="card mt-4 p-4">
        <p className="text-sm font-bold text-ocean">評分</p>
        <div className="mt-1 flex gap-1" role="radiogroup" aria-label="評分">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} 顆星`} onClick={() => setRating(rating === n ? 0 : n)} className="grid h-11 w-11 place-items-center">
              <Star size={26} className={n <= rating ? 'fill-sunset text-sunset' : 'text-black/20'} />
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm font-bold text-ocean">換一面旗</p>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {flags.map((f) => (
            <button key={f.id} aria-pressed={flagId === f.id} onClick={() => setFlagId(f.id)} className={`shrink-0 rounded-xl border-2 p-1 ${flagId === f.id ? 'border-sunset' : 'border-transparent bg-black/[.03]'}`}>
              <FlagImage design={f.design} assets={assets} className="h-12 w-14 object-contain" alt={f.name} />
            </button>
          ))}
        </div>
        <label className="mt-3 block text-sm font-bold text-ocean">
          心得筆記
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={4000} className="mt-1 w-full rounded-xl border border-black/10 bg-white p-3 text-base font-normal" />
        </label>
        <div className="mt-3 flex gap-2">
          <button className="btn btn-primary flex-1" onClick={save}>
            <Save size={18} /> 儲存
          </button>
          <button className="btn btn-ghost text-red-700" onClick={remove} aria-label="刪除紀錄">
            <Trash2 size={18} />
          </button>
        </div>
      </section>
    </main>
  )
}
