/** 六步驟新手教學 */
import type { App } from "./app";
import { icon } from "./icons";
import { saveSettings } from "../core/store";

const STEPS: { t: string; d: string; ic: string; panel?: string }[] = [
  { t: "設定空間尺寸", d: "到「空間」輸入店面寬度、深度與高度，或直接輸入坪數。也可以選 L 型、自訂形狀、攤車或市集攤位。", ic: "space", panel: "space" },
  { t: "放入設備", d: "到「設備」「家具」「裝潢」點一下加入，或拖曳到畫面上。煎台、烤箱等桌上型設備可以放到工作檯上，會跟著工作檯移動。", ic: "fridge", panel: "equip" },
  { t: "調整位置與尺寸", d: "在 2D 平面圖拖曳移動、拉角落改尺寸、拉上方圓點旋轉。右側面板可以輸入精準數字。2D 和 3D 是同一份資料，會即時同步。", ic: "plan" },
  { t: "上傳品牌素材", d: "到「品牌」上傳 Logo、菜單、吉祥物，按「貼到 3D」後點招牌、牆面或櫃台就能貼上，也可以一鍵品牌套用。", ic: "brand", panel: "brand" },
  { t: "查看 3D 與動線", d: "切換鳥瞰、店面正面、顧客進門等視角。到「動線」綁定工作站、填作業秒數，就能看到移動距離、產能與瓶頸。", ic: "route", panel: "flow" },
  { t: "匯出設計提案", d: "到「匯出」下載平面圖、3D 圖、設備清單與 PDF 提案書。資料只存在這台裝置，記得定期下載 JSON 備份。", ic: "download", panel: "export" },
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
