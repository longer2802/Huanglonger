/** 圖片縮小後轉成 JPEG／PNG data URL（存到資料庫用，避免使用需要付費方案的 Cloud Storage） */
export async function shrinkImage(file: File, max: number, type: 'image/jpeg' | 'image/png' = 'image/jpeg', q = 0.82): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('無法讀取圖片')); i.src = url })
    const k = Math.min(1, max / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    const g = c.getContext('2d')!
    if (type === 'image/jpeg') { g.fillStyle = '#FFF9EE'; g.fillRect(0, 0, c.width, c.height) }
    g.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL(type, q)
  } finally { URL.revokeObjectURL(url) }
}
