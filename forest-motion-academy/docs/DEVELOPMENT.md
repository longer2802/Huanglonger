# 開發說明

## 目錄

```
src/
  camera/        CameraManager：開關鏡頭、錯誤對應、裝置列表（停止時關閉所有 track）
  vision/        MediaPipe 引擎、One Euro 平滑、身體量測、效能監控、VisionSession（主迴圈）
  tracking/      PlayerTracker：多人 ID 追蹤、分區、離開／重疊／低信心狀態
  gestures/      GestureRecognizer（姿勢、傾斜、蹲下，含遲滯）、HoldTracker（維持確認）
  calibration/   PlayerCalibration：校正步驟與個人門檻
  game-engine/   GameSession（純狀態機）、BuzzerArbiter（公平搶答）、scoring
  game-modes/    空中拍答案版面、useGameController（狀態機 ↔ 辨識 ↔ 語音 ↔ 畫面）
  question-bank/ 原創題庫文字檔、解析與驗證、選題
  generators/    動態數學出題
  learning/      錯題複習排程、分析、學習森林、成就
  services/      學習紀錄存取、匯入匯出
  storage/       Dexie 資料庫
  ocr/           OCR 擴充介面（未內建引擎）
  pages/         各頁面；pages/play/ 為遊戲與結算
```

## 資料流

```
<video> ─▶ PoseDetectionEngine.detect ─▶ PoseFrame（顯示座標，已鏡像）
        ─▶ PlayerTracker.update ─▶ TrackedPlayer[]
        ─▶ GestureRecognizer.update ─▶ VisionSnapshot ─▶ 訂閱者
                                                     ├▶ Calibration / Tutorial
                                                     └▶ GameSession.tick(t, inputs)
```

- GameSession 不依賴 DOM，所有時間由呼叫端傳入，單元測試可以精確控制。
- 遊戲狀態：WAITING → READING → COUNTDOWN → BUZZER_OPEN → BUZZER_PENDING → ANSWERING → RESET_GESTURE → CHECKING → EXPLANATION → NEXT_QUESTION → FINISHED，以及 PAUSED。

## 測試掛勾

以 `VITE_TEST_HOOKS=1` 建置時才有 `window.__fmaVision.inject(poses)`。注入後畫面左下角會顯示紅色「測試模式」標籤，且真實辨識結果會被忽略。正式建置不包含此掛勾。

## 測試

- `npm test`：手勢、搶答公平性、玩家追蹤、遊戲狀態機、校正、題庫、匯入、空中拍答案。
- `npm run e2e`：首頁流程、手動模式整局、假攝影機 + 真實模型載入 + 注入骨架整局（含離開後鏡頭關閉）、雙人搶答。
- `tests/unit/poseFactory.ts` 產生人工骨架，**只用於測試**。
