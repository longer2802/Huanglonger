# 創業營運模擬器 2.0｜我的店面設計師

> 開店之前，先看見你的夢想店面。

給不會畫設計圖、沒有 3D 建模經驗的創業者使用的店面設計工具。拖曳設備、上傳 Logo 與菜單、修改文字與尺寸，就能看到 2D 平面圖和可旋轉的 3D 店面，並用營運數據檢查這個配置適不適合實際經營。

- 支援：室內店面、店面外觀（同一個專案）、行動攤車、市集攤位（2×2、3×3、3×6、自訂）
- 2D 與 3D 讀取同一份資料，互相同步
- 全部在瀏覽器裡執行：不需要登入、不用付費 API、不會把你的 Logo、菜單、照片傳到任何外部服務
- 資料存在這台裝置的瀏覽器（IndexedDB），請定期在「匯出」下載 JSON 備份

原本的「餐飲營運模擬器」（`../business-flow-lab/`）**沒有任何修改**。兩個系統用平面圖檔互通：2.0 可以匯入舊版下載的平面圖（SVG／JSON），也可以把配置匯出成舊版能匯入的格式。

## 本機啟動

需要 Node.js 18 以上。

```bash
cd store-designer
npm install
npm run dev          # http://localhost:5180
```

其他指令：

| 指令 | 用途 |
| --- | --- |
| `npm run build` | 型別檢查並建置靜態網站到 `dist/` |
| `npm run build:single` | 建置成單一 HTML 檔（`dist-single/index.html`），可以直接用瀏覽器打開或傳給別人 |
| `npm run preview` | 預覽建置結果（http://localhost:4180） |
| `npm test` | 單元測試（Vitest） |
| `npm run typecheck` | TypeScript 型別檢查 |
| `node tests/e2e/run.cjs [網址]` | 瀏覽器驗收測試（需要先啟動 dev 或 preview；會輸出截圖到 `docs/screenshots/`） |

## 部署

這是純靜態網站，`npm run build` 產生的 `dist/` 資料夾可以放到任何靜態主機：

- **Vercel**：新增專案時把 Root Directory 設為 `store-designer`，Framework 選 Vite，Build Command `npm run build`，Output Directory `dist`。
- **Cloudflare Pages／Netlify**：同樣設定根目錄 `store-designer`、建置指令 `npm run build`、輸出 `dist`。
- **不需要伺服器**：`npm run build:single` 產生的單一 HTML 檔可以直接開啟。

`vite.config.ts` 的 `base` 是 `./`，放在子路徑也能運作。不需要任何環境變數或 API 金鑰。

## 專案結構

```
src/
  core/        資料模型與計算（不依賴瀏覽器畫面，可單元測試）
    types.ts       共用場景資料模型（2D、3D 共用）
    catalog.ts     設備庫（約 75 種）
    geom.ts        坪數換算、多邊形、碰撞
    model.ts       擺放規則（貼牆、放工作檯上、跟著移動）
    flow.ts        避障路徑（A*）、動線與產能計算、播放排程
    checks.ts      空間合理性檢查（規則式）
    styles.ts      材質與 10 種裝潢風格
    demos.ts       艾格森三個示範專案
    legacy.ts      與原本餐飲營運模擬器的平面圖互通
    store.ts       IndexedDB／LocalStorage
    projectfile.ts JSON 備份格式檢查
  render/      three.js 3D：程序化模型、材質、貼圖、場景
  ui/          介面：主程式、2D 平面圖、面板、匯出、教學
tests/         單元測試、瀏覽器驗收測試
docs/          測試結果、截圖
```

## 座標規則

單位一律是公尺。平面圖 x 往右、z 往下（往店門口），y 是高度。x、z 是物件中心點；`rot` 是平面圖上順時針的角度，`rot = 0` 時物件正面朝向店門口。

## 授權與素材

見 [LICENSES.md](./LICENSES.md)。所有 3D 模型都是程式產生的幾何（沒有使用外部模型檔），圖示是自行繪製的線條圖示。示範專案的 Logo、吉祥物是可替換的文字占位圖，不是真實品牌圖檔。

## 重要聲明

本工具產生的圖面為空間規劃及設計溝通示意，實際施工尺寸、機電、給排水、排煙及法規需求，仍須由相關專業人員現場確認。空間檢查結果只是規劃參考，不代表符合消防、建築、無障礙、食品衛生等法規。
