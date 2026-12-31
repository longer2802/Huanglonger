import 'server-only'
import { UA, memo } from './fetchx'
import { tdxConfigured, tdxHighwayNews } from './tdx'
import { fromFreewayClosures, fromFreewayNews, fromHighwayNews, mergeNews, parseRss, type NewsItem, type RssItem } from '@/lib/news'

/** 高公局官方 RSS（固定網址）：1＝最新消息（含連假交通疏導新聞稿）、3＝道路施工封閉 */
const RSS = { news: 'https://www.freeway.gov.tw/Rss/freewayrss1.xml', closures: 'https://www.freeway.gov.tw/Rss/freewayrss3.xml' } as const

const raw = memo<RssItem[]>(10 * 60_000)
/** 原始 RSS（最新消息與交通管制共用，10 分鐘內只下載一次） */
export function rss(kind: keyof typeof RSS): Promise<RssItem[]> {
  return raw(kind, () => download(RSS[kind]))
}
async function download(u: (typeof RSS)[keyof typeof RSS]) {
  const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000), cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  // 最新消息 RSS 有好幾 MB；最新的消息在最前面，只解析前 400 則
  return parseRss(await r.text(), 400)
}

export interface NewsResult {
  items: NewsItem[]
  sources: { name: string; ok: boolean; error?: string }[]
  fetchedAt: number
}

const cache = memo<NewsResult>(10 * 60_000)
export function latestNews(): Promise<NewsResult> {
  return cache('news', async () => {
    const now = Date.now()
    const tasks: [string, Promise<NewsItem[]>][] = [
      ['高公局最新消息', rss('news').then((x) => fromFreewayNews(x, now))],
      ['高公局施工封閉', rss('closures').then((x) => fromFreewayClosures(x, now))],
      ['公路局消息（TDX）', tdxConfigured() ? tdxHighwayNews().then((x) => fromHighwayNews(x, now)) : Promise.reject(new Error('尚未設定 TDX 金鑰'))],
    ]
    const res = await Promise.allSettled(tasks.map((t) => t[1]))
    const sources = res.map((r, i) => ({ name: tasks[i][0], ok: r.status === 'fulfilled', error: r.status === 'rejected' ? String((r.reason as Error)?.message ?? r.reason).slice(0, 80) : undefined }))
    if (!sources.some((s) => s.ok)) throw new Error(sources.map((s) => `${s.name}：${s.error}`).join('；'))
    return { items: mergeNews(res.map((r) => (r.status === 'fulfilled' ? r.value : []))), sources, fetchedAt: now }
  })
}
