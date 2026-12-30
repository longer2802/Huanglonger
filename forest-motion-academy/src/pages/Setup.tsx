import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Page, Chip, Btn, PLAYER_COLORS, PLAYER_NAMES } from '../components/ui'
import { useSettings, DEFAULT_SETUP, type LastSetup } from '../stores/settings'
import { MODE_INFO } from './modes'
import { PoseGlyph } from '../components/PoseGlyph'
import { SUBJECT_NAME, type GameModeId, type Subject } from '../types/question'
import { subjectsFor, unitsFor } from '../question-bank/select'
import { listProfiles } from '../services/learningService'
import { db, type CustomBank, type Profile } from '../storage/db'
import { Character, characterForSubject } from '../characters/Characters'

type Step = 'players' | 'mode' | 'grade' | 'subject' | 'unit' | 'options'
const STEP_TITLE: Record<Step, string> = {
  players: '步驟一：幾位玩家？',
  mode: '步驟二：選擇遊戲模式',
  grade: '步驟三：選擇年級',
  subject: '步驟四：選擇科目',
  unit: '步驟五：選擇單元',
  options: '步驟六：難度與題數',
}

export default function Setup() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { last, set } = useSettings()
  const [s, setS] = useState<LastSetup>(() => ({ ...DEFAULT_SETUP, ...(last ?? {}) }))
  const [step, setStep] = useState<Step>(params.get('quick') ? 'grade' : 'players')
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [banks, setBanks] = useState<CustomBank[]>([])
  useEffect(() => {
    void listProfiles().then(setProfiles)
    void db.banks.toArray().then(setBanks)
  }, [])
  const up = (p: Partial<LastSetup>) => setS((o) => ({ ...o, ...p }))
  const steps: Step[] = ['players', 'mode', 'grade', 'subject', 'unit', 'options']
  const idx = steps.indexOf(step)
  const units = useMemo(() => (s.bankId ? [] : unitsFor(s.grades[0], s.subject)), [s.grades, s.subject, s.bankId])
  const next = () => {
    let n = steps[idx + 1]
    if (n === 'unit' && (!units.length || s.subject === 'mixed' || s.bankId)) n = 'options'
    if (n) setStep(n)
    else start()
  }
  const back = () => {
    let p = steps[idx - 1]
    if (p === 'unit' && (!units.length || s.subject === 'mixed' || s.bankId)) p = 'subject'
    if (p) setStep(p)
    else nav('/')
  }
  const start = () => {
    set({ last: s })
    nav('/play')
  }
  const perPlayerGrade = s.mode === 'coop' && s.players > 1
  const subjects: (Subject | 'mixed')[] = ['mixed', ...subjectsFor(s.grades[0])]

  return (
    <Page title="開始遊戲" back="/">
      <div className="mb-4 flex gap-1.5" aria-hidden>
        {steps.map((x, i) => (
          <div key={x} className={`h-2 flex-1 rounded-full ${i <= idx ? 'bg-forest' : 'bg-forest/15'}`} />
        ))}
      </div>
      <h2 className="mb-4 text-2xl font-black">{STEP_TITLE[step]}</h2>

      {step === 'players' && (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2].map((n) => (
            <button key={n} onClick={() => up({ players: n })} aria-pressed={s.players === n} className={`card flex items-center gap-4 p-5 text-left ring-4 ${s.players === n ? 'ring-forest' : 'ring-transparent'}`}>
              <div className="flex">
                {Array.from({ length: n }, (_, i) => (
                  <PoseGlyph key={i} g="both" size={56} color={PLAYER_COLORS[i]} />
                ))}
              </div>
              <div>
                <div className="text-2xl font-black">{n === 1 ? '單人' : '雙人對戰'}</div>
                <div className="text-sm font-bold text-forest-deep/70">{n === 1 ? '一個人站在鏡頭前' : '左邊紅隊、右邊藍隊，各站一邊'}</div>
              </div>
            </button>
          ))}
          <div className="card col-span-full p-4 text-sm font-bold text-forest-deep/70">三人、四人模式已預留架構，需完成實機測試後才會開放。</div>
          <ProfilePicker s={s} up={up} profiles={profiles} />
        </div>
      )}

      {step === 'mode' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(MODE_INFO) as GameModeId[]).map((m) => (
            <button key={m} onClick={() => up({ mode: m })} aria-pressed={s.mode === m} className={`card p-4 text-left ring-4 ${s.mode === m ? 'ring-forest' : 'ring-transparent'}`}>
              <div className="mb-2 flex gap-1">
                {MODE_INFO[m].glyphs.map((g, i) => (
                  <PoseGlyph key={i} g={g} size={34} />
                ))}
              </div>
              <div className="text-xl font-black">{MODE_INFO[m].name}</div>
              <div className="mt-1 text-sm font-bold text-forest-deep/70">{MODE_INFO[m].desc}</div>
            </button>
          ))}
        </div>
      )}

      {step === 'grade' && (
        <div className="space-y-5">
          {(perPlayerGrade ? [0, 1] : [0]).map((p) => (
            <div key={p}>
              {perPlayerGrade && (
                <div className="mb-2 font-black" style={{ color: PLAYER_COLORS[p] }}>
                  {PLAYER_NAMES[p]}的年級
                </div>
              )}
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {[1, 2, 3, 4, 5, 6].map((g) => (
                  <Chip key={g} active={s.grades[p] === g} color={perPlayerGrade ? PLAYER_COLORS[p] : undefined} onClick={() => up({ grades: s.grades.map((x, i) => (i === p ? g : x)), twoChoice: p === 0 ? g <= 1 : s.twoChoice, unit: null })}>
                    {g} 年級
                  </Chip>
                ))}
              </div>
            </div>
          ))}
          {perPlayerGrade && <p className="text-sm font-bold text-forest-deep/70">合作模式會輪流出題，每個人拿到符合自己年級的題目，大人小孩都能有成就感。</p>}
        </div>
      )}

      {step === 'subject' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {subjects.map((sub) => (
              <button key={sub} onClick={() => up({ subject: sub, unit: null, bankId: null })} aria-pressed={s.subject === sub && !s.bankId} className={`card flex items-center gap-2 p-3 text-left ring-4 ${s.subject === sub && !s.bankId ? 'ring-forest' : 'ring-transparent'}`}>
                <Character id={sub === 'mixed' ? 'bear' : characterForSubject(sub)} size={56} />
                <span className="text-xl font-black">{sub === 'mixed' ? '綜合挑戰' : SUBJECT_NAME[sub]}</span>
              </button>
            ))}
          </div>
          {banks.length > 0 && (
            <div>
              <div className="mb-2 font-black">或使用自訂題庫</div>
              <div className="flex flex-wrap gap-2">
                {banks.map((b) => (
                  <Chip key={b.id} active={s.bankId === b.id} onClick={() => up({ bankId: b.id, subject: 'mixed', unit: null })}>
                    {b.name}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          {s.grades[0] <= 2 && <p className="text-sm font-bold text-forest-deep/70">一、二年級的自然與社會內容整合在「生活」課程。</p>}
        </div>
      )}

      {step === 'unit' && (
        <div className="flex flex-wrap gap-2">
          <Chip active={!s.unit} onClick={() => up({ unit: null })}>
            全部單元
          </Chip>
          {units.map((u) => (
            <Chip key={u} active={s.unit === u} onClick={() => up({ unit: u })}>
              {u}
            </Chip>
          ))}
        </div>
      )}

      {step === 'options' && (
        <div className="space-y-5">
          <Field label="難度">
            {([null, 1, 2, 3] as const).map((d) => (
              <Chip key={String(d)} active={s.difficulty === d} onClick={() => up({ difficulty: d })}>
                {d === null ? '不限' : ['簡單', '普通', '挑戰'][d - 1]}
              </Chip>
            ))}
          </Field>
          <Field label="題數">
            {[5, 10, 15, 20].map((n) => (
              <Chip key={n} active={s.count === n} onClick={() => up({ count: n })}>
                {n} 題
              </Chip>
            ))}
          </Field>
          {(s.mode === 'buzzer' || s.mode === 'choice' || s.mode === 'coop') && (
            <Field label="作答方式">
              <Chip active={!s.twoChoice} onClick={() => up({ twoChoice: false })}>
                四選一
              </Chip>
              <Chip active={s.twoChoice} onClick={() => up({ twoChoice: true })}>
                二選一（低年級建議）
              </Chip>
            </Field>
          )}
          {s.mode === 'truefalse' && (
            <Field label="是非王玩法">
              <Chip active={s.tfVariant === 'arms'} onClick={() => up({ tfVariant: 'arms' })}>
                手臂模式（對：舉高／錯：張開）
              </Chip>
              <Chip active={s.tfVariant === 'squat'} onClick={() => up({ tfVariant: 'squat' })}>
                運動模式（錯：輕輕蹲下）
              </Chip>
            </Field>
          )}
          <Field label="身體活動">
            <Chip active={!s.seated} onClick={() => up({ seated: false })}>
              站姿
            </Chip>
            <Chip active={s.seated} onClick={() => up({ seated: true })}>
              坐姿／低活動量模式
            </Chip>
          </Field>
          {s.mode === 'truefalse' && s.tfVariant === 'squat' && <p className="text-sm font-bold text-coral">運動模式需要鏡頭拍到膝蓋和腳，請站遠一點。</p>}
        </div>
      )}

      <div className="sticky bottom-0 mt-8 flex gap-3 bg-cream/95 py-4">
        <Btn tone="cream" onClick={back} className="flex-1">
          上一步
        </Btn>
        <Btn onClick={next} className="flex-[2] text-xl">
          {step === 'options' ? '開始！' : '下一步'}
        </Btn>
      </div>
    </Page>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 font-black">{label}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

function ProfilePicker({ s, up, profiles }: { s: LastSetup; up: (p: Partial<LastSetup>) => void; profiles: Profile[] }) {
  if (!profiles.length)
    return (
      <div className="card col-span-full p-4 text-sm font-bold text-forest-deep/70">
        想保存錯題本和學習森林？到「家長設定 → 玩家檔案」建立暱稱（不需要真實姓名）。沒有選玩家檔案時以訪客遊玩，不會保存紀錄。
      </div>
    )
  return (
    <div className="card col-span-full space-y-3 p-4">
      <div className="font-black">誰要玩？（選擇後會保存錯題與獎勵）</div>
      {Array.from({ length: s.players }, (_, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <span className="w-14 font-black" style={{ color: PLAYER_COLORS[i] }}>
            {PLAYER_NAMES[i]}
          </span>
          <Chip active={!s.profileIds[i]} onClick={() => up({ profileIds: s.profileIds.map((x, k) => (k === i ? null : x)) })}>
            訪客
          </Chip>
          {profiles.map((p) => (
            <Chip
              key={p.id}
              active={s.profileIds[i] === p.id}
              color={p.color}
              onClick={() => {
                const ids = [...s.profileIds]
                ids[i] = p.id
                const grades = [...s.grades]
                grades[i] = p.grade
                up({ profileIds: ids, grades })
              }}
            >
              {p.nickname}
            </Chip>
          ))}
        </div>
      ))}
    </div>
  )
}
