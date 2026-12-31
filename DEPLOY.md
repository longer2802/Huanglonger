# 各 App 個別部署

推送程式碼到 GitHub **不會**自動觸發任何 Vercel 部署（各 App `vercel.json` 的 `git.deploymentEnabled: false`）。
要更新哪個 App，就只用 Vercel API 部署那一個 App（指定專案與 commit），其他 App 不受影響、不多佔每日部署次數。

| App | 平台 | 部署方式 |
|---|---|---|
| 移動叫號機 egg-grove-call | Firebase App Hosting | 推到 `egg-grove-call-live` 分支即自動建置上線 |
| 艾格森內帳 egg-grove-books | Vercel | API 部署（預覽或正式） |
| 國道先知 highway-radar-tw | Vercel | API 部署 |
| TravelFlag travelflag | Vercel | API 部署 |
| 森林動作學院 forest-motion-academy | Vercel | API 部署 |
| 字動聲 motiontype | Vercel | API 部署 |

- 預覽：API 部署不指定 target，得到預覽網址。
- 正式：API 部署 `target: production`，一律先取得店主同意。
- 其他分支若是在這個設定之前開出來的（舊 commit 沒有這個設定），推送時仍可能觸發 Vercel。
