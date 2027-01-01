import { useEffect, useState } from 'react'

/** 每隔 sec 秒換下一則 */
export function useRotate<T>(list: readonly T[], sec: number): T | undefined {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (list.length < 2) return
    const t = setInterval(() => setI((x) => x + 1), Math.max(2, sec) * 1000)
    return () => clearInterval(t)
  }, [list.length, sec])
  return list.length ? list[i % list.length] : undefined
}
