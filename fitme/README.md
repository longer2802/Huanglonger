# FitMe｜我的口袋試衣間 V1.0（第一階段 MVP）

> 先試穿，再下單；買得好看，也買得合身。

手機優先的虛擬試衣網頁 App。拍一張全身照、建立身形資料後，把網拍商品照片（短袖上衣、長褲）匯入，就能在自己的照片上做 2D 穿搭視覺模擬，並依賣家尺寸表計算推薦尺寸。**所有運算都在瀏覽器本機完成，不呼叫任何付費 API 或生成式 AI，照片不會上傳。**

## 本機執行

```bash
cd fitme
npm install
npm run dev          # http://localhost:5174 ；手機同 Wi-Fi 可用 http://<電腦IP>:5174
npm test             # 單元測試（尺寸推薦、文字解析、去背、定位）
node tests/e2e.cjs http://localhost:5174/   # 驗收測試（需先 npm run dev）
npm run build        # dist/：靜態網站
npm run build:single # dist-single/index.html：單一檔案，可直接用瀏覽器開啟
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
目前只用 React、lucide-react（ISC）、Tailwind 等 MIT/ISC 授權套件，可商業使用。第二階段預計導入的 MediaPipe（Apache-2.0）、ONNX Runtime Web（MIT）、Tesseract.js（Apache-2.0）也允許商業使用；去背模型權重需逐一確認授權後才能採用。
