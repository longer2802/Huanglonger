# FitMe｜我的口袋試衣間 V3.0 預覽版

> 先試穿，再下單；買得好看，也買得合身。

手機優先的虛擬試衣網頁 App。拍一張全身照、建立身形資料後，把網拍商品照片（短袖上衣、長褲）匯入，就能在自己的照片上做 2D 穿搭視覺模擬，並依賣家尺寸表計算推薦尺寸。**所有運算都在瀏覽器本機完成，不呼叫任何付費 API 或生成式 AI，照片不會上傳。**

## V3.0：AI 擬真試穿（本機 CatVTON，個人非商業測試）

V3 新增「AI 擬真試穿」模式（預設），保留原本的「快速試穿（2D）」。AI 擬真試穿使用開源模型 [CatVTON](https://github.com/Zheng-Chong/CatVTON)（SD1.5 版），**在你自己有 NVIDIA 顯示卡的電腦上執行**，手機透過同一個 Wi-Fi 連線：

- 不串接付費 API、不購買生成額度、不需要信用卡或雲端 GPU；模型免費下載。
- 照片只送到你自己的 AI 主機（送出前會先徵求同意），生成後刪除輸入檔，結果 6 小時後自動刪除，不會用於訓練。
- 進度條顯示主機回報的真實擴散步數；沒有連上主機、沒有 GPU 時不會假裝可以生成。
- **CatVTON 授權 CC BY-NC-SA 4.0：僅限個人非商業技術測試，不得用於商業營運。**
- AI 結果只是視覺參考，不能用來判斷尺寸；尺寸推薦仍用量測資料＋尺寸表。

安裝與手機連線：見 [AI_BACKEND_SETUP.md](AI_BACKEND_SETUP.md)（Windows：`ai-backend/install.bat`、`start.bat`；Linux／macOS：`ai-backend/install.sh`、`start.sh`）。
測試記錄（真實生成結果、失敗案例、尚待驗證項目）：見 [docs/v3-test/README.md](docs/v3-test/README.md)。

> 目前驗證狀態：CatVTON 真實推論已在**無 GPU 的 CPU 環境**跑通（384×512、20 步、約 140～165 秒／張）並經 App 端到端操作成功；**GPU 實機尚未驗證**。

## 本機執行

```bash
cd fitme
npm install
npm run dev          # http://localhost:5174 ；手機同 Wi-Fi 可用 http://<電腦IP>:5174
npm test             # 單元測試（尺寸推薦、文字解析、去背、定位）
node tests/e2e.cjs http://localhost:5174/   # 驗收測試（需先 npm run dev）
npm run build        # dist/：靜態網站
npm run build:single # dist-single/index.html：單一檔案，可直接用瀏覽器開啟

# V3 AI 主機（Python）
cd ai-backend && python -m pytest tests -q          # API 測試（不需模型）
node tests/e2e-ai.cjs http://127.0.0.1:8765/ <人物照> <商品照> <輸出資料夾>   # 真實生成端到端測試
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
- AI 擬真試穿：CatVTON 程式碼與權重 CC BY-NC-SA 4.0（非商業）；Stable Diffusion inpainting 基礎模型為 CreativeML OpenRAIL-M。AI 主機其餘套件（FastAPI、PyTorch、diffusers 等）為 MIT／BSD／Apache-2.0。
- 網頁本身只用 React、lucide-react（ISC）、Tailwind 等 MIT/ISC 授權套件，可商業使用。第二階段預計導入的 MediaPipe（Apache-2.0）、ONNX Runtime Web（MIT）、Tesseract.js（Apache-2.0）也允許商業使用；去背模型權重需逐一確認授權後才能採用。
