# Firebase 設定（免費 Spark 方案）

> 目前狀態：**還沒有建立 Firebase 專案。** 這個開發環境沒有登入你的 Google 帳號，我無法替你建立專案；以下步驟需要你本人操作，大約 10 分鐘。全程使用免費的 Spark 方案，**不需要綁信用卡，也不要升級 Blaze。**

## 1. 建立專案

1. 打開 <https://console.firebase.google.com/>，按「建立專案」。
2. 專案名稱例如 `travelflag`（專案 ID 由系統產生，記下來）。
3. Google Analytics：可以關閉（第一版沒有用到）。
4. 確認右下角方案顯示 **Spark（免費）**。

## 2. 新增網頁應用程式

1. 專案總覽 → 「</>」新增網頁應用程式，暱稱 `travelflag-web`。
2. **不要**勾選「同時設定 Firebase Hosting」（之後用 CLI 設定）。
3. 複製畫面上的 `firebaseConfig`，填入 `travelflag/.env`（從 `.env.example` 複製）：

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=<專案ID>.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=<專案ID>
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
```

> Firebase Web API Key 是公開的專案識別碼，本來就會出現在網頁裡，不是密碼；資料安全靠的是 Authentication 與 Firestore 安全規則。`.env` 已列在 `.gitignore`，不會被提交。

## 3. 啟用登入方式

Authentication → 開始使用 → 登入方式：

- **電子郵件/密碼**：啟用
- **Google**：啟用，選擇支援電子郵件
- 設定 → 已授權的網域：部署後確認有 `<專案ID>.web.app` 與 `<專案ID>.firebaseapp.com`（預設就有）

## 4. 建立 Firestore

1. Firestore Database → 建立資料庫 → **正式版模式**（預設全部拒絕）。
2. 位置建議 `asia-east1`（台灣）。位置建立後無法更改。
3. 安全規則**不要**在主控台手動改，用下一步的 CLI 部署 `firestore.rules`。

## 5. CLI 登入與綁定專案

```bash
cd travelflag
npx firebase login                 # 會開瀏覽器登入你的 Google 帳號
cp .firebaserc.example .firebaserc
npx firebase use --add             # 選剛建立的專案，別名 default
npx firebase deploy --only firestore:rules,firestore:indexes
```

請確認 `firebase use` 顯示的是 **TravelFlag 專案**，不要部署到其他既有的 Firebase 專案（例如 eldercare）。

## 6. 本機用 Emulator 測試（不碰正式資料）

需要 Java 25 以上。

```bash
npm run test:rules                                  # 安全規則測試
VITE_USE_EMULATORS=1 npm run dev &                   # App 連到本機 Emulator
npx firebase emulators:start --only auth,firestore --project demo-travelflag
```

## 資料結構

```
users/{uid}                       nickname, avatarFlagId
users/{uid}/flags/{flagId}        旗幟設計（JSON）
users/{uid}/flagAssets/{assetId}  ≤64KB 小圖（data URL）
users/{uid}/visits/{visitId}      插旗紀錄
users/{uid}/favorites/{id}        收藏景點
users/{uid}/achievements/{id}     成就
users/{uid}/settings/preferences  偏好設定
users/{uid}/guideHistory/{id}     導覽紀錄
```

規則：只有本人能讀寫 `users/{uid}/**`；欄位白名單、型別、長度與座標範圍檢查；其他路徑一律拒絕。
