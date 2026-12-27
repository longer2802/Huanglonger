# 測試報告｜創業營運模擬器 2.0

- 執行時間：2026-12-27T09:52:27.137Z（UTC）
- 瀏覽器驗收：**26／26 通過**（Playwright + Chromium，WebGL 使用軟體繪圖 SwiftShader）
- 單元測試：
- 建置：

## 驗收項目

| 編號 | 項目 | 結果 | 實際數值 | 怎麼測 |
| --- | --- | --- | --- | --- |
| 01 | 4×8 公尺店面約 9.68 坪 | ✅ 通過 | 坪數欄位顯示 9.68 坪 | UI：專案 → 新增專案 → 室內店面 4×8 → 建立；讀取空間面板的坪數欄位 |
| 02 | 2D 新增 120×70×190 冰箱，3D 尺寸位置正確 | ✅ 通過 | 資料 1.2×0.7×1.9 m；3D 模型外框 1.20×1.90×0.75（寬×高×深，含把手）；中心差 2.8 cm | UI：設備面板點「直立式冰箱」；讀取 3D 物件的包圍盒 |
| 03 | 3D 移動冰箱，2D 同步 | ✅ 通過 | 資料移動 407 cm，2D 圖形移動 105 px | UI：在 3D 畫面用滑鼠拖曳冰箱；比對資料與 2D 圖形位置 |
| 04 | 旋轉 90 度，碰撞範圍同步 | ✅ 通過 | 旋轉後角度 90°；2D 外框 31×18 → 18×31 px（碰撞判定使用同一組角點，另有單元測試驗證旋轉後才會碰撞） | UI：屬性面板「順時針 90°」；讀取 2D 外框與碰撞檢查 |
| 05 | 透明 PNG Logo 貼在招牌，旋轉攝影機後仍附著 | ✅ 通過 | 上傳後仍為 PNG、角落透明度 0；Logo 貼圖是「收銀櫃台」3D 群組的子物件（隨物件移動）＝true；招牌 Logo 位置 left；已切換 4 個視角截圖 | UI：品牌面板上傳 PNG、快速張貼到店面招牌與櫃台；切換多個視角截圖 |
| 06 | 繁體中文菜單貼在牆壁與攤車側面 | ✅ 通過 | 店內菜單貼圖目標：wall:1（新增前共 3 張貼圖）；攤車左側貼圖 1 → 2 張（omy5o1xddabplq6:left、omy5o1xddabplq6:left） | UI：品牌面板上傳菜單 → 「貼到 3D」→ 在 3D 點牆面；攤車示範同樣點車身左側 |
| 07 | 修改品牌顏色，選定物件同步更新 | ✅ 通過 | 品牌色 #8e2f4c → 櫃台 #8e2f4c、招牌底色 #8e2f4c、遮雨棚 #8e2f4c；按復原後櫃台回到 undefined | UI：品牌面板改主要顏色 → 一鍵品牌套用（勾選項目） |
| 08 | 煎台放在工作檯上，移動工作檯時同步 | ✅ 通過 | 煎台跟著移動 305 cm，仍在工作檯上（高度 0.85 m＝檯面 0.85 m） | UI：在 2D 平面圖用滑鼠拖曳「煎台工作檯」 |
| 09 | 行動攤車與市集攤位，所有物件可編輯 | ✅ 通過 | 新攤車：1/1 個物件可修改尺寸；新市集：2/2 個物件可修改尺寸；攤車示範：8/8 個物件可修改尺寸；市集示範：12/12 個物件可修改尺寸 | UI：新增專案（攤車、市集）；逐一選取每個物件，在屬性面板修改寬度並檢查 |
| 10 | 設備重疊、堵住出入口顯示警示 | ✅ 通過 | 原本 0 個錯誤；加入後：設備重疊、出入口被擋住（椅子 (0.70, 7.56)、門 (0.70, 8.06, rot 180)） | UI：設備面板加入置物架與木椅，用屬性面板把位置移到冰箱上、門口前 |
| 11 | 儲存後重新整理，設備、Logo、菜單、材質都保留 | ✅ 通過 | 重新整理後專案資料完全相同＝true；46 個物件、風格 industrial、地板 tile-retro；5/5 張圖片（Logo、菜單、貼圖）仍在 | UI：按儲存 → 重新整理頁面 → 比對專案資料並確認圖片仍在 IndexedDB |
| 12 | 匯出 PNG 不是黑畫面、空白，且有品牌素材 | ✅ 通過 | EggGrove_iso_20261227-0950_1920x1080.png（1920×1080，標準差 31，色數 621，Logo 紅色像素 0）；EggGrove_plan_20261227-0950_1920x1080.png（1920×1080，標準差 33，色數 596，Logo 紅色像素 0）；EggGrove_brand_20261227-0950_1920x1080.png（1920×1080，標準差 42，色數 979，Logo 紅色像素 837）；EggGrove_front_20261227-0950_1920x1080.png（1920×1080，標準差 49，色數 1166，Logo 紅色像素 42） | UI：匯出面板下載 3D 鳥瞰、2D 平面、品牌配置、店面正面 PNG；用 Python 檢查像素 |
| 13 | 匯出、匯入 JSON 完整還原 | ✅ 通過 | 備份檔 233 KB（含圖片）；匯入成新專案「艾格森蛋餅（示範）」，方案、物件、貼圖、品牌資料完全相同＝true | UI：匯出 JSON 備份 → 專案面板「匯入 JSON 專案備份」選同一檔案 → 比對 |
| 16 | 2D 平面圖交接到 3D：交接清單、確認高度、逐件組裝 | ✅ 通過 | 開啟時在「plan」步驟、2d 檢視；交接清單列出 44/44 件物件；把「玻璃門」高度改成 88 公分；產生後組裝動畫進行中＝true；完成後在「3d」步驟、3d 檢視，所有物件都有 3D 模型＝true | UI：示範店在「② 店內設計」（2D 平面圖）→ 按「完成平面圖・交接到 3D」→ 在交接清單修改一件物件高度 → 產生 3D |
| 17 | 多方案資料相互獨立 | ✅ 通過 | 原方案 46 個物件；複製方案刪除冰箱後 45 個；切回原方案仍是 46 個且內容相同 | UI：方案面板「複製目前方案」→ 在新方案刪除冰箱、改尺寸 → 切回原方案比對 |
| 18 | 騎樓攤車：8 種攤車款式、周邊擺設、行人通道檢查 | ✅ 通過 | 8 種款式：classic(74 個網格)、yatai(77 個網格)、tricycle(55 個網格)、coffee(57 個網格)、kiosk(45 個網格)、steel(62 個網格)、crate(40 個網格)、bike(56 個網格)；「攤車靠柱子」擺設：小冰箱＝true、摺疊桌 2 張、通道警示 0、錯誤 0；把桌子移到中間後：騎樓目前最寬的連續通道只有 60 公分，少於設定的 120 公分。騎樓是公共通行空間，請留通道給行人。（2D 通道帶變成警示色＝true） | UI：騎樓攤車示範 → 交接到 3D → ③ 攤車與騎樓 → 逐一點選 8 種款式 → 套用擺設範本 → 把摺疊桌移到騎樓中間 |
| 19 | 店面外觀：正面設計（點選替換素材）、騎樓 | ✅ 通過 | 進入外觀步驟自動開啟正面設計＝true；點招牌開啟「店面招牌」；外牆 #3a3f3c；鐵捲門＝true、原本前方門窗剩 0 個；招牌 letters「艾格森早午餐」；盆栽 tree（高 180 公分）；門牌已加入並貼在外牆＝true；按「完成・下一步：店內設計」後到「plan」步驟；3D 模型都有＝true；騎樓深 3 公尺、柱子 2 根、樓上 2 層 | UI：示範店 → ① 門面設計（自動進入正面設計）→ 點外牆換顏色、套用「鐵捲門開放式」、點招牌換立體字、點盆栽換橄欖樹、加入門牌 → 「完成・下一步：店內設計」→ 3D → 外觀面板打開騎樓 |
| X1 | PDF 提案書與設備清單 | ✅ 通過 | PDF 8 頁、1060 KB；CSV 46 行 | UI：匯出 PDF、CSV |
| 15 | 手機與平板尺寸、觸控操作 | ✅ 通過 | iPhone 13：點選加入設備＝true（擺放提醒＝true）、單指拖曳移動 283 cm、雙指縮放 35%→130%、交接到 3D＝true、點選攤車款式＝yatai、錯誤 0；iPad (gen 7)：點選加入設備＝true（擺放提醒＝true）、單指拖曳移動 34 cm、雙指縮放 269%→986%、交接到 3D＝true、點選攤車款式＝yatai、錯誤 0 | Playwright 模擬 iPhone 13 與 iPad（觸控事件）；不是實機 |
| 20 | 觸控手勢與擺放提醒 | ✅ 通過 | 長按選單＝true；兩指轉動＋張開：旋轉 90°、寬 110 公分（提示「旋轉 90°・110 × 110 cm」）；兩指點一下復原：旋轉 0°、寬 75 公分；點兩下開設定＝true；拖到四人桌上跳出提醒＝true，按復原後回到原位＝true；雙指縮放 737→184；錯誤 0 | 模擬 iPhone 13；用合成的多指 PointerEvent 驗證長按、兩指旋轉縮放、兩指點一下復原、點兩下開設定、拖到其他桌子上跳出提醒並復原；不是實機 |
| 21 | 正面設計：手機觸控 | ✅ 通過 | 單指拖曳立牌移動 -80 公分、同時選取「立牌菜單」；兩指張開 畫面寬 779→249 公分；點兩下招牌 畫面寬 779→540 公分；錯誤 0 | 模擬 iPhone 13；用 CDP 觸控事件（Input.dispatchTouchEvent）在正面設計畫面拖曳立牌、兩指縮放、點兩下放大招牌；不是實機 |
| 22 | 騎樓攤車：正面設計 | ✅ 通過 | 自動進入正面設計＝true（第 1 步：攤車外型）；換款式＝yatai、遮棚＝signbox、招牌文字＝艾格森早餐；拖曳 30 公分，檯面設備跟著移動＝true；店面門面＝glass；按「完成・下一步：攤車細節」到「deck」；周邊擺設加廣告旗 1→2；套用外帶排隊：排隊欄柱＝true、攤車保留＝true；完成後 3D＝true | UI：騎樓攤車示範 → ① 攤車外型（自動進入正面設計）→ 點攤車換「日式屋台」、換遮棚「頂部燈箱招牌」、改招牌文字、拖曳攤車 → 後方店面換玻璃門 →「完成・下一步：攤車細節」→ ③ 周邊擺設加廣告旗、套用「外帶排隊」→ 3D |
| 23 | 輸入法打中文（注音選字） | ✅ 通過 | 設備搜尋：選字中輸入框沒被換掉＝true、結果「冰箱」、清單 5 項（直立式冰箱120×70、臥式冰箱120×65、工作檯冰箱150×70）；設備改名：選字中＝true、欄位「小冰箱」、資料「小冰箱」；正面設計招牌：選字中＝true、欄位「早餐店」、資料「早餐店」 | 用 CDP 模擬輸入法：Input.imeSetComposition 先打出注音「ㄅㄧㄥ ㄒㄧㄤ」（選字中），再 Input.insertText 送出「冰箱」；檢查設備搜尋框、設備名稱、正面設計招牌文字；不是實機輸入法 |
| 24 | 圖片招牌、相框裁切、設備品牌色、攤車分類 | ✅ 通過 | 圖片招牌：picture／round、75×75 公分、頂端 330 公分（牆高 300）、裁好的圖 675×675，角落透明度 0、中心 255、3D 有貼圖網格 1 個；相框：round、40×40 公分、「重新裁切」按鈕＝true；冰箱品牌主色 #2f5d46，按「原色」後＝回到預設；攤車 6 類 21 款都能點選（全部正確），最後一款 3D 45 個網格 | UI：正面設計點招牌 →「圓形」→ 選示範菜單 → 拖曳＋放大 → 使用這張；新增相框 → 放照片 → 選吉祥物 → 圓形；選冰箱 → 品牌主色 → 原色；騎樓攤車正面設計逐一點 6 個分類、每一款攤車 |
| 25 | 首頁選經營方式：店面／攤車（展場）各自的步驟與元件 | ✅ 通過 | 首頁 2 種經營方式；攤車清單只有攤車／攤位專案（53 個）、新增選項 arcade,cart,booth；攤車步驟「攤車外型→攤車細節→周邊擺設→3D 模擬→匯出」，第 1 步自動進入正面設計＝true，側欄 facade,brand,assets；② 攤車細節列出 13 種檯面設備，卡式爐自動放上攤車（高度 95＝檯面 95 公分）；③「周邊物件」有瓦斯桶、水桶，沒有煎台、沙發，側欄 space,equip,checks；瓦斯桶、水桶、卡式爐都有 3D 模型＝true；店面步驟「門面設計→店內設計→3D 模擬→匯出」，店內設計側欄 space,equip,furn,decor,material,light,checks；店面新增專案不顯示攤車類型＝true | UI：首頁 → 攤車／展場經營 → 開騎樓攤車示範 → ① 攤車外型 → ② 攤車細節加卡式爐 → ③ 周邊擺設加瓦斯桶、水桶 → 回首頁 → 店面經營 → 開示範店 |
| -- | 瀏覽器主控台錯誤 | ✅ 通過 | 沒有錯誤 | 整個測試過程監聽 pageerror 與 console.error |

## 測試 14：原本的餐飲營運模擬器仍正常

| 檢查 | 結果 |
| --- | --- |
| `git diff -- business-flow-lab` | ✅ 沒有任何修改（新專案完全放在 store-designer/） |
| 原系統型別檢查 `tsc --noEmit` | ✅ 通過 |
| 原系統單元測試 `vitest run` | ✅ 33／33 通過 |
| 原系統建置（輸出到暫存資料夾，不覆蓋原本的 dist） | ✅ 成功 |
| 用瀏覽器開啟原系統建置結果 | ✅ 正常顯示「餐飲營運流程模擬器」示範專案，主控台沒有錯誤（截圖 14_legacy_app_ok.jpg） |

兩個系統用平面圖檔互通：2.0 的「專案 → 匯入舊版平面圖」與「匯出 → 給營運模擬器的平面圖」，格式轉換有單元測試。

## 尚未驗證（誠實列出）

| 項目 | 狀態 | 說明 |
| --- | --- | --- |
| iPhone 實機（iOS Safari） | ⬜ 未驗證 | 只用 Chromium 模擬 iPhone 13 的尺寸與觸控事件；Safari 的 WebGL、記憶體限制、鍵盤行為未實測 |
| iPad 實機 | ⬜ 未驗證 | 只用模擬器測過 |
| Android 手機、平板實機 | ⬜ 未驗證 | 只用 Chromium 桌面版測過；低階手機效能未知 |
| 真實 GPU 的畫面效能 | ⬜ 未驗證 | 測試環境用軟體繪圖，畫面正確，但無法代表實機 FPS |
| Firefox、Safari（桌機） | ⬜ 未驗證 | 只用 Chromium 測過 |
| 自訂 GLB 模型上傳 | 🟡 只有程式檢查 | 介面與縮放邏輯已完成，沒有用真實 GLB 檔做自動化測試 |
| 列印 PDF 的實際紙本效果 | ⬜ 未驗證 | 已確認 PDF 頁數、檔案大小，沒有實際列印 |

## 截圖清單（docs/screenshots）

- 00_desktop_plan_step.jpg
- 00_desktop_plan_step.png
- 01_new_4x8_space.jpg
- 01_new_4x8_space.png
- 02_fridge_added_2d_3d.jpg
- 02_fridge_added_2d_3d.png
- 03_fridge_dragged_in_3d.jpg
- 03_fridge_dragged_in_3d.png
- 04_fridge_rotated.jpg
- 04_fridge_rotated.png
- 05_logo_customer.jpg
- 05_logo_customer.png
- 05_logo_front.jpg
- 05_logo_front.png
- 05_logo_iso.jpg
- 05_logo_iso.png
- 05_logo_right.jpg
- 05_logo_right.png
- 06_menu_on_cart_side.jpg
- 06_menu_on_cart_side.png
- 06_menu_on_wall.jpg
- 06_menu_on_wall.png
- 07_brand_after.jpg
- 07_brand_after.png
- 07_brand_before.jpg
- 07_brand_before.png
- 08_griddle_follows_bench.jpg
- 08_griddle_follows_bench.png
- 09_E5B882E99B86E694A4E4BD8D.jpg
- 09_E5B882E99B86E694A4E4BD8D.png
- 09_E8A18CE58B95E694A4E8BB8A.jpg
- 09_E8A18CE58B95E694A4E8BB8A.png
- 09_booth.jpg
- 09_booth.png
- 09_cart.jpg
- 09_cart.png
- 10_overlap_door_warning.jpg
- 10_overlap_door_warning.png
- 11_after_reload.jpg
- 11_after_reload.png
- 12_export_brand_20261225-2358_1920x1080.jpg
- 12_export_brand_20261226-0001_1920x1080.jpg
- 12_export_brand_20261226-0004_1920x1080.jpg
- 12_export_brand_20261226-0007_1920x1080.jpg
- 12_export_brand_20261226-0011_1920x1080.jpg
- 12_export_brand_20261226-0014_1920x1080.jpg
- 12_export_brand_20261227-0940_1920x1080.png
- 12_export_brand_20261227-0945_1920x1080.png
- 12_export_brand_20261227-0950_1920x1080.png
- 12_export_front_20261225-2358_1920x1080.jpg
- 12_export_front_20261226-0001_1920x1080.jpg
- 12_export_front_20261226-0004_1920x1080.jpg
- 12_export_front_20261226-0007_1920x1080.jpg
- 12_export_front_20261226-0011_1920x1080.jpg
- 12_export_front_20261226-0014_1920x1080.jpg
- 12_export_front_20261227-0940_1920x1080.png
- 12_export_front_20261227-0945_1920x1080.png
- 12_export_front_20261227-0950_1920x1080.png
- 12_export_iso_20261225-2358_1920x1080.jpg
- 12_export_iso_20261226-0001_1920x1080.jpg
- 12_export_iso_20261226-0004_1920x1080.jpg
- 12_export_iso_20261226-0007_1920x1080.jpg
- 12_export_iso_20261226-0011_1920x1080.jpg
- 12_export_iso_20261226-0014_1920x1080.jpg
- 12_export_iso_20261227-0940_1920x1080.png
- 12_export_iso_20261227-0945_1920x1080.png
- 12_export_iso_20261227-0950_1920x1080.png
- 12_export_plan_20261225-2358_1920x1080.jpg
- 12_export_plan_20261226-0001_1920x1080.jpg
- 12_export_plan_20261226-0004_1920x1080.jpg
- 12_export_plan_20261226-0007_1920x1080.jpg
- 12_export_plan_20261226-0011_1920x1080.jpg
- 12_export_plan_20261226-0014_1920x1080.jpg
- 12_export_plan_20261227-0940_1920x1080.png
- 12_export_plan_20261227-0945_1920x1080.png
- 12_export_plan_20261227-0950_1920x1080.png
- 13_imported_json.jpg
- 13_imported_json.png
- 14_legacy_app_ok.jpg
- 15_phone_2d_touch.jpg
- 15_phone_2d_touch.png
- 15_phone_3d.jpg
- 15_phone_3d.png
- 15_phone_added.jpg
- 15_phone_added.png
- 15_phone_arcade_facade.jpg
- 15_phone_arcade_facade.png
- 15_phone_arcade_yatai.jpg
- 15_phone_arcade_yatai.png
- 15_phone_equip_sheet.jpg
- 15_phone_equip_sheet.png
- 15_phone_handoff.jpg
- 15_phone_handoff.png
- 15_phone_home.jpg
- 15_phone_home.png
- 15_tablet_2d_touch.jpg
- 15_tablet_2d_touch.png
- 15_tablet_3d.jpg
- 15_tablet_3d.png
- 15_tablet_added.jpg
- 15_tablet_added.png
- 15_tablet_arcade_facade.jpg
- 15_tablet_arcade_facade.png
- 15_tablet_arcade_yatai.jpg
- 15_tablet_arcade_yatai.png
- 15_tablet_equip_sheet.jpg
- 15_tablet_equip_sheet.png
- 15_tablet_handoff.jpg
- 15_tablet_handoff.png
- 15_tablet_home.jpg
- 15_tablet_home.png
- 16_3d_after_handoff.jpg
- 16_3d_after_handoff.png
- 16_build_animation.jpg
- 16_build_animation.png
- 16_handoff_checklist.jpg
- 16_handoff_checklist.png
- 16_plan_step_2d.jpg
- 16_plan_step_2d.png
- 17_scheme_compare.jpg
- 17_scheme_compare.png
- 18_arcade_layout_pillar.jpg
- 18_arcade_layout_pillar.png
- 18_cart_kiosk.jpg
- 18_cart_kiosk.png
- 18_cart_steel.jpg
- 18_cart_steel.png
- 18_cart_tricycle.jpg
- 18_cart_tricycle.png
- 18_cart_yatai.jpg
- 18_cart_yatai.png
- 18_walkway_warning_2d.jpg
- 18_walkway_warning_2d.png
- 19_facade_after_front.jpg
- 19_facade_after_iso.jpg
- 19_facade_after_iso.png
- 19_facade_before.jpg
- 19_facade_before.png
- 19_front_3d.png
- 19_front_added.png
- 19_front_sign_variants.png
- 19_front_studio.png
- 20_longpress_menu.jpg
- 20_longpress_menu.png
- 20_place_alert.jpg
- 20_place_alert.png
- 20_twist.jpg
- 20_twist.png
- 21_front_phone.png
- 99_final.jpg
- 99_final.png
- X1_proposal.pdf
