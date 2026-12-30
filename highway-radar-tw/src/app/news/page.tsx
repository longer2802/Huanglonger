import type { Metadata } from 'next'
import NewsList from './NewsList'

export const metadata: Metadata = { title: '最新消息｜國道先知' }

export default function NewsPage() {
  return (
    <main className="page">
      <h1 className="text-2xl font-black">最新消息</h1>
      <p className="mt-1 text-sm sub">高乘載管制、匝道封閉／儀控與封閉施工，整理自高速公路局與公路局的官方公告。</p>
      <NewsList />
    </main>
  )
}
