# FitMe｜我的口袋試衣間 V3.2 預覽版

> 先試穿，再下單；買得好看，也買得合身。

手機優先的虛擬試衣網頁 App。拍一張全身照、建立身形資料、匯入網拍商品照片（短袖上衣、長褲），按「AI 生成穿搭」就由 AI **重新生成**一張你穿上該商品的照片；尺寸推薦另外依量測資料＋賣家尺寸表計算。不使用付費 API，不需要信用卡，也**不需要自己架設主機**。

## V3.2：線上 AI 生成穿搭（FASHN VTON v1.5 官方免費線上 Demo）

主流程：**我的全身照 → 匯入上衣／匯入褲子 → AI 生成穿搭 → 看結果與尺寸推薦**。不需要拖曳、縮放、旋轉、透明度、定位點或遮罩。

- 模型：[FASHN VTON v1.5](https://github.com/fashn-AI/fashn-vton-1.5)（Apache-2.0，免遮罩）。按下生成後，照片會（經你同意）上傳到它在 Hugging Face 上的**官方免費 Space**，由免費 GPU 生成後回傳。
- **免費但有限制**：要排隊、有每日免費額度。實測未登入時一段時間大約只夠 1 次；在「設定」填入你自己 Hugging Face **免費帳號**的 token 可以取得更多額度（不用信用卡）。額度用完會直接顯示失敗，不會繞過限制，也不會拿假圖冒充。
- **隱私**：照片會離開你的手機、送到第三方（Hugging Face），受對方條款約束。第一次生成前會徵求同意，可以隨時撤回。照片與身形資料平常只存在瀏覽器。
- 上衣＋褲子：分兩階段生成（先上衣，再以結果換褲子），會用掉兩次額度。
- 結果頁：AI 穿搭／前後比較／原始照片、全螢幕、重新生成、儲存穿搭、下載圖片、商品收藏、刪除；一律標示「AI 穿搭視覺模擬」，不能用來判斷尺寸。
- 舊的 2D 疊圖保留為「基礎模式（2D）」，完全在本機運算。
- 這是官方免費 Demo，不適合正式商業營運。

測試記錄：[docs/v3.2-test/README.md](docs/v3.2-test/README.md)（線上真實生成）、[docs/v3.1-test/README.md](docs/v3.1-test/README.md)（同一模型的本機推論與模型評估）。

> 驗證狀態：線上真實生成（短袖上衣）已在 App 端到端成功，約 26 秒；上衣＋褲子的線上兩階段因免費額度用完**尚未驗證**；使用 token 後的額度**尚未驗證**。

## 本機執行

```bash
cd fitme
npm install
npm run dev          # http://localhost:5174 ；手機同 Wi-Fi 可用 http://<電腦IP>:5174
npm test             # 單元測試（尺寸推薦、文字解析、去背、定位、線上生成流程）
node tests/e2e.cjs http://localhost:5174/   # 驗收測試（需先 npm run dev）
npm run build        # dist/：靜態網站
npm run build:single # dist-single/index.html：單一檔案，可直接用瀏覽器開啟

node tests/e2e-online.cjs http://localhost:5174/ <人物照> <輸出資料夾> --top=<上衣> [--bottom=<褲子> --bottom-type=model]   # 真的連到線上 Demo（會用掉免費額度；可設 HF_TOKEN）
```

> 手機相機拍照需要 HTTPS（或 localhost）。區網 http 位址下，「拍照」可能只會開相簿。

## 免費部署（尚未部署，以下為步驟）

所有方案都是純靜態網站，不需要伺服器或資料庫。**正式商業化前請再確認各平台免費方案是否允許商業用途**，並且不要開通付費方案或綁卡。

- **GitHub Pages**：`npm run build` 後把 `dist/` 推到 `gh-pages` 分支，或用 GitHub Actions 的 `actions/deploy-pages`。`vite.config.ts` 已設 `base: "./"`，子路徑可用。
- **Cloudflare Pages**：連結 GitHub repo，Root directory `fitme`、Build command `npm run build`、Output `dist`。免費方案頻寬不限，靜態檔案請求不計費。
- **Vercel**：匯入 repo，Root Directory `fitme`、Framework Vite、Output `dist`。注意：Vercel 的免費 Hobby 方案**僅限個人、非商業用途**，商業化需改用 Pro（付費）或改用 Cloudflare Pages。

## 隱私
- 全身照片、身形數據、商品圖、衣櫃、收藏都存在瀏覽器 IndexedDB。
- 只有按「AI 生成穿搭」並同意後，全身照與商品照才會上傳到 Hugging Face 上的 FASHN 官方 Demo；Hugging Face token（選填）只存在這台裝置，不會放進備份檔。
- 個人身形頁可匯出／匯入完整備份（JSON，含照片，請妥善保存）、刪除個人照片、清除所有資料。
- 清除瀏覽器資料或系統清理空間可能使紀錄遺失；瀏覽器不保證永久保存。

## 授權
- AI 生成穿搭：FASHN VTON v1.5 與其官方 Space 為 Apache-2.0；用戶端 `@gradio/client` 為 ISC。照片由 Hugging Face 上的官方 Demo 處理，受 Hugging Face 條款約束（官方 Demo 在「模特兒穿著照」時會用到 NVIDIA 非商業授權的人體解析模型）。
- 網頁本身只用 React、lucide-react（ISC）、Tailwind 等 MIT/ISC 授權套件，可商業使用。第二階段預計導入的 MediaPipe（Apache-2.0）、ONNX Runtime Web（MIT）、Tesseract.js（Apache-2.0）也允許商業使用；去背模型權重需逐一確認授權後才能採用。
