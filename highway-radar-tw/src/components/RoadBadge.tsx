import { shortRef } from '@/lib/graph/format'

/** 道路編號圖示：國道用綠色盾牌、快速公路用藍色、其他道路用灰色（同時有文字，不只靠顏色） */
export default function RoadBadge({ road, size = 'md' }: { road: string; size?: 'sm' | 'md' }) {
  const s = shortRef(road)
  const isFwy = road.startsWith('國道')
  const isProv = /^台\d/.test(road)
  const cls = isFwy ? 'bg-hwgreen text-white rounded-[6px_6px_12px_12px]' : isProv ? 'bg-navy text-white rounded-md' : 'bg-black/10 dark:bg-white/15 rounded-md'
  return (
    <span className={`inline-flex items-center justify-center whitespace-nowrap border-2 border-white/80 font-black shadow-sm ${cls} ${size === 'sm' ? 'min-w-9 px-1.5 text-[13px] leading-6' : 'min-w-11 px-2 text-[15px] leading-7'}`} aria-label={road} data-road={road}>
      {s}
    </span>
  )
}
