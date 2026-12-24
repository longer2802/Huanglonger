# 使用套件及授權清單

## 執行時使用（會包進網站）

| 套件 | 版本 | 授權 | 用途 |
| --- | --- | --- | --- |
| three | 0.188.0 | MIT | 3D 繪圖（WebGL）、OrbitControls、RoundedBoxGeometry、RoomEnvironment、GLTFLoader（讀取使用者上傳的 GLB） |
| jspdf | 見 package.json | MIT | 產生 A4 PDF 提案書 |
| fflate（jspdf 相依） | — | MIT | PDF 壓縮 |
| html2canvas、dompurify、canvg（jspdf 選用相依） | — | MIT／MIT 或 Apache-2.0／MIT | jspdf 內建選用功能，本專案沒有呼叫，但建置工具會一起打包成獨立檔案 |

## 開發時使用（不會包進網站）

| 套件 | 授權 | 用途 |
| --- | --- | --- |
| vite | MIT | 開發伺服器、建置 |
| vite-plugin-singlefile | MIT | 建置單一 HTML 檔 |
| typescript | Apache-2.0 | 型別檢查 |
| vitest | MIT | 單元測試 |
| @types/three | MIT | 型別定義 |
| playwright（環境內建，未寫入 package.json） | Apache-2.0 | 瀏覽器驗收測試 |

## 素材

- **3D 模型**：全部由程式（`src/render/builders.ts`）產生的幾何，沒有使用任何外部模型檔，也沒有使用付費 3D 模型服務。
- **材質紋理**：木紋、水泥、磁磚、大理石、不鏽鋼、布料都是程式用 Canvas 即時繪製（`src/render/materials.ts`）。
- **圖示**：自行繪製的線條圖示（`src/ui/icons.ts`），參考 Lucide 的線條風格，但不是 Lucide 原始檔。
- **字型**：使用裝置內建的中文字型（思源黑體／蘋方／微軟正黑體等），不從外部下載字型。
- **示範專案圖片**：「艾格森蛋餅」的 Logo、艾森熊、菜單都是程式產生的占位圖，並標示「占位」「示範」；不是原始品牌圖檔。
- **使用者上傳的 GLB**：由使用者自行確認模型授權。
