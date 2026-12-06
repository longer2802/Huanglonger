# FitMe V3.2 線上 AI 生成穿搭 測試記錄

測試日期：2026-12-06。V3.2 拿掉「自己電腦上的 AI 主機」，改成按「AI 生成穿搭」就把照片（使用者同意後）送到
**FASHN VTON v1.5 官方在 Hugging Face 的免費 Space**（`fashn-ai/fashn-vton-1.5`，ZeroGPU A10G，Apache-2.0）生成。
用戶端套件：`@gradio/client` 2.8.0（ISC）。生成參數：30 步、guidance 1.5、免遮罩（segmentation_free）、seed 42。

## 結果總表

| # | 方式 | 內容 | 結果 |
|---|---|---|---|
| O1 | App 端到端（Chromium 手機尺寸，真實網路） | 男性＋黑色 RHUDE 印花 T 恤（平拍） | **成功**：26 秒（含連線與排隊）。輸出 576×768 WebP。RHUDE／LES DEUX ALPES／SKI CLUB 清楚；臉、白褲、背景保留。腰部多出一條黑色皮帶狀細節（原圖沒有） |
| O2 | App 端到端，上衣＋褲子兩階段 | 女性＋DSQUARED2 球衣＋牛仔褲（模特兒穿著照） | **未完成**：第一階段排隊後，官方回覆「You have exceeded your ZeroGPU runs limit」。App 如實顯示「生成失敗，沒有產生穿搭照片：Hugging Face 免費 GPU 額度已用完…」，沒有任何假結果 |
| O0 | Node 直接呼叫（同一個雲端 IP，O1 之前） | 同 O1 | **額度用完**：同樣的官方錯誤 |

App 端到端（`tests/e2e-online.cjs`）O1：5/5 通過（同意前沒有連到 Hugging Face、同意視窗說明第三方與額度、瀏覽器真的連到官方 Space、真實生成完成、下載結果）。
O2：4/5（「真實生成完成」如實記為失敗）。

## 圖片

- `online-upper-black-tee.jpg`：原始照片｜商品照｜**線上生成結果（O1）**｜本機 CPU 生成結果（V3.1 F2，同一個模型 20 步，對照用）
- `app-online-1-ready.jpg`：準備畫面
- `app-online-2-status.jpg`：真實狀態（連線、排隊；官方 Space 不回報步數，所以只顯示經過秒數，不顯示百分比）
- `app-online-3-result.jpg`：App 內結果（標示「AI 穿搭視覺模擬・FASHN VTON v1.5（線上）」）
- `app-online-4-quota-error.jpg`：額度用完時的畫面（失敗訊息＋「設定 Hugging Face token」）

## 重要發現：免費額度非常少

- 未登入時，官方 ZeroGPU 額度是依 IP 計算。這次測試的雲端 IP：一段時間內大約只夠 **1 次**生成，第 2 次就回覆額度用完。
- 上衣＋褲子要生成兩次，未登入時很可能第二階段就失敗。
- 官方建議：用 Hugging Face 帳號的 token 取得更多額度。FitMe 在「線上生成設定」提供選填 token（使用者自己的**免費**帳號，Read 權限，只存在手機、只送給 Hugging Face）。
- **尚未驗證**：有 token 時的實際額度與兩階段線上生成（測試時沒有提供 token）。兩階段的程式邏輯由單元測試驗證（第二階段的人物照＝第一階段結果）；同一模型的兩階段品質已在 V3.1 本機測試 F4 驗證。

## 已知限制

1. 照片會上傳到第三方（Hugging Face 上的 FASHN 官方 Demo），受對方條款約束；App 第一次生成前會徵求同意，可在設定撤回。
2. 免費、要排隊、有每日額度；對方可能隨時關閉、修改或限制 Demo。這是官方免費 Demo，不適合正式商業營運。
3. 沒有網路時不能生成；失敗時不會用 2D 疊圖冒充。
4. 輸出 576×768（WebP），比原始照片小。
5. 生成結果只是視覺模擬，不能用來判斷尺寸。
6. Claude 預覽頁（artifact）有內容安全政策，可能無法連到 Hugging Face：**尚未驗證**，請用 `npm run dev` 或部署後的網址測試。
