# 成本分析

**第一版的必要成本：0 元。** 沒有付費 API、沒有需要綁卡的服務、沒有啟用 Blaze。

| 項目 | 方案 | 免費額度 | 估計用量（1,000 名活躍使用者／月） | 費用 |
|---|---|---|---|---|
| Firebase Hosting | Spark | 10GB 儲存、每日 360MB 傳輸 | App 約 3MB（首次），之後由 Service Worker 快取 | 0 |
| Firebase Auth | Spark | Email／Google 登入免費 | — | 0 |
| Firestore | Spark | 每日 5 萬次讀、2 萬次寫、1GB | 每人每天平均 < 20 讀、< 5 寫 | 0 |
| Wikipedia／Wikidata | 公益 API | 無費用（需遵守使用規範） | 已快取與節流 | 0 |
| OpenFreeMap | 公益圖資 | 無請求上限 | — | 0 |
| Web Speech API | 瀏覽器內建 | — | — | 0 |
| OpenCC | 開源，在瀏覽器執行 | — | — | 0 |

## 什麼情況會超出免費額度

- **Hosting 每日 360MB 傳輸**：約等於每天 120 位「第一次開啟」的新使用者（App 約 3MB；老使用者走快取）。超過時當天網站暫停服務，不會自動扣款。
- **Firestore 每日 5 萬次讀**：登入時會讀取全部個人資料一次；紀錄很多的使用者每次登入讀取次數較多。

## 不使用（需要付費或綁卡）

Google Maps／Places API、付費 TTS、Cloud Functions、App Hosting、Cloud Storage、付費 AI API。

## 之後可選的免費替代

- 流量變大：Cloudflare Pages 免費方案（流量不限）託管靜態檔案，Firebase 只保留 Auth／Firestore
- 地圖：自架 PMTiles 檔案（放在 Cloudflare R2 免費額度內）
