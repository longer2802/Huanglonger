'use client'
import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { Btn, Note } from './ui'

/** 用手機內建的免費辨識（iPhone 捷徑的 Shazam、Android 的 Google／Shazam 分享）帶入歌曲 */
export default function Guide({ toast }: { toast: (m: string) => void }) {
  const [os, setOs] = useState<'ios' | 'android'>('ios')
  const [origin, setOrigin] = useState('')
  useEffect(() => {
    setOrigin(location.origin)
    if (/android/i.test(navigator.userAgent)) setOs('android')
  }, [])
  const base = `${origin}/?from=shortcut&title=`
  const copy = async (t: string) => {
    try {
      await navigator.clipboard.writeText(t)
      toast('已複製')
    } catch {
      toast('無法自動複製，請長按文字手動複製')
    }
  }

  return (
    <div className="space-y-4 text-[14px] leading-relaxed">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-panel2 p-1" role="tablist" aria-label="手機系統">
        {(
          [
            ['ios', 'iPhone'],
            ['android', 'Android'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={os === id} onClick={() => setOs(id)} className={`min-h-10 rounded-lg ${os === id ? 'bg-teal text-bg font-semibold' : 'text-dim'}`}>
            {label}
          </button>
        ))}
      </div>

      {os === 'ios' ? (
        <section aria-label="iPhone 捷徑設定">
          <p className="text-ink/90">用 iPhone「捷徑」App 內建的 Shazam 辨識，按一下就聽歌、自動打開聽歌懂歌找歌詞。免費、不限次數。</p>
          <ol className="mt-3 space-y-2.5 list-decimal pl-5 text-ink/90">
            <li>
              打開「<b>捷徑</b>」App → 右上角「＋」新增捷徑。
            </li>
            <li>
              搜尋並加入動作「<b>辨識音樂</b>」（Shazam）。
            </li>
            <li>
              加入動作「<b>URL 編碼</b>」，輸入選「Shazam 媒體」，點它改成「<b>標題</b>」。
            </li>
            <li>
              再加一個「<b>URL 編碼</b>」，輸入選「Shazam 媒體」，改成「<b>藝人</b>」。
            </li>
            <li>
              加入動作「<b>URL</b>」，貼上下面的網址，接著插入第 3 步的結果，再打 <code className="text-teal">&amp;artist=</code>，插入第 4 步的結果。
              <div className="mt-2 flex items-center gap-2">
                <code className="flex-1 min-w-0 break-all rounded-lg bg-panel2 px-2 py-1.5 text-[12px] text-teal">{base}</code>
                <Btn variant="soft" className="shrink-0 px-3" onClick={() => copy(base)} aria-label="複製捷徑網址">
                  <Copy size={16} />
                </Btn>
              </div>
            </li>
            <li>
              最後加入動作「<b>打開 URL</b>」，把捷徑命名為「聽歌懂歌」。
            </li>
            <li>可以把捷徑加到主畫面、控制中心，或設定成「動作按鈕」。</li>
          </ol>
          <Note>動作名稱可能因 iOS 版本與語言略有不同（英文為 Recognize Music、URL Encode、Open URLs）。</Note>
          <Note tone="warn">
            捷徑會用 Safari 打開聽歌懂歌。iPhone 上「Safari」和「主畫面上的 App」的收藏是分開保存的，想把收藏放在一起，請固定在同一邊使用。
          </Note>
          <Note>捷徑拿不到歌曲目前播到第幾秒，打開後點一下你正在聽到的那句歌詞即可對準。</Note>
        </section>
      ) : (
        <section aria-label="Android 分享設定">
          <p className="text-ink/90">Android 沒有可以一鍵串接的內建功能，但可以用內建辨識找到歌名後，「分享」給聽歌懂歌。免費、不限次數。</p>
          <p className="mt-3 font-semibold">第一次：安裝聽歌懂歌</p>
          <ol className="mt-1 space-y-1.5 list-decimal pl-5 text-ink/90">
            <li>用 Chrome 打開本網站 → 右上角「⋮」→「安裝應用程式」或「加到主畫面」。</li>
            <li>安裝後，聽歌懂歌才會出現在分享選單裡。</li>
          </ol>
          <p className="mt-3 font-semibold">每次聽歌</p>
          <ol className="mt-1 space-y-1.5 list-decimal pl-5 text-ink/90">
            <li>
              用任一種方式辨識：Google 搜尋列麥克風 →「<b>搜尋歌曲</b>」、問 Google 助理「這是什麼歌？」、畫圈搜尋的音樂按鈕，或 Shazam App。
            </li>
            <li>
              在結果畫面按「<b>分享</b>」→ 選「<b>聽歌懂歌</b>」。
            </li>
            <li>聽歌懂歌會自動搜尋並打開最符合的雙語歌詞。</li>
          </ol>
          <Note>各品牌手機的按鈕位置不同。若分享選單沒有聽歌懂歌，可以「複製」歌名後到「搜尋」貼上。</Note>
          <Note>分享拿不到歌曲目前播到第幾秒，打開後點一下你正在聽到的那句歌詞即可對準。</Note>
        </section>
      )}
    </div>
  )
}
