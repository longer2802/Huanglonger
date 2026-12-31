// 語音包：存在這台裝置的 IndexedDB；可匯出成檔案、在其他裝置匯入，或（選用）上傳到雲端資料庫讓電視下載
import { createStore, del, get, keys, set } from 'idb-keyval'
import { announceClips, CLIP_KEYS, pad3, type ClipKey } from '../lib/numerals'
import { fromBase64, toBase64 } from './pcm'

export interface VoicePack {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  /** 片段鍵（intro、d0…d9、ten、hundred、hao、outro，或完整號碼 n058）→ WAV */
  clips: Record<string, ArrayBuffer>
}

const store = typeof indexedDB !== 'undefined' ? createStore('egc-voice', 'packs') : undefined
export const PACK_FILE_VERSION = 1

export async function listPacks(): Promise<VoicePack[]> {
  if (!store) return []
  const ks = await keys(store)
  const out: VoicePack[] = []
  for (const k of ks) { const p = await get<VoicePack>(k, store); if (p) out.push(p) }
  return out.sort((a, b) => a.createdAt - b.createdAt)
}
export const getPack = async (id: string) => (store ? (await get<VoicePack>(id, store)) ?? null : null)
export async function savePack(p: VoicePack) { if (store) await set(p.id, { ...p, updatedAt: Date.now() }, store) }
export async function deletePack(id: string) { if (store) await del(id, store) }

export function newPack(name: string): VoicePack {
  const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return { id, name, createdAt: Date.now(), updatedAt: Date.now(), clips: {} }
}

export const PRESET_PACK_NAMES = ['阿榮店長版', '艾格熊可愛版', '親子童聲版', '節慶限定版']

/** 15 個基本片段錄了幾個 */
export function progress(p: VoicePack) {
  const done = CLIP_KEYS.filter((k) => p.clips[k])
  return { done: done.length, total: CLIP_KEYS.length, missing: CLIP_KEYS.filter((k) => !p.clips[k]) }
}

/** 一個號碼要用哪些片段：有完整號碼錄音就優先使用（仍加開場、結尾）；缺片段回傳 missing */
export function plan(p: VoicePack, n: number): { keys: string[]; missing: string[] } {
  // 舊版曾存成兩碼（n58），一併相容
  const legacy = `n${String(n).padStart(2, '0')}`
  const full = !p.clips[`n${pad3(n)}`] && n < 100 && p.clips[legacy] ? legacy : `n${pad3(n)}`
  const keys: string[] = p.clips[full]
    ? [...(p.clips.intro ? ['intro'] : []), full, ...(p.clips.outro ? ['outro'] : [])]
    : announceClips(n, { intro: !!p.clips.intro, outro: !!p.clips.outro })
  return { keys, missing: keys.filter((k) => !p.clips[k]) }
}

export function packFromList(list: VoicePack[], id: string): VoicePack | null {
  const ok = list.filter((p) => CLIP_KEYS.filter((k) => k !== 'intro' && k !== 'outro').every((k) => p.clips[k as ClipKey]) || Object.keys(p.clips).some((k) => k.startsWith('n')))
  if (id === 'random') return ok.length ? ok[Math.floor(Math.random() * ok.length)] : null
  return list.find((p) => p.id === id) ?? null
}

// ── 匯出／匯入（跨裝置） ──
export interface PackFile { app: 'egg-grove-call'; kind: 'voice-pack'; version: number; pack: { id: string; name: string; createdAt: number; clips: Record<string, string> } }

export function exportPack(p: VoicePack): PackFile {
  const clips: Record<string, string> = {}
  for (const [k, v] of Object.entries(p.clips)) clips[k] = toBase64(v)
  return { app: 'egg-grove-call', kind: 'voice-pack', version: PACK_FILE_VERSION, pack: { id: p.id, name: p.name, createdAt: p.createdAt, clips } }
}

const KEY_RE = /^(intro|outro|d[0-9]|ten|hundred|hao|n\d{3})$/
export function importPack(f: unknown): VoicePack {
  const x = f as PackFile
  if (!x || x.app !== 'egg-grove-call' || x.kind !== 'voice-pack' || !x.pack?.clips) throw new Error('不是艾格熊叫號機的語音包檔案')
  const clips: Record<string, ArrayBuffer> = {}
  for (const [k, v] of Object.entries(x.pack.clips)) {
    if (!KEY_RE.test(k) || typeof v !== 'string') continue
    const b = fromBase64(v)
    const tag = String.fromCharCode(...new Uint8Array(b.slice(0, 4)))
    if (tag !== 'RIFF') throw new Error(`片段 ${k} 格式不正確`)
    clips[k] = b
  }
  if (!Object.keys(clips).length) throw new Error('語音包裡沒有可用的錄音')
  return { id: String(x.pack.id || newPack('').id), name: String(x.pack.name || '匯入的語音包').slice(0, 30), createdAt: Number(x.pack.createdAt) || Date.now(), updatedAt: Date.now(), clips }
}
