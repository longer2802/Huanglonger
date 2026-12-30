import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { Page } from '../components/ui'
import { PoseGlyph, GLYPH_TEXT, type Glyph } from '../components/PoseGlyph'
import { MODE_INFO } from './modes'
import type { GameModeId } from '../types/question'

const GESTURES: { g: Glyph; use: string }[] = [
  { g: 'right', use: '搶答：舉起一隻手（舉過頭頂）' },
  { g: 'left', use: '四選一：舉左手 = A' },
  { g: 'right', use: '四選一：舉右手 = B' },
  { g: 'both', use: '四選一：雙手舉高 = C；是非題：對；解析時可直接下一題' },
  { g: 'out', use: '四選一：雙手張開 = D；是非題：錯' },
  { g: 'leanL', use: '左右選邊站：身體向左傾' },
  { g: 'leanR', use: '左右選邊站：身體向右傾' },
  { g: 'squat', use: '是非王運動模式：輕輕蹲下 = 錯' },
  { g: 'cross', use: '雙手在胸前交叉 2 秒 = 暫停' },
]

const TV: { id: string; title: string; steps: string[] }[] = [
  {
    id: 'iphone',
    title: 'iPhone／iPad → Apple TV 或支援 AirPlay 的電視',
    steps: ['手機和電視連到同一個 Wi-Fi。', '從螢幕右上角往下滑，打開「控制中心」。', '點「螢幕鏡像輸出」，選擇電視。', '回到森友體感學堂，按右上角「全螢幕」。', '把手機橫放在電視下方或旁邊，前鏡頭對著玩家。'],
  },
  {
    id: 'mac',
    title: 'Mac → 電視或投影機',
    steps: ['用 HDMI 線（或轉接頭）接上電視，或在選單列「控制中心 → 螢幕鏡像輸出」選擇 AirPlay 電視。', '用 Safari 或 Chrome 開啟本網站，按「全螢幕」。', '鏡頭在 Mac 上方，請讓玩家站在 Mac 前方 2～3 公尺。'],
  },
  {
    id: 'windows',
    title: 'Windows 筆電 → HDMI 接電視',
    steps: ['用 HDMI 線接上電視，電視切換到對應的 HDMI 訊號源。', '按 Windows 鍵 + P，選「同步顯示」。', '用 Chrome 或 Edge 開啟本網站，按「全螢幕」（或 F11）。'],
  },
  {
    id: 'android',
    title: 'Android 手機／平板 → 智慧電視',
    steps: ['手機和電視連到同一個 Wi-Fi。', '從螢幕上方往下滑，找「投放螢幕」「Smart View」或「螢幕鏡像」（名稱依品牌不同）。', '選擇電視，連線後回到本網站按「全螢幕」。', '如果電視只支援 Chromecast，可在 Chrome 選單選「投放… → 投放分頁」，但鏡頭仍在手機上。'],
  },
]

export default function Help() {
  const loc = useLocation()
  useEffect(() => {
    if (loc.hash) document.getElementById(loc.hash.slice(1))?.scrollIntoView()
  }, [loc.hash])
  return (
    <Page title="使用說明">
      <div className="space-y-5">
        <section className="card p-4">
          <h2 className="mb-2 text-xl font-black">怎麼玩</h2>
          <ol className="list-decimal space-y-1 pl-6 font-bold">
            <li>手機或平板放在電視旁邊（或桌上），前鏡頭對著玩家，最好固定住不要晃動。</li>
            <li>玩家站在鏡頭前約 2～3 公尺，鏡頭要拍得到頭和雙手。光線要充足，避免背對窗戶。</li>
            <li>雙人時，紅隊站左邊、藍隊站右邊，兩人之間至少一個手臂的距離，遊戲中不要交換位置。</li>
            <li>按「開始遊戲」選擇模式、年級與科目，依照畫面做校正和動作教學。</li>
            <li>遊戲中幾乎不用碰螢幕：用動作作答、雙手舉高下一題、雙手交叉暫停。</li>
          </ol>
        </section>
        <section className="card p-4">
          <h2 className="mb-2 text-xl font-black">體感動作</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {GESTURES.map((x, i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl bg-forest/5 p-2">
                <PoseGlyph g={x.g} size={48} />
                <div>
                  <div className="font-black">{GLYPH_TEXT[x.g]}</div>
                  <div className="text-sm font-bold text-forest-deep/70">{x.use}</div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-sm font-bold text-forest-deep/70">每個動作要維持一下下（約 0.7 秒），進度圈滿了才算數；換答案前要先把手放下。手摸頭、手只舉一半不會被當成舉手。</p>
        </section>
        <section className="card p-4">
          <h2 className="mb-2 text-xl font-black">六種遊戲模式</h2>
          <ul className="space-y-1 font-bold">
            {(Object.keys(MODE_INFO) as GameModeId[]).map((m) => (
              <li key={m}>
                <b>{MODE_INFO[m].name}</b>：{MODE_INFO[m].desc}
              </li>
            ))}
          </ul>
        </section>
        <section id="tv" className="card p-4">
          <h2 className="mb-2 text-xl font-black">投影到電視</h2>
          <p className="mb-3 text-sm font-bold text-forest-deep/70">網頁沒辦法自己開啟投影，請用裝置內建的投影功能。投影只是把畫面送到電視，鏡頭辨識仍在你的手機／平板／電腦上進行。</p>
          <div className="space-y-3">
            {TV.map((t) => (
              <details key={t.id} className="rounded-xl bg-forest/5 p-3">
                <summary className="cursor-pointer font-black">{t.title}</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-6 font-bold">
                  {t.steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </details>
            ))}
          </div>
          <p className="mt-3 text-sm font-bold text-forest-deep/70">投影時畫面可能延遲 0.1～0.3 秒，這不影響判定：辨識是用裝置上的鏡頭畫面，不是電視畫面。</p>
        </section>
        <section className="card p-4">
          <h2 className="mb-2 text-xl font-black">辨識不準怎麼辦</h2>
          <ul className="list-disc space-y-1 pl-6 font-bold">
            <li>開燈、拉開窗簾，避免玩家背光。</li>
            <li>穿和背景顏色不同的衣服，袖子不要太寬鬆。</li>
            <li>退後一點，讓鏡頭拍到整個上半身和雙手。</li>
            <li>重新做一次校正。行動不便或想坐著玩，選「坐姿模式」。</li>
            <li>裝置太慢時，到家長設定切換「省電模式」。</li>
            <li>真的不行時，可用「手動模式」用觸控作答。</li>
          </ul>
        </section>
      </div>
    </Page>
  )
}
