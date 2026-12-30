import { describe, expect, it } from 'vitest'
import { parseCSV, parseJSON, questionsToTable, rowToQuestion, tableToRows, toCSV, toXLSX, fromXLSX, TEMPLATE_ROWS } from '../../src/services/importService'
import { unzipSync, strFromU8 } from 'fflate'

describe('自訂題庫匯入', () => {
  it('CSV：支援引號、逗號、換行，答案可填 A～D', () => {
    const csv = '年級,科目,題型,題目,選項A,選項B,選項C,選項D,正確答案,解析\n2,數學,四選一,"8×7＝？, 想一想",56,54,48,64,A,"九九\n乘法"'
    const rows = tableToRows(parseCSV(csv))
    const r = rowToQuestion(rows[0], 2)
    expect(r.errors).toEqual([])
    expect(r.question!.correctAnswer).toBe('56')
    expect(r.question!.question).toBe('8×7＝？, 想一想')
    expect(r.question!.explanation).toBe('九九\n乘法')
  })
  it('錯誤資料提供清楚的錯誤訊息（預覽用）', () => {
    const r = rowToQuestion({ 年級: '9', 科目: '體育', 題型: '四選一', 題目: 'x', 選項A: '1', 選項B: '1', 正確答案: '3' }, 2)
    expect(r.question).toBeNull()
    expect(r.errors.join()).toMatch(/科目/)
    expect(r.errors.join()).toMatch(/年級/)
    expect(r.errors.join()).toMatch(/選項重複/)
  })
  it('是非題答案可填 對／錯／O／X', () => {
    expect(rowToQuestion({ 年級: '3', 科目: '自然', 題型: '是非', 題目: '昆蟲有六隻腳', 正確答案: 'O' }, 2).question!.correctAnswer).toBe('對')
  })
  it('匯出再匯入 CSV 內容不變', () => {
    const q = rowToQuestion(tableToRows(TEMPLATE_ROWS)[0], 2).question!
    const back = rowToQuestion(tableToRows(parseCSV(toCSV(questionsToTable([q]))))[0], 2).question!
    expect(back.question).toBe(q.question)
    expect(back.correctAnswer).toBe(q.correctAnswer)
    expect(back.options).toEqual(q.options)
  })
  it('Excel 範本是合法的 xlsx（zip 內含工作表）', () => {
    const z = unzipSync(toXLSX(TEMPLATE_ROWS))
    expect(strFromU8(z['xl/worksheets/sheet1.xml'])).toContain('九九乘法')
    expect(typeof fromXLSX).toBe('function')
  })
  it('小小訂正冒險 JSON 交換格式', () => {
    const rows = parseJSON(JSON.stringify({ source: 'little-correction-adventure', version: 1, items: [{ question: '3+5=?', options: ['8', '7', '9', '6'], answer: '8', subject: '數學', grade: 1 }] }))
    expect(rowToQuestion(rows[0], 1).question!.correctAnswer).toBe('8')
  })
})
