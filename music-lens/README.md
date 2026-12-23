# 聽歌懂歌 Music Lens

AI 數位森林出品。手機優先的 PWA：聽到歌 → 看懂歌詞。雙語動態歌詞、手動搜尋、LRC 匯入、瀏覽器本機翻譯、收藏離線查看。

**第一階段原則：零成本。** 不綁信用卡、不用付費 API、不用生成式 AI API、不用非官方 API。

## 技術

Next.js 15（App Router）、TypeScript、Tailwind CSS 4、Lucide、Dexie（IndexedDB）、MediaRecorder、
自寫 LRC 解析器與同步引擎、Transformers.js（ONNX，Web Worker，WASM；實機發現 WebGPU 會輸出亂碼，已停用）、OpenCC、Vercel Serverless Functions。

## 本機開發

```bash
cd music-lens
npm install
cp .env.example .env.local   # 不填任何金鑰也能運作
npm run dev                   # http://localhost:3000
npm run typecheck && npm test # 型別檢查與單元測試
npm run build && npx next start -p 3311
BASE=http://localhost:3311 node e2e/mobile.e2e.cjs   # 手機版端對端（含真實網路步驟）
```

`.env.local` 絕對不要提交。金鑰只放伺服器端環境變數，**不可**加 `NEXT_PUBLIC_` 前綴。

## 環境變數

| 變數 | 預設 | 說明 |
|---|---|---|
| `AUDD_API_TOKEN` | 空 | AudD 金鑰，只在伺服器端使用 |
| `ENABLE_MUSIC_RECOGNITION` | `false` | 不是 `true` 就完全不呼叫 AudD |
| `DAILY_RECOGNITION_LIMIT` | `0` | 每日上限，0 = 不允許 |
| `TOTAL_RECOGNITION_LIMIT` | `0` | 總上限，0 = 不允許 |
| `NEXT_PUBLIC_ENABLE_LRCLIB` | `true` | 設為 `false` 即關閉線上歌詞 |

## 外部服務清單（皆免費，Phase 0 已查證官方文件）

| 服務 | 用途 | 費用／限制（官方原文重點） | 呼叫方式 |
|---|---|---|---|
| AudD | 聽歌辨識 | 註冊送 300 次、**14 天內**有效、不需信用卡；之後月費 US$5 起。官方 FAQ：免費額度「Not for production use」。回應有 `timecode`（片段在歌曲中的時間）。 | 只經 `/api/recognize` 伺服器端代理，預設關閉 |
| LRCLIB | 同步歌詞 | 免費、不需金鑰、CORS 開放；要求識別用戶端（瀏覽器用 `Lrclib-Client` 標頭）；未識別 ~45 次/分/IP、已識別 ~90 次/分/IP | 使用者瀏覽器直接呼叫 `/api/search`、`/api/get` |
| MusicBrainz | 歌曲資訊、封面對應 | 每 IP 平均每秒 1 次，超過全部 503 | 瀏覽器直接呼叫，App 端強制間隔 1.1 秒 |
| Cover Art Archive | 專輯封面 | 免費；圖片權利屬原權利人 | `<img>` 直接載入，失敗就不顯示 |
| Hugging Face | 下載翻譯模型檔 | 免費公開模型；只下載檔案，不使用推論 API | 使用者同意後由瀏覽器下載並快取 |

## 費用報告

| 項目 | 方案 | 費用 |
|---|---|---|
| Vercel 託管 | Hobby（免費，個人非商業用途） | 0 |
| GitHub | 免費 | 0 |
| AudD | 未啟用（預設關閉） | 0 |
| LRCLIB／MusicBrainz／Cover Art Archive | 免費公開服務 | 0 |
| 翻譯 | 使用者手機本機運算 | 0 |

風險與防護：辨識預設關閉＋上限 0；就算開啟，AudD 註冊不需信用卡，沒有綁卡就無法扣款（這是推論，官方未明寫額度用完後的行為）。
Vercel Hobby 有頻寬與函式用量上限，超過只會被限制，不會自動升級付費。翻譯模型由 Hugging Face 提供，不消耗本站頻寬；
`public/ort` 的 ONNX Runtime WASM（約 11～21 MB）只在使用者按翻譯時下載一次，會計入 Vercel 頻寬。
**Vercel Hobby 條款限非商業用途**；若日後要商業化（廣告、訂閱），需改用付費方案或其他平台，屆時須先取得同意。

## 翻譯模型報告

| 模型 | 用途 | 量化檔大小（q8） | 授權 |
|---|---|---|---|
| Xenova/opus-mt-en-zh | 英→中（簡）→ OpenCC 轉台灣繁體 | encoder 52.9 MB + decoder 60.2 MB + tokenizer 6.4 MB ≈ 120 MB | 原始模型 Helsinki-NLP/opus-mt-en-zh：Apache-2.0（Xenova 轉檔頁未另註明） |
| Xenova/opus-mt-ja-en | 日→英，再接英→中（實驗性） | ≈ 115 MB | 原始模型 Apache-2.0 |
| Xenova/opus-mt-ko-en | 韓→英，再接英→中（實驗性） | ≈ 120 MB | 原始模型 Apache-2.0 |

實測（Node 與 Chromium）：英翻中每句約 0.1～0.3 秒。品質屬「看得懂大意」等級，例如
「Don't let go of my hand → 不要放開我的手」正確；「I've been walking down this empty road → 我走在這條空無路邊」不通順。
已加上 `repetition_penalty 1.3`、`no_repeat_ngram_size 2` 減少重複字。日韓文需兩段翻譯，品質更差，標示為實驗性。

## 測試結果

- 單元測試（vitest）：39/39 通過（含分享文字與捷徑回傳解析） — LRC 解析（多時間標籤、offset、雙語、逐字）、同步引擎、辨識時間換算、額度管制、AudD 回應轉換、版本比對、語言判斷。
- 手機端對端（Playwright，iPhone 13）：48/48 通過（不含模型下載步驟；含 iPhone 捷徑、Android、電腦三種模式；含模型下載的完整版先前 35/35 通過），含真實網路：LRCLIB 搜尋、MusicBrainz 封面、捷徑網址與分享文字帶入後自動開啟歌詞。
- 錄音流程端對端：10/10 通過 — Chromium 假麥克風錄音 → `/api/recognize` → 真實 AudD（官方免帳號測試金鑰 `test`）回應；來源檢查、大小限制、狀態 API 不洩漏金鑰。
- **未測試**：真正的歌曲辨識成功（需要真實音樂錄音＋使用者自己的 AudD 帳號）；實體 iPhone Safari／Android Chrome（僅以 Chromium 模擬手機尺寸）。

## 已完成／未完成

已完成：手動搜尋、LRC 檔案與貼上匯入、雙語動態歌詞（行級高亮；來源有逐字時間才逐字高亮）、本機時鐘同步、±0.5／±1 秒校正（每首歌記住）、點歌詞跳轉、拖曳進度、手動輸入時間重新同步、
本機翻譯（同意後下載、進度顯示、可刪除模型）、繁簡轉換、收藏／最近紀錄（IndexedDB）、匯出 JSON、全部清除、離線開啟 App 與已保存歌詞、
麥克風辨識流程（錄音、隱私說明、伺服器代理、額度管制、失敗退回額度）、PWA（manifest、圖示、Service Worker、安全區域）、安全標頭（CSP 等）。

未完成／限制：
- 公開辨識預設關閉。Vercel 函式沒有免費、免綁卡的持久化原子計數器，目前額度只存在單一執行個體記憶體，冷啟動會歸零，不能當全站額度 → 只適合開發者自己短期測試。
- LRCLIB 歌詞的著作權：LRCLIB 未說明歌詞授權。App 只即時顯示、標示來源、不保存；是否公開提供此功能需由你決定（可用環境變數關閉）。
- 翻譯品質有限（見上）。
- 封面依賴 MusicBrainz 搜尋，可能找不到或對錯版本。

## KTV 式同步歌詞

- 同步不等翻譯：拿到有時間軸的歌詞與目前秒數後，立刻標亮並捲動到正在唱的那句（停在畫面約 38% 高度）。
- 目前這句放大、高亮；已唱過變暗；有逐字時間時原文逐字變色，沒有就整句高亮；中文在同一句下方一起高亮，可切換「中文為主／原文為主」。
- 翻譯在背景進行：從目前這句開始，先往後、再回頭補前面（第一批 6 句、之後每批最多 16 句），每批翻好就更新；相同的句子（副歌）只翻一次。未翻好的句子顯示「翻譯中…」。中文一行對一行填回，不改任何一句的時間。
- 翻譯結果只存在手機：獨立的 IndexedDB 資料庫 `music-lens-translations`（以歌名＋歌手＋語言為索引，最多 300 首），不動到原本收藏資料庫的結構；「收藏 → 全部清除」會一併清除。伺服器不保存歌詞或翻譯。
- 沒有時間軸的歌詞不假裝同步，顯示「這首歌沒有同步歌詞」。
- 測試：`node e2e/ktv.e2e.cjs`（Let It Be／The Beatles，LRCLIB 真實歌詞＋本機伺服器翻譯）。

## 用手機內建辨識帶入歌曲（免費、不限次數）

- iPhone：建立名為「聽歌懂歌」的捷徑（「辨識音樂」→「停止並輸出」，共 3 步）。之後在 App 按麥克風，會用 `shortcuts://x-callback-url/run-shortcut` 叫出捷徑，Shazam 辨識完由 iOS 打開 `x-success` 並附上 `result`，App 自動搜尋並開啟歌詞。也支援 `/?title=&artist=` 網址參數。
- Android：安裝 PWA 後，在 Google「搜尋歌曲」、Google 助理、畫圈搜尋或 Shazam App 的結果按「分享 → 聽歌懂歌」（manifest `share_target`）。分享文字沒有官方格式，`lib/incoming.ts` 盡量解析，拆不出歌手就用整串文字搜尋。
- 限制：兩種方式都拿不到歌曲播放位置，需點一下正在聽的那句歌詞對準。iPhone 捷徑會用 Safari 開啟，Safari 與主畫面 App 的收藏分開保存。未在實機驗證：x-callback-url 回傳 result 的行為、Shazam 媒體輸出的文字內容、Shazam／Google 實際分享的文字格式。

## PWA 安裝

- iPhone（Safari）：開啟網址 → 分享按鈕 → 「加入主畫面」。
- Android（Chrome）：開啟網址 → 右上角選單 → 「安裝應用程式」或「加到主畫面」。

## 未來建議

1. 若要公開辨識：先找免綁卡的持久化計數（或改成「使用者自備 AudD 金鑰、只存在自己手機」）。
2. 翻譯品質：評估更大的免費開源模型（如 NLLB-200 distilled 600M，約 600 MB q8，授權 CC-BY-NC 需注意非商業限制）。
3. 歌詞授權：若要商業化，需洽談正式歌詞授權（如 Musixmatch、LyricFind，皆為付費）。
