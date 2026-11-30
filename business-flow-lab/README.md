# 創業營運流程模擬器（Business Flow Lab）｜AI 數位森林

> 在開店之前，先讓流程跑一次。

這是一個純前端的營運流程模擬器，用來看「工作站、人力、設備和客流」放在一起時，一整天會發生什麼事。
它在瀏覽器裡跑離散事件模擬，不需要後端、不呼叫任何 AI API，也不需要 API Key。

## 功能
- **01 數據參數設定**：提供 7 種產業範本，可設定 1～10 個工作站（標準/最短/最長秒數、設備數、每單人數、等候區容量、移動時間、警戒值）。客流可用 30 或 60 分鐘時段，搭配平均、隨機或瞬間爆單三種進單方式。人員可設成固定崗位或機動支援，ID 不可重複。人數超過總人數時會擋下開始模擬。
- **02 動態營運模擬**：環形 SVG 流程圖，以顏色標示狀態，並顯示排隊、移動和阻塞中的訂單。提供開始、暫停、繼續、停止、重新、單步、快速完成，倍速可選 1/5/10/30/60/300/600 倍。時間軸可以拖曳回放，即時儀表板涵蓋訂單、人員、工作站和財務。
- **04 工作區規劃**：設定場地寬、深與最小走道寬，擺放 33 種內建機具或自訂尺寸機具，支援拖曳、旋轉、複製。可依工作站順序與設備數產生建議配置，並檢查重疊、超出場地和過窄的走道。動線距離以每秒 1 公尺換算成移動秒數，可一鍵套用到模擬，平面圖可下載成 SVG。
- **03 全天營運分析**：全天報表與 8 張圖表。依規則做診斷，每一條都附數據證據。可「複製目前方案並調整參數」來比較方案，不同方案使用同一個種子與同一串進單序列。另外可匯出 CSV、列印，以及新增、複製、刪除專案和匯入匯出 JSON。資料存在 LocalStorage。

## 模擬引擎（src/engine）
- 以二元堆積作為事件佇列推進虛擬時鐘。訂單依序經過每一站，每站同時受設備數和可用人員數限制。
- 下一站等候區滿了，訂單會停在原站並佔住設備（阻塞），但會先放開人員。
- 機動支援人員只在自己的站沒事做時才去支援其他站。
- 亂數由種子決定（mulberry32），進單與作業秒數使用互相獨立的亂數串。因此改變人力不會改變進單序列，方案之間可以公平比較。
- 動畫和模擬是分開的：模擬先完整算完，畫面只從紀錄讀取時間 t 的狀態，所以倍速不影響結果。

## 開發
```bash
npm install
npm run dev          # http://localhost:5173
npm test             # 引擎單元測試（vitest）
npm run typecheck
npm run build        # 輸出 dist/（靜態網站）
npm run build:single # 輸出 dist-single/index.html（單一 HTML，可下載離線用）
node tests/e2e-mobile.cjs http://localhost:5173/ screenshots   # 手機版實機操作測試（Playwright，需先 npm run dev）
node tests/e2e-layout.cjs http://localhost:5173/ screenshots   # 工作區規劃實機操作測試（手機＋電腦）
npx vite-node scripts/breakfast-report.ts                        # 印出早餐店範例全天數據與改善方案比較
```

## 部署到 Vercel
1. 在 Vercel 匯入這個 GitHub repo，將 **Root Directory** 設為 `business-flow-lab`。
2. Framework Preset 選 **Vite**，Build Command 用 `npm run build`，Output Directory 用 `dist`。
3. 按 Deploy。這是純靜態網站，不需要任何環境變數。

也可以用 CLI：在 `business-flow-lab` 目錄執行 `npx vercel --prod`。
