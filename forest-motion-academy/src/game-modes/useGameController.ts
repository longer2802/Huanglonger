import { useCallback, useEffect, useRef, useState } from 'react'
import { GameSession } from '../game-engine/GameSession'
import type { GameConfig, GameEvent, PlayerInput } from '../game-engine/types'
import { vision, type VisionSnapshot } from '../vision/VisionSession'
import { speak, stopSpeech } from '../audio/speech'
import { sfx } from '../audio/sfx'
import { layoutTargets, touchedTarget, type Target } from './airtap'
import { visibleRect, coverFit } from '../utils/coords'
import { PLAYER_NAMES } from '../components/ui'
import { zonesFor } from '../tracking/PlayerTracker'

export interface HostLine {
  text: string
  mood: 'idle' | 'wave' | 'cheer' | 'encourage' | 'victory'
  at: number
}

export interface Burst {
  id: number
  x: number
  y: number
  color: string
  text?: string
}

/** 把遊戲狀態機接上攝影機辨識、語音、音效與畫面 */
export function useGameController(cfg: GameConfig | null, stageSize: () => { w: number; h: number }) {
  const gameRef = useRef<GameSession | null>(null)
  const targetsRef = useRef<(Target[] | null)[]>([])
  const [, setVersion] = useState(0)
  const [host, setHost] = useState<HostLine>({ text: '準備好了嗎？', mood: 'wave', at: 0 })
  const [bursts, setBursts] = useState<Burst[]>([])
  const [lastResult, setLastResult] = useState<{ correct: boolean; player: number } | null>(null)
  const bump = useCallback(() => setVersion((v) => v + 1), [])
  const say = (text: string, mood: HostLine['mood'] = 'idle', voice = true) => {
    setHost({ text, mood, at: performance.now() })
    if (voice) void speak(text, 4000)
  }

  useEffect(() => {
    if (!cfg) return
    const g = new GameSession(cfg, () => vision.perf.frameIntervalMs)
    gameRef.current = g
    targetsRef.current = cfg.players.map(() => null)
    const off = g.on((e: GameEvent) => {
      const names = (ps: number[]) => ps.map((p) => (cfg.players.length > 1 ? cfg.players[p].name || PLAYER_NAMES[p] : '你')).join('和')
      switch (e.type) {
        case 'read':
          setHost({ text: '請聽題目！', mood: 'idle', at: performance.now() })
          setLastResult(null)
          void speak([{ text: '請聽題目', lang: 'zh' }, ...e.segments]).then(() => g.readDone())
          break
        case 'countdown':
          sfx.tick()
          setHost({ text: String(e.n), mood: 'idle', at: performance.now() })
          break
        case 'buzzOpen':
          sfx.go()
          say('開始搶答！', 'wave', false)
          break
        case 'locked':
          sfx.buzz()
          say(e.players.length > 1 ? `${names(e.players)}同時舉手，一起作答！` : `${names(e.players)}取得答題權！`, 'wave')
          break
        case 'answer':
          if (e.correct) {
            sfx.correct()
            if (cfg.mode === 'airtap') sfx.pop()
            say(e.steal ? '補答成功！' : '太棒了！答對了！', 'cheer')
          } else {
            sfx.wrong()
            say('差一點點，再想想看！', 'encourage')
          }
          setLastResult({ correct: e.correct, player: e.player })
          addBurst(e.player, e.correct, e.gained + e.bonus)
          break
        case 'streak':
          sfx.combo()
          say(`連續答對 ${e.streak} 題！`, 'victory')
          break
        case 'timeout':
          say('時間到！我們一起看答案。', 'encourage')
          break
        case 'boss':
          if (e.kind === 'counter') sfx.counter()
          else sfx.hit()
          if (e.kind === 'special') say('連續答對三題，森林之光特殊技能！', 'victory')
          break
        case 'paused':
          sfx.pause()
          stopSpeech()
          break
        case 'finished':
          sfx.finish()
          stopSpeech()
          void speak('恭喜你們完成挑戰！', 4000)
          break
        case 'state':
          if (e.state === 'ANSWERING' && cfg.mode === 'airtap') layoutAir(g)
          if (e.state === 'NEXT_QUESTION') targetsRef.current = cfg.players.map(() => null)
          break
      }
      bump()
    })
    const addBurst = (player: number, correct: boolean, pts: number) => {
      const id = Math.random()
      const xs = cfg.players.length > 1 ? [0.25, 0.75] : [0.5]
      const t = targetsRef.current[player]?.[g.current?.correctIndex ?? 0]
      setBursts((b) => [...b, { id, x: t ? t.x : xs[player] ?? 0.5, y: t ? t.y : 0.55, color: correct ? '#FFD66B' : '#83C9F4', text: pts > 0 ? `+${pts}` : undefined }])
      setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 1300)
    }
    const layoutAir = (g: GameSession) => {
      const snap = vision.last
      if (!snap || !g.current) return
      const { w, h } = stageSize()
      const v = { w: snap.frame.aspect * 480, h: 480 }
      const fit = coverFit(v.w, v.h, w, h)
      const vis = visibleRect(fit, w, h)
      const zones = zonesFor(cfg.players.length)
      // 題目卡在上方約 30%，答案不放在那裡
      const bounds = { x0: vis.x0 + 0.02, y0: vis.y0 + (vis.y1 - vis.y0) * 0.3, x1: vis.x1 - 0.02, y1: vis.y1 - 0.04 }
      targetsRef.current = cfg.players.map((_, i) => {
        if (!g.answering.includes(i)) return null
        const b = snap.players[i]?.body
        if (!b || !b.valid) return null
        return layoutTargets(b, g.current!.options.length, snap.frame.aspect, bounds, zones[i])
      })
    }

    let raf = 0
    const inputsFrom = (snap: VisionSnapshot | null): PlayerInput[] =>
      cfg.players.map((_, i) => {
        const p = snap?.players[i]
        const gesture = p?.gesture ?? { posture: 'unknown' as const, lean: 'unknown' as const, raised: false, down: false, squat: false, leanDeg: 0 }
        let tap: number | null = null
        const ts = targetsRef.current[i]
        if (cfg.mode === 'airtap' && ts && p?.body?.valid && p.reliable) tap = touchedTarget(p.body, ts, snap!.frame.aspect)
        if (cfg.mode === 'airtap' && g.state === 'ANSWERING' && !ts && p?.reliable) layoutAir(g)
        return { reliable: !!p?.reliable, present: !!p && p.status !== 'lost', gesture, tap }
      })
    let unsub = () => {}
    if (cfg.manual) {
      // 手動模式：沒有攝影機，用畫面計時推進
      const loop = (t: number) => {
        g.tick(t, cfg.players.map(() => ({ reliable: true, present: true, gesture: { posture: 'neutral', lean: 'center', raised: false, down: true, squat: false, leanDeg: 0 }, tap: null })))
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
    } else {
      unsub = vision.subscribe((snap) => g.tick(snap.t, inputsFrom(snap)))
    }
    g.start(performance.now())
    const iv = setInterval(bump, 100)
    return () => {
      off()
      unsub()
      cancelAnimationFrame(raf)
      clearInterval(iv)
      stopSpeech()
    }
  }, [cfg, bump, stageSize])

  return { game: gameRef.current, targets: targetsRef.current, host, bursts, lastResult }
}
