// 程式直接比對：選擇、是非、已確認標準答案。數學允許等值答案。
const FW = /[\uFF01-\uFF5E]/g
export function normalize(s) {
  if (s == null) return ''
  return String(s)
    .replace(FW, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[（）]/g, m => (m === '（' ? '(' : ')'))
    .replace(/[。．，、；：！？「」『』"'`]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase()
}

const TRUE = ['o', '○', '〇', '對', '是', 'true', 't', 'yes', 'v', '✓', '✔']
const FALSE = ['x', '×', '✗', '✘', '錯', '否', 'false', 'f', 'no']
export function truthValue(s) {
  const n = normalize(s)
  if (TRUE.includes(n)) return true
  if (FALSE.includes(n)) return false
  return null
}

// 選擇題：取出選項代號，例如 "(B)"、"B"、"２"、"乙"
const CN_OPT = { 甲: 'a', 乙: 'b', 丙: 'c', 丁: 'd', 戊: 'e' }
const NUM_OPT = { '1': 'a', '2': 'b', '3': 'c', '4': 'd', '5': 'e', '①': 'a', '②': 'b', '③': 'c', '④': 'd', '⑤': 'e' }
export function choiceKey(s) {
  const n = normalize(s).replace(/[()]/g, '')
  if (/^[a-e]$/.test(n)) return n
  if (CN_OPT[n]) return CN_OPT[n]
  if (NUM_OPT[n]) return NUM_OPT[n]
  return null
}

// 數值解析：整數、小數、分數 3/4、帶分數 1又1/2 或 1 1/2、千分位
export function parseNumber(raw) {
  if (raw == null) return null
  let s = String(raw).replace(FW, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).trim()
  s = s.replace(/,/g, '').replace(/\s+/g, ' ')
  s = s.replace(/(元|公分|公尺|公里|公斤|公克|毫升|公升|分鐘|分|秒|小時|時|個|人|本|張|cm|m|km|kg|g|ml|l)$/i, '').trim()
  let m
  if ((m = s.match(/^(-?\d+)(?:又| )(\d+)\/(\d+)$/))) {
    const w = +m[1], f = +m[2] / +m[3]
    return +m[3] === 0 ? null : (w < 0 ? w - f : w + f)
  }
  if ((m = s.match(/^(-?\d+)分之(\d+)$/))) return +m[1] === 0 ? null : +m[2] / +m[1]
  if ((m = s.match(/^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/))) return +m[2] === 0 ? null : +m[1] / +m[2]
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return +s
  return null
}

export const unitOf = s => (String(s ?? '').match(/(元|公分|公尺|公里|公斤|公克|毫升|公升|分鐘|秒|小時|cm|km|kg|ml)\s*$/i)?.[1] ?? null)

/**
 * 回傳 { verdict: 'correct'|'wrong'|'unknown', reason }
 * unknown 代表程式無法確定，交由家長批改；不可直接判錯。
 */
export function grade(question, answer) {
  const expected = question.verified_answer ?? question.teacher_answer
  if (answer == null || normalize(answer) === '') return { verdict: 'unknown', reason: 'empty' }
  if (!expected || normalize(expected) === '') return { verdict: 'unknown', reason: 'no_answer_key' }
  const type = question.question_type
  if (type === 'true_false') {
    const a = truthValue(answer), e = truthValue(expected)
    if (a == null || e == null) return { verdict: 'unknown', reason: 'unparsed' }
    return { verdict: a === e ? 'correct' : 'wrong' }
  }
  if (type === 'choice') {
    const a = choiceKey(answer), e = choiceKey(expected)
    if (a && e) return { verdict: a === e ? 'correct' : 'wrong' }
  }
  if (normalize(answer) === normalize(expected)) return { verdict: 'correct' }
  const an = parseNumber(answer), en = parseNumber(expected)
  if (an != null && en != null) {
    const ua = unitOf(answer), ue = unitOf(expected)
    if (ua && ue && ua !== ue) return { verdict: 'wrong', reason: 'unit' }
    return { verdict: Math.abs(an - en) < 1e-9 * Math.max(1, Math.abs(en)) ? 'correct' : 'wrong' }
  }
  // 簡答、造句等開放式題目：程式無法判斷
  if (['short', 'other', 'chinese'].includes(type) && normalize(expected).length > 6) return { verdict: 'unknown', reason: 'open' }
  if (type === 'choice' || type === 'fill' || type === 'english' || type === 'math') return { verdict: 'wrong' }
  return { verdict: 'unknown', reason: 'open' }
}
