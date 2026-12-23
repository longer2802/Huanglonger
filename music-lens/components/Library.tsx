'use client'
import { dropTrans } from '@/lib/transCache'
import { useCallback, useEffect, useState } from 'react'
import { Download, Heart, Trash2 } from 'lucide-react'
import { exportAll, getDB, type Song } from '@/lib/db'
import { fromSaved, type Current } from '@/lib/open'
import { Btn, Sheet } from './ui'

export default function Library({ onOpen, toast }: { onOpen: (c: Current) => void; toast: (m: string) => void }) {
  const [songs, setSongs] = useState<Song[] | null>(null)
  const [confirm, setConfirm] = useState(false)

  const load = useCallback(async () => {
    try {
      setSongs(await getDB().songs.orderBy('updatedAt').reverse().toArray())
    } catch {
      setSongs([])
      toast('無法讀取本機資料（可能是無痕模式）')
    }
  }, [toast])
  useEffect(() => {
    void load()
  }, [load])

  const favs = songs?.filter((s) => s.favorite) ?? []
  const recent = songs?.filter((s) => !s.favorite).slice(0, 20) ?? []

  const doExport = async () => {
    const blob = new Blob([await exportAll()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `music-lens-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  const remove = async (id: string) => {
    await getDB().songs.delete(id)
    void load()
  }
  const clearAll = async () => {
    await getDB().songs.clear()
    await dropTrans()
    setConfirm(false)
    toast('已清除所有收藏與紀錄')
    void load()
  }

  const Row = ({ s }: { s: Song }) => (
    <li className="flex items-center">
      <button type="button" className="flex-1 min-w-0 text-left px-4 py-3 active:bg-panel2" onClick={async () => onOpen(await fromSaved(s))}>
        <p className="font-medium truncate">{s.title}</p>
        <p className="text-[13px] text-dim truncate">
          {s.artist}
          {s.lyrics?.length ? '・可離線' : ''}
          {s.offsetSec ? `・校正 ${s.offsetSec > 0 ? '+' : ''}${s.offsetSec}s` : ''}
        </p>
      </button>
      <button type="button" aria-label={`刪除 ${s.title}`} onClick={() => void remove(s.id)} className="p-3 text-faint">
        <Trash2 size={18} />
      </button>
    </li>
  )

  return (
    <div className="px-5 safe-top">
      <header className="pt-4 pb-3">
        <h1 className="text-[28px] font-bold tracking-tight">收藏</h1>
        <p className="text-dim text-[14px]">資料只存在這支手機的瀏覽器裡</p>
      </header>

      {songs === null ? null : favs.length === 0 && recent.length === 0 ? (
        <div className="py-16 text-center text-dim">
          <Heart size={40} className="mx-auto mb-3 text-faint" />
          <p>還沒有收藏</p>
          <p className="text-[13px] text-faint mt-1">在歌詞畫面點右上角的愛心即可收藏</p>
        </div>
      ) : (
        <>
          {favs.length > 0 && (
            <section aria-label="我的收藏">
              <h2 className="text-[13px] text-dim mb-2">我的收藏（{favs.length}）</h2>
              <ul className="divide-y divide-line rounded-2xl bg-panel border border-line overflow-hidden">
                {favs.map((s) => (
                  <Row key={s.id} s={s} />
                ))}
              </ul>
            </section>
          )}
          {recent.length > 0 && (
            <section className="mt-5" aria-label="最近開啟">
              <h2 className="text-[13px] text-dim mb-2">最近開啟</h2>
              <ul className="divide-y divide-line rounded-2xl bg-panel border border-line overflow-hidden">
                {recent.map((s) => (
                  <Row key={s.id} s={s} />
                ))}
              </ul>
            </section>
          )}
          <div className="grid grid-cols-2 gap-2 mt-6">
            <Btn variant="soft" onClick={doExport}>
              <Download size={18} />
              匯出備份
            </Btn>
            <Btn variant="danger" onClick={() => setConfirm(true)}>
              <Trash2 size={18} />
              全部清除
            </Btn>
          </div>
        </>
      )}

      {confirm && (
        <Sheet title="清除所有資料？" onClose={() => setConfirm(false)}>
          <p className="text-[14px] text-dim">會刪除這支手機上的所有收藏、最近紀錄、時間校正與匯入的歌詞，無法復原。建議先匯出備份。</p>
          <div className="flex gap-2 mt-4">
            <Btn variant="soft" className="flex-1" onClick={() => setConfirm(false)}>
              取消
            </Btn>
            <Btn variant="danger" className="flex-1" onClick={clearAll}>
              確認清除
            </Btn>
          </div>
        </Sheet>
      )}
    </div>
  )
}
