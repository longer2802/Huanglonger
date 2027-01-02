# 藥記得 MedRemember

Base44（TanStack Start）App 的原始碼備份。正式程式在 Base44 app `6b38c3cb3a6b51ea824c5dd1`。

- `src/lib/webpush.server.js`：Web Push（RFC 8291 aes128gcm + VAPID ES256），只用 Web Crypto
- `src/lib/care.server.js`：排程展開、分段提醒、家人通知、庫存與回診提醒（冪等）
- `src/lib/server-fns.js`：所有前端呼叫的伺服器函式（含授權檢查）
- `base44/actors/ReminderClock`：每位使用者一個定時器，到時間呼叫 `/api/public-routes/tick`
- `src/routes/api/public-routes/dispatch.js`：外部備援排程（需 CRON_KEY）

金鑰（VAPID、CRON_KEY、LINE）只存在 Base44 Secrets，不在這個 repo。
