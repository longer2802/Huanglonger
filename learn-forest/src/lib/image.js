// 前端影像處理：旋轉、裁切、個資遮蔽都在本機完成，只上傳處理後的圖片
export function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = () => rej(new Error('圖片讀取失敗'))
    img.src = src
  })
}

/** edits: { rotate: 0|90|180|270, crop: {x,y,w,h}|null, masks: [{x,y,w,h}] }（座標為旋轉後圖片的 0–1 相對位置） */
export async function renderEdited(src, edits, maxSide = 2000) {
  const img = await loadImage(src)
  const rot = ((edits.rotate ?? 0) % 360 + 360) % 360
  const swap = rot === 90 || rot === 270
  const rw = swap ? img.height : img.width
  const rh = swap ? img.width : img.height
  const full = document.createElement('canvas')
  full.width = rw; full.height = rh
  const fc = full.getContext('2d')
  fc.translate(rw / 2, rh / 2)
  fc.rotate((rot * Math.PI) / 180)
  fc.drawImage(img, -img.width / 2, -img.height / 2)
  fc.setTransform(1, 0, 0, 1, 0, 0)
  fc.fillStyle = '#111'
  for (const m of edits.masks ?? []) fc.fillRect(m.x * rw, m.y * rh, m.w * rw, m.h * rh)
  const c = edits.crop ?? { x: 0, y: 0, w: 1, h: 1 }
  const cw = Math.max(1, Math.round(c.w * rw)), ch = Math.max(1, Math.round(c.h * rh))
  const scale = Math.min(1, maxSide / Math.max(cw, ch))
  const out = document.createElement('canvas')
  out.width = Math.round(cw * scale); out.height = Math.round(ch * scale)
  const oc = out.getContext('2d')
  oc.fillStyle = '#fff'
  oc.fillRect(0, 0, out.width, out.height)
  oc.drawImage(full, c.x * rw, c.y * rh, cw, ch, 0, 0, out.width, out.height)
  const blob = await new Promise(r => out.toBlob(r, 'image/jpeg', 0.86))
  return { blob, width: out.width, height: out.height }
}

export async function sha256(blob) {
  const buf = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export const normRect = (a, b) => {
  const x = Math.max(0, Math.min(a.x, b.x)), y = Math.max(0, Math.min(a.y, b.y))
  return { x, y, w: Math.min(1, Math.max(a.x, b.x)) - x, h: Math.min(1, Math.max(a.y, b.y)) - y }
}
