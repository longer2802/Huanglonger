import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ArrowLeft, ExternalLink, Save, Trash2 } from 'lucide-react'
import FlagImage from '../components/FlagImage'
import { useData, refreshData } from '../hooks/useData'
import { deleteVisit, getVisit, updateVisit } from '../lib/repo'
import { useApp } from '../store/app'
import { KIND_LABEL } from '../services/attractions'
import type { Visit } from '../lib/types'

export default function VisitPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const notify = useApp((s) => s.notify)
  const { flags, flagMap, assets } = useData()
  const [v, setV] = useState<Visit | null | undefined>(undefined)
  const [note, setNote] = useState('')
  const [flagId, setFlagId] = useState('')

  useEffect(() => {
    void getVisit(id).then((x) => {
      setV(x ?? null)
      setNote(x?.note ?? '')
      setFlagId(x?.flagId ?? '')
    })
  }, [id])

  if (v === undefined) return <main className="page text-muted">載入中…</main>
  if (v === null)
    return (
      <main className="page text-center">
        <p className="mt-20 font-bold text-ocean">找不到這筆紀錄</p>
        <button className="btn btn-primary mt-4" onClick={() => nav('/passport')}>
          回旅行護照
        </button>
      </main>
    )

  const save = async () => {
    await updateVisit(v.id, { note: note.trim() || undefined, flagId })
    refreshData()
    notify('已儲存', 'ok')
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
          <dd className="font-bold text-ocean">{v.localDate}</dd>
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
      <section className="card mt-4 p-4">
        <p className="text-sm font-bold text-ocean">換一面旗</p>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {flags.map((f) => (
            <button key={f.id} aria-pressed={flagId === f.id} onClick={() => setFlagId(f.id)} className={`shrink-0 rounded-xl border-2 p-1 ${flagId === f.id ? 'border-sunset' : 'border-transparent bg-black/[.03]'}`}>
              <FlagImage design={f.design} assets={assets} className="h-12 w-14 object-contain" alt={f.name} />
            </button>
          ))}
        </div>
        <label className="mt-3 block text-sm font-bold text-ocean">
          筆記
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
