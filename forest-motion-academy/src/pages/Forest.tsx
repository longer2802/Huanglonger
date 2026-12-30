import { useEffect, useState } from 'react'
import { Page, Btn } from '../components/ui'
import { ProfileTabs } from '../components/ProfileTabs'
import { useProfiles } from '../hooks/useProfiles'
import { answersOf, getRewards, putRewards, sessionsOf } from '../services/learningService'
import type { AnswerRow, RewardRow, SessionRow } from '../storage/db'
import { PLANT_KINDS, PLANT_STAGES, WATER_COST, nurture, plantSeed, stageOf } from '../learning/forest'
import { analyze, type Analytics } from '../learning/analytics'
import { ACHIEVEMENTS } from '../learning/achievements'
import { SUBJECT_NAME } from '../types/question'
import { sfx } from '../audio/sfx'
import { Sprout, Sun, Droplet, Star } from 'lucide-react'

export default function Forest() {
  const { profiles, current, choose } = useProfiles()
  const [r, setR] = useState<RewardRow | null>(null)
  const [a, setA] = useState<Analytics | null>(null)
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [tab, setTab] = useState<'forest' | 'report' | 'badges'>('forest')
  const [kind, setKind] = useState<string>(PLANT_KINDS[0])
  useEffect(() => {
    if (!current) return
    void getRewards(current).then(setR)
    void answersOf(current).then((rows: AnswerRow[]) => setA(analyze(rows)))
    void sessionsOf(current).then(setSessions)
  }, [current])
  const save = async (n: RewardRow | null) => {
    if (!n) return
    await putRewards(n)
    setR(n)
  }
  return (
    <Page title="我的學習森林">
      <ProfileTabs profiles={profiles} current={current} choose={choose} />
      {current && r && (
        <>
          <div className="mb-4 flex gap-2" role="tablist">
            {(
              [
                ['forest', '森林'],
                ['report', '學習報告'],
                ['badges', '成就徽章'],
              ] as const
            ).map(([k, t]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-2xl px-4 py-2 font-black ${tab === k ? 'bg-forest text-cream' : 'bg-white ring-1 ring-forest/20'}`}>
                {t}
              </button>
            ))}
          </div>

          {tab === 'forest' && (
            <>
              <div className="card mb-4 grid grid-cols-4 gap-2 p-3 text-center font-black">
                <Res icon={<Sprout />} k="種子" v={r.seeds} />
                <Res icon={<Sun />} k="陽光" v={r.sun} />
                <Res icon={<Droplet />} k="水滴" v={r.water} />
                <Res icon={<Star />} k="星星" v={r.stars} />
              </div>
              <p className="mb-3 text-sm font-bold text-forest-deep/70">完成一局得到種子，答對得到陽光，複習答對和連續答對得到水滴與星星。所有獎勵只能靠學習取得，沒有任何購買或抽獎。</p>
              <div className="card relative mb-4 min-h-64 overflow-hidden bg-gradient-to-b from-[#CDEBF7] to-[#BFE3A6] p-4">
                {r.plants.length === 0 && <p className="relative z-10 text-center font-black">森林還是空的，種下第一顆種子吧！</p>}
                <div className="relative z-10 grid grid-cols-3 gap-3 sm:grid-cols-5">
                  {r.plants.map((p) => {
                    const st = stageOf(p.growth)
                    return (
                      <div key={p.id} className="flex flex-col items-center rounded-2xl bg-white/60 p-2">
                        <PlantArt stage={st} kind={p.kind} />
                        <div className="text-sm font-black">{p.kind}</div>
                        <div className="text-xs font-bold">
                          {PLANT_STAGES[st].name}・{p.growth}%
                        </div>
                        {p.growth < 100 && (
                          <button
                            className="mt-1 rounded-full bg-sky px-3 py-1 text-xs font-black disabled:opacity-40"
                            disabled={r.sun < WATER_COST.sun || r.water < WATER_COST.water}
                            onClick={() => {
                              sfx.pop()
                              void save(nurture(r, p.id))
                            }}
                          >
                            澆水照顧
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
              <div className="card flex flex-wrap items-center gap-2 p-3">
                <span className="font-black">種下：</span>
                {PLANT_KINDS.map((k) => (
                  <button key={k} onClick={() => setKind(k)} className={`rounded-full px-3 py-1 text-sm font-bold ${kind === k ? 'bg-forest text-cream' : 'bg-white ring-1 ring-forest/20'}`}>
                    {k}
                  </button>
                ))}
                <Btn
                  className="ml-auto py-2"
                  disabled={r.seeds < 1}
                  onClick={() => {
                    sfx.select()
                    void save(plantSeed(r, kind, Date.now()))
                  }}
                >
                  種下種子
                </Btn>
              </div>
              <p className="mt-2 text-xs font-bold text-forest-deep/60">
                澆水一次需要 {WATER_COST.sun} 個陽光和 {WATER_COST.water} 滴水，植物會長大 {WATER_COST.growth}%。
              </p>
            </>
          )}

          {tab === 'report' && a && <Report a={a} sessions={sessions} />}

          {tab === 'badges' && (
            <div className="grid gap-3 sm:grid-cols-3">
              {ACHIEVEMENTS.map((x) => {
                const got = r.badges.includes(x.id)
                return (
                  <div key={x.id} className={`card p-4 ${got ? '' : 'opacity-50 grayscale'}`}>
                    <div className="text-3xl" aria-hidden>
                      {got ? '🏅' : '🔒'}
                    </div>
                    <div className="text-lg font-black">{x.name}</div>
                    <div className="text-sm font-bold text-forest-deep/70">{x.desc}</div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </Page>
  )
}

const Res = ({ icon, k, v }: { icon: React.ReactNode; k: string; v: number }) => (
  <div className="flex flex-col items-center">
    <div className="text-forest">{icon}</div>
    <div className="text-xs">{k}</div>
    <div className="text-2xl tabular-nums">{v}</div>
  </div>
)

function PlantArt({ stage, kind }: { stage: number; kind: string }) {
  const flower = kind === '櫻花' ? '#F7A8C4' : kind === '油桐花' ? '#FFFFFF' : kind === '蘋果樹' ? '#E5484D' : kind === '楓樹' ? '#E8743B' : '#FFD66B'
  const crown = kind === '楓樹' ? '#D9822B' : '#3E9A5B'
  const h = [10, 22, 34, 50, 64, 64][stage]
  return (
    <svg viewBox="0 0 80 90" width={80} height={90} aria-hidden>
      <ellipse cx="40" cy="84" rx="26" ry="5" fill="#8B5E3C" opacity="0.5" />
      {stage === 0 ? (
        <ellipse cx="40" cy="78" rx="7" ry="5" fill="#8B5E3C" />
      ) : (
        <>
          <rect x="37" y={82 - h} width="6" height={h} rx="3" fill="#8B5E3C" />
          {stage === 1 && <path d="M40 66 q-12 -6 -12 -14 q10 0 12 14 q2 -14 12 -14 q0 8 -12 14" fill="#6CC070" />}
          {stage >= 2 && <circle cx="40" cy={82 - h} r={[0, 0, 12, 18, 24, 26][stage]} fill={crown} />}
          {stage >= 3 && <circle cx="28" cy={88 - h} r={[0, 0, 0, 10, 14, 16][stage]} fill={crown} />}
          {stage >= 3 && <circle cx="52" cy={88 - h} r={[0, 0, 0, 10, 14, 16][stage]} fill={crown} />}
          {stage === 5 && [0, 1, 2, 3, 4].map((i) => <circle key={i} cx={24 + i * 8} cy={78 - h + (i % 2) * 10} r="4" fill={flower} stroke="#193E32" strokeWidth="0.5" />)}
        </>
      )}
    </svg>
  )
}

function Report({ a, sessions }: { a: Analytics; sessions: SessionRow[] }) {
  const max = Math.max(1, ...a.last7.map((d) => d.total))
  const together = sessions.filter((s) => s.together).length
  return (
    <div className="space-y-4">
      <div className="card grid grid-cols-2 gap-3 p-4 text-center sm:grid-cols-4">
        <Big k="已作答" v={a.answered} />
        <Big k="遊戲局數" v={sessions.length} />
        <Big k="親子共玩" v={together} />
        <Big k="未作答／感應失敗" v={`${a.noAnswer}／${a.sensorFail}`} />
      </div>
      <section className="card p-4">
        <h2 className="mb-2 text-lg font-black">各科正確率</h2>
        {a.bySubject.length === 0 && <p className="font-bold text-forest-deep/60">還沒有作答紀錄。</p>}
        <ul className="space-y-2">
          {a.bySubject.map((s) => (
            <li key={s.subject} className="flex items-center gap-2 font-bold">
              <span className="w-12">{SUBJECT_NAME[s.subject]}</span>
              <div className="h-4 flex-1 overflow-hidden rounded bg-forest/10">
                <div className="h-full rounded-r bg-forest" style={{ width: `${s.rate * 100}%` }} />
              </div>
              <span className="w-28 text-right tabular-nums text-sm">
                {Math.round(s.rate * 100)}%（{s.correct}/{s.total}）
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card p-4">
        <h2 className="mb-2 text-lg font-black">最近七天練習量</h2>
        <div className="flex h-36 items-end gap-2" role="img" aria-label={a.last7.map((d) => `${new Date(d.day).getMonth() + 1}/${new Date(d.day).getDate()} ${d.total} 題`).join('，')}>
          {a.last7.map((d) => (
            <div key={d.day} className="flex flex-1 flex-col items-center gap-1" title={`作答 ${d.total} 題，答對 ${d.correct} 題`}>
              <span className="text-xs font-bold tabular-nums">{d.total || ''}</span>
              <div className="w-full rounded-t bg-forest" style={{ height: `${(d.total / max) * 100}px`, minHeight: d.total ? 4 : 0 }} />
              <span className="text-xs font-bold">
                {new Date(d.day).getMonth() + 1}/{new Date(d.day).getDate()}
              </span>
            </div>
          ))}
        </div>
      </section>
      <section className="card p-4">
        <h2 className="mb-2 text-lg font-black">最需要加強的知識點</h2>
        {a.topWrong.length === 0 ? (
          <p className="font-bold text-forest-deep/60">目前沒有錯題。</p>
        ) : (
          <ol className="list-decimal space-y-1 pl-6 font-bold">
            {a.topWrong.map((k) => (
              <li key={k.knowledgePoint}>
                {k.knowledgePoint}（{SUBJECT_NAME[k.subject]}，錯 {k.count} 次）
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="card p-4">
        <h2 className="mb-2 text-lg font-black">單元掌握度（作答 3 題以上）</h2>
        {a.units.length === 0 ? (
          <p className="font-bold text-forest-deep/60">再多玩幾局就會出現單元分析。</p>
        ) : (
          <table className="w-full text-left text-sm font-bold">
            <thead>
              <tr className="text-forest-deep/60">
                <th className="py-1">科目</th>
                <th>單元</th>
                <th className="text-right">掌握度</th>
              </tr>
            </thead>
            <tbody>
              {a.units.map((u) => (
                <tr key={u.subject + u.unit} className="border-t border-forest/10">
                  <td className="py-1">{SUBJECT_NAME[u.subject]}</td>
                  <td>{u.unit}</td>
                  <td className="text-right tabular-nums">
                    {Math.round(u.mastery * 100)}%（{u.correct}/{u.total}）
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <p className="text-xs font-bold text-forest-deep/60">感應失敗、沒有搶到、未作答不會算進正確率。這些分析只是練習參考，不是正式評量。</p>
    </div>
  )
}

const Big = ({ k, v }: { k: string; v: number | string }) => (
  <div>
    <div className="text-xs font-bold text-forest-deep/60">{k}</div>
    <div className="text-2xl font-black tabular-nums">{v}</div>
  </div>
)
