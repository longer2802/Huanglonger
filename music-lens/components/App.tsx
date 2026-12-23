'use client'
import { useCallback, useEffect, useState } from 'react'
import { Heart, Mic, Search, Settings } from 'lucide-react'
import { upsertSong } from '@/lib/db'
import { type Incoming, readIncoming, readShortcutStatus, saveShortcutDebug } from '@/lib/incoming'
import type { Current } from '@/lib/open'
import { fetchStatus, type ServerStatus } from '@/lib/recorder'
import Library from './Library'
import Listen from './Listen'
import Player from './Player'
import SearchTab from './SearchTab'
import SettingsTab from './SettingsTab'

type Tab = 'listen' | 'search' | 'library' | 'settings'
const TABS: { id: Tab; label: string; Icon: typeof Mic }[] = [
  { id: 'listen', label: '聽歌', Icon: Mic },
  { id: 'search', label: '搜尋', Icon: Search },
  { id: 'library', label: '收藏', Icon: Heart },
  { id: 'settings', label: '設定', Icon: Settings },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('listen')
  const [current, setCurrent] = useState<Current | null>(null)
  const [status, setStatus] = useState<ServerStatus | null>(null)
  const [msg, setMsg] = useState('')
  const [incoming, setIncoming] = useState<Incoming | null>(null)

  useEffect(() => {
    const sc = readShortcutStatus(window.location.search)
    if (sc) {
      history.replaceState(null, '', '/')
      window.setTimeout(() => toast(sc === 'cancel' ? '已取消辨識' : '捷徑執行失敗，請確認捷徑名稱是「聽歌懂歌」'), 300)
    }
    const qs = new URLSearchParams(window.location.search)
    if (qs.get('from') === 'shortcut') {
      const inc0 = readIncoming(window.location.search)
      saveShortcutDebug({ at: new Date().toISOString(), raw: qs.get('result'), snippet: inc0?.snippet ?? null, matchedLine: null })
    }
    const inc = readIncoming(window.location.search)
    if (inc && qs.get('resync') === '1') inc.resync = true
    if (inc) {
      setIncoming(inc)
      setTab('search')
      history.replaceState(null, '', '/')
    } else if (new URLSearchParams(window.location.search).get('from') === 'shortcut') {
      // 捷徑跑完但沒有輸出（Shazam 沒聽出來）
      history.replaceState(null, '', '/')
      window.setTimeout(() => toast('Shazam 沒有辨識到歌曲，請靠近音源再試一次'), 300)
    }
    void fetchStatus().then(setStatus)
    if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])

  const toast = useCallback((m: string) => {
    setMsg(m)
    window.setTimeout(() => setMsg((x) => (x === m ? '' : x)), 2800)
  }, [])

  const open = useCallback(async (c: Current) => {
    // 記錄到「最近」（只存歌曲資訊；示範與匯入的歌詞才一起保存）
    const keep = c.license === 'demo' || c.license === 'imported'
    try {
      const saved = await upsertSong({ ...c.song, lyrics: keep ? c.lines : undefined, lyricsLicense: c.license, hasWordTiming: c.hasWordTiming })
      setCurrent({ ...c, song: saved })
    } catch {
      setCurrent(c)
    }
  }, [])

  const canRecognize = status?.recognition === 'available'

  return (
    <div className="min-h-dvh flex flex-col max-w-lg mx-auto">
      <main className="flex-1 pb-24">
        {tab === 'listen' && <Listen status={status} onOpen={open} goSearch={() => setTab('search')} toast={toast} />}
        {tab === 'search' && <SearchTab onOpen={open} toast={toast} incoming={incoming} onIncomingDone={() => setIncoming(null)} />}
        {tab === 'library' && <Library onOpen={open} toast={toast} />}
        {tab === 'settings' && <SettingsTab status={status} toast={toast} />}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-line bg-bg/95 backdrop-blur safe-bottom" aria-label="主選單">
        <ul className="max-w-lg mx-auto grid grid-cols-4">
          {TABS.map(({ id, label, Icon }) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => setTab(id)}
                aria-current={tab === id ? 'page' : undefined}
                className={`w-full flex flex-col items-center gap-0.5 pt-2 pb-1 min-h-14 text-[11px] ${tab === id ? 'text-teal' : 'text-faint'}`}
              >
                <Icon size={22} strokeWidth={tab === id ? 2.4 : 1.8} />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {current && <Player key={current.song.id + (current.startClock?.basePerf ?? '')} current={current} onClose={() => setCurrent(null)} canRecognize={canRecognize} toast={toast} />}

      {msg && (
        <div role="status" className="fixed z-[60] left-1/2 -translate-x-1/2 bottom-28 max-w-[90vw] rounded-full bg-panel2 border border-line px-4 py-2 text-[14px] shadow-lg">
          {msg}
        </div>
      )}
    </div>
  )
}
