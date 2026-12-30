import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Camera, Hand, MonitorSmartphone } from 'lucide-react'
import { CameraStage, type StageHandle } from '../components/CameraStage'
import { useSettings, DEFAULT_SETUP, type LastSetup } from '../stores/settings'
import { vision } from '../vision/VisionSession'
import { CAMERA_ERROR_TEXT, CameraManager, type CameraError } from '../camera/CameraManager'
import { PlayerCalibration, STEP_TEXT, HINT_TEXT } from '../calibration/CalibrationManager'
import { zonesFor } from '../tracking/PlayerTracker'
import { Btn, PLAYER_COLORS, PLAYER_NAMES, Ring } from '../components/ui'
import { Character } from '../characters/Characters'
import { PoseGlyph, GLYPH_TEXT, type Glyph } from '../components/PoseGlyph'
import { MODE_INFO } from './modes'
import { selectQuestions } from '../question-bank/select'
import { db } from '../storage/db'
import { recentIds } from '../services/recent'
import type { GameConfig } from '../game-engine/types'
import { GameView, type Scene } from './play/GameView'
import { ForestBackdrop } from '../components/ForestBackdrop'
import { ResultView } from './play/ResultView'
import { keepAwake } from '../utils/screen'
import { hasVoice, speak, stopSpeech } from '../audio/speech'
import { HoldTracker } from '../gestures/GestureRecognizer'
import { sfx } from '../audio/sfx'
import { listProfiles } from '../services/learningService'
import type { GameSession } from '../game-engine/GameSession'
import { DEFAULT_CALIB, SEATED_CALIB } from '../calibration/types'
import type { Question } from '../types/question'
import { shuffle } from '../utils/random'

type Phase = 'intro' | 'calibrate' | 'tutorial' | 'game' | 'result'

const useVisionStatus = () =>
  useSyncExternalStore(
    (cb) => vision.onStatus(cb),
    () => vision.status + '|' + (vision.error?.code ?? '') + '|' + vision.slowDevice,
  )

export default function Play() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const review = params.get('review') === '1'
  const st = useSettings()
  const setup: LastSetup = useMemo(() => ({ ...DEFAULT_SETUP, ...(st.last ?? {}) }), [st.last])
  const [phase, setPhase] = useState<Phase>('intro')
  const [manual, setManual] = useState(false)
  const [cfg, setCfg] = useState<GameConfig | null>(null)
  const [finished, setFinished] = useState<GameSession | null>(null)
  const stageRef = useRef<StageHandle>(null)
  const status = useVisionStatus()
  const zones = useMemo(() => zonesFor(setup.players), [setup.players])
  const [scene, setScene] = useState<Scene>('day')
  const stageSize = useCallback(() => stageRef.current?.size() ?? { w: 1, h: 1 }, [])

  // 離開頁面：停止攝影機、釋放模型、停止語音與螢幕常亮
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) vision.pause()
      else vision.resume()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      vision.stop()
      stopSpeech()
      void keepAwake(false)
    }
  }, [])

  const startCamera = async () => {
    vision.mirror = st.facing === 'user' ? st.mirror : false
    const v = stageRef.current?.video
    if (!v) return
    await vision.start(v, setup.players, { facingMode: st.facing, deviceId: st.deviceId ?? undefined, mode: st.perf })
    if (vision.status === 'running') {
      void keepAwake(true)
      setPhase('calibrate')
    }
  }

  const buildConfig = useCallback(
    async (isManual: boolean): Promise<GameConfig> => {
      const custom = setup.bankId ? await db.custom.where('bankId').equals(setup.bankId).toArray() : []
      const speech = st.voice && hasVoice('en')
      const recent = recentIds()
      const profiles = await listProfiles()
      const players = Array.from({ length: setup.players }, (_, i) => {
        const prof = profiles.find((p) => p.id === setup.profileIds[i])
        return { name: prof?.nickname ?? (setup.players > 1 ? PLAYER_NAMES[i] : '玩家'), color: PLAYER_COLORS[i], grade: setup.grades[i] ?? setup.grades[0], profileId: prof?.id }
      })
      const pick = (grade: number, count: number, seed: number) =>
        selectQuestions({ grade, subject: setup.subject, unit: setup.unit, difficulty: setup.difficulty, count, mode: setup.mode, speech, custom, customOnly: !!setup.bankId, recent, seed })
      const reviewQs = review ? (JSON.parse(sessionStorage.getItem('fma.reviewQuestions') ?? '[]') as Question[]) : []
      const questions = reviewQs.length
        ? [shuffle(reviewQs)]
        : setup.mode === 'coop' && setup.players > 1
          ? players.map((p, i) => pick(p.grade, Math.ceil(setup.count / setup.players), Date.now() + i))
          : [pick(setup.grades[0], setup.count, Date.now())]
      return {
        mode: setup.mode,
        players,
        questions,
        rules: st.rules,
        twoChoice: setup.twoChoice,
        tfVariant: setup.tfVariant,
        answerTimeoutMs: st.answerSec * 1000,
        buzzTimeoutMs: 15000,
        explanationMs: st.explanationSec * 1000,
        manual: isManual,
      }
    },
    [setup, st.voice, st.rules, st.answerSec, st.explanationSec, review],
  )

  const startGame = async (isManual = manual) => {
    const c = await buildConfig(isManual)
    if (!c.questions.flat().length) {
      alert('這個設定沒有可用的題目，請換一個科目或題庫。')
      return
    }
    setCfg(c)
    setPhase('game')
  }

  const [statusName, errCode] = status.split('|')
  const camErr = vision.error?.kind === 'camera' ? (errCode as CameraError) : null
  const engineErr = vision.error?.kind === 'engine'

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#DDEFD6]">
      {st.view === 'avatar' && <ForestBackdrop variant={scene} className="absolute inset-0 h-full w-full opacity-90" />}
      <CameraStage ref={stageRef} view={st.view} mirror={vision.mirror} zones={phase === 'calibrate' || (phase === 'game' && setup.players > 1) ? zones : null} />

      {phase === 'intro' && (
        <div className="absolute inset-0 z-10 overflow-y-auto bg-cream/95">
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-5 py-8 text-center">
            <Character id="bear" mood="wave" size={150} />
            <h1 className="text-3xl font-black">{MODE_INFO[setup.mode].name}</h1>
            <p className="font-bold text-forest-deep/80">{MODE_INFO[setup.mode].desc}</p>
            <div className="card w-full p-4 text-left text-sm font-bold leading-relaxed">
              <p className="mb-2 flex items-center gap-2 text-base font-black">
                <Camera className="h-5 w-5" /> 為什麼要開鏡頭？
              </p>
              <p>森友體感學堂用前鏡頭辨識手臂和身體的動作來作答。影像只在這台裝置上辨識，<b>不會上傳、不會錄影、也不會存檔</b>；離開遊戲就會關閉鏡頭。</p>
              <p className="mt-2">把手機或平板放在電視旁、離玩家約 2～3 公尺，讓鏡頭拍得到頭和雙手（運動模式要拍到腳）。投影到電視的方法請看 <Link className="underline" to="/help#tv">使用說明</Link>。</p>
            </div>
            {statusName === 'starting' && <p className="font-black text-forest">正在開啟鏡頭…請按「允許」使用相機。</p>}
            {statusName === 'loadingModel' && <p className="font-black text-forest">正在載入 AI 人體辨識模型（第一次約需下載 20MB，之後可離線使用）…</p>}
            {camErr && <p className="w-full rounded-2xl bg-coral/15 p-3 font-bold text-[#B2432A]" role="alert">{CAMERA_ERROR_TEXT[camErr]}</p>}
            {engineErr && <p className="w-full rounded-2xl bg-coral/15 p-3 font-bold text-[#B2432A]" role="alert">AI 人體辨識模型載入失敗。請確認網路連線後重新整理；若仍失敗，可改用手動模式遊玩。</p>}
            <div className="flex w-full flex-col gap-3 sm:flex-row">
              <Btn className="flex-1 py-4 text-xl" onClick={() => void startCamera()} disabled={statusName === 'starting' || statusName === 'loadingModel' || !CameraManager.supported()}>
                <span className="inline-flex items-center gap-2">
                  <Camera /> 開啟鏡頭
                </span>
              </Btn>
              <Btn
                tone="cream"
                className="flex-1 py-4"
                onClick={() => {
                  setManual(true)
                  void startGame(true)
                }}
              >
                <span className="inline-flex items-center gap-2">
                  <Hand /> 手動模式（觸控作答）
                </span>
              </Btn>
            </div>
            {!CameraManager.supported() && <p className="font-bold text-[#B2432A]">{CAMERA_ERROR_TEXT.unsupported}</p>}
            <p className="text-xs font-bold text-forest-deep/60">手動模式不使用鏡頭，會在畫面上清楚標示「手動模式」。</p>
            <Link to="/" className="font-bold underline">
              回首頁
            </Link>
          </div>
        </div>
      )}

      {phase === 'calibrate' && <Calibration setup={setup} onDone={() => setPhase('tutorial')} />}
      {phase === 'tutorial' && <Tutorial setup={setup} onDone={() => void startGame(false)} />}
      {phase === 'game' && cfg && (
        <GameView
          cfg={cfg}
          stageSize={stageSize}
          onScene={setScene}
          onFinish={(g) => {
            setFinished(g)
            setPhase('result')
          }}
          onQuit={() => nav('/')}
        />
      )}
      {phase === 'result' && finished && (
        <ResultView
          game={finished}
          subject={setup.subject}
          review={review}
          onReplay={() => {
            setFinished(null)
            void startGame(manual)
          }}
          onHome={() => nav('/')}
        />
      )}
      <TestModeBadge />
      {vision.slowDevice && phase !== 'intro' && <div className="fixed bottom-2 left-2 z-40 rounded-xl bg-white/90 px-3 py-2 text-xs font-bold shadow">這台裝置辨識速度較慢，已自動降低辨識頻率。可在家長設定切換「省電模式」。</div>}
      {statusName === 'interrupted' && phase !== 'intro' && (
        <div className="fixed inset-x-0 top-16 z-40 mx-auto w-fit rounded-2xl bg-coral px-4 py-2 font-black text-white shadow-lg">
          <MonitorSmartphone className="mr-1 inline h-5 w-5" />
          {CAMERA_ERROR_TEXT.interrupted}
        </div>
      )}
    </div>
  )
}

/** 攝影機校正：站位、可見度、放下、舉左手、舉右手、雙手舉高、左右傾斜 */
function Calibration({ setup, onDone }: { setup: LastSetup; onDone: () => void }) {
  const zones = useMemo(() => zonesFor(setup.players), [setup.players])
  const calsRef = useRef(zones.map((z) => new PlayerCalibration(z, setup.seated)))
  const [, force] = useState(0)
  const spoken = useRef('')
  useEffect(() => {
    const unsub = vision.subscribe((snap) => {
      const single = setup.players === 1
      calsRef.current.forEach((c, i) => {
        const p = snap.players[i]
        if (p) c.update(p, snap.t, single)
      })
      if (calsRef.current.every((c) => c.step === 'done')) {
        calsRef.current.forEach((c, i) => vision.setCalib(i, c.result!))
        unsub()
        void speak('校正完成！', 2500)
        setTimeout(onDone, 800)
      }
      force((v) => v + 1)
    })
    return unsub
  }, [onDone, setup.players])
  // 語音提示目前步驟（單人時）
  const step0 = calsRef.current[0].step
  useEffect(() => {
    if (spoken.current !== step0 && step0 !== 'done') {
      spoken.current = step0
      void speak(STEP_TEXT[step0], 3000)
    }
  }, [step0])
  const skip = () => {
    calsRef.current.forEach((c, i) => {
      c.skip()
      vision.setCalib(i, setup.seated ? { ...SEATED_CALIB } : { ...DEFAULT_CALIB })
    })
    onDone()
  }
  const snap = vision.last
  const second = setup.players > 1 && snap && snap.detected < 2
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col">
      <div className="safe-t pointer-events-auto mx-auto mt-3 rounded-2xl bg-white/90 px-4 py-2 text-center shadow">
        <div className="text-lg font-black">攝影機校正</div>
        <div className="text-xs font-bold text-forest-deep/70">{setup.seated ? '坐姿模式：手舉過肩膀就算舉手' : '依照提示做動作，系統會記住你的身體比例'}</div>
      </div>
      <div className="flex flex-1">
        {calsRef.current.map((c, i) => (
          <div key={i} className="flex flex-1 flex-col items-center justify-end gap-2 p-3 pb-6">
            {/* 半透明站位輪廓 */}
            <div className="mb-auto mt-6 opacity-40">
              <PoseGlyph g={c.step === 'raiseLeft' ? 'left' : c.step === 'raiseRight' ? 'right' : c.step === 'bothUp' ? 'both' : c.step === 'leanLeft' ? 'leanL' : c.step === 'leanRight' ? 'leanR' : 'neutral'} size={180} color={PLAYER_COLORS[i]} />
            </div>
            <div className="card w-full max-w-sm p-4 text-center" style={{ borderTop: `6px solid ${PLAYER_COLORS[i]}` }}>
              {setup.players > 1 && <div className="font-black" style={{ color: PLAYER_COLORS[i] }}>{PLAYER_NAMES[i]}（{i === 0 ? '左邊' : '右邊'}）</div>}
              <div className="text-2xl font-black">{STEP_TEXT[c.step]}</div>
              {c.hint && c.step !== 'done' && <div className="mt-1 font-bold text-[#B2432A]">{HINT_TEXT[c.hint]}</div>}
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-forest/15">
                <div className="h-full bg-forest transition-all" style={{ width: `${c.progress * 100}%` }} />
              </div>
            </div>
          </div>
        ))}
      </div>
      {second && <div className="mx-auto mb-2 rounded-xl bg-sun px-3 py-1 font-black">{HINT_TEXT.noSecond}</div>}
      <div className="safe-b pointer-events-auto mb-3 flex justify-center gap-3">
        <Btn tone="cream" onClick={skip}>
          略過校正（使用預設值）
        </Btn>
      </div>
    </div>
  )
}

/** 體感動作教學：每個動作做一次（維持 0.6 秒）才開始遊戲 */
function Tutorial({ setup, onDone }: { setup: LastSetup; onDone: () => void }) {
  const glyphs: Glyph[] =
    setup.mode === 'lean' ? ['leanL', 'leanR'] : setup.mode === 'truefalse' ? ['both', setup.tfVariant === 'squat' ? 'squat' : 'out'] : setup.mode === 'airtap' ? ['both'] : setup.twoChoice ? ['left', 'right'] : ['left', 'right', 'both', 'out']
  const all: Glyph[] = setup.mode === 'buzzer' ? ['right', ...glyphs.filter((g) => g !== 'right'), 'cross'] : [...glyphs, 'cross']
  const [done, setDone] = useState<Set<Glyph>>(new Set())
  const doneRef = useRef(new Set<Glyph>())
  const holds = useRef(all.map(() => new HoldTracker<'x'>(600, 2, false)))
  const [prog, setProg] = useState<number[]>(all.map(() => 0))
  useEffect(() => {
    void speak('我們來練習一下動作！', 3000)
    return vision.subscribe((snap) => {
      const g = snap.players.map((p) => p.gesture)
      const match = (gl: Glyph) =>
        g.some((x) => {
          if (gl === 'leanL') return x.lean === 'left'
          if (gl === 'leanR') return x.lean === 'right'
          if (gl === 'squat') return x.squat
          return x.posture === gl
        })
      let changed = false
      all.forEach((gl, i) => {
        if (doneRef.current.has(gl)) return
        if (holds.current[i].update(match(gl) ? 'x' : null, true, snap.t)) {
          doneRef.current.add(gl)
          changed = true
        }
      })
      if (changed) {
        sfx.select()
        setDone(new Set(doneRef.current))
      }
      setProg(holds.current.map((h) => (h.done ? 1 : h.progress)))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const labels = setup.mode === 'truefalse' ? ['對', '錯'] : setup.mode === 'lean' ? ['選左邊', '選右邊'] : ['A', 'B', 'C', 'D']
  return (
    <div className="absolute inset-0 z-10 flex flex-col justify-end">
      <div className="card safe-b mx-auto mb-4 w-[min(96%,900px)] p-4">
        <div className="mb-3 text-center text-xl font-black">體感動作教學：每個動作做一次</div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {all.map((gl, i) => (
            <div key={gl} className={`flex flex-col items-center rounded-2xl p-2 ${done.has(gl) ? 'bg-leaf/30' : 'bg-forest/5'}`}>
              <Ring value={prog[i] ?? 0} size={70} color={done.has(gl) ? '#287653' : '#FF8667'}>
                <PoseGlyph g={gl} size={40} />
              </Ring>
              <div className="mt-1 text-center text-sm font-black">{GLYPH_TEXT[gl]}</div>
              <div className="text-xs font-bold text-forest-deep/60">{gl === 'cross' ? '暫停' : gl === 'right' && setup.mode === 'buzzer' && i === 0 ? '搶答' : labels[glyphs.indexOf(gl)] ?? ''}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-center gap-3">
          <Btn tone="cream" onClick={onDone}>
            略過教學
          </Btn>
          <Btn onClick={onDone} disabled={done.size < all.length - 1}>
            開始遊戲
          </Btn>
        </div>
      </div>
    </div>
  )
}

/** 自動測試注入骨架時，畫面上清楚標示（正式版不會有注入功能） */
function TestModeBadge() {
  const on = useSyncExternalStore(
    (cb) => vision.subscribe(cb),
    () => vision.testMode,
  )
  if (!on) return null
  return <div className="pointer-events-none fixed bottom-1 left-1 z-50 rounded-full bg-[#7a1f1f] px-3 py-1 text-xs font-black text-white">測試模式：骨架資料為自動測試人工產生，非攝影機辨識</div>
}
