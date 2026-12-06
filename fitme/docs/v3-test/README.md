# FitMe V3.0 真實 AI 生成測試記錄

測試日期：2026-12-06。測試環境：Claude Code 雲端容器（**沒有 GPU**），4 核 CPU、15 GB RAM、Python 3.12、PyTorch CPU 版。

> **重要**：以下全部是 **CPU 實際推論** 的結果（`cpu-test` 設定：384×512、20 步、fp32）。
> **GPU 推論（768×1024、50 步、bf16／fp16）尚未完成實機驗證**，因為這個環境沒有顯示卡。GPU 記憶體峰值、GPU 生成時間都還沒有實測數據。

## 使用的圖片與授權

- 人物照片、商品照片：取自 CatVTON 官方 Hugging Face Space（`zhengchong/CatVTON`，版本 `24a6952`）的 demo 範例圖，CC BY-NC-SA 4.0，只用於本次非商業技術測試。
- 案例 3 的長褲是 FitMe 測試用、程式繪製的純色長褲圖（`tests/fixtures/pants.jpg`），只用來測流程。
- 模型：`zhengchong/CatVTON` mix-48k-1024 attention 權重＋`booksforcharlie/stable-diffusion-inpainting`＋`stabilityai/sd-vae-ft-mse`。
- 所有結果圖都是 CatVTON 真實推論輸出，沒有修圖、沒有挑選以外的處理（每個案例只跑一次，seed 42）。

## 案例總表

| # | 方式 | 人物 | 商品 | 遮罩 | 結果 | CPU 推論時間 |
|---|---|---|---|---|---|---|
| 1 | 後端引擎直接呼叫 | 女性、紫色 T 恤 | 咖啡色 95 號球衣（upper） | 手動多邊形 | **成功**：球衣、95 號、袖子楓葉都有生成；DSQUARED2 字樣變形、領口殘留紫色 | 149.5 秒（7.48 秒／步） |
| 2 | 後端引擎直接呼叫 | 男性、深藍背心 | 黑色 RHUDE 印花 T 恤（upper） | 手動多邊形 | **成功**：印花與大部分文字正確；肩膀袖口有灰色殘影 | 146.1 秒（7.3 秒／步） |
| 3 | 後端引擎直接呼叫 | 男性、牛仔褲 | 程式繪製純色長褲（lower） | 手動多邊形 | **失敗**：長出雜亂藍色花紋，不像商品 | 164.1 秒（8.2 秒／步） |
| A1 | App 端到端（同源） | 同案例 1 | 同案例 1 | App 自動草稿（未修正） | **失敗**：遮罩蓋到右側背景，生成外擴變形的衣服 | 約 164 秒 |
| A2 | App 端到端（同源） | 同案例 1 | 同案例 1 | 草稿＋人體輪廓裁切（未修正） | **失敗**：遮罩仍蓋到背景陰影，背景長出不存在的籃子 | 144 秒 |
| A3 | App 端到端（同源） | 同案例 1 | 同案例 1 | 草稿＋**畫筆／橡皮擦手動修正** | **成功**：球衣自然穿在身上；袖口仍殘留一點紫色（遮罩沒蓋到） | 137 秒 |

模型載入時間（CPU）：17.7 秒。自動遮罩（DensePose＋SCHP）：**不可用**，因為這個環境無法安裝 detectron2，所以全部用手動遮罩。

## 圖片

- `case1-upper-jersey.jpg`：原始人物照｜商品照｜遮罩｜AI 結果
- `case2-upper-black-tee.jpg`：同上
- `case3-lower-FAIL-drawn-pants.jpg`：失敗案例
- `app-run1-FAIL-draft-mask.jpg`、`app-run2-FAIL-draft-mask.jpg`：遮罩預覽｜舊版 2D 疊圖｜AI 結果（失敗）
- `app-run3-mask-fixed-2d-vs-ai.jpg`：修正後遮罩｜**舊版 2D 疊圖**｜**新版 AI 結果**
- `app-ai-2-progress.jpg`：App 進度畫面（後端回報的真實擴散步數）
- `app-ai-3-result.jpg`、`app-ai-4-compare.jpg`、`app-ai-5-favorites.jpg`：結果、前後比較、收藏頁
- `*-meta.json`：設定與耗時

## 端到端測試（`tests/e2e-ai.cjs`）驗證項目

A3 全部通過（8/8）：同源自動連線且狀態為「可以使用」、手動修正遮罩、傳照片前徵求同意、真實生成完成、進度條觀察到 0～20 每一步（來自 `/jobs/{id}`）、下載 PNG、收藏頁標示「AI 生成・僅供參考」、沒有連到 AI 主機以外的網址。

## 結論與已知限制

1. **遮罩品質決定成敗**。App 的自動草稿是用 2D 人體定位點＋簡易去背畫的，背景有漸層或陰影、或人物側身走路時會畫錯；畫錯就會失敗（A1、A2）。使用者必須檢查紅色區域，用畫筆／橡皮擦修正（A3）。安裝 detectron2 後的自動遮罩（DensePose＋SCHP）尚未在此驗證。
2. 長褲（lower）尚未用真實商品照驗證，程式繪製的純色圖會失敗，App 會標示「尚未實機驗證」。
3. 384×512、20 步的 CPU 結果細節較粗；GPU 768×1024、50 步的畫質尚未驗證。
4. AI 結果不能用來判斷尺寸。尺寸推薦仍只用量測資料＋尺寸表。
5. 遮罩只應蓋住衣服；模型沒有被要求改變臉或身材比例，案例中臉、手、褲子、鞋子都維持原樣。

## 尚待驗證（需要有 NVIDIA 顯示卡的電腦）

- [ ] Windows／Linux 一鍵安裝腳本實際執行
- [ ] GPU high／medium／low 設定的生成時間、VRAM 峰值
- [ ] GPU 記憶體不足（OOM）時 App 顯示「GPU 記憶體不足」
- [ ] detectron2 安裝與自動遮罩
- [ ] 手機（iPhone／Android）透過區網連線、配對、生成
- [ ] mkcert 區網 HTTPS
- [ ] 長褲真實商品照
- [ ] Apple Silicon（不保證）
