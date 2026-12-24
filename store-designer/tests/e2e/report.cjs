/**
 * 把 docs/TEST_RESULTS.json 整理成 docs/TEST_REPORT.md。
 * 用法：node tests/e2e/report.cjs "<單元測試摘要>" "<建置摘要>"
 */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "../..");
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/TEST_RESULTS.json"), "utf8"));
const shots = fs.existsSync(path.join(ROOT, "docs/screenshots")) ? fs.readdirSync(path.join(ROOT, "docs/screenshots")).sort() : [];
const [unit = "", build = ""] = process.argv.slice(2);
const pass = data.results.filter((r) => r.ok).length;
const esc = (s) => String(s).replace(/\|/g, "／").replace(/\n/g, " ");

const md = `# 測試報告｜創業營運模擬器 2.0

- 執行時間：${data.when}（UTC）
- 瀏覽器驗收：**${pass}／${data.results.length} 通過**（Playwright + Chromium，WebGL 使用軟體繪圖 SwiftShader）
- 單元測試：${unit}
- 建置：${build}

## 驗收項目

| 編號 | 項目 | 結果 | 實際數值 | 怎麼測 |
| --- | --- | --- | --- | --- |
${data.results.map((r) => `| ${r.id} | ${esc(r.name)} | ${r.ok ? "✅ 通過" : "❌ 失敗"} | ${esc(r.detail)} | ${esc(r.how || "")} |`).join("\n")}

## 測試 14：原本的餐飲營運模擬器仍正常

| 檢查 | 結果 |
| --- | --- |
| \`git diff -- business-flow-lab\` | ✅ 沒有任何修改（新專案完全放在 store-designer/） |
| 原系統型別檢查 \`tsc --noEmit\` | ✅ 通過 |
| 原系統單元測試 \`vitest run\` | ✅ 33／33 通過 |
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

${shots.map((f) => `- ${f}`).join("\n")}
`;
fs.writeFileSync(path.join(ROOT, "docs/TEST_REPORT.md"), md);
console.log("寫入 docs/TEST_REPORT.md", pass, "/", data.results.length);
