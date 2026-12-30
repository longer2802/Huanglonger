// 題庫驗證：npm run validate:questions
import { readFileSync, readdirSync } from 'node:fs'
import { parseBank, validateQuestion } from '../src/question-bank/parse.ts'
import { generateMath } from '../src/generators/math.ts'
import type { Subject } from '../src/types/question.ts'
import { mulberry32 } from '../src/utils/random.ts'

const dir = 'src/question-bank/data/'
let bad = 0
const all = []
for (const f of readdirSync(dir).filter((f) => f.endsWith('.txt') && f !== 'README.txt')) {
  const subject = f.replace('.txt', '') as Subject
  const { questions, errors } = parseBank(subject, readFileSync(dir + f, 'utf8'), f)
  for (const e of errors) {
    console.error(`✗ ${e.file}:${e.line} ${e.message}`)
    bad++
  }
  all.push(...questions)
}
const ids = new Map<string, string>()
const texts = new Map<string, string>()
for (const q of all) {
  for (const e of validateQuestion(q)) {
    console.error(`✗ ${q.id}「${q.question}」：${e}`)
    bad++
  }
  if (ids.has(q.id)) {
    console.error(`✗ 重複 ID ${q.id}`)
    bad++
  }
  ids.set(q.id, q.question)
  const key = q.question + q.correctAnswer
  if (texts.has(key)) {
    console.error(`✗ 重複題目「${q.question}」`)
    bad++
  }
  texts.set(key, q.id)
}
// 數學動態出題：每個年級產生 500 題，逐題驗證
const rnd = mulberry32(42)
let gen = 0
for (let g = 1; g <= 6; g++)
  for (let i = 0; i < 500; i++) {
    const q = generateMath(g, rnd)
    gen++
    for (const e of validateQuestion(q)) {
      console.error(`✗ 動態題 ${g} 年級「${q.question}」：${e}`)
      bad++
    }
  }
const by: Record<string, number> = {}
for (const q of all) by[q.subject] = (by[q.subject] ?? 0) + 1
console.log(`固定題 ${all.length} 題`, by)
console.log(`動態數學題驗證 ${gen} 題`)
if (bad) {
  console.error(`共 ${bad} 個問題`)
  process.exit(1)
}
console.log('✓ 題庫驗證通過')
