// 播報一個號碼：提示音 → 語音（錄音或系統語音）× 重複次數
import { pad3, speechText } from '../lib/numerals'
import type { VoiceSettings } from '../lib/types'
import { chime, decodeClip, playSequence } from './engine'
import { packFromList, plan, type VoicePack } from './packs'
import { speak, speechSupported } from './speech'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export interface AnnounceResult { ok: boolean; reason: string | null; usedFallback: boolean }

export async function playRecorded(p: VoicePack, n: number, volume = 1) {
  const pl = plan(p, n)
  if (pl.missing.length) throw new Error(`missing:${pl.missing.join(',')}`)
  const bufs = await Promise.all(pl.keys.map((k) => decodeClip(`${p.id}:${k}:${p.updatedAt}`, p.clips[k])))
  await playSequence(bufs, 30, volume)
}

export async function announce(n: number, v: VoiceSettings, packs: VoicePack[]): Promise<AnnounceResult> {
  let usedFallback = false
  let reason: string | null = null
  const pack = v.mode === 'recorded' ? packFromList(packs, v.packId) : null
  if (v.mode === 'recorded' && (!pack || plan(pack, n).missing.length)) { usedFallback = true; reason = 'recorded-missing' }
  if (v.chime) await chime(v.volume)
  const times = Math.max(1, Math.min(5, v.repeat))
  for (let i = 0; i < times; i++) {
    if (i > 0) await wait(Math.max(0, v.intervalMs))
    if (pack && !usedFallback) {
      try { await playRecorded(pack, n, v.volume); continue } catch { usedFallback = true; reason = 'recorded-failed' }
    }
    if (!speechSupported()) return { ok: false, reason: 'speech-unsupported', usedFallback }
    await speak(speechText(v.template, n), { voiceURI: v.voiceURI, rate: v.rate, pitch: v.pitch, volume: v.volume })
  }
  return { ok: true, reason, usedFallback }
}

export const describeNumber = (n: number) => pad3(n)
