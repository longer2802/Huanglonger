---
name: business-app-builder
description: 建置或改版「小微型商家」商業 App（記帳、營運、進銷存、廠商管理、PWA）時使用。涵蓋成熟商業 UI／UX 設計規範與 Design System、Lucide 專業圖示、多筆口語交易解析引擎、中文口語數字轉換、智慧分類與加總、廠商字典與分類記憶、防止財務重複計算、低成本低 AI 依賴原則、手機優先與 PWA 相容性測試。使用者提到記帳 App、營運儀表板、語音記帳、廠商貨款、小吃店／攤商／微型創業 App、或要把遊戲化介面改成專業商務風格時載入。
---

# 小微型商家商業 App 建置 Skill

來源：Boss Radar 2.0（`boss-radar/`）實作經驗。程式碼可直接複用：
- 解析引擎 `boss-radar/src/lib/ledger-parser.ts`、中文數字 `src/lib/num.ts`、分類字典 `src/lib/categories.ts`
- 財務計算 `src/lib/finance.ts`、資料與遷移 `src/lib/store.ts`
- Design System `src/index.css`（tokens）、`src/ui/kit.tsx`（元件）、`src/ui/charts.tsx`（SVG 圖表）

## 工作順序（每次都照做）

1. 先讀現有專案：頁面、資料結構、儲存位置、部署設定。**保留原資料與有效功能**。
2. 列出 UI／UX 問題與邏輯錯誤（尤其財務定義）。
3. 先建 Design System（tokens＋元件），再改頁面；所有子頁面一起改。
4. 核心邏輯寫成純函式，先寫單元測試再接 UI。
5. 資料結構升級一律「新 key＋遷移函式＋保留舊資料」，不做破壞性修改。
6. 跑：單元測試 → 整合測試 → typecheck → lint（0 warning）→ build → Playwright 手機模擬（iPhone＋Android）。
7. 新分支提交 → Preview 部署 → **等使用者驗收才合併／上正式環境**。

## 核心原則（細節見 references）

| 主題 | 原則 | 參考 |
|---|---|---|
| 視覺 | 米白底、深墨綠主色、石墨灰文字；無霓虹、無 Emoji、無遊戲化；重要數字放大 | `references/design-system.md` |
| 圖示 | 只用 `lucide-react`，圖示一定搭配繁中文字 | `references/design-system.md` |
| 解析 | 規則式、可測試；不確定就標「待確認」，絕不猜 | `references/parsing-engine.md` |
| 數字 | 三千五、一萬兩千、兩萬三、一千零五十、2萬2、1.8萬 | `references/parsing-engine.md` |
| 財務 | 結餘≠淨利；應付付清不重複計成本；損耗獨立；非營業金流另計；沒庫存不算利潤 | `references/finance-rules.md` |
| 成本 | 不加付費 API、不綁信用卡；本機儲存優先；語音用瀏覽器內建 | `references/low-cost.md` |
| 測試 | 手機 390px、iOS/Android 模擬、語音 mock、離線、儲存失敗重試、重複點擊 | `references/pwa-testing.md` |

## 必守規則

- 不確定的分類或金額 → `pending` 待確認，阻擋儲存，請使用者補上或刪除。
- 批次儲存要有 `batchId` 防重複；儲存失敗保留輸入並可重試；整批成功或整批不寫。
- 使用者修正分類可「記住」：廠商存在廠商資料（常用分類），其他存在分類記憶規則。
- 任何破壞性資料修改、額外付費、正式環境部署，先取得使用者同意。
- 回報時明確列出：改了什麼、前後差異、檔案、測試數字、未解決問題、成本、分支與預覽網址。
