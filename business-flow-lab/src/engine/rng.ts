/** 可重現的亂數：相同種子一定得到相同結果。 */

/** 把字串雜湊成 32 位元整數（xmur3）。 */
export function hashString(text: string): number {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** mulberry32：回傳 0～1 之間的亂數產生器。 */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 依「種子＋用途」建立獨立的亂數串流，調整人員時不會改變訂單序列與作業秒數。 */
export function stream(seed: number, ...keys: (string | number)[]) {
  return mulberry32(hashString(`${seed}|${keys.join("|")}`));
}

/** 三角分配：最短、標準（最常見）、最長秒數。 */
export function triangular(u: number, min: number, mode: number, max: number) {
  if (max <= min) return mode;
  const c = (mode - min) / (max - min);
  return u < c ? min + Math.sqrt(u * (max - min) * (mode - min)) : max - Math.sqrt((1 - u) * (max - min) * (max - mode));
}
