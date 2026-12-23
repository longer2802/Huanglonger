// 歌詞同步引擎：本機時鐘，不持續呼叫任何 API。
// position(now) = basePosition + (now - basePerf)/1000（播放中）

export interface ClockState {
  playing: boolean
  basePosition: number // 秒
  basePerf: number // performance.now() 的毫秒
}

export const newClock = (position = 0, playing = false, now = 0): ClockState => ({ playing, basePosition: position, basePerf: now })

export function positionAt(c: ClockState, now: number, duration = Infinity): number {
  const p = c.playing ? c.basePosition + (now - c.basePerf) / 1000 : c.basePosition
  return Math.min(Math.max(0, p), Number.isFinite(duration) && duration > 0 ? duration : Infinity)
}

export const play = (c: ClockState, now: number): ClockState => (c.playing ? c : { playing: true, basePosition: c.basePosition, basePerf: now })
export const pause = (c: ClockState, now: number): ClockState => (c.playing ? { playing: false, basePosition: positionAt(c, now), basePerf: now } : c)
export const seek = (c: ClockState, position: number, now: number): ClockState => ({ ...c, basePosition: Math.max(0, position), basePerf: now })
/** 校正：delta > 0 讓歌詞往後（延後），delta < 0 讓歌詞提前 */
export const nudge = (c: ClockState, delta: number, now: number): ClockState => seek(c, positionAt(c, now) - delta, now)

/**
 * 由辨識結果建立時鐘。
 * AudD 文件：timecode 是「你送出的片段在該歌曲中播放到的時間」。
 * 本 App 假設 timecode 對應錄音片段的開頭，所以目前位置 = timecode + 從開始錄音到現在經過的時間；
 * 這樣錄音長度、上傳與辨識的延遲都已計入。若實測有固定偏差，使用者可用校正鈕調整（會記住）。
 */
export function clockFromRecognition(timecodeSec: number, captureStartPerf: number, now: number, userOffsetSec = 0): ClockState {
  const elapsed = Math.max(0, (now - captureStartPerf) / 1000)
  return newClock(Math.max(0, timecodeSec + elapsed - userOffsetSec), true, now)
}
