# 海報小幫手

手機用的簡易海報設計 App（純 HTML／JS，Fabric.js 畫布），部署在 Vercel 專案 `poster-helper`（正式網址 https://poster-helper-sigma.vercel.app/）。

- 網站檔案都在 `src/`（Vercel 的 Root Directory 是 `poster-helper`、Output Directory 是 `src`，沒有建置步驟）。
- 字體：`src/js/fonts.js`，34 款 Google Fonts（SIL OFL／Apache，可商用），選用時才下載。
- 素材：`src/js/assets.js`（自己畫的線條、形狀、箭頭、對話框、標籤、框線、裝飾）＋ `src/js/icons.js`（Lucide 圖示，ISC 授權，由 `tools/build-icons.mjs` 依 `tools/icon-list.mjs` 產生）。
- 範本：`src/js/templates.js`（餐飲 30、電商商品 30、活動 30、名片 15，座標用比例）；縮圖 `src/tpl/*.jpg` 由 `node tools/build-tpl-thumbs.cjs <網址> [libs]` 產生，改了範本要重新產生。分類貼圖存在 `src/data/stickers.json`，由 `node tools/build-stickers.mjs` 產生。
- 線上素材：`src/js/online.js`，Iconify 可愛貼圖＋DiceBear 頭像（只用可商用、不必標示作者的組合），需要網路。
- 加照片（不去背）、照片當整張背景、透明背景（匯出 PNG 保留透明，JPG／PDF 自動墊白底）。
- 進階範本：`src/js/pro.js`＋`pro-food.js`、`pro-shop.js`、`pro-event.js`、`pro-card.js`（餐飲、電商、活動各 30 款，名片 15 款，圖層 JSON：背景、照片框、色塊、圖示、文字、QR、Logo），每款 3～5 組配色，可換 IG 貼文 1080×1350、IG 限動 1080×1920、FB 1200×630、A4（名片 90×54mm＋出血 3mm），換尺寸自動重排。縮圖：`node tools/build-tpl-thumbs.cjs <網址> [libs] pro`；缺字檢查：`node tools/check-glyphs.cjs`。
- 免費圖庫（`api/`，Vercel 伺服器函式）：照片 Pixabay（主要）→ Unsplash（輔助）→ Pexels（選用，沒設定金鑰自動略過）、插畫 Pixabay、配色 The Color API；中文關鍵字自動翻英文；結果在 Vercel CDN 快取 24 小時。
- 照片庫（`js/photolib.js`）：9 大分類（人物、動物、食物、風景、城市建築、生活、商品電商、節慶活動、背景質感）、約 120 個細項；點細項用英文關鍵字＋Pixabay 分類搜尋，也保留關鍵字搜尋。選好照片可放進海報、當背景，或送去「去背」拆出主體當素材。
  - 金鑰只放在 Vercel → poster-helper → Settings → Environment Variables（Production＋Preview）：`PIXABAY_API_KEY`、`UNSPLASH_ACCESS_KEY`（`PEXELS_API_KEY` 選用，之後補上就自動啟用）。沒設定就自動改用內建素材，不會壞掉。
  - 申請：Pixabay https://pixabay.com/api/docs/ 、Unsplash https://unsplash.com/oauth/applications 、Pexels（目前暫停發新金鑰）https://www.pexels.com/api/ 。
  - 照片出處顯示在素材面板和屬性列，不印在海報上；Unsplash 選用時會呼叫官方 download 通知。
- 授權清單：`src/LICENSES.md`。

## 測試

```
cd src && python3 -m http.server 4192    # 另開一個終端機
node tests/e2e.cjs http://localhost:4192/   # 本機會用假資料模擬 /api/
node tests/api.cjs                          # 伺服器函式（假的 fetch，不需要金鑰）
```
