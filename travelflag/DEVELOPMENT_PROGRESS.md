# 開發進度

## 階段狀態

| 階段 | 內容 | 狀態 |
|---|---|---|
| 1 | 專案架構、PWA、路由、底部導覽、主題 | ✅ 完成並測試 |
| 2 | 3D 地球（MapLibre globe＋OpenFreeMap）、旗幟聚合、2D 切換、WebGL 備援 | ✅ 完成並測試（WebGL 備援未自動化測試） |
| 3 | GPS、AttractionService、抵達偵測、開發者模擬 | ✅ 完成；真實 API 待實機測試（見 TEST_REPORT） |
| 4 | 導覽整理、語音播放器 | ✅ 完成；實際發聲待實機測試 |
| 5 | 旗幟設計、插旗流程、本機資料 | ✅ 完成並測試 |
| 6 | 旅行護照、成就、分享卡 | ✅ 完成並測試 |
| 7 | Firebase 登入、Firestore 同步、安全規則 | ⚠️ 程式完成、安全規則已用 Emulator 測試；**尚無 Firebase 專案，登入與同步未實測** |
| 8 | 測試、文件 | ✅ 完成 |
| 9 | 正式部署 | ⛔ 未執行：需要你建立 Firebase 專案並同意部署 |

## 需要你處理

1. 依 [FIREBASE_SETUP.md](FIREBASE_SETUP.md) 建立 Firebase 專案（Spark 免費方案）並 `npx firebase login`
2. 把 `firebaseConfig` 填入 `travelflag/.env`
3. 告訴我專案 ID，並同意部署後，我再部署 Hosting 與安全規則

## 未解決問題

- **Wikimedia 對這個開發環境回 429**：無法在這裡用真實 API 做端對端測試，需實機驗證
- 雲端同步程式碼未在 Emulator 上做端對端測試（只有安全規則測試）
- 衝突處理是「較新的覆蓋較舊的」（依 updatedAt），兩台裝置同時離線編輯同一筆時，較早的修改會被覆蓋
- 刪除雲端帳號全部資料目前沒有自助按鈕
- 介面目前只有繁體中文（導覽已支援中英日）
- 縣市判斷依賴 Wikidata 的 P131 行政區資料；資料不完整的景點可能無法對應
- 部分 Wikidata 類別（P31）沒有對應時，以名稱關鍵字判斷，可能有誤判
- iOS 主畫面 PWA 在背景或鎖定時不會偵測景點（平台限制，App 內已說明）
- MapLibre＋Firebase 讓首次下載約 3MB；之後由 Service Worker 快取

## 2.0 建議

- 介面多語系（英文、日文），導覽加入韓、法、西、德、義（架構已預留 `FUTURE_LANGS`）
- 雲端同步改用 Firestore 即時監聽（onSnapshot）與欄位層級合併
- 自助刪除帳號與雲端資料
- 旅行相簿（照片存在裝置，可選擇匯出）
- 旅程（多天行程）分組、時間軸
- 自架 PMTiles 離線地圖（可選下載特定城市，符合授權）
- 與 AI 數位森林平台整合：共用帳號、旗幟作為個人徽章
- Capacitor 包成原生 App，以取得可靠的背景定位與地理圍欄
- 景點資料再加入 OpenStreetMap Overpass（需自架或遵守使用量）
