import type { Project } from '../engine/types'
import { loadAsset } from '../store/storage'
import { scheduleBgm } from './bgm'
import { soundEvents } from './design'
import { playSfx } from './sfx'

const decoded = new Map<string, AudioBuffer>()

/** 使用者上傳的音樂：解碼一次後快取 */
export async function decodeUpload(asset: string, ctx?: BaseAudioContext): Promise<AudioBuffer | null> {
  const hit = decoded.get(asset)
  if (hit) return hit
  const blob = await loadAsset(asset)
  if (!blob) return null
  const c = ctx ?? new OfflineAudioContext(2, 48000, 48000)
  const buf = await c.decodeAudioData(await blob.arrayBuffer())
  decoded.set(asset, buf)
  return buf
}

/** 作品有沒有任何聲音 */
export function hasSound(p: Project) {
  const s = p.sound
  return !!s && s.enabled && (s.cues.length > 0 || s.bgm !== 'none' || !!s.upload)
}

/**
 * 把整個作品的音軌離線合成成一段 AudioBuffer（立體聲）。
 * 預覽播放與 MP4 匯出都用這一段，所以聽到的跟匯出的一模一樣。
 */
export async function renderSoundtrack(p: Project, sampleRate = 48000): Promise<AudioBuffer | null> {
  const s = p.sound
  if (!s || !hasSound(p)) return null
  const dur = p.duration / 1000
  const len = Math.max(1, Math.ceil(dur * sampleRate))
  const c = new OfflineAudioContext(2, len, sampleRate)
  // 總線：壓縮器避免爆音，最後 60ms 淡出避免喀聲
  const master = c.createGain()
  master.gain.setValueAtTime(s.volume, 0)
  master.gain.setValueAtTime(s.volume, Math.max(0, dur - 0.06))
  master.gain.linearRampToValueAtTime(0, dur)
  const comp = c.createDynamicsCompressor()
  comp.threshold.value = -10
  comp.knee.value = 8
  comp.ratio.value = 6
  comp.attack.value = 0.003
  comp.release.value = 0.15
  master.connect(comp)
  comp.connect(c.destination)
  const sfxBus = c.createGain()
  sfxBus.gain.value = 0.9
  sfxBus.connect(master)
  if (s.bgm !== 'none') {
    const bgm = c.createGain()
    bgm.gain.value = s.bgmVolume
    bgm.connect(master)
    scheduleBgm(c, bgm, s.bgm, dur, s.bpm, p.seed)
  }
  if (s.upload) {
    const buf = await decodeUpload(s.upload.asset, c).catch(() => null)
    if (buf) {
      const src = c.createBufferSource()
      src.buffer = buf
      const g = c.createGain()
      g.gain.value = s.upload.gain
      src.connect(g)
      g.connect(master)
      const off = s.upload.offset / 1000
      if (off >= 0) src.start(off)
      else src.start(0, -off)
    }
  }
  for (const e of soundEvents(p)) playSfx(c, sfxBus, e.sfx, e.t / 1000, e.gain, e.pitch, e.seed + (p.seed % 997))
  return c.startRendering()
}

/** AudioBuffer → 16-bit WAV（可以拿去剪映、CapCut、Premiere 自己配） */
export function encodeWav(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels
  const n = buf.length
  const data = new DataView(new ArrayBuffer(44 + n * ch * 2))
  const w = (o: number, s: string) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)))
  w(0, 'RIFF')
  data.setUint32(4, 36 + n * ch * 2, true)
  w(8, 'WAVE')
  w(12, 'fmt ')
  data.setUint32(16, 16, true)
  data.setUint16(20, 1, true)
  data.setUint16(22, ch, true)
  data.setUint32(24, buf.sampleRate, true)
  data.setUint32(28, buf.sampleRate * ch * 2, true)
  data.setUint16(32, ch * 2, true)
  data.setUint16(34, 16, true)
  w(36, 'data')
  data.setUint32(40, n * ch * 2, true)
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i))
  let o = 44
  for (let i = 0; i < n; i++)
    for (let k = 0; k < ch; k++) {
      const v = Math.max(-1, Math.min(1, chans[k][i]))
      data.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true)
      o += 2
    }
  return new Blob([data.buffer], { type: 'audio/wav' })
}

/** 只試聽一個音效（選單上的試聽按鈕） */
let auditionCtx: AudioContext | null = null
export function audition(id: Parameters<typeof playSfx>[2], gain = 1, pitch = 0) {
  auditionCtx ??= new AudioContext()
  void auditionCtx.resume()
  playSfx(auditionCtx, auditionCtx.destination, id, auditionCtx.currentTime + 0.02, gain * 0.9, pitch, Math.floor(Math.random() * 1000))
}
