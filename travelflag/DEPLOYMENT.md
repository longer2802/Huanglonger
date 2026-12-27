# 部署

## 第一階段：Vercel（免費 Hobby 方案）＋本機資料，不需要 Firebase

**正式網址：https://travelflag.vercel.app**（2026-12-27 部署，commit `9d06c8d`，本機模式、未啟用 Firebase）

- Vercel 新增專案 → 匯入 GitHub 倉庫 `Huanglonger` → **Root Directory 設為 `travelflag`**。
- 建置設定都在 `vercel.json`（`npm ci`、`npm run build`、輸出 `dist/`、SPA 轉址、CSP 等安全標頭、`sw.js` 不快取）。
- 環境變數**全部留空**即可（`VITE_ENABLE_FIREBASE` 沒設定＝本機模式）。`VITE_DEV_SIM` 正式版務必留空。
- 第二階段啟用雲端，見 [FIREBASE_PHASE2.md](FIREBASE_PHASE2.md)。

---

## （第二階段選用）Firebase Hosting
### Firebase Hosting（免費 Spark 方案：10GB 儲存、每日 360MB 傳輸量）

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
