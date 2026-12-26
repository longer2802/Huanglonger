import { Zip, ZipPassThrough } from 'fflate'
import type { Project } from '../engine/types'
import { Cancelled, canvasToBlob, frameCount, frameTime, makeRenderer, tick, type FrameSpec } from './frames'

export interface Progress {
  (done: number, total: number): void
}

/**
 * PNG 序列（frame_0001.png…）打包成 ZIP。
 * 每格立刻壓成 PNG 再放進 ZIP（PNG 已壓縮，ZIP 只封裝不再壓縮），記憶體不會堆積原始畫格。
 */
export async function exportPNGZip(p: Project, spec: FrameSpec & { fps: number; durationMs: number }, onProgress: Progress, signal: AbortSignal): Promise<Blob> {
  const r = await makeRenderer(p, spec)
  const total = frameCount(spec.durationMs, spec.fps)
  const parts: Uint8Array[] = []
  let failed: Error | null = null
  const zip = new Zip((err, chunk) => {
    if (err) failed = err
    else parts.push(chunk)
  })
  for (let i = 0; i < total; i++) {
    if (signal.aborted) throw new Cancelled()
    r.render(frameTime(p, i, spec.fps))
    const png = new Uint8Array(await (await canvasToBlob(r.canvas)).arrayBuffer())
    const f = new ZipPassThrough(`frame_${String(i + 1).padStart(4, '0')}.png`)
    zip.add(f)
    f.push(png, true)
    onProgress(i + 1, total)
    if (i % 3 === 0) await tick()
  }
  const info = `字動聲 MotionType PNG 序列\n格數：${total}\n每秒格數：${spec.fps}\n尺寸：${r.width}×${r.height}\n${spec.transparent || spec.textOnly ? '背景：透明\n' : ''}`
  const readme = new ZipPassThrough('README.txt')
  zip.add(readme)
  readme.push(new TextEncoder().encode(info), true)
  zip.end()
  if (failed) throw failed
  return new Blob(parts as BlobPart[], { type: 'application/zip' })
}
