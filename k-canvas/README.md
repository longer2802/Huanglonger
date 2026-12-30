# K-Canvas K線手繪板

**AI 數位森林**：把你的投資想法，畫在每一張K線圖上。

這是一個給台股投資人用的技術分析手繪工具，適用 iPad + Apple Pencil、Android 平板、Windows、Mac 與手機。不需註冊、不需信用卡、不用付費 AI，資料只存在你的裝置。**沒有下單功能，也不提供投資建議。**

## 功能（第一版）

| 項目 | 狀態 |
|---|---|
| 股票搜尋（代號／名稱、最近搜尋、收藏、上市／上櫃／ETF） | ✅ |
| 真實日K（證交所、櫃買中心、FinMind），週K／月K 由日K正確聚合 | ✅（需部署後確認來源可用，見下方） |
| 期間 1M/3M/6M/1Y/3Y/5Y/自訂、CSV 匯入 | ✅ |
| K線樣式：標準、空心、美國線、折線、平均K（Heikin-Ashi） | ✅ |
| 自由畫筆、壓感筆、螢光筆、橡皮擦 | ✅ |
| 繪圖座標綁定「市場＋代號＋週期＋日期＋價格」，縮放／平移／換週期後位置正確 | ✅（單元＋瀏覽器測試） |
| 未來區域（最後交易日＋第 n 根）、多空盤整劇本 | ✅ |
| 基礎／趨勢／進階／測量工具（約 50 種）、磁吸（關／弱／強） | ✅ |
| 選取、拖曳、控制點、複製貼上、鎖定、隱藏、群組、復原重做（150 步） | ✅ |
| 型態工具 23 種；W底、M頭、頭肩頂底、三重頂底有自動判定 | ✅（其餘只提供描繪，標示「未自動判定」） |
| 技術指標：MA/EMA/WMA/布林/VWAP（估算）/SAR/SuperTrend/一目/KC/DC/包絡/ZigZag/Pivot；副圖 VOL/MACD/KD/KDJ/RSI/BIAS/OBV/ATR/DMI/CCI/MFI/ROC/WR/CMF/StochRSI/BBW/%B | ✅ |
| 模擬K棒（15 種單根、15 種組合，獨立圖層，不改真實行情） | ✅ |
| 分析圖庫（自動儲存約 1 秒、縮圖／清單、搜尋、排序、標籤、收藏、複製、改名、回收筒、版本） | ✅ |
| 匯出 PNG／PDF／JSON、匯入 JSON（格式驗證、20MB 上限）、完整備份與還原、備份提醒 | ✅ |
| 正式提交判斷（不可修改版本）、驗證統計（不使用未來資料、順序不明另計） | ✅ |
| 歷史回放（+1/+5/+20、自動播放、全部揭露、重來；指標只用已揭露資料） | ✅ |
| 價格提醒（開啟 App／更新行情時檢查，站內顯示） | ✅ |
| 深色／白色、台股紅漲綠跌／美股綠漲紅跌、沉浸模式、PWA | ✅ |
| 獨立空白K線畫布 | 開發中 |
| 雲端同步、背景推播 | 開發中（目前沒有；App 關閉時不會推播） |

## 資料來源研究

| 來源 | 端點 | 說明 |
|---|---|---|
| 臺灣證券交易所 | `www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY?date=YYYYMM01&stockNo=代號&response=json` | 上市個股與 ETF 日成交資訊，每次一個月，民國日期、千分位。沒有 CORS，經 `/api/bars` 代理並快取（過去月份 7 天、本月 15 分鐘）。 |
| 證券櫃檯買賣中心 | `www.tpex.org.tw/www/zh-tw/afterTrading/tradingStock?code=代號&date=YYYY/MM/01&response=json` | 上櫃個股日成交資訊，成交量單位為「張」，已換算為股。 |
| 股票清單 | `openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL`、`www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes` | 官方 OpenAPI，代理快取 12 小時。 |
| FinMind | `api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice` | 第三方開放資料，免費額度有次數限制；可選擇在 Vercel 設定 `FINMIND_TOKEN`（只在伺服器端使用）。 |
| CSV | 使用者匯入 | 日期、開、高、低、收、量；支援民國日期、千分位；5MB 上限。 |

- 所有來源都是**未還原價格**，介面會標示「未還原」，不會假裝已還原。
- 代理只轉送公開資料並加快取，請求之間間隔 400ms，不繞過任何存取限制。
- 時區一律以 Asia/Taipei 計算。

## 開發

```bash
npm install
npm run dev        # http://localhost:5173（/api 由 Vite 中介軟體執行同一份 serverless 程式）
npm test           # 單元測試（解析、聚合、指標、座標、型態、驗證統計）
npm run build
node tests/e2e/smoke.cjs http://localhost:5173/   # 瀏覽器冒煙測試（使用 tests/e2e/mock.cjs 的測試用模擬行情）
```

部署：Vercel，Root Directory 設為 `k-canvas`，Framework 為 Vite；`api/*.ts` 會成為 Serverless Functions。

## 安全與隱私

- 匯入的 JSON／CSV 會驗證格式、限制大小，只保留已知欄位；文字一律以純文字顯示，不執行任何內容。
- 前端沒有任何秘密金鑰；不蒐集持股與私人筆記；不上傳分析資料。

## 尚未在實機測試的項目

以下只在桌面 Chromium（含 iPhone／iPad 模擬）測試過，**沒有在真實裝置上驗證**：

- iPad + Apple Pencil 的壓力感應、手掌誤觸排除、Scribble 干擾
- Android 平板觸控筆（S Pen 等）的壓力與按鍵
- 兩指縮放時不留下筆跡（邏輯已實作，模擬器無法真正多點觸控）
- iOS Safari 全螢幕（iPhone 不支援 Fullscreen API，改用沉浸模式）
- PWA 安裝到主畫面後的離線行為
- 真實行情端點的回應格式（開發環境無法連線至官方網站，需部署後確認）

## 授權與歸屬

圖表使用 TradingView Lightweight Charts™（Apache-2.0），圖表上保留 TradingView 標誌。詳見 `NOTICE`。
