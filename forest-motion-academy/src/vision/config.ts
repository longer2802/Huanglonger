/**
 * 所有體感判定參數集中在這裡（說明見 GESTURE_CONFIG.md）。
 * 距離單位 U = 該玩家的肩寬，因此大人、小孩、離鏡頭遠近都用同一套比例判定。
 */
export const GESTURE_CONFIG = {
  /** 關鍵點可見度低於此值視為不可靠，不用來判定 */
  minVisibility: 0.5,
  /** 肩寬下限（畫面高度比例），太小表示人太遠或偵測錯誤 */
  minShoulderWidth: 0.04,

  raise: {
    /** 手腕要高於鼻子多少 U 才算舉手（進入門檻） */
    enterAboveNoseU: 0.55,
    /** 手腕回到鼻子以下多少 U 才算放下（離開門檻，遲滯避免反覆觸發） */
    exitAboveNoseU: 0.2,
    /** 肩膀到手腕距離至少多少 U（手臂伸直），用來排除「摸頭」 */
    minExtensionU: 1.1,
    /** 手肘內角至少幾度（180 = 伸直），用來排除「摸頭」 */
    minElbowDeg: 125,
    minElbowDegSeated: 85,
    /** 手腕低於肩膀多少 U 以下才算「確實放下」 */
    downBelowShoulderU: 0.1,
  },
  armsOut: {
    /** 手腕與肩膀高度差最多多少 U */
    maxVerticalU: 0.6,
    /** 手腕往外側超出肩膀多少 U */
    minOutwardU: 1.0,
  },
  lean: {
    /** 傾斜角度（度）超過才算向左／右傾，低於 exit 才回到中立 */
    enterDeg: 11,
    exitDeg: 6,
    /** 校正後的門檻：個人最大傾斜角 × 此比例，並限制在 min～max */
    calibratedRatio: 0.55,
    minDeg: 7,
    maxDeg: 18,
  },
  squat: {
    /** 髖部下降超過軀幹長度的多少比例算蹲下 */
    dropTorsoRatio: 0.28,
  },
  buzzer: {
    /** 舉手需持續多久才確認（毫秒），會依實際 FPS 在 min～max 之間調整 */
    confirmMinMs: 120,
    confirmMaxMs: 200,
    /** 先後差距小於此值視為平手（毫秒），低 FPS 時自動放寬到兩個影格間隔 */
    tieWindowMs: 150,
  },
  select: {
    /** 四選一、是非題動作維持多久完成選擇 */
    holdMs: 700,
    /** 左右選邊站維持時間 */
    leanHoldMs: 700,
    /** 動作中斷時進度退回的速度（相對於前進速度） */
    decayRate: 2,
  },
  airTap: {
    /** 手掌碰撞半徑（U） */
    handRadiusU: 0.45,
    /** 停留確認時間 */
    dwellMs: 350,
  },
  tracking: {
    /** 玩家消失多久判定為離開畫面 */
    lostAfterMs: 1200,
    /** 兩位玩家身體中心距離小於多少 U 視為重疊 */
    overlapU: 0.9,
  },
  pause: {
    /** 雙手交叉在胸前維持多久召喚暫停選單（不與任何答題動作衝突） */
    holdMs: 2000,
  },
  smoothing: {
    /** One Euro Filter 參數 */
    minCutoff: 1.6,
    beta: 0.02,
    dCutoff: 1.0,
  },
} as const

export type PerformanceMode = 'high' | 'standard' | 'saver'
export const PERFORMANCE = {
  high: { detectFps: 30, model: 'full' as const, width: 640, height: 480, particles: 1 },
  standard: { detectFps: 20, model: 'lite' as const, width: 640, height: 480, particles: 0.6 },
  saver: { detectFps: 12, model: 'lite' as const, width: 480, height: 360, particles: 0.25 },
}
