# Firebase 第二階段串接說明

> 第一階段（目前）：沒有 Firebase 專案也能完整使用。所有資料存在裝置的 IndexedDB，
> 可用「個人設定 → 匯出備份／匯入還原」保存與還原。
> 第二階段：等 Google Cloud 專案配額問題解決、建立**新的** TravelFlag 專案後再啟用。
> **不要**拿其他既有的 Firebase 專案當臨時後端。

## 架構（已完成，不需重寫）

| 檔案 | 角色 |
| --- | --- |
| `src/data/TravelRepository.ts` | 資料存取介面（畫面只依賴它）＋ `SyncService` 介面 |
| `src/data/LocalTravelRepository.ts` | 第一階段：IndexedDB（Dexie） |
| `src/data/FirebaseTravelRepository.ts` | 第二階段：本機優先寫入＋ outbox 同步（介面相同） |
| `src/data/sync.ts` | `syncService`：本機模式是空實作，不載入 Firebase SDK |
| `src/data/index.ts` | 依環境變數自動選擇 |
| `src/lib/sync.ts` | Firestore 同步實作：outbox 佇列、離線重試、登入時拉取、`updatedAt` 新的覆蓋舊的 |
| `src/lib/firebase.ts` | 延遲載入 Firebase；Google 登入（iPhone 主畫面 App 用轉址） |
| `firestore.rules` | 只允許 `users/{uid}/…` 本人讀寫，並驗證欄位 |
| `src/data/backup.ts` | JSON 完整備份（含照片）、匯入合併、重複辨識 |

啟用與否只看環境變數：`VITE_ENABLE_FIREBASE=1` **且** API Key、Project ID、App ID 都有值。
任何一項沒設定 → 本機模式，不會出現 Firebase 初始化錯誤或白畫面（有單元測試驗證）。

## 啟用步驟

1. Firebase Console 建立新專案（例：`travelflag-xxxx`），**不要開啟 Google Analytics、不要升級 Blaze**。
2. 新增「網頁應用程式」，複製 `firebaseConfig`。
3. Authentication → 登入方式 → 啟用 **Google**（與 Email／密碼，選用）。
4. Authentication → 設定 → 授權網域：加入 Vercel 網址（例：`travelflag.vercel.app`）。
5. Firestore Database → 建立（正式模式，地區建議 `asia-east1`）。
6. 在自己的電腦部署規則（只動這個新專案）：
   ```bash
   cd travelflag
   cp .firebaserc.example .firebaserc   # 把 projects.default 改成新專案 ID
   npx firebase login
   npx firebase deploy --only firestore:rules --project <新專案ID>
   ```
7. Vercel → Project → Settings → Environment Variables 新增：
   `VITE_ENABLE_FIREBASE=1`、`VITE_FIREBASE_API_KEY`、`VITE_FIREBASE_AUTH_DOMAIN`、
   `VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_APP_ID`、`VITE_FIREBASE_MESSAGING_SENDER_ID`，然後重新部署。
   （這些是公開的用戶端識別碼，不是密碼；安全性靠 Auth＋`firestore.rules`。仍然**不要**寫進 GitHub。）
8. 驗收：登入 → 「把本機資料移到帳號」→ 換另一台裝置登入看到同樣紀錄 → 離線插旗、上線後自動同步。

## 本機資料轉移到雲端

登入後「個人設定」會顯示訪客資料筆數與「移到帳號」按鈕（`migrateGuest()`）。
也可以在新裝置先登入，再用「匯入還原」把 JSON 備份匯入，之後會自動上傳。

## 衝突處理

每筆資料都有 `updatedAt`；同步時「較新的覆蓋較舊的」。刪除採軟刪除（`deleted=true`），
讓其他裝置也能同步到刪除。同一天同一景點的重複插旗會被擋下。

## 尚未包含（第二階段要另外決定）

- **照片雲端儲存**：Firebase Storage 新專案需要 Blaze 付費方案才能使用，所以照片目前只存在裝置，
  並包含在 JSON 備份裡。免費替代：繼續用 JSON 備份，或之後評估 Cloudflare R2 免費額度。
- 自訂旗幟圖片超過 64KB 時只存本機（`localOnly`）。
