import { MARK_BOX, MARK_LABEL } from '@/lib/constants'
export default function MarkLegend() {
  return (
    <div className="flex flex-wrap gap-3 text-xs">
      {Object.entries(MARK_LABEL).map(([k, v]) => <span key={k} className="flex items-center gap-1"><span className={`h-3 w-4 rounded border-2 ${MARK_BOX[k]}`} />{v}</span>)}
    </div>
  )
}
