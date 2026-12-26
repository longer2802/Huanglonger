/** 一般下載（iPhone Safari 也可用：會開啟下載或預覽） */
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 太早釋放會讓部分瀏覽器下載失敗
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Web Share（手機可直接存到相簿或傳 LINE）；不支援時回傳 false */
export async function share(blob: Blob, name: string): Promise<'shared' | 'cancelled' | 'unsupported'> {
  try {
    const file = new File([blob], name, { type: blob.type })
    if (!navigator.canShare?.({ files: [file] })) return 'unsupported'
    await navigator.share({ files: [file], title: name })
    return 'shared'
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return 'cancelled'
    return 'unsupported'
  }
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export function safeName(s: string) {
  return (s || 'motiontype').replace(/[\\/:*?"<>|\n\r]+/g, '').trim().slice(0, 40) || 'motiontype'
}
