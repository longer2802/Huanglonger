import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { BookOpen, CircleHelp, Expand, Settings2, Sprout, Swords, Volume2, VolumeX, Pencil, Play, RotateCcw } from 'lucide-react'
import { ForestBackdrop } from '../components/ForestBackdrop'
import { Character } from '../characters/Characters'
import { useSettings, DEFAULT_SETUP } from '../stores/settings'
import { fullscreenSupported, toggleFullscreen } from '../utils/screen'
import { MODE_INFO } from './modes'
import { SUBJECT_NAME } from '../types/question'
import { Logo } from '../components/Logo'

export default function Home() {
  const nav = useNavigate()
  const { sound, set, last } = useSettings()
  const [fs, setFs] = useState(false)
  useEffect(() => setFs(fullscreenSupported()), [])
  const quickBattle = () => {
    set({ last: { ...(last ?? DEFAULT_SETUP), players: 2, mode: 'buzzer' } })
    nav('/setup?quick=1')
  }
  return (
    <div className="relative min-h-full overflow-hidden">
      <ForestBackdrop className="absolute inset-0 h-full w-full" />
      <div className="relative z-10 flex min-h-full flex-col">
        <header className="safe-t flex items-center gap-2 px-4 pt-3 sm:px-6">
          <Logo />
          <div className="flex-1" />
          <IconBtn label={sound ? '關閉音效' : '開啟音效'} onClick={() => set({ sound: !sound })}>
            {sound ? <Volume2 /> : <VolumeX />}
          </IconBtn>
          {fs && (
            <IconBtn label="全螢幕" onClick={() => void toggleFullscreen()}>
              <Expand />
            </IconBtn>
          )}
          <IconBtn label="家長設定" to="/settings">
            <Settings2 />
          </IconBtn>
          <IconBtn label="使用說明" to="/help">
            <CircleHelp />
          </IconBtn>
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-4 px-4 pb-6 lg:flex-row lg:gap-10">
          <div className="flex flex-col items-center">
            <div className="card relative mb-1 max-w-xs px-5 py-3 text-center text-lg font-extrabold leading-snug">
              動動身體，動動腦，
              <br />
              全家一起來搶答！
              <span className="absolute -bottom-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 bg-[#fffdf7]" />
            </div>
            <Character id="bear" mood="wave" size={210} className="drop-shadow-xl" />
          </div>

          <nav className="flex w-full max-w-sm flex-col gap-3" aria-label="主選單">
            <Link to="/setup" className="btn3d flex items-center justify-center gap-3 py-5 text-2xl" style={{ background: '#287653', color: '#FFF8E9', ['--shade' as string]: '#164A33' }}>
              <Play className="h-7 w-7" fill="currentColor" /> 開始遊戲
            </Link>
            {last && (
              <Link to="/play?quick=1" className="btn3d flex items-center justify-center gap-2 py-3 text-lg" style={{ background: '#FFD66B', color: '#193E32', ['--shade' as string]: '#C9A13E' }}>
                <RotateCcw className="h-5 w-5" /> 快速開始：{MODE_INFO[last.mode].name}・{last.grades[0]} 年級・{last.subject === 'mixed' ? '綜合' : SUBJECT_NAME[last.subject]}
              </Link>
            )}
            <button onClick={quickBattle} className="btn3d flex items-center justify-center gap-2 py-3 text-lg" style={{ background: '#FF8667', color: '#fff', ['--shade' as string]: '#C45E44' }}>
              <Swords className="h-5 w-5" /> 快速親子對戰
            </button>
            <div className="grid grid-cols-3 gap-3">
              <SmallLink to="/wrong" icon={<BookOpen />} text="我的錯題本" />
              <SmallLink to="/forest" icon={<Sprout />} text="我的學習森林" />
              <SmallLink to="/custom" icon={<Pencil />} text="自訂題庫" />
            </div>
          </nav>
        </main>
        <footer className="safe-b pb-3 text-center text-xs font-bold text-forest-deep/70">
          AI數位森林・影像只在本機辨識，不上傳、不錄影・<Link to="/privacy" className="underline">隱私說明</Link>
        </footer>
      </div>
    </div>
  )
}

function IconBtn({ label, onClick, to, children }: { label: string; onClick?: () => void; to?: string; children: React.ReactNode }) {
  const cls = 'grid h-11 w-11 place-items-center rounded-2xl bg-white/90 text-forest-deep shadow-md ring-1 ring-forest/10 [&_svg]:h-5 [&_svg]:w-5'
  return to ? (
    <Link to={to} className={cls} aria-label={label} title={label}>
      {children}
    </Link>
  ) : (
    <button onClick={onClick} className={cls} aria-label={label} title={label}>
      {children}
    </button>
  )
}

function SmallLink({ to, icon, text }: { to: string; icon: React.ReactNode; text: string }) {
  return (
    <Link to={to} className="wood flex flex-col items-center gap-1 px-2 py-3 text-center text-sm font-extrabold [&_svg]:h-6 [&_svg]:w-6">
      {icon}
      {text}
    </Link>
  )
}
