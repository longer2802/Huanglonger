# 進銷存管理系統

餐飲業用的簡易進銷存 App，不需要帳號密碼，資料存在裝置的瀏覽器（IndexedDB）。

- 總覽：庫存總值、產品數、低庫存、高波動原物料（預設 30 天內價格異動 ≥ 3 次）、原物料調漲紀錄、價格趨勢
- 產品：食材／耗材，庫存、進貨單價、供應商、位置、備註、最低警告量、建議補到量、叫貨包裝量、最低起訂量
- 供應商：電話、統編、送貨時間、最低配送金額、備註
- 進貨：搜尋產品／廠商／位置，＋／− 調整數量，可改本次單價，依供應商檢查最低配送金額，可復原
- 銷貨：依庫存位置（可自訂區塊）點貨扣庫存，可復原
- 進銷分析：每日／每週／每月進貨量與銷貨量，點一列看各產品明細
- 更多：庫存位置、異動紀錄、高波動條件設定、匯出／匯入備份

## 開發

```bash
npm install
npx tsc -b && npx eslint src --max-warnings 0
npx vitest run            # 單元測試
npx vite build && npx vite preview --port 4174
NODE_PATH=/opt/node22/lib/node_modules node e2e/app.e2e.cjs   # 端對端測試（可用 BASE= 指定網址）
```

線上版本：https://app-24f7808f.base44.app（Base44，2026-12-07 發佈，檢查點 6b1650d5afaced3f2a6c30c9，含備份・匯出・匯入、Logo 第 2 版；正式網址 e2e 68 項通過）。Logo 檔案與色碼見 brand/README.md。
上傳到 Base44 的是 esbuild 打包後的 `src/inv/shared.js`、`src/inv/app.js`、`src/inv/inv.css`，入口 `src/inv/entry.jsx` 與 `src/routes/index.jsx`（ssr:false）。
