'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Trash2 } from 'lucide-react'
import { clearAll, deleteTrip, listHistory, listTrips, type HistoryItem, type SavedTrip } from '@/lib/store'
import { mdhm } from '@/lib/time'

const link = (o: { lat: number; lon: number; name: string }, d: { lat: number; lon: number; name: string }) => `/?o=${o.lat},${o.lon}&d=${d.lat},${d.lon}&on=${encodeURIComponent(o.name)}&dn=${encodeURIComponent(d.name)}`

export default function Saved() {
  const [trips, setTrips] = useState<SavedTrip[]>([])
  const [hist, setHist] = useState<HistoryItem[]>([])
  const reload = () => {
    listTrips().then(setTrips)
    listHistory().then(setHist)
  }
  useEffect(reload, [])
  return (
    <main className="page">
      <h1 className="text-2xl font-black">我的收藏</h1>
      <p className="mt-1 text-sm sub">只存在這台裝置，不會上傳；不儲存 GPS 軌跡。</p>
      <section className="mt-4">
        <h2 className="text-lg font-black">常用行程</h2>
        {!trips.length && <p className="card mt-2 p-4 sub">還沒有收藏。分析路線後按「儲存」就會出現在這裡。</p>}
        <ul className="mt-2 space-y-2">
          {trips.map((t) => (
            <li key={t.id} className="card flex items-center gap-2 p-3">
              <Link href={link(t.origin, t.dest)} className="min-w-0 flex-1">
                <span className="block font-bold">{t.title}</span>
                <span className="text-sm text-hwgreen">一鍵帶入重新分析</span>
              </Link>
              <Link href={link(t.dest, t.origin)} className="chip">
                反向
              </Link>
              <button type="button" className="btn btn-ghost w-12 !px-0" aria-label={`刪除 ${t.title}`} onClick={() => deleteTrip(t.id).then(reload)}>
                <Trash2 size={20} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-5">
        <h2 className="text-lg font-black">查詢紀錄</h2>
        {!hist.length && <p className="card mt-2 p-4 sub">沒有紀錄。</p>}
        <ul className="mt-2 space-y-2">
          {hist.map((h) => (
            <li key={h.id}>
              <Link href={link(h.origin, h.dest)} className="card flex items-center justify-between p-3">
                <span className="font-bold">
                  {h.origin.name} → {h.dest.name}
                </span>
                <span className="text-sm sub">{mdhm(h.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <button
        type="button"
        className="btn btn-ghost mt-6 w-full text-bad"
        onClick={async () => {
          if (!confirm('要清除這台裝置上國道先知的所有個人資料嗎？（常用行程、查詢紀錄、最近分析）')) return
          await clearAll()
          reload()
        }}
      >
        <Trash2 size={20} aria-hidden /> 清除所有個人資料
      </button>
    </main>
  )
}
