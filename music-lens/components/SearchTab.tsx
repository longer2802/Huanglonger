'use client'
import { useEffect, useRef, useState } from 'react'
import { FileUp, Loader2, Search } from 'lucide-react'
import { formatTime } from '@/lib/lrc'
import { alignSnippet, RETURN_LEAD_SEC } from '@/lib/align'
import { type Incoming, saveShortcutDebug } from '@/lib/incoming'
import { newClock } from '@/lib/sync'
import { type LrcRecord, pickBest, scoreRecord } from '@/lib/match'
import { fromImport, fromRecord, type Current } from '@/lib/open'
import { LRCLIB_ENABLED, lrclibSearch } from '@/lib/services'
import { Btn, Card, Note, Sheet } from './ui'

export default function SearchTab({ onOpen, toast, incoming, onIncomingDone }: { onOpen: (c: Current) => void; toast: (m: string) => void; incoming?: Incoming | null; onIncomingDone?: () => void }) {
  const [title, setTitle] = useState(incoming?.title ?? '')
  const [artist, setArtist] = useState(incoming?.artist ?? '')
  const [results, setResults] = useState<LrcRecord[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [paste, setPaste] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const search = async (e?: React.FormEvent, opts?: { title: string; artist?: string; free?: string; snippet?: string; autoOpen?: boolean; viaShortcut?: boolean; resync?: boolean; heard?: string; badShortcut?: boolean }) => {
    e?.preventDefault()
    const t = (opts?.title ?? title).trim()
    const a = (opts ? opts.artist ?? '' : artist).trim()
    if (!t) return setError('請輸入歌名')
    setError('')
    setLoading(true)
    try {
      let list = await lrclibSearch(opts?.free ? { title: t, free: opts.free } : { title: t, artist: a || undefined })
      // 自動帶入時找不到：改只用歌名再找一次（歌手寫法常跟資料庫不同）
      if (opts?.autoOpen && !opts.free && a && !list.some((r) => r.syncedLyrics || r.plainLyrics)) list = await lrclibSearch({ title: t })
      const q = { title: t, artist: a || undefined }
      list.sort((x, y) => scoreRecord(y, q) - scoreRecord(x, q))
      setResults(list.slice(0, 20))
      if (opts?.autoOpen) {
        const best = opts.free ? list.find((r) => r.syncedLyrics) ?? null : pickBest(list, q)
        if (best) {
          const c = fromRecord(best)
          if (opts.snippet) {
            // Shazam 有給歌詞片段：找到那句，從那句開始＋回到 App 經過的時間，立即同步
            const idx = c.synced ? alignSnippet(c.lines, opts.snippet) : -1
            saveShortcutDebug({ matchedLine: idx >= 0 ? c.lines[idx].text : null })
            const base = { resync: opts.resync, heard: opts.heard, snippet: opts.snippet, badShortcut: opts.badShortcut }
            if (idx >= 0) {
              const now = performance.now()
              c.startClock = newClock(c.lines[idx].time + RETURN_LEAD_SEC + now / 1000, true, now)
              c.syncInfo = { ...base, kind: 'matched', lineIndex: idx, lineTime: c.lines[idx].time }
            } else c.syncInfo = { ...base, kind: 'nomatch' }
          } else if (opts.viaShortcut && c.synced) {
            // 捷徑沒有傳回歌詞片段：無法知道唱到哪，明確告知（顯示在播放器上方，不會一閃而過）
            c.syncInfo = { kind: 'nosnippet', resync: opts.resync, heard: opts.heard, badShortcut: opts.badShortcut }
          }
          onOpen(c)
        } else if (list.length) toast('找到幾個可能的版本，請選一個')
        else if (opts.viaShortcut) toast(`LRCLIB 找不到「${opts.heard ?? t}」的歌詞`)
      }
    } catch (err) {
      const s = (err as { status?: number }).status
      setResults(null)
      setError(!navigator.onLine ? '目前離線，無法搜尋。收藏中的歌曲資訊仍可查看。' : s === 429 ? '搜尋太頻繁，請稍等一下再試。' : '歌詞服務暫時無法使用，請稍後再試，或匯入自己的 LRC 檔。')
    } finally {
      setLoading(false)
    }
  }

  // 從 iPhone 捷徑或 Android 分享帶入：自動搜尋，找到最符合的版本就直接開啟
  const handled = useRef(false)
  useEffect(() => {
    if (!incoming || handled.current) return
    handled.current = true
    void search(undefined, { title: incoming.title, artist: incoming.artist, free: incoming.free, snippet: incoming.snippet, autoOpen: true, viaShortcut: incoming.from === 'shortcut', resync: incoming.resync, badShortcut: incoming.badShortcut, heard: incoming.free ?? [incoming.title, incoming.artist].filter(Boolean).join(' by ') }).finally(() => onIncomingDone?.())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming])

  const onFile = async (f: File | undefined) => {
    if (!f) return
    if (f.size > 512_000) return toast('檔案太大（上限 500 KB）')
    const text = await f.text()
    const c = fromImport(text, f.name)
    if (!c.lines.length) return toast('讀不到歌詞內容')
    onOpen(c)
  }

  return (
    <div className="px-5 safe-top">
      <header className="pt-4 pb-3">
        <h1 className="text-[28px] font-bold tracking-tight">搜尋</h1>
        <p className="text-dim text-[14px]">輸入歌名與歌手，找同步歌詞</p>
      </header>

      {LRCLIB_ENABLED ? (
        <form onSubmit={search} className="space-y-2" role="search">
          <label className="block">
            <span className="sr-only">歌名</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="歌名（必填）" enterKeyHint="search" className="w-full min-h-12 rounded-xl bg-panel border border-line px-4 text-[16px] placeholder:text-faint" />
          </label>
          <label className="block">
            <span className="sr-only">歌手</span>
            <input value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="歌手（選填，填了更準）" enterKeyHint="search" className="w-full min-h-12 rounded-xl bg-panel border border-line px-4 text-[16px] placeholder:text-faint" />
          </label>
          <Btn variant="primary" className="w-full" disabled={loading} onClick={() => void search()}>
            {loading ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
            搜尋歌詞
          </Btn>
        </form>
      ) : (
        <Card>
          <Note>線上歌詞搜尋目前未開放，你可以匯入自己的 LRC 歌詞檔。</Note>
        </Card>
      )}
      {error && <p className="mt-3 text-[14px] text-bad">{error}</p>}

      {results && (
        <section className="mt-4" aria-label="搜尋結果">
          {results.length === 0 ? (
            <p className="text-dim text-[14px] py-6 text-center">找不到符合的歌詞。可以換個寫法（例如英文原名），或匯入 LRC 檔。</p>
          ) : (
            <ul className="divide-y divide-line rounded-2xl bg-panel border border-line overflow-hidden">
              {results.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => onOpen(fromRecord(r))} className="w-full text-left px-4 py-3 active:bg-panel2">
                    <p className="font-medium truncate">{r.trackName}</p>
                    <p className="text-[13px] text-dim truncate">
                      {r.artistName}
                      {r.albumName ? `・${r.albumName}` : ''}
                    </p>
                    <p className="mt-1 flex gap-2 text-[11px]">
                      {r.duration ? <span className="text-faint">{formatTime(r.duration)}</span> : null}
                      {r.syncedLyrics ? <span className="text-teal">同步歌詞</span> : r.plainLyrics ? <span className="text-warn">純文字歌詞</span> : null}
                      {r.instrumental && <span className="text-faint">純音樂</span>}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[12px] text-faint text-center">歌詞來源：LRCLIB 社群資料庫，著作權屬原權利人</p>
        </section>
      )}

      <section className="mt-6">
        <h2 className="text-[15px] font-semibold mb-2">匯入自己的歌詞</h2>
        <div className="grid grid-cols-2 gap-2">
          <Btn variant="soft" onClick={() => fileRef.current?.click()}>
            <FileUp size={18} />
            選擇 LRC 檔
          </Btn>
          <Btn variant="soft" onClick={() => setPaste('')}>
            貼上歌詞
          </Btn>
        </div>
        <input ref={fileRef} type="file" accept=".lrc,.txt,text/plain" className="hidden" aria-label="LRC 檔案" onChange={(e) => void onFile(e.target.files?.[0])} />
        <Note>支援標準 LRC 與雙語 LRC（同一時間標籤的第二行視為翻譯）。匯入的歌詞只存在你的手機。</Note>
      </section>

      {paste !== null && (
        <Sheet title="貼上 LRC 或歌詞" onClose={() => setPaste(null)}>
          <textarea
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            aria-label="歌詞內容"
            placeholder={'[00:12.00]第一句歌詞\n[00:17.50]第二句歌詞'}
            className="w-full h-56 rounded-xl bg-panel2 border border-line p-3 text-[14px] font-mono"
          />
          <div className="flex gap-2 mt-3">
            <Btn variant="soft" className="flex-1" onClick={() => setPaste(null)}>
              取消
            </Btn>
            <Btn
              variant="primary"
              className="flex-1"
              onClick={() => {
                const c = fromImport(paste, '貼上的歌詞')
                if (!c.lines.length) return toast('沒有讀到歌詞')
                setPaste(null)
                onOpen(c)
              }}
            >
              開啟
            </Btn>
          </div>
        </Sheet>
      )}
    </div>
  )
}
