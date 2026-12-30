import { hash } from '../question-bank/parse'
import { modesForType, type Question } from '../types/question'
import { pick, randInt, shuffle } from '../utils/random'

/**
 * 數學動態出題引擎：每一題都由公式計算答案，干擾選項依常見錯誤產生，並確保不重複。
 * 每個模板有固定的知識點，錯題本的「相似題練習」會用同一個模板再出新題。
 */
interface Tpl {
  grade: number
  unit: string
  kp: string
  difficulty: 1 | 2 | 3
  make: (r: () => number) => { q: string; a: number | string; wrong?: (number | string)[]; ex: string; unitSuffix?: string }
}

const NAMES = ['小美', '小明', '阿哲', '小安', '芸芸', '大雄', '小宇', '佳佳']
const ITEMS = ['顆糖果', '張貼紙', '枝鉛筆', '本故事書', '顆彈珠', '片餅乾']

const T: Tpl[] = [
  // 一年級
  { grade: 1, unit: '加法', kp: '20 以內加法', difficulty: 1, make: (r) => { const a = randInt(1, 9, r), b = randInt(1, 9, r); return { q: `${a} + ${b} ＝？`, a: a + b, ex: `${a} 加 ${b} 等於 ${a + b}。` } } },
  { grade: 1, unit: '減法', kp: '20 以內減法', difficulty: 1, make: (r) => { const a = randInt(6, 18, r), b = randInt(1, Math.min(9, a - 1), r); return { q: `${a} － ${b} ＝？`, a: a - b, wrong: [a + b], ex: `${a} 減 ${b} 等於 ${a - b}。` } } },
  { grade: 1, unit: '生活應用題', kp: '加法應用', difficulty: 2, make: (r) => { const n = pick(NAMES, r), it = pick(ITEMS, r), a = randInt(2, 9, r), b = randInt(2, 9, r); return { q: `${n}有 ${a} ${it}，又得到 ${b} ${it.slice(0, 1)}，現在一共有幾${it.slice(0, 1)}？`, a: a + b, wrong: [Math.abs(a - b) || a + b + 2], ex: `原本 ${a}，再加上 ${b}：${a} + ${b} = ${a + b}。` } } },
  { grade: 1, unit: '數字認識', kp: '大小比較', difficulty: 1, make: (r) => { const s = shuffle([...Array(20).keys()].map((x) => x + 1), r).slice(0, 4); const m = Math.max(...s); return { q: `${s.join('、')} 之中，哪一個數最大？`, a: m, wrong: s.filter((x) => x !== m), ex: `${m} 是這四個數裡最大的。` } } },
  // 二年級
  { grade: 2, unit: '乘法', kp: '九九乘法', difficulty: 1, make: (r) => { const a = randInt(2, 9, r), b = randInt(2, 9, r); return { q: `${a} × ${b} ＝？`, a: a * b, wrong: [a + b, a * b + a, a * b - b], ex: `九九乘法：${a} × ${b} = ${a * b}。` } } },
  { grade: 2, unit: '加法', kp: '二位數加法（進位）', difficulty: 2, make: (r) => { const a = randInt(15, 69, r), b = randInt(12, 29, r); return { q: `${a} + ${b} ＝？`, a: a + b, wrong: [a + b - 10, a + b + 10], ex: `個位相加滿十要進位：${a} + ${b} = ${a + b}。` } } },
  { grade: 2, unit: '減法', kp: '二位數減法（借位）', difficulty: 2, make: (r) => { const a = randInt(40, 99, r), b = randInt(11, a - 10, r); return { q: `${a} － ${b} ＝？`, a: a - b, wrong: [a - b + 10, a - b - 10], ex: `個位不夠減要向十位借 1：${a} − ${b} = ${a - b}。` } } },
  { grade: 2, unit: '金錢', kp: '金錢計算', difficulty: 2, make: (r) => { const p = randInt(2, 9, r) * 5, c = randInt(2, 4, r); return { q: `一枝筆 ${p} 元，買 ${c} 枝要付多少元？`, a: p * c, wrong: [p + c, p * (c + 1)], ex: `${p} × ${c} = ${p * c} 元。`, unitSuffix: ' 元' } } },
  { grade: 2, unit: '生活應用題', kp: '乘法應用', difficulty: 2, make: (r) => { const a = randInt(3, 9, r), b = randInt(2, 6, r); return { q: `每盒有 ${a} 顆蘋果，${b} 盒共有幾顆？`, a: a * b, wrong: [a + b], ex: `${b} 個 ${a}：${a} × ${b} = ${a * b}。`, unitSuffix: ' 顆' } } },
  // 三年級
  { grade: 3, unit: '乘法', kp: '二位數乘一位數', difficulty: 2, make: (r) => { const a = randInt(12, 49, r), b = randInt(3, 9, r); return { q: `${a} × ${b} ＝？`, a: a * b, wrong: [a * b + 10, a * b - b, a + b], ex: `${a} × ${b} = ${a * b}。` } } },
  { grade: 3, unit: '除法', kp: '除法（整除）', difficulty: 2, make: (r) => { const b = randInt(2, 9, r), c = randInt(2, 9, r); return { q: `${b * c} ÷ ${b} ＝？`, a: c, wrong: [c + 1, b, b * c - b].filter((x) => x > 0), ex: `因為 ${b} × ${c} = ${b * c}，所以 ${b * c} ÷ ${b} = ${c}。` } } },
  { grade: 3, unit: '生活應用題', kp: '平分問題', difficulty: 2, make: (r) => { const b = randInt(2, 6, r), c = randInt(3, 9, r); return { q: `${b * c} 片餅乾平分給 ${b} 個人，每人分到幾片？`, a: c, wrong: [b * c - b, c + 2], ex: `${b * c} ÷ ${b} = ${c} 片。`, unitSuffix: ' 片' } } },
  { grade: 3, unit: '時間', kp: '時間換算', difficulty: 2, make: (r) => { const h = randInt(1, 3, r), m = randInt(1, 5, r) * 10; return { q: `${h} 小時 ${m} 分鐘是幾分鐘？`, a: h * 60 + m, wrong: [h * 100 + m, h + m, h * 60], ex: `1 小時 = 60 分鐘，${h} × 60 + ${m} = ${h * 60 + m}。`, unitSuffix: ' 分鐘' } } },
  { grade: 3, unit: '加法', kp: '三位數加法', difficulty: 2, make: (r) => { const a = randInt(120, 599, r), b = randInt(110, 399, r); return { q: `${a} + ${b} ＝？`, a: a + b, wrong: [a + b + 100, a + b - 10], ex: `${a} + ${b} = ${a + b}。` } } },
  // 四年級
  { grade: 4, unit: '乘法', kp: '多位數乘法', difficulty: 2, make: (r) => { const a = randInt(21, 99, r), b = randInt(11, 39, r); return { q: `${a} × ${b} ＝？`, a: a * b, wrong: [a * b + a, a * b - 10 * a, a * (b % 10) + a], ex: `${a} × ${b} = ${a * b}。` } } },
  { grade: 4, unit: '除法', kp: '有餘數的除法', difficulty: 3, make: (r) => { const b = randInt(3, 9, r), c = randInt(4, 15, r), m = randInt(1, b - 1, r); const n = b * c + m; return { q: `${n} ÷ ${b} ＝？`, a: `${c} 餘 ${m}`, wrong: [`${c + 1} 餘 ${m}`, `${c} 餘 ${m + 1}`, `${m} 餘 ${c}`], ex: `${b} × ${c} = ${b * c}，${n} − ${b * c} = ${m}，所以是 ${c} 餘 ${m}。` } } },
  { grade: 4, unit: '分數', kp: '同分母分數加法', difficulty: 2, make: (r) => { const d = randInt(5, 12, r), a = randInt(1, d - 3, r), b = randInt(1, d - a - 1, r); return { q: `${a}/${d} + ${b}/${d} ＝？`, a: `${a + b}/${d}`, wrong: [`${a + b}/${d * 2}`, `${a * b}/${d}`, `${a + b + 1}/${d}`], ex: `分母相同，分子相加：${a} + ${b} = ${a + b}，答案 ${a + b}/${d}。` } } },
  { grade: 4, unit: '面積', kp: '長方形面積', difficulty: 2, make: (r) => { const l = randInt(4, 15, r), w = randInt(2, l - 1, r); return { q: `長 ${l} 公分、寬 ${w} 公分的長方形，面積是幾平方公分？`, a: l * w, wrong: [(l + w) * 2, l + w], ex: `長方形面積 = 長 × 寬 = ${l} × ${w} = ${l * w}。`, unitSuffix: ' 平方公分' } } },
  { grade: 4, unit: '生活應用題', kp: '兩步驟應用題', difficulty: 3, make: (r) => { const p = randInt(12, 35, r), c = randInt(2, 5, r), pay = Math.ceil((p * c) / 100) * 100; return { q: `一本筆記本 ${p} 元，買 ${c} 本，付 ${pay} 元，應該找回多少元？`, a: pay - p * c, wrong: [p * c, pay - p], ex: `先算總價 ${p} × ${c} = ${p * c}，再用 ${pay} − ${p * c} = ${pay - p * c}。`, unitSuffix: ' 元' } } },
  // 五年級
  { grade: 5, unit: '小數', kp: '小數加法', difficulty: 2, make: (r) => { const a = randInt(11, 89, r) / 10, b = randInt(11, 89, r) / 10; const s = Math.round((a + b) * 10) / 10; return { q: `${a} + ${b} ＝？`, a: fmt(s), wrong: [fmt(Math.round((s + 1) * 10) / 10), fmt(Math.round((s - 0.1) * 10) / 10), fmt(Math.round((a * 10 + b) * 10) / 10)], ex: `小數點對齊再相加：${a} + ${b} = ${fmt(s)}。` } } },
  { grade: 5, unit: '小數', kp: '小數乘整數', difficulty: 2, make: (r) => { const a = randInt(11, 49, r) / 10, b = randInt(2, 9, r); const s = Math.round(a * b * 10) / 10; return { q: `${a} × ${b} ＝？`, a: fmt(s), wrong: [fmt(Math.round(s * 100) / 10), fmt(Math.round((s + b / 10) * 10) / 10), fmt(Math.round((a + b) * 10) / 10)], ex: `${a} × ${b} = ${fmt(s)}。` } } },
  { grade: 5, unit: '分數', kp: '異分母分數加法', difficulty: 3, make: (r) => { const [d1, d2] = pick([[2, 3], [2, 5], [3, 4], [2, 7], [3, 5], [4, 5]] as const, r); const n = d1 + d2, d = d1 * d2; return { q: `1/${d1} + 1/${d2} ＝？`, a: `${n}/${d}`, wrong: [`2/${d1 + d2}`, `1/${d}`, `2/${d}`], ex: `通分：1/${d1} = ${d2}/${d}，1/${d2} = ${d1}/${d}，相加得 ${n}/${d}。` } } },
  { grade: 5, unit: '面積', kp: '三角形面積', difficulty: 2, make: (r) => { const b = randInt(2, 10, r) * 2, h = randInt(3, 12, r); return { q: `底 ${b} 公分、高 ${h} 公分的三角形，面積是幾平方公分？`, a: (b * h) / 2, wrong: [b * h, b + h], ex: `三角形面積 = 底 × 高 ÷ 2 = ${b} × ${h} ÷ 2 = ${(b * h) / 2}。`, unitSuffix: ' 平方公分' } } },
  { grade: 5, unit: '因數倍數', kp: '最大公因數', difficulty: 3, make: (r) => { const g = randInt(2, 9, r); const [x, y] = pick([[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 6]] as const, r); return { q: `${g * x} 和 ${g * y} 的最大公因數是？`, a: g, wrong: [g * x * y, 1, g * x].filter((v) => v !== g), ex: `${g * x} = ${g} × ${x}，${g * y} = ${g} × ${y}，最大公因數是 ${g}。` } } },
  // 六年級
  { grade: 6, unit: '百分率', kp: '百分率計算', difficulty: 2, make: (r) => { const base = randInt(2, 9, r) * 100, p = pick([10, 20, 25, 30, 40, 50, 60, 75], r); return { q: `${base} 的 ${p}% 是多少？`, a: (base * p) / 100, wrong: [base - (base * p) / 100, p, (base * p) / 10], ex: `${base} × ${p}/100 = ${(base * p) / 100}。` } } },
  { grade: 6, unit: '百分率', kp: '折扣', difficulty: 3, make: (r) => { const price = randInt(2, 12, r) * 100, z = pick([9, 8, 7, 6, 5], r); return { q: `原價 ${price} 元的玩具打 ${z} 折，售價多少元？`, a: (price * z) / 10, wrong: [price - z * 10, (price * (10 - z)) / 10, price - z], ex: `打 ${z} 折是原價 × 0.${z}：${price} × 0.${z} = ${(price * z) / 10}。`, unitSuffix: ' 元' } } },
  { grade: 6, unit: '比與比值', kp: '比值', difficulty: 2, make: (r) => { const k = randInt(2, 6, r), a = randInt(1, 5, r), b = randInt(a + 1, 9, r); return { q: `${a * k} : ${b * k} 化成最簡整數比是？`, a: `${a} : ${b}`, wrong: [`${b} : ${a}`, `${a * k} : ${b}`, `${a + 1} : ${b}`], ex: `前後項同除以 ${k}，得到 ${a} : ${b}。` } } },
  { grade: 6, unit: '圓', kp: '圓面積', difficulty: 3, make: (r) => { const rad = randInt(2, 10, r); const a = Math.round(rad * rad * 3.14 * 100) / 100; return { q: `半徑 ${rad} 公分的圓，面積是幾平方公分？（圓周率用 3.14）`, a: fmt(a), wrong: [fmt(Math.round(rad * 2 * 3.14 * 100) / 100), fmt(Math.round(rad * 3.14 * 100) / 100), fmt(Math.round(rad * rad * 2 * 3.14 * 100) / 100)], ex: `圓面積 = 半徑 × 半徑 × 3.14 = ${rad} × ${rad} × 3.14 = ${fmt(a)}。`, unitSuffix: ' 平方公分' } } },
  { grade: 6, unit: '生活應用題', kp: '速率', difficulty: 3, make: (r) => { const v = randInt(3, 12, r) * 5, h = randInt(2, 5, r); return { q: `腳踏車每小時騎 ${v} 公里，${h} 小時可以騎幾公里？`, a: v * h, wrong: [v + h, v * (h + 1)], ex: `距離 = 速率 × 時間 = ${v} × ${h} = ${v * h}。`, unitSuffix: ' 公里' } } },
]

function fmt(n: number) {
  return String(Math.round(n * 1000) / 1000)
}

export const MATH_KPS = [...new Set(T.map((t) => t.kp))]

/** 依年級（可指定知識點）產生一題數學題 */
export function generateMath(grade: number, rnd: () => number = Math.random, kp?: string): Question {
  let pool = T.filter((t) => t.grade === grade && (!kp || t.kp === kp))
  if (!pool.length) pool = T.filter((t) => t.grade <= grade && (!kp || t.kp === kp))
  if (!pool.length) pool = T.filter((t) => t.grade === Math.min(6, Math.max(1, grade)))
  const tpl = pick(pool, rnd)
  for (let attempt = 0; attempt < 20; attempt++) {
    const m = tpl.make(rnd)
    const suffix = m.unitSuffix ?? ''
    const answer = String(m.a) + suffix
    const opts = new Set<string>([answer])
    const add = (v: number | string) => {
      const s = String(v) + suffix
      if (typeof v === 'number' && (v < 0 || !isFinite(v))) return
      if (opts.size < 4) opts.add(s)
    }
    ;(m.wrong ?? []).forEach(add)
    // 數字答案：補上相近的干擾值
    if (typeof m.a === 'number') {
      const a = m.a
      const step = Number.isInteger(a) ? 1 : 0.1
      for (const d of shuffle([1, 2, -1, -2, 10, -10, 3], rnd)) add(Number.isInteger(a) ? a + d * step : Math.round((a + d * step) * 10) / 10)
    }
    if (opts.size < 4) continue
    const options = [...opts]
    return {
      id: `gen-math-${grade}-${hash(m.q)}`,
      grade: tpl.grade,
      semester: null,
      subject: 'math',
      unit: tpl.unit,
      difficulty: tpl.difficulty,
      questionType: 'choice4',
      question: m.q,
      options,
      correctAnswer: answer,
      explanation: m.ex,
      knowledgePoint: tpl.kp,
      image: null,
      audio: null,
      lang: 'zh',
      supportedGameModes: modesForType('choice4'),
      reviewStatus: 'self-checked',
      source: '動態出題（公式計算）',
      origin: 'generated',
    }
  }
  throw new Error('無法產生足夠的干擾選項：' + tpl.kp)
}

/** 數學是非題（體感是非王用）：一半正確、一半是常見錯誤 */
export function generateMathTF(grade: number, rnd: () => number = Math.random): Question {
  const q = generateMath(grade, rnd)
  const truth = rnd() < 0.5
  const wrong = q.options.filter((o) => o !== q.correctAnswer)
  const shown = truth ? q.correctAnswer : pick(wrong, rnd)
  const stem = q.question.replace(/＝？$/, '').replace(/[？?]$/, '')
  const statement = /＝？$/.test(q.question) ? `${stem}＝${shown}` : `${stem}，答案是 ${shown}`
  return {
    ...q,
    id: `gen-mathtf-${grade}-${hash(statement)}`,
    questionType: 'truefalse',
    question: statement,
    options: ['對', '錯'],
    correctAnswer: truth ? '對' : '錯',
    explanation: q.explanation,
    supportedGameModes: modesForType('truefalse'),
  }
}
