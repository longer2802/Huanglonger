import { CalendarDays, Database, TriangleAlert } from 'lucide-react'

export const metadata = { title: '連假預測｜國道先知' }

export default function Holiday() {
  return (
    <main className="page">
      <h1 className="text-2xl font-black">連假避塞預測</h1>
      <section className="card mt-4 p-4">
        <h2 className="flex items-center gap-2 text-lg font-black">
          <TriangleAlert className="text-jam" aria-hidden /> 第一版尚未提供
        </h2>
        <p className="mt-2">
          春節、清明、端午、中秋等連假的「最佳出發時間」需要過去 3～5 年的高速公路歷史車流（TDCS M03A／M04A／M05A），依農曆日期與假期相對位置（小年夜、除夕、初一…收假前一天）分別統計。
        </p>
        <p className="mt-2">這些歷史檔案目前只放在高公局 tisvcloud 網站，而且我們實測只能從台灣境內的網路下載，雲端伺服器（Vercel、GitHub）都連不上。</p>
        <p className="mt-2 font-semibold">為了不用假資料冒充預測，這個功能等歷史資料下載與整理完成後才會開放。</p>
      </section>
      <section className="card mt-3 p-4">
        <h2 className="flex items-center gap-2 font-black">
          <Database className="text-hwgreen" aria-hidden /> 之後會提供
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>指定日期 00:00～23:30，每 30 分鐘一個出發時段，共 48 個時段重新比較路線</li>
          <li>建議出發時間、預估抵達時間、預測區間（P80／P90）與樣本數</li>
          <li>春節依農曆相對日分析，不拿去年同一國曆日期比較</li>
          <li>高乘載與匝道管制：只套用官方當年度公告，尚未公布就顯示「尚未公布」</li>
        </ul>
      </section>
      <section className="card mt-3 p-4">
        <h2 className="flex items-center gap-2 font-black">
          <CalendarDays className="text-navy dark:text-white" aria-hidden /> 現在可以用
        </h2>
        <p className="mt-2">在首頁選「自訂時間」可以分析指定出發時間的路線；1 小時內出發的行程會使用即時路況，更晚的行程以速限估算並標示低可信度。</p>
      </section>
    </main>
  )
}
