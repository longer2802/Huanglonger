'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { House, Map, Megaphone, Route, Star } from 'lucide-react'

const TABS = [
  { href: '/', label: '首頁', Icon: House },
  { href: '/map', label: '即時地圖', Icon: Map },
  { href: '/routes', label: '路線分析', Icon: Route },
  { href: '/news', label: '最新消息', Icon: Megaphone },
  { href: '/saved', label: '我的收藏', Icon: Star },
]

export default function TabBar() {
  const path = usePathname()
  // 即時導航是全螢幕畫面
  if (path.startsWith('/drive')) return null
  return (
    <nav aria-label="主要功能" className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[var(--card)]/95 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <ul className="mx-auto flex max-w-[720px]">
        {TABS.map(({ href, label, Icon }) => {
          const on = href === '/' ? path === '/' : path.startsWith(href)
          return (
            <li key={href} className="flex-1">
              <Link href={href} aria-current={on ? 'page' : undefined} className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-[12px] font-semibold ${on ? 'text-hwgreen' : 'sub'}`}>
                <Icon size={24} strokeWidth={on ? 2.4 : 2} aria-hidden />
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
