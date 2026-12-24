'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { AlignLeft, AudioLines, Copy, LogOut } from 'lucide-react'
import { SHORTCUT_NAME } from '@/lib/shortcut'
import { Note } from './ui'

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

/** iPhone 捷徑：照著捷徑 App 的畫面一步步做，設定一次之後在 App 按麥克風就會叫出 Shazam 辨識 */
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
    <div className="space-y-4">
      <p className="text-ink/90">只要設定一次。之後在 App 按麥克風，就會用 iPhone 內建的 Shazam 聽歌，辨識完自動回來、對準正在唱的那句。免費、不限次數。</p>

      <ol className="space-y-4" aria-label="捷徑設定步驟">
        <Step n={1} title="新增捷徑並命名">
          <p>
            打開「<b>捷徑</b>」App → 右上角「<b>＋</b>」。點最上方的名稱旁「⌄」→「重新命名」，輸入
            <span className="inline-flex items-center gap-1 align-middle mx-1">
              <b className="text-teal">{SHORTCUT_NAME}</b>
              <button type="button" onClick={copy} aria-label="複製捷徑名稱" className="p-1 text-dim">
                <Copy size={14} />
              </button>
            </span>
            （四個字要完全一樣）。
          </p>
          <MockTitle />
        </Step>

        <Step n={2} title="加入「辨識音樂」">
          <p>
            點下方搜尋欄，輸入「辨識音樂」並點一下加入。「加入資料庫」開或關都可以；「<b>若無法辨識，表示發生錯誤</b>」請保持<b>關閉</b>。
          </p>
          <MockCard icon="shazam" title="辨識音樂">
            <MockToggle label="加入資料庫" on />
            <MockToggle label="若無法辨識，表示發生錯誤" />
          </MockCard>
        </Step>

        <Step n={3} title="加入「文字」，插入歌名、藝人、歌詞片段">
          <ul className="space-y-1.5 list-disc pl-5">
            <li>
              搜尋「<b>文字</b>」加入，點文字框 → 鍵盤上方選「<b>辨識音樂</b>」插入藍色標籤。
            </li>
            <li>
              <b>點一下藍色標籤</b>，從清單選「<b>名稱</b>」（舊版 iOS 叫「標題」）。
            </li>
            <li>
              打「<b> by </b>」（前後各空一格），再插入「辨識音樂」→ 點它選「<b>藝人</b>」。
            </li>
            <li>
              按<b>換行</b>，第二行插入「辨識音樂」→ 點它選「<b>歌詞片段</b>」。
            </li>
          </ul>
          <MockCard icon="text" title="文字">
            <div className="px-3 py-3 leading-[2.1]">
              <MockToken>名稱</MockToken> <span className="text-[#1c1c1e]">by</span> <MockToken>藝人</MockToken>
              <br />
              <MockToken>歌詞片段</MockToken>
            </div>
          </MockCard>
          <p className="text-[12px] text-dim">⚠️ 標籤一定要是藍色的。自己打「名稱」「藝人」兩個字是黑色文字，Shazam 的結果就帶不進來。</p>
        </Step>

        <Step n={4} title="加入「停止並輸出」，選「文字」">
          <p>
            搜尋「<b>停止並輸出</b>」加入。點它後面的藍色變數，改成上一步的「<b>文字</b>」。「若未提供輸出的位置」維持「不執行任何動作」，按右上角「<b>完成</b>」。
          </p>
          <MockCard icon="output" title="停止並輸出" tag="文字">
            <div className="px-3 pt-1 pb-3">
              <p className="text-[12px] text-[#8e8e93]">若未提供輸出的位置：</p>
              <span className="mt-1 inline-block rounded-md bg-[#e8f0fe] px-2 py-0.5 text-[13px] text-[#0a6cff]">不執行任何動作</span>
            </div>
          </MockCard>
        </Step>

        <Step n={5} title="回到聽歌懂歌，按麥克風">
          <p>放音樂、按麥克風 → 自動切到捷徑讓 Shazam 聽幾秒 → 辨識完回到這裡，打開雙語歌詞並對準正在唱的那句。</p>
        </Step>
      </ol>

      <IphoneTips />
    </div>
  )
}

/** iPhone 貼心小提醒 */
export function IphoneTips() {
  return (
    <section className="rounded-2xl border border-warn/40 bg-warn/10 p-4" aria-label="iPhone 貼心小提醒">
      <h3 className="font-semibold text-warn">💡 iPhone 貼心小提醒</h3>
      <ul className="mt-2 space-y-2 text-[13px] text-ink/90 list-disc pl-5">
        <li>
          第一次按麥克風時，iPhone 會問「要打開『捷徑』嗎？」，辨識完也可能問要不要打開網頁，都按「<b>打開</b>」或「<b>允許</b>」。之後就不會一直問。
        </li>
        <li>
          建議直接用 <b>Safari</b> 開啟本站。辨識完一律回到 Safari，而 Safari 和「加入主畫面」的 App 收藏是分開的。
        </li>
        <li>手機靠近音源、音量大一點，Shazam 通常 3～8 秒就能聽出來；太吵或只有前奏時可能辨識不到，等唱到歌詞再按一次。</li>
        <li>
          歌詞沒有對準時，在播放畫面按「<b>主歌</b>／<b>副歌</b>」直接跳，或按「重新跟曲」再聽一次。
        </li>
        <li>
          想確認捷徑有沒有設好：辨識一次後，到「<b>設定</b>」頁看「捷徑最後一次傳回的內容」，有出現「有收到歌詞片段」就對了。
        </li>
        <li>動作名稱可能因 iOS 版本不同（英文介面為 Recognize Music、Text、Stop and Output）。捷徑辨識不經過我們的伺服器，也不花任何費用。</li>
      </ul>
    </section>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="space-y-2">
      <h3 className="flex items-center gap-2 font-semibold text-[15px]">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal text-[14px] font-bold text-bg" aria-hidden>
          {n}
        </span>
        <span>
          <span className="sr-only">第 {n} 步：</span>
          {title}
        </span>
      </h3>
      <div className="space-y-2 text-ink/90">{children}</div>
    </li>
  )
}

/* ---------- 捷徑 App 畫面示意（非截圖，依實際介面簡化繪製） ---------- */

function MockFrame({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-[#f2f2f7] p-3 text-[14px] text-[#1c1c1e]" aria-hidden>
      {children}
    </div>
  )
}

function MockTitle() {
  return (
    <MockFrame>
      <div className="flex items-center justify-center gap-2 py-1">
        <MockIcon kind="shazam" />
        <span className="text-[16px] font-bold">{SHORTCUT_NAME}</span>
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e5e5ea] text-[11px] text-[#8e8e93]">⌄</span>
      </div>
    </MockFrame>
  )
}

function MockCard({ icon, title, tag, children }: { icon: 'shazam' | 'text' | 'output'; title: string; tag?: string; children: ReactNode }) {
  return (
    <MockFrame>
      <div className="overflow-hidden rounded-xl bg-white">
        <div className="flex items-center gap-2 border-b border-[#e5e5ea] px-3 py-2.5">
          <MockIcon kind={icon} />
          <span className="font-bold">{title}</span>
          {tag && (
            <span className="ml-1 inline-flex items-center gap-1 rounded-md bg-[#e8f0fe] px-1.5 py-0.5 text-[13px] text-[#0a6cff]">
              <MockIcon kind="text" small />
              {tag}
            </span>
          )}
          <span className="ml-auto flex h-5 w-5 items-center justify-center rounded-full bg-[#e5e5ea] text-[11px] text-[#8e8e93]">✕</span>
        </div>
        {children}
      </div>
    </MockFrame>
  )
}

function MockToggle({ label, on = false }: { label: string; on?: boolean }) {
  return (
    <div className="flex items-center justify-between border-b border-[#f2f2f7] px-3 py-2.5 last:border-0">
      <span>{label}</span>
      <span className={`relative h-[22px] w-[38px] shrink-0 rounded-full ${on ? 'bg-[#34c759]' : 'bg-[#e5e5ea]'}`}>
        <span className={`absolute top-[2px] h-[18px] w-[18px] rounded-full bg-white shadow ${on ? 'right-[2px]' : 'left-[2px]'}`} />
      </span>
    </div>
  )
}

function MockToken({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-[#e8f0fe] px-1.5 py-0.5 align-middle text-[13px] leading-normal text-[#0a6cff]">
      <MockIcon kind="shazam" small />
      {children}
    </span>
  )
}

function MockIcon({ kind, small = false }: { kind: 'shazam' | 'text' | 'output'; small?: boolean }) {
  const size = small ? 'h-4 w-4 rounded-[4px]' : 'h-6 w-6 rounded-[6px]'
  const bg = kind === 'shazam' ? 'bg-gradient-to-b from-[#3aa0ff] to-[#1e5bff]' : kind === 'text' ? 'bg-[#f7c843]' : 'bg-[#1f7bff]'
  return (
    <span className={`inline-flex shrink-0 items-center justify-center text-white ${size} ${bg}`}>
      {kind === 'shazam' ? <AudioLines size={small ? 10 : 14} /> : kind === 'text' ? <AlignLeft size={small ? 10 : 14} /> : <LogOut size={small ? 10 : 14} />}
    </span>
  )
}
