/** MediaPipe Pose Landmarker 的 33 個關鍵點索引（人的左右，不是畫面左右） */
export const LM = {
  nose: 0,
  leftEyeInner: 1,
  leftEye: 2,
  leftEyeOuter: 3,
  rightEyeInner: 4,
  rightEye: 5,
  rightEyeOuter: 6,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftPinky: 17,
  rightPinky: 18,
  leftIndex: 19,
  rightIndex: 20,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
} as const

/** 一個關鍵點。x、y 為 0～1 的畫面比例（已轉成「顯示畫面」座標：鏡像時左右已翻轉），y 向下 */
export interface Point {
  x: number
  y: number
  /** 可見度 0～1（MediaPipe visibility） */
  v: number
}
export type Pose = Point[]

/** 一個影格的偵測結果（時間為 performance.now() 毫秒） */
export interface PoseFrame {
  t: number
  poses: Pose[]
  /** 畫面寬高比（寬 ÷ 高），用來把 x 換算成與 y 相同的尺度 */
  aspect: number
}

/** 骨架連線（畫骨架用） */
export const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [0, 11], [0, 12],
]

/**
 * MediaPipe 原始座標 → 顯示座標。
 * 前鏡頭畫面以鏡像顯示（像照鏡子），所以 x 要翻轉；人的「左手」在鏡像畫面中出現在左邊。
 */
export function toDisplay(raw: { x: number; y: number; visibility?: number; presence?: number }[], mirror: boolean): Pose {
  return raw.map((p) => ({ x: mirror ? 1 - p.x : p.x, y: p.y, v: Math.min(p.visibility ?? 1, p.presence ?? 1) }))
}
