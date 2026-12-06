# FitMe｜我的口袋試衣間 — 開發規則

品牌標語：先試穿，再下單；買得好看，也買得合身。手機優先的虛擬試衣網頁 App，未來納入「AI 數位森林」平台。

## 不可違反
- 不串接任何付費 API、不使用商用雲端生成式 AI 服務（Claude / OpenAI / Gemini…），App 使用時不消耗付費 Token。
- V3.2（使用者決定）：AI 生成穿搭只用線上生成——使用者同意後，把照片送到 FASHN VTON v1.5（Apache-2.0）官方在 Hugging Face 的**免費** Space（`fashn-ai/fashn-vton-1.5`）。不得繞過免費額度與排隊限制；額度用完要如實顯示。使用者可選填自己 Hugging Face 免費帳號 token（只存本機、只送 Hugging Face、不放進備份）。這是官方免費 Demo，不適合正式商業營運。不開付費 GPU、不買額度、不綁卡。
- AI 主流程不得有手動拖曳／縮放／旋轉／透明度／定位點／遮罩調整；2D 疊圖只能在「基礎模式（2D）」，AI 失敗時不得用 2D 冒充。
- 照片送到外部網站前必須取得使用者同意（同意前不得發出任何連到 Hugging Face 的請求），並可撤回；不得用使用者照片訓練模型。
- 線上服務失敗時不得假裝可以生成；不得把透明圖疊圖當成 AI 生成；AI 結果不得用來推斷尺寸；未實測的項目要標示「尚未驗證」。
- 不綁信用卡、不依賴付費 GPU。只用免費且允許商業使用的開源技術（新增套件前先確認授權）。
- 照片與身形資料只存本機 IndexedDB，不得自動上傳（只有使用者同意後送到 FASHN 官方線上 Demo 生成）；不加任何第三方追蹤。
- 不得用假資料、假進度條、預先生成圖片冒充運算結果；處理狀態必須是真實階段（線上 Space 不回報步數，所以只顯示連線／排隊位置／生成中／下載與經過秒數）。
- 照片推算的尺寸一律標「估算」並讓使用者確認；尺寸推薦只用量測資料＋尺寸表，不看穿搭圖。
- 未完成的功能不得標示為已支援（2D 支援 短袖上衣 tee、長褲 pants；AI 驗證狀態見 `src/engine/providers.ts` 的 `AI_VERIFIED`、docs/v3.1-test、docs/v3.2-test）。
- 2D 合成與 AI 結果一律標示「穿搭視覺模擬」。
- 遇到付費、授權不明或隱私風險時，先停下來提出替代方案。

## 架構
- React 18 + Vite 6 + TypeScript + Tailwind 3；`npm run dev`（5174）、`npm test`、`npm run build`、`npm run build:single`。
- `src/lib/`：types、db（IndexedDB＋備份）、image（讀檔／壓縮）、mask（去背、輪廓、商品定位點，純運算）、sizing（尺寸推薦引擎）、chartText（尺寸表文字解析）。
- `src/engine/TryOnEngine.ts`：`TryOnEngine` 介面＋`Local2DTryOnEngine`。`src/engine/providers.ts`：`TryOnProvider`（Local2D／OnlineFashn）。
- `src/lib/onlineTryOn.ts`：線上生成（@gradio/client 呼叫官方 Space、兩階段、真實狀態、錯誤分類）。`src/components/AITryOn.tsx`：AI 生成穿搭（大預覽、上衣＋褲子兩階段、結果操作）、線上生成設定（同意、token）。
- V3.0／V3.1 的本機 AI 主機（`ai-backend/`）已在 V3.2 移除，需要時可從 git 歷史（commit 92a50e1）找回。
- `src/components/`：各頁面。
- 測試：`tests/core.test.ts`（vitest），`tests/e2e.cjs`（Playwright，需先開 dev server），`tests/e2e-online.cjs`（真的連到官方線上 Demo，會消耗免費額度）。2D 測試圖片為程式繪製的匿名假人；AI 測試用 CatVTON／FASHN 官方範例照片（docs/v3-test、docs/v3.1-test 只放標示來源與授權的測試記錄圖）。

## 工作方式
- 最小範圍修改；每完成一個模組更新 TASKS.md 與 HANDOFF.md。
- 測試失敗先定位再修正；未實測的裝置要標示「尚未驗證」。
