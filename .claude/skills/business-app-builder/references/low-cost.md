# 低成本、低 AI 額度依賴原則

- 先用規則式解析＋字典＋使用者記憶；只有使用者同意且有明確效益時才考慮生成式 AI。
- 不新增付費 API、不開通付費方案、不綁信用卡；部署用 Vercel Hobby／Cloudflare Pages 免費方案。
- 小商家資料優先存本機（localStorage／IndexedDB），免登入、零後端成本；提供 JSON 完整備份＋CSV（Excel）匯出匯入。
- 語音用瀏覽器內建 Web Speech API（不另付費；但 Chrome 會把音訊送到 Google 辨識，需在說明中告知）。
- 不換掉使用者既有資料庫；資料結構升級用新 key＋遷移，保留舊資料可回復。
- 不加大型套件：圖表手寫 SVG；圖示只用 lucide-react（tree-shaking）。
- Base44 等平台：不使用會消耗 AI／message 額度的功能。
- 回報時一定說明「是否產生額外成本」。
