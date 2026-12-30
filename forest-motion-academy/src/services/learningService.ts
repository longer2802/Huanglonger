import { db, uid, type AnswerRow, type Profile, type RewardRow, type SessionRow, type WrongRow } from '../storage/db'
import type { GameSession } from '../game-engine/GameSession'
import type { Question, Subject } from '../types/question'
import { onReviewCorrect, onWrong } from '../learning/review'
import { addGain, emptyRewards, gainFor } from '../learning/forest'
import { earned } from '../learning/achievements'

export async function listProfiles(): Promise<Profile[]> {
  return db.profiles.orderBy('createdAt').toArray()
}
export async function saveProfile(p: Omit<Profile, 'id' | 'createdAt'> & { id?: string }) {
  const row: Profile = { createdAt: Date.now(), ...p, id: p.id ?? uid() } as Profile
  const old = p.id ? await db.profiles.get(p.id) : undefined
  if (old) row.createdAt = old.createdAt
  await db.profiles.put(row)
  return row
}

/** 刪除單一玩家的所有資料 */
export async function deleteProfile(id: string) {
  await db.transaction('rw', [db.profiles, db.sessions, db.answers, db.wrong, db.rewards], async () => {
    await db.profiles.delete(id)
    await db.sessions.where('profileId').equals(id).delete()
    await db.answers.where('profileId').equals(id).delete()
    await db.wrong.where('profileId').equals(id).delete()
    await db.rewards.delete(id)
  })
}

/** 清除所有學習紀錄（保留自訂題庫） */
export async function clearLearning() {
  await Promise.all([db.profiles.clear(), db.sessions.clear(), db.answers.clear(), db.wrong.clear(), db.rewards.clear()])
}

export async function getRewards(profileId: string): Promise<RewardRow> {
  return (await db.rewards.get(profileId)) ?? emptyRewards(profileId)
}
export async function putRewards(r: RewardRow) {
  await db.rewards.put(r)
}

export interface SavedResult {
  profileId: string
  gained: ReturnType<typeof gainFor>
  newBadges: string[]
}

/** 遊戲結束：替有本機檔案的玩家儲存紀錄、錯題與獎勵（訪客不儲存） */
export async function saveGame(g: GameSession, subject: Subject | 'mixed', now = Date.now()): Promise<SavedResult[]> {
  const out: SavedResult[] = []
  const together = g.players > 1
  for (let i = 0; i < g.players; i++) {
    const profileId = g.cfg.players[i].profileId
    if (!profileId) continue
    const recs = g.records.filter((r) => r.player === i)
    const sc = g.scores[i]
    const times = recs.map((r) => r.ms).filter((x): x is number => x !== null)
    const session: SessionRow = {
      id: uid(),
      profileId,
      at: now,
      mode: g.cfg.mode,
      subject,
      total: recs.filter((r) => r.outcome !== 'buzzLost').length,
      correct: sc.correct,
      wrong: sc.wrong,
      noAnswer: sc.noAnswer,
      sensorFail: sc.sensorFail,
      buzzWins: sc.buzzWins,
      bestStreak: sc.bestStreak,
      score: sc.score,
      avgMs: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null,
      together,
      bossDefeated: g.cfg.mode === 'coop' ? g.boss.hp <= 0 : undefined,
    }
    const answers: AnswerRow[] = recs.map((r) => ({
      profileId,
      sessionId: session.id,
      at: now,
      questionId: r.q.id,
      subject: r.q.subject,
      unit: r.q.unit,
      knowledgePoint: r.q.knowledgePoint,
      outcome: r.outcome,
      choice: r.choice,
      correct: r.correct,
      ms: r.ms,
      mode: r.mode,
    }))
    const before = await badgeData(profileId)
    await db.transaction('rw', [db.sessions, db.answers, db.wrong, db.rewards], async () => {
      await db.sessions.add(session)
      await db.answers.bulkAdd(answers)
      // 只有「知識答錯」進錯題本
      for (const r of recs.filter((r) => r.outcome === 'wrong')) await addWrong(profileId, r.q, r.choice, now)
      const rw = await getRewards(profileId)
      const gained = gainFor({ correct: sc.correct, bestStreak: sc.bestStreak, total: session.total })
      await db.rewards.put(addGain(rw, gained))
      out.push({ profileId, gained, newBadges: [] })
    })
    const after = await badgeData(profileId)
    const newBadges = earned(after).filter((b) => !earned(before).includes(b))
    if (newBadges.length) {
      const rw = await getRewards(profileId)
      await db.rewards.put({ ...rw, badges: [...new Set([...rw.badges, ...newBadges])] })
    }
    out[out.length - 1].newBadges = newBadges
  }
  return out
}

async function badgeData(profileId: string) {
  const [sessions, answers, rewards, reviewsDone] = await Promise.all([
    db.sessions.where('profileId').equals(profileId).toArray(),
    db.answers.where('profileId').equals(profileId).toArray(),
    getRewards(profileId),
    reviewCount(profileId),
  ])
  return { sessions, answers, rewards, reviewsDone }
}

const REVIEW_KEY = (p: string) => `fma.reviews.${p}`
async function reviewCount(profileId: string) {
  return Number(localStorage.getItem(REVIEW_KEY(profileId)) ?? 0)
}

export async function addWrong(profileId: string, q: Question, choice: string | null, now: number) {
  const key = `${profileId}|${q.id}`
  const old = await db.wrong.get(key)
  const st = onWrong(now)
  const row: WrongRow = old
    ? { ...old, ...st, choice, lastWrongAt: now, times: old.times + 1, question: q }
    : { key, profileId, question: q, choice, firstWrongAt: now, lastWrongAt: now, times: 1, ...st }
  await db.wrong.put(row)
}

/** 錯題複習作答 */
export async function reviewAnswer(key: string, correct: boolean, choice: string, now = Date.now()) {
  const row = await db.wrong.get(key)
  if (!row) return null
  const next = correct ? onReviewCorrect(row, now) : onWrong(now)
  const updated: WrongRow = { ...row, ...next, choice: correct ? row.choice : choice, times: correct ? row.times : row.times + 1, lastWrongAt: correct ? row.lastWrongAt : now }
  await db.wrong.put(updated)
  if (correct) {
    localStorage.setItem(REVIEW_KEY(row.profileId), String((await reviewCount(row.profileId)) + 1))
    const rw = await getRewards(row.profileId)
    await db.rewards.put({ ...rw, water: rw.water + 1 })
  }
  return updated
}

export async function wrongList(profileId: string) {
  return db.wrong.where('profileId').equals(profileId).toArray()
}
export async function answersOf(profileId: string) {
  return db.answers.where('profileId').equals(profileId).toArray()
}
export async function sessionsOf(profileId: string) {
  return db.sessions.where('profileId').equals(profileId).toArray()
}

/** 學習資料備份（JSON，不含任何影像） */
export async function exportBackup() {
  const [profiles, sessions, answers, wrong, rewards, banks, custom] = await Promise.all([
    db.profiles.toArray(), db.sessions.toArray(), db.answers.toArray(), db.wrong.toArray(), db.rewards.toArray(), db.banks.toArray(), db.custom.toArray(),
  ])
  return { app: 'forest-motion-academy', version: 1, exportedAt: new Date().toISOString(), profiles, sessions, answers, wrong, rewards, banks, custom }
}

export async function importBackup(data: unknown) {
  const d = data as Awaited<ReturnType<typeof exportBackup>>
  if (!d || d.app !== 'forest-motion-academy' || d.version !== 1) throw new Error('這不是森友體感學堂的備份檔')
  await db.transaction('rw', [db.profiles, db.sessions, db.answers, db.wrong, db.rewards, db.banks, db.custom], async () => {
    await db.profiles.bulkPut(d.profiles ?? [])
    await db.sessions.bulkPut(d.sessions ?? [])
    await db.answers.bulkPut((d.answers ?? []).map(({ id: _id, ...a }) => a as AnswerRow))
    await db.wrong.bulkPut((d.wrong ?? []).map((w) => ({ ...w, dueAt: w.dueAt ?? Date.now() })))
    await db.rewards.bulkPut(d.rewards ?? [])
    await db.banks.bulkPut(d.banks ?? [])
    await db.custom.bulkPut(d.custom ?? [])
  })
}
