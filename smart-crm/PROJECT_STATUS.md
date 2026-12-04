# PROJECT_STATUS — Smart CRM

最後更新：2026-12-04

## 測試結果（本次全部重新執行）
| 項目 | 結果 |
|---|---|
| TypeScript typecheck（`tsc -b`） | 通過，0 錯誤 |
| ESLint（`--max-warnings 0`） | 通過 |
| 單元＋整合測試（vitest + fake-indexeddb） | 5 檔、55 項全部通過（含預設標籤／階段／類別與規格逐字比對） |
| Production build | 通過 |
| e2e smoke（Playwright，iPhone 13 寬度） | 25／25 通過：所有頁面可開、無水平溢出、客戶 8 分頁、無 JS 錯誤 |
| e2e flow（核心流程） | 27／27 通過 |
| e2e offline（Service Worker） | 4／4 通過：斷網重新整理仍可開啟、離線提示、恢復連線提示消失 |

## Base44 版本（app 6b1241a67ee0bfd32521b23b）
- 全部程式碼（lib 17 檔、元件、App、樣式、24 個頁面）已以免費 write-batch API 上傳到 `src/crm/`；未使用 Base44 AI 額度。
- 檢查點 `6b1267283b88287f348025ec` 建置成功（build_error 為空）。
- 經使用者確認後已正式發佈：**https://smart-crm-2521b23b.base44.app**（2026-12-04，檢查點 `6b1267283b88287f348025ec`）；App 圖示已設定。
- 正式網址實測（`BASE=https://smart-crm-2521b23b.base44.app/`）：smoke 25／25、flow 27／27、offline 4／4 全部通過。
- 檢查點預覽網址需要 Base44 擁有者登入（401），所以測試是在正式網址上執行。

## 階段進度
| 階段 | 狀態 |
|---|---|
| Phase 1 核心 MVP | ✅ 完成（架構、手機導覽、IndexedDB、客戶 CRUD、ABCD、定聯計算、聯繫紀錄、今日任務、首頁戰情室） |
| Phase 2 業務流程 | ✅ 完成（八階段看板、銷售機會、六階段服務、行事曆、任務整合、ICS） |
| Phase 3 商品與媒合 | ✅ 完成（商品庫、照片、本機 OCR、優劣分析表、2–4 項比較、標籤管理、雙向推薦） |
| Phase 4 經營分析 | ✅ 完成（人脈圖、轉介、四類報表含公式、CSV 匯入匯出、備份還原） |
| Phase 5 雲端與商業化 | ⚠️ 部分：PWA 安裝✅、部署文件✅、方案欄位預留✅、`firestore.rules` 草稿✅；**Firebase Auth／Firestore 同步未實作**（見下方） |

## 驗收清單對照（規格第二十二節）
| # | 項目 | 驗證方式 |
|---|---|---|
| 1–3 | A 7 天、B 14 天、C/D 月底／閏年／跨年 | 單元 `contact.test.ts` |
| 4–5 | 有效聯繫更新、未接電話不重置 | 單元＋e2e flow |
| 6 | 改等級更新任務、保留歷程 | 單元＋e2e flow |
| 7 | 不重複定聯任務 | 單元 `store.test.ts`（key 唯一） |
| 8–9 | 多筆銷售機會／服務案件 | e2e flow、單元 |
| 10–12 | 標籤更新重算、硬性排除、缺預算不給滿分 | 單元 `recommend.test.ts` |
| 13–14 | 照片儲存、重新整理資料不消失 | e2e flow（reload 後驗證） |
| 15 | CSV 錯誤與重複辨識 | 單元＋e2e flow |
| 16 | 不同使用者不可越權 | 單元（資料存取層 `canRead`）；**雲端 Rules 未在真實 Firebase 測試** |
| 17 | 拒絕行銷停止定聯、服務照常 | 單元＋e2e flow |
| 18 | 不重複計算成交金額 | 單元＋e2e flow |
| 19 | 手機無橫向溢出 | e2e smoke（每頁檢查） |
| 20 | 備份還原完整（含照片） | e2e flow |
| 21 | 離線提示 | e2e offline（離線可開啟＋橫幅）；「同步失敗」提示需等雲端同步實作 |
| 22 | 主要按鈕可操作 | e2e smoke／flow 實際點擊 |

## 尚未完成／限制（原因與替代方案）
1. **Firebase 登入與雲端同步**：需要你用自己的 Google 帳號建立 Firebase 專案（帳號授權，必須由你操作）。替代：資料存在本機 IndexedDB；跨裝置用「匯出備份 → 還原」。準備好專案設定值後，只需替換 `src/lib/db.ts`。步驟見 `docs/DEPLOYMENT.md`。
2. **團隊多人權限**：依賴雲端版。資料欄位與 `firestore.rules` 已預留角色；「團隊管理」頁如實說明目前為單人版。
3. **背景推播（Web Push）**：需推播伺服器，iOS 限制多。替代：App 內提醒、圖示徽章、匯出 .ics 到手機行事曆。
4. **農曆節日**：未自動產生，用自訂待辦。
5. **照片跨裝置同步**：照片只存本機（不放 Firestore、不需付費 Storage）；備份檔會包含照片。
6. **OCR**：只擷取文字，辨識結果需人工確認；第一次使用要下載約 10 MB 語言檔（之後離線快取）。

## 已知問題
- 無。

## 下一步
- 使用者提供 Firebase（Spark 免費）專案設定後，實作 Firestore 版 `db.ts`、登入、同步狀態與衝突處理，並以 Firebase Emulator 測試 Rules。
