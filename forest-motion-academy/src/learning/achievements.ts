import type { AnswerRow, RewardRow, SessionRow } from '../storage/db'

export interface Achievement {
  id: string
  name: string
  desc: string
  check: (d: { sessions: SessionRow[]; answers: AnswerRow[]; rewards: RewardRow; reviewsDone: number }) => boolean
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', name: '第一次挑戰', desc: '完成第一局遊戲', check: (d) => d.sessions.length >= 1 },
  { id: 'streak5', name: '五連勝', desc: '一局中連續答對五題', check: (d) => d.sessions.some((s) => s.bestStreak >= 5) },
  { id: 'math10', name: '數學小達人', desc: '累積答對十題數學題', check: (d) => d.answers.filter((a) => a.subject === 'math' && a.correct).length >= 10 },
  { id: 'review1', name: '認真訂正', desc: '完成一次錯題複習', check: (d) => d.reviewsDone >= 1 },
  { id: 'allSubjects', name: '五科全能', desc: '國語、數學、英文、自然（或生活）、社會都答對過', check: (d) => {
    const s = new Set(d.answers.filter((a) => a.correct).map((a) => (a.subject === 'life' ? 'science' : a.subject)))
    return ['chinese', 'math', 'english', 'science', 'social'].every((x) => s.has(x as never)) || (['chinese', 'math', 'english'].every((x) => s.has(x as never)) && s.has('science' as never) && d.answers.some((a) => a.subject === 'life'))
  } },
  { id: 'coop', name: '親子合作成功', desc: '在合作打怪中打敗森林魔王', check: (d) => d.sessions.some((s) => s.mode === 'coop' && s.together && !!s.bossDefeated) },
  { id: 'q100', name: '百題勇士', desc: '累積作答一百題', check: (d) => d.answers.filter((a) => a.outcome === 'correct' || a.outcome === 'wrong' || a.outcome === 'steal').length >= 100 },
  { id: 'tree', name: '第一棵大樹', desc: '把一棵植物養成大樹', check: (d) => d.rewards.plants.some((p) => p.growth >= 85) },
  { id: 'buzz10', name: '搶答高手', desc: '累積搶答成功十次', check: (d) => d.sessions.reduce((a, s) => a + s.buzzWins, 0) >= 10 },
]

export function earned(d: Parameters<Achievement['check']>[0]) {
  return ACHIEVEMENTS.filter((a) => a.check(d)).map((a) => a.id)
}
