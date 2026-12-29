# 國道先知 Highway Radar — 資料來源查證紀錄

最後驗證時間：2026-12-29（UTC）

## 實際連線測試結果

| 來源 | 網址 | 測試環境 | 結果 |
|---|---|---|---|
| data.gov.tw 資料集詮釋資料 | `https://data.gov.tw/api/v2/rest/dataset/{id}` | 開發環境 | ✅ 200，可讀取 |
| 路段即時路況 LiveTraffic（data.gov.tw 37658） | `https://tisvcloud.freeway.gov.tw/history/motc20/LiveTraffic.xml` | 開發環境、Vercel 東京（hnd1） | ❌ 兩處都無法連線（開發環境 TLS 被重置；Vercel 東京連線逾時） |
| 路段基本資訊 Section（37652） | `https://tisvcloud.freeway.gov.tw/history/motc20/Section.xml` | 同上 | ❌ 同上 |
| CCTV 靜態資訊（37665） | `https://tisvcloud.freeway.gov.tw/history/motc20/CCTV.xml` | 同上 | ❌ 同上 |
| VD 靜態資訊（37661） | `https://tisvcloud.freeway.gov.tw/history/motc20/VD.xml` | 同上 | ❌ 同上 |
| TDCS 歷史資料 M05A | `https://tisvcloud.freeway.gov.tw/history/TDCS/M05A/` | 同上 | ❌ 同上 |
| 1968 即時路況網 | `https://1968.freeway.gov.tw/` | 同上 | ❌ 同上 |
| 高公局官網 | `https://www.freeway.gov.tw/` | 開發環境 | ✅ 200 |
| TDX 高速公路即時路況（data.gov.tw 161170） | `https://tdx.transportdata.tw/api/basic/v2/Road/Traffic/Live/Freeway` | 開發環境 | ⚠️ 401「Valid API Key Required」：需要免費註冊的 API 金鑰 |
| TDX 路段基本資料 | `https://tdx.transportdata.tw/api/basic/v2/Road/Traffic/Section/Freeway` | 開發環境 | ⚠️ 401，同上 |
| Geofabrik 台灣 OSM 圖資 | `https://download.geofabrik.de/asia/taiwan.html` | Vercel 東京 | ✅ 200（開發環境 TLS 被重置） |

data.gov.tw 詮釋資料記載：LiveTraffic 每 1 分鐘更新，Section、CCTV、VD 每日更新，均為 XML（motc20 v2.0 格式）。

## 判讀

- 高公局 tisvcloud 與 1968 從開發環境、Vercel 東京兩處都連不上；推測只開放台灣境內連線，但尚未得到官方確認。
- 即時資料的可行管道為 TDX，需要使用者自行免費註冊會員取得 Client ID／Client Secret（不需信用卡）。
- TDCS 歷史資料（M03A／M04A／M05A）目前只在 tisvcloud 找到，需從台灣網路下載後離線預處理。
