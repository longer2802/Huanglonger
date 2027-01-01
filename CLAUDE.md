# Huanglonger 工作守則

## Vercel 部署
- **新專案不要開自動部署（不要「同步部署」）**：在 Vercel 建新專案時，把 Settings → Git →「Ignored Build Step」設成 `exit 0`（或不連 Git），只在使用者要求時用 create_deployment 部署那一個專案。
  - 原因：這個 repo 連了好幾個 Vercel 專案，每次 push 都會讓全部專案一起建置，吃掉免費方案每天 100 次的部署額度（2027-01-01 就因此用完）。
- **每次部署都回報剩餘額度**：部署前後數一下 team huanglonger 過去 24 小時的部署數（list_deployments，since＝現在−24h），告訴使用者「今天已用 N／100，剩 M 次」。
- 盡量把多個修改合在一起再部署。
