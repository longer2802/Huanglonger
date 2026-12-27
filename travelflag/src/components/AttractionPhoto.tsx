import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'
import { photoFor, type Photo } from '../services/photos'
import type { Attraction } from '../lib/types'

/** 景點主照片（Wikimedia Commons，附作者與授權）；沒有照片時清楚說明，不放假圖 */
export default function AttractionPhoto({ a }: { a: Attraction }) {
  const [photo, setPhoto] = useState<Photo | null | undefined>(undefined)
  const [broken, setBroken] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    setPhoto(undefined)
    setBroken(false)
    setLoaded(false)
    const ctl = new AbortController()
    photoFor(a, ctl.signal)
      .then(setPhoto)
      .catch((e: Error) => e.name !== 'AbortError' && setPhoto(null))
    return () => ctl.abort()
  }, [a])

  if (photo === undefined) return <div className="mt-3 h-52 w-full animate-pulse rounded-2xl bg-black/[.06]" aria-label="正在載入景點照片" />
  if (!photo || broken)
    return (
      <div className="mt-3 flex h-28 w-full items-center justify-center gap-2 rounded-2xl bg-ocean/[.06] text-sm text-muted" role="note">
        <ImageOff size={18} />
        {broken ? '照片暫時無法載入' : '維基共享資源目前沒有這個景點的照片'}
      </div>
    )
  return (
    <figure className="mt-3">
      <div className="relative overflow-hidden rounded-2xl bg-black/[.06]" style={{ aspectRatio: photo.width && photo.height ? `${Math.max(photo.width / photo.height, 1.2)}` : '16 / 10' }}>
        {!loaded && <div className="absolute inset-0 animate-pulse bg-black/[.04]" />}
        <img
          src={photo.src}
          alt={a.title}
          className={`h-full w-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          onLoad={() => setLoaded(true)}
          onError={() => setBroken(true)}
          decoding="async"
        />
      </div>
      <figcaption className="mt-1 truncate text-[11px] text-muted">
        照片：
        <a href={photo.pageUrl} target="_blank" rel="noopener noreferrer" className="underline">
          {photo.artist ?? photo.file}
        </a>
        {photo.license && (
          <>
            {'・'}
            {photo.licenseUrl ? (
              <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">
                {photo.license}
              </a>
            ) : (
              photo.license
            )}
          </>
        )}
        ・Wikimedia Commons
        {photo.nearby && <span className="ml-1 font-semibold text-sunset">（附近拍攝的照片，不一定是這個景點）</span>}
      </figcaption>
    </figure>
  )
}
