# FitMe｜我的口袋試衣間 V3.1 預覽版

> 先試穿，再下單；買得好看，也買得合身。

手機優先的虛擬試衣網頁 App。拍一張全身照、建立身形資料、匯入網拍商品照片（短袖上衣、長褲），按「AI 生成穿搭」就由 AI **重新生成**一張你穿上該商品的照片；尺寸推薦另外依量測資料＋賣家尺寸表計算。**不呼叫任何付費 API 或雲端生成式 AI，照片只存在你的瀏覽器，只有你同意後才送到你自己電腦上的 AI 主機。**

## V3.1：AI 直接生成式擬真穿搭（FASHN VTON v1.5，本機開源模型）

主流程：**我的全身照 → 匯入上衣／匯入褲子 → AI 生成穿搭 → 看結果與尺寸推薦**。不需要拖曳、縮放、旋轉、透明度、定位點或遮罩。

- 模型：[FASHN VTON v1.5](https://github.com/fashn-AI/fashn-vton-1.5)（Apache-2.0，972M 參數，免遮罩，像素空間生成），**在你自己有 NVIDIA 顯示卡（約 8 GB VRAM）的電腦上執行**，手機透過同一個 Wi-Fi 連線。
- 上衣＋褲子：分兩階段生成（先上衣，再以結果換褲子，保留第一階段的上衣），App 會提醒細節可能稍微失真。
- 結果頁：AI 穿搭／前後比較／原始照片、全螢幕、重新生成、儲存穿搭、下載圖片、商品收藏、刪除；一律標示「AI 穿搭視覺模擬」，不能用來判斷尺寸。
- 進度條是主機回報的真實步數；沒有主機或沒有 GPU 時不會假裝能生成，也不會拿 2D 疊圖冒充。舊的 2D 疊圖保留為「基礎模式（2D）」。
- 授權：預設流程（平拍／去背商品照）只用 Apache-2.0 元件。商品照選「模特兒穿著照」時會載入 NVIDIA 非商業授權的人體解析模型；舊引擎 CatVTON（`--engine catvton`）為 CC BY-NC-SA 4.0。這兩者僅限個人非商業測試。

安裝與手機連線：[AI_BACKEND_SETUP.md](AI_BACKEND_SETUP.md)。測試記錄（真實生成前後比較、耗時、失敗案例）：[docs/v3.1-test/README.md](docs/v3.1-test/README.md)。

> 驗證狀態：FASHN 真實推論已在**無 GPU 的 CPU 環境**完成（短袖上衣 2 件、長褲 1 件、上衣＋長褲 1 組；每件約 7 分鐘）並經 App 端到端操作；**NVIDIA GPU 實機尚未驗證**。

## 本機執行

```bash
cd fitme
npm install
npm run dev          # http://localhost:5174 ；手機同 Wi-Fi 可用 http://<電腦IP>:5174
npm test             # 單元測試（尺寸推薦、文字解析、去背、定位）
node tests/e2e.cjs http://localhost:5174/   # 驗收測試（需先 npm run dev）
npm run build        # dist/：靜態網站
npm run build:single # dist-single/index.html：單一檔案，可直接用瀏覽器開啟

# AI 主機（Python）
cd ai-backend && python -m pytest tests -q          # API 測試（不需模型）
node tests/e2e-ai.cjs http://127.0.0.1:8765/ <人物照> <輸出資料夾> --top=<上衣> [--bottom=<褲子> --bottom-type=model]   # 真實生成端到端測試
```

> 手機相機拍照需要 HTTPS（或 localhost）。區網 http 位址下，「拍照」可能只會開相簿。

## 免費部署（尚未部署，以下為步驟）

所有方案都是純靜態網站，不需要伺服器或資料庫。**正式商業化前請再確認各平台免費方案是否允許商業用途**，並且不要開通付費方案或綁卡。

- **GitHub Pages**：`npm run build` 後把 `dist/` 推到 `gh-pages` 分支，或用 GitHub Actions 的 `actions/deploy-pages`。`vite.config.ts` 已設 `base: "./"`，子路徑可用。
- **Cloudflare Pages**：連結 GitHub repo，Root directory `fitme`、Build command `npm run build`、Output `dist`。免費方案頻寬不限，靜態檔案請求不計費。
- **Vercel**：匯入 repo，Root Directory `fitme`、Framework Vite、Output `dist`。注意：Vercel 的免費 Hobby 方案**僅限個人、非商業用途**，商業化需改用 Pro（付費）或改用 Cloudflare Pages。

## 隱私
- 全身照片、身形數據、商品圖、衣櫃、收藏都存在瀏覽器 IndexedDB。
- 個人身形頁可匯出／匯入完整備份（JSON，含照片，請妥善保存）、刪除個人照片、清除所有資料。
- 清除瀏覽器資料或系統清理空間可能使紀錄遺失；瀏覽器不保證永久保存。

## 授權
- AI 生成穿搭：FASHN VTON v1.5 程式碼與權重 Apache-2.0；DWPose Apache-2.0；FashnHumanParser（只在模特兒穿著照時使用）NVIDIA 非商業授權。選用的 CatVTON 為 CC BY-NC-SA 4.0（非商業），其基礎模型 SD inpainting 為 CreativeML OpenRAIL-M。AI 主機其餘套件（FastAPI、PyTorch、onnxruntime 等）為 MIT／BSD／Apache-2.0。
- 網頁本身只用 React、lucide-react（ISC）、Tailwind 等 MIT/ISC 授權套件，可商業使用。第二階段預計導入的 MediaPipe（Apache-2.0）、ONNX Runtime Web（MIT）、Tesseract.js（Apache-2.0）也允許商業使用；去背模型權重需逐一確認授權後才能採用。
