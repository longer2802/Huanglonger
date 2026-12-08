// CustomerResolver：從口述找出是哪一位客戶。只「找」不「改」：
// 身分不明確時回傳候選清單讓使用者選；名字相似也絕不自動合併。
import type { Customer, ID, Tag } from "../lib/types";
import type { NameRef } from "./intent";
import { soundsAlike } from "./homophones";

export type Resolution =
  | { status: "found"; customer: Customer; by: string }
  | { status: "ambiguous"; candidates: Customer[]; ref: string; alike?: boolean }
  | { status: "none"; ref?: string };

const FEMALE = /小姐|太太|女士|姐|阿姨|媽媽|大姐/;
const MALE = /先生|哥|大哥|伯伯|叔叔|爸爸/;

/** 候選客戶的辨識說明：開公司的王志明、住在高雄的王建明 */
export function candidateLabel(c: Customer, tagMap?: Map<ID, Tag>): string {
  const bits: string[] = [];
  if (c.occupation) bits.push(c.occupation === "企業主" ? "開公司的" : `當${c.occupation}的`);
  else if (c.company) bits.push(`在${c.company}的`);
  else if (c.city) bits.push(`住在${c.city}的`);
  else if (tagMap && c.needTagIds[0] && tagMap.get(c.needTagIds[0])) bits.push(`談${tagMap.get(c.needTagIds[0])!.name}的`);
  return `${bits[0] ?? ""}${c.name}`;
}

/** 兩個姓名是否只差同音字（例如「程小明」和「陳小明」）；完全相同不算 */
export function namesAlike(a: string, b: string): boolean {
  const x = [...a];
  const y = [...b];
  if (a === b || x.length < 2 || x.length !== y.length) return false;
  return x.every((c, i) => c === y[i] || soundsAlike(c, y[i]));
}

/** 名單中讀音相近的客戶（語音可能把「陳」聽成「程」）；不含完全同名 */
export function soundAlikeCustomers(name: string, customers: Customer[]): Customer[] {
  return customers.filter((c) => !c.deletedAt && namesAlike(name, c.name));
}

/** 確認客戶時顯示的辨識資訊：編號、手機末三碼、城市、職業 */
export function customerHint(c: Customer): string {
  const digits = (c.phone ?? "").replace(/\D/g, "");
  return [c.code, digits.length >= 3 ? `手機末三碼 ${digits.slice(-3)}` : "", c.city, c.occupation].filter(Boolean).join("・");
}

export function resolveCustomer(
  text: string,
  names: NameRef[],
  customers: Customer[],
  ctx: { currentId?: ID; lastId?: ID; tags?: Tag[] } = {},
): Resolution {
  const live = customers.filter((c) => !c.deletedAt);
  // 1. 全名或暱稱直接出現在文字中（越長越優先）
  const direct = live
    .filter((c) => (c.name.length >= 2 && text.includes(c.name)) || (c.nickname && c.nickname.length >= 2 && text.includes(c.nickname)))
    .sort((a, b) => b.name.length - a.name.length);
  if (direct.length) {
    const exact = direct.filter((c) => c.name === direct[0].name);
    if (exact.length === 1) return { status: "found", customer: exact[0], by: "姓名" };
    return { status: "ambiguous", candidates: exact, ref: exact[0].name };
  }
  // 2. 名字（不含姓，至少兩個字），例如「志明」
  const given = live.filter((c) => c.name.length >= 3 && text.includes(c.name.slice(1)));
  // 說了完整姓名但姓不同（說「程小明」，名單只有「陳小明」）：可能是同音字聽錯，也可能是不同人 → 一定要問
  const spoken = names.find((n) => n.given && n.surname);
  if (spoken && given.length && given.every((c) => !c.name.startsWith(spoken.surname!))) {
    return { status: "ambiguous", candidates: given, ref: spoken.raw, alike: true };
  }
  if (given.length === 1) return { status: "found", customer: given[0], by: "名字" };
  if (given.length > 1) return { status: "ambiguous", candidates: given, ref: given[0].name.slice(1) };
  // 3. 姓＋稱謂：王先生、王董、陳小姐
  const titled = names.find((n) => n.title && n.surname);
  if (titled) {
    let cands = live.filter((c) => c.name.startsWith(titled.surname!));
    if (FEMALE.test(titled.title!)) cands = cands.filter((c) => c.gender !== "男");
    if (MALE.test(titled.title!)) cands = cands.filter((c) => c.gender !== "女");
    if (/董|總|老闆/.test(titled.title!)) {
      const boss = cands.filter((c) => c.occupation === "企業主" || /董|總|老闆/.test(c.nickname ?? ""));
      if (boss.length) cands = boss;
    }
    // 「高雄的王先生」「開公司的王先生」：只用職業、公司、城市這類「身分線索」縮小範圍。
    // 需求（例如「聊退休規劃」）是談話主題，不足以判斷是哪一位 → 只把相符的人排在前面，仍然要詢問。
    let hint = "";
    if (cands.length > 1) {
      const idHit = cands.filter((c) => [c.occupation, c.company, c.city].some((w) => w && w.length >= 2 && text.includes(w.slice(0, 2))));
      if (idHit.length >= 1 && idHit.length < cands.length) {
        cands = idHit;
        hint = "＋身分線索";
      }
    }
    if (cands.length > 1 && ctx.tags) {
      const tm = new Map(ctx.tags.map((t) => [t.id, t]));
      const topical = (c: Customer) => [c.needSummary, ...c.needTagIds.map((id) => tm.get(id)?.name)].some((w) => w && text.includes(w.slice(0, 2)));
      cands = [...cands.filter(topical), ...cands.filter((c) => !topical(c))];
    }
    // 目前畫面或上一句提到的客戶優先
    if (cands.length > 1) {
      const pref = cands.find((c) => c.id === ctx.currentId) ?? cands.find((c) => c.id === ctx.lastId);
      if (pref) return { status: "found", customer: pref, by: "對話中的客戶" };
    }
    if (cands.length === 1) return { status: "found", customer: cands[0], by: `稱謂${hint}` };
    if (cands.length > 1) return { status: "ambiguous", candidates: cands, ref: titled.raw };
    return { status: "none", ref: titled.raw };
  }
  const full = names.find((n) => n.given);
  if (full) {
    // 名單裡沒有完全相同的名字：找讀音相近的客戶（同音字），交給使用者確認，絕不自動當成同一人
    const alike = names.filter((n) => n.given).flatMap((n) => soundAlikeCustomers(n.raw, live));
    if (alike.length) return { status: "ambiguous", candidates: [...new Set(alike)], ref: full.raw, alike: true };
    return { status: "none", ref: full.raw };
  }
  // 4. 沒有提到名字（「他」）：用目前畫面或上一句的客戶
  const ctxC = live.find((c) => c.id === ctx.currentId) ?? live.find((c) => c.id === ctx.lastId);
  if (ctxC) return { status: "found", customer: ctxC, by: ctx.currentId === ctxC.id ? "目前頁面的客戶" : "上一句提到的客戶" };
  return { status: "none" };
}

/** 使用者回答「第二個」「開公司的那位」「王志明」時，從候選中挑出 */
export function pickCandidate(answer: string, candidates: Customer[]): Customer | null {
  const idx = answer.match(/第\s*([一二三四五1-5])\s*(個|位)/);
  if (idx) {
    const n = "一二三四五".indexOf(idx[1]) + 1 || Number(idx[1]);
    return candidates[n - 1] ?? null;
  }
  const byName = candidates.filter((c) => answer.includes(c.name));
  if (byName.length === 1) return byName[0];
  const byHint = candidates.filter((c) => [c.occupation, c.company, c.city].some((w) => w && answer.includes(w.slice(0, 2))) || (c.occupation === "企業主" && /開公司|老闆|董/.test(answer)));
  return byHint.length === 1 ? byHint[0] : null;
}
