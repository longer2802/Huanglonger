import { Lock } from 'lucide-react'
import { useChild } from '@/lib/child-context'
import EmptyState from '@/components/lf/EmptyState'
export default function ParentOnly({ children }) {
  const { isChild } = useChild()
  if (isChild) return <EmptyState icon={Lock} title="這裡是家長專用的功能">請家長切換回家長模式。</EmptyState>
  return children
}
