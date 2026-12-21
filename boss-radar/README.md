# Boss Radar 3.0｜損益兩平計算與每日動態營運目標

打開就知道：**今天要賣幾份、要做多少營業額、這個月會賺還是賠。**

小微型商家專用。輸入固定成本、平均售價與變動成本，系統算出損益兩平營收與每日目標；
每天記下營收（語音或文字），沒達標的差額自動分攤到剩餘營業日，超標就降低之後的壓力。

> 產品定位、公式與防重複計算規則：[`docs/PRODUCT.md`](docs/PRODUCT.md)（改版前必讀）

- 純前端：Vite + React + TypeScript + Tailwind v4 + lucide-react
- 資料只存在手機 localStorage（`boss-radar:v2`，V3 只新增欄位），免登入、無後端費用；V1／V2 舊資料自動相容
- 規則式語音解析（不使用付費 AI API）、離線可用、可加入主畫面
- JSON 完整備份／CSV（Excel）匯出匯入

## 目錄
| 路徑 | 內容 |
|---|---|
| `src/lib/breakeven.ts` | 損益兩平、每日動態目標、營業日、試算（核心） |
| `src/lib/holidays.ts` | 內建國定假日 |
| `src/lib/ledger-parser.ts` | 多筆口語交易解析引擎 |
| `src/lib/num.ts` | 中文口語金額轉換 |
| `src/lib/categories.ts` | 五大類、細類、付款方式、關鍵字字典 |
| `src/lib/store.ts` | 資料結構、V1／V2 遷移、損益模型月快照、臨時公休、今日結帳、批次記帳、備份 |
| `src/lib/finance.ts` | V2 舊財務分析（保留供參考，介面已不使用） |
| `src/lib/speech.ts` | 瀏覽器語音辨識與備援 |
| `src/ui/` | Design System 元件、圖表、交易編輯 |
| `src/pages/` | 營運首頁、每日紀錄、損益試算、基本設定、設定精靈、記帳輸入、確認頁 |

## 指令
```bash
npm install
npm run dev        # 開發
npm test           # 單元＋整合測試
npm run typecheck  # tsc -b
npm run lint       # oxlint
npm run build      # production build → dist/
npx vite preview --port 4173 & npm run e2e   # 手機版操作測試（iPhone／Android 模擬）
```

## 部署（Vercel）
Root Directory `boss-radar`，Framework Vite，其餘設定在 `vercel.json`（含 CSP 等安全標頭）。
