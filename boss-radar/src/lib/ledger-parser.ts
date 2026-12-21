// 一句話智慧記帳 2.0：把一整段口述拆成多筆交易並自動分類（純規則式，不呼叫任何 AI API）
import {
  EXPENSE_RULES, INCOME_SUB_BY_METHOD, INCOME_WORDS, LOSS_RULES, METHODS, METHOD_RULES, MONTHLY_WORDS,
  NONOP_RULES, PAID_WORDS, PURCHASE_RULES, TOTAL_WORDS, UNPAID_WORDS, catOf, subLabel,
  type Cat, type Method,
} from './categories'
import { addDays, ymd } from './date'
import { DIGIT, chineseToNumber, normalizeText } from './num'

export interface Vendor {
  id: string
  name: string
  aliases: string[]
  /** 常用交易分類（細類） */
  sub: string
  method?: Method
  /** 現結或月結 */
  terms: 'cash' | 'monthly'
  createdAt: number
}

/** 使用者教過系統的分類（非廠商） */
export interface MemoryRule {
  keyword: string
  sub: string
}

export interface DraftTxn {
  key: string
  date: string
  cat: Cat | null
  sub: string | null
  name: string
  vendor?: string
  amount: number | null
  method?: Method
  /** 收入＝已入帳；支出＝已付款 */
  paid: boolean
  /** 待確認原因；有任何一項就不能儲存 */
  pending: string[]
  note?: string
  /** 使用者修改分類時勾選「記住」 */
  remember?: boolean
  /** 支出／損耗：true＝已含在成本模型，false＝額外費用；未設定時依基本設定 */
  inModel?: boolean
}

export interface ParseContext {
  today?: Date
  vendors?: Vendor[]
  rules?: MemoryRule[]
}

export interface ParseOutput {
  items: DraftTxn[]
  notes: string[]
}

// ---------- 前處理 ----------
const PUNCT = /[，,。；;、！!？?\n\r]+/
const CN_NUM_CHARS = '零〇一二兩三四五六七八九十百千萬壹貳參肆伍陸柒捌玖拾佰仟'
const NUM_TOKEN = new RegExp(`(?:[0-9.]|[${CN_NUM_CHARS}]|(?<=[0-9])[kK])+`, 'g')
/** 數字後面接這些字代表數量／日期，不是金額 */
const QTY_AFTER = /^\s*(?:箱|斤|台斤|公斤|克|包|顆|粒|個|份|盒|袋|瓶|罐|打|件|片|條|杯|碗|人|位|小時|次|趟|籃|桶|支|張|台|天|%|％|號|月(?!結)|日|點|分|歲|樓|成|折|筆|家|種|樣|隻|盤|捆|公升|升|毫升|cc|CC|kg|KG|g)/
const CJK = /[\u3400-\u9fff]/
/** 含數字的店名／品名，先保護起來 */
const PROTECT: RegExp[] = [/7-?11|7-ELEVEN|SEVEN-?ELEVEN/gi, /85度C/gi, /50嵐/g, /3M/g, /第[0-9一二三四五六七八九十]+/g]

const DATE_MARK = '\uE001'
const MULTI_MARK = '\uE002'
const PROT_BASE = 0xe100

const FILLER_HEAD =
  /^(?:另外|還有|然後|再來|接著|以及|加上|再|和|跟|及|與|而且|其他|那個|就是|嗯+|呃+|啊|喔|欸|有|是|共|大概|大約|約|今天的?|今日的?)+/
const FILLER_ANY = /花了|總共|大概|大約|的錢|塊錢|塊|元|錢|左右/g
const FILLER_TAIL = /(?:的|是|為|共|有|了|約|大概)+$/

const CORRECTION = /不對|更正|修正|改成|改為|應該是|講錯了?|說錯了?|錯了|不是啦|喔不/

interface Seg {
  label: string
  amount: number | null
  trailing: string
}

interface Work extends DraftTxn {
  total?: boolean
  totalWord?: string
}

let keySeq = 0
const newKey = () => `d${Date.now().toString(36)}${(keySeq++).toString(36)}`

function toDateStr(today: Date, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  let y = today.getFullYear()
  if (m > today.getMonth() + 1) y -= 1
  const dt = new Date(y, m - 1, d)
  if (dt.getMonth() !== m - 1) return null
  return ymd(dt)
}

function smallNum(s: string): number {
  return /^\d+$/.test(s) ? Number(s) : chineseToNumber(s) ?? 0
}

/** 日期、倍數、受保護字詞換成標記 */
function preprocess(input: string, today: Date) {
  let t = normalizeText(input)
  const protectedWords: string[] = []
  for (const re of PROTECT) {
    t = t.replace(re, (m) => {
      protectedWords.push(m)
      return String.fromCharCode(PROT_BASE + protectedWords.length - 1)
    })
  }
  const dates: string[] = []
  const mark = (date: string | null, raw: string) => {
    if (!date) return raw
    dates.push(date)
    return DATE_MARK + String.fromCharCode(0xe300 + dates.length - 1)
  }
  const todayStr = ymd(today)
  t = t.replace(/(\d{1,2})\s*[/月]\s*(\d{1,2})\s*[日號号]?/g, (raw, m, d) => mark(toDateStr(today, +m, +d), raw))
  t = t.replace(/(\d{1,2}|[一二三四五六七八九十]{1,3})\s*[號号](?!碼)/g, (raw, d) => {
    const day = smallNum(d)
    if (day < 1 || day > 31) return raw
    let m = today.getMonth() + 1
    if (day > today.getDate()) m -= 1
    const dt = new Date(today.getFullYear(), m - 1, day)
    return mark(dt.getDate() === day ? ymd(dt) : null, raw)
  })
  t = t.replace(/大前天|前天|昨天|昨日|今天|今日/g, (w) =>
    mark(w === '大前天' ? addDays(todayStr, -3) : w === '前天' ? addDays(todayStr, -2) : w.startsWith('昨') ? addDays(todayStr, -1) : todayStr, w),
  )
  t = t.replace(/([0-9一二兩三四五六七八九十]+)\s*(?:筆|次|份|趟|天|個)\s*各/g, (raw, n) => {
    const c = smallNum(n)
    return c >= 2 && c <= 50 ? `${MULTI_MARK}${String.fromCharCode(0xe400 + c)}各` : raw
  })
  const restore = (s: string) =>
    s.replace(/[\ue100-\ue1ff]/g, (c) => protectedWords[c.charCodeAt(0) - PROT_BASE] ?? '')
  return { t, dates, restore }
}

/** 找出真正的金額 token */
function amountTokens(t: string) {
  const out: { start: number; end: number; value: number }[] = []
  for (const m of t.matchAll(NUM_TOKEN)) {
    const raw = m[0].replace(/^\.+|\.+$/g, '')
    if (!raw) continue
    const start = m.index + m[0].indexOf(raw)
    const end = start + raw.length
    const next = t.slice(end)
    const prev = t[start - 1] ?? ''
    if (/^[十百千萬拾佰仟]+$/.test(raw)) continue // 千層、百香果
    if (raw.length === 1 && raw in DIGIT && CJK.test(next[0] ?? '')) continue // 五花肉、三明治、一共
    if (QTY_AFTER.test(next)) continue // 10 箱、3 斤
    if (prev === '第') continue
    const value = chineseToNumber(raw)
    if (value === null || !Number.isFinite(value)) continue
    out.push({ start, end, value })
  }
  return out
}

function splitSegments(t: string): { segs: Seg[]; leftovers: string[] } {
  const toks = amountTokens(t)
  const segs: Seg[] = []
  const leftovers: string[] = []
  let cursor = 0
  for (const tok of toks) {
    const between = t.slice(cursor, tok.start)
    const pieces = between.split(PUNCT)
    if (segs.length && pieces.length > 1) {
      segs[segs.length - 1].trailing += pieces.shift() ?? ''
    }
    // 取最後一個有內容的片段當標籤，其餘片段若有意義就保留為待確認
    let label = pieces.pop() ?? ''
    const rest = pieces.filter((p) => p.trim())
    if (!stripFillers(label).replace(/[\ue001\ue002][\s\S]/g, '').trim() && rest.length) {
      label = rest.pop() + label
    }
    // 中間片段的日期標記要帶進下一筆
    const dateMarks = rest.join('').match(/\ue001[\s\S]/g)?.join('') ?? ''
    for (const r of rest) {
      const clean = stripFillers(r.replace(/[\ue001\ue002][\s\S]/g, '')).trim()
      if (clean.length >= 2) leftovers.push(r)
    }
    segs.push({ label: dateMarks + label, amount: tok.value, trailing: '' })
    cursor = tok.end
  }
  const tail = t.slice(cursor).split(PUNCT)
  if (segs.length) segs[segs.length - 1].trailing += tail.shift() ?? ''
  for (const r of tail) {
    const clean = stripFillers(r.replace(/[\ue001\ue002][\s\S]/g, '')).trim()
    if (clean.length >= 2) leftovers.push(r)
  }
  return { segs, leftovers }
}

function stripFillers(s: string): string {
  let x = s.trim().replace(FILLER_ANY, '')
  let prev = ''
  while (prev !== x) {
    prev = x
    x = x.trim().replace(FILLER_HEAD, '').replace(FILLER_TAIL, '').trim()
  }
  return x
}

function detectMethod(s: string): Method | undefined {
  const u = s.toUpperCase().replace(/\s+/g, '')
  for (const [re, m] of METHOD_RULES) if (re.test(u)) return m
  return undefined
}

function removeMethodWords(s: string): string {
  return s
    .replace(/LINE\s*PAY|賴\s*PAY|LINE支付|LINE付|賴配/gi, '')
    .replace(/(?:用|以)?(?:信用卡|刷卡)/g, '')
    .replace(/(?:用)?(?:轉帳|匯款)/g, '')
    .replace(/付現|收現|現金/g, '')
    .replace(/街口|悠遊付|全支付|一卡通|APPLE\s*PAY|行動支付|電子支付/gi, '')
    .replace(/uber\s*eats|uber|foodpanda|food\s*panda|熊貓|外送平台|外送|lalamove/gi, '')
    .replace(/^LINE$/i, '')
}

function removePaidWords(s: string): string {
  return s.replace(new RegExp(UNPAID_WORDS.source, 'g'), '').replace(new RegExp(PAID_WORDS.source, 'g'), '')
}

const VENDOR_LIKE = /廠商|商行|行$|公司|批發|超市|市場|農場|牧場|食品|企業|工廠|供應商|量販|商店|蛋行|菜行|肉商|肉舖|肉攤/

interface Classified {
  cat: Cat | null
  sub: string | null
  name: string
  vendor?: string
  method?: Method
  paid?: boolean
  monthly?: boolean
}

export function classify(rawLabel: string, ctx: ParseContext = {}): Classified {
  const method = detectMethod(rawLabel)
  const paid = UNPAID_WORDS.test(rawLabel) ? false : PAID_WORDS.test(rawLabel) ? true : undefined
  const monthly = MONTHLY_WORDS.test(rawLabel)
  const core = stripFillers(removePaidWords(removeMethodWords(rawLabel)).replace(/\s+/g, ' ')).replace(/^買了?/, '').trim()
  const base = { method, paid, monthly }

  // a. 使用者記住的分類
  const rules = [...(ctx.rules ?? [])].sort((a, b) => b.keyword.length - a.keyword.length)
  for (const r of rules) {
    if (r.keyword && core.includes(r.keyword) && catOf(r.sub)) {
      const cat = catOf(r.sub)!
      return { ...base, cat, sub: r.sub, name: core || subLabel(r.sub), vendor: cat === 'purchase' ? core || undefined : undefined }
    }
  }
  // b. 廠商字典（名稱與別名）
  const vnames = (ctx.vendors ?? [])
    .flatMap((v) => [v.name, ...v.aliases].filter(Boolean).map((n) => ({ n, v })))
    .sort((a, b) => b.n.length - a.n.length)
  for (const { n, v } of vnames) {
    if (core.includes(n) && catOf(v.sub)) {
      return {
        cat: catOf(v.sub),
        sub: v.sub,
        name: core,
        vendor: v.name,
        method: method ?? v.method,
        paid: paid ?? (v.terms === 'monthly' || monthly ? false : undefined),
        monthly: monthly || v.terms === 'monthly',
      }
    }
  }
  // c. 損耗（優先於進貨，避免「報廢蛋餅皮」被當成進貨）
  for (const [re, sub] of LOSS_RULES) {
    const m = core.match(re)
    if (m) {
      const item = stripFillers(core.replace(re, '').replace(/^把|掉$/g, ''))
      return { ...base, cat: 'loss', sub, name: item ? `${item}${m[0]}` : m[0] }
    }
  }
  // d. 非營業金流
  for (const [re, sub] of NONOP_RULES) {
    if (re.test(core)) return { ...base, cat: 'nonop', sub, name: core || subLabel(sub) }
  }
  // e. 營業收入（有收入字眼，或只講付款方式）
  const incomeCore = stripFillers(core.replace(new RegExp(INCOME_WORDS.source, 'g'), '').replace(/平台|今日|今天/g, ''))
  if (INCOME_WORDS.test(core) || (!core.replace(/平台/g, '').trim() && method)) {
    const sub = method ? INCOME_SUB_BY_METHOD[method] : 'sales'
    const name = incomeCore || (method ? (method === 'delivery' ? deliveryName(rawLabel) : METHODS[method]) : '營業收入')
    return { ...base, cat: 'income', sub, name, paid: paid ?? (method === 'delivery' ? false : undefined) }
  }
  // f. 額外支出
  for (const [re, sub] of EXPENSE_RULES) {
    if (re.test(core)) return { ...base, cat: 'expense', sub, name: core || subLabel(sub) }
  }
  // g. 進貨
  for (const [re, sub] of PURCHASE_RULES) {
    if (re.test(core)) {
      const generic = /^(?:進貨|叫貨|補貨|貨款|批貨|進料|採購)$/.test(core)
      const vendor = VENDOR_LIKE.test(core) ? core : sub === 'otherSupplier' && core && !generic ? core : subLabel(sub)
      return { ...base, cat: 'purchase', sub, name: core || subLabel(sub), vendor, paid: paid ?? (monthly ? false : undefined) }
    }
  }
  // h. 無法判斷 → 待確認，不猜
  return { ...base, cat: null, sub: null, name: core }
}

function deliveryName(raw: string): string {
  if (/uber/i.test(raw)) return 'Uber Eats'
  if (/foodpanda|熊貓|panda/i.test(raw)) return 'foodpanda'
  return '外送平台'
}

/** 解析一整段口述，回傳多筆交易草稿 */
export function parseLedger(input: string, ctx: ParseContext = {}): ParseOutput {
  const today = ctx.today ?? new Date()
  const notes: string[] = []
  const { t, dates, restore } = preprocess(input, today)
  const { segs, leftovers } = splitSegments(t)
  const items: Work[] = []
  let currentDate = ymd(today)
  let awaiting: Work | null = null

  const takeDate = (s: string) =>
    s.replace(/\ue001([\s\S])/g, (_, c: string) => {
      currentDate = dates[c.charCodeAt(0) - 0xe300] ?? currentDate
      return ''
    })

  const make = (label: string, amount: number | null): Work => {
    const c = classify(restore(label), ctx)
    const pending: string[] = []
    if (!c.cat) pending.push('分類無法判斷')
    if (amount === null) pending.push('金額無法辨識')
    else if (amount <= 0) pending.push('金額為 0')
    return {
      key: newKey(),
      date: currentDate,
      cat: c.cat,
      sub: c.sub,
      name: c.name || (c.cat ? subLabel(c.sub) : restore(stripFillers(label)) || '未命名'),
      vendor: c.cat === 'purchase' ? c.vendor : undefined,
      amount,
      method: c.method,
      paid: c.paid ?? true,
      pending,
    }
  }

  for (const seg of segs) {
    let label = takeDate(seg.label)
    const trailing = takeDate(seg.trailing)
    // 前一筆的付款狀態寫在這一筆開頭（沒有標點的連續口述）
    const prev = items[items.length - 1]
    const lead = label.match(new RegExp(`^\\s*(?:${UNPAID_WORDS.source}|${PAID_WORDS.source})`))
    if (prev && lead) {
      applyModifiers(prev, lead[0])
      label = label.slice(lead[0].length)
    } else if (prev && (prev.cat === 'purchase' || prev.cat === 'expense')) {
      const lm = label.match(/^\s*(?:付現金?|用?現金|刷卡|用信用卡|轉帳|匯款)/)
      if (lm && stripFillers(label.slice(lm[0].length)) && !INCOME_WORDS.test(label)) {
        applyModifiers(prev, lm[0])
        label = label.slice(lm[0].length)
      }
    }

    // 倍數：「兩筆各五百」「雞蛋跟蔬菜各三百」
    let count = 1
    label = label.replace(new RegExp(`${MULTI_MARK}([\\s\\S])各`), (_, c: string) => {
      count = c.charCodeAt(0) - 0xe400
      return ''
    })
    let names: string[] | null = null
    if (/各\s*$/.test(label)) {
      label = label.replace(/各\s*$/, '')
      const parts = label.split(/跟|和|、|及|與/).map((s) => s.trim()).filter(Boolean)
      if (parts.length > 1) names = parts
    }

    const plain = stripFillers(label)
    // 口述修正：「不對，是 1600」「雞蛋改成 1600」「雞蛋不是 1800 是 1600」
    if (awaiting && /^(?:而)?是?$/.test(plain.replace(CORRECTION, ''))) {
      notes.push(`已更正「${awaiting.name}」：${awaiting.amount} → ${seg.amount}`)
      awaiting.amount = seg.amount
      awaiting = null
      if (trailing) applyModifiers(items[items.length - 1], trailing)
      continue
    }
    awaiting = null
    if (CORRECTION.test(plain)) {
      const item = stripFillers(
        plain.replace(new RegExp(CORRECTION.source, 'g'), '').replace(/剛剛|剛才|前面|那筆|那個|的|是|為|成/g, ''),
      )
      const target = item
        ? [...items].reverse().find((x) => x.name.includes(item) || item.includes(x.name) || (x.vendor ?? '').includes(item))
        : items[items.length - 1]
      if (target) {
        notes.push(`已更正「${target.name}」：${target.amount} → ${seg.amount}`)
        target.amount = seg.amount
        if (trailing) applyModifiers(target, trailing)
        continue
      }
    }
    if (/不是\s*$/.test(label)) {
      const w = make(label.replace(/不是\s*$/, ''), seg.amount)
      items.push(w)
      awaiting = w
      continue
    }
    // 總額與「其中」
    if (/^其中/.test(plain)) {
      const p = items[items.length - 1]
      if (p && !p.total) p.total = true
      label = label.replace(/其中/, '')
    }
    const totalMatch = label.match(TOTAL_WORDS)
    if (totalMatch) label = label.replace(new RegExp(TOTAL_WORDS.source, 'g'), '')

    const labels = names ?? [label]
    for (const l of labels) {
      for (let i = 0; i < count; i++) {
        const w = make(l, seg.amount)
        if (totalMatch) {
          w.total = true
          w.totalWord = totalMatch[0]
        }
        if (trailing) applyModifiers(w, trailing)
        items.push(w)
      }
    }
    if (count > 1 || names) notes.push(`「${restore(stripFillers(label)) || '同一項目'}」拆成 ${count * labels.length} 筆明細`)
  }

  for (const lo of leftovers) {
    const c = classify(restore(takeDate(lo)), ctx)
    if (!c.cat && !c.name) continue
    const w = make(lo, null)
    items.push(w)
  }

  return { items: resolveTotals(items, notes), notes }
}

function applyModifiers(w: DraftTxn, text: string) {
  const m = detectMethod(text)
  if (m && w.cat !== 'income') w.method = m
  if (UNPAID_WORDS.test(text)) w.paid = false
  else if (PAID_WORDS.test(text)) w.paid = true
}

/** 總額與細項同時出現時，避免重複加總 */
function resolveTotals(items: Work[], notes: string[]): DraftTxn[] {
  const totals = items.filter((x) => x.total)
  let out = items.filter((x) => !x.total)
  for (const T of totals) {
    const details = out.filter(
      (x) => x.date === T.date && x.amount !== null && (T.cat ? x.cat === T.cat : x.cat === 'purchase' || x.cat === 'expense'),
    )
    if (!details.length) {
      // 沒有明細：總額本身就是一筆交易
      const { total: _t, totalWord: _w, ...rest } = T
      out.push(rest)
      continue
    }
    const sum = details.reduce((s, x) => s + (x.amount ?? 0), 0)
    const label = T.cat ? `${T.name}${T.totalWord ?? '總額'}` : `總額`
    if (sum === T.amount) {
      notes.push(`${label} ${fmtN(T.amount)} 與明細相符，未重複計入`)
    } else if (T.amount !== null) {
      const diff = T.amount - sum
      notes.push(`${label} ${fmtN(T.amount)} 與明細合計 ${fmtN(sum)} 不符，差額 ${fmtN(Math.abs(diff))} 列為待確認`)
      out.push({
        ...T,
        total: undefined,
        totalWord: undefined,
        key: newKey(),
        name: diff > 0 ? '總額與明細的差額' : '明細超出總額',
        amount: Math.abs(diff),
        cat: diff > 0 ? T.cat : null,
        sub: diff > 0 ? T.sub : null,
        pending: ['總額與明細合計不符'],
      })
    }
  }
  out = out.map(({ total: _t, totalWord: _w, ...rest }) => rest as Work)
  return out
}

const fmtN = (n: number | null) => (n === null ? '—' : n.toLocaleString('zh-TW'))

// ---------- 分類加總 ----------
export interface DraftSummary {
  income: number
  purchase: number
  expense: number
  loss: number
  nonopIn: number
  nonopOut: number
  /** 支出合計＝進貨＋額外支出 */
  spend: number
  /** 收支結餘＝已入帳收入－已付款支出 */
  balance: number
  unpaid: number
  unreceived: number
  pending: number
}

export function summarizeDrafts(items: DraftTxn[]): DraftSummary {
  const s: DraftSummary = { income: 0, purchase: 0, expense: 0, loss: 0, nonopIn: 0, nonopOut: 0, spend: 0, balance: 0, unpaid: 0, unreceived: 0, pending: 0 }
  for (const x of items) {
    if (x.pending.length) s.pending++
    const a = x.amount ?? 0
    if (!x.cat || x.pending.length) continue
    if (x.cat === 'income') {
      s.income += a
      if (x.paid) s.balance += a
      else s.unreceived += a
    } else if (x.cat === 'purchase' || x.cat === 'expense') {
      s[x.cat] += a
      if (x.paid) s.balance -= a
      else s.unpaid += a
    } else if (x.cat === 'loss') s.loss += a
    else if (x.sub === 'ownerIn' || x.sub === 'loan') s.nonopIn += a
    else s.nonopOut += a
  }
  s.spend = s.purchase + s.expense
  return s
}
