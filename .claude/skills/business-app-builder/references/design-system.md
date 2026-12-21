# 成熟商業 App Design System

## 定位
「工具」不是「遊戲」：參考 Apple 設定、Notion、現代金融 App。移除霓虹、發光、彩帶、Emoji、粗黑描邊。

## Tokens（Tailwind v4 `@theme`）
| Token | 值 | 用途 |
|---|---|---|
| bg | #f6f4ef 米白 | 頁面背景 |
| surface | #ffffff | 卡片 |
| sunken | #efece5 | 次要底、進度條軌道 |
| line | #e3dfd6 | 分隔線、邊框 |
| ink / ink-2 / muted | #1e2320 / #4b524d / #747a75 | 石墨灰文字三層 |
| brand / brand-2 / brand-soft | #1f4d3a / #2e6b4e / #e4ede7 | 深墨綠主色 |
| neg / warn | #a3432f / #8a5d0c（＋soft 底色） | 負數、待確認、未付 |
| 分類色 | 收入 #2e6b4e、進貨 #8a6a3b、支出 #4f6475、損耗 #a3432f、非營業 #747a75 | 只做小圓點／色條識別，文字仍用 ink |

圓角：卡片 16px、控制項 12px。間距 4 的倍數。字體：系統字（PingFang TC / Noto Sans TC）。
數字：`font-variant-numeric: tabular-nums`，千分位，負數用「−」。

## 資訊層級
- 每頁最重要的 1 個數字 28–32px 粗體；次要 17–20px；說明 12–13px muted。
- 首頁分層：今日 → 核心操作（主按鈕最大）→ 本月 → 分析。
- 每個金額旁註明計算口徑（例：「實際入帳 − 實際付款；不等於淨利」）。

## 元件（`src/ui/kit.tsx`）
Card、SectionTitle、Button（primary/secondary/ghost/danger，高 48/56）、Metric、Money、Badge、
ListGroup＋ListRow（設定頁清單式：圖示方塊＋標題＋說明＋右側值）、AmountInput（千分位、inputMode=numeric）、
Chips（role=radio）、Toggle（role=switch）、Sheet（底部抽屜、Esc 關閉、鎖背景捲動）、Field、Empty。

注意：`<label>` 不可包住按鈕群組（第一顆按鈕會吃掉整段文字當名稱，點標題會誤選）→ 用 `role="group"`。

## 圖示
只用 `lucide-react`，strokeWidth 1.8–2.2，尺寸 18–22；一定搭配文字標籤。用前用 `node -e "require('lucide-react').Name"` 確認存在。

## 圖表（純 SVG，不加圖表套件）
- 單一序列用單色，不做彩虹；長條圓角 ≤3px、間距 2px；平均線虛線＋標籤。
- 點選／滑過顯示當日數值（在圖表上方文字列，螢幕閱讀器可讀）。
- 比例用「排行橫條＋金額＋百分比」，超過 6 類併成「其他」。

## 手機與 PWA
- 最大寬 520px 置中；側邊 16px；底部導覽 4 個以內、圖示＋文字、高 56px。
- `viewport-fit=cover`＋`env(safe-area-inset-*)`；iOS 輸入框字級 ≥16px 防放大。
- 主要操作放在拇指區（底部固定操作列），破壞性操作二次確認。
