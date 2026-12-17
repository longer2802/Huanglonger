# 使用的開源程式與授權（都可商用）

| 名稱 | 用途 | 版本 | 授權 | 來源 |
|---|---|---|---|---|
| Fabric.js | 畫布編輯 | 5.3.0 | MIT | https://github.com/fabricjs/fabric.js |
| jsPDF | 匯出 PDF | 2.5.1 | MIT | https://github.com/parallax/jsPDF |
| onnxruntime-web | 在瀏覽器跑去背模型 | 1.17.3 | MIT | https://github.com/microsoft/onnxruntime |
| U²-Netp 模型（u2netp.onnx） | 去背 | rembg 發布的 ONNX 版 | Apache-2.0（U-2-Net 原作） | https://github.com/xuebinqin/U-2-Net ／ https://github.com/danielgatis/rembg |
| Lucide 圖示（237 個） | 素材庫「圖示」分類 | 0.460.0 | ISC | https://lucide.dev |
| Google Fonts 字體（34 款，見下表） | 字體（選用時才由 Google Fonts 載入） | — | SIL Open Font License 1.1／Apache 2.0 | https://fonts.google.com |

## 字體（都可商用，可用在要販售的海報、印刷品）

| 字體 | 授權 |
|---|---|
| Noto Sans TC、Noto Serif TC、Chiron Hei HK、Chiron Sung HK、Chiron GoRound TC、Huninn（粉圓）、LXGW WenKai TC、LXGW WenKai Mono TC、Iansui（芫荽）、Cactus Classical Serif、WDXL Lubrifont TC | SIL OFL 1.1 |
| Mochiy Pop One、Dela Gothic One、Shippori Mincho、Klee One | SIL OFL 1.1 |
| Bebas Neue、Anton、Oswald、Montserrat、Poppins、Archivo Black、Bungee、Righteous、Lilita One、Fredoka、Playfair Display、Abril Fatface、Lobster、Pacifico、Dancing Script、Great Vibes、Caveat、Amatic SC | SIL OFL 1.1 |
| Permanent Marker | Apache 2.0 |

授權來源：Google Fonts 官方資料庫 github.com/google/fonts（ofl／apache 資料夾）。OFL 字體可免費商用，唯一限制是不能單獨把字體檔拿去販售。

## 線上素材（需要網路，透過對方的免費 API 取得）

| 來源 | 用在 | 授權 |
|---|---|---|
| Iconify API（api.iconify.design） | 「貼圖」分類與搜尋 | API 免費；只取下列圖示組 |
| Fluent Emoji Flat（Microsoft） | 可愛貼圖 | MIT |
| Noto Emoji（Google） | 搜尋結果 | Apache 2.0 |
| Firefox OS Emoji（Mozilla） | 搜尋結果 | Apache 2.0 |
| Flat Color Icons（Icons8） | 搜尋結果 | MIT |
| DiceBear API（api.dicebear.com） | 「頭像人物」 | API 免費 |
| DiceBear 風格：Lorelei、Notionists、Open Peeps、Pixel Art、Thumbs | 頭像人物 | CC0 1.0 |
| DiceBear 風格：Avataaars、Bottts（Pablo Stanley） | 頭像人物 | 作者聲明個人與商業使用免費 |

刻意不放：需要在作品上標示作者的 CC BY／CC BY-SA 組合（Twemoji、OpenMoji、Streamline、DiceBear 的 Adventurer、Big Smile、Micah 等 10 種）。授權資料來源：Iconify collections API、DiceBear 各風格 npm 套件（9.4.3）內的 license 欄位，查核日期 2026-12-17。

## 素材

線條、形狀、箭頭、對話框、標籤徽章、框線、裝飾（js/assets.js）都是本 App 自行用 SVG 繪製，未使用 Canva 或其他網站的素材；圖示來自 Lucide（ISC 授權）。

## 內建貼圖檔與轉接路徑

- `data/stickers.json`：分類裡的 199 個 Fluent Emoji Flat 貼圖（Microsoft，MIT 授權），由 `tools/build-stickers.mjs` 從 Iconify 下載後存進網站，不用連外部網站也能顯示。
- `vercel.json` 把 `/x/iconify/…`、`/x/dicebear/…` 轉接到 api.iconify.design、api.dicebear.com，手機網路擋掉外部網站時也拿得到線上搜尋結果和頭像。

## 範本（templates.js、tpl/ 縮圖）

105 款範本（餐飲 30、電商商品 30、活動 30、名片 15）由本專案自行排版，只用上面列出的字體、自繪素材、Lucide 圖示與 Fluent Emoji 貼圖組成，沒有使用其他網站的範本或圖片。縮圖由 `tools/build-tpl-thumbs.cjs` 產生。

## 進階範本與免費圖庫

- QR Code：qrcode-generator 1.4.4（Kazuhiko Arase，MIT 授權），從 jsDelivr 載入。
- Pexels 照片：Pexels License，可免費商用、不必標示作者（App 仍在素材面板顯示作者）。https://www.pexels.com/license/
- Unsplash 照片：Unsplash License，可免費商用；依 API 規定直接使用官方圖片網址並通知下載。https://unsplash.com/license
- Pixabay 照片／插畫：Pixabay Content License，可免費商用；圖片經本站伺服器取用，不直接連結。https://pixabay.com/service/license-summary/
- 配色：The Color API（免費、不需金鑰）。https://www.thecolorapi.com/
- 中文關鍵字翻譯：內建字典，查不到時用 MyMemory 免費翻譯 API（只送出搜尋關鍵字）。
- 注意：圖庫照片若含可辨識人物、商標或建築，用於商業用途時請自行確認是否需要肖像／商標授權。
