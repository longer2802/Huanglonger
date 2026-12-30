/** 每位玩家的個人校正結果（只存在記憶體，遊戲結束即丟棄，不保存任何影像） */
export interface PlayerCalib {
  /** 舉手門檻：手腕高於鼻子多少 U（進入／離開） */
  raiseEnterU: number
  raiseExitU: number
  /** 中立站姿的傾斜角（有些人習慣微傾） */
  leanNeutralDeg: number
  /** 向左／右傾斜的觸發門檻（度，已扣掉中立角） */
  leanEnterDeg: number
  leanExitDeg: number
  /** 站立時髖部高度（畫面高度比例），蹲下判定用；null = 未校正或看不到下半身 */
  standHipY: number | null
  /** 坐姿／低活動量模式：舉手改以肩膀為基準、門檻放寬 */
  seated: boolean
}

export const DEFAULT_CALIB: PlayerCalib = {
  raiseEnterU: 0.55,
  raiseExitU: 0.2,
  leanNeutralDeg: 0,
  leanEnterDeg: 11,
  leanExitDeg: 6,
  standHipY: null,
  seated: false,
}

export const SEATED_CALIB: PlayerCalib = { ...DEFAULT_CALIB, raiseEnterU: 0.15, raiseExitU: -0.15, leanEnterDeg: 8, leanExitDeg: 4, seated: true }
