# 手機優先與 PWA 相容性測試

## 自動化（Playwright，環境已預裝 Chromium）
- `devices['iPhone 13']`、`devices['Pixel 7']` 兩種情境；`deviceScaleFactor` 由裝置決定。
- 檢查 `document.documentElement.scrollWidth <= 390`（無水平捲動）。
- **語音 mock**：`addInitScript` 注入假的 `webkitSpeechRecognition`（start 後送出 isFinal 結果、stop 後呼叫 onend），驗證「一鍵語音 → 確認頁 → 小計」。
- **不支援語音**：刪除 `window.webkitSpeechRecognition`，確認顯示文字／鍵盤麥克風備援。
- **儲存失敗**：覆寫 `Storage.prototype.setItem` 丟錯 → 確認保留內容＋重試成功；**重複點擊**用 `dblclick` 確認只寫一次。
- **舊資料相容**：`addInitScript` 預放 V1 資料 → 確認自動轉換、V1 原樣保留。
- **離線**：等 `navigator.serviceWorker.ready` → `context.setOffline(true)` → reload 仍可開啟。
- 收集 `pageerror` 與 console error，必須為 0。
- 覆蓋層（Sheet、全螢幕頁）截圖用 viewport 截圖，不用 fullPage。

## 語音辨識相容性（Web Speech API）
| 平台 | 狀態 |
|---|---|
| Android Chrome | 支援 `webkitSpeechRecognition`，需網路（Google 伺服器辨識） |
| iOS Safari 14.5+ | 支援，需開啟 Siri／聽寫 |
| iOS 主畫面 PWA | 可能無法啟動 → 提示改用鍵盤麥克風或在 Safari 開啟 |
| Firefox | 不支援 → 文字輸入備援 |
所有平台都保留「文字快速記帳」與「手動記帳」，鍵盤麥克風口述同樣可解析。

## PWA 清單
manifest（name、short_name、id、start_url、display=standalone、theme/background 色、192/512/maskable 圖示）、
apple-touch-icon 180、`viewport-fit=cover`、safe-area padding、service worker（導覽 network-first、資源 cache-first、改版時換 cache 名稱）、
安全標頭（CSP、nosniff、Referrer-Policy、Permissions-Policy microphone=(self)、X-Frame-Options）。
