import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { GameSession } from '../../game-engine/GameSession'
import { reviewAnswer, saveGame, type SavedResult } from '../../services/learningService'
import { pushRecent } from '../../services/recent'
import { Character } from '../../characters/Characters'
import { Btn, PLAYER_COLORS } from '../../components/ui'
import { PoseGlyph } from '../../components/PoseGlyph'
import { ACHIEVEMENTS } from '../../learning/achievements'
import { SUBJECT_NAME, type Subject } from '../../types/question'
import { vision } from '../../vision/VisionSession'
import { HoldTracker } from '../../gestures/GestureRecognizer'

const saved = new WeakMap<GameSession, Promise<SavedResult[]>>()

export function ResultView({ game, subject, onReplay, onHome, review = false }: { game: GameSession; subject: Subject | 'mixed'; onReplay: () => void; onHome: () => void; review?: boolean }) {
  const [results, setResults] = useState<SavedResult[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    // StrictMode 會執行兩次 effect：同一局只儲存一次
    if (!saved.has(game)) {
      pushRecent(game.records.map((r) => r.q.id))
      saved.set(
        game,
        saveGame(game, subject).then(async (res) => {
          // 錯題複習：答對的題目進到下一個複習階段（答錯的已在 saveGame 重新排到今天）
          if (review)
            for (const r of game.records.filter((x) => x.correct)) {
              const pid = game.cfg.players[r.player].profileId
              if (pid) await reviewAnswer(`${pid}|${r.q.id}`, true, r.choice ?? '')
            }
          return res
        }),
      )
    }
    saved
      .get(game)!
      .then(setResults)
      .catch((e) => setErr(String(e)))
  }, [game, subject, review])
  // 體感選擇再玩一次：雙手舉高 1.5 秒
  const [prog, setProg] = useState(0)
  useEffect(() => {
    const h = new HoldTracker<'again'>(1500)
    return vision.subscribe((s) => {
      const both = s.players.some((p) => p.reliable && p.gesture.posture === 'both')
      const neutral = s.players.every((p) => !p.reliable || p.gesture.posture === 'neutral')
      if (h.update(both ? 'again' : null, neutral, s.t)) onReplay()
      setProg(h.progress)
    })
  }, [onReplay])

  const n = game.players
  const best = Math.max(...game.scores.map((s) => s.score))
  const wrong = game.records.filter((r) => r.outcome === 'wrong')
  const coop = game.cfg.mode === 'coop'
  const won = coop && game.boss.hp <= 0
  return (
    <div className="absolute inset-0 z-30 overflow-y-auto bg-cream/95">
      <div className="mx-auto max-w-4xl px-4 py-6">
        <div className="flex flex-col items-center text-center">
          <Character id="bear" mood="victory" size={140} />
          <h1 className="text-3xl font-black">{coop ? (won ? '打倒森林魔王了！' : `魔王還剩 ${game.boss.hp} 點血量，下次再挑戰！`) : '恭喜完成挑戰！'}</h1>
        </div>
        <div className={`mt-5 grid gap-3 ${n > 1 ? 'sm:grid-cols-2' : ''}`}>
          {game.scores.map((s, i) => {
            const pl = game.cfg.players[i]
            const answered = s.correct + s.wrong
            return (
              <div key={i} className="card p-4" style={{ borderTop: `8px solid ${PLAYER_COLORS[i]}` }}>
                <div className="flex items-baseline justify-between">
                  <div className="text-xl font-black" style={{ color: pl.color }}>
                    {pl.name}
                    {n > 1 && s.score === best && !coop && <span className="ml-2 rounded-full bg-sun px-2 py-0.5 text-sm text-forest-deep">最高分</span>}
                  </div>
                  <div className="text-3xl font-black tabular-nums">{s.score} 分</div>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center text-sm font-bold">
                  <Stat k="答對" v={s.correct} />
                  <Stat k="答錯" v={s.wrong} />
                  <Stat k="正確率" v={answered ? `${Math.round((s.correct / answered) * 100)}%` : '—'} />
                  <Stat k="最高連擊" v={s.bestStreak} />
                  {game.cfg.mode === 'buzzer' && <Stat k="搶答成功" v={s.buzzWins} />}
                  <Stat k="未作答" v={s.noAnswer} />
                  {s.sensorFail > 0 && <Stat k="感應失敗" v={s.sensorFail} />}
                </div>
                {results?.find((r) => r.profileId === pl.profileId) && <Gains r={results.find((r) => r.profileId === pl.profileId)!} />}
                {!pl.profileId && <p className="mt-2 text-xs font-bold text-forest-deep/60">訪客模式：這局紀錄不會保存。</p>}
              </div>
            )
          })}
        </div>
        {err && <p className="mt-3 rounded-xl bg-coral/15 p-3 font-bold">紀錄儲存失敗：{err}</p>}

        <section className="card mt-5 p-4">
          <h2 className="text-xl font-black">錯題分析</h2>
          {wrong.length === 0 ? (
            <p className="mt-2 font-bold text-forest">這局沒有答錯的題目，太厲害了！</p>
          ) : (
            <ul className="mt-2 divide-y divide-forest/10">
              {wrong.map((r, k) => (
                <li key={k} className="py-2">
                  <div className="text-xs font-black text-forest-deep/60">
                    {game.cfg.players[r.player].name}・{SUBJECT_NAME[r.q.subject]}・{r.q.knowledgePoint}
                  </div>
                  <div className="font-black">{r.q.question}</div>
                  <div className="text-sm font-bold">
                    <span className="text-[#B2432A]">選了：{r.choice}</span>　<span className="text-forest">正確：{r.q.correctAnswer}</span>
                  </div>
                  <div className="text-sm font-bold text-forest-deep/70">{r.q.explanation}</div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs font-bold text-forest-deep/60">感應失敗、沒有搶到、時間到未作答都不會算成錯題。</p>
        </section>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 pb-6">
          <Btn className="py-4 text-xl" onClick={onReplay}>
            <span className="inline-flex items-center gap-2">
              <PoseGlyph g="both" size={30} color="#FFF8E9" /> 再玩一次
              {prog > 0 && <span className="text-sm">（{Math.round(prog * 100)}%）</span>}
            </span>
          </Btn>
          <Link to="/wrong" className="btn3d bg-sun px-5 py-3 text-forest-deep" style={{ ['--shade' as string]: '#C9A13E' }}>
            看錯題本
          </Link>
          <Btn tone="cream" onClick={onHome}>
            回首頁
          </Btn>
        </div>
        <p className="text-center text-sm font-bold text-forest-deep/60">雙手舉高 1.5 秒也可以再玩一次</p>
      </div>
    </div>
  )
}

const Stat = ({ k, v }: { k: string; v: number | string }) => (
  <div className="rounded-xl bg-forest/5 py-1">
    <div className="text-xs text-forest-deep/60">{k}</div>
    <div className="text-lg font-black tabular-nums">{v}</div>
  </div>
)

function Gains({ r }: { r: SavedResult }) {
  const g = r.gained
  return (
    <div className="mt-3 rounded-xl bg-leaf/20 p-2 text-sm font-bold">
      獲得：森林種子 {g.seeds}・陽光 {g.sun}・水滴 {g.water}・星星 {g.stars}
      {r.newBadges.length > 0 && <div className="mt-1 font-black text-forest">新徽章：{r.newBadges.map((b) => ACHIEVEMENTS.find((a) => a.id === b)?.name).join('、')}</div>}
    </div>
  )
}
