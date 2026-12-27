import { Link, useRouterState } from '@tanstack/react-router'
import { BarChart3, BookMarked, FileText, Home, PencilLine, Sprout, Settings } from 'lucide-react'
import { useChild } from '@/lib/child-context'
import ChildSwitcher from '@/components/lf/ChildSwitcher'
import ModeSwitch from '@/components/lf/ModeSwitch'
import { cn } from '@/lib/utils'

const PARENT_NAV = [
  { to: '/', label: '首頁', icon: Home },
  { to: '/exams', label: '考卷', icon: FileText },
  { to: '/correct', label: '訂正', icon: PencilLine },
  { to: '/wrongbook', label: '錯題本', icon: BookMarked },
  { to: '/analysis', label: '學習分析', icon: BarChart3 },
]
const CHILD_NAV = [
  { to: '/', label: '首頁', icon: Home },
  { to: '/correct', label: '訂正', icon: PencilLine },
  { to: '/wrongbook', label: '錯題本', icon: BookMarked },
  { to: '/forest', label: '森林', icon: Sprout },
]

export default function AppShell({ children }) {
  const { isChild } = useChild()
  const path = useRouterState({ select: s => s.location.pathname })
  const nav = isChild ? CHILD_NAV : PARENT_NAV
  const active = to => (to === '/' ? path === '/' : path.startsWith(to))
  return (
    <div className="min-h-screen bg-background md:pl-24">
      <header className="no-print sticky top-0 z-30 border-b border-border/70 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
          <Link to="/" className="flex items-center gap-2">
            <Sprout className="h-7 w-7 text-primary" aria-hidden="true" />
            <span className="font-heading text-lg font-bold">訂正小森林</span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <ChildSwitcher />
            <ModeSwitch />
            {!isChild && (
              <Link to="/settings" aria-label="設定" className="lf-tap grid place-items-center rounded-full hover:bg-muted">
                <Settings className="h-5 w-5" />
              </Link>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 md:pb-10">{children}</main>
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:left-0 md:right-auto md:w-24 md:border-r md:border-t-0 md:pt-20">
        <ul className="mx-auto flex max-w-xl justify-around md:flex-col md:gap-2">
          {nav.map(n => (
            <li key={n.to}>
              <Link to={n.to} className={cn('flex min-h-14 min-w-16 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 text-xs font-medium', active(n.to) ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}>
                <n.icon className={cn('h-6 w-6', active(n.to) && 'stroke-[2.4]')} aria-hidden="true" />
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
