import Link from 'next/link'
import { Info } from 'lucide-react'

export function PreviewBanner() {
  return (
    <div className="bg-sun-soft text-sun text-[0.9rem] px-4 py-2.5">
      <div className="max-w-lg md:max-w-3xl lg:max-w-6xl mx-auto flex gap-2 items-start">
        <Info size={18} className="shrink-0 mt-0.5" />
        <p>
          <b>本機預覽模式</b>：資料只存在這支手機，家人看不到。
          <Link href="/setup" className="underline font-semibold ml-1">
            設定 Firebase 開啟家人同步
          </Link>
        </p>
      </div>
    </div>
  )
}
