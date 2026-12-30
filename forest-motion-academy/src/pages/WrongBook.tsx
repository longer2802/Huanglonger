import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Page, Btn, Chip } from '../components/ui'
import { ProfileTabs } from '../components/ProfileTabs'
import { useProfiles } from '../hooks/useProfiles'
import { reviewAnswer, wrongList } from '../services/learningService'
import type { WrongRow } from '../storage/db'
import { SUBJECT_NAME, type Question, type Subject } from '../types/question'
import { isDue, STAGE_TEXT } from '../learning/review'
import { generateMath } from '../generators/math'
import { shuffle } from '../utils/random'
import { sfx } from '../audio/sfx'
import { useSettings, DEFAULT_SETUP } from '../stores/settings'

export default function WrongBook() {
  const { profiles, current, choose } = useProfiles()
  const [rows, setRows] = useState<WrongRow[]>([])
  const [subject, setSubject] = useState<Subject | 'all'>('all')
  const [kp, setKp] = useState<string | null>(null)
  const [show, setShow] = useState<'due' | 'all' | 'mastered'>('due')
  const [practice, setPractice] = useState<{ q: Question; key: string | null } | null>(null)
  const nav = useNavigate()
  const { set, last } = useSettings()
  const reload = () => {
    if (current) void wrongList(current).then(setRows)
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(reload, [current])
  const now = Date.now()
  const filtered = useMemo(
    () =>
      rows
        .filter((r) => (subject === 'all' || r.question.subject === subject) && (!kp || r.question.knowledgePoint === kp))
        .filter((r) => (show === 'due' ? isDue(r, now) : show === 'mastered' ? r.mastered : !r.mastered))
        .sort((a, b) => a.dueAt - b.dueAt),
    [rows, subject, kp, show, now],
  )
  const due = rows.filter((r) => isDue(r, now))
  const kps = [...new Set(rows.filter((r) => subject === 'all' || r.question.subject === subject).map((r) => r.question.knowledgePoint))]

  const motionReview = () => {
    // 用體感遊戲複習到期的錯題
    sessionStorage.setItem('fma.reviewQuestions', JSON.stringify(due.slice(0, 20).map((r) => r.question)))
    sessionStorage.setItem('fma.reviewProfile', current ?? '')
    set({ last: { ...(last ?? DEFAULT_SETUP), mode: 'choice', players: 1, profileIds: [current, null], bankId: null } })
    nav('/play?review=1')
  }

  return (
    <Page title="我的錯題本">
      <ProfileTabs profiles={profiles} current={current} choose={choose} />
      {current && (
        <>
          <div className="card mb-4 flex flex-wrap items-center gap-3 p-4">
            <div className="flex-1">
              <div className="text-2xl font-black">今天要複習 {due.length} 題</div>
              <div className="text-sm font-bold text-forest-deep/70">答錯的題目會在當天、1 天、3 天、7 天、14 天後再複習一次。感應失敗或沒搶到不會算進來。</div>
            </div>
            {due.length > 0 && <Btn onClick={motionReview}>用體感複習</Btn>}
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            {(['due', 'all', 'mastered'] as const).map((x) => (
              <Chip key={x} active={show === x} onClick={() => setShow(x)}>
                {x === 'due' ? '待複習' : x === 'all' ? '全部錯題' : '已熟練'}
              </Chip>
            ))}
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            <Chip active={subject === 'all'} onClick={() => (setSubject('all'), setKp(null))}>
              全部科目
            </Chip>
            {(Object.keys(SUBJECT_NAME) as Subject[]).map((s) => (
              <Chip key={s} active={subject === s} onClick={() => (setSubject(s), setKp(null))}>
                {SUBJECT_NAME[s]}
              </Chip>
            ))}
          </div>
          {kps.length > 1 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {kps.map((k) => (
                <button key={k} onClick={() => setKp(kp === k ? null : k)} className={`rounded-full px-3 py-1 text-sm font-bold ${kp === k ? 'bg-forest text-white' : 'bg-white ring-1 ring-forest/20'}`}>
                  {k}
                </button>
              ))}
            </div>
          )}
          {filtered.length === 0 && <div className="card p-6 text-center font-bold">這裡沒有題目。{show === 'due' ? '今天的複習都完成了！' : ''}</div>}
          <ul className="space-y-3">
            {filtered.map((r) => (
              <li key={r.key} className="card p-4">
                <div className="text-xs font-black text-forest-deep/60">
                  {SUBJECT_NAME[r.question.subject]}・{r.question.grade} 年級・{r.question.knowledgePoint}・錯 {r.times} 次・{r.mastered ? '已熟練' : isDue(r, now) ? '今天複習' : `下次：${new Date(r.dueAt).toLocaleDateString('zh-TW')}（${STAGE_TEXT[r.stage]}）`}
                </div>
                <div className="mt-1 text-lg font-black">{r.question.question}</div>
                <div className="mt-1 text-sm font-bold">
                  <span className="text-[#B2432A]">當時選：{r.choice ?? '—'}</span>　<span className="text-forest">正確答案：{r.question.correctAnswer}</span>
                </div>
                <div className="text-sm font-bold text-forest-deep/70">解析：{r.question.explanation}</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {!r.mastered && (
                    <Btn tone="sun" className="py-2 text-sm" onClick={() => setPractice({ q: r.question, key: r.key })}>
                      再次挑戰
                    </Btn>
                  )}
                  {r.question.subject === 'math' && (
                    <Btn tone="sky" className="py-2 text-sm" onClick={() => setPractice({ q: generateMath(r.question.grade, Math.random, r.question.knowledgePoint), key: null })}>
                      相似題練習
                    </Btn>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {practice && (
        <PracticeDialog
          q={practice.q}
          onClose={() => setPractice(null)}
          onAnswer={async (choice, correct) => {
            if (practice.key) await reviewAnswer(practice.key, correct, choice)
            reload()
          }}
        />
      )}
    </Page>
  )
}

function PracticeDialog({ q, onClose, onAnswer }: { q: Question; onClose: () => void; onAnswer: (choice: string, correct: boolean) => Promise<void> }) {
  const options = useMemo(() => (q.questionType === 'truefalse' ? ['對', '錯'] : shuffle(q.options)), [q])
  const [picked, setPicked] = useState<string | null>(null)
  const correct = picked === q.correctAnswer
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-forest-deep/50 p-4" role="dialog" aria-modal>
      <div className="card w-full max-w-lg p-5">
        <div className="text-xl font-black">{q.question}</div>
        <div className="mt-3 grid gap-2">
          {options.map((o) => (
            <button
              key={o}
              disabled={!!picked}
              onClick={() => {
                setPicked(o)
                const ok = o === q.correctAnswer
                ok ? sfx.correct() : sfx.wrong()
                void onAnswer(o, ok)
              }}
              className={`rounded-2xl p-3 text-left text-lg font-black ring-2 ${picked && o === q.correctAnswer ? 'bg-leaf/30 ring-forest' : picked === o ? 'bg-coral/20 ring-coral' : 'bg-white ring-forest/15'}`}
            >
              {o}
            </button>
          ))}
        </div>
        {picked && (
          <div className="mt-3 font-bold">
            <div className={correct ? 'text-forest' : 'text-[#B2432A]'}>{correct ? '答對了！複習進到下一階段。' : '還差一點，明天再試試看！'}</div>
            <div className="text-forest-deep/70">{q.explanation}</div>
          </div>
        )}
        <div className="mt-4 text-right">
          <Btn tone="cream" onClick={onClose}>
            關閉
          </Btn>
        </div>
      </div>
    </div>
  )
}
