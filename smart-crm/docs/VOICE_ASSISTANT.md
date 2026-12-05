# 語音智慧業務秘書（CRM 2.0）

三步驟：**按語音鍵 → 說話或回答引導問題 → 確認後儲存**。確認前不寫入任何資料。

## 免費、不用付費 AI
- 語音轉文字：瀏覽器內建 **Web Speech API**（`zh-TW`）。
- 語音回覆：瀏覽器內建 **SpeechSynthesis**，可在面板右上角或「系統設定 → 語音秘書」關閉。
- 文字理解：**規則式 NLP**（關鍵字、句型、同義詞、日期規則），全部在手機上執行。沒有使用 Claude、OpenAI、Gemini 等 API。
- 規則式理解的能力有限，不會假裝有大型語言模型的理解力。聽不懂時，系統會直接說「這句我不確定」，並請你換個說法或用文字修改。

## 隱私（重要）
- **瀏覽器語音辨識可能把聲音送到瀏覽器廠商的伺服器**（Chrome 是 Google，Safari 是 Apple）轉成文字。這不是本系統的伺服器，但仍屬於外部服務。
- 第一次按麥克風時會先顯示說明，**同意後才會開始收音**。同意狀態存在設定 `voiceCloudConsent`，可隨時關閉。
- 不同意也能用：鍵盤上的麥克風聽寫（iOS／Android 輸入法）或直接打字、貼上文字，功能完全相同。
  - 鍵盤聽寫是否離線處理，由手機系統與輸入法決定，**本系統無法保證**。
- **不保存原始錄音**：只保留辨識後的文字（存在語音操作紀錄 `voiceOps.transcript`，方便撤銷與稽核）。
- 語音操作不會把「拒絕行銷」的客戶重新設為可行銷。

## 模組
| 模組 | 檔案 | 說明 |
|---|---|---|
| SpeechRecognitionAdapter / SpeechSynthesisAdapter | `src/voice/speech.ts` | 按一下開始、再按一下停止；不背景錄音；錯誤分類（無權限、沒聲音、網路、不支援） |
| VoiceAssistant / VoiceConfirmationPanel | `src/voice/VoiceAssistant.tsx` | 全域語音面板（`openVoice({mode, customerId})`），十種狀態、對話泡泡、文字輸入備援、確認面板、撤銷 |
| VoiceConversationManager | `src/voice/conversation.ts` | 模式 A 自由口述；模式 B 引導式建檔（5 個主題，一次問一題） |
| IntentParser / EntityExtractor | `src/voice/intent.ts` | 多意圖、指令、修正句、查詢、取消、改期 |
| CustomerResolver | `src/voice/resolver.ts` | 全名 → 名字 → 姓＋稱謂 → 對話中的客戶；有歧義就問，不自動合併 |
| CustomerGradeEngine / ContactStageClassifier / ServiceClassifier / TagMatcher | `src/voice/classify.ts` | 規則見 [INTENT_RULES.md](INTENT_RULES.md) |
| DateTimeParser | `src/voice/datetime.ts` | Asia/Taipei；模糊時間 → 待安排 |
| DraftActionManager | `src/voice/draft.ts` | 由所有語句重新推導草稿（修正句、上下文都靠這個） |
| ActionExecutor | `src/voice/executor.ts` | 寫入、失敗回滾、重複確認不重複建立、撤銷最近一次 |
| SmartScheduler | `src/voice/scheduler.ts` | 每日工作清單、容量與截止日提醒，見 [SMART_SCHEDULER.md](SMART_SCHEDULER.md) |
| ProductMatchingEngine | 沿用 `src/lib/recommend.ts` | 語音草稿中用「虛擬客戶」（含這次口述的需求與預算）算前三名 |
| 商品語音建檔 | `src/voice/product.ts`、`ProductVoicePanel.tsx` | 口述或貼上 DM 文字 → 欄位草稿 → 勾選後填入表單 |

## 狀態
等待中 → 聆聽中 → 辨識中 → 解析中 → 等待補充／整理中 → 等待確認 → 儲存中 → 完成（或 錯誤）。
TTS 說話時不收音；按麥克風會先停止朗讀。

## 入口
- 首頁大型語音鍵，以及四個快捷：語音建立客戶（引導式）、語音定聯紀錄、語音客戶服務、語音行程安排。
- 底部選單中間的「語音助理」。在客戶頁開啟時，會自動帶入該客戶。
- 客戶詳情的「語音紀錄」。
- 新增／編輯商品頁的「語音快速建檔」。

## 引導式建檔指令
`不知道`、`跳過`、`下一題`、`先這樣`、`修改上一個`、`重新說一次`、`確認建立`、`取消`。
- 只有姓名（或「王先生」）也能建立，其他欄位留空，不會捏造電話、生日、職業、收入、家庭。
- 姓名不能跳過。

## 確認面板
- 只列出這次會變動的內容；每一項都可以取消勾選。
- 建議性的項目（升階建議、分級建議、資料衝突）預設**不勾選**，需要你主動確認。
  - 例外：你明確說了「改成／不是」時，衝突會預設勾選。
- 修正方式：
  - 用說的，例如「不是兩萬，是一萬五」「他不是要買車，是想買房子」。
  - 點「修改文字」直接編輯辨識結果。
- 有多筆可選時（同名客戶、多個服務案件、多個行程），必須先選一個才能儲存。

## 寫入安全
- 每份草稿有唯一 `draftId`。同一份草稿重複按確認、網路重送，都只會寫入一次（`voiceOps` 檢查＋記憶體鎖）。
- 寫入前後對相關資料表做快照比對。任一步失敗就把已寫入的內容回滾，並記錄失敗原因。
- 「撤銷這次操作」：刪除這次新增的資料、還原被修改的資料、重新計算定聯日期，並寫入操作紀錄（`auditLogs`）。

## 本機語音辨識評估（Whisper.cpp／Transformers.js）
**評估結論：這一版未實作。** 原因：
1. 模型需要下載 40–150 MB（whisper tiny／base），手機第一次開啟很慢，也佔空間。
2. 中低階手機的記憶體與 WebAssembly 效能不足。實測經驗是一句話要數秒到數十秒才辨識完，不符合「說完就整理」的體驗。
3. 本開發環境無法在真實 iPhone／Android 上驗證效能與準確率。依專案規則，不能把沒測過的功能宣稱為完成。

**替代方案**：鍵盤聽寫（多數手機輸入法支援，部分可離線），或直接打字、貼上文字。
未來如果要做，建議：
- 做成「設定中可選擇下載」的選用功能。
- 使用 Transformers.js 的 `whisper-tiny` 量化模型，在 Web Worker 執行。
- 只在 Wi-Fi 下載，並先在目標手機實測。

## 已知限制
- 規則式理解只認得常見說法。很口語、很長、或一句話混好幾件事時，可能漏抓；請在確認面板檢查。
- 人名辨識依賴「新增／跟／打給／拜訪…」等觸發詞與常見姓氏。罕見姓氏請說全名，或在面板修改。
- iOS Safari 的語音辨識需要 iOS 14.5 以上，且需在設定中允許麥克風與 Siri 語音辨識。部分 Android 瀏覽器（如 Firefox）不支援，會自動改用文字輸入。
- 瀏覽器語音辨識需要網路。離線時請用文字輸入，資料仍會存在本機。
