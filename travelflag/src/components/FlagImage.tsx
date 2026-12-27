import { useMemo } from 'react'
import { flagSVG } from '../flags/render'
import type { FlagDesign } from '../flags/model'

/** 以 <img> 顯示我們自己產生的旗幟 SVG（不使用 innerHTML，也不顯示使用者上傳的 SVG） */
export default function FlagImage({ design, assets = {}, className, alt = '旗幟', pole = true }: { design: FlagDesign; assets?: Record<string, string>; className?: string; alt?: string; pole?: boolean }) {
  const src = useMemo(() => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(flagSVG(design, assets, { pole })), [design, assets, pole])
  return <img src={src} alt={alt} className={className} draggable={false} />
}
