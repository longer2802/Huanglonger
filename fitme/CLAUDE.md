# FitMe｜我的口袋試衣間 — 開發規則

品牌標語：先試穿，再下單；買得好看，也買得合身。手機優先的虛擬試衣網頁 App，未來納入「AI 數位森林」平台。

## 不可違反
- 不串接任何付費 API、不使用任何生成式 AI 服務（Claude / OpenAI / Gemini…），App 使用時不消耗 Token。
- 不綁信用卡、不依賴付費 GPU。只用免費且允許商業使用的開源技術（新增套件前先確認授權）。
- 照片與身形資料只存本機 IndexedDB，不得自動上傳；不加任何第三方追蹤。
- 不得用假資料、假進度條、預先生成圖片冒充運算結果；處理狀態必須是真實階段。
- 照片推算的尺寸一律標「估算」並讓使用者確認；尺寸推薦只用量測資料＋尺寸表，不看穿搭圖。
- 未完成的功能不得標示為已支援（目前只完整支援 短袖上衣 tee、長褲 pants）。
- 2D 合成一律標示「穿搭視覺模擬」。
- 遇到付費、授權不明或隱私風險時，先停下來提出替代方案。

## 架構
- React 18 + Vite 6 + TypeScript + Tailwind 3；`npm run dev`（5174）、`npm test`、`npm run build`、`npm run build:single`。
- `src/lib/`：types、db（IndexedDB＋備份）、image（讀檔／壓縮）、mask（去背、輪廓、商品定位點，純運算）、sizing（尺寸推薦引擎）、chartText（尺寸表文字解析）。
- `src/engine/TryOnEngine.ts`：`TryOnEngine` 介面＋`Local2DTryOnEngine`（目前唯一實作）。
- `src/components/`：各頁面。
- 測試：`tests/core.test.ts`（vitest），`tests/e2e.cjs`（Playwright，需先開 dev server）。測試圖片為程式繪製的匿名假人。

## 工作方式
- 最小範圍修改；每完成一個模組更新 TASKS.md 與 HANDOFF.md。
- 測試失敗先定位再修正；未實測的裝置要標示「尚未驗證」。
