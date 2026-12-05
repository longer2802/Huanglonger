// 商品語音／文字建檔：把口述或照片 OCR 文字整理成商品分析表草稿。
// 只擷取文字中「明確出現」的內容；照片或口述沒有的資訊留空，不自動捏造。
import type { PricePeriod, Tag } from "../lib/types";
import { matchTags, type TagMatch } from "./classify";
import { CN_NUM, amountFrom, normalizeText } from "./normalize";

export interface ProductDraft {
  name: string;
  category: string;
  price: number | null;
  pricePeriod: PricePeriod;
  pros: string;
  cons: string;
  limits: string;
  risks: string;
  solves: string;
  scenarios: string;
  intro: string;
  suitableText: string;
  notSuitableText: string;
  needs: TagMatch[];
  segments: TagMatch[];
  notSuitableSegments: TagMatch[];
  /** 哪些欄位來自照片文字（需特別確認） */
  fromPhoto: string[];
  missing: string[];
}

const LABELS: [keyof ProductDraft, RegExp][] = [
  ["name", /^(?:商品名稱|商品名|名稱|品名|產品名稱|這個商品叫|商品叫|叫做)\s*(?:是|為|：|:)?\s*/],
  ["pros", /^(?:優點|優勢|好處|特色|賣點)\s*(?:是|有|：|:)?\s*/],
  ["cons", /^(?:缺點|劣勢|不足|弱點)\s*(?:是|有|：|:)?\s*/],
  ["limits", /^(?:限制|條件|規定|門檻|投保年齡|承保條件)\s*(?:是|有|：|:)?\s*/],
  ["risks", /^(?:風險|注意事項)\s*(?:是|有|：|:)?\s*/],
  ["solves", /^(?:可以解決|能解決|解決|滿足|主要解決)\s*/],
  ["notSuitableText", /^(?:不適合|不建議給)\s*/],
  ["suitableText", /^(?:適合|適用|目標客群|適合族群)\s*(?:給|的人|族群)?\s*(?:是|：|:)?\s*/],
];

export function parseProductText(spoken: string, ocrText: string, tags: Tag[], categories: string[]): ProductDraft {
  const said = normalizeText(spoken);
  const ocr = normalizeText(ocrText);
  const d: ProductDraft = {
    name: "",
    category: "",
    price: null,
    pricePeriod: "once",
    pros: "",
    cons: "",
    limits: "",
    risks: "",
    solves: "",
    scenarios: "",
    intro: ocr ? ocr.slice(0, 500) : "",
    suitableText: "",
    notSuitableText: "",
    needs: [],
    segments: [],
    notSuitableSegments: [],
    fromPhoto: [],
    missing: [],
  };
  const apply = (text: string, src: "said" | "photo") => {
    for (const raw of text.split(/[，。；\n]/)) {
      const c = raw.trim();
      if (!c) continue;
      for (const [field, re] of LABELS) {
        if (re.test(c)) {
          const v = c.replace(re, "").trim();
          if (!v) continue;
          const cur = d[field] as string;
          if (field === "name") {
            if (!d.name || src === "said") d.name = v.slice(0, 80);
          } else (d as unknown as Record<string, string>)[field] = cur ? `${cur}；${v}` : v;
          if (src === "photo" && !d.fromPhoto.includes(field)) d.fromPhoto.push(field);
          break;
        }
      }
    }
    if (!d.category) {
      const cat = categories.find((c) => text.includes(c)) ?? (/(壽險|醫療險|意外險|年金|儲蓄險|保單)/.test(text) ? (categories.includes("保險") ? "保險" : "") : "");
      if (cat) {
        d.category = cat;
        if (src === "photo") d.fromPhoto.push("category");
      }
    }
    if (d.price == null) {
      const m = text.match(new RegExp(`(?:價格|售價|價錢|保費|費用|月繳|年繳|每月|每年|一年|一個月)[^，。\\d${CN_NUM.slice(1, -1)}]{0,4}((?:\\d+(?:\\.\\d+)?|${CN_NUM}+))\\s*(萬|千)?\\s*(?:元|塊)?`));
      if (m) {
        d.price = amountFrom(m[1], m[2]);
        d.pricePeriod = /月繳|每月|一個月|月/.test(m[0]) ? "month" : /年繳|每年|一年|年/.test(m[0]) ? "year" : "once";
        if (src === "photo") d.fromPhoto.push("price");
      }
    }
  };
  apply(ocr, "photo");
  apply(said, "said");
  const all = `${said}\n${ocr}`;
  const neg = d.notSuitableText;
  const pos = all.replace(neg, "");
  const ms = matchTags(pos, tags);
  d.needs = ms.filter((m) => m.group === "need");
  d.segments = ms.filter((m) => m.group === "segment");
  d.notSuitableSegments = neg ? matchTags(neg, tags).filter((m) => m.group === "segment") : [];
  if (!d.name) d.missing.push("商品名稱");
  if (!d.category) d.missing.push("商品類別");
  if (d.price == null) d.missing.push("價格");
  if (!d.needs.length) d.missing.push("可解決的需求");
  return d;
}
