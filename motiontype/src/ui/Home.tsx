import { ArrowRight, BarChart3, Captions, Clapperboard, FolderOpen, Presentation, Settings, Sparkles, Store } from 'lucide-react'
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import type { CreationMode } from '../engine/types'
import { saveProject } from '../store/storage'
import { newProject, TEMPLATES } from '../templates'
import { Button, cx, IconButton, Logo, toast } from './kit'
import { go } from './router'
import { SettingsSheet } from './Settings'
import { LiveProject, TemplateThumb } from './Thumb'

const EXAMPLES = ['30 天練出腹肌', '我的創業第一年', '真的假的！', '今晚吃火鍋！', '週末限定', '新品上市', '今日公休', '限量50份', '30週做出100個App', '讓我們正式開始']

const MODES: { mode: CreationMode; name: string; desc: string; template: string; icon: ReactNode }[] = [
  { mode: 'variety', name: '綜藝字卡', desc: '立體爆字、彩虹彈跳', template: 'tw-variety-burst', icon: <Sparkles size={22} /> },
  { mode: 'caption', name: '口播字幕', desc: '逐字彈出、關鍵字放大', template: 'keyword-zoom', icon: <Captions size={22} /> },
  { mode: 'poster', name: '商業海報', desc: '公休、菜單、促銷', template: 'cafe-menu', icon: <Store size={22} /> },
  { mode: 'slide', name: '簡報標題', desc: '16:9 章節、金句', template: 'slide-reveal', icon: <Presentation size={22} /> },
  { mode: 'number', name: '動態數字', desc: '業績成長、倒數', template: 'number-growth', icon: <BarChart3 size={22} /> },
  { mode: 'intro', name: '品牌片頭', desc: 'Logo、電影感開場', template: 'brand-intro', icon: <Clapperboard size={22} /> },
]

const FEATURED = TEMPLATES.filter((t) => t.featured)

export async function createAndOpen(opts: { text?: string; templateId?: string; size?: string }) {
  try {
    const p = newProject(opts)
    await saveProject(p)
    go(`/editor/${p.id}`)
  } catch {
    toast('無法建立作品：瀏覽器可能關閉了儲存空間（無痕模式）', 'error')
  }
}

export function Home() {
  const [text, setText] = useState('今天，你想說什麼？')
  const [tpl, setTpl] = useState('op-fitness')
  const [settings, setSettings] = useState(false)
  const deferred = useDeferredValue(text)
  const shown = deferred.trim() || '今天，你想說什麼？'
  const demo = useMemo(() => newProject({ templateId: tpl, text: shown, size: '9:16' }), [tpl, shown])

  return (
    <div className="min-h-[100dvh] bg-bg">
      <header className="safe-top safe-x sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-3 sm:px-5">
          <a href="#/" className="flex items-center gap-2.5" aria-label="字動聲 MotionType 首頁">
            <Logo size={32} />
            <span className="leading-tight">
              <span className="block text-[16px] font-bold">字動聲</span>
              <span className="block text-[11px] tracking-wide text-sub">MotionType</span>
            </span>
          </a>
          <nav className="flex items-center gap-1">
            <Button variant="ghost" onClick={() => go('/works')} className="px-3">
              <FolderOpen size={18} />
              <span>我的作品</span>
            </Button>
            <IconButton label="設定" onClick={() => setSettings(true)}>
              <Settings size={20} />
            </IconButton>
          </nav>
        </div>
      </header>

      <main className="safe-px mx-auto max-w-6xl pb-16">
        <section className="grid gap-6 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-10 lg:pt-10">
          <div className="order-2 lg:order-1">
            <div className="mx-auto w-[min(62vw,260px)] overflow-hidden rounded-2xl bg-stage p-2 shadow-[0_12px_40px_rgba(0,0,0,0.18)] lg:w-[300px]">
              <LiveProject project={demo} width={280} className="block h-auto w-full rounded-lg" />
            </div>
            <p className="mt-3 text-center text-xs text-sub">即時預覽 · {TEMPLATES.find((t) => t.id === tpl)?.name}</p>
          </div>

          <div className="order-1 lg:order-2">
            <h1 className="text-[28px] leading-tight font-bold tracking-tight sm:text-[36px]">
              打一段文字，
              <br />
              做出有聲音的片頭。
            </h1>
            <ol className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-sub">
              <li>
                <b className="text-brand">1</b> 輸入文字
              </li>
              <li>
                <b className="text-brand">2</b> 選片頭模板（自帶音效）
              </li>
              <li>
                <b className="text-brand">3</b> 下載作品
              </li>
            </ol>
            <p className="mt-1 text-[13px] text-sub">給短影音創作者與個人品牌：每款模板都配好音效與配樂。免註冊、無浮水印，作品只存在你的裝置。</p>

            <label htmlFor="home-text" className="mt-5 block text-[14px] font-semibold">
              你想說什麼？
            </label>
            <textarea
              id="home-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              maxLength={200}
              placeholder="輸入文字，可以換行"
              className="mt-2 w-full resize-none rounded-2xl border border-line bg-white px-4 py-3 text-[18px] leading-relaxed shadow-sm outline-none focus:border-brand"
            />
            <div className="mt-2 flex flex-wrap gap-2" aria-label="快速範例">
              {EXAMPLES.map((ex) => (
                <button key={ex} type="button" onClick={() => setText(ex)} className={cx('min-h-9 rounded-full border px-3 text-[14px] transition', text === ex ? 'border-brand bg-brand/10 text-brand' : 'border-line bg-white hover:border-brand/50')}>
                  {ex}
                </button>
              ))}
            </div>
            <Button className="mt-5 w-full text-[16px] sm:w-auto sm:px-8" onClick={() => createAndOpen({ text: text.trim() || '今天，你想說什麼？', templateId: tpl })}>
              開始製作
              <ArrowRight size={18} />
            </Button>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="tpl-title">
          <div className="flex items-end justify-between">
            <h2 id="tpl-title" className="text-[18px] font-bold">
              精選模板
            </h2>
            <span className="text-[13px] text-sub">點一下換模板，文字不變</span>
          </div>
          <div className="no-scrollbar -mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
            {FEATURED.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setTpl(d.id)}
                aria-pressed={tpl === d.id}
                className={cx('w-[120px] shrink-0 snap-start overflow-hidden rounded-xl border-2 bg-white text-left transition', tpl === d.id ? 'border-brand' : 'border-transparent')}
              >
                <div className="flex aspect-[9/16] items-center bg-stage">
                  <TemplateThumb def={d} text={shown} width={120} />
                </div>
                <div className="truncate px-2 py-1.5 text-[12px] font-medium">
                  {String(d.no).padStart(2, '0')} {d.name}
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="mt-8" aria-labelledby="mode-title">
          <h2 id="mode-title" className="text-[18px] font-bold">
            你要做哪一種？
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {MODES.map((m) => (
              <button key={m.mode} type="button" onClick={() => createAndOpen({ text: text.trim() || undefined, templateId: m.template })} className="flex min-h-[84px] items-start gap-3 rounded-[var(--radius-card)] border border-line bg-white p-3.5 text-left transition hover:border-brand/50">
                <span className="mt-0.5 text-brand">{m.icon}</span>
                <span>
                  <span className="block text-[15px] font-semibold">{m.name}</span>
                  <span className="block text-[13px] text-sub">{m.desc}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <footer className="mt-12 border-t border-line pt-5 text-[12px] leading-relaxed text-sub">
          <p>字動聲 MotionType · AI 數位森林</p>
          <p>所有作品與上傳的圖片、影片、字型都只保存在這台裝置，不會上傳到伺服器。清除瀏覽器資料會一併刪除作品，請定期到「我的作品」備份。</p>
        </footer>
      </main>
      <SettingsSheet open={settings} onClose={() => setSettings(false)} />
    </div>
  )
}
