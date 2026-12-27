import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '@/lib/auth-middleware'
import { invokeLLM, PAGE_SCHEMA, pagePrompt, QUESTION_SCHEMA, questionPrompt, signedUrl, usageToday, withQuota } from '@/lib/ai-core.server'
import { TAG_IDS, tagName } from '@/lib/tags'
import { grade } from '@/lib/grading'

const ID = z.string().min(1).max(64)
const clamp01 = v => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null)
const cleanBox = b => {
  if (!b || typeof b !== 'object') return null
  const x = clamp01(b.x), y = clamp01(b.y), w = clamp01(b.w), h = clamp01(b.h)
  if ([x, y, w, h].some(v => v == null) || w <= 0 || h <= 0) return null
  return { x, y, w: Math.min(w, 1 - x), h: Math.min(h, 1 - y) }
}
const str = (v, n = 2000) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null)

// 依 AI 結果決定確認框顏色：不確定一律橘色（需要確認）
function markState(q) {
  if (q.requires_review || q.is_wrong == null) return q.is_blank ? 'blank' : 'review'
  if (q.is_blank) return 'blank'
  return q.is_wrong ? 'wrong' : 'correct'
}

function toQuestion(raw, page, exam) {
  const conf = clamp01(raw.confidence) ?? 0
  const q = {
    exam_id: exam.id, page_id: page.id, child_id: exam.child_id, source: 'ai',
    subject: exam.subject, grade: exam.grade,
    question_number: str(raw.question_number, 20), question_text: str(raw.question_text),
    question_type: raw.question_type ?? 'other',
    options: Array.isArray(raw.options) ? raw.options.map(o => String(o).slice(0, 300)).slice(0, 8) : [],
    student_answer: str(raw.student_answer, 500), teacher_answer: str(raw.teacher_answer, 500),
    ai_suggested_answer: str(raw.ai_suggested_answer, 500),
    is_blank: !!raw.is_blank, is_wrong: raw.is_wrong === true,
    teacher_mark: raw.teacher_mark ?? 'unknown',
    knowledge_tags: (raw.knowledge_tags ?? []).filter(t => TAG_IDS.includes(t)).slice(0, 2),
    error_type: raw.error_type ?? (raw.is_wrong ? '尚待確認' : null),
    confidence: conf,
    requires_review: !!raw.requires_review || conf < 0.7 || raw.is_wrong == null,
    question_bbox: cleanBox(raw.question_bbox), answer_bbox: cleanBox(raw.answer_bbox), teacher_mark_bbox: cleanBox(raw.teacher_mark_bbox),
    explanation: str(raw.explanation, 1000),
  }
  q.mark_state = markState({ ...q, is_wrong: raw.is_wrong })
  // 預設遮罩：學生答案與老師記號
  q.masks = [q.answer_bbox, q.teacher_mark_bbox].filter(Boolean)
  return q
}

async function refreshExamCounts(b, examId) {
  const qs = await b.entities.Questions.filter({ exam_id: examId }, 'created_date', 500)
  const count = s => qs.filter(q => q.mark_state === s).length
  await b.entities.Exams.update(examId, { total_questions: qs.length, wrong_count: count('wrong') + count('corrected'), pending_count: count('review') + count('blank') })
}

export const getAIUsage = createServerFn({ method: 'GET' })
  .middleware([requireUser])
  .handler(({ context }) => usageToday(context.getBase44(), context.user))

// 第一次考卷辨識：每頁算一次。已辨識過的頁面直接回傳資料庫結果，不重新呼叫 AI。
export const recognizePage = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .validator(z.object({ pageId: ID, force: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    const b = context.getBase44()
    const page = await b.entities.ExamPages.get(data.pageId) // RLS：只能讀自己的
    const exam = await b.entities.Exams.get(page.exam_id)
    if (!page.ai_consent) throw Object.assign(new Error('家長尚未確認同意將這張圖片送交 AI。'), { status: 400 })
    if (page.ai_status === 'done' && page.ai_result && !data.force) return { cached: true }
    if (page.ai_status === 'running' && !data.force) return { running: true }
    await b.entities.ExamPages.update(page.id, { ai_status: 'running', ai_error: '' })
    await b.entities.Exams.update(exam.id, { recognition_status: 'recognizing' })
    let result
    try {
      result = await withQuota(b, context.user, 'exam_recognition', { child_id: exam.child_id, ref_id: page.id }, async () => {
        const url = await signedUrl(b, page.file_uri)
        return invokeLLM(b, { prompt: pagePrompt(exam), file_urls: [url], response_json_schema: PAGE_SCHEMA })
      })
    } catch (e) {
      const msg = e?.code === 'AI_QUOTA' ? e.message : `AI 辨識失敗：${String(e?.message ?? e).slice(0, 200)}`
      await b.entities.ExamPages.update(page.id, { ai_status: 'failed', ai_error: msg })
      await b.entities.Exams.update(exam.id, { recognition_status: 'failed' })
      return { error: msg }
    }
    if (!result?.readable) {
      const msg = `AI 無法辨識這張圖片：${result?.unreadable_reason ?? '原因不明'}。可以重新拍攝，或改用手動框選錯題。`
      await b.entities.ExamPages.update(page.id, { ai_status: 'failed', ai_error: msg, ai_result: JSON.stringify(result ?? {}).slice(0, 60000) })
      await b.entities.Exams.update(exam.id, { recognition_status: 'failed' })
      return { error: msg }
    }
    // 重新辨識時只替換這一頁 AI 產生的題目，家長手動新增的保留
    const old = await b.entities.Questions.filter({ page_id: page.id, source: 'ai' }, 'created_date', 500)
    for (const q of old) await b.entities.Questions.delete(q.id)
    const rows = (result.questions ?? []).slice(0, 80).map(q => toQuestion(q, page, exam))
    if (rows.length) await b.entities.Questions.bulkCreate(rows)
    await b.entities.ExamPages.update(page.id, { ai_status: 'done', ai_result: JSON.stringify(result).slice(0, 60000), ai_title: str(result.exam_title, 200) ?? '', ai_subject: result.subject ?? '' })
    await refreshExamCounts(b, exam.id)
    await b.entities.Exams.update(exam.id, { recognition_status: 'recognized' })
    return { count: rows.length }
  })

// 單一題目重新辨識
export const reanalyzeQuestion = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .validator(z.object({ questionId: ID }))
  .handler(async ({ data, context }) => {
    const b = context.getBase44()
    const q = await b.entities.Questions.get(data.questionId)
    if (!q.page_id || !q.question_bbox) throw Object.assign(new Error('這一題沒有對應的考卷位置，請先框選題目範圍。'), { status: 400 })
    const page = await b.entities.ExamPages.get(q.page_id)
    const exam = await b.entities.Exams.get(q.exam_id)
    if (!page.ai_consent) throw Object.assign(new Error('家長尚未確認同意將這張圖片送交 AI。'), { status: 400 })
    try {
      const raw = await withQuota(b, context.user, 'question_reanalyze', { child_id: exam.child_id, ref_id: q.id }, async () => {
        const url = await signedUrl(b, page.file_uri)
        return invokeLLM(b, { prompt: questionPrompt(q, exam), file_urls: [url], response_json_schema: QUESTION_SCHEMA })
      })
      const n = toQuestion(raw, page, exam)
      // 保留家長框選的位置與遮罩，只更新辨識內容
      const patch = { ...n, question_bbox: q.question_bbox, masks: q.masks?.length ? q.masks : n.masks, source: q.source }
      await b.entities.Questions.update(q.id, patch)
      await refreshExamCounts(b, exam.id)
      return { ok: true }
    } catch (e) {
      return { error: e?.code === 'AI_QUOTA' ? e.message : `重新辨識失敗：${String(e?.message ?? e).slice(0, 200)}` }
    }
  })

// 三階段提示：一次產生後存回資料庫，之後不再呼叫
export const generateHints = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .validator(z.object({ questionId: ID }))
  .handler(async ({ data, context }) => {
    const b = context.getBase44()
    const q = await b.entities.Questions.get(data.questionId)
    if (q.hints?.length >= 3) return { hints: q.hints, explanation: q.explanation }
    const answer = q.verified_answer ?? q.teacher_answer
    let files = []
    if ((!q.question_text || q.question_text.length < 8) && q.page_id) {
      const page = await b.entities.ExamPages.get(q.page_id)
      if (page.ai_consent) files = [await signedUrl(b, page.file_uri)]
    }
    try {
      const out = await withQuota(b, context.user, 'hints', { child_id: q.child_id, ref_id: q.id }, () => invokeLLM(b, {
        prompt: `你是溫柔、正向的國中小家教。請為以下題目寫三階段提示，對象是${q.grade ?? '國小'}學生，使用台灣繁體中文，語氣鼓勵、句子簡短。
題目（${q.subject ?? ''}，題號 ${q.question_number ?? ''}${files.length ? `，位於圖片座標 ${JSON.stringify(q.question_bbox)}` : ''}）：${q.question_text ?? '（請看圖片）'}
${q.options?.length ? '選項：' + q.options.join(' / ') : ''}
${answer ? '已確認的正確答案：' + answer : '正確答案尚未確認：請不要宣稱答案一定正確。'}
${q.knowledge_tags?.length ? '觀念：' + q.knowledge_tags.map(tagName).join('、') : ''}
hint1：只給簡單的思考方向，絕不透露答案。
hint2：拆解題目與解題步驟，但不要寫出最後答案。
hint3：完整解答與詳細說明。
不要編造題目中沒有的資訊。`,
        file_urls: files.length ? files : undefined,
        response_json_schema: { type: 'object', properties: { hint1: { type: 'string' }, hint2: { type: 'string' }, hint3: { type: 'string' } }, required: ['hint1', 'hint2', 'hint3'] },
      }))
      const hints = [out.hint1, out.hint2, out.hint3].map(h => String(h).slice(0, 1500))
      await b.entities.Questions.update(q.id, { hints, explanation: q.explanation ?? hints[2] })
      return { hints, explanation: q.explanation ?? hints[2] }
    } catch (e) {
      return { error: e?.code === 'AI_QUOTA' ? e.message : '提示產生失敗，請家長協助說明。' }
    }
  })

// 手寫答案辨識：只辨識文字，是否正確由程式比對或家長決定
export const recognizeHandwriting = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .validator(z.object({ questionId: ID, fileUri: z.string().min(1).max(500) }))
  .handler(async ({ data, context }) => {
    const b = context.getBase44()
    const q = await b.entities.Questions.get(data.questionId)
    try {
      const out = await withQuota(b, context.user, 'handwriting', { child_id: q.child_id, ref_id: q.id }, async () => {
        const url = await signedUrl(b, data.fileUri)
        return invokeLLM(b, {
          prompt: `這是一位${q.grade ?? '國小'}學生在平板上手寫的答案（題型：${q.question_type}，科目：${q.subject ?? ''}）。請只把手寫內容轉成文字，不要修正錯字，不要判斷對錯。看不清楚的字用 null，並降低 confidence。`,
          file_urls: [url],
          response_json_schema: { type: 'object', properties: { text: { type: ['string', 'null'] }, confidence: { type: 'number' } }, required: ['confidence'] },
        })
      })
      return { text: out.text ?? null, confidence: clamp01(out.confidence) ?? 0 }
    } catch (e) {
      return { error: e?.code === 'AI_QUOTA' ? e.message : '手寫辨識失敗，請改用鍵盤輸入或交給家長批改。' }
    }
  })

// 相似題：生成後再做一次獨立驗算，驗算不一致的題目不保留
export const generateSimilar = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .validator(z.object({ questionIds: z.array(ID).min(1).max(5), perQuestion: z.number().int().min(1).max(3) }))
  .handler(async ({ data, context }) => {
    const b = context.getBase44()
    const src = []
    for (const id of data.questionIds) src.push(await b.entities.Questions.get(id))
    const childId = src[0].child_id
    const list = src.map((q, i) => `#${i + 1}（${q.subject ?? ''} ${q.grade ?? ''}，觀念：${(q.knowledge_tags ?? []).map(tagName).join('、') || '未標記'}）${q.question_text ?? ''}${q.options?.length ? ' 選項：' + q.options.join(' / ') : ''} 正確答案：${q.verified_answer ?? q.teacher_answer ?? '未確認'}`).join('\n')
    const itemSchema = { type: 'object', properties: { source_index: { type: 'integer' }, question_text: { type: 'string' }, question_type: { type: 'string', enum: ['choice', 'true_false', 'fill', 'math', 'short'] }, options: { type: 'array', items: { type: 'string' } }, answer: { type: 'string' }, explanation: { type: 'string' } }, required: ['source_index', 'question_text', 'question_type', 'answer', 'explanation'] }
    try {
      const gen = await withQuota(b, context.user, 'similar', { child_id: childId, ref_id: data.questionIds[0] }, () => invokeLLM(b, {
        prompt: `請根據以下錯題，為每一題各出 ${data.perQuestion} 道「相同觀念、相同年級、不同數字或內容」的新練習題，使用台灣繁體中文。答案必須唯一且可驗證；選擇題請提供 4 個選項並以 A/B/C/D 作答；是非題用 O 或 X。不要出需要圖片才能作答的題目。\n${list}`,
        response_json_schema: { type: 'object', properties: { items: { type: 'array', items: itemSchema } }, required: ['items'] },
      }))
      const items = (gen.items ?? []).slice(0, data.questionIds.length * data.perQuestion)
      if (!items.length) return { error: 'AI 沒有產生題目。' }
      const ver = await withQuota(b, context.user, 'similar', { child_id: childId, ref_id: 'verify' }, () => invokeLLM(b, {
        prompt: `請獨立解出下列每一題，只回傳你算出的答案（選擇題回答 A/B/C/D，是非題回答 O 或 X）。不要參考其他資訊。\n${items.map((it, i) => `${i + 1}. ${it.question_text}${it.options?.length ? ' 選項：' + it.options.map((o, j) => `${'ABCD'[j]}. ${o}`).join(' ') : ''}`).join('\n')}`,
        response_json_schema: { type: 'object', properties: { answers: { type: 'array', items: { type: 'string' } } }, required: ['answers'] },
      }))
      const keep = items.filter((it, i) => grade({ question_type: it.question_type, verified_answer: it.answer }, ver.answers?.[i]).verdict === 'correct')
      const rows = keep.map(it => {
        const s = src[(it.source_index ?? 1) - 1] ?? src[0]
        return { source: 'ai_similar', child_id: s.child_id, exam_id: s.exam_id, subject: s.subject, grade: s.grade, question_text: it.question_text.slice(0, 2000), question_type: it.question_type, options: (it.options ?? []).slice(0, 6), verified_answer: it.answer.slice(0, 300), ai_suggested_answer: it.answer.slice(0, 300), explanation: it.explanation.slice(0, 1500), knowledge_tags: s.knowledge_tags ?? [], ai_verified: true, mark_state: 'wrong', is_wrong: true, requires_review: false, question_number: `AI${s.question_number ?? ''}` }
      })
      const created = rows.length ? await b.entities.Questions.bulkCreate(rows) : []
      return { created: created.map(c => c.id), dropped: items.length - keep.length }
    } catch (e) {
      return { error: e?.code === 'AI_QUOTA' ? e.message : `相似題產生失敗：${String(e?.message ?? e).slice(0, 200)}` }
    }
  })

// 家長學習摘要：統計由伺服器從資料庫計算，AI 只負責把數字寫成文字
export const generateReport = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .validator(z.object({ childId: ID }))
  .handler(async ({ data, context }) => {
    const b = context.getBase44()
    const child = await b.entities.Children.get(data.childId)
    const wqs = await b.entities.WrongQuestions.filter({ child_id: child.id }, '-created_date', 500)
    if (wqs.length < 3) return { error: '錯題紀錄還太少，尚需更多練習紀錄才能產生報告。' }
    const byTag = {}
    for (const w of wqs) for (const t of w.knowledge_tags ?? []) {
      byTag[t] ??= { tag: tagName(t), subject: w.subject, questions: 0, exams: new Set(), repeatWrong: 0 }
      byTag[t].questions++
      if (w.exam_id) byTag[t].exams.add(w.exam_id)
      byTag[t].repeatWrong += Math.max(0, (w.wrong_count ?? 0) - 1)
    }
    const top = Object.entries(byTag).map(([id, v]) => ({ id, ...v, exams: v.exams.size })).sort((a, b) => b.exams - a.exams || b.questions - a.questions).slice(0, 5)
    const stats = { total: wqs.length, corrected: wqs.filter(w => w.corrected).length, attempts: wqs.reduce((s, w) => s + (w.attempt_count ?? 0), 0), independent: wqs.reduce((s, w) => s + (w.independent_correct_count ?? 0), 0), top }
    try {
      const out = await withQuota(b, context.user, 'report', { child_id: child.id, ref_id: child.id }, () => invokeLLM(b, {
        prompt: `請根據下列「真實統計數字」為家長寫一段 120 到 200 字的學習摘要，使用台灣繁體中文，語氣專業溫暖、正向。只能使用提供的數字，不可自行增加數據或醫療、心理診斷。最後給一個具體、可執行的三天練習建議（例如每天幾題、練哪個觀念）。
孩子：${child.nickname}（${child.grade}）
錯題總數 ${stats.total}，已完成訂正 ${stats.corrected}，累計作答 ${stats.attempts} 次，其中獨立答對 ${stats.independent} 次。
最常出錯的觀念（跨考卷次數／錯題數／同題重複答錯次數）：
${top.map(t => `${t.subject}・${t.tag}：跨 ${t.exams} 份考卷／${t.questions} 題／重複答錯 ${t.repeatWrong} 次`).join('\n')}`,
        response_json_schema: { type: 'object', properties: { summary: { type: 'string' }, focus_tag_index: { type: 'integer' } }, required: ['summary'] },
      }))
      const focus = top[(out.focus_tag_index ?? 1) - 1] ?? top[0]
      const today = new Date().toISOString().slice(0, 10)
      const rec = await b.entities.LearningReports.create({ child_id: child.id, period_end: today, stats: JSON.stringify(stats), summary: String(out.summary).slice(0, 3000), suggestion_tag: focus?.id ?? '' })
      return { report: rec }
    } catch (e) {
      return { error: e?.code === 'AI_QUOTA' ? e.message : '報告產生失敗，請稍後再試。' }
    }
  })
