import { Link } from '@tanstack/react-router'
import { Target } from 'lucide-react'
import { MASTERY } from '@/lib/constants'
import { tagName } from '@/lib/tags'

export default function WeakTags({ rows }) {
  return (
    <section className="lf-card p-5">
      <h2 className="mb-3 font-heading text-lg font-bold">需要加強的觀念</h2>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">尚需更多練習紀錄。</p> : (
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.id} className="flex items-center gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-secondary text-sm font-bold">{i + 1}</span>
              <div className="flex-1"><p className="font-medium">{tagName(r.tag_id)}</p><p className="text-xs text-muted-foreground">{r.subject}・跨 {r.cross_exam_count} 份考卷出錯</p></div>
              <span className={`rounded-full px-2 py-0.5 text-xs ${MASTERY[r.mastery]?.cls}`}>{MASTERY[r.mastery]?.label}</span>
            </li>
          ))}
        </ol>
      )}
      <Link to="/wrongbook" className="mt-3 inline-flex items-center gap-1 text-sm text-primary"><Target className="h-4 w-4" />到錯題本練習</Link>
    </section>
  )
}
