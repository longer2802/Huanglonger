# 移動叫號機（原：艾格熊智慧叫號機 Egg Grove Call）

艾格森蛋餅 Egg Grove 的取餐叫號系統。**店員用自己的手機叫號，店內電視／平板／電腦即時顯示號碼並語音播報**。用網址就能使用，不需要下載 App，可加入主畫面（PWA）。

> 小森林的早安，森間的蛋香日常

## 目前狀態（請先看）

| 項目 | 狀態 |
|---|---|
| 叫號、事件佇列、語音播報、真人錄音、看板、遙控器、紀錄、設定、廣告輪播、配對、安全規則 | ✅ 完成，自動化測試通過（見下方「測試結果」） |
| 本機 Demo 模式 | ✅ 沒有 Firebase 設定時自動使用。**只在同一個瀏覽器的分頁之間同步**，畫面上有明確標示，不是跨裝置同步 |
| 雲端跨裝置同步（Firebase） | ⏳ **尚未連接**。程式與安全規則已完成並在 Firebase Emulator 測試通過，需要你在 Firebase 主控台完成下面 5 個步驟 |
| 實機驗證（iPhone Safari、Android Chrome、電視瀏覽器的實際聲音） | ⏳ **尚待實機驗證**。自動化測試用的是無頭瀏覽器，語音以假的語音引擎代替 |

## 頁面

| 網址 | 用途 | 誰可以用 |
|---|---|---|
| `/` | 系統入口 | 所有人 |
| `/remote` | 手機叫號遙控器 | 店員、管理者 |
| `/display` | 顧客取餐看板（電視／平板） | 顯示看板、管理者 |
| `/settings` | 營業設定、裝置配對、成員、廣告 | 管理者 |
| `/voice` | 語音設定、真人錄音中心 | 管理者 |
| `/history` | 每日叫號紀錄與統計 | 店員、管理者 |
| `/status` | 顧客公開取餐查詢 | 任何人（不用登入，只看得到號碼） |

## 連接 Firebase（免費 Spark 方案）

> 我（Claude）在這個環境沒有你的 Firebase 權限，無法替你建立專案或改名。以下步驟需要你在 Firebase 主控台操作，約 10 分鐘。

1. **建立或沿用專案**：到 https://console.firebase.google.com/
   - 可以建立新專案；或沿用一個**確定沒有在使用**的舊專案，在「專案設定 → 一般 → 專案名稱」改成「Egg Grove Call」。（只能改顯示名稱，專案 ID 不會變，不影響使用。）
   - 本系統的資料全部放在資料庫的 `egc/` 底下，不會動到其他資料；但**同一個專案的 Realtime Database 安全規則只有一份**，若舊專案的 Realtime Database 有其他 App 在用，請不要沿用，改建新專案。
   - 不需要升級 Blaze 付費方案。
2. **Realtime Database**：建置 → Realtime Database → 建立資料庫（地區選 `asia-southeast1` 新加坡）→ 以「鎖定模式」開始。
3. **安全規則**：Realtime Database → 規則 → 把本專案 `database.rules.json` 的內容整個貼上 → 發布。（或用 `npx firebase deploy --only database --project 你的專案ID`）
4. **登入方式**：建置 → Authentication → 開始使用 → 登入方式 → 啟用「Google」與「匿名」。設定 → 授權網域 → 加入你的 Vercel 網址（例如 `egg-grove-call.vercel.app`）。
5. **網頁應用程式設定**：專案設定 → 一般 → 你的應用程式 → 新增網頁應用程式 → 複製 `firebaseConfig`，填到 Vercel 專案 → Settings → Environment Variables：

   | 變數 | 來源 |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | apiKey |
   | `VITE_FIREBASE_AUTH_DOMAIN` | authDomain |
   | `VITE_FIREBASE_DATABASE_URL` | databaseURL（步驟 2 建立後才會有） |
   | `VITE_FIREBASE_PROJECT_ID` | projectId |
   | `VITE_FIREBASE_APP_ID` | appId |

   這些是公開的用戶端設定（不是密碼），真正的權限由安全規則把關；仍建議放在 Vercel 環境變數，不要寫進 GitHub。設定好後重新部署。

**第一次使用**：老闆本人打開網站 → 用 Google 登入 → 按「我是店主，認領這家店」。店主只能認領一次，之後無法被別人搶走。

## 用 Firebase App Hosting 自動建置（Blaze 方案，不用終端機）

1. Firebase 主控台 → 升級 **Blaze**（綁信用卡）。建議到 Google Cloud「帳單 → 預算與快訊」設一個每月 NT$100 的預算提醒（提醒不會自動停止服務）。
2. 建置 → **App Hosting** → 開始使用 → 連結 GitHub，選 `longer2802/Huanglonger`。
   - 應用程式根目錄：`egg-grove-call`
   - 上線分支：`claude/boss-radar-v2`
   - 自動推出：開啟（之後推送新程式就會自動重新建置）
3. 建立後端後，到後端的「設定 → 環境」新增 5 個變數：`VITE_FIREBASE_API_KEY`、`VITE_FIREBASE_AUTH_DOMAIN`、`VITE_FIREBASE_DATABASE_URL`、`VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_APP_ID`，然後重新推出一次。
4. Authentication → 設定 → 授權網域，加入 App Hosting 給的網址（`…hosted.app`）。

`apphosting.yaml` 已設定沒人使用時縮到 0 台、最多 2 台，避免費用失控。一家早餐店的流量通常落在 App Hosting／Cloud Run 的免費額度內，但 Blaze 方案超過額度就會收費。

## 手機與電視配對教學

1. 電視（或平板、筆電）打開 `https://你的網址/display`，按「這台裝置申請配對（不需帳號）」→ 輸入裝置名稱（例如「櫃台電視」）→「產生配對碼」，畫面出現 **6 位數配對碼**與 QR Code。
2. 店主用手機登入後：
   - 掃描電視上的 QR Code，或
   - 打開「系統設定 → 裝置配對」輸入 6 位數。
3. 確認裝置名稱是眼前那台，角色選「顯示看板」→「核准」。電視畫面會自動進入看板。
4. 店員手機一樣：打開 `/remote` → 申請配對 → 店主核准時角色選「店員」。
5. 電視按大按鈕「**開始營業／啟用語音**」（瀏覽器規定要先點一下才能發出聲音）。之後畫面保持開著即可。

安全性：配對碼 10 分鐘內有效、核准後立即作廢；**配對碼本身不能授權**，一定要由已登入的管理者核准，權限由資料庫安全規則在伺服器端檢查（不是靠前端 PIN 碼或網址）。

**多台看板**：店內只要一台負責發聲。其他看板在開始畫面取消勾選「這台負責語音播報」即可只同步畫面。主要裝置離線超過 20 秒，另一台勾選的看板會自動接手；也可以在「系統設定 → 顯示看板」手動指定。

**電視瀏覽器**：很多電視內建瀏覽器不支援語音或錄音播放（看板開始畫面會檢查並列出）。**建議用筆電或迷你電腦，透過 HDMI 接到電視，用 Chrome 開看板網址**。

## 自訂真人錄音教學

1. 管理者打開「語音設定」→ 語音包「新增」（可選阿榮店長版、艾格熊可愛版、親子童聲版、節慶限定版，或自訂名稱）。
2. 依序錄 15 個片段：開場語音、零～九、十、百、號、結尾語音。每個片段按「開始錄音」→ 念完按「停止錄音」，會自動播放試聽。
   - 系統會自動裁切頭尾靜音、統一音量，並轉成 **WAV**（Safari 錄的 mp4、Chrome 錄的 webm 都會轉，電視端都能播放）。
   - 也可以「上傳」現成音檔。
3. 例：058 = 開場＋五＋十＋八＋號＋結尾；105 = 開場＋一＋百＋零＋五＋號＋結尾。可以用「整組試播」檢查。
4. 想讓特定號碼更自然，可以錄「完整號碼」（例如直接念「五十八號」），會優先使用。
5. **一次錄一整串**：在「一次錄一整串號碼」設定從 1 到 100，按開始後依序念「一號、二號……一百號」，每個號碼之間停約 1 秒。錄完會依停頓自動切成 100 段，可逐段試聽、切開、合併或刪除，確認後存成 1～100 號的完整號碼錄音。也可以上傳一段事先錄好的音檔，或分批錄（1～50、51～100）。
5. 播報方式選「真人錄音」並選擇語音包（或「每次隨機」）→ 儲存。
6. **讓電視也有錄音**（錄音預設只存在錄音的那支手機）：
   - 方法一（免費、離線）：「匯出」→ 把檔案傳到電視那台電腦 → 在電視的語音設定頁「匯入語音包」。
   - 方法二：「上傳到雲端」→ 看板自動下載。存在 Realtime Database（免費額度內），不使用需要付費方案的 Cloud Storage。
7. 錄音缺片段時會自動改用系統語音，看板會提示。

## 叫號規則

- 號碼 001～999，三位數顯示。「下一號」會跳過今天這一輪已叫過的號碼。
- 可以跳號：051 → 053 → 055 → 回頭叫 052。指定叫號預設**不會**改變「下一號」的順序（可在設定中改）。
- 重新叫號只會再播一次，不會新增一筆待取餐、不會算成新訂單。
- 叫到 999 會跳出確認視窗，確認後才從起始號碼開始新的一輪，不會自動循環。
- 每天（台北時間）自動重新計號；手動「每日重新開始」需要二次確認，歷史紀錄全部保留。重新整理頁面不會讓號碼歸零。
- 紀錄頁分開顯示「叫號事件」「不同取餐號碼」「完成取餐」「重複叫號」，**不把叫號次數當成訂單數**。

## 同步與播報設計

- 每次叫號是一筆**事件**（不是只改一個 currentNumber），有流水序號、狀態（等待播報 → 播報中 → 已播報／播報失敗／已取消）與時間。
- 號碼由資料庫 **Transaction** 配發，多支手機同時按也不會重複；看板一次只播一筆，依序號播，不會重疊、跳號，畫面和語音一致。
- 看板重新整理不會重播已播過的號碼；播到一半的那筆會重新排入。
- 斷線時遙控器停用叫號按鈕並提示，避免恢復連線後突然大量播報；超過設定時間（預設 180 秒）還沒播的叫號會標成「過期」不補播，遙控器可一鍵重叫。
- 看板的聲音沒有啟用或被瀏覽器封鎖時，看板顯示大按鈕，遙控器也會出現紅色提醒。

## 資料庫結構（Realtime Database）

```
egc/
  public/{storeId}                 顧客查詢頁的公開資料（目前號碼、待取餐號碼）— 任何人可讀
  stores/{storeId}/
    meta/owner                     店主 uid（只能認領一次）
    members/{uid}                  { role: admin|staff|display, name, addedAt }
    settings                       店名、營業時間、號碼規則、語音、廣告設定
    counter                        叫號計數器（Transaction）：businessDate、lastSeq、lastNumber、cycle、called、paused、open
    events/{YYYY-MM-DD}/{序號}     叫號事件：eventId、storeId、businessDate、sequence、number、type、createdAt、createdBy、
                                   status、startedAt、completedAt、retryCount、playedBy、receivedAt、reason
    pickups/{YYYY-MM-DD}/c{輪}_{號}  待取餐：number、firstCalledAt、lastCalledAt、recallCount、status、pickedAt
    devices/{deviceId}             看板在線狀態、聲音是否啟用
    primary                        主要播報裝置租約 { deviceId, uid, heartbeatAt }
    pairing/{6位數}                配對請求（10 分鐘）
    ads/{id}                       廣告圖片（縮小後的 data URL）
    voicepacks/{id}                （選用）雲端語音包
```

`storeId` 第一版固定為 `egg-grove`，架構已預留多店家（每家店資料完全隔離，安全規則測試涵蓋）。

## 開發

```bash
npm install
npm run dev            # 本機開發（沒有 .env 時是本機 Demo）
npm run build
npm run test           # 單元測試
npm run test:emu       # Firebase Emulator：同步、併發、安全規則、跨店隔離
npm run e2e            # Playwright：本機 Demo + Emulator 跨裝置
```

Emulator 需要 Java。網址加 `?demo=1` 可在有雲端設定時強制使用本機 Demo。

## 測試結果

| 驗收項目 | 結果 | 測試 |
|---|---|---|
| 1. 手機叫 001，看板同步並播報 | ✅ | e2e demo、e2e cloud（兩個獨立瀏覽器） |
| 2. 連續快速叫 10 次不漏號、不重疊 | ✅ | e2e demo、emu（同時最多 1 筆在播） |
| 3. 多支手機同時按下一號不重複 | ✅ | emu：3 支手機各同時按 5 次 → 1～15 不重複 |
| 4. 指定跳號 | ✅ | unit、emu、e2e |
| 5. 重新叫號不增加新訂單 | ✅ | unit、emu、e2e |
| 6. 001～999 中文讀音 | ✅ | unit（全部 999 個） |
| 7. 真人錄音完整組合播報 | ✅ | unit（片段規則）、e2e（上傳 15 片段後看板以錄音播報） |
| 8. 語音包跨裝置匯入 | ✅ | e2e（匯出後在全新瀏覽器資料匯入） |
| 9. 看板重新整理不重播 | ✅ | emu、e2e demo、e2e cloud |
| 10. 短暫斷線後恢復 | ✅ | e2e cloud（離線時停用、恢復後正常）、emu（過期不補播） |
| 11. 非授權使用者不能叫號 | ✅ | emu 安全規則、e2e cloud |
| 12. 完成取餐後從看板移除 | ✅ | unit、e2e |
| 13. 廣告播放中有新叫號立即中斷 | ✅ | e2e demo |
| 14. 重置後保留歷史紀錄 | ✅ | emu、e2e |
| 15. 兩台看板只有主要裝置發聲 | ✅ | emu（含主裝置離線後接手）、e2e cloud |
| 16. 音訊被封鎖時遙控器收到提醒 | ✅ | emu、e2e demo |
| 17. 手機直式沒有水平捲動 | ✅ | e2e（375、390 寬） |
| 18. 安全規則與跨店隔離 | ✅ | emu（未登入、匿名、看板、店員、別家店管理者） |
| iPhone／Android／電視實際發聲、麥克風錄音、螢幕常亮、加入主畫面 | ⏳ 尚待實機驗證 | 自動化測試無法驗證真實喇叭與麥克風 |

## 免費方案與可能的成本

全部使用免費方案，**目前沒有任何需要付費的功能被啟用**：

| 服務 | 用途 | 免費額度 | 會不會產生費用 |
|---|---|---|---|
| Firebase Realtime Database（Spark） | 叫號同步 | 1 GB 儲存、每月 10 GB 下載、100 個同時連線 | 一家早餐店遠低於額度。超過時 Spark 方案會停止服務而不是收費 |
| Firebase Authentication | Google 與匿名登入 | 免費 | 不會 |
| Web Speech API、Web Audio、MediaRecorder、IndexedDB | 語音、錄音 | 瀏覽器內建 | 不會；不使用任何付費 AI 或語音 API |
| Vercel Hobby | 預覽網站 | 免費 | 不會；但 **Vercel Hobby 條款限個人非商業用途**，店內正式使用建議改用 Firebase Hosting |
| Firebase Hosting（Spark） | 正式網站（建議） | 10 GB 儲存、每月 10 GB 傳輸，可商用 | 不會；`npm run build && npx firebase deploy --only hosting --project 你的專案ID` |
| Google Fonts | 字體 | 免費 | 不會 |

**刻意沒有使用**：Cloud Storage（2024 年起新專案需綁定 Blaze 付費帳戶）— 錄音改用匯出／匯入或存在 Realtime Database；Cloud Functions（需要 Blaze）— 權限改由安全規則在伺服器端驗證。

**注意**：廣告圖片與雲端語音包存在資料庫裡，每台看板開啟時會下載一次。建議圖片 12 張以內（已自動縮小到 1280px）。
