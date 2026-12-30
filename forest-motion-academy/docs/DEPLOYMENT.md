# 部署

- 平台：Vercel 免費方案，獨立專案，Root Directory 設為 `forest-motion-academy`。
- 建置：`npm run build`（會先執行 `scripts/copy-vision-assets.mjs`：從 node_modules 複製 MediaPipe WASM，並從 Google 官方網址下載 pose_landmarker lite／full 模型，以 SHA-256 驗證）。
- 輸出：`dist`。`vercel.json` 設定 SPA 改寫、安全標頭（CSP 只允許本站、`camera=(self)`）與快取。
- 不需要任何環境變數或金鑰。不要在正式建置設定 `VITE_TEST_HOOKS`。
- 相機需要 HTTPS（Vercel 預設提供）。
- 正式環境部署須經擁有者同意；預覽部署可直接建立。
