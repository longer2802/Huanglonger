# FitMe｜我的口袋試衣間 — 開發規則

品牌標語：先試穿，再下單；買得好看，也買得合身。手機優先的虛擬試衣網頁 App，未來納入「AI 數位森林」平台。

## 不可違反
- 不串接任何付費 API、不使用任何雲端生成式 AI 服務（Claude / OpenAI / Gemini…），App 使用時不消耗 Token。
- V3.1 起 AI 生成穿搭預設用「使用者自己電腦上」的 FASHN VTON v1.5（Apache-2.0，可商用；DWPose Apache-2.0）。例外：人體解析 FashnHumanParser（NVIDIA 非商業）只在商品照選「模特兒穿著照」時載入；舊引擎 CatVTON（CC BY-NC-SA 4.0）改為選用 `--engine catvton`，兩者**僅限個人非商業測試**。不開付費 GPU、不買額度、不綁卡。
- AI 主流程不得有手動拖曳／縮放／旋轉／透明度／定位點／遮罩調整；2D 疊圖只能在「基礎模式（2D）」，AI 失敗時不得用 2D 冒充。
- AI 主機預設只聽 127.0.0.1，不得預設公開到網際網路；照片送到主機或外部網站前必須取得使用者同意；不得用使用者照片訓練模型。
- 沒有 GPU 時不得假裝可以生成；不得把透明圖疊圖當成 AI 生成；AI 結果不得用來推斷尺寸；未經 GPU 實機驗證的項目要標示「尚未驗證」。
- 不綁信用卡、不依賴付費 GPU。只用免費且允許商業使用的開源技術（新增套件前先確認授權；例外只有上面列出的非商業元件，僅限非商業測試）。
- 照片與身形資料只存本機 IndexedDB，不得自動上傳（只有使用者同意後送到自己的 AI 主機）；不加任何第三方追蹤。
- 不得用假資料、假進度條、預先生成圖片冒充運算結果；處理狀態必須是真實階段。
- 照片推算的尺寸一律標「估算」並讓使用者確認；尺寸推薦只用量測資料＋尺寸表，不看穿搭圖。
- 未完成的功能不得標示為已支援（2D 支援 短袖上衣 tee、長褲 pants；AI 驗證狀態見 `src/engine/providers.ts` 的 `AI_VERIFIED` 與 docs/v3.1-test）。
- 2D 合成與 AI 結果一律標示「穿搭視覺模擬」。
- 遇到付費、授權不明或隱私風險時，先停下來提出替代方案。

## 架構
- React 18 + Vite 6 + TypeScript + Tailwind 3；`npm run dev`（5174）、`npm test`、`npm run build`、`npm run build:single`。
- `src/lib/`：types、db（IndexedDB＋備份）、image（讀檔／壓縮）、mask（去背、輪廓、商品定位點，純運算）、sizing（尺寸推薦引擎）、chartText（尺寸表文字解析）。
- `src/engine/TryOnEngine.ts`：`TryOnEngine` 介面＋`Local2DTryOnEngine`。`src/engine/providers.ts`：`TryOnProvider`（Local2D／LocalAI（＝CatVTONLocal 別名）／ExternalDemo）。
- `src/lib/aiHost.ts`：AI 主機 API 用戶端（同源偵測、配對 token、狀態）。`src/components/AITryOn.tsx`：AI 生成穿搭（大預覽、上衣＋褲子兩階段、結果操作）、AI 主機設定。
- `ai-backend/`：Python FastAPI AI 主機（`fitme_ai/`：config、system、engine＝CatVTON、fashn_engine＝FASHN（預設）、jobs（多階段）、server、download）；`pytest tests`；安裝見 `AI_BACKEND_SETUP.md`。
- `src/components/`：各頁面。
- 測試：`tests/core.test.ts`（vitest），`tests/e2e.cjs`（Playwright，需先開 dev server），`tests/e2e-ai.cjs`（需真的 AI 主機）。2D 測試圖片為程式繪製的匿名假人；AI 測試用 CatVTON／FASHN 官方範例照片（docs/v3-test、docs/v3.1-test 只放標示來源與授權的測試記錄圖）。

## 工作方式
- 最小範圍修改；每完成一個模組更新 TASKS.md 與 HANDOFF.md。
- 測試失敗先定位再修正；未實測的裝置要標示「尚未驗證」。
