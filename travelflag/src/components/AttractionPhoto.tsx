import { useEffect, useState } from 'react'
import { ImageOff, RefreshCw } from 'lucide-react'
import { commonsPhoto, fileFromThumb, nearbyCommonsFile, photoFileFor, type Photo } from '../services/photos'
import { filePathThumb } from '../services/attractions'
import type { Attraction } from '../lib/types'

/** 景點的照片網址（依序嘗試）：不需要呼叫 API 就能知道的先放 */
export function photoCandidates(a: Pick<Attraction, 'image' | 'thumbnail'>): { file?: string; urls: string[] } {
  const file = a.image ?? fileFromThumb(a.thumbnail)
  const urls: string[] = []
  if (a.thumbnail?.startsWith('https://upload.wikimedia.org/')) urls.push(a.thumbnail.replace(/\/330px-([^/]+)$/, '/960px-$1'))
  if (file) urls.push(filePathThumb(file, 960))
  if (a.thumbnail?.startsWith('https://upload.wikimedia.org/')) urls.push(a.thumbnail)
  return { file, urls: [...new Set(urls)] }
}

type State = { status: 'loading' } | { status: 'show'; urls: string[]; file?: string; nearby?: boolean } | { status: 'none' } | { status: 'error'; message: string }

/**
 * 景點主照片（Wikimedia Commons）：
 * - 已知檔名或縮圖時直接用 <img> 載入（不經過 API，避免 API 限流或跨網域問題導致沒有照片）
 * - 作者與授權資訊另外載入；載入失敗時仍提供檔案頁連結
 * - 「沒有照片」與「載入失敗」分開顯示，失敗時附原因與重試
 */
export default function AttractionPhoto({ a }: { a: Attraction }) {
  const [st, setSt] = useState<State>({ status: 'loading' })
  const [idx, setIdx] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [meta, setMeta] = useState<Photo | null | undefined>(undefined)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    setIdx(0)
    setLoaded(false)
    setMeta(undefined)
    const quick = photoCandidates(a)
    if (quick.urls.length) {
      setSt({ status: 'show', ...quick })
      return
    }
    setSt({ status: 'loading' })
    const ctl = new AbortController()
    void (async () => {
      try {
        const file = await photoFileFor(a, ctl.signal)
        if (file) return setSt({ status: 'show', file, urls: [filePathThumb(file, 960)] })
        const near = await nearbyCommonsFile(a.lat, a.lon, ctl.signal)
        setSt(near ? { status: 'show', file: near, nearby: true, urls: [filePathThumb(near, 960)] } : { status: 'none' })
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setSt({ status: 'error', message: (e as Error).message })
      }
    })()
    return () => ctl.abort()
  }, [a, retry])

  // 作者與授權（失敗不影響顯示照片）
  const file = st.status === 'show' ? st.file : undefined
  useEffect(() => {
    if (!file) return
    const ctl = new AbortController()
    commonsPhoto(file, ctl.signal)
      .then(setMeta)
      .catch((e: Error) => e.name !== 'AbortError' && setMeta(null))
    return () => ctl.abort()
  }, [file])

  if (st.status === 'loading') return <div className="mt-3 h-52 w-full animate-pulse rounded-2xl bg-black/[.06]" aria-label="正在載入景點照片" />
  if (st.status === 'none' || st.status === 'error' || (st.status === 'show' && idx >= st.urls.length))
    return (
      <div className="mt-3 flex min-h-28 w-full flex-col items-center justify-center gap-1 rounded-2xl bg-ocean/[.06] p-3 text-center text-sm text-muted" role="note">
        <span className="flex items-center gap-2">
          <ImageOff size={18} />
          {st.status === 'none' ? '維基共享資源目前沒有這個景點的照片' : '照片載入失敗'}
        </span>
        {st.status === 'error' && <span className="text-xs">原因：{st.message}</span>}
        {st.status === 'show' && <span className="text-xs">原因：圖片伺服器沒有回應（可能是網路或暫時限流）</span>}
        {st.status !== 'none' && (
          <button className="mt-1 flex items-center gap-1 text-xs font-semibold text-forest underline" onClick={() => (setIdx(0), setRetry((n) => n + 1))}>
            <RefreshCw size={12} /> 重試
          </button>
        )}
      </div>
    )
  const pageUrl = meta?.pageUrl ?? (st.file ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(st.file.replace(/ /g, '_'))}` : undefined)
  return (
    <figure className="mt-3">
      <div className="relative overflow-hidden rounded-2xl bg-black/[.06]" style={{ aspectRatio: '16 / 10' }}>
        {!loaded && <div className="absolute inset-0 animate-pulse bg-black/[.04]" />}
        <img
          key={st.urls[idx]}
          src={st.urls[idx]}
          alt={a.title}
          className={`h-full w-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          onLoad={() => setLoaded(true)}
          onError={() => (setLoaded(false), setIdx((i) => i + 1))}
          decoding="async"
        />
      </div>
      <figcaption className="mt-1 truncate text-[11px] text-muted">
        照片：
        {pageUrl ? (
          <a href={pageUrl} target="_blank" rel="noopener noreferrer" className="underline">
            {meta?.artist ?? (meta === null ? '作者與授權見檔案頁' : (st.file ?? 'Wikimedia Commons'))}
          </a>
        ) : (
          'Wikimedia Commons'
        )}
        {meta?.license && (
          <>
            {'・'}
            {meta.licenseUrl ? (
              <a href={meta.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">
                {meta.license}
              </a>
            ) : (
              meta.license
            )}
          </>
        )}
        ・Wikimedia Commons
        {st.nearby && <span className="ml-1 font-semibold text-sunset">（附近拍攝的照片，不一定是這個景點）</span>}
      </figcaption>
    </figure>
  )
}
