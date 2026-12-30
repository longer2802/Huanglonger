export type Subject = 'chinese' | 'math' | 'english' | 'science' | 'social' | 'life'
export type QuestionType = 'choice4' | 'choice2' | 'truefalse'
export type GameModeId = 'buzzer' | 'choice' | 'lean' | 'airtap' | 'truefalse' | 'coop'
export type ReviewStatus = 'draft' | 'self-checked' | 'teacher-reviewed'

export interface Question {
  id: string
  grade: number
  semester: 1 | 2 | null
  subject: Subject
  unit: string
  difficulty: 1 | 2 | 3
  questionType: QuestionType
  question: string
  /** 選項文字；是非題固定為 ['對', '錯'] */
  options: string[]
  /** 正確答案「文字」（不是索引），選項洗牌後依然正確 */
  correctAnswer: string
  explanation: string
  knowledgePoint: string
  image: string | null
  audio: string | null
  /** 朗讀語言：英文題用 en-US */
  lang: 'zh' | 'en'
  supportedGameModes: GameModeId[]
  /** self-checked = 開發者自行檢查；未經教師審核不得標示為 teacher-reviewed */
  reviewStatus: ReviewStatus
  source: string | null
  /** 題目來自哪裡：內建、動態產生、家長自訂 */
  origin: 'builtin' | 'generated' | 'custom'
  /** 英文題：要朗讀的英文部分（題目中的中文說明不唸成英文） */
  speakText?: string
}

export const SUBJECT_NAME: Record<Subject, string> = {
  chinese: '國語',
  math: '數學',
  english: '英文',
  science: '自然',
  social: '社會',
  life: '生活',
}

/** 依題型推算可使用的遊戲模式 */
export function modesForType(t: QuestionType): GameModeId[] {
  if (t === 'truefalse') return ['truefalse', 'buzzer', 'lean', 'coop']
  if (t === 'choice2') return ['buzzer', 'choice', 'lean', 'airtap', 'coop']
  return ['buzzer', 'choice', 'lean', 'airtap', 'coop']
}
