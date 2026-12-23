'use client'
import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { MODELS } from '@/lib/models'
import type { ServerStatus } from '@/lib/recorder'
import { LRCLIB_ENABLED } from '@/lib/services'
import { cachedModelBytes, clearModels, MODE_KEY } from '@/lib/translator'
import Guide from './Guide'
import { loadShortcutDebug, type ShortcutDebug } from '@/lib/incoming'
import { Btn, Card, Note } from './ui'

const REC_LABEL: Record<ServerStatus['recognition'], string> = {
  available: '可使用',
  disabled: '未開放（零成本模式）',
  no_token: '未設定金鑰',
  daily: '今日額度已用完',
  total: '免費額度已用完',
  busy: '忙碌中',
}

export default function SettingsTab({ status, toast }: { status: ServerStatus | null; toast: (m: string) => void }) {
  const [bytes, setBytes] = useState<number | null>(null)
  const [dbg, setDbg] = useState<ShortcutDebug | null>(null)
  const [auto, setAuto] = useState(true)
  const [local, setLocal] = useState(false)
  useEffect(() => {
    setLocal(localStorage.getItem(MODE_KEY) === 'local')
    setAuto(localStorage.getItem('music-lens:auto-translate') !== '0')
    setDbg(loadShortcutDebug())
    void cachedModelBytes().then(setBytes)
  }, [])

  return (
    <div className="px-5 safe-top space-y-4">
      <header className="pt-4">
        <h1 className="text-[28px] font-bold tracking-tight">設定</h1>
      </header>

      <Card>
        <h2 className="font-semibold mb-2">服務狀態</h2>
        <dl className="text-[14px] grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt className="text-dim">音樂辨識</dt>
          <dd>{status ? REC_LABEL[status.recognition] : '確認中…'}</dd>
          <dt className="text-dim">線上歌詞</dt>
          <dd>{LRCLIB_ENABLED ? 'LRCLIB（免費社群資料庫）' : '未開放'}</dd>
          <dt className="text-dim">翻譯</dt>
          <dd>本 App 伺服器上的開源模型（不使用付費翻譯 API）</dd>
        </dl>
      </Card>

      <Card>
        <h2 className="font-semibold mb-2">捷徑最後一次傳回的內容</h2>
        {dbg ? (
          <div className="space-y-2 text-[13px]" aria-label="捷徑傳回內容">
            <p className="text-dim">{new Date(dbg.at).toLocaleString('zh-TW')}</p>
            <pre className="whitespace-pre-wrap break-all rounded-lg bg-panel2 p-2 text-ink/90 font-mono">{dbg.raw || '（空白：Shazam 沒有辨識到）'}</pre>
            <p>{dbg.snippet ? <span className="text-teal">有收到歌詞片段</span> : <span className="text-warn">沒有收到歌詞片段（只有歌名，無法立即同步）</span>}</p>
            {dbg.snippet && <p className="text-dim">{dbg.matchedLine ? `對準到：「${dbg.matchedLine}」` : '片段在歌詞裡找不到對應的句子'}</p>}
          </div>
        ) : (
          <Note>還沒有從捷徑辨識過。</Note>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold mb-3">用手機內建辨識帶入歌曲</h2>
        <Guide toast={toast} />
      </Card>

      <Card>
        <h2 className="font-semibold mb-1">翻譯</h2>
        <label className="flex items-center justify-between gap-3 py-2 text-[14px]">
          開啟歌曲時自動翻成中文
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              setAuto(e.target.checked)
              localStorage.setItem('music-lens:auto-translate', e.target.checked ? '1' : '0')
            }}
            className="w-5 h-5 accent-teal"
          />
        </label>
        <label className="flex items-center justify-between gap-3 py-2 text-[14px]">
          <span>
            改在手機上翻譯（進階）
            <span className="block text-[12px] text-warn">歌詞不會傳到伺服器，但需下載約 120 MB 模型、約用 1 GB 記憶體，iPhone 可能當掉。</span>
          </span>
          <input
            type="checkbox"
            checked={local}
            onChange={(e) => {
              setLocal(e.target.checked)
              localStorage.setItem(MODE_KEY, e.target.checked ? 'local' : 'server')
            }}
            className="w-5 h-5 accent-teal shrink-0"
          />
        </label>
        <Note>預設由本 App 的伺服器翻譯：歌詞只在伺服器記憶體中處理，不保存、不傳給其他公司。</Note>
        <p className="text-[14px] text-dim">已下載：{bytes === null ? '計算中…' : bytes ? `約 ${(bytes / 1e6).toFixed(0)} MB` : '尚未下載'}</p>
        <ul className="mt-2 text-[13px] text-dim space-y-1">
          {Object.values(MODELS).map((m) => (
            <li key={m.id}>
              ・{m.note}，約 {m.sizeMB} MB
            </li>
          ))}
        </ul>
        <Btn
          variant="danger"
          className="w-full mt-3"
          disabled={!bytes}
          onClick={async () => {
            await clearModels()
            setBytes(0)
            toast('已刪除翻譯模型')
          }}
        >
          <Trash2 size={18} />
          刪除已下載的模型
        </Btn>
      </Card>

      <Card>
        <h2 className="font-semibold mb-2">隱私與資料</h2>
        <ul className="text-[13px] text-dim leading-relaxed space-y-1.5">
          <li>・聽歌辨識時，錄音會經本 App 伺服器轉交 AudD 辨識；本 App 不保存音訊。</li>
          <li>・搜尋歌詞時，你的瀏覽器會直接向 LRCLIB 查詢；歌曲封面與資訊來自 MusicBrainz、Cover Art Archive。</li>
          <li>・翻譯預設在本 App 伺服器執行，歌詞只在記憶體中處理、不保存、不傳給其他公司；也可在設定改成手機上翻譯。</li>
          <li>・收藏、紀錄、時間校正、翻譯好的中文歌詞只存在這支手機（IndexedDB），可在「收藏」匯出或清除；伺服器不保存歌詞或翻譯。</li>
          <li>・本 App 沒有帳號、沒有廣告追蹤。</li>
        </ul>
      </Card>

      <Card>
        <h2 className="font-semibold mb-2">資料來源與授權</h2>
        <ul className="text-[13px] text-dim leading-relaxed space-y-1.5">
          <li>・歌詞：LRCLIB 社群資料庫。歌詞著作權屬原權利人，本 App 只即時顯示並標示來源，不保存、不改寫。</li>
          <li>・歌曲資訊：MusicBrainz（CC0）；封面：Cover Art Archive，圖片權利屬原權利人。</li>
          <li>・翻譯模型：Helsinki-NLP OPUS-MT（Apache-2.0），由 Transformers.js 執行。</li>
          <li>・繁簡轉換：OpenCC。</li>
        </ul>
        <Note>機器翻譯可能不準確，僅供理解參考。</Note>
      </Card>

      <p className="text-center text-[12px] text-faint pb-4">聽歌懂歌 Music Lens 0.1・AI 數位森林</p>
    </div>
  )
}
