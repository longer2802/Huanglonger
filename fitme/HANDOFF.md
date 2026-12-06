# HANDOFF（2026-12-06・V3.2 預覽版）

## V3.2 目前進度
- 使用者決定「只用線上生成」：AI 主機已移除，AI 生成穿搭改為呼叫 FASHN VTON v1.5 官方 Hugging Face 免費 Space（`fashn-ai/fashn-vton-1.5`，ZeroGPU）。
- 真實線上生成已在 App 端到端成功一次（短袖上衣，26 秒）；之後同一個 IP 立刻遇到免費額度用完。測試記錄：`docs/v3.2-test/README.md`。
- 尚未驗證：有 token 時的額度、線上兩階段、手機實機、Claude 預覽頁能否連到 Hugging Face。

## V3.2 技術決策
- `@gradio/client` 2.8.0（ISC），在 `generateOnline` 裡動態 import（不影響 2D 模式的載入）。`Client.connect(SPACE_ID, { hf_token, events: ["data","status"] })`，`submit("/try_on", [person, garment, "tops"|"bottoms", "flat-lay"|"model", 30, 1.5, seed, true])`。
- Space 的 API 名稱與參數以 2026-12-06 讀到的 `app.py` 為準；對方改 API 時 `classifyError`／錯誤訊息會顯示失敗，需要更新這裡。
- 狀態：Space 沒有 `gr.Progress`，不回報步數；App 只顯示連線／排隊位置（官方 eta）／生成中／下載與經過秒數，不顯示百分比。
- 取消：`job.cancel()`。結果 URL 用 `fetch` 下載（有 token 時帶 Authorization），存成 Blob（WebP）。
- 同意：`kv.onlineConsent`；token：`kv.hfToken`（不在備份、清除所有資料時一併清除）。
- 開發環境網路：個人環境「Huanglonger」已允許 `fashn-ai-fashn-vton-1-5.hf.space`（huggingface.co 原本就允許）。

## V3.2 已知問題
- 未登入免費額度非常少（實測約 1 次），上衣＋褲子很可能第二階段失敗。
- 線上結果偶爾多出原圖沒有的細節（O1 腰部的黑色皮帶）。
- 依賴第三方免費 Demo：可能關閉、修改或限制，不適合商業營運。

---

# HANDOFF（2026-12-06・V3.1 預覽版）

## V3.1 目前進度
- 預設 AI 引擎改為 **FASHN VTON v1.5**（Apache-2.0，免遮罩）。真實推論已在無 GPU 的雲端容器用 CPU（bf16）跑通：每件約 7 分鐘、上衣＋褲子約 15 分鐘；4 個案例全部成功（`docs/v3.1-test/README.md`）。
- App 主流程不再需要遮罩、定位點或任何手動調整；上衣＋褲子分兩階段生成。
- **GPU 實機尚未驗證**；安裝腳本、手機區網連線也尚未實測。

## V3.1 技術決策
- **FASHN 安裝**：`pip install --no-deps "fashn-vton @ git+https://github.com/fashn-AI/fashn-vton-1.5.git@7c0f10a…"`（需要 Git）；權重由 `python -m fitme_ai.download` 下載到 `ai-backend/models/fashn`（.gitignore）。
- **不在啟動時載入人體解析**：`FashnEngine.load` 用 `TryOnPipeline.__new__` 手動初始化，跳過 `_setup_hp_model`；平拍商品照＋`segmentation_free=True` 時官方程式不會用到解析結果，所以塞一個回傳零陣列的替代物件。模特兒穿著照才呼叫 `_setup_hp_model`（NVIDIA 非商業授權）。
- **進度**：替換 `fashn_vton.pipeline.tqdm`，回報真實步數、每一步檢查取消。兩階段時 total＝2×步數。
- **CPU**：有 AMX／AVX512-BF16 時用 bf16（約 21.6 秒／步，fp32 約 67 秒／步）。
- **guidance**：API 預設 0＝由引擎決定（FASHN 免遮罩 1.5、CatVTON 2.5）。
- **我的 AI 穿搭**：`kv.looks`（Blob），包含在備份匯出／匯入。商品照類型存在 `Garment.photoType`。
- `CatVTONLocalProvider` 保留為 `LocalAIProvider` 的別名。

## V3.1 已知問題
- 寬鬆衣服可能被生成得較合身；兩階段會讓第一件的小字略模糊；輸出最大 576×864。
- 線上預覽版（HTTPS）無法連到 http 的區網主機，要用主機提供的網址。

## V3.1 下一步
1. 在有 NVIDIA 顯示卡的電腦執行 `install` → `start`，跑 `tests/e2e-ai.cjs`，補 GPU 數據到 `docs/v3.1-test/README.md`。
2. 手機區網實測；更多商品類型。

---

# V3.0 HANDOFF（2026-12-06，已由 V3.1 取代的部分：遮罩流程）

## V3 目前進度
- AI 主機（`ai-backend/`）完成並通過 API 測試；CatVTON **真實推論已在無 GPU 的雲端容器用 CPU 跑通**（384×512、20 步、約 140～165 秒／張），App 端到端（同源、同意、真實進度、下載、收藏）通過。
- **GPU 實機尚未驗證**：這個開發環境沒有顯示卡，也沒有連上使用者的電腦。GPU 生成時間、VRAM 峰值、OOM 提示、安裝腳本、手機區網連線都還沒實測。
- 測試記錄與失敗案例：`docs/v3-test/README.md`。

## V3 技術決策
- **CatVTON 程式碼不放進 repo**：install 腳本從官方 HF Space 固定版本 `24a6952` 下載到 `ai-backend/vendor/catvton`（CC BY-NC-SA 4.0）。權重放 Hugging Face 快取。
- **進度**：CatVTON pipeline 沒有 callback，`engine.run` 暫時把 `model.pipeline.tqdm` 換成會回報步數的進度條；取消也在每一步結束時檢查。進度完全來自真實步數。
- **單一工作執行緒**：GPU 一次只跑一張；排隊上限 4。輸入檔在任務結束時刪除，結果 6 小時 TTL。
- **遮罩**：App 用定位點＋人體輪廓畫草稿，使用者用畫筆／橡皮擦修正；主機有 detectron2 時可用官方 AutoMasker（DensePose＋SCHP）。人物照在 App 端先裁成 3:4，讓遮罩座標與模型輸入一致。
- **安全**：預設 127.0.0.1；`--lan` 才開區網並顯示 6 位數配對碼，非本機請求需 `X-FitMe-Token`。不開 CORS（只有設定 `FITME_DEV_ORIGINS` 時）。網頁由主機同源提供，手機不用處理 CORS／混合內容。
- **模式**：試衣間預設「AI 擬真試穿」，可切「快速試穿（2D）」，選擇存在 IndexedDB `kv.tryonMode`；AI 主機設定存 `kv.aiHost`，同意紀錄 `kv.aiConsent:<url>`。

## V3 已知問題
- 遮罩草稿在漸層背景、陰影、側身走路照片會蓋到背景，導致生成失敗（測試 A1、A2），必須手動修正。改進方向：MediaPipe 人體分割（Apache-2.0）。
- 長褲沒有真實商品照可測；程式繪製的純色長褲會生成雜亂花紋。
- 線上預覽版（HTTPS）無法連到 http 的區網主機（瀏覽器混合內容限制），要用主機提供的網址。
- Apple Silicon 不保證。

## V3 下一步
1. 在有 NVIDIA 顯示卡的電腦執行 `install` → `start`，跑 `tests/e2e-ai.cjs`，把 GPU 數據補進 `docs/v3-test/README.md`。
2. 手機區網實測（配對、生成、下載）。
3. 遮罩草稿改用人體分割；長褲真實商品照驗證。

---

# V1 HANDOFF（2026-12-05）

## 目前進度
第一階段 MVP 完成，可實際操作：建檔 → 匯入短袖上衣／長褲 → 自動定位 → 手動微調 → 尺寸推薦 → 下載／收藏／衣櫃。詳見 TASKS.md。

## 技術決策
- **不載入任何模型**：第一階段的「人體定位」是從全身照找人體輪廓（與去背同一演算法），依一般人體比例放定位點，再讓使用者拖曳校正。這不是骨架辨識，畫面上清楚說明「估算」。
- **去背**：四邊取樣代表色（k-means ≤3 群）→ 從邊緣往內填色 → 1 像素柔化。白底／單色背景效果好；模特兒或複雜背景要靠擦除、還原、裁切。
- **自動定位**（`Local2DTryOnEngine.autoPlace`）：上衣以「袖子以下的衣身寬 ≈ 肩寬 × 1.1」縮放、肩線中心對齊；褲子以腰頭到腳踝的長度縮放、腰頭放在臀線上方（肩到臀距離的 18%）。等比例縮放，不拉長人體。
- **尺寸推薦**（`src/lib/sizing.ts`）：先換算公分、平量圍度才乘 2；每部位算鬆量並和偏好目標比；關鍵部位（肩、胸、腰、臀、大腿）低於彈性下限＝紅色並排除；剩下依加權距離挑最好與備選。必要欄位（上衣胸圍、褲子腰圍）缺少或尺寸表未確認時不推薦。鬆量表 `EASE`、`HARD_MIN` 是初始參考值。
- **人體適用尺寸表**：直接看身體量測是否落在範圍內，不加鬆量。
- **商品版型**：「寬鬆／落肩版」放寬肩寬上限（落肩設計不算過大）。
- **資料**：IndexedDB `fitme`，`kv`（profile、bodyPhoto、session）、`garments`（商品；owned＝衣櫃、fav＝收藏）。備份是 JSON，Blob 轉 data URL。

## 已知問題／限制
- 輪廓估算需要背景單純；背景雜亂時定位點回到一般比例，要手動拖曳。
- 2D 疊圖沒有遮擋處理（衣服一定蓋在手臂上）、沒有網格變形；斜拍或側身照片效果差。
- 商品照片若是模特兒穿著照，自動去背會連人一起保留，需手動擦除。
- 尚未實機測試 iPhone Safari、Android Chrome（只在 Chromium 的 iPhone 13 模擬中通過測試）。
- 沒有 Service Worker，尚不能離線、尚不能安裝成 PWA。
- 下載的檔名在部分瀏覽器可能顯示為 "download"（Playwright 測試中如此），內容正確。
- 刪除與清除改用頁面內確認視窗（嵌入式預覽會忽略瀏覽器 confirm）。

## 下一步
1. 第二階段：MediaPipe Pose（`@mediapipe/tasks-vision`，Apache-2.0），模型檔放 `public/models` 自行託管，延遲載入；拿到骨架後只替換 `BodyPhoto.landmarks` 的來源，其他不用動。
2. 商品定位點拖曳修正。
3. 試穿畫面的遮罩橡皮擦與手臂遮擋。
