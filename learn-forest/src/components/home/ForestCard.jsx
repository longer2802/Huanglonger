import { Link } from '@tanstack/react-router'
import { forestStage, nextForestStage } from '@/lib/constants'
import ForestArt from '@/components/lf/ForestArt'

export default function ForestCard({ count }) {
  const st = forestStage(count)
  const next = nextForestStage(count)
  return (
    <Link to="/forest" className="lf-card flex items-center gap-4 p-5">
      <ForestArt stage={st?.stage} className="w-32" />
      <div>
        <h2 className="font-heading text-lg font-bold">我的學習森林</h2>
        <p className="text-sm">{st ? `現在是「${st.label}」` : '完成第一題訂正就會種下種子'}</p>
        <p className="text-xs text-muted-foreground">已完成訂正 {count} 題{next ? `，再 ${next.at - count} 題變成「${next.label}」` : ''}</p>
      </div>
    </Link>
  )
}
