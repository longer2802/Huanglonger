/** 新手教學：平面配置 → 交接 → 3D 模擬 → 外觀設計 → 匯出 */
import type { App } from "./app";
import { art } from "./icons";
import { saveSettings } from "../core/store";

const STEPS: { t: string; d: string; ic: string; panel?: string }[] = [
  { t: "依經營方式分開設計", d: "店面經營：① 門面設計 → ② 店內設計 → ③ 3D 模擬 → ④ 匯出。攤車／展場經營：① 攤車外型 → ② 攤車細節 → ③ 周邊擺設 → ④ 3D 模擬 → ⑤ 匯出。左上角「首頁」可以隨時切換。", ic: "steps" },
  { t: "門面／攤車外型", d: "第一步是正面設計：點一下招牌、遮雨棚、門窗、攤車…就能替換素材，上傳 Logo 或照片可以裁切成圓形、方形、長方形。改好按「完成・下一步」。", ic: "shop" },
  { t: "店內設計／周邊擺設", d: "在 2D 平面圖擺放設備、桌椅；店面可以另外設定牆面、天花板、地磚、木作與燈光。攤車可以擺桌椅、瓦斯桶、水桶、冰桶。拖曳移動、拉角落改尺寸、拉上方圓點旋轉。", ic: "plan", panel: "equip" },
  { t: "手勢與快捷操作", d: "觸控：一指拖曳移動；先點選物件，再一指按住它、另一指轉動＝旋轉，張開或捏合＝改尺寸；長按物件＝快捷選單；點兩下物件＝設定；兩指點一下＝復原、三指點一下＝重做。電腦：觸控板捏合縮放、兩指滑動平移，右鍵＝快捷選單，R 旋轉、Ctrl+Z 復原。", ic: "gesture" },
  { t: "交接到 3D 模擬", d: "平面圖擺好後，按「完成平面圖・交接到 3D」，確認高度與離地高度，再產生 3D 模擬圖。可以旋轉、縮放，切換鳥瞰、正面、顧客視角。", ic: "model" },
  { t: "匯出設計提案", d: "到「匯出」下載平面圖、3D 圖、設備清單與 PDF 提案書，拿去和設計師、施工單位溝通。資料只存在這台裝置，記得定期下載 JSON 備份。", ic: "export", panel: "export" },
];

export function showTutorial(app: App, i = 0) {
  const st = STEPS[i];
  app.modal(
    `<div class="tut"><div class="tut-art">${art(st.ic, 96)}</div><small>第 ${i + 1} 步／共 ${STEPS.length} 步</small><h2>${st.t}</h2><p>${st.d}</p>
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
