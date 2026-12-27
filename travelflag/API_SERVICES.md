# 使用的外部服務

所有服務都**免費、免 API 金鑰**，前端沒有任何私人金鑰。

| 服務 | 用途 | 端點 | 授權／條款 | 金鑰 |
|---|---|---|---|---|
| Wikipedia（zh／en／ja） | 附近景點（Geosearch）、名稱搜尋、導覽文章（TextExtracts） | `https://{zh,en,ja}.wikipedia.org/w/api.php` | 文章 CC BY-SA 4.0；[API 使用規範](https://www.mediawiki.org/wiki/API:Etiquette) | 不需要 |
| Wikidata | 合併多語條目（QID）、類型（P31）、國家（P17→P297）、行政區（P131）、文化遺產（P1435） | `https://www.wikidata.org/w/api.php` | 資料 CC0 | 不需要 |
| OpenFreeMap | 向量地圖圖資、字型、圖示 | `https://tiles.openfreemap.org/styles/liberty` | 免費、無請求上限、允許商業使用；需標示 © OpenMapTiles © OpenStreetMap contributors | 不需要 |
| Firebase Auth／Firestore | 登入、雲端同步（設定後才使用） | Firebase SDK | Spark 免費方案 | 公開設定值（非密碼） |
| Google Fonts | Noto Sans TC、Inter | `fonts.googleapis.com` | OFL | 不需要 |
| Web Speech API | 語音朗讀 | 瀏覽器內建 | — | 不需要 |

## Wikimedia 使用方式（遵守 API 規範）

- `Api-User-Agent: TravelFlag/0.1 (https://github.com/longer2802/Huanglonger)`：瀏覽器不能修改 User-Agent，這是 Wikimedia 建議的識別方式；不含私人 Email
- 同一主機最多 2 個同時請求，請求間隔至少 250ms
- 相同網址進行中時共用結果（去重）；結果存在 IndexedDB（geosearch 1 天、Wikidata 7 天、文章 14 天）
- HTTP 429／503：依 `Retry-After` 等待後重試；仍失敗時顯示「查詢太頻繁」
- 只有位置移動超過 max(150m, 範圍/3) 或 10 分鐘後才重新查詢；切換頁面時取消（AbortController）
- 座標四捨五入到小數點後 3 位（約 110 公尺）再送出

## OpenFreeMap 使用方式

- 只透過 `services/tiles.ts` 的 TileProvider 取得 style（之後要換成自架 PMTiles 只改這個檔案）
- 不使用 OpenStreetMap 官方 `tile.openstreetmap.org`
- 不預先下載、不離線快取圖磚（PWA 的 runtimeCaching 為空）
- MapLibre 自動顯示版權標示

## 景點資料真實性

- 景點、座標、描述都來自 Wikipedia／Wikidata 的即時回應；距離由 App 依你的 GPS 計算
- 導覽只擷取原文句子，不改寫、不補充；某語言沒有條目時明確告知，不會拿別的語言冒充
- 開發者模擬只模擬「你的位置」，景點仍然向真實 API 查詢
- 自動化測試使用標示為「（測試）」的假資料攔截 API（見 `e2e/fixtures.ts`、`tests/unit/*`），不會出現在 App
