// Web Audio：解鎖、提示音、錄音片段無縫串接
let ctx: AudioContext | null = null

export function audioCtx(): AudioContext | null {
  if (ctx) return ctx
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!C) return null
  ctx = new C()
  return ctx
}

export type AudioState = 'unlocked' | 'locked' | 'blocked' | 'unsupported'

/** 必須在使用者點擊時呼叫：恢復 AudioContext、播放一段靜音、讓語音合成也解鎖 */
export async function unlockAudio(): Promise<AudioState> {
  if ((window as unknown as { __egcForceAudioBlocked?: boolean }).__egcForceAudioBlocked) return 'blocked'
  const c = audioCtx()
  if (!c) return 'unsupported'
  try {
    await c.resume()
    const b = c.createBuffer(1, 1, 22050)
    const s = c.createBufferSource()
    s.buffer = b; s.connect(c.destination); s.start(0)
  } catch { /* 下面判斷 */ }
  try {
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(' ')
      u.volume = 0
      speechSynthesis.speak(u)
    }
  } catch { /* 不支援 */ }
  return c.state === 'running' ? 'unlocked' : 'blocked'
}

export function audioState(): AudioState {
  if ((window as unknown as { __egcForceAudioBlocked?: boolean }).__egcForceAudioBlocked) return 'blocked'
  if (!ctx) return audioCtx() ? 'locked' : 'unsupported'
  return ctx.state === 'running' ? 'unlocked' : 'locked'
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 叮咚提示音（合成，不需要音檔） */
export async function chime(volume = 0.8) {
  const c = audioCtx()
  if (!c || c.state !== 'running') return
  const t0 = c.currentTime + 0.02
  const tone = (f: number, at: number, dur: number) => {
    const o = c.createOscillator(), g = c.createGain()
    o.type = 'sine'; o.frequency.value = f
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(0.35 * volume, at + 0.02)
    g.gain.exponentialRampToValueAtTime(0.001, at + dur)
    o.connect(g).connect(c.destination)
    o.start(at); o.stop(at + dur + 0.05)
  }
  tone(880, t0, 0.7)
  tone(698.5, t0 + 0.45, 0.9)
  await wait(1400)
}

const cache = new Map<string, AudioBuffer>()
export async function decodeClip(key: string, wav: ArrayBuffer): Promise<AudioBuffer> {
  const hit = cache.get(key)
  if (hit) return hit
  const c = audioCtx()
  if (!c) throw new Error('瀏覽器不支援 Web Audio')
  const b = await c.decodeAudioData(wav.slice(0))
  cache.set(key, b)
  return b
}
export function clearClipCache() { cache.clear() }

/** 依序排好每個片段的開始時間一起播放，避免字與字之間出現長空白 */
export async function playSequence(buffers: AudioBuffer[], gapMs = 30, volume = 1) {
  const c = audioCtx()
  if (!c || c.state !== 'running') throw new Error('audio-locked')
  const g = c.createGain()
  g.gain.value = volume
  g.connect(c.destination)
  let t = c.currentTime + 0.05
  for (const b of buffers) {
    const s = c.createBufferSource()
    s.buffer = b; s.connect(g); s.start(t)
    t += b.duration + gapMs / 1000
  }
  await wait((t - c.currentTime) * 1000 + 50)
}
