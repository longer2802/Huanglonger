---
name: business-app-builder
description: 建置或改版「小微型商家」商業 App（損益兩平、每日營運目標、記帳、營運、廠商、PWA）時使用。涵蓋產品定位守則（損益兩平與每日動態目標優先、功能減法）、損益兩平與動態目標分攤引擎、成熟商業 UI／UX 設計規範與 Design System、Lucide 專業圖示、多筆口語交易解析引擎、中文口語數字轉換、智慧分類與加總、廠商字典與分類記憶、防止財務重複計算、低成本低 AI 依賴原則、手機優先與 PWA 相容性測試。使用者提到記帳 App、營運儀表板、語音記帳、廠商貨款、小吃店／攤商／微型創業 App、或要把遊戲化介面改成專業商務風格時載入。
---

# 小微型商家商業 App 建置 Skill

來源：Boss Radar 3.0（`boss-radar/`）實作經驗。

## 產品定位（最優先，避免改版偏離）

Boss Radar 是「**損益兩平計算與每日動態營運目標管理工具**」，不是會計軟體或 ERP。
記帳只是取得營收數據的手段。驗收標準：老闆打開 5 秒內知道今天要賣幾份、要多少營業額、經營是否健康。
介面只保留四頁：營運首頁、每日紀錄、損益試算、基本設定。新功能優先做減法。
完整規格與公式：`boss-radar/docs/PRODUCT.md`、`references/breakeven-engine.md`。

程式碼可直接複用：
- 損益兩平引擎 `boss-radar/src/lib/breakeven.ts`（monthPlan、simulate、營業日、國定假日 `holidays.ts`）
- 解析引擎 `boss-radar/src/lib/ledger-parser.ts`、中文數字 `src/lib/num.ts`、分類字典 `src/lib/categories.ts`
- 資料與遷移 `src/lib/store.ts`（損益模型月快照、臨時公休、今日結帳）；`src/lib/finance.ts` 為 V2 舊財務分析，UI 已不使用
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
| 定位 | 損益兩平＋每日動態目標優先；記帳只是輸入；功能減法 | `references/breakeven-engine.md` |
| 目標 | 今日目標是快照；結帳後才重新分攤；從累計值重算不疊加差額；無效設定不出現 NaN | `references/breakeven-engine.md` |
| 視覺 | 米白底、深墨綠主色、石墨灰文字；無霓虹、無 Emoji、無遊戲化；重要數字放大 | `references/design-system.md` |
| 圖示 | 只用 `lucide-react`，圖示一定搭配繁中文字 | `references/design-system.md` |
| 解析 | 規則式、可測試；不確定就標「待確認」，絕不猜 | `references/parsing-engine.md` |
| 數字 | 三千五、一萬兩千、兩萬三、一千零五十、2萬2、1.8萬 | `references/parsing-engine.md` |
| 財務 | 進貨＝變動成本不另扣；固定成本內支出不另扣；只有模型外費用提高目標；非營業金流另計 | `references/breakeven-engine.md`、`references/finance-rules.md` |
| 成本 | 不加付費 API、不綁信用卡；本機儲存優先；語音用瀏覽器內建 | `references/low-cost.md` |
| 測試 | 手機 390px、iOS/Android 模擬、語音 mock、離線、儲存失敗重試、重複點擊 | `references/pwa-testing.md` |

## 必守規則

- 不確定的分類或金額 → `pending` 待確認，阻擋儲存，請使用者補上或刪除。
- 批次儲存要有 `batchId` 防重複；儲存失敗保留輸入並可重試；整批成功或整批不寫。
- 使用者修正分類可「記住」：廠商存在廠商資料（常用分類），其他存在分類記憶規則。
- 任何破壞性資料修改、額外付費、正式環境部署，先取得使用者同意。
- 回報時明確列出：改了什麼、前後差異、檔案、測試數字、未解決問題、成本、分支與預覽網址。
