import { unzipSync } from 'fflate'
import { newProject } from '../src/templates'
import { exportPNG, hasAlpha } from '../src/export/png'
import { countGifFrames, exportGIF } from '../src/export/gif'
import { exportPNGZip } from '../src/export/zip'
import { exportVideo, probeVideo } from '../src/export/video'
import { detectCaps } from '../src/export/capabilities'
import { Cancelled } from '../src/export/frames'

const out: Record<string, unknown> = {}
;(window as any).result = out
const log = (k: string, v: unknown) => { out[k] = v; document.getElementById('o')!.textContent = JSON.stringify(out, null, 1) }
;(async () => {
  const p = newProject({ templateId: 'rainbow-bounce', text: '今晚吃火鍋！' })
  const sig = () => new AbortController().signal
  log('caps', await detectCaps())
  const t0 = performance.now()
  const png = await exportPNG(p, 2000, { res: 1080, transparent: true })
  log('pngTransparent', { size: png.size, alpha: await hasAlpha(png), ms: Math.round(performance.now() - t0) })
  const png2 = await exportPNG(p, 2000, { res: 1080 })
  log('pngOpaque', { size: png2.size, alpha: await hasAlpha(png2) })
  const gif = await exportGIF(p, { res: 360, fps: 15, durationMs: 3000, colors: 128, loop: true, transparent: false }, () => {}, sig())
  log('gif', { size: gif.size, frames: countGifFrames(new Uint8Array(await gif.arrayBuffer())) })
  const gifT = await exportGIF(p, { res: 240, fps: 10, durationMs: 1000, colors: 64, loop: true, textOnly: true }, () => {}, sig())
  log('gifTransparent', { size: gifT.size, frames: countGifFrames(new Uint8Array(await gifT.arrayBuffer())) })
  const zip = await exportPNGZip(p, { res: 480, fps: 30, durationMs: 3000, transparent: true }, () => {}, sig())
  const files = Object.keys(unzipSync(new Uint8Array(await zip.arrayBuffer())))
  log('zip', { size: zip.size, pngs: files.filter((f) => f.endsWith('.png')).length, first: files[0], last: files.filter((f) => f.endsWith('.png')).pop() })
  try {
    const t1 = performance.now()
    const mp4 = await exportVideo(p, { res: 720, fps: 30, durationMs: 3000, container: 'mp4' }, () => {}, sig())
    log('mp4', { size: mp4.blob.size, codec: mp4.codec, via: mp4.via, ms: Math.round(performance.now() - t1), probe: await probeVideo(mp4.blob) })
  } catch (e) { log('mp4', String(e)) }
  try {
    const wb = await exportVideo(p, { res: 480, fps: 30, durationMs: 2000, container: 'webm', alpha: true, transparent: true }, () => {}, sig())
    log('webmAlpha', { size: wb.blob.size, codec: wb.codec, alphaVerified: wb.alphaVerified, probe: await probeVideo(wb.blob) })
  } catch (e) { log('webmAlpha', String(e)) }
  const ac = new AbortController()
  try {
    await exportVideo(p, { res: 480, fps: 30, durationMs: 10000, container: 'webm' }, (d) => { if (d === 20) ac.abort() }, ac.signal)
    log('cancel', 'not cancelled')
  } catch (e) { log('cancel', e instanceof Cancelled ? 'cancelled ok' : String(e)) }
  log('done', true)
})().catch((e) => log('fatal', String(e?.stack || e)))
