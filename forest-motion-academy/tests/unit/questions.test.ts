import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { parseBank, validateQuestion } from '../../src/question-bank/parse'
import { generateMath, generateMathTF } from '../../src/generators/math'
import { selectQuestions } from '../../src/question-bank/select'
import { mulberry32 } from '../../src/utils/random'
import type { Subject } from '../../src/types/question'

const dir = 'src/question-bank/data/'
const all = readdirSync(dir).filter((f) => f.endsWith('.txt') && f !== 'README.txt').flatMap((f) => parseBank(f.replace('.txt', '') as Subject, readFileSync(dir + f, 'utf8'), f).questions)

describe('內建題庫', () => {
  it('至少 300 道固定原創題，且全部通過驗證', () => {
    expect(all.length).toBeGreaterThanOrEqual(300)
    const bad = all.flatMap((q) => validateQuestion(q).map((e) => `${q.question}：${e}`))
    expect(bad).toEqual([])
  })
  it('每題都是 self-checked，沒有任何一題宣稱教師審核', () => {
    expect(all.every((q) => q.reviewStatus === 'self-checked')).toBe(true)
  })
  it('五科與生活都有題目，每個年級都有題目', () => {
    for (const s of ['chinese', 'math', 'english', 'science', 'social', 'life']) expect(all.some((q) => q.subject === s)).toBe(true)
    for (let g = 1; g <= 6; g++) expect(all.some((q) => q.grade === g)).toBe(true)
  })
  it('ID 不重複', () => expect(new Set(all.map((q) => q.id)).size).toBe(all.length))
})

describe('數學動態出題', () => {
  it('每個年級 300 題：答案正確（重算驗證）、選項不重複', () => {
    const r = mulberry32(7)
    for (let g = 1; g <= 6; g++)
      for (let i = 0; i < 300; i++) {
        const q = generateMath(g, r)
        expect(validateQuestion(q)).toEqual([])
        const m = q.question.match(/^(\d+(?:\.\d+)?) ([+－×÷]) (\d+(?:\.\d+)?) ＝？$/)
        if (m) {
          const a = Number(m[1]), b = Number(m[3])
          const v = m[2] === '+' ? a + b : m[2] === '－' ? a - b : m[2] === '×' ? a * b : a / b
          if (Number.isInteger(v) || m[2] !== '÷') expect(Number(q.correctAnswer)).toBeCloseTo(v, 6)
        }
      }
  })
  it('是非題：「對」的敘述真的正確', () => {
    const r = mulberry32(3)
    for (let i = 0; i < 300; i++) {
      const q = generateMathTF(2, r)
      const m = q.question.match(/^(\d+) × (\d+)＝(\d+)$/)
      if (m) expect(Number(m[1]) * Number(m[2]) === Number(m[3])).toBe(q.correctAnswer === '對')
    }
  })
  it('指定知識點出相似題', () => {
    const q = generateMath(2, mulberry32(1), '九九乘法')
    expect(q.knowledgePoint).toBe('九九乘法')
  })
})

describe('選題', () => {
  it('依年級出題、同一局不重複、題數正確', () => {
    const qs = selectQuestions({ grade: 3, subject: 'mixed', count: 20, mode: 'buzzer', speech: true, seed: 1 })
    expect(qs.length).toBe(20)
    expect(new Set(qs.map((q) => q.id)).size).toBe(20)
    expect(qs.every((q) => q.grade <= 3)).toBe(true)
  })
  it('是非王只選是非題；空中拍答案不選是非題', () => {
    expect(selectQuestions({ grade: 4, subject: 'mixed', count: 10, mode: 'truefalse', speech: true, seed: 2 }).every((q) => q.questionType === 'truefalse')).toBe(true)
    expect(selectQuestions({ grade: 4, subject: 'mixed', count: 10, mode: 'airtap', speech: true, seed: 2 }).every((q) => q.questionType !== 'truefalse')).toBe(true)
  })
  it('沒有語音時不出英文聽力題', () => {
    const qs = selectQuestions({ grade: 6, subject: 'english', count: 40, mode: 'buzzer', speech: false, seed: 4 })
    expect(qs.some((q) => q.unit === '英文聽力')).toBe(false)
  })
  it('一、二年級綜合模式用生活課程，不出自然、社會', () => {
    const qs = selectQuestions({ grade: 2, subject: 'mixed', count: 20, mode: 'choice', speech: true, seed: 5 })
    expect(qs.some((q) => q.subject === 'science' || q.subject === 'social')).toBe(false)
  })
})
