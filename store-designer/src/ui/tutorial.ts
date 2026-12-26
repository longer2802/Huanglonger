/** 新手教學：平面配置 → 交接 → 3D 模擬 → 外觀設計 → 匯出 */
import type { App } from "./app";
import { icon } from "./icons";
import { saveSettings } from "../core/store";

const STEPS: { t: string; d: string; ic: string; panel?: string }[] = [
  { t: "① 平面配置：設定空間", d: "先在 2D 平面圖設定空間。到「空間」輸入寬度、深度與高度，或直接輸入坪數。騎樓攤車模式輸入騎樓的寬、深與淨高。", ic: "space", panel: "space" },
  { t: "① 平面配置：擺放設備", d: "到「設備」「家具」「裝潢」點一下加入，或拖曳到平面圖上。拖曳移動、拉角落改尺寸、拉上方圓點旋轉；煎台等桌上型設備放到工作檯或攤車上會跟著移動。", ic: "plan", panel: "equip" },
  { t: "手勢與快捷操作", d: "觸控：一指拖曳移動；先點選物件，再一指按住它、另一指轉動＝旋轉，張開或捏合＝改尺寸；長按物件＝快捷選單；點兩下物件＝設定；兩指點一下＝復原、三指點一下＝重做。電腦：觸控板捏合縮放、兩指滑動平移，右鍵＝快捷選單，R 旋轉、Ctrl+Z 復原。擺放後有重疊或其他問題會跳出提醒。", ic: "multi" },
  { t: "交接到 3D", d: "平面圖擺好後，按下方的「完成平面圖・交接到 3D」。交接清單會列出每件物件，確認高度與離地高度、看一下空間檢查，再產生 3D 模擬圖。", ic: "cube" },
  { t: "② 3D 模擬", d: "物件會依序組裝出現。可以旋轉、縮放，切換鳥瞰、正面、顧客視角，也可以換材質、燈光、日夜，或用「品牌」把 Logo、菜單貼到招牌與攤車。", ic: "brand", panel: "brand" },
  { t: "③ 外觀設計", d: "室內店面可以設計外牆、門面、招牌、遮雨棚與騎樓；騎樓攤車可以選 8 種攤車款式、改顏色與遮棚，並一鍵擺放桌椅、小冰箱與排隊動線。", ic: "store" },
  { t: "④ 匯出設計提案", d: "到「匯出」下載平面圖、3D 圖、設備清單與 PDF 提案書。資料只存在這台裝置，記得定期下載 JSON 備份。", ic: "download", panel: "export" },
];

export function showTutorial(app: App, i = 0) {
  const st = STEPS[i];
  app.modal(
    `<div class="tut"><div class="tut-ic">${icon(st.ic, 34)}</div><small>第 ${i + 1} 步／共 ${STEPS.length} 步</small><h2>${st.t}</h2><p>${st.d}</p>
    <div class="dots">${STEPS.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("")}</div>
    <div class="mfoot"><button class="btn" data-tut="skip">略過教學</button>${i > 0 ? `<button class="btn" data-tut="prev">上一步</button>` : ""}<button class="btn primary" data-tut="next">${i === STEPS.length - 1 ? "開始設計" : "下一步"}</button></div></div>`,
    (el) => {
      el.querySelector(".mbox")?.classList.add("tutorial");
      el.querySelectorAll<HTMLElement>("[data-tut]").forEach((b) =>
        b.addEventListener("click", () => {
          const k = b.dataset.tut;
          if (k === "next" && i < STEPS.length - 1) return showTutorial(app, i + 1);
          if (k === "prev") return showTutorial(app, i - 1);
          app.settings.tutorialDone = true;
          saveSettings(app.settings);
          app.closeModal();
        }),
      );
    },
  );
}
