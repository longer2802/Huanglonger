export const SUBJECTS = ['國語', '數學', '英文', '自然', '社會', '生活', '其他']
export const GRADES = ['小一', '小二', '小三', '小四', '小五', '小六', '國一', '國二', '國三']
export const EXAM_TYPES = ['平時測驗', '期中考', '期末考', '評量', '回家作業', '其他']
export const ERROR_TYPES = ['計算錯誤', '觀念不清', '題意理解錯誤', '記憶不足', '粗心漏看', '拼寫錯誤', '單位錯誤', '漏答', '尚待確認']
export const QUESTION_TYPES = { choice: '選擇題', true_false: '是非題', fill: '填空題', math: '數學計算', chinese: '國字/注音', english: '英文拼寫', short: '簡答題', other: '其他' }

export const STATUS_LABEL = {
  not_started: '尚未作答', in_progress: '作答中', wrong: '答錯', correct_independent: '獨立答對',
  correct_with_hint: '提示後答對', viewed_solution: '查看詳解', parent_assisted: '家長協助完成', pending_parent: '等待家長批改',
}
// 算「完成訂正」的狀態
export const DONE_STATUSES = ['correct_independent', 'correct_with_hint', 'viewed_solution', 'parent_assisted']
export const isDone = s => DONE_STATUSES.includes(s)

export const MARK_LABEL = { correct: '答對', wrong: '答錯', review: '需要確認', blank: '未作答', corrected: '已完成訂正' }
// 半透明框顏色（Tailwind 類別需寫成完整字串）
export const MARK_BOX = {
  correct: 'border-emerald-600 bg-emerald-500/15',
  wrong: 'border-red-600 bg-red-500/20',
  review: 'border-orange-500 bg-orange-400/20',
  blank: 'border-gray-500 bg-gray-400/20',
  corrected: 'border-blue-600 bg-blue-500/15',
}

export const MASTERY = {
  insufficient: { label: '尚需更多練習紀錄', cls: 'bg-muted text-muted-foreground' },
  weak: { label: '待加強', cls: 'bg-red-100 text-red-700' },
  reviewing: { label: '複習中', cls: 'bg-orange-100 text-orange-700' },
  initial: { label: '初步掌握', cls: 'bg-emerald-100 text-emerald-700' },
  stable: { label: '穩定掌握', cls: 'bg-emerald-800 text-white' },
}

export const ENCOURAGE = {
  wrong1: '再想一下，你已經很接近了！',
  wrong2: '沒關係，我們一步一步來。',
  hint: '這次有注意到關鍵了！',
  correct: '做得很好，又學會一個觀念！',
}

export const AVATARS = ['leaf', 'acorn', 'mushroom', 'bird', 'fox', 'deer']

export const FOREST_STAGES = [
  { stage: 'seed', label: '種子', at: 1 },
  { stage: 'sprout', label: '嫩芽', at: 10 },
  { stage: 'sapling', label: '小樹', at: 30 },
  { stage: 'tree', label: '大樹', at: 100 },
  { stage: 'forest', label: '小森林', at: 300 },
]
export const forestStage = n => [...FOREST_STAGES].reverse().find(s => n >= s.at) ?? null
export const nextForestStage = n => FOREST_STAGES.find(s => n < s.at) ?? null

// AI 每日上限（後端強制）
export const AI_LIMITS = { global: 20, family: 10, exam_recognition: 5 }
export const AI_FEATURE_LABEL = { exam_recognition: '考卷辨識', question_reanalyze: '單題重新辨識', handwriting: '手寫答案辨識', hints: '教學提示', similar: '相似題', report: '家長學習摘要' }
