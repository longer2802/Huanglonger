# 國道先知 Highway Radar

台灣國道即時路況與避塞路線比較 PWA。輸入出發地、目的地與出發時間，比較國1、國3與合法轉換方案（國8、國10、台61、台74、台78、台82、台84、台86…），推薦一條路線，用 App 內的即時導航開車（依路況、封閉與高乘載自動改道），或交給 Google 地圖、Apple 地圖。

> 範圍：**即時路況＋路線比較＋沿途監視器＋最新消息（高乘載、匝道管制、封閉施工）**。連假預測已移除（需要的歷史資料雲端無法取得）。

## 功能狀態

| 功能 | 狀態 | 說明 |
|---|---|---|
| 首頁輸入、GPS、地點搜尋、出發時間 | ✅ | 拒絕定位時會提示改為手動輸入 |
| 有向路網路線比較 | ✅ | 不逆向、不跨越分隔島、不使用不存在的交流道（只沿 OSM 有向路段） |
| 國1／國3／轉換方案比較 | ✅ | 驗收案例：高雄 → 台北（e2e）；屏東九如 → 台北市政府（路網單元測試） |
| 逐段時間推進 | ✅ | 每一段用「抵達該段的時間」查車速 |
| 封閉與高乘載管制避開 | ✅ | 高公局施工封閉 RSS（匝道封閉、主線全線封閉）＋連假疏導新聞稿（封閉入口、高乘載管制），依「抵達該路段的時間」判斷；可設定車上 3 人以上 |
| App 內即時導航 | ✅ | GPS 跟隨、下一個轉換／下交流道、語音提醒、螢幕常亮；每 3 分鐘依最新路況重新規劃（快 5 分鐘以上才改道），偏離路線立即從目前位置重新規劃（在主線上會沿同方向接續）。只導航國道／快速公路層級，一般道路轉彎請依路標；畫面要保持開啟（網頁無法在背景持續定位） |
| Google／Apple 地圖交接 | ✅ | 開啟前會提醒：外部地圖無法依本 App 的路況與管制即時改道。Google 帶最多 3 個途經點；Apple 只能帶起終點 |
| 全台路況地圖 | ✅ 介面 | 沒有即時資料時路段一律灰色，不用速限冒充路況 |
| TDX 即時車速 | ⏳ 等金鑰 | 程式已完成，需設定金鑰後實測欄位與路段對應 |
| 我的收藏、查詢紀錄、清除個人資料 | ✅ | 只存在裝置的 IndexedDB，不上傳、不存 GPS 軌跡 |
| 監視器即時影像（地圖、路線沿途） | ✅ | TDX 監視器清單；影像由瀏覽器直接向高公局讀取 |
| 最新消息：高乘載、匝道管制、封閉施工 | ✅ | 高公局官網 RSS（最新消息、道路施工封閉）＋公路局消息（TDX），10 分鐘更新 |
| 連假預測、最佳出發時間 | 已移除 | 需要 TDCS 歷史資料；雲端連不上 tisvcloud |

## 演算法

1. **路網**：GitHub Actions 下載 Geofabrik 台灣 OSM 圖資，`scripts/osm/extract_freeways.py` 取出 motorway／trunk 及其匝道，`scripts/graph/build-graph.ts` 依 `oneway` 建成有向圖（`data/graph.json`）。
2. **出入口**：只接受能連到國道主幹強連通區塊的入口與出口，避免孤立的市區高架。起終點到出入口的時間由 OSRM 計算。
3. **路線搜尋**：時間相依 A*（啟發式＝直線距離 ÷ 130 km/h）。每一段的旅行時間 = 長度 ÷ 該段在「抵達時間」的車速。
4. **多方案**：最快、國1為主、國3為主、每條東西向聯絡道路各試一次轉換，再加上懲罰法找替代路線；相同道路序列只留一條，比最快慢 30% 以上的繞路不列出。
5. **推薦**：最快路線若比轉換最少的路線快不到 10 分鐘，就推薦較單純的那條，並寫出理由。
6. **車速模型**：20 分鐘內進入的路段用 TDX 即時車速；更晚的路段以指數權重逐漸回到速限（標示「近期推估」）；沒有即時資料時用速限（標示「速限估算」，可信度低）。車速 ≤0、−99 或大於 150 視為無效資料。

## 設定 TDX 金鑰（免費）

1. 到 https://tdx.transportdata.tw/ 註冊會員，在「會員中心 → 資料服務」建立 API 金鑰。
2. 到 Vercel 專案 **highway-radar-tw → Settings → Environment Variables** 新增 `TDX_CLIENT_ID`、`TDX_CLIENT_SECRET`。
3. 重新部署。**不要**把金鑰貼在聊天、程式碼或 GitHub。

## 免費／付費

全部使用免費服務：Vercel Hobby、GitHub Actions（公開 repo）、TDX 免費會員、OpenStreetMap／Geofabrik、FOSSGIS OSRM、Nominatim、Photon（komoot）、OpenFreeMap。沒有需要信用卡的服務。

## 開發

```bash
npm install
npm run dev            # http://localhost:3000
npx vitest run         # 單元測試（真實路網）
npx playwright test --trace off   # 端對端（iPhone、Android、桌機）
npm run lint && npx tsc --noEmit && npm run build
npx tsx scripts/graph/build-graph.ts   # 由 data/osm/freeway-ways.json.gz 重建路網
```

資料來源與實測結果見 [DATA_SOURCES.md](./DATA_SOURCES.md)。地圖與路網 © OpenStreetMap 貢獻者（ODbL）。
