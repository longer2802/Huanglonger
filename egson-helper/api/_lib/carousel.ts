import { db } from "./db.js";
import { liffUrl } from "./line.js";
import { imageUrl } from "./img.js";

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
  if (!list.length) return { type: "text", text: `店長還沒有發布「${name}」的內容喔！` };
  const ids = list.map((a) => a.id as string);
  const covers = await sql`select distinct on (article_id) id, article_id, width, height from egson_article_images
    where article_id in ${sql(ids)} order by article_id, sort, created_at`;
  const counts = await sql`select article_id, count(*)::int as n from egson_article_images where article_id in ${sql(ids)} group by article_id`;
  const more = list.length > 12;
  const shown = more ? list.slice(0, 11) : list;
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
  return {
    type: "flex",
    altText: clip(`${name}：${shown.map((a) => a.title).join("、")}`, 380),
    contents: { type: "carousel", contents: bubbles },
  };
}
