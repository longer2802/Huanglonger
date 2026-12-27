import { AI_LIMITS } from '@/lib/constants'
import { taipeiDay } from '@/lib/dates'
import { TAG_IDS, KNOWLEDGE_TAGS } from '@/lib/tags'

const COUNTED = ['reserved', 'success', 'failed']

export class QuotaError extends Error {
  constructor(message) { super(message); this.status = 429; this.code = 'AI_QUOTA' }
}

const clampLimit = (v, max) => {
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), max) : max
}

export function familyLimits(user) {
  return {
    global: AI_LIMITS.global,
    family: clampLimit(user?.ai_limit_family, AI_LIMITS.family),
    exam_recognition: clampLimit(user?.ai_limit_exam, AI_LIMITS.exam_recognition),
  }
}

export async function usageToday(base44, user) {
  const day = taipeiDay()
  const logs = base44.asServiceRole.entities.AIUsageLogs
  const [global, family, exam] = await Promise.all([
    logs.count({ day, status: { $in: COUNTED } }),
    logs.count({ day, user_id: user.id, status: { $in: COUNTED } }),
    logs.count({ day, user_id: user.id, feature: 'exam_recognition', status: { $in: COUNTED } }),
  ])
  return { day, used: { global, family, exam_recognition: exam }, limits: familyLimits(user) }
}

/**
 * 先預留一筆用量再呼叫 AI：超過全 App／家庭／考卷辨識任一上限就拒絕，不會呼叫 AI。
 * 失敗的呼叫也計入（可能已消耗額度）。
 */
export async function withQuota(base44, user, feature, meta, call) {
  const logs = base44.asServiceRole.entities.AIUsageLogs
  const day = taipeiDay()
  const rec = await logs.create({ user_id: user.id, child_id: meta.child_id ?? '', feature, day, status: 'reserved', ref_id: meta.ref_id ?? '' })
  const { used, limits } = await usageToday(base44, user)
  let blocked = null
  if (used.global > limits.global) blocked = `今日全 App AI 次數已達上限（${limits.global} 次），明天會恢復。`
  else if (used.family > limits.family) blocked = `今日家庭 AI 次數已達上限（${limits.family} 次），明天會恢復。`
  else if (feature === 'exam_recognition' && used.exam_recognition > limits.exam_recognition) blocked = `今日考卷辨識已達上限（${limits.exam_recognition} 次），明天會恢復。`
  if (blocked) {
    await logs.update(rec.id, { status: 'blocked', note: blocked })
    throw new QuotaError(blocked + '手動框選錯題、手動設定答案、訂正與錯題本仍可使用。')
  }
  try {
    const out = await call()
    await logs.update(rec.id, { status: 'success' })
    return out
  } catch (e) {
    await logs.update(rec.id, { status: 'failed', note: String(e?.message ?? e).slice(0, 300) })
    throw e
  }
}

export async function signedUrl(base44, file_uri) {
  const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({ file_uri, expires_in: 600 })
  return signed_url
}

export const invokeLLM = (base44, args) => base44.asServiceRole.integrations.Core.InvokeLLM(args)

const BBOX = { type: ['object', 'null'], properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } } }
const NS = { type: ['string', 'null'] }

export const QUESTION_SCHEMA = {
  type: 'object',
  properties: {
    question_number: NS,
    question_text: NS,
    question_type: { type: 'string', enum: ['choice', 'true_false', 'fill', 'math', 'chinese', 'english', 'short', 'other'] },
    options: { type: 'array', items: { type: 'string' } },
    student_answer: NS,
    teacher_answer: NS,
    ai_suggested_answer: NS,
    is_wrong: { type: ['boolean', 'null'] },
    is_blank: { type: 'boolean' },
    teacher_mark: { type: 'string', enum: ['correct', 'wrong', 'partial', 'none', 'unknown'] },
    knowledge_tags: { type: 'array', items: { type: 'string', enum: TAG_IDS } },
    error_type: { type: ['string', 'null'], enum: ['計算錯誤', '觀念不清', '題意理解錯誤', '記憶不足', '粗心漏看', '拼寫錯誤', '單位錯誤', '漏答', '尚待確認', null] },
    confidence: { type: 'number' },
    requires_review: { type: 'boolean' },
    question_bbox: BBOX,
    answer_bbox: BBOX,
    teacher_mark_bbox: BBOX,
    explanation: NS,
  },
  required: ['question_type', 'is_blank', 'teacher_mark', 'confidence', 'requires_review'],
}

export const PAGE_SCHEMA = {
  type: 'object',
  properties: {
    readable: { type: 'boolean' },
    unreadable_reason: NS,
    exam_title: NS,
    subject: { type: ['string', 'null'], enum: ['國語', '數學', '英文', '自然', '社會', '生活', '其他', null] },
    sections: { type: 'array', items: { type: 'object', properties: { title: NS, bbox: BBOX } } },
    questions: { type: 'array', items: QUESTION_SCHEMA },
  },
  required: ['readable', 'questions'],
}

const tagList = subject => KNOWLEDGE_TAGS.filter(t => !subject || t.subject === subject || t.subject === '其他').map(t => `${t.tag_id}=${t.name}`).join('、')

export const RULES = `
嚴格規則：
1. 只根據圖片中實際看得到的內容回答。模糊、被遮住或無法辨識的文字一律填 null，並把 requires_review 設為 true。不要猜測。
2. 不要把所有紅色筆跡都當成錯誤。只有明確的打叉（✗、×）、圈起扣分、或老師寫的扣分記號才算答錯；打勾（✓）或圈起的「對」是答對；只有紅筆訂正文字但沒有扣分記號時，teacher_mark 填 "unknown" 並要求家長確認。
3. teacher_answer 只填「老師親手寫在卷面上的正確答案」；ai_suggested_answer 是你自己推算的答案。兩者必須分開，絕不可互相填寫。看不到老師答案就填 null。
4. 學生空白未作答：is_blank=true、student_answer=null。
5. is_wrong：有明確打叉或扣分=true；明確打勾=false；無法確定=null 並 requires_review=true。
6. 座標一律使用 0 到 1 的相對位置（x、y 為左上角，w、h 為寬高，相對於整張圖片）。question_bbox 框住整道題目（含題號與選項），answer_bbox 框住學生作答處，teacher_mark_bbox 框住老師批改記號。找不到就填 null。
7. confidence 為 0 到 1 的整體把握度；低於 0.7 時 requires_review 必須為 true。
8. 所有文字使用台灣繁體中文（英文題目保留英文原文）。題目文字照卷面抄寫，不要改寫。
9. explanation 用一兩句話說明正確解法；不確定就填 null。`

export function pagePrompt(meta) {
  return `你是協助台灣家長陪孩子訂正考卷的助手。這是一張已經由老師批改過的考卷照片（${meta.grade ?? ''} ${meta.subject ?? ''}，考試名稱：${meta.title ?? '未提供'}）。
請辨識整張考卷，列出每一道小題，並找出錯題、空白題與需要家長確認的題目。
若整張圖片模糊、不是考卷或無法辨識，readable 填 false 並說明原因，questions 回傳空陣列。
knowledge_tags 只能從下列 ID 選 1 到 2 個：${tagList(meta.subject)}。
error_type 為推測的錯誤原因，答對的題目填 null，無法判斷填「尚待確認」。
${RULES}`
}

export function questionPrompt(q, meta) {
  return `這是一張已批改的考卷照片（${meta.grade ?? ''} ${meta.subject ?? ''}）。請只重新辨識位於相對座標 x=${q.question_bbox?.x?.toFixed(3)}, y=${q.question_bbox?.y?.toFixed(3)}, w=${q.question_bbox?.w?.toFixed(3)}, h=${q.question_bbox?.h?.toFixed(3)} 範圍內的那一道題目（題號：${q.question_number ?? '未知'}），回傳這一題的資料。座標仍以整張圖片為基準。
knowledge_tags 只能從下列 ID 選 1 到 2 個：${tagList(meta.subject)}。
${RULES}`
}
