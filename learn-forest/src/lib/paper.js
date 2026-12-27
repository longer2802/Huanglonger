import { mixCounts } from '@/lib/mastery'

const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }

export function filterPool(wqs, s) {
  return wqs.filter(w => (!s.subject || w.subject === s.subject) && (!s.grade || w.grade === s.grade)
    && (!s.tag || (w.knowledge_tags ?? []).includes(s.tag))
    && (!s.from || (w.exam_date ?? '') >= s.from) && (!s.to || (w.exam_date ?? '9999') <= s.to)
    && (s.difficulty !== 'basic' || (w.wrong_count ?? 0) <= 1) && (s.difficulty !== 'challenge' || (w.wrong_count ?? 0) >= 2))
}

/** 回傳 { picks: WrongQuestion[], aiCount, notice } */
export function planPaper(pool, kp, s) {
  const n = s.count
  const weakTags = new Set(kp.filter(k => (k.cross_exam_count ?? 0) >= 2 || (k.repeat_wrong_count ?? 0) > 0).map(k => k.tag_id))
  const unmastered = pool.filter(w => !['initial', 'stable'].includes(w.mastery))
  const mastered = pool.filter(w => ['initial', 'stable'].includes(w.mastery))
  const byWrong = [...pool].sort((a, b) => (b.wrong_count ?? 0) - (a.wrong_count ?? 0))
  if (s.source === 'ai') return { picks: byWrong.slice(0, Math.min(5, pool.length)), aiCount: n, notice: '' }
  if (s.source !== 'mixed') {
    const src = s.source === 'most_wrong' ? byWrong : s.source === 'unmastered' ? shuffle(unmastered) : shuffle(pool)
    const picks = src.slice(0, n)
    return { picks, aiCount: 0, notice: picks.length < n ? `題庫只有 ${picks.length} 題符合條件，已自動調整為 ${picks.length} 題。` : '' }
  }
  const want = mixCounts(n)
  const used = new Set()
  const take = (list, k) => { const out = []; for (const w of list) { if (out.length >= k) break; if (!used.has(w.id)) { used.add(w.id); out.push(w) } } return out }
  const repeat = take(shuffle(pool.filter(w => (w.knowledge_tags ?? []).some(t => weakTags.has(t)) || (w.wrong_count ?? 0) >= 2)), want.repeat)
  const hist = take(shuffle(pool), want.history)
  const mast = take(shuffle(mastered), want.mastered)
  let picks = [...hist, ...repeat, ...mast]
  const short = want.history + want.repeat + want.mastered + (s.allowAI ? 0 : want.ai) - picks.length
  if (short > 0) picks = [...picks, ...take(shuffle(pool), short)]
  const aiCount = s.allowAI ? want.ai : 0
  const missing = n - picks.length - aiCount
  let notice = ''
  if (!s.allowAI && want.ai) notice += `未使用 AI 類似題，改由歷史錯題補上。`
  if (missing > 0) notice += `題庫不足，實際出題 ${picks.length + aiCount} 題。`
  return { picks, aiCount, notice }
}
