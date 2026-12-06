# CLAUDE.md — 智能客戶管理系統CRM（原 Smart CRM）開發說明

## 原則（使用者要求，必須遵守）
- 不使用任何付費 API（Claude／OpenAI／Gemini 等）作為執行時功能；推薦一律規則式。
- 不串接付款、不自動升級任何付費方案；Firebase 只能用免費 Spark 方案。
- 不把真實客戶資料、金鑰、密碼寫入 git、測試或日誌；測試與示範只用匿名資料（電話 0900-000-xxx、Email @example.com）。
- 不宣稱未測試的功能已完成；限制要寫清楚並提供替代方案。
- 介面繁體中文；日期以 Asia/Taipei 的 YYYY-MM-DD 計算（`src/lib/dates.ts`）。
- 小步提交，不重構已正常運作的模組。

## 架構
- Vite + React 19 + TypeScript，純 CSS（`src/styles.css`，CSS 變數＋深色模式），hash 路由（`src/lib/hooks.ts` 的 `useRoute`）。
- `src/lib/db.ts`：資料存取層（IndexedDB/idb）。所有讀寫都經過 `list/get/save/softDelete/putFile`；`save` 自動補 Meta、版本 +1、寫操作紀錄；`canRead` 做工作空間與擁有者隔離。
- `src/lib/store.ts`：有連動的領域操作（客戶等級歷程、聯繫紀錄重算定聯、銷售階段歷程、交易唯一、服務紀錄、標籤合併、轉介同意）。UI 不要直接拼這些邏輯。
- `src/lib/contact.ts`：ABCD 週期與聯繫狀態。`src/lib/tasks.ts`：任務由資料即時推導（key 唯一，不會重複），完成／延後／排序存在 `taskStates`。
- `src/lib/recommend.ts`：推薦引擎（純函式，有完整單元測試）。`src/lib/reports.ts`：報表與公式。
- `src/lib/csv.ts`、`ics.ts`、`backup.ts`、`demo.ts`、`image.ts`、`ocr.ts`（Tesseract.js，本機執行，語言檔由 vite 外掛打包到 `ocr-lang/`）。
- `src/voice/`（CRM 2.0 語音秘書）：純函式的規則式 NLP（normalize／datetime／intent／classify／resolver）→ `draft.ts` 由所有語句「重新推導」草稿（修正句與上下文都靠這個，不要改成累加式）→ `executor.ts` 確認後才寫入（draftId 冪等、快照比對、失敗回滾、撤銷）。UI：`VoiceAssistant.tsx`（`openVoice()` 全域開啟）、`ProductVoicePanel.tsx`。規則說明在 `docs/INTENT_RULES.md`。新增客戶模式是引導式逐題建檔（`intake.ts`＋同音字 `homophones.ts`），說明在 `docs/VOICE_INTAKE.md`。
- 語音規則：不捏造沒說的欄位；有歧義就問；建議性操作（升階、分級建議、衝突）預設不勾選；成交只認明確說法；不得把拒絕行銷的客戶改回可行銷；不得加入付費 AI。
- 頁面在 `src/pages/`，共用元件在 `src/components/ui.tsx`，各種對話框在 `src/pages/dialogs.tsx`。

## 指令
`npm run typecheck`、`npm run lint`、`npm test`、`npm run build`、`npx vite preview --port 4173`，e2e：`node e2e/smoke.e2e.cjs`、`node e2e/flow.e2e.cjs`、`node e2e/offline.e2e.cjs`、`node e2e/voice.e2e.cjs`（以 addInitScript 模擬 SpeechRecognition）。
修改語意規則後務必跑 `src/test/voice.test.ts`（15 個驗收案例）與 `voice-parse.test.ts`。

## 修改資料結構時
1. 改 `src/lib/types.ts` 與 `docs/DATA_MODEL.md`。
2. 需要新資料表或索引：在 `db.ts` 提高 `DB_VERSION`，於 `upgrade()` 依 `oldVersion` 寫遷移。
3. 更新 `backup.ts` 是否需要處理、補測試、更新 `PROJECT_STATUS.md`。

## Base44 版本
同一份程式碼放在 Base44 app 的 `src/crm/`，由 `src/routes/index.jsx` 以 `ssr: false` 延遲載入。只用 write-batch／checkpoint／deploy 等免費 API 上傳，不使用 Base44 AI 建構器。
