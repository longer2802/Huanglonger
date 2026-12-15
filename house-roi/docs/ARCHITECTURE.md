# 架構

```
瀏覽器（純前端 SPA，無伺服器端邏輯）
├─ 介面層  src/hr/app.jsx（hash 路由、頁首、底部導覽）
│          calc.jsx（分步輸入）results.jsx（各分析頁）pages.jsx（儀表板、設定、行情、比較、報告）map.jsx（地圖）mortgage.jsx（房貸試算）
│          ui.jsx（卡片、欄位、說明、SVG 圖表、表格、下載）
├─ 計算層  finance.js（純函式，可單元測試；CALC_VERSION 標記公式版本）
├─ 資料層  store.js（localStorage key "house-roi:v1"，useSyncExternalStore 訂閱）
└─ 行情層  market.js（縣市行政區、資料來源登錄表、CSV 匯入與四分位統計）
```

## 主要決策
| 決策 | 原因 |
|---|---|
| 不使用 Base44 Entities／登入，資料存在 localStorage | 第一階段免費、免登入即可使用；避免使用 Base44 額度。缺點是不跨裝置，已提供 JSON 備份匯出入補足。 |
| 不呼叫 Base44 AI、builder、generate 工具 | 使用者要求零額度；所有程式由本機撰寫後以檔案 API 上傳。 |
| 圖表以手寫 SVG | 不增加套件、可點選年份、深色模式一致。 |
| 分享連結以 base64url 把資料編碼在網址 `#/share/…` | 不需伺服器、不上傳資料；預設排除地址、照片、備註、網址。 |
| 下載檔名使用英文 | 部分瀏覽器對中文 `download` 檔名會變成 "download"。 |
| `analyze(p, {lite:true})` 略過 IRR | 列表與反推時大量計算，加快速度。 |

## 路由（hash）
`#/` 首頁・`#/market` 行情・`#/calc/input/<step>`・`#/calc/<section>`（overview／loan／maxprice／breakeven／sim／stress／health）・`#/compare`・`#/mine`・`#/report`・`#/share/<data>` 唯讀報告。

## Base44 部署
- tanstack_start 範本，`src/routes/index.jsx` 以 `ssr:false` 延遲載入 `src/hr/entry.jsx`。
- `src/hr/*` 檔案路徑與本 repo 相同。
- 流程：`coding/write-batch` 上傳 → `app-checkpoints` 建置 → 確認 `preview_status=ready` 且無 `build_error` → `deploy`。

## 未來擴充介面
- `market.js` 的 `SOURCES` 與 `queryMarket` 為資料提供者抽象；接入官方或授權 API 時新增 provider，介面不需改動。
- 規格第 31 節的 12 個 MCP 工具可直接包裝 `finance.js` 的純函式（calculate_mortgage → mortgageSchedule、calculate_max_purchase_price → maxPrice、run_stress_test → stressTest…）。
