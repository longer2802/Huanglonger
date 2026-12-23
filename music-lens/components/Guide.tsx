'use client'
import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { SHORTCUT_NAME } from '@/lib/shortcut'
import { Btn, Note } from './ui'

/** 用手機內建的免費辨識（iPhone 捷徑的 Shazam、Android 的 Google／Shazam 分享）帶入歌曲 */
export default function Guide({ toast }: { toast: (m: string) => void }) {
  const [os, setOs] = useState<'ios' | 'android'>('ios')
  useEffect(() => {
    if (/android/i.test(navigator.userAgent)) setOs('android')
  }, [])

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
          <ShortcutSteps toast={toast} />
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

/** iPhone 捷徑：只要 3 個動作，設定一次之後在 App 按麥克風就會叫出 Shazam 辨識 */
export function ShortcutSteps({ toast }: { toast: (m: string) => void }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SHORTCUT_NAME)
      toast('已複製捷徑名稱')
    } catch {
      toast('無法自動複製，請手動輸入「聽歌懂歌」')
    }
  }
  return (
    <div className="space-y-3">
      <p className="text-ink/90">只要設定一次。之後在 App 按麥克風，就會用 iPhone 內建的 Shazam 聽歌，辨識完自動回來顯示歌詞。免費、不限次數。</p>
      <ol className="space-y-2.5 list-decimal pl-5 text-ink/90">
        <li>
          打開「<b>捷徑</b>」App → 右上角「＋」，把捷徑命名為
          <span className="inline-flex items-center gap-1 align-middle mx-1">
            <b className="text-teal">{SHORTCUT_NAME}</b>
            <button type="button" onClick={copy} aria-label="複製捷徑名稱" className="p-1 text-dim">
              <Copy size={14} />
            </button>
          </span>
          （名稱要完全一樣）。
        </li>
        <li>
          搜尋並加入動作「<b>辨識音樂</b>」。
        </li>
        <li>
          再加入動作「<b>停止並輸出</b>」（會自動帶入 Shazam 媒體），按「完成」。
        </li>
      </ol>
      <div className="rounded-xl border border-teal/40 bg-teal/10 p-3 space-y-2" aria-label="立即同步設定">
        <p className="font-semibold text-teal">進階：辨識完立即同步到唱到的那句（測試中）</p>
        <ol className="space-y-1.5 list-decimal pl-5 text-ink/90 text-[13px]">
          <li>
            在「辨識音樂」和「停止並輸出」中間，加入動作「<b>文字</b>」。
          </li>
          <li>
            在文字框第一行：插入藍色變數「辨識音樂」，<b>再點一下這個藍色標籤</b>，從清單選「<b>標題</b>」（標籤會變成「標題」，<b>不要自己打「標題」兩個字</b>）；打「 by 」（前後各一個空白）；再插入「辨識音樂」→ 點它選「<b>藝人</b>」。
          </li>
          <li>
            按換行，第二行插入「辨識音樂」→ 點藍色標籤 → 選「<b>歌詞片段</b>」（若名稱不同，選有「歌詞」字樣的那一個）。
          </li>
          <li>
            點「停止並輸出」裡的「Shazam 媒體」，改成「<b>文字</b>」。
          </li>
        </ol>
        <p className="text-[12px] text-dim">設定好後辨識一次，到「設定」頁的「捷徑最後一次傳回的內容」就能看到有沒有收到歌詞片段。</p>
      </div>
      <Note>動作名稱可能因 iOS 版本略有不同（英文為 Recognize Music、Stop and Output）。第一次按麥克風時，iPhone 可能會詢問是否允許打開「捷徑」。</Note>
      <Note tone="warn">辨識完會用 Safari 回到聽歌懂歌。iPhone 上 Safari 和主畫面 App 的收藏是分開保存的，建議 iPhone 直接用 Safari 開啟本站。</Note>
    </div>
  )
}
