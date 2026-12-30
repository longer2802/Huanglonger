# 動作判定門檻

所有門檻在 `src/vision/config.ts`（GESTURE_CONFIG）。距離單位 **U = 肩寬**，x 已乘上畫面比例，所以水平與垂直同尺度；遠近不同的人用同一組門檻。

| 項目 | 預設 | 說明 |
|---|---|---|
| minVisibility | 0.5 | 關鍵點可見度門檻 |
| raise.enterAboveNoseU | 0.55 | 手腕高於鼻子 0.55U 才算舉手（校正後改為個人舉手高度的一半） |
| raise.exitAboveNoseU | 0.2 | 低於此值才算放下（遲滯，避免抖動） |
| raise.minExtensionU | 1.1 | 手腕離肩膀至少 1.1U（排除摸頭） |
| raise.minElbowDeg | 125°（坐姿 85°） | 手肘要夠直 |
| lean | 進入 11°、離開 6° | 校正後為個人最大傾斜 × 0.55，限制 7°～18° |
| squat.dropTorsoRatio | 0.28 | 臀部下降超過軀幹長 28% |
| select.holdMs | 700ms | 姿勢需維持的時間；中斷時進度以 2 倍速退回 |
| buzzer.confirm | 2.5 × 影格間隔，限制 120～200ms | 舉手需持續才確認，但時間點記在第一個舉手影格 |
| buzzer.tieWindowMs | max(150ms, 2 × 影格間隔) | 這個時間內的舉手算同時 |
| airTap.dwellMs | 350ms | 手停在氣球上的時間 |
| tracking.lostAfterMs | 1200ms | 超過才判定離開畫面 |
| pause.holdMs | 2000ms | 雙手交叉暫停 |
| smoothing | One Euro：minCutoff 1.6、beta 0.02 | 關鍵點平滑 |

## 判定原則

- 「畫面左手／右手」依肩膀在畫面上的位置決定，鏡像開啟時就是孩子自己的左手／右手。
- 換答案前必須先回到中立姿勢（雙手放下），避免連續誤選。
- 感應不可靠（低信心、離開、重疊）超過答題時間一半時記為「感應失敗」，不算錯題。
- 調整門檻後請執行 `npm test`，並依 CAMERA_TEST.md 實機確認。
