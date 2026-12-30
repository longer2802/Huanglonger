import { Link } from 'react-router'
import type { Profile } from '../storage/db'

export function ProfileTabs({ profiles, current, choose }: { profiles: Profile[] | null; current: string | null; choose: (id: string) => void }) {
  if (profiles === null) return <p className="font-bold">載入中…</p>
  if (!profiles.length)
    return (
      <div className="card p-5 text-center font-bold">
        還沒有玩家檔案。到 <Link to="/players" className="underline">玩家檔案</Link> 建立暱稱（不需要真實姓名），遊戲時選擇它就會保存錯題和獎勵。
      </div>
    )
  return (
    <div className="mb-4 flex flex-wrap gap-2" role="tablist">
      {profiles.map((p) => (
        <button key={p.id} role="tab" aria-selected={p.id === current} onClick={() => choose(p.id)} className={`rounded-2xl px-4 py-2 font-black ${p.id === current ? 'text-white shadow' : 'bg-white ring-1 ring-forest/20'}`} style={p.id === current ? { background: p.color } : undefined}>
          {p.nickname}（{p.grade} 年級）
        </button>
      ))}
    </div>
  )
}
