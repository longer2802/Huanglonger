# Boss Radar 2.0｜小微型商家的智慧營運管理助手

「老闆負責講，系統負責分類、計算、記帳及分析。」

手機優先 PWA：一次口述當天營收、各家廠商貨款、雜支與損耗，系統自動拆成多筆交易、分類、加總，確認後批次記帳。

- 純前端：Vite + React + TypeScript + Tailwind v4 + lucide-react
- 資料只存在手機 localStorage（`boss-radar:v2`），免登入、無後端費用；舊版 `boss-radar:v1` 自動轉換並保留原資料
- 規則式解析（不使用付費 AI API）、離線可用、可加入主畫面
- JSON 完整備份／CSV（Excel）交易明細匯出匯入

## 目錄
| 路徑 | 內容 |
|---|---|
| `src/lib/ledger-parser.ts` | 多筆口語交易解析引擎 |
| `src/lib/num.ts` | 中文口語金額轉換 |
| `src/lib/categories.ts` | 五大類、細類、付款方式、關鍵字字典 |
| `src/lib/finance.ts` | 收支結餘、應付帳款、營業利潤、月底預測、廠商統計 |
| `src/lib/store.ts` | 資料結構、V1 遷移、批次記帳、廠商記憶、備份 |
| `src/lib/speech.ts` | 瀏覽器語音辨識與備援 |
| `src/ui/` | Design System 元件、圖表、交易編輯 |
| `src/pages/` | 首頁、記帳輸入、確認頁、明細、廠商、設定 |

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
