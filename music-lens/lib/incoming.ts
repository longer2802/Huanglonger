// 解析從外部帶進來的歌曲：iPhone 捷徑（?title=&artist=）或 Android 分享（?text=&url=&title=）
// 注意：Shazam／Google 分享出來的文字格式沒有官方規格，這裡用常見寫法盡量解析，解析不出歌手時改用整串文字搜尋。
export interface Incoming {
  title: string
  artist?: string
  /** 無法拆出歌名歌手時，用整串文字搜尋 */
  free?: string
  /** Shazam 辨識當下唱的歌詞（捷徑有提供時） */
  snippet?: string
  from: 'shortcut' | 'share' | 'link'
  /** 從播放器按「重新跟曲」回來的 */
  resync?: boolean
  /** 捷徑的「標題／藝人／歌詞片段」被打成文字，而不是從變數選屬性 */
  badShortcut?: boolean
}

// 捷徑設定常見錯誤：在文字框直接打「名稱／標題」「藝人」「歌詞片段」，而不是點變數選屬性
const MARKERS = /(標題|名稱|藝人|歌詞片段)/g
function stripMarkers(s: string): { text: string; found: boolean } {
  let found = false
  const text = s.replace(MARKERS, () => {
    found = true
    return ' '
  })
  // 只合併同一行內的空白，保留換行（歌詞片段通常有好幾行）
  return { text: text.split(/\r?\n/).map((l) => l.replace(/[ \t\u3000]+/g, ' ').trim()).filter(Boolean).join('\n'), found }
}

const URL_RE = /https?:\/\/\S+/gi
const clean = (s: string) =>
  s
    .replace(/[「」『』《》“”"]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,，。:：\-–—]+|[\s.,，。:：\-–—!！]+$/g, '')
    .trim()

/** 從 Google 搜尋網址取出 q */
function fromGoogleUrl(u: string): string | null {
  try {
    const x = new URL(u)
    if (/(^|\.)google\./.test(x.hostname)) return x.searchParams.get('q')
  } catch {
    /* ignore */
  }
  return null
}

export function parseSharedText(raw: string): { title: string; artist?: string } | { free: string } | null {
  if (!raw) return null
  const urls = raw.match(URL_RE) ?? []
  for (const u of urls) {
    const q = fromGoogleUrl(u)
    if (q) return parseSharedText(q)
  }
  let s = raw.replace(URL_RE, ' ')
  // 去掉常見的分享前綴
  s = s
    .replace(/I used Shazam to discover/i, ' ')
    .replace(/(我|我在)?(使用|用)\s*Shazam\s*(發現|找到|探索)了?/i, ' ')
    .replace(/(在|透過|via)\s*Shazam\s*(上)?/gi, ' ')
    .replace(/Shazam/gi, ' ')
    .replace(/(歌詞|lyrics)$/i, ' ')
  s = clean(s)
  if (!s) return null
  let m = s.match(/^(.+)\s+by\s+(.+)$/i)
  if (m) return { title: clean(m[1]), artist: clean(m[2]) }
  m = raw.match(/[「《“"](.+?)[」》”"]/)
  if (m) {
    const title = clean(m[1])
    const rest = clean(s.replace(title, ' ').replace(/的\s*$/, ''))
    const artist = clean(rest.replace(/^(由|是)|的$/g, ''))
    return artist ? { title, artist } : { title }
  }
  m = s.match(/^(.+?)\s+的\s*(.+)$/) || s.match(/^(.+?)的(.+)$/)
  if (m && m[1].length <= 40) return { title: clean(m[2]), artist: clean(m[1]) }
  m = s.match(/^(.+?)\s+[-–—]\s+(.+)$/)
  if (m) return { title: clean(m[1]), artist: clean(m[2]) }
  return { free: s }
}

export type ShortcutStatus = 'cancel' | 'error' | null

/** 捷徑被取消或失敗時（x-cancel / x-error） */
export function readShortcutStatus(search: string): ShortcutStatus {
  const f = new URLSearchParams(search).get('from')
  return f === 'shortcut-cancel' ? 'cancel' : f === 'shortcut-error' ? 'error' : null
}

export function readIncoming(search: string): Incoming | null {
  const p = new URLSearchParams(search)
  // 捷徑的輸出（x-callback-url 的 result），內容是「歌名 by 歌手」
  const result = p.get('result')
  if (result !== null) {
    // 第一行：歌名 by 歌手；第二行起：Shazam 的歌詞片段（選用）
    const [head0, ...rest] = result.split(/\r?\n/)
    const h = stripMarkers(head0)
    // 標記被移除後，「by」可能黏著前後文字（…Ver.) bysecret…）
    const head = h.found ? h.text.replace(/\s*\bby(?=\S)/i, ' by ').replace(/([^A-Za-z\s])by\s/i, '$1 by ') : head0
    let r = parseSharedText(head)
    if (!r) return null
    let bad = h.found
    // 變數本身輸出的是歌名：若「歌手」跟歌名一樣，代表捷徑沒選到藝人屬性 → 只用歌名搜尋
    if (!('free' in r) && r.artist && r.artist.toLowerCase() === r.title.toLowerCase()) {
      r = { title: r.title }
      bad = true
    }
    const s = stripMarkers(rest.join('\n'))
    let snippet = s.text
    if (s.found) bad = true
    // 片段其實只是歌名（變數沒選「歌詞片段」屬性）→ 不是歌詞，丟掉
    const t = 'free' in r ? r.free : r.title
    if (snippet && snippet.replace(/\s/g, '').toLowerCase() === t.replace(/\s/g, '').toLowerCase()) snippet = ''
    const base: Incoming = 'free' in r ? { title: r.free, free: r.free, from: 'shortcut' } : { ...r, from: 'shortcut' }
    if (bad) base.badShortcut = true
    return snippet ? { ...base, snippet } : base
  }
  const from = (p.get('from') as Incoming['from']) || (p.has('text') || p.has('url') ? 'share' : 'link')
  const title = (p.get('title') ?? '').trim()
  const artist = (p.get('artist') ?? '').trim()
  if (title && artist) return { title, artist, from: from === 'share' ? 'link' : from }
  const text = [p.get('text'), p.get('url'), title].filter(Boolean).join(' ')
  const r = parseSharedText(text)
  if (!r) return null
  if ('free' in r) return { title: r.free, free: r.free, from }
  return { ...r, from }
}

// 捷徑測試用：記錄最後一次收到的原始內容，顯示在「設定」頁
export const DEBUG_KEY = 'music-lens:last-shortcut'
export interface ShortcutDebug {
  at: string
  raw: string | null
  snippet: string | null
  matchedLine?: string | null
}
export function saveShortcutDebug(patch: Partial<ShortcutDebug>) {
  try {
    const prev = JSON.parse(localStorage.getItem(DEBUG_KEY) || 'null') as ShortcutDebug | null
    localStorage.setItem(DEBUG_KEY, JSON.stringify({ ...(prev ?? { at: '', raw: null, snippet: null }), ...patch }))
  } catch {
    /* ignore */
  }
}
export function loadShortcutDebug(): ShortcutDebug | null {
  try {
    return JSON.parse(localStorage.getItem(DEBUG_KEY) || 'null') as ShortcutDebug | null
  } catch {
    return null
  }
}
