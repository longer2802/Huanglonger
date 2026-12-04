# 部署（全部免費方案）

`npm run build` 產生的 `dist/` 是純靜態網站，可放在任何免費靜態主機。所有資料存在使用者的瀏覽器，不需要後端。

## 目前已部署
- Base44：程式碼放在 Base44 app 的 `src/crm/`，以免費的檔案上傳與部署 API 發佈（未使用 Base44 AI 建構額度）。正式網址：https://smart-crm-2521b23b.base44.app 。更新流程：write-batch 上傳 → 建立檢查點並確認 build_error 為空 → deploy → 以 `BASE=<網址> node e2e/*.e2e.cjs` 驗證。

## 其他免費選項（擇一）
| 平台 | 步驟 |
|---|---|
| GitHub Pages | 把 `dist/` 推到 `gh-pages` 分支，或用官方 Pages Action；本專案 `base: "./"`，子路徑也能運作 |
| Cloudflare Pages | 連接 GitHub，Build command `npm run build`，Output `dist` |
| Netlify | 同上，免費方案即可 |

注意：
- 必須是 **HTTPS**，Service Worker 與「加入主畫面」才會運作。
- 每個網址（網域）的資料是分開的；換網址等於換一個空資料庫，請先匯出備份再到新網址還原。

## 加入主畫面
- Android Chrome：選單 →「加到主畫面」或「安裝應用程式」。
- iPhone Safari：分享 →「加入主畫面」。

## Firebase（雲端同步、多人）— 尚未啟用

**為什麼沒做完**：需要用你自己的 Google 帳號建立 Firebase 專案並提供設定值，這屬於帳號授權，必須由你操作。

已準備：
- `firestore.rules`：依工作空間成員與角色限制讀寫、禁止硬刪除、禁止修改 ownerId／workspaceId、禁止用戶端升級方案、限制單筆大小（避免塞入 Base64 圖片）。**尚未在真實 Firebase 專案上測試。**
- 所有資料都有 workspaceId、ownerId、version、deletedAt、syncStatus，可直接對應 Firestore 路徑 `/workspaces/{wsId}/{collection}/{id}`。
- 資料存取集中在 `src/lib/db.ts`，接 Firestore 時只需替換它的實作。

啟用步驟（免費 Spark 方案）：
1. 到 Firebase Console 建立專案，**不要升級 Blaze**（Spark 方案不需信用卡）。
2. 啟用 Authentication（Email 或 Google 登入）與 Cloud Firestore。
3. 部署規則：`firebase deploy --only firestore:rules`。
4. 把 Web App 設定值（apiKey 等，屬公開設定）放到 `.env.local`（已在 .gitignore），提供給開發者實作 Firestore 版 `db.ts`。
5. 照片仍存在本機；若要跨裝置同步照片需要 Cloud Storage，Spark 方案有容量上限，建議先維持本機。

Spark 免費額度（以 Firebase 官方公告為準）：每天約 5 萬次讀取、2 萬次寫入、1 GB 儲存，個人業務使用通常足夠。

## 替代方案（不用雲端）
- 跨裝置：在 A 裝置「匯出完整備份」→ 傳到 B 裝置 →「還原備份」（合併）。
- 手機提醒：匯出 .ics 到手機行事曆。
