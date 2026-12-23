# 長輩安心照護管家

分隔兩地、共同照護長輩的台灣家庭用的手機 PWA。看診、用藥、開銷分攤、緊急聯絡集中在一處，兄弟姊妹即時同步，並可一鍵產出「長輩最新現況交接卡」貼到 LINE 家庭群組。

## 技術架構

- 前端：Next.js 15（App Router）＋ React 19 ＋ TypeScript ＋ Tailwind CSS 4，PWA（manifest＋Service Worker，可加入主畫面）
- 登入：Firebase Authentication（Google 登入）
- 資料：Cloud Firestore 即時同步（含離線快取）
- 部署：Vercel
- 費用：Firebase 免費方案（Spark）、Vercel 免費方案（Hobby）即可，不需綁信用卡

沒有填 Firebase 金鑰時，App 自動進入「本機預覽模式」：功能完整可試用，資料只存在該瀏覽器，畫面上方會提示並連到設定說明（`/setup`），不會白畫面。

## 功能

| 分頁 | 內容 |
| --- | --- |
| 總覽 | 長輩名片（年齡、血型、過敏醒目紅底、慢性病、主要醫院醫師）、**回診倒數置頂**、**一鍵產出交接現況**、近期病況、用藥／待分攤摘要、家人與邀請 |
| 看診用藥 | 看診紀錄（日期、醫院、科別、醫師、診斷、醫囑、下次回診、陪同家人）；目前用藥（藥名、用途、劑量、早／中／晚／睡前／需要時、注意事項、停藥標記）與一天的吃藥時段總表 |
| 開銷分攤 | 依月份：本月總開銷、誰墊付最多、各家人未結清／待收、每人應攤、逐人或一鍵標記已結清、產出 LINE 分攤提醒 |
| 緊急備援 | 119 一鍵直撥、緊急聯絡人（`tel:` 一鍵直撥）、臨時誰能支援、健保卡／身分證／保單／備藥放置位置 |

每筆資料都會記錄「哪位家人、什麼時候」更新，並由安全規則強制（不能冒用別人名義、時間必須是伺服器時間）。

## Firebase 設定步驟

1. 到 [Firebase Console](https://console.firebase.google.com/) 建立專案（Google Analytics 可關閉）。
2. **Authentication** → 開始使用 → 登入方式 → 啟用 **Google**。
   再到 Authentication → 設定 → **授權網域**，新增你的 Vercel 網址（例如 `xxx.vercel.app`）。
3. **Firestore Database** → 建立資料庫 → 位置選 `asia-east1`（台灣）→ 正式版模式。
4. Firestore → **規則**：貼上本專案的 [`firestore.rules`](./firestore.rules) 全文 → 發布。
5. 專案設定 → 一般 → 你的應用程式 → 新增**網頁應用程式**，複製 `firebaseConfig` 的 6 個值。
6. 填到 Vercel 的環境變數（下表），重新部署。

### Vercel 環境變數

| 名稱 | 對應 firebaseConfig |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | apiKey |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | authDomain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | projectId |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | storageBucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | messagingSenderId |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | appId |

Production 與 Preview 都要勾選。這些是公開的網頁識別碼（會出現在瀏覽器裡），不是密碼；真正保護資料的是 Firestore 安全規則。本機開發時複製 `.env.example` 為 `.env.local` 填入。`NEXT_PUBLIC_FIREBASE_EMULATOR` 只給自動化測試使用，正式環境不要設定。

## 安全規則重點（`firestore.rules`）

- 家庭文件 `families/{id}` 與其下的 `visits`、`meds`、`expenses`、`contacts`、`backups`：只有 `memberUids` 陣列內的登入者能讀寫。
- 加入家庭：非成員只能「把自己加進 `memberUids`」，且必須出示正確的邀請碼；不能順便加別人、不能改其他欄位。
- 成員不能增減其他成員、不能改別人的名字、不能改邀請碼、不能刪除整個家庭。
- 邀請碼 `invites/{code}`：登入者只能用完整的碼查詢單筆，不能列出全部；只有該家庭成員能建立。
- 每次寫入必須帶 `updatedBy.uid == 自己` 且 `updatedAt == 伺服器時間`。

## 資料結構

```
families/{familyId}
  name, inviteCode, memberUids[], members{uid: {name, photo}}, guests[{id, name}], profile{...}
  updatedBy{uid, name}, updatedAt
  visits/{id}    date, hospital, dept, doctor, diagnosis, orders, nextDate, companion
  meds/{id}      name, purpose, dose, times[], notes, stopped
  expenses/{id}  date, item, category, amount, payer, split[], settled{personId: bool}
  contacts/{id}  name, role, phone, note
  backups/{id}   kind(support|place), title, detail, phone
invites/{code}   familyId
```

`guests` 是沒有使用 App 的家人（例如不常用手機的兄弟姊妹），只用來分攤開銷。

## 開發與測試

```bash
npm install
npm run dev            # http://localhost:3000
npm run typecheck      # TypeScript
npm run lint           # ESLint
npm test               # 分攤、交接卡、日期、邀請碼的單元測試
npm run test:rules     # Firestore 安全規則（本機模擬器，需 Java 21+）
npm run build          # production build
npm run e2e            # 手機畫面完整操作（本機預覽模式；需先 build 並 next start -p 3400）
npm run e2e:sync       # 兩位家人用不同帳號即時同步（Firebase Auth＋Firestore 模擬器）
```

測試全部使用虛構資料，不連到真正的 Firebase 專案。
