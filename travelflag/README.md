# TravelFlag｜旅旗・我的行動導遊

> 走遍世界，留下屬於自己的旗幟。

在 3D 地球上插上自己設計的旗幟；走到景點附近時，App 會提示你抵達，並把維基百科文章整理成可以聆聽的語音導覽。之後會整合進「AI 數位森林」平台。

## 功能（第一版）

| 功能 | 說明 |
|---|---|
| 3D 地球 | MapLibre globe 投影＋OpenFreeMap 免費向量圖資；星空背景、慢速自轉（操作時暫停、尊重「減少動態效果」）、回到全景、定位、2D／3D 切換、旗幟聚合、背面自動遮蔽、無 WebGL 時改用清單 |
| 旗幟設計 | 6 種形狀、5 種背景、8 種圖示、文字、圖片（PNG／JPG／WebP，自動壓縮）、4 種旗桿、復原／重做、匯出透明 PNG |
| 附近景點 | 維基百科中／英／日 Geosearch＋Wikidata 合併去重、類型判斷、排序；也可以用名稱搜尋 |
| 抵達偵測 | 範圍 100／200（預設）／500／1000／3000 公尺；遲滯、30 分鐘冷卻、精準度檢查、多景點候選清單；只有使用者按「插旗」才建立紀錄 |
| 語音導覽 | 快速認識 30 秒／標準 2 分鐘／深度 5 分鐘；擷取式整理（不改寫、不補充）；繁中／英／日／韓（沒有該語言條目時明確告知，可用 Google 翻譯開啟原文）；iPhone Safari 分句播放；文字可對照閱讀；標示來源與 CC BY-SA 授權 |
| 插旗紀錄 | GPS 抵達與手動補登分開記錄；心情、心得、1～5 星評分、照片（壓縮後存本機）；補登紀錄可改日期；同日重複提醒 |
| 旅遊成就 | 插旗、國家、城市、旅行次數；足跡分布圖、年度統計、旅遊時間軸、照片回顧；五大洲；台灣 22 縣市、日本 47 都道府縣；15 個成就；分享卡 PNG（9:16、1:1） |
| 本機備份 | JSON 完整匯出（含照片與旗幟）、匯入合併還原、重複辨識、上次備份時間提醒、刪除前確認 |
| 帳號與同步 | 第一階段不需要 Firebase（IndexedDB 本機模式）；`VITE_ENABLE_FIREBASE=1` 才啟用，見 FIREBASE_PHASE2.md；設定後可用 Email／Google 登入或訪客模式；離線佇列同步；訪客資料可搬入帳號 |
| PWA | 可加入主畫面、離線開啟 App 外殼（地圖圖磚不離線快取） |
| 開發者模擬 | 15 個景點座標；明顯標示、獨立資料空間；正式建置預設關閉 |

## 快速開始

```bash
cd travelflag
npm install
npm run dev          # http://localhost:5190（開發模式會開啟 GPS 模擬）
npm run build        # 正式建置到 dist/
npm run preview      # http://localhost:4320
```

沒有 `.env` 時 App 以「本機模式」運作（資料存在瀏覽器 IndexedDB）。要啟用登入與雲端同步，請看 [FIREBASE_SETUP.md](FIREBASE_SETUP.md)。

## 測試

```bash
npm run typecheck
npm run lint
npm test             # Vitest 單元測試
npm run test:rules   # Firestore 安全規則（需要 Java 25 以上，會啟動 Emulator）
npm run e2e          # Playwright（360／390／430／桌機）
```

結果見 [TEST_REPORT.md](TEST_REPORT.md)。

## 技術

React 19、TypeScript、Vite、Tailwind CSS 4、Lucide、Zustand、React Router、Motion、vite-plugin-pwa、MapLibre GL JS 6、Dexie（IndexedDB）、Firebase Modular SDK（Auth、Firestore）、OpenCC、Web Speech API。

## 文件

- [FIREBASE_SETUP.md](FIREBASE_SETUP.md)：建立 Firebase 專案（免費 Spark 方案）
- [DEPLOYMENT.md](DEPLOYMENT.md)：部署到 Vercel（第一階段）
- [FIREBASE_PHASE2.md](FIREBASE_PHASE2.md)：第二階段 Firebase 串接
- [API_SERVICES.md](API_SERVICES.md)：使用的外部服務與條款
- [COST_ANALYSIS.md](COST_ANALYSIS.md)：成本分析
- [PRIVACY.md](PRIVACY.md)：隱私說明
- [TEST_REPORT.md](TEST_REPORT.md)：測試報告
- [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md)：進度、未解決問題、2.0 建議

## 目錄

```
src/
  components/  Globe（地球）、ArrivalSheet（抵達卡）、FlagImage、SimPanel
  pages/       Map、Nearby、Plant、Passport、Me、Attraction、Designer、Visit
  services/    http（節流／快取／重試）、attractions、guide、speech、arrival、location、tiles、opencc、sim
  flags/       旗幟資料模型、SVG 渲染、圖片壓縮
  lib/         db（Dexie）、repo、sync、firebase、geo、types
  stats/       統計、成就、台灣縣市與日本都道府縣
  share/       分享卡
tests/unit     單元測試　tests/rules  安全規則測試　e2e  端對端測試
```

## 景點資料來源（全部免費、免金鑰）
| 來源 | 用途 | 授權／規範 |
|---|---|---|
| Wikipedia（zh/en/ja/ko） | 附近景點、名稱搜尋、語音導覽文章 | CC BY-SA；Api-User-Agent 識別、節流、快取 |
| Wikidata | 名稱搜尋、座標（P625）、國家、類型、主要照片（P18） | CC0 |
| Wikimedia Commons | 景點照片；沒有指定照片時用附近 200 公尺拍攝的照片（會標示） | 各檔案授權（多為 CC BY／BY-SA），顯示作者與授權 |
| OpenStreetMap Nominatim | 地址反查、維基沒收錄地點的補充搜尋、自建地標自動填入國家城市 | ODbL；[使用規範](https://operations.osmfoundation.org/policies/nominatim/)：整個 App 每秒最多 1 次、只在使用者操作時查詢、快取、標示來源 |
| OpenFreeMap | 地圖圖資 | 免費、標示 OpenStreetMap 版權 |

未採用：Google Places（需綁定付費帳戶）、Geoapify／OpenTripMap／Foursquare（需要 API 金鑰，放在前端會外流，需另建後端代理）、Overpass API（公用伺服器對整個 App 的每日用量限制很低）。
