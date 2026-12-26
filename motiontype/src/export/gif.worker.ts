/// <reference lib="webworker" />
import { GIFEncoder, applyPalette, quantize } from 'gifenc'

// GIF 編碼在背景執行緒進行，畫面不會卡住
let enc: ReturnType<typeof GIFEncoder> | null = null
let opts = { width: 0, height: 0, delay: 66, transparent: false, colors: 256, loop: true }

self.onmessage = (e: MessageEvent) => {
  const m = e.data
  try {
    if (m.type === 'start') {
      opts = m.opts
      enc = GIFEncoder()
    } else if (m.type === 'frame' && enc) {
      const rgba = new Uint8ClampedArray(m.buffer)
      const format = opts.transparent ? 'rgba4444' : 'rgb565'
      const palette = quantize(rgba, opts.colors, { format, oneBitAlpha: opts.transparent ? 128 : false, clearAlpha: opts.transparent, clearAlphaThreshold: 128 })
      const index = applyPalette(rgba, palette, format)
      let transparentIndex = -1
      if (opts.transparent) transparentIndex = palette.findIndex((c) => c.length > 3 && c[3] === 0)
      enc.writeFrame(index, opts.width, opts.height, {
        palette,
        delay: opts.delay,
        repeat: opts.loop ? 0 : -1,
        transparent: transparentIndex >= 0,
        transparentIndex: Math.max(0, transparentIndex),
        dispose: opts.transparent ? 2 : -1,
      })
      ;(self as unknown as Worker).postMessage({ type: 'ack', i: m.i })
    } else if (m.type === 'finish' && enc) {
      enc.finish()
      const bytes = enc.bytes()
      ;(self as unknown as Worker).postMessage({ type: 'done', bytes }, [bytes.buffer])
      enc = null
    }
  } catch (err) {
    ;(self as unknown as Worker).postMessage({ type: 'error', message: String((err as Error)?.message ?? err) })
  }
}
