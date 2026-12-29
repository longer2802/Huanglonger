/**
 * 資料來源連線檢查（僅限固定的官方網址，不是任意網址代理）。
 * 用來確認 Vercel 伺服器能否連到高公局 tisvcloud 等官方資料。
 */
const TARGETS = [
  'https://tisvcloud.freeway.gov.tw/history/motc20/',
  'https://tisvcloud.freeway.gov.tw/history/motc20/LiveTraffic.xml',
  'https://tisvcloud.freeway.gov.tw/history/motc20/Section.xml',
  'https://tisvcloud.freeway.gov.tw/history/motc20/CCTV.xml',
  'https://tisvcloud.freeway.gov.tw/history/TDCS/M05A/',
  'https://1968.freeway.gov.tw/',
  'https://download.geofabrik.de/asia/taiwan.html',
] as const

import { connection } from 'next/server'

export async function GET() {
  await connection() // 每次請求都重新檢查，不快取
  const out = await Promise.all(
    TARGETS.map(async (url) => {
      const t0 = Date.now()
      try {
        const r = await fetch(url, { headers: { 'User-Agent': 'HighwayRadar/0.1 (data-source check)' }, signal: AbortSignal.timeout(20000), cache: 'no-store' })
        const buf = new Uint8Array(await r.arrayBuffer())
        const head = new TextDecoder().decode(buf.slice(0, 600))
        return { url, status: r.status, bytes: buf.length, ms: Date.now() - t0, type: r.headers.get('content-type'), lastModified: r.headers.get('last-modified'), head }
      } catch (e) {
        return { url, error: String((e as Error).cause ?? e), ms: Date.now() - t0 }
      }
    }),
  )
  return Response.json({ region: process.env.VERCEL_REGION ?? null, at: new Date().toISOString(), out })
}
