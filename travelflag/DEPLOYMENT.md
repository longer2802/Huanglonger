# 部署

> **目前沒有任何正式網址。** 還沒有 Firebase 專案，所以沒有部署；我也沒有建立假的網址。正式部署需要你先完成 [FIREBASE_SETUP.md](FIREBASE_SETUP.md)，並同意部署該版本。

## Firebase Hosting（免費 Spark 方案：10GB 儲存、每日 360MB 傳輸量）

```bash
cd travelflag
npm ci
npm run typecheck && npm run lint && npm test
npm run build                      # 產生 dist/（.env 會在這一步嵌入）
npx firebase deploy --only hosting,firestore:rules --project <你的專案ID>
```

完成後網址是 `https://<專案ID>.web.app`。

### 預覽頻道（正式上線前先看）

```bash
npx firebase hosting:channel:deploy preview --expires 7d
```

## 部署前檢查

- [ ] `.env` 的 `VITE_DEV_SIM` 是空的（正式版不開 GPS 模擬）
- [ ] `.env` 的 `VITE_USE_EMULATORS` 是空的
- [ ] `firebase use` 指向 TravelFlag 專案，不是其他專案
- [ ] Authentication 的授權網域包含 `<專案ID>.web.app`
- [ ] 在手機上實測（見 TEST_REPORT.md 的實機清單）

## 設定說明（firebase.json）

- SPA：所有路徑改寫到 `/index.html`
- 安全標頭：CSP（只允許 Wikipedia、Wikidata、OpenFreeMap、Firebase、Google Fonts）、`nosniff`、`Referrer-Policy`、`Permissions-Policy: geolocation=(self)`
- `/assets/**` 長期快取；`sw.js` 不快取（確保 PWA 更新）

## 不使用

Cloud Functions、App Hosting、Cloud Storage（都需要 Blaze 付費方案）。
