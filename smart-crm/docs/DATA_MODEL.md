# 資料模型

型別定義：`src/lib/types.ts`。儲存：瀏覽器 IndexedDB 資料庫 `smart-crm`（版本 2；名稱沿用以保留既有資料），每個集合一個 object store，皆有 `workspaceId` 索引。

## 共用欄位（Meta）
每筆主要資料都有：

| 欄位 | 說明 |
|---|---|
| id | 字串 ID（前綴＋時間＋亂數） |
| workspaceId | 工作空間：`ws_main` 正式資料、`ws_demo` 示範資料 |
| ownerId | 擁有者（目前為本機使用者 `u_local`） |
| createdAt / updatedAt | ISO 時間 |
| createdBy / updatedBy | 建立者／最後修改者 |
| deletedAt | 軟刪除時間；有值時列表不顯示，可在「資料備份」還原 |
| version | 每次儲存 +1（未來雲端同步做衝突判斷用） |
| syncStatus | local／pending／synced／error（目前一律 local） |

讀取權限（`db.ts` 的 `canRead`）：同一工作空間，且 ownerId 或 assignedUserId 是目前使用者。

## 集合

| 集合 | 用途與主要欄位 |
|---|---|
| customers | 客戶。code（C00001 自動）、name、生日、電話、LINE、Email、縣市、職業、公司、家庭、子女、來源、referrerId、grade A–D、segmentTagIds、needTagIds、primaryNeedTagIds（needTagIds 子集合）、interestTagIds、scenarioTagIds、lifeStage、budgetMin/Max/Period/Currency、rejectedCategories、marketingConsent、doNotContact、contactPaused、firstContactBase、lastEffectiveContactAt、nextContactDate（依週期計算後存下）、photoId、assignedUserId、note |
| customerGradeHistory | 等級變更：customerId、from、to、reason |
| customerRelationships | 人脈：fromCustomerId、toCustomerId、type（配偶…其他）、note；同一對同類型不可重複 |
| tags | 標籤：name、group（segment／need／interest／scenario／custom）、active、mergedInto |
| products | 商品：code（P00001）、name、category、brand、photoIds、介紹／特色／優缺點／限制／風險／FAQ／異議等文字、price/priceMin/priceMax、pricePeriod（once／month／year）、currency、segmentTagIds、notSuitableSegmentTagIds、lifeStages、needTagIds、excludeTagIds、requiredTagIds、scenarioTagIds、ageMin/Max、link、dataSource、dataUpdatedAt、status（active／inactive） |
| contactLogs | 聯繫紀錄：customerId、opportunityId、at、stage、channel、result、**effective**（只有 true 才重算定聯）、content、reaction、needs、concerns、objections、nextAction、nextDate、attachmentIds |
| salesOpportunities | 銷售機會：name、customerId、productId、stage 1–8、amount、currency、margin、probability、expectedCloseDate、last/nextFollowUpDate、status（進行中／已成交／未成交／暫緩／已取消）、closedAt、lostReason、competitor、overrideExclusion |
| salesStageHistory | 階段與狀態歷程：opportunityId、from、to、statusFrom、statusTo、at |
| transactions | 成交交易：opportunityId（每個機會最多一筆有效交易）、customerId、productId、amount、currency、date。**所有營收報表只加總這張表** |
| serviceCases | 服務案件：code（S00001）、customerId、title、description、category、productId、stage 1–6、priority P1–P4、status、openedAt、dueDate、dueTime（HH:MM，選填，需搭配 dueDate）、assignee、resolution、completedAt、feedback、satisfaction 1–5、followUpDate、gifts[]、attachmentIds |
| serviceLogs | 服務處理紀錄：caseId、at、note、stage、status |
| tasks | 自訂待辦：title、customerId、category、dueDate、dueTime（HH:MM，選填）、done、doneAt |
| taskStates | 推導任務的覆寫：key、postponedTo、manualRank、done、doneAt、title、source、customerId |
| appointments | 預約：title、customerId、date、time、durationMin、location、note |
| referrals | 轉介：referrerId、referredCustomerId、referredName、referredPhone、status、consent、note。consent=false 時狀態只能是「尚未取得聯繫同意」或「暫不聯繫」 |
| recommendationResults | 推薦快照與「暫不推薦」：customerId、productId、score、level、excluded、dismissed、computedAt |
| settings | 設定：gradeCycles、remindDays、salesStages、serviceStages、productCategories、theme、userName、plan（free／pro／team，未串接付款）、maskSensitive、各類編號序號 |
| files | 照片與附件（Blob）：ownerType、ownerId、name、type、size。**只存在本機，不會跨裝置同步** |
| auditLogs | 操作紀錄：at、userId、action、entity、entityId、detail（不可由 UI 修改） |
| workspaces | 工作空間清單 |
| voiceOps（2.0） | 語音操作紀錄：draftId（唯一，防重複寫入）、transcript（辨識後文字，不存錄音）、status（done／undone／failed）、summary、created[]、updated[]（含修改前快照，供撤銷）、error |

### CRM 2.0 新增欄位（全部選填，舊資料不需轉換）
| 集合 | 欄位 |
|---|---|
| customers | gradeStatus（pending 待分級／suggested 系統建議／confirmed 已確認；未設定視為已確認）、gradeReason、ageKnown／ageKnownOn（只知道年齡時）、needSummary、painPoints、concerns、profileHistory[]（field、from、to、source voice／manual／import、at、confirmed、note） |
| contactLogs | activityStages[]（一次定聯涉及的多個階段）、source（voice／manual） |
| tasks | unscheduled（待安排）、windowStart（待安排範圍起日，dueDate 為迄日）、repeatMonthlyDay、kind |
| appointments | timeTbd（時間待確認）、cancelled |
| settings | voiceTts、voiceCloudConsent、workDays、workStart、workEnd、dailyCapacity、daysOff |

> users、workspaceMembers 兩個集合在雲端版才需要（登入後的使用者與成員角色）；本機單人版以 `u_local` 代表使用者，成員角色規則已寫在 `firestore.rules`。customerTags／productTags 以陣列欄位（`*TagIds`）表示，雲端版若需要可展開成關聯表。

## 推導任務（不存資料表）
任務由資料即時計算（`src/lib/tasks.ts`），key 為「來源:資料id:應辦日」，例如 `contact:cus_x:2026-12-11`。同一期只會有一個任務；有效聯繫後日期改變，新的一期才產生新任務，舊的一期標記完成。

## 參照完整性
- 刪除一律軟刪除，被參照的客戶／商品不會真的消失，歷史紀錄仍可顯示。
- 刪除銷售機會時，其交易一併軟刪除（報表不再計入）。
- 合併標籤時，所有客戶與商品上的舊標籤改寫成新標籤。
- 備份還原以 id 合併，同一筆保留 updatedAt 較新的版本，不刪除現有資料。

## 遷移
- v1 → v2：只新增 `voiceOps` store（`oldVersion < 2`），不動既有資料。新欄位皆為選填；`applyContactLogs` 在沒有有效聯繫紀錄時保留原本的最近有效聯繫日（手動輸入或匯入的日期），未接電話不會清掉它。
`db.ts` 的 `upgrade(d, oldVersion)` 依版本逐步建立資料表與索引；新增欄位時由程式讀取端給預設值（例如 `getSettings` 會合併 `defaultSettings()`）。
