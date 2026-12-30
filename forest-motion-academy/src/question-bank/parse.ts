import { modesForType, type Question, type Subject } from '../types/question'

/** FNV-1a 雜湊，產生穩定的題目 ID */
export function hash(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

export interface ParseError {
  file: string
  line: number
  message: string
}

/** 解析題庫原始檔（格式見 data/README.txt 與 QUESTION_FORMAT.md） */
export function parseBank(subject: Subject, text: string, file: string = subject): { questions: Question[]; errors: ParseError[] } {
  const questions: Question[] = []
  const errors: ParseError[] = []
  const lang = subject === 'english' ? 'en' : 'zh'
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('#')) return
    const f = line.split('|').map((x) => x.trim())
    const err = (message: string) => errors.push({ file, line: i + 1, message })
    const grade = Number(f[1])
    const difficulty = Number(f[3]) as 1 | 2 | 3
    const base = {
      grade,
      semester: null,
      subject,
      unit: f[2],
      difficulty,
      image: null,
      audio: null,
      lang: lang as 'zh' | 'en',
      reviewStatus: 'self-checked' as const,
      source: '森友體感學堂原創題（參考台灣國小課程架構）',
      origin: 'builtin' as const,
    }
    if (f[0] === 'C') {
      const expected = lang === 'en' ? 12 : 11
      if (f.length !== expected) return err(`選擇題欄位數應為 ${expected}，實際 ${f.length}`)
      const [, , , , question, correct, w1, w2, w3, explanation, kp, speak] = f
      const options = [correct, w1, w2, w3]
      questions.push({
        ...base,
        id: `${subject}-${grade}-${hash(question + '|' + correct)}`,
        questionType: 'choice4',
        question,
        options,
        correctAnswer: correct,
        explanation,
        knowledgePoint: kp,
        supportedGameModes: modesForType('choice4'),
        ...(speak ? { speakText: speak } : {}),
      })
    } else if (f[0] === 'T') {
      const expected = lang === 'en' ? 9 : 8
      if (f.length !== expected) return err(`是非題欄位數應為 ${expected}，實際 ${f.length}`)
      const [, , , , question, ans, explanation, kp, speak] = f
      questions.push({
        ...base,
        id: `${subject}-${grade}-${hash(question + '|' + ans)}`,
        questionType: 'truefalse',
        question,
        options: ['對', '錯'],
        correctAnswer: ans,
        explanation,
        knowledgePoint: kp,
        supportedGameModes: modesForType('truefalse'),
        ...(speak ? { speakText: speak } : {}),
      })
    } else err('每行開頭必須是 C（選擇題）或 T（是非題）')
  })
  return { questions, errors }
}

/** 單題檢查：答案唯一且正確、選項不重複、欄位完整、符合年級範圍 */
export function validateQuestion(q: Question): string[] {
  const e: string[] = []
  if (!Number.isInteger(q.grade) || q.grade < 1 || q.grade > 6) e.push('年級必須是 1～6')
  if (![1, 2, 3].includes(q.difficulty)) e.push('難度必須是 1～3')
  if (!q.question) e.push('題目不可空白')
  if (!q.explanation) e.push('解析不可空白')
  if (!q.knowledgePoint) e.push('知識點不可空白')
  if (!q.unit) e.push('單元不可空白')
  if (q.options.some((o) => !o)) e.push('選項不可空白')
  if (new Set(q.options).size !== q.options.length) e.push('選項重複')
  const hits = q.options.filter((o) => o === q.correctAnswer).length
  if (hits !== 1) e.push(`正確答案必須剛好出現在選項中一次（目前 ${hits} 次）`)
  if (q.questionType === 'truefalse' && !['對', '錯'].includes(q.correctAnswer)) e.push('是非題答案必須是「對」或「錯」')
  if (q.questionType === 'choice4' && q.options.length !== 4) e.push('四選一必須有 4 個選項')
  if (q.questionType === 'choice2' && q.options.length !== 2) e.push('二選一必須有 2 個選項')
  if (q.subject === 'life' && q.grade > 2) e.push('生活課程只用於一、二年級')
  if ((q.subject === 'science' || q.subject === 'social') && q.grade < 3) e.push('一、二年級自然與社會內容請放在生活課程')
  if (q.reviewStatus === 'teacher-reviewed' && q.origin !== 'custom') e.push('內建題目尚未經教師審核，不可標示為 teacher-reviewed')
  // 題目文字不可直接洩漏答案（例如題目包含正解而不包含其他選項）
  if (q.questionType !== 'truefalse' && leaks(q.question, q.correctAnswer) && !q.options.some((o) => o !== q.correctAnswer && leaks(q.question, o)))
    e.push('題目文字包含正確答案，可能洩漏答案')
  return e
}

/** 題目是否直接出現答案文字（數字答案不檢查；英文以完整單字比對） */
function leaks(question: string, answer: string) {
  if (answer.length < 2 || /\d/.test(answer)) return false
  if (/^[\x20-\x7e]+$/.test(answer)) return new RegExp(`\\b${answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(question)
  return question.includes(answer)
}
