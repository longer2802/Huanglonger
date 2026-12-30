# 國道先知 Highway Radar — 資料來源查證紀錄

最後驗證時間：2026-12-29（UTC）

## 實際連線測試結果

| 來源 | 網址 | 測試環境 | 結果 |
|---|---|---|---|
| data.gov.tw 資料集詮釋資料 | `https://data.gov.tw/api/v2/rest/dataset/{id}` | 開發環境 | ✅ 200，可讀取 |
| 路段即時路況 LiveTraffic（data.gov.tw 37658） | `https://tisvcloud.freeway.gov.tw/history/motc20/LiveTraffic.xml` | 開發環境、Vercel 東京（hnd1）、GitHub Actions | ❌ 三處都無法連線（開發環境 TLS 被重置；Vercel 東京、GitHub Actions 連線逾時） |
| 路段基本資訊 Section（37652） | `https://tisvcloud.freeway.gov.tw/history/motc20/Section.xml` | 同上 | ❌ 同上 |
| CCTV 靜態資訊（37665） | `https://tisvcloud.freeway.gov.tw/history/motc20/CCTV.xml` | 同上 | ❌ 同上 |
| VD 靜態資訊（37661） | `https://tisvcloud.freeway.gov.tw/history/motc20/VD.xml` | 同上 | ❌ 同上 |
| TDCS 歷史資料 M05A | `https://tisvcloud.freeway.gov.tw/history/TDCS/M05A/` | 同上 | ❌ 同上 |
| 1968 即時路況網 | `https://1968.freeway.gov.tw/` | 同上 | ❌ 同上 |
| 高公局官網 | `https://www.freeway.gov.tw/` | 開發環境 | ✅ 200 |
| TDX 高速公路即時路況（data.gov.tw 161170） | `https://tdx.transportdata.tw/api/basic/v2/Road/Traffic/Live/Freeway` | 開發環境 | ⚠️ 401「Valid API Key Required」：需要免費註冊的 API 金鑰 |
| TDX 路段基本資料 | `https://tdx.transportdata.tw/api/basic/v2/Road/Traffic/Section/Freeway` | 開發環境 | ⚠️ 401，同上 |
| Geofabrik 台灣 OSM 圖資 | `https://download.geofabrik.de/asia/taiwan-latest.osm.pbf` | Vercel 東京、GitHub Actions | ✅ GitHub Actions 下載成功（約 340 MB），用來產生國道／快速公路有向路網（開發環境 TLS 被重置） |
| FOSSGIS OSRM 公益路線服務 | `https://routing.openstreetmap.de/routed-car/table/v1/driving/` | 開發環境、GitHub Actions | ✅ 200（用於起終點到交流道的一般道路車程；限低用量、免金鑰） |
| Nominatim 地點搜尋 | `https://nominatim.openstreetmap.org/search` | 開發環境 | ✅ 200（每秒最多 1 次，伺服器端節流與快取） |
| OpenFreeMap 底圖 | `https://tiles.openfreemap.org/styles/liberty` | 開發環境 | ✅ 200（免金鑰、無用量上限） |

data.gov.tw 詮釋資料記載：LiveTraffic 每 1 分鐘更新，Section、CCTV、VD 每日更新，均為 XML（motc20 v2.0 格式）。

## 判讀

- 高公局 tisvcloud 與 1968 從開發環境、Vercel 東京、GitHub Actions 三處都連不上；推測只開放台灣境內連線，但尚未得到官方確認。
- 即時資料的可行管道為 TDX，需要使用者自行免費註冊會員取得 Client ID／Client Secret（不需信用卡）。
- TDCS 歷史資料（M03A／M04A／M05A）目前只在 tisvcloud 找到，需從台灣網路下載後離線預處理。

## 目前實際使用的資料（第一版）

| 用途 | 來源 | 狀態 |
|---|---|---|
| 國道／快速公路有向路網、交流道名稱、速限 | OpenStreetMap（Geofabrik 台灣），GitHub Actions 每次修改後重新產生 `data/graph.json` | ✅ 使用中（節點 12,327、路段 13,117、交流道 897） |
| 即時車速 | TDX `v2/Road/Traffic/Live/Freeway` ＋ `Section/Freeway` ＋ `SectionShape/Freeway` | ✅ Vercel 東京實測：464 個路段、465 個形狀、464 筆即時資料。2026-12-30 改為沿道路形狀取樣多數決後，路網主線有即時車速的里程：國1、國2、國3、國3甲、國5、國6、國8 為 100%，國10 98%，國4 85%（修正前國5 只有 20%、國1／國3 約 72%，原因是彎道與長隧道的端點連線中點偏離道路） |
| 一般道路接駁時間 | FOSSGIS OSRM（OSM 路網，不含市區即時路況）；失敗時直線距離 × 1.35 ÷ 35 km/h，並標示「粗估」 | ✅ 使用中 |
| 地點搜尋 | Nominatim | ✅ 使用中 |
| 歷史車流（連假預測、最佳出發時間） | TDCS M03A／M04A／M05A | ❌ 雲端連不上，第一版不提供 |
| 省道快速公路（台61、台74、台78…）即時車速 | TDX 公路（Highway）資料 | ❌ 第一版未介接，以速限估算並標示 |
| 監視器位置與影像網址 | TDX `v2/Road/Traffic/CCTV/Freeway` | ✅ 2026-12-30 實測 1,933 支；影像網址為 HTTPS MJPEG（cctvn／cctvn5／cctvc／cctvs.freeway.gov.tw），只接受這四個主機。影像由使用者瀏覽器直接讀取，開發環境與 Vercel 無法連線驗證播放 |
| 事故、施工、封閉 | TDX | ❌ 尚未提供 |

TDX 官方壅塞等級（CongestionLevel）的定義尚未以實際資料確認；確認前，地圖顏色只用「車速 ÷ 速限」計算。

### TDX 即時路況實際欄位（2026-12-30 驗證）

`LiveTraffics[]`：`SectionID`、`LinkIDs[]`、`TravelTime`（秒）、`TravelSpeed`（km/h）、`CongestionLevelID`（字母，例如 `A`）、`CongestionLevel`（字串數字，例如 `"1"`、`"2"`）、`DataSources`（`HasVD`、`HasETAG`…）、`DataCollectTime`。
`Sections[]`：`SectionID`、`SectionName`（例如「國道5號(南港系統到石碇)」）、`RoadID`、`RoadName`、`RoadDirection`（N／S／E／W）、`SectionLength`（公里）、`SectionMile`、`SpeedLimit`。
`CongestionLevel` 數值對應的官方定義尚未查證，App 仍以「車速 ÷ 速限」決定地圖顏色。
高港高架、港西連外道路、南港聯絡道 TDX 沒有路段形狀，無法對應。
