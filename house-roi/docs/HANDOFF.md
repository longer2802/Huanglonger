# 交接文件

## 1. 網址與帳號
- 正式網址：https://house-roi-6853a0cc.base44.app（公開，免登入）
- Base44 編輯器：https://app.base44.com/apps/6b1fcc0cf186dd4f6853a0cc/editor/preview
- 測試方式：訪客直接使用；首頁（儀表板）按「載入示範資料」即可看到規格第 29 節標準案例。不需要測試帳號。

## 2. 原始碼
- GitHub：`longer2802/Huanglonger`，分支 `claude/youbike-navigation-shortcut-ge4q3f`，資料夾 `house-roi/`
- Base44 端只放 `src/routes/index.jsx` 與 `src/hr/*`（與本 repo 相同路徑）。

## 3. 如何更新 Base44（不花額度）
1. 本機修改 → `npm test` → `npm run build` → 本機 E2E。
2. 以 Base44 API `POST /api/apps/{id}/coding/write-batch` 上傳變更的檔案。
3. `POST /api/apps/{id}/app-checkpoints` 建置，輪詢 `GET …/app-checkpoints?limit=1` 直到 `preview_status=ready`、`build_error=null`。
4. `POST /api/apps/{id}/deploy`（body: `{checkpoint_id}`）。
5. `BASE=https://house-roi-6853a0cc.base44.app node e2e/app.e2e.cjs` 驗證正式站。
**不要**使用 Base44 AI 編輯、builder、appPrompt、generate-logo，這些會消耗額度。

## 4. 費用
| 資源 | 方案 | 費用 |
|---|---|---|
| Base44 托管 | 現有帳號，未使用 AI 額度 | $0 |
| 外部 API | 無 | $0 |
| 資料 | 內政部實價登錄開放資料（瀏覽器直接下載） | $0 |
| 地圖 | OpenStreetMap 圖磚、jsDelivr／unpkg CDN | $0 |
預估每月營運成本：$0（使用者數增加後是否需要升級 Base44 方案，依 Base44 免費方案流量限制而定，目前未觸及）。

## 5. 尚未完成（含原因與替代方案）
| 項目 | 原因 | 目前替代 |
|---|---|---|
| 雲端帳號、跨裝置同步、會員 | 需決定後端與資料安全方案；為避免使用額度與處理個資，第一階段不建立 | 資料存在瀏覽器；JSON 備份匯出入 |
| Base44 Entities（Users、Properties…） | 同上 | localStorage 資料結構已對應規格欄位，可日後搬移 |
| 即時（逐筆）官方行情 API | 內政部沒有即時查詢 API，只有每季／每 10 日的開放資料檔 | 內建 4 季快照＋一鍵下載最近 4 季合併（0.3.2）或自訂年月區間（0.4.0） |
| 租金地圖 | 租賃資料樣本少、需另行清洗 | 租金仍以 CSV 匯入或手動登錄 |
| 591 資料 | 未取得授權 | 僅提供外部連結與手動登錄 |
| 半徑搜尋、生活機能 | 需地理編碼與 POI 資料，未納入 | 行政區中位數地圖（0.3.0） |
| 完整稅務計算 | 稅法規則複雜，避免給出錯誤稅額 | 所得稅與出售稅負由使用者手動估計並標示「未完整計稅」 |
| MCP 工具、後台、金流、方案權限 | 第三階段；金流涉及付費需使用者確認 | 財務函式已模組化，可直接包裝 |
| PWA 離線安裝 | Base44 範本未提供 manifest／service worker 設定，未驗證 | 已設定 theme-color 與圖示，可「加入主畫面」作為捷徑 |
| 實體手機測試 | 環境限制 | 390×844 模擬測試 |

### 額外貸款的限制（0.2.0）
- 損益兩平的「最高可承受房貸利率」只變動主房貸利率，額外貸款維持原利率。
- 額外貸款可設定提前還款（0.2.1）；「未來利率變動」仍只作用於主房貸。
- 報告第 3 頁列出額外貸款條件，但尚未列出其提前還款明細（可在「試算 → 貸款」的額外貸款卡查看）。
- 「只繳息、到期還本」的到期本金會在到期那一年的現金流一次扣除；若到期年在持有期間內，該年現金流會大幅為負。
- 抵押物（另一間房子）本身的價值與租金不納入此物件的計算；若要看整體資產，請把那間房子另建一個物件。

### 0.3.0 的限制
- 地圖相依 jsDelivr／unpkg 與 OSM 圖磚；公司網路若封鎖這些網域，地圖會顯示錯誤訊息（表格仍可用）。
- 「更新最新官方資料」下載的是整個縣市的季檔（新北市約 4.4 MB），在手機行動網路需數秒。
- 最新一季資料的交易日期可能較早（登記延遲），地圖數字是近 12 個月成交，不是當月行情。
- 報告第 3 頁仍未列出額外貸款的提前還款明細。
- 未在實體 iPhone Safari 上測試地圖觸控操作。

## 6. 後續擴充
見 [TASKS.md](TASKS.md)。
