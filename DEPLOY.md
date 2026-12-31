# 各 App 個別部署

每個 App 有自己的部署分支，推到哪條分支就只建置那個 App，其他 App 不受影響。

| App | 平台 | 正式分支 | 預覽分支 |
|---|---|---|---|
| 移動叫號機 egg-grove-call | Firebase App Hosting | `egg-grove-call-live` | （無，推上去即正式） |
| 艾格森內帳 egg-grove-books | Vercel | `egg-grove-books-live` | `egg-grove-books-preview` |
| 國道先知 highway-radar-tw | Vercel | `highway-radar-tw-live` | `highway-radar-tw-preview` |
| TravelFlag travelflag | Vercel | `travelflag-live` | `travelflag-preview` |
| 森林動作學院 forest-motion-academy | Vercel | `forest-motion-academy-live` | `forest-motion-academy-preview` |
| 字動聲 motiontype | Vercel | `motiontype-live` | `motiontype-preview` |

- 設定在各 App 的 `vercel.json` → `git.deploymentEnabled`：所有分支（`**`）關閉，只開自己的 live／preview 分支。
- 開發分支（`claude/*` 等）推送不會觸發任何 Vercel 部署。
- Vercel 每個專案的 Production Branch 要設成對應的 `-live` 分支（Settings → Environments → Production → Branch Tracking），推到 `-live` 才會更新正式網址。
- 推到 `-live` 一律先取得店主同意。
