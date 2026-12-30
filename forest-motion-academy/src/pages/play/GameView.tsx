import { useEffect, useRef, useState } from 'react'
import { Pause, X, Expand, Flame, Heart } from 'lucide-react'
import type { GameConfig } from '../../game-engine/types'
import { BOSS_HP, BOSS_STAGES, type GameSession } from '../../game-engine/GameSession'
import { useGameController } from '../../game-modes/useGameController'
import { stageOverlay } from '../../components/CameraStage'
import { useSettings } from '../../stores/settings'
import { vision } from '../../vision/VisionSession'
import { Character, characterForSubject } from '../../characters/Characters'
import { PoseGlyph, OPTION_GLYPHS, GLYPH_TEXT } from '../../components/PoseGlyph'
import { Btn, PLAYER_COLORS, Ring } from '../../components/ui'
import { SUBJECT_NAME } from '../../types/question'
import { fullscreenSupported, toggleFullscreen } from '../../utils/screen'
import { MODE_INFO } from '../modes'

export type Scene = 'day' | 'lake' | 'cave' | 'night' | 'final'

const STATUS_TEXT: Record<string, string> = {
  lost: '離開畫面',
  outOfZone: '請回到自己的位置',
  overlap: '靠太近了，請分開站',
  lowConfidence: '看不清楚',
  tracking: '感應中',
}

export function GameView({ cfg, stageSize, onFinish, onQuit, onScene }: { cfg: GameConfig; stageSize: () => { w: number; h: number }; onFinish: (g: GameSession) => void; onQuit: () => void; onScene?: (v: Scene) => void }) {
  const sceneRef = useRef<Scene>('day')
  const st = useSettings()
  const { game: g, targets, host, bursts, lastResult } = useGameController(cfg, stageSize)
  const finishedRef = useRef(false)
  const [diag, setDiag] = useState(st.diagnostics)
  useEffect(() => () => {
    for (const k of Object.keys(stageOverlay)) delete stageOverlay[k as keyof typeof stageOverlay]
  }, [])
  useEffect(() => {
    if (!g) return
    return g.on((e) => {
      if (e.type === 'finished' && !finishedRef.current) {
        finishedRef.current = true
        setTimeout(() => onFinish(g), 1800)
      }
    })
  }, [g, onFinish])
  if (!g) return null
  const p = g.current
  const s = g.state
  const showAnswer = s === 'CHECKING' || s === 'EXPLANATION'
  const answering = s === 'ANSWERING' || s === 'RESET_GESTURE'
  const tf = p?.q.questionType === 'truefalse'
  const mode = cfg.mode
  const glyphFor = (i: number) => (mode === 'lean' ? (i === 0 ? 'leanL' : 'leanR') : tf ? (i === 0 ? 'both' : cfg.tfVariant === 'squat' ? 'squat' : 'out') : OPTION_GLYPHS[i])
  const snap = vision.last
  const remain = g.limitMs ? Math.max(0, g.limitMs - g.elapsed) : 0
  const timerOn = ['ANSWERING', 'BUZZER_OPEN', 'BUZZER_PENDING', 'EXPLANATION'].includes(s)
  const qNum = Math.min(g.index + 1, g.total)
  const sceneVariant = mode === 'coop' ? (['day', 'lake', 'cave', 'night', 'final'] as const)[g.stage] : 'day'
  const char = p ? characterForSubject(p.q.subject) : 'bear'
  const touching = cfg.players.map((_, i) => (mode === 'airtap' && g.slots[i]?.hold.current != null ? Number(g.slots[i].hold.current) : null))
  const progress = cfg.players.map((_, i) => g.slots[i]?.hold.progress ?? 0)
  // 空中拍答案：把氣球資訊交給舞台繪製
  stageOverlay.targets = mode === 'airtap' && (answering || showAnswer) ? targets : undefined
  stageOverlay.targetLabels = p?.options
  stageOverlay.highlight = showAnswer ? (p?.correctIndex ?? null) : null
  stageOverlay.touching = touching
  stageOverlay.progress = progress
  if (onScene && sceneRef.current !== sceneVariant) {
    sceneRef.current = sceneVariant
    queueMicrotask(() => onScene(sceneVariant))
  }

  return (
    <div className="absolute inset-0 z-10 flex flex-col">

      {/* 頂部：分數、題數、倒數 */}
      <header className="safe-t relative z-20 flex items-stretch gap-2 p-2 sm:gap-4 sm:p-3">
        <ScoreCard g={g} i={0} />
        <div className="flex flex-col items-center justify-center rounded-2xl bg-white/90 px-3 py-1 shadow">
          <div className="text-xs font-black text-forest-deep/60">{MODE_INFO[mode].name}</div>
          <div className="text-xl font-black">
            第 {qNum} / {g.total} 題
          </div>
          {timerOn && (
            <div className="text-sm font-black tabular-nums" aria-live="off">
              {Math.ceil(remain / 1000)} 秒
            </div>
          )}
        </div>
        {cfg.players.length > 1 ? <ScoreCard g={g} i={1} /> : <div className="flex-1" />}
        <div className="flex flex-col gap-1">
          <button className="grid h-10 w-10 place-items-center rounded-xl bg-white/90 shadow" aria-label="暫停" onClick={() => g.pause('manual')}>
            <Pause className="h-5 w-5" />
          </button>
          {fullscreenSupported() && (
            <button className="grid h-10 w-10 place-items-center rounded-xl bg-white/90 shadow" aria-label="全螢幕" onClick={() => void toggleFullscreen()}>
              <Expand className="h-5 w-5" />
            </button>
          )}
        </div>
      </header>
      {cfg.manual && <div className="relative z-20 mx-auto -mt-1 rounded-full bg-forest-deep px-3 py-1 text-xs font-black text-cream">手動模式：未使用鏡頭，請用觸控作答</div>}

      {/* 合作打怪：魔王血量 */}
      {mode === 'coop' && (
        <div className="relative z-20 mx-auto mt-1 w-[min(92%,640px)] rounded-2xl bg-white/90 p-2 shadow">
          <div className="flex items-center gap-2 text-sm font-black">
            <span>森林魔王・{BOSS_STAGES[g.stage]}</span>
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-forest/15">
              <div className="h-full rounded-full bg-coral transition-all duration-500" style={{ width: `${(g.boss.hp / BOSS_HP) * 100}%` }} />
            </div>
            <span className="tabular-nums">{g.boss.hp}</span>
            <span className="flex">
              {Array.from({ length: 5 }, (_, i) => (
                <Heart key={i} className="h-4 w-4" fill={i < g.boss.shields ? '#FF8667' : 'none'} color="#FF8667" />
              ))}
            </span>
          </div>
          {p?.turn != null && cfg.players.length > 1 && (
            <div className="mt-1 text-center text-sm font-black" style={{ color: PLAYER_COLORS[p.turn] }}>
              輪到 {cfg.players[p.turn].name}（{cfg.players[p.turn].grade} 年級）
            </div>
          )}
        </div>
      )}

      {/* 題目 */}
      {p && s !== 'FINISHED' && (
        <section className="relative z-20 mx-auto mt-2 w-[min(94%,1100px)]">
          <div className="card flex items-start gap-3 p-3 sm:p-5">
            <Character id={char} size={64} mood={lastResult ? (lastResult.correct ? 'cheer' : 'encourage') : 'idle'} className="hidden shrink-0 sm:block" />
            <div className="flex-1">
              <div className="mb-1 text-xs font-black text-forest-deep/60">
                {SUBJECT_NAME[p.q.subject]}・{p.q.grade} 年級・{p.q.unit}
                {p.q.origin === 'generated' && '・動態出題'}
              </div>
              <h2 className="tv-question font-black">{p.q.unit === '英文聽力' && !showAnswer ? '請聽發音，選出聽到的單字' : p.q.question}</h2>
            </div>
          </div>
        </section>
      )}

      <div className="flex-1" />

      {/* 選項 */}
      {p && mode !== 'airtap' && s !== 'FINISHED' && (
        <section className={`relative z-20 mx-auto mb-2 grid w-[min(96%,1200px)] gap-2 sm:gap-3 ${mode === 'lean' || tf ? 'grid-cols-2' : p.options.length === 2 ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}>
          {p.options.map((o, i) => {
            const isRight = showAnswer && i === p.correctIndex
            const holders = cfg.players.map((_, pi) => pi).filter((pi) => g.slots[pi]?.hold.current === String(i) && g.answering.includes(pi))
            const chosen = cfg.players.map((_, pi) => pi).filter((pi) => g.slots[pi]?.answered === i)
            return (
              <button
                key={i}
                onClick={() => {
                  // 家長／手動模式觸控作答：作答權只有一人時直接作答
                  const who = g.answering.find((pi) => g.slots[pi]?.answered === null)
                  if (who !== undefined) g.manualAnswer(who, i)
                }}
                className={`card relative flex items-center gap-2 p-2 text-left sm:p-3 ${isRight ? 'ring-4 ring-leaf' : ''} ${showAnswer && !isRight ? 'opacity-50' : ''}`}
              >
                <div className="relative shrink-0">
                  {holders.length ? (
                    <Ring value={g.slots[holders[0]].hold.progress} size={64} color={PLAYER_COLORS[holders[0]]}>
                      <PoseGlyph g={glyphFor(i)} size={36} />
                    </Ring>
                  ) : (
                    <div className="grid h-16 w-16 place-items-center rounded-2xl bg-forest/8">
                      <PoseGlyph g={glyphFor(i)} size={40} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-forest-deep/60">
                    {mode === 'lean' ? (i === 0 ? '向左傾' : '向右傾') : tf ? GLYPH_TEXT[glyphFor(i)] : `${'ABCD'[i]}・${GLYPH_TEXT[glyphFor(i)]}`}
                  </div>
                  <div className="tv-option break-words font-black leading-tight">{o}</div>
                </div>
                {chosen.map((pi) => (
                  <span key={pi} className="absolute -top-2 right-2 rounded-full px-2 py-0.5 text-xs font-black text-white" style={{ background: PLAYER_COLORS[pi] }}>
                    {cfg.players[pi].name}
                  </span>
                ))}
              </button>
            )
          })}
        </section>
      )}

      {/* 底部：主持人提示、玩家感應狀態、手動搶答 */}
      <footer className="safe-b relative z-20 flex items-end gap-2 p-2">
        <div className="flex items-end gap-1">
          <Character id="bear" size={70} mood={host.mood} />
          <div className="card mb-3 max-w-[40vw] px-3 py-2 text-base font-black sm:text-xl" aria-live="polite">
            {hostText(g, host.text)}
          </div>
        </div>
        <div className="flex-1" />
        {cfg.manual && (s === 'BUZZER_OPEN' || s === 'BUZZER_PENDING') && (
          <div className="flex gap-2">
            {cfg.players.map((pl, i) => (
              <Btn key={i} style={{ background: PLAYER_COLORS[i] }} onClick={() => g.manualBuzz(i)}>
                {pl.name}搶答
              </Btn>
            ))}
          </div>
        )}
        {!cfg.manual &&
          cfg.players.map((pl, i) => {
            const vp = snap?.players[i]
            return (
              <div key={i} className="rounded-xl bg-white/90 px-2 py-1 text-xs font-black shadow" style={{ borderLeft: `5px solid ${PLAYER_COLORS[i]}` }}>
                {pl.name}：{STATUS_TEXT[vp?.status ?? 'lost']}
              </div>
            )
          })}
      </footer>

      {/* 正確答案與解析 */}
      {s === 'EXPLANATION' && p && (
        <div className="absolute inset-x-0 top-1/4 z-30 mx-auto w-[min(92%,760px)]">
          <div className="card pop-in p-5 text-center">
            <div className="text-sm font-black text-forest">正確答案</div>
            <div className="tv-question font-black text-forest">{p.options[p.correctIndex]}</div>
            <p className="mt-2 text-lg font-bold">{p.q.explanation}</p>
            <div className="mt-3 flex items-center justify-center gap-2 text-sm font-bold text-forest-deep/70">
              {!cfg.manual && (
                <>
                  <PoseGlyph g="both" size={28} /> 雙手舉高可直接下一題・
                </>
              )}
              {Math.ceil(remain / 1000)} 秒後自動下一題
            </div>
            <Btn className="mt-3" onClick={() => g.skipExplanation()}>
              下一題
            </Btn>
          </div>
        </div>
      )}

      {/* 暫停 */}
      {s === 'PAUSED' && (
        <div className="absolute inset-0 z-40 grid place-items-center bg-forest-deep/50 p-4">
          <div className="card w-full max-w-md p-6 text-center">
            <Character id="bear" size={110} mood="encourage" />
            <h2 className="text-2xl font-black">{g.pauseReason === 'playerLeft' ? '有玩家離開畫面了' : g.pauseReason === 'camera' ? '鏡頭中斷了' : '遊戲暫停'}</h2>
            <p className="mt-1 font-bold text-forest-deep/70">{g.pauseReason === 'playerLeft' ? '請回到自己的位置，站好 1 秒後會自動繼續。分數不會改變。' : !cfg.manual ? '雙手舉高 = 繼續・雙手張開 = 結束遊戲' : ''}</p>
            <div className="mt-4 flex justify-center gap-3">
              <Btn onClick={() => g.resume()}>繼續</Btn>
              <Btn tone="coral" onClick={() => g.finish()}>
                結束遊戲
              </Btn>
              <Btn tone="cream" onClick={onQuit} aria-label="回首頁">
                <X />
              </Btn>
            </div>
          </div>
        </div>
      )}

      {/* 倒數大數字 */}
      {s === 'COUNTDOWN' && (
        <div key={g.countdown} className="pop-in pointer-events-none absolute inset-0 z-30 grid place-items-center text-[28vmin] font-black text-white drop-shadow-[0_8px_0_rgba(25,62,50,0.5)]">
          {g.countdown}
        </div>
      )}
      {(s === 'BUZZER_OPEN' || s === 'BUZZER_PENDING') && (
        <div className="pointer-events-none absolute inset-x-0 top-[45%] z-30 text-center">
          <span className="pop-in inline-flex items-center gap-2 rounded-full bg-sun px-6 py-3 text-3xl font-black shadow-lg">
            <PoseGlyph g="right" size={44} /> 舉手搶答！
          </span>
          {[...g.buzzer.earlyRaise].length > 0 && <div className="mt-2 text-lg font-black text-white drop-shadow">太早舉手了，請先放下再舉起</div>}
        </div>
      )}
      {s === 'RESET_GESTURE' && (
        <div className="pointer-events-none absolute inset-x-0 top-[45%] z-30 text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-2xl font-black shadow-lg">
            <PoseGlyph g="neutral" size={40} /> 先把手放下，再比答案
          </span>
        </div>
      )}

      {/* 粒子特效 */}
      {bursts.map((b) => (
        <BurstFx key={b.id} b={b} />
      ))}

      {diag && <Diagnostics onClose={() => setDiag(false)} />}
    </div>
  )
}

function hostText(g: GameSession, fallback: string) {
  if (g.state === 'READING') return '請聽題目！'
  if (g.state === 'ANSWERING' && g.stealing) return '其他玩家可以補答！'
  if (g.state === 'ANSWERING' && g.cfg.mode === 'airtap') return '伸手碰正確的答案！'
  if (g.state === 'ANSWERING' && g.cfg.mode === 'lean') return '身體向左或向右傾斜！'
  if (g.state === 'ANSWERING') return '比出答案的動作，維持一下下！'
  return fallback
}

function ScoreCard({ g, i }: { g: GameSession; i: number }) {
  const sc = g.scores[i]
  const pl = g.cfg.players[i]
  const active = g.answering.includes(i) || g.lockedPlayers.includes(i)
  return (
    <div className={`flex flex-1 items-center gap-2 rounded-2xl bg-white/90 px-3 py-1 shadow transition ${active ? 'ring-4' : ''}`} style={{ borderLeft: `8px solid ${pl.color}`, ['--tw-ring-color' as string]: pl.color }}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-black" style={{ color: pl.color }}>
          {pl.name}
        </div>
        <div className="text-2xl font-black tabular-nums sm:text-3xl">{sc.score}</div>
      </div>
      {sc.streak >= 2 && (
        <div className="flex items-center text-sm font-black text-coral">
          <Flame className="h-5 w-5" fill="#FF8667" /> {sc.streak}
        </div>
      )}
    </div>
  )
}

function BurstFx({ b }: { b: { x: number; y: number; color: string; text?: string } }) {
  const n = Math.round(14 * (useSettings.getState().perf === 'saver' ? 0.4 : 1))
  return (
    <div className="pointer-events-none absolute z-40" style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%` }}>
      {Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2
        return (
          <span
            key={k}
            className="absolute h-3 w-3 rounded-full"
            style={{ background: k % 2 ? b.color : '#82C86A', animation: 'pop-in 0.2s both', transform: `translate(${Math.cos(a) * 80}px, ${Math.sin(a) * 80}px)`, transition: 'transform 0.9s ease-out, opacity 0.9s', opacity: 0.9 }}
          />
        )
      })}
      {b.text && <span className="pop-in absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-sun px-3 py-1 text-2xl font-black shadow">{b.text}</span>}
    </div>
  )
}

function Diagnostics({ onClose }: { onClose: () => void }) {
  const [, f] = useState(0)
  useEffect(() => {
    const iv = setInterval(() => f((x) => x + 1), 300)
    return () => clearInterval(iv)
  }, [])
  const s = vision.last
  const p = vision.perf
  const mem = p.memoryMB()
  return (
    <div className="absolute right-2 top-24 z-50 w-64 rounded-xl bg-black/75 p-2 font-mono text-[11px] text-white">
      <button className="absolute right-1 top-1" onClick={onClose} aria-label="關閉診斷">
        ✕
      </button>
      <div>Camera FPS {p.camera.fps.toFixed(1)}</div>
      <div>Render FPS {p.render.fps.toFixed(1)}</div>
      <div>Detection FPS {p.detect.fps.toFixed(1)}（目標 {vision.detectFps}）</div>
      <div>Inference {p.latencyMs.toFixed(1)} ms・{vision.engine.delegate}・{vision.engine.model}</div>
      <div>偵測人數 {s?.detected ?? 0}</div>
      {mem && <div>記憶體 {mem.toFixed(0)} MB</div>}
      {s?.players.map((pl) => (
        <div key={pl.id} className="mt-1 border-t border-white/20 pt-1">
          P{pl.id + 1} {pl.status} conf {pl.body?.confidence.toFixed(2) ?? '-'} U {pl.body?.U.toFixed(3) ?? '-'}
          <br />
          {pl.gesture.posture} lean {pl.gesture.lean} {pl.gesture.leanDeg.toFixed(0)}° raised {String(pl.gesture.raised)}
        </div>
      ))}
    </div>
  )
}
