# 海報小幫手

手機用的簡易海報設計 App（純 HTML／JS，Fabric.js 畫布），部署在 Vercel 專案 `poster-helper`（正式網址 https://poster-helper-sigma.vercel.app/）。

- 網站檔案都在 `src/`（Vercel 的 Root Directory 是 `poster-helper`、Output Directory 是 `src`，沒有建置步驟）。
- 字體：`src/js/fonts.js`，34 款 Google Fonts（SIL OFL／Apache，可商用），選用時才下載。
- 素材：`src/js/assets.js`（自己畫的線條、形狀、箭頭、對話框、標籤、框線、裝飾）＋ `src/js/icons.js`（Lucide 圖示，ISC 授權，由 `tools/build-icons.mjs` 依 `tools/icon-list.mjs` 產生）。
- 範本：`src/js/templates.js`（餐飲 30、電商商品 30、活動 30、名片 15，座標用比例）；縮圖 `src/tpl/*.jpg` 由 `node tools/build-tpl-thumbs.cjs <網址> [libs]` 產生，改了範本要重新產生。分類貼圖存在 `src/data/stickers.json`，由 `node tools/build-stickers.mjs` 產生。
- 線上素材：`src/js/online.js`，Iconify 可愛貼圖＋DiceBear 頭像（只用可商用、不必標示作者的組合），需要網路。
- 加照片（不去背）、照片當整張背景、透明背景（匯出 PNG 保留透明，JPG／PDF 自動墊白底）。
- 授權清單：`src/LICENSES.md`。

## 測試

```
cd src && python3 -m http.server 4192    # 另開一個終端機
node tests/e2e.cjs http://localhost:4192/
```
