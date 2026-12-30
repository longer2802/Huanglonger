import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate'
import { hash, validateQuestion } from '../question-bank/parse'
import { modesForType, SUBJECT_NAME, type Question, type QuestionType, type Subject } from '../types/question'

/** 匯入／匯出欄位（CSV、Excel 共用） */
export const COLUMNS = ['年級', '學期', '科目', '單元', '難度', '題型', '題目', '選項A', '選項B', '選項C', '選項D', '正確答案', '解析', '知識點'] as const

const SUBJECT_BY_NAME: Record<string, Subject> = Object.fromEntries(Object.entries(SUBJECT_NAME).map(([k, v]) => [v, k as Subject]))
const TYPE_BY_NAME: Record<string, QuestionType> = { 四選一: 'choice4', 二選一: 'choice2', 是非: 'truefalse', 是非題: 'truefalse', choice4: 'choice4', choice2: 'choice2', truefalse: 'truefalse' }

export interface ImportRow {
  row: number
  question: Question | null
  errors: string[]
}

/** 一列資料 → 題目（含錯誤訊息，供預覽） */
export function rowToQuestion(r: Record<string, string>, row: number, bankId = 'custom'): ImportRow {
  const errors: string[] = []
  const g = (k: string) => (r[k] ?? '').toString().trim()
  const grade = Number(g('年級'))
  const subject = SUBJECT_BY_NAME[g('科目')] ?? (g('科目') as Subject)
  if (!SUBJECT_NAME[subject]) errors.push(`科目「${g('科目')}」不正確（請填 國語、數學、英文、自然、社會 或 生活）`)
  const type = TYPE_BY_NAME[g('題型')] ?? (g('題型') ? undefined : 'choice4')
  if (!type) errors.push(`題型「${g('題型')}」不正確（請填 四選一、二選一 或 是非）`)
  let options = type === 'truefalse' ? ['對', '錯'] : ['選項A', '選項B', '選項C', '選項D'].map(g).filter(Boolean)
  if (type === 'choice2') options = options.slice(0, 2)
  let answer = g('正確答案')
  // 正確答案可以填文字，也可以填 A／B／C／D
  const letter = /^[A-Da-d]$/.test(answer) ? 'ABCD'.indexOf(answer.toUpperCase()) : -1
  if (type !== 'truefalse' && letter >= 0) answer = options[letter] ?? ''
  if (type === 'truefalse') answer = /^(對|o|O|true|T|是)$/.test(answer) ? '對' : /^(錯|x|X|false|F|否)$/.test(answer) ? '錯' : answer
  const diff = Number(g('難度') || 1)
  const sem = Number(g('學期'))
  const question = g('題目')
  const q: Question = {
    id: `custom-${bankId}-${hash(question + '|' + answer + '|' + row)}`,
    grade,
    semester: sem === 1 || sem === 2 ? sem : null,
    subject,
    unit: g('單元') || '自訂',
    difficulty: ([1, 2, 3].includes(diff) ? diff : 1) as 1 | 2 | 3,
    questionType: type ?? 'choice4',
    question,
    options,
    correctAnswer: answer,
    explanation: g('解析') || '（尚未填寫解析）',
    knowledgePoint: g('知識點') || g('單元') || '自訂',
    image: null,
    audio: null,
    lang: subject === 'english' ? 'en' : 'zh',
    supportedGameModes: modesForType(type ?? 'choice4'),
    reviewStatus: 'self-checked',
    source: '家長／教師自訂',
    origin: 'custom',
  }
  // 自訂題的科目年級限制較寬（例如一年級也能放自然題）
  errors.push(...validateQuestion(q).filter((e) => !e.includes('生活課程') && !e.includes('一、二年級')))
  return { row, question: errors.length ? null : q, errors }
}

/** RFC 4180 CSV 解析（支援引號、逗號與換行） */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let q = false
  const s = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') q = false
      else cell += c
    } else if (c === '"') q = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((x) => x.trim()))
}

export function tableToRows(t: string[][]): Record<string, string>[] {
  const [head, ...body] = t
  if (!head) return []
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])))
}

const csvCell = (v: unknown) => {
  const s = String(v ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function questionsToTable(qs: Question[]): string[][] {
  return [
    [...COLUMNS],
    ...qs.map((q) => [
      String(q.grade),
      q.semester ? String(q.semester) : '',
      SUBJECT_NAME[q.subject],
      q.unit,
      String(q.difficulty),
      q.questionType === 'truefalse' ? '是非' : q.questionType === 'choice2' ? '二選一' : '四選一',
      q.question,
      ...(q.questionType === 'truefalse' ? ['', '', '', ''] : [0, 1, 2, 3].map((i) => q.options[i] ?? '')),
      q.correctAnswer,
      q.explanation,
      q.knowledgePoint,
    ]),
  ]
}

/** 匯出 CSV（加 BOM，Excel 開啟中文不會亂碼） */
export function toCSV(t: string[][]) {
  return '\uFEFF' + t.map((r) => r.map(csvCell).join(',')).join('\r\n')
}

export const TEMPLATE_ROWS: string[][] = [
  [...COLUMNS],
  ['2', '1', '數學', '九九乘法', '1', '四選一', '8×7＝？', '56', '54', '48', '64', 'A', '8×7=56', '九九乘法'],
  ['3', '', '自然', '昆蟲', '1', '是非', '昆蟲有六隻腳。', '', '', '', '', '對', '昆蟲有三對腳。', '昆蟲特徵'],
]

// ───────────── Excel（.xlsx）讀寫：只用 fflate 解壓縮，不使用付費或外部服務 ─────────────

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function toXLSX(t: string[][]): Uint8Array {
  const col = (i: number) => String.fromCharCode(65 + (i % 26)).padStart(i >= 26 ? 2 : 1, 'A')
  const rows = t
    .map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => `<c r="${col(ci)}${ri + 1}" t="inlineStr"><is><t xml:space="preserve">${esc(v ?? '')}</t></is></c>`).join('')}</row>`)
    .join('')
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ),
    'xl/workbook.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="題庫" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    'xl/worksheets/sheet1.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`),
  }
  return zipSync(files)
}

/** 讀取 .xlsx 第一個工作表（支援共用字串與行內字串） */
export function fromXLSX(buf: Uint8Array, parseXml: (s: string) => Document = (s) => new DOMParser().parseFromString(s, 'application/xml')): string[][] {
  const z = unzipSync(buf)
  const shared: string[] = []
  if (z['xl/sharedStrings.xml']) {
    const d = parseXml(strFromU8(z['xl/sharedStrings.xml']))
    for (const si of Array.from(d.getElementsByTagName('si'))) shared.push(Array.from(si.getElementsByTagName('t')).map((t) => t.textContent ?? '').join(''))
  }
  const sheetName = Object.keys(z).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0]
  if (!sheetName) throw new Error('找不到工作表')
  const d = parseXml(strFromU8(z[sheetName]))
  const out: string[][] = []
  for (const r of Array.from(d.getElementsByTagName('row'))) {
    const row: string[] = []
    for (const c of Array.from(r.getElementsByTagName('c'))) {
      const ref = c.getAttribute('r') ?? ''
      const letters = ref.replace(/\d+/g, '')
      const idx = letters.split('').reduce((a, ch) => a * 26 + (ch.charCodeAt(0) - 64), 0) - 1
      const t = c.getAttribute('t')
      let v = ''
      if (t === 's') v = shared[Number(c.getElementsByTagName('v')[0]?.textContent ?? 0)] ?? ''
      else if (t === 'inlineStr') v = Array.from(c.getElementsByTagName('t')).map((x) => x.textContent ?? '').join('')
      else v = c.getElementsByTagName('v')[0]?.textContent ?? ''
      row[idx >= 0 ? idx : row.length] = v
    }
    out.push(Array.from(row, (x) => x ?? ''))
  }
  return out.filter((r) => r.some((x) => x.trim()))
}

/** JSON 匯入：支援本 App 匯出格式、題目陣列，以及「小小訂正冒險」交換格式 */
export function parseJSON(text: string): Record<string, string>[] {
  const d = JSON.parse(text)
  const toRow = (q: Partial<Question>): Record<string, string> => ({
    年級: String(q.grade ?? ''),
    學期: q.semester ? String(q.semester) : '',
    科目: SUBJECT_NAME[q.subject as Subject] ?? String(q.subject ?? ''),
    單元: q.unit ?? '',
    難度: String(q.difficulty ?? 1),
    題型: q.questionType === 'truefalse' ? '是非' : q.questionType === 'choice2' ? '二選一' : '四選一',
    題目: q.question ?? '',
    選項A: q.options?.[0] ?? '',
    選項B: q.options?.[1] ?? '',
    選項C: q.options?.[2] ?? '',
    選項D: q.options?.[3] ?? '',
    正確答案: q.correctAnswer ?? '',
    解析: q.explanation ?? '',
    知識點: q.knowledgePoint ?? '',
  })
  if (Array.isArray(d)) return d.map(toRow)
  if (d?.source === 'little-correction-adventure' && Array.isArray(d.items)) {
    // 預留：小小訂正冒險 App 的錯題交換格式
    return d.items.map((it: { question: string; options?: string[]; answer: string; explanation?: string; subject?: string; grade?: number; knowledgePoint?: string; unit?: string }) =>
      toRow({
        question: it.question,
        options: it.options,
        correctAnswer: it.answer,
        explanation: it.explanation,
        subject: (SUBJECT_BY_NAME[it.subject ?? ''] ?? it.subject) as Subject,
        grade: it.grade,
        knowledgePoint: it.knowledgePoint,
        unit: it.unit,
        questionType: it.options?.length === 2 ? 'choice2' : it.options?.length ? 'choice4' : 'truefalse',
      }),
    )
  }
  if (Array.isArray(d?.questions)) return d.questions.map(toRow)
  throw new Error('無法辨識的 JSON 格式')
}
