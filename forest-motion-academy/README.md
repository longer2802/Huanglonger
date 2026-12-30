# 森友體感學堂 Forest Motion Academy

給國小 1～6 年級孩子和家長一起玩的「體感學習遊戲」網頁 App。手機或平板的前鏡頭在**本機**辨識身體動作（舉手、張開雙手、左右傾斜、伸手觸碰），孩子用身體作答國語、數學、英文、自然、社會與生活題目。可投影到電視，雙人同時對戰或合作。

- 純前端：Vite + React + TypeScript + Tailwind，部署在 Vercel（免費方案、無後端、無資料庫）。
- 人體辨識：Google MediaPipe Pose Landmarker（Apache-2.0），WASM 與模型自行託管，影像不上傳。
- 資料：全部存在瀏覽器 IndexedDB（Dexie）。沒有帳號、沒有雲端、沒有付費 API。
- PWA：可安裝到主畫面，載入過一次後可離線使用。

## 功能

| 類別 | 內容 |
|---|---|
| 遊戲模式 | 舉手搶答王、體感四選一、左右選邊站、空中拍答案、體感是非王（手臂／蹲下）、親子合作打怪 |
| 玩家 | 單人、雙人（左右分區、ID 不會因交換位置而互換）。3～4 人只預留架構 |
| 公平搶答 | 先放下才算、以第一個舉手影格計時、同時舉手 150ms 內算平手一起作答、處理順序不影響結果 |
| 校正 | 站位、可見度、放下、舉左右手、雙手舉高、左右傾斜，產生個人門檻；坐姿模式 |
| 題庫 | 329 題原創固定題 + 動態數學出題（約 30 種題型）、驗證腳本 |
| 自訂題庫 | CSV／Excel／JSON 匯入（預覽與錯誤列）、匯出、範本下載、貼上考卷文字建立草稿 |
| 學習 | 錯題本（0／1／3／7／14 天複習）、相似題練習、各科正確率、七天練習量、知識點分析 |
| 獎勵 | 學習森林（種子、陽光、水滴、星星，種樹養成）、9 種成就徽章。沒有付費、抽卡或購買 |
| 畫面 | 虛擬角色（預設，不顯示真實影像）、半透明骨架、即時鏡像；電視大字版面；全螢幕與螢幕常亮 |
| 聲音 | Web Audio 合成音效、Web Speech 念題（中文 zh-TW、英文 en-US，逾時不卡住） |
| 其他 | 手動（觸控）模式、效能模式與自動降載、診斷面板、家長確認、資料備份／清除 |

## 快速開始

```bash
npm install
npm run dev          # http://localhost:5195（第一次會下載模型到 public/models）
npm test             # 單元測試（Vitest）
npm run e2e          # 端對端測試（Playwright + 假攝影機 + 注入人工骨架）
npm run validate:questions
npm run build
```

## 文件

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) 架構與開發
- [docs/CAMERA_TEST.md](docs/CAMERA_TEST.md) **真機測試清單**（自動測試無法取代）
- [docs/GESTURE_CONFIG.md](docs/GESTURE_CONFIG.md) 動作判定門檻
- [docs/QUESTION_FORMAT.md](docs/QUESTION_FORMAT.md) 題庫與匯入格式
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) 部署
- [docs/PRIVACY.md](docs/PRIVACY.md) 隱私
- [CHANGELOG.md](CHANGELOG.md)、[PROGRESS.md](PROGRESS.md)

## 已知限制（誠實說明）

- 自動測試使用 Chromium 假攝影機與**人工產生的骨架**，驗證的是流程與判定邏輯，**不是**真實攝影機辨識準確度。真實準確度需依 CAMERA_TEST.md 在實機測試。
- MediaPipe 在主執行緒執行（以降頻與跳幀控制負載），尚未移到 Web Worker。
- 拍照 OCR 只有介面架構，未內建引擎（見 QUESTION_FORMAT.md）。
- 語音念題依賴裝置內建語音；沒有英文語音時，英文聽力題會自動排除。
