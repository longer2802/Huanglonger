# 架構與技術決策

## 核心原則：一個時間驅動的渲染函式

```
renderFrame(project, timeMs, ctx, options)
```

預覽、縮圖、簡報播放、PNG、GIF、MP4、WebM、PNG 序列、字幕燒錄**全部呼叫同一個函式**，所以「看到什麼就輸出什麼」。
畫面只由 `project`（純 JSON）與 `timeMs` 決定；隨機效果使用 `project.seed` 的固定亂數，同一個作品每次輸出結果完全一致。
棋盤格、安全區、選取框只在 `options` 要求時才畫，不會進入輸出檔。

## 目錄

| 路徑 | 職責 |
|---|---|
| `src/engine/types.ts` | 專案資料模型（圖層、樣式、動畫、裝飾、背景、字幕、海報） |
| `src/engine/layout.ts` | 排版：字素切分、避頭尾、平衡換行、二分搜尋自動縮放、直書、弧形；結果快取 |
| `src/engine/anim.ts` | 39 種動畫 → 每個字的位移／縮放／旋轉／透明／遮罩等參數 |
| `src/engine/render.ts` | 繪製順序：背景 → 後方裝飾 → 圖層（長陰影 → 立體 → 投影 → 發光 → 多層描邊 → 填色 → 內描邊／高光）→ 字幕 → 前方裝飾 |
| `src/engine/decor.ts` | 18 種綜藝裝飾 |
| `src/engine/fonts.ts` | Google Fonts（OFL）載入、匯出前等待字型、使用者字型註冊 |
| `src/audio/` | 音效引擎：`sfx.ts` 36 種合成音效、`bgm.ts` 13 種配樂、`design.ts` 氛圍組與「動畫→音效」對應及時間換算、`render.ts` 離線合成整段音軌與 WAV、`player.ts` 編輯器預覽同步 |
| `src/templates/` | 86 款模板（純資料）＋ `applyTemplate`（換模板保留文字）＋ 數字／關鍵字自動偵測 |
| `src/store/` | Zustand 編輯器狀態（復原／重做、手勢合併、自動儲存）、IndexedDB 儲存、品牌套件 |
| `src/export/` | 各格式匯出、能力偵測、替代方案 |
| `src/asr/whisper.ts` | 選用語音辨識（CDN 動態載入 Transformers.js，平常不下載） |
| `src/ui/` | 首頁、編輯器（手機／桌機兩種版面）、作品、簡報、各面板 |

## 匯出與替代方案

| 需求 | 主要做法 | 替代方案 |
|---|---|---|
| MP4 | WebCodecs + Mediabunny（H.264，逐格精準） | 沒有 WebCodecs → MediaRecorder 即時錄製（秒數可能略有誤差，介面會說明） |
| 透明影片 | VP9 WebM + alpha，輸出後**實際解碼檢查透明度** | 透明度沒保留 → 不交付假檔案，改提供透明 PNG 序列 ZIP |
| 綠幕 | MP4 + 純綠背景 | — |
| GIF | Web Worker + gifenc 量化（不卡畫面） | — |
| PNG 序列 | fflate 串流打包 `frame_0001.png…` | — |
| 字幕燒錄 | Mediabunny Conversion：逐格解碼 → renderFrame 疊字 → 重新編碼，原音軌保留 | 無法解碼的格式 → 提示轉成 H.264 MP4 |

H.264 不支援透明；介面從不宣稱 MP4 可以透明。

## 為什麼這樣選

- **Canvas 2D 而不是 WebGL**：iPhone Safari 相容性最好、記憶體可預期；顏色調整用 HSL 計算而不是 `ctx.filter`（Safari 不支援）。
- **純前端、無伺服器**：零成本、隱私（影片與作品不上傳）、Vercel 免費方案即可。
- **Mediabunny**：純 TypeScript、MPL-2.0、同時支援 MP4／WebM 封裝與轉檔，比 ffmpeg.wasm 小非常多。
- **大型功能延遲載入**：影片編碼、編輯器、作品頁、簡報頁各自分包；語音辨識模型只有使用者按下才下載。
