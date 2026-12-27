import { ASSET_LIMIT, rid, type FlagAsset } from './model'
import { SCHEMA_VERSION } from '../lib/types'

/** 只接受點陣圖；SVG／HTML 一律拒絕（不執行使用者上傳的向量或網頁內容） */
export const ACCEPT = 'image/png,image/jpeg,image/webp'
const OK_TYPES = ['image/png', 'image/jpeg', 'image/webp']

export function dataUrlBytes(u: string) {
  const b64 = u.split(',')[1] ?? ''
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0)
}

/**
 * 壓縮使用者圖片：縮到最長邊 320px → WebP（不支援時 PNG），逐步降低品質與尺寸直到 ≤ 64KB。
 * 仍然太大時標記 localOnly（只存在這台裝置，不上傳雲端）。
 */
export async function processImage(file: File): Promise<FlagAsset> {
  if (!OK_TYPES.includes(file.type)) throw new Error('只支援 PNG、JPG、WebP 圖片')
  if (file.size > 15 * 1024 * 1024) throw new Error('圖片太大（上限 15MB）')
  const bmp = await createImageBitmap(file)
  let size = 320
  let quality = 0.85
  let url = ''
  for (let i = 0; i < 8; i++) {
    const scale = Math.min(1, size / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(bmp.width * scale))
    c.height = Math.max(1, Math.round(bmp.height * scale))
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    url = c.toDataURL('image/webp', quality)
    if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/png')
    if (dataUrlBytes(url) <= ASSET_LIMIT) break
    quality = Math.max(0.4, quality - 0.12)
    size = Math.round(size * 0.82)
  }
  bmp.close()
  const bytes = dataUrlBytes(url)
  const now = Date.now()
  return {
    id: 'a_' + rid(),
    mime: url.startsWith('data:image/webp') ? 'image/webp' : 'image/png',
    dataUrl: url,
    bytes,
    localOnly: bytes > ASSET_LIMIT,
    createdAt: now,
    updatedAt: now,
    schemaVersion: SCHEMA_VERSION,
  }
}

/** 旅行照片：最長邊 1600px、JPEG，逐步壓到約 450KB 以下（存在本機 IndexedDB） */
export const PHOTO_LIMIT = 450 * 1024
export async function processPhoto(file: File): Promise<{ dataUrl: string; width: number; height: number; bytes: number }> {
  if (!OK_TYPES.includes(file.type) && !/image\/(heic|heif)/.test(file.type)) throw new Error('只支援 JPG、PNG、WebP 照片')
  if (file.size > 30 * 1024 * 1024) throw new Error('照片太大（上限 30MB）')
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file)
  } catch {
    throw new Error('這張照片的格式無法讀取，請改用 JPG')
  }
  let size = 1600
  let quality = 0.82
  let out = { dataUrl: '', width: 0, height: 0, bytes: 0 }
  for (let i = 0; i < 7; i++) {
    const scale = Math.min(1, size / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(bmp.width * scale))
    c.height = Math.max(1, Math.round(bmp.height * scale))
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const dataUrl = c.toDataURL('image/jpeg', quality)
    out = { dataUrl, width: c.width, height: c.height, bytes: dataUrlBytes(dataUrl) }
    if (out.bytes <= PHOTO_LIMIT) break
    quality = Math.max(0.5, quality - 0.1)
    size = Math.round(size * 0.85)
  }
  bmp.close()
  return out
}
