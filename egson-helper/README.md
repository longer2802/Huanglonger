# 艾格森小幫手（LINE 官方帳號 Bot）

員工在 LINE 官方帳號「艾格森-小小妤」裡就能打卡、請假、看出勤紀錄、艾格森の小約定與獎勵活動；店長／老闆在同一個 LINE 裡審核假單、管理員工與店面、看出勤報表。

## 功能（第一階段）

| 功能 | 說明 |
|---|---|
| 員工綁定 | 員工填姓名送出 → 店長開通並指派店面、班別。老闆第一次用「管理員設定碼」綁定（只能用一次）。 |
| 打卡 | 手機定位，需在店面範圍內（預設 100 公尺）才能打卡；依固定班別自動判斷遲到（含寬限分鐘）、早退；支援跨夜班。 |
| 請假 | 需提前 N 天（預設 7 天）自己申請；不到 N 天要親自向店長說明，由店長代登記（標示「臨時」、直接核准）。 |
| 審核 | 新假單會推播給店長，可直接在 LINE 按「核准／不核准」，或到店長後台處理；結果推播給員工。 |
| 店長後台 | 假單、員工（開通、停用、權限）、出勤月報表（可匯出 Excel CSV）、補登打卡、店面與班別、制度／獎勵文章、假別與設定、建立圖文選單。 |
| 艾格森の小約定／獎勵活動 | 店長上傳圖片（每篇最多 20 張，手機端先壓縮成 1 MB 內的 JPG），文字當備註。圖片存在資料庫，用 6–12 小時有效的簽名網址顯示，只有登入小幫手的員工拿得到。 |
| 多頁訊息 | 夥伴點選單「艾格森の小約定」或「獎勵活動」（或打「小約定」「SOP」「獎勵」），聊天室回覆可左右滑的卡片：每篇一頁、第一張圖當封面、備註第一行當說明，點「打開看看」直接開那一篇。只回給已開通的夥伴。封面網址給 LINE 抓取，有效期 30–60 天。後台可用箭頭調整順序，最多 12 頁（超過時最後一頁是「看全部」）。 |
| 出勤報表・工時 | 每位夥伴一列：出勤天數、本月工時、加班時數，點開看每天上下班時間。工時＝最後一次下班卡 − 第一次上班卡；加班從班別下班時間起算，每 30 分鐘一段、超過 20 分鐘算 0.5 小時（20 分＝0.5、50 分＝1、80 分＝1.5 小時）。缺卡的那天標紅色「未打卡・補登」，店長確認後一鍵補登（自動帶入夥伴、日期、上／下班）。跨夜班補登下班卡會自動算到隔天。匯出 Excel 含工時、加班與每月合計。加班依夥伴「目前」指派的班別計算。 |
| 排班表（Firebase） | 只讀連接排班系統 schedule-shift 的 Firestore（`users/{uid}/employees`、`users/{uid}/schedules`）。店長在「員工」把每位夥伴對應到排班表上的員工。打卡依當天排班判斷遲到、早退，加班從排班的下班時間起算；一天兩段班以第一段開始、最後一段結束判斷。報表標出「有排班沒打卡」（沒請假）、「沒排班卻上班」，並顯示到今天為止的排班時數。請假時，給店長的通知與假單列表會列出那幾天的排班，提醒找人代班。排班表讀不到、夥伴沒對應、或這個月還沒排班時，改用固定班別，打卡不受影響。 |
| 進銷存 | 開發中（第三階段）。 |

## 架構

- 前端：React + Vite + Tailwind，透過 LINE LIFF 在 LINE 內開啟，以 LIFF ID token 驗證身分（後端向 LINE 驗證，不信任前端傳的 ID）。
- 後端：Vercel Functions（`api/app.ts`、`api/webhook.ts`、`api/health.ts`），區域 hnd1。
- 資料庫：Supabase `workflow-board` 專案中的 `egson_` 開頭資料表（`db/schema.sql`），以專用帳號 `egson_app` 連線，該帳號只能存取 egson_ 資料表（`db/app_role.sql`）。

## 環境變數（Vercel）

| 名稱 | 說明 |
|---|---|
| `DATABASE_URL` | egson_app 的 Supabase 連線池連線字串（sensitive） |
| `LINE_CHANNEL_SECRET` | Messaging API 頻道的 Channel secret（webhook 簽章驗證） |
| `LINE_CHANNEL_ACCESS_TOKEN` | Messaging API 的長期 Channel access token（回覆、推播、圖文選單） |
| `LINE_LOGIN_CHANNEL_ID` | LINE Login 頻道的 Channel ID（驗證 LIFF ID token） |
| `VITE_LIFF_ID` | LIFF ID（前端與選單連結使用，公開值） |
| `ADMIN_SETUP_CODE` | 老闆第一次綁定用的設定碼（至少 6 字） |
| `FIREBASE_SERVICE_ACCOUNT` | 選填。排班系統 Firebase 專案的服務帳戶金鑰 JSON 全文（sensitive）。建議另建只有「Cloud Datastore 檢視者」角色的服務帳戶，只能讀不能改 |
| `FIREBASE_UID` | 選填。排班系統登入帳號的 uid；排班系統只有一個帳號時會自動找到 |

部署後打開 `/api/health` 可檢查設定是否齊全（只顯示有沒有設定，不顯示內容）。

## 訊息費用

員工點選單、機器人回覆關鍵字都屬於「回覆」，不計入官方帳號每月免費訊息則數。會用到額度的只有主動推播：新假單通知店長、審核結果通知員工、帳號開通通知、店長代登記通知。若當月額度用完，畫面會提示「通知失敗，請另外告知」，資料仍會正常儲存。

## 測試

```bash
# 後端整合測試（需本機 Postgres，套用 db/schema.sql 與 db/app_role.sql）
TEST_DATABASE_URL=postgresql://egson_app:...@localhost:55432/egson \
TEST_ADMIN_DATABASE_URL=postgresql://postgres@localhost:55432/egson npx vitest run
# 瀏覽器端到端（iPhone 14 模擬、假定位）：先以 EGSON_DEV_AUTH=1 LINE_CHANNEL_ACCESS_TOKEN=mock 啟動 vite
BASE=http://localhost:5190 node tests/e2e/flow.cjs
```

## 尚未在實機驗證的項目

- iPhone／Android 的 LINE 內建瀏覽器定位權限詢問與精準度（已用模擬器與假定位測試）。
- LIFF 實際登入、ID token 驗證、LINE 推播與圖文選單建立（需正式金鑰，上線後由老闆實機確認）。
- 連接真正的 Firebase 排班表：測試用的是假的 Firestore 回應（驗證了金鑰簽章、查詢內容與資料解析），實際金鑰設定後要到「設定」確認顯示「已連接」。
- CSV 在 LINE 內建瀏覽器下載（建議用電腦開啟後台匯出）。
- 手機定位可被刻意偽造（改機或假定位 App）；打卡紀錄會保留距離，供店長查核。

## 注意

- 出勤紀錄依勞基法需保存 5 年，資料庫不會自動刪除；停用離職員工即可，不要刪除。
- 病假、喪假等法定假別，依法不得只因未提前申請而拒絕，請由店長代登記。
