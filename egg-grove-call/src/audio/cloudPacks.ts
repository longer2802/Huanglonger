// 選用：把語音包存到雲端資料庫（Realtime Database 免費額度內），電視端直接下載，不需要付費的 Cloud Storage
import type { Db } from '../backend/types'
import { exportPack, importPack, type VoicePack } from './packs'

export async function uploadPack(db: Db, path: string, p: VoicePack) {
  const f = exportPack(p)
  await db.set(path, { ...f, updatedAt: db.now() })
}

export function parseCloud(v: Record<string, unknown> | null | undefined): VoicePack[] {
  const out: VoicePack[] = []
  for (const x of Object.values(v ?? {})) { try { out.push(importPack(x)) } catch { /* 壞掉的略過 */ } }
  return out
}
