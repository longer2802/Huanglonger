import { db } from '@/api/db'
import { DONE_STATUSES, FOREST_STAGES, isDone } from '@/lib/constants'
import { taipeiDay } from '@/lib/dates'
import { masteryOf, nextReview, progressOf } from '@/lib/mastery'

export const parseJSON = (s, d) => { try { return s ? JSON.parse(s) : d } catch { return d } }

// 家長確認後：錯題寫入永久錯題本（同一題只建立一次），並建立訂正工作階段
export async function startExamCorrection(exam, mode) {
  const qs = await db.Questions.filter({ exam_id: exam.id }, 'created_date', 500)
  const wrong = qs.filter(q => q.mark_state === 'wrong' || q.mark_state === 'corrected')
  if (!wrong.length) throw new Error('目前沒有標記為答錯的題目。')
  const existing = await db.WrongQuestions.filter({ exam_id: exam.id }, 'created_date', 500)
  const byQ = Object.fromEntries(existing.map(w => [w.question_id, w]))
  const today = taipeiDay()
  const toCreate = wrong.filter(q => !byQ[q.id]).map(q => ({
    child_id: exam.child_id, question_id: q.id, exam_id: exam.id, page_id: q.page_id, subject: exam.subject, grade: exam.grade,
    exam_date: exam.exam_date, exam_title: exam.title, knowledge_tags: q.knowledge_tags ?? [], error_type: q.error_type ?? '尚待確認',
    unit: q.knowledge_tags?.[0] ?? '', original_answer: q.student_answer ?? '', correct_answer: q.verified_answer ?? q.teacher_answer ?? '',
    review_stage: 0, next_review_date: today, mastery: 'insufficient', corrected: false, favorite: false, in_review_list: false,
  }))
  const created = toCreate.length ? await db.WrongQuestions.bulkCreate(toCreate) : []
  for (const c of created) byQ[c.question_id] = c
  // 已存在的錯題同步家長最新修改
  for (const q of wrong) {
    const w = byQ[q.id]
    if (w && !created.includes(w)) await db.WrongQuestions.update(w.id, { knowledge_tags: q.knowledge_tags ?? [], error_type: q.error_type ?? w.error_type, correct_answer: q.verified_answer ?? q.teacher_answer ?? '' })
  }
  await db.Exams.update(exam.id, { recognition_status: 'confirmed', confirmed_at: new Date().toISOString(), wrong_count: wrong.length })
  await refreshKnowledge(exam.child_id)
  const statuses = Object.fromEntries(wrong.map(q => [q.id, q.mark_state === 'corrected' ? 'correct_independent' : 'not_started']))
  return createSession({ child_id: exam.child_id, exam_id: exam.id, kind: 'exam', mode, title: `${exam.subject}・${exam.title}`, questions: wrong, wqMap: byQ, statuses })
}

export async function createSession({ child_id, exam_id, paper_id, kind, mode, title, questions, wqMap, statuses }) {
  const ids = [...new Set(questions.map(q => q.id))]
  const st = statuses ?? Object.fromEntries(ids.map(id => [id, 'not_started']))
  const p = progressOf(ids, st, isDone)
  return db.CorrectionSessions.create({
    child_id, exam_id: exam_id ?? '', paper_id: paper_id ?? '', kind, mode, title, question_ids: ids,
    wrong_question_ids: ids.map(id => wqMap?.[id]?.id ?? ''), statuses: JSON.stringify(st),
    completed_count: p.done, progress: p.pct, started_at: new Date().toISOString(), status: 'active', active_seconds: 0,
  })
}

// 從錯題本建立練習（重新練習已存在題目，不使用 AI）
export async function startPractice(childId, wqs, kind, title, mode = 'clean') {
  if (!wqs.length) throw new Error('沒有可以練習的題目。')
  const questions = await Promise.all(wqs.map(w => db.Questions.get(w.question_id)))
  const wqMap = Object.fromEntries(wqs.map(w => [w.question_id, w]))
  return createSession({ child_id: childId, kind, mode, title, questions, wqMap })
}

async function ensureWrongQuestion(q, childId) {
  const found = await db.WrongQuestions.filter({ question_id: q.id }, 'created_date', 1)
  if (found[0]) return found[0]
  return db.WrongQuestions.create({ child_id: childId, question_id: q.id, exam_id: q.exam_id ?? '', page_id: q.page_id ?? '', subject: q.subject, grade: q.grade, knowledge_tags: q.knowledge_tags ?? [], error_type: q.error_type ?? '尚待確認', correct_answer: q.verified_answer ?? '', review_stage: 0, next_review_date: taipeiDay(), mastery: 'insufficient', corrected: false, favorite: false, in_review_list: false, exam_title: q.source === 'ai_similar' ? 'AI 練習題' : '' })
}

/**
 * 送出一次作答。result 為 STATUS 之一。
 * 同一題重複作答不會重複計算完成進度（進度以唯一題目計算）。
 */
export async function submitAttempt({ session, question, answerText, strokes, result, hintsUsed, gradedBy, draftId }) {
  const now = new Date()
  const day = taipeiDay(now)
  const statuses = parseJSON(session.statuses, {})
  const idx = session.question_ids.indexOf(question.id)
  const aiPractice = question.source === 'ai_similar'
  let wqId = session.wrong_question_ids?.[idx]
  // AI 練習題不進入錯題本，只保留作答紀錄
  if (!wqId && !aiPractice) wqId = (await ensureWrongQuestion(question, session.child_id)).id
  const attempt = { child_id: session.child_id, session_id: session.id, question_id: question.id, wrong_question_id: wqId ?? '', answer_text: answerText ?? '', strokes: strokes ?? '', status: 'submitted', is_correct: ['correct_independent', 'correct_with_hint', 'viewed_solution', 'parent_assisted'].includes(result), result, hints_used: hintsUsed ?? 0, graded_by: gradedBy, answered_at: now.toISOString(), answer_day: day }
  if (draftId) await db.AnswerAttempts.update(draftId, attempt)
  else await db.AnswerAttempts.create(attempt)

  const prev = statuses[question.id]
  if (!isDone(prev)) statuses[question.id] = result
  const p = progressOf(session.question_ids, statuses, isDone)
  const wqIds = [...(session.wrong_question_ids ?? [])]
  if (idx >= 0) wqIds[idx] = wqId ?? ''
  const updated = await db.CorrectionSessions.update(session.id, { statuses: JSON.stringify(statuses), completed_count: p.done, progress: p.pct, wrong_question_ids: wqIds })

  if (result !== 'pending_parent' && wqId) await updateWrongQuestion(wqId, result, now, day, session.kind)
  if (isDone(result) && question.exam_id && question.source !== 'ai_similar') {
    await db.Questions.update(question.id, { mark_state: 'corrected' })
    await refreshExamProgress(question.exam_id)
  }
  return { session: { ...session, ...updated, statuses: JSON.stringify(statuses), completed_count: p.done, progress: p.pct, wrong_question_ids: wqIds }, progress: p }
}

async function updateWrongQuestion(wqId, result, now, day, kind) {
  const w = await db.WrongQuestions.get(wqId)
  const attempts = await db.AnswerAttempts.filter({ wrong_question_id: wqId, status: 'submitted' }, 'answered_at', 500)
  const graded = attempts.filter(a => a.result !== 'pending_parent')
  const correctDays = [...new Set(graded.filter(a => a.result === 'correct_independent').map(a => a.answer_day))]
  const rv = nextReview(w.review_stage ?? 0, result, day)
  const patch = {
    attempt_count: graded.length,
    wrong_count: graded.filter(a => a.result === 'wrong').length,
    independent_correct_count: graded.filter(a => a.result === 'correct_independent').length,
    correct_days: correctDays, last_answered_at: now.toISOString(), last_result: result,
    corrected: w.corrected || isDone(result), mastery: masteryOf(graded),
    review_stage: rv.stage, next_review_date: rv.date,
  }
  await db.WrongQuestions.update(wqId, patch)
  if (kind === 'review' || result === 'wrong' || isDone(result)) {
    await db.ReviewSchedules.create({ child_id: w.child_id, wrong_question_id: wqId, review_date: day, stage: rv.stage, result: ['correct_independent', 'correct_with_hint', 'wrong'].includes(result) ? result : 'other', next_review_date: rv.date })
  }
  await refreshKnowledge(w.child_id, w.knowledge_tags)
  await refreshForest(w.child_id)
}

export async function refreshExamProgress(examId) {
  const qs = await db.Questions.filter({ exam_id: examId }, 'created_date', 500)
  const need = qs.filter(q => q.mark_state === 'wrong' || q.mark_state === 'corrected')
  const done = need.filter(q => q.mark_state === 'corrected').length
  await db.Exams.update(examId, { corrected_count: done, progress: need.length ? Math.round((done / need.length) * 1000) / 10 : 0 })
}

// 每位孩子的知識觀念掌握紀錄：同題重複答錯 與 跨考卷同觀念出錯 分開統計
export async function refreshKnowledge(childId, onlyTags) {
  const wqs = await db.WrongQuestions.filter({ child_id: childId }, 'created_date', 500)
  const existing = await db.KnowledgeProgress.filter({ child_id: childId }, 'created_date', 200)
  const byTag = {}
  for (const w of wqs) for (const t of w.knowledge_tags ?? []) {
    const g = (byTag[t] ??= { exams: new Set(), count: 0, repeat: 0, last: '', masteries: [], subject: w.subject })
    g.count++
    if (w.exam_id) g.exams.add(w.exam_id)
    g.repeat += Math.max(0, (w.wrong_count ?? 0) - 1)
    if ((w.exam_date ?? '') > g.last) g.last = w.exam_date
    g.masteries.push(w.mastery ?? 'insufficient')
  }
  const rank = ['insufficient', 'weak', 'reviewing', 'initial', 'stable']
  for (const [tag, g] of Object.entries(byTag)) {
    if (onlyTags && !onlyTags.includes(tag)) continue
    const known = g.masteries.filter(m => m !== 'insufficient')
    // 觀念的掌握程度取該觀念錯題中最弱的一題
    const mastery = known.length ? known.reduce((a, b) => (rank.indexOf(a) < rank.indexOf(b) ? a : b)) : 'insufficient'
    const row = { child_id: childId, tag_id: tag, subject: g.subject, wrong_question_count: g.count, exam_ids: [...g.exams], cross_exam_count: g.exams.size, repeat_wrong_count: g.repeat, mastery, last_wrong_date: g.last || undefined, updated_day: taipeiDay() }
    const e = existing.find(x => x.tag_id === tag)
    if (e) await db.KnowledgeProgress.update(e.id, row)
    else await db.KnowledgeProgress.create(row)
  }
}

export async function refreshForest(childId) {
  const done = await db.WrongQuestions.count({ child_id: childId, corrected: true })
  const have = await db.Achievements.filter({ child_id: childId }, 'created_date', 20)
  const fresh = FOREST_STAGES.filter(s => done >= s.at && !have.some(h => h.stage === s.stage))
  for (const s of fresh) await db.Achievements.create({ child_id: childId, stage: s.stage, threshold: s.at, achieved_at: new Date().toISOString() })
  return { done, fresh }
}

export const doneStatuses = DONE_STATUSES

// 刪除孩子：一併刪除所有關聯資料
export async function deleteChildCascade(childId) {
  for (const name of ['AnswerAttempts', 'ReviewSchedules', 'CorrectionSessions', 'WrongQuestions', 'KnowledgeProgress', 'PracticePapers', 'LearningReports', 'Achievements', 'Questions', 'ExamPages', 'Exams']) {
    await db[name].deleteMany({ child_id: childId })
  }
  await db.Children.delete(childId)
}

export async function deleteExamCascade(examId) {
  const wqs = await db.WrongQuestions.filter({ exam_id: examId }, 'created_date', 500)
  for (const w of wqs) {
    await db.AnswerAttempts.deleteMany({ wrong_question_id: w.id })
    await db.ReviewSchedules.deleteMany({ wrong_question_id: w.id })
  }
  await db.WrongQuestions.deleteMany({ exam_id: examId })
  await db.CorrectionSessions.deleteMany({ exam_id: examId })
  await db.Questions.deleteMany({ exam_id: examId })
  await db.ExamPages.deleteMany({ exam_id: examId })
  await db.Exams.delete(examId)
}
