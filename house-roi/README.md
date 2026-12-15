# 房產投資雷達 House ROI

> 用數據找到房產的投資價值。（品牌：AI 數位森林）

台灣房地產投資試算工具。首頁為投資儀表板；「行情」有 OpenStreetMap 行政區房價中位數地圖（內政部實價登錄，可線上更新最近 4 季合併或自訂交易年月區間）；右上角可切換「初學者」（中間分頁為房貸試算，簡易月付計算）與「投資者」（中間分頁為投資試算，7 步流程：輸入區域物件→銀行貸款試算→現金流分析→合理買價反推→長期資產模擬→風險壓力測試→產生投資評估）。輸入一間物件的價格、貸款、租金、成本與出售假設，即時得到：六大投資報酬率、三大收益儀表板（現金流／本金累積／房屋增值）、逐月房貸明細（可加入他屋抵押增貸等額外貸款）、合理買價反推、損益兩平、1～40 年資產模擬、壓力測試、投資健康度、多物件比較與 10 頁投資報告。

- 正式網址：https://house-roi-6853a0cc.base44.app
- Base44 App ID：`6b1fcc0cf186dd4f6853a0cc`
- 費用：$0（未使用 Base44 AI 額度、未使用任何付費 API）

## 本機開發

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # vitest：財務引擎與行情匯入單元測試
npm run build      # 產出 dist/
npx vite preview --port 4180 &
E2E_ASSETS=<含 leaflet.js、leaflet.css、towns-10t.json 的資料夾> NODE_PATH=/opt/node22/lib/node_modules node e2e/app.e2e.cjs   # 本機 E2E（無法連 CDN 時代答）
BASE=https://house-roi-6853a0cc.base44.app NODE_PATH=... node e2e/app.e2e.cjs   # 正式站 E2E
```

## 目錄

| 路徑 | 說明 |
|---|---|
| `src/hr/finance.js` | 財務引擎（純函式、確定性、無 AI） |
| `src/hr/market.js` | 縣市行政區、資料來源登錄表、實價登錄 CSV 匯入與統計、線上下載最近 4 季合併統計 |
| `src/hr/marketData.js` | 內建行情快照（`scripts/build-snapshot.mjs` 產生） |
| `src/hr/map.jsx` | OpenStreetMap／Leaflet 行政區中位數地圖 |
| `src/hr/mortgage.jsx` | 房貸試算 |
| `src/hr/marketRange.js` | 自訂交易期間：季別計算、驗證、下載與統計 |
| `src/hr/store.js` | localStorage 資料層、版本、備份匯出入 |
| `src/hr/*.jsx` | 介面（儀表板、物件評估、結果、行情、比較、設定、報告） |
| `src/test/` | 單元測試 |
| `e2e/app.e2e.cjs` | Playwright 端對端測試 |
| `docs/` | 規格、架構、公式、資料來源、任務、測試、變更紀錄、交接 |

`src/hr/*` 與 Base44 專案中的路徑完全相同，可直接上傳；Base44 端入口為 `src/routes/index.jsx`。

## 文件

[SPEC](docs/SPEC.md)・[ARCHITECTURE](docs/ARCHITECTURE.md)・[FORMULAS](docs/FORMULAS.md)・[DATA_SOURCES](docs/DATA_SOURCES.md)・[TASKS](docs/TASKS.md)・[TESTS](docs/TESTS.md)・[CHANGELOG](docs/CHANGELOG.md)・[HANDOFF](docs/HANDOFF.md)

## 免責

本工具為依使用者輸入條件之確定性試算，不是正式不動產鑑價、投資建議或獲利保證；稅負為手動估計。
