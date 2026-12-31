import { lineApi, liffUrl } from "./line.js";

/** 品牌橫幅（0–560，點了開首頁）＋ 6 格按鈕（兩排各 563 高），圖片在 public/richmenu.jpg（2500×1686、需小於 1 MB；換圖時維持同樣版面） */
const CELLS: { label: string; path: string; postback?: string }[] = [
  { label: "打卡", path: "/checkin" },
  { label: "請假", path: "/leave" },
  { label: "我的紀錄", path: "/records" },
  { label: "艾格森の小約定", path: "/rules", postback: "menu=rules" },
  { label: "獎勵活動", path: "/rewards", postback: "menu=rewards" },
  { label: "更多功能", path: "/more" },
];
export const MENU_NAME = "egson-main";

const BANNER = 560, ROW = 563;

export function richMenuBody() {
  const xs = [0, 833, 1667], ws = [833, 834, 833];
  return {
    size: { width: 2500, height: 1686 },
    selected: true,
    name: MENU_NAME,
    chatBarText: "艾格森小幫手",
    areas: [
      { bounds: { x: 0, y: 0, width: 2500, height: BANNER }, action: { type: "uri", label: "首頁", uri: liffUrl("/") } },
      ...CELLS.map((c, i) => ({
        bounds: { x: xs[i % 3], y: i < 3 ? BANNER : BANNER + ROW, width: ws[i % 3], height: ROW },
        // 小約定、獎勵活動：在聊天室回覆多頁訊息讓夥伴挑；其他格直接開小幫手頁面
        action: c.postback
          ? { type: "postback", label: c.label, data: c.postback, displayText: c.label }
          : { type: "uri", label: c.label, uri: liffUrl(c.path) },
      })),
    ],
  };
}

export async function setupRichMenu(origin: string) {
  if (!liffUrl()) throw new Error("尚未設定 VITE_LIFF_ID，請先建立 LIFF");
  const img = await fetch(new URL("/richmenu.jpg", origin));
  if (!img.ok) throw new Error("讀不到選單圖片 richmenu.jpg");
  const png = new Uint8Array(await img.arrayBuffer());
  const old = (await lineApi("GET", "/v2/bot/richmenu/list")) as { richmenus: { richMenuId: string; name: string }[] };
  const { richMenuId } = (await lineApi("POST", "/v2/bot/richmenu", richMenuBody())) as { richMenuId: string };
  await lineApi("POST", `/v2/bot/richmenu/${richMenuId}/content`, png, "image/jpeg", "api-data.line.me");
  await lineApi("POST", `/v2/bot/user/all/richmenu/${richMenuId}`);
  // 新選單設好後，才刪掉舊的小幫手選單（官方帳號後台自己建的選單不動）
  for (const m of old.richmenus ?? []) if (m.name === MENU_NAME) await lineApi("DELETE", `/v2/bot/richmenu/${m.richMenuId}`).catch(() => {});
  return { richMenuId };
}
