import { db } from "./db.js";
import { liffUrl } from "./line.js";
import { imageUrl } from "./img.js";
import { SOP } from "./sop-data.js";

/** 艾格森品牌色（與 Logo、圖文選單一致） */
const GREEN = "#2B4A36", ORANGE = "#C66A48", CREAM = "#FBF8F1";
export const RULES_NAME = "艾格森の小約定";
export const CAT_NAME = { rules: RULES_NAME, rewards: "獎勵活動" } as const;
export type Cat = keyof typeof CAT_NAME;
const COVER_TTL = 30 * 24 * 3600;

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/**
 * 「艾格森の小約定」「獎勵活動」多頁訊息：每篇文章一頁（封面＝第一張圖），點「打開看看」進到那一篇。
 * LINE 一則多頁訊息最多 12 頁，超過時最後一頁改成「看全部」。
 */
export async function articlesCarousel(cat: Cat, origin: string, now = new Date()) {
  const name = CAT_NAME[cat], path = `/${cat}`;
  const sql = db();
  const list = await sql`select id, title, body, pinned from egson_articles where category = ${cat} and published order by pinned desc, sort, created_at`;
  const sopFirst = cat === "rules"; // 小約定第一頁固定放「新人培訓 SOP」
  if (!list.length && !sopFirst) return { type: "text", text: `店長還沒有發布「${name}」的內容喔！` };
  const ids = list.map((a) => a.id as string);
  const covers = !ids.length ? [] : await sql`select distinct on (article_id) id, article_id, width, height from egson_article_images
    where article_id in ${sql(ids)} order by article_id, sort, created_at`;
  const counts = !ids.length ? [] : await sql`select article_id, count(*)::int as n from egson_article_images where article_id in ${sql(ids)} group by article_id`;
  const room = 12 - (sopFirst ? 1 : 0);
  const more = list.length > room;
  const shown = more ? list.slice(0, room - 1) : list;
  const bubbles: unknown[] = shown.map((a, i) => {
    const cover = covers.find((c) => c.article_id === a.id);
    const n = counts.find((c) => c.article_id === a.id)?.n ?? 0;
    const note = (a.body as string).split("\n").map((x) => x.trim()).find(Boolean) ?? "";
    return {
      type: "bubble",
      size: "kilo",
      hero: cover
        ? { type: "image", url: origin + imageUrl(cover.id as string, now, COVER_TTL), size: "full", aspectRatio: "4:3", aspectMode: "cover",
            action: { type: "uri", label: "打開", uri: liffUrl(`${path}?id=${a.id}`) } }
        : { type: "box", layout: "vertical", backgroundColor: GREEN, paddingAll: "24px", height: "150px", justifyContent: "center",
            contents: [{ type: "text", text: cat === "rewards" ? "🎁" : "🌲", size: "3xl", align: "center" }, { type: "text", text: clip(a.title as string, 14), color: "#FFFFFF", weight: "bold", size: "lg", align: "center", wrap: true, margin: "md" }] },
      body: {
        type: "box", layout: "vertical", spacing: "sm", backgroundColor: CREAM, paddingAll: "16px",
        contents: [
          { type: "text", text: `${a.pinned ? "📌 " : ""}${name}・${i + 1}`, size: "xxs", color: ORANGE, weight: "bold" },
          { type: "text", text: clip(a.title as string, 40), size: "lg", weight: "bold", color: GREEN, wrap: true, maxLines: 2 },
          { type: "text", text: note ? clip(note, 60) : n ? `共 ${n} 張圖` : "點下方按鈕查看", size: "sm", color: "#6B6B6B", wrap: true, maxLines: 3 },
        ],
      },
      footer: {
        type: "box", layout: "vertical", backgroundColor: CREAM, paddingAll: "12px", paddingTop: "0px",
        contents: [{ type: "button", style: "primary", color: GREEN, height: "sm", action: { type: "uri", label: "打開看看", uri: liffUrl(`${path}?id=${a.id}`) } }],
      },
    };
  });
  if (more) {
    bubbles.push({
      type: "bubble", size: "kilo",
      body: { type: "box", layout: "vertical", backgroundColor: GREEN, paddingAll: "24px", justifyContent: "center", spacing: "md",
        contents: [
          { type: "text", text: cat === "rewards" ? "還有更多活動" : "還有更多約定", color: "#FFFFFF", weight: "bold", size: "lg", align: "center" },
          { type: "text", text: `共 ${list.length} 篇`, color: "#FFFFFFCC", size: "sm", align: "center" },
        ] },
      footer: { type: "box", layout: "vertical", backgroundColor: GREEN, contents: [{ type: "button", style: "secondary", color: "#FFFFFF", height: "sm", action: { type: "uri", label: "看全部", uri: liffUrl(path) } }] },
    });
  }
  if (sopFirst) bubbles.unshift(sopEntryBubble());
  return {
    type: "flex",
    altText: clip(`${name}：新人培訓 SOP、${shown.map((a) => a.title).join("、")}`, 380),
    contents: { type: "carousel", contents: bubbles },
  };
}

// ---------- 新人培訓 SOP ----------
/** 重點圖改過後把版本加 1，LINE 才不會顯示舊的快取圖 */
const SOP_IMG_VER = "1";
const CN = "一二三四五六七八九";

function sopEntryBubble() {
  return {
    type: "bubble", size: "kilo",
    hero: { type: "box", layout: "vertical", backgroundColor: GREEN, paddingAll: "24px", height: "150px", justifyContent: "center",
      contents: [{ type: "text", text: "📘", size: "3xl", align: "center" }, { type: "text", text: "新人培訓 SOP", color: "#FFFFFF", weight: "bold", size: "lg", align: "center", margin: "md" }] },
    body: { type: "box", layout: "vertical", spacing: "sm", backgroundColor: CREAM, paddingAll: "16px", contents: [
      { type: "text", text: `${SOP.stations.length} 個工作站`, size: "xxs", color: ORANGE, weight: "bold" },
      { type: "text", text: "工作站重點與培訓清單", size: "lg", weight: "bold", color: GREEN, wrap: true },
      { type: "text", text: "先溫習、再實作、後修正", size: "sm", color: "#6B6B6B", wrap: true },
    ] },
    footer: { type: "box", layout: "vertical", spacing: "sm", backgroundColor: CREAM, paddingAll: "12px", paddingTop: "0px", contents: [
      { type: "button", style: "primary", color: GREEN, height: "sm", action: { type: "postback", label: "看工作站重點", data: "menu=sop", displayText: "SOP" } },
      { type: "button", style: "secondary", height: "sm", action: { type: "uri", label: "打開互動 SOP", uri: liffUrl("/sop") } },
    ] },
  };
}

/** 「SOP」多頁訊息：第一頁說明，之後每個工作站一頁（重點圖，點圖看大圖） */
export function sopCarousel(origin: string) {
  const intro = {
    type: "bubble", size: "mega",
    body: { type: "box", layout: "vertical", spacing: "md", backgroundColor: GREEN, paddingAll: "24px", justifyContent: "center", contents: [
      { type: "text", text: "艾格森蛋餅", size: "sm", color: "#F2B9A1", weight: "bold" },
      { type: "text", text: "新人培訓與工作站認證", size: "xl", color: "#FFFFFF", weight: "bold", wrap: true },
      { type: "text", text: SOP.motto.join(" → "), size: "sm", color: "#FFFFFFCC", wrap: true },
      { type: "separator", color: "#FFFFFF33", margin: "lg" },
      { type: "text", text: "① 先看重點和清單溫習\n② 上線實際操作\n③ 店長回饋、修正", size: "sm", color: "#FFFFFF", wrap: true, margin: "lg" },
      { type: "text", text: "往左滑看每個工作站 →", size: "xs", color: "#FFFFFFAA", margin: "lg" },
    ] },
    footer: { type: "box", layout: "vertical", backgroundColor: GREEN, contents: [
      { type: "button", style: "secondary", color: "#FFFFFF", height: "sm", action: { type: "uri", label: "打開互動 SOP", uri: liffUrl("/sop") } },
    ] },
  };
  const bubbles = SOP.stations.map((s) => {
    const img = `${origin}/sop/s${s.no}.jpg?v=${SOP_IMG_VER}`;
    return {
      type: "bubble", size: "mega",
      hero: { type: "image", url: img, size: "full", aspectRatio: "3:4", aspectMode: "cover", action: { type: "uri", label: "看大圖", uri: img } },
      footer: { type: "box", layout: "vertical", backgroundColor: CREAM, paddingAll: "12px", contents: [
        { type: "button", style: "primary", color: GREEN, height: "sm", action: { type: "uri", label: `第${CN[s.no - 1]}站 培訓清單・測驗`, uri: liffUrl(`/sop?s=${s.no}`) } },
      ] },
    };
  });
  return {
    type: "flex",
    altText: `新人培訓 SOP：${SOP.stations.map((s) => s.name).join("、")}`,
    contents: { type: "carousel", contents: [intro, ...bubbles] },
  };
}
