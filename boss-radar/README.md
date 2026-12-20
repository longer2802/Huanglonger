# 小老闆的月底雷達

手機優先的 PWA：小吃店、攤商、微型創業者每天一句話記帳，即時看本月離損益兩平還差多少。

- 純前端（Vite + React + TypeScript + Tailwind v4），資料只存在手機 localStorage，免登入、無後端費用
- 離線可用（service worker）、可加入主畫面
- JSON／CSV 匯出匯入備份

## 指令

```bash
npm install
npm run dev        # 開發
npm test           # 單元測試（解析器、損益兩平計算、備份）
npm run typecheck  # tsc -b
npm run lint       # oxlint
npm run build      # production build → dist/
```

## 部署到 Vercel

匯入此資料夾為 Vercel 專案（Root Directory: `boss-radar`），Framework 選 Vite，其餘預設即可（設定在 `vercel.json`）。
