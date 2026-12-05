// 規則式分類器：標籤比對（TagMatcher）、八階段定聯（ContactStageClassifier）、
// 六階段服務（ServiceClassifier）、ABCD 分級建議（CustomerGradeEngine）。
// 全部以關鍵字＋上下文規則判斷，並回傳「原因」，讓使用者知道為什麼。
import type { CasePriority, Grade, Tag } from "../lib/types";

// ---------------- 否定 ----------------

/** 關鍵字前面是否有否定詞（不、沒、沒有、尚未、還沒、不是、不想、不考慮） */
export function negated(text: string, idx: number): boolean {
  const before = text.slice(Math.max(0, idx - 6), idx);
  return /(不|沒有|沒|尚未|還沒|未|不是|不想|不考慮|不要|別)\s*$/.test(before) || /(不|沒|未)(太|會|想|要)?\s*$/.test(before);
}

/** 文字中是否有「沒有被否定」的關鍵字 */
export function hasPositive(text: string, re: RegExp): boolean {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  for (const m of text.matchAll(g)) if (!negated(text, m.index ?? 0)) return true;
  return false;
}

// ---------------- TagMatcher ----------------

/** 標籤名稱 → 同義詞（口語）。只對應到既有標籤；不存在的標籤只「建議」新增 */
export const NEED_SYNONYMS: Record<string, RegExp> = {
  退休規劃: /退休(規劃|金|生活|準備|後)?|養老/,
  現金流需求: /現金流|穩定(的)?(收入|現金)|月月領|每月(領|配息)|被動收入/,
  教育基金: /教育基金|小孩(讀書|念書|唸書|學費)|子女教育|學費/,
  醫療保障: /醫療(保障|險)?|住院(保障|醫療)|實支實付|重大疾病|癌症險/,
  意外保障: /意外(險|保障)?/,
  家庭保障: /家庭保障|壽險|保障家人|照顧家人/,
  資產累積: /資產累積|存錢|儲蓄|累積資產|理財|投資/,
  資產傳承: /傳承|留給(小孩|子女|孩子)|遺產/,
  稅務規劃: /節稅|稅務|稅負/,
  置產需求: /置產|買房|買房子|房地產|購屋/,
  首次購屋: /首購|第一間房|首次購屋/,
  換屋需求: /換屋|換房子|換大房/,
  汽車換購: /買車|換車|新車/,
  交通通勤: /通勤|代步/,
  健康管理: /健康管理|保健|健檢|體檢/,
  生活品質: /生活品質/,
  創業需求: /創業|開店/,
  工作效率: /工作效率/,
  學習成長: /進修|學習|上課/,
};

export const SEGMENT_SYNONYMS: Record<string, RegExp> = {
  企業主: /企業主|老闆|董事長|開公司|公司負責人|經營公司|自己的公司/,
  自營商: /自營|開店|做生意|個人工作室/,
  上班族: /上班族|工程師|業務員|行政|職員|會計|上班/,
  公教人員: /公務員|老師|教師|軍人|警察|公教/,
  學生: /學生|大學生|研究生/,
  社會新鮮人: /社會新鮮人|剛畢業|第一份工作/,
  新婚夫妻: /新婚|剛結婚/,
  新手父母: /新手(爸媽|父母|爸爸|媽媽)|剛生|寶寶剛出生/,
  家庭族群: /小孩|孩子|兒子|女兒|小朋友/,
  準退休族群: /快退休|準備退休|準退休|再.{1,4}年退休/,
  退休族群: /已經退休|退休了|已退休/,
  高資產客戶: /高資產/,
  單身族群: /單身/,
};

export const LIFE_STAGE_RULES: [string, RegExp][] = [
  ["退休期", /已經退休|退休了|已退休/],
  ["準退休", /快退休|準備退休|準退休/],
  ["新婚期", /新婚|剛結婚/],
  ["育兒期", /剛生|寶寶|育兒|小孩(還小|很小)/],
  ["社會新鮮人", /社會新鮮人|剛畢業/],
];

export interface TagMatch {
  tagId?: string;
  name: string;
  group: "need" | "segment";
  /** 標籤庫裡沒有，建議新增（需確認） */
  suggestNew: boolean;
  evidence: string;
}

export function matchTags(text: string, tags: Tag[]): TagMatch[] {
  const out: TagMatch[] = [];
  const byName = new Map(tags.filter((t) => t.active && !t.deletedAt).map((t) => [`${t.group}:${t.name}`, t]));
  const scan = (dict: Record<string, RegExp>, group: "need" | "segment") => {
    for (const [name, re] of Object.entries(dict)) {
      const g = new RegExp(re.source, "g");
      for (const m of text.matchAll(g)) {
        if (negated(text, m.index ?? 0)) continue;
        const t = byName.get(`${group}:${name}`);
        if (!out.some((x) => x.name === name && x.group === group)) out.push({ tagId: t?.id, name, group, suggestNew: !t, evidence: m[0] });
        break;
      }
    }
  };
  scan(NEED_SYNONYMS, "need");
  scan(SEGMENT_SYNONYMS, "segment");
  // 自訂標籤：使用者自己建立的標籤名稱若直接出現在口述中，也算
  for (const t of tags) {
    if (!t.active || t.deletedAt || (t.group !== "need" && t.group !== "segment")) continue;
    const i = text.indexOf(t.name);
    if (i >= 0 && !negated(text, i) && !out.some((x) => x.name === t.name && x.group === t.group)) {
      out.push({ tagId: t.id, name: t.name, group: t.group as "need" | "segment", suggestNew: false, evidence: t.name });
    }
  }
  // 企業主與上班族擇一（「公司」同時命中時以企業主為準）
  if (out.some((x) => x.name === "企業主")) return out.filter((x) => x.name !== "上班族");
  return out;
}

export function lifeStageOf(text: string): string | undefined {
  return LIFE_STAGE_RULES.find(([, re]) => hasPositive(text, re))?.[0];
}

// ---------------- 八階段定聯 ----------------

export const STAGE_RULES: { stage: number; re: RegExp }[] = [
  { stage: 1, re: /問候|近況|最近(過得)?怎麼樣|生日(祝福|快樂)|祝福|關心|寒暄|聊天|喝咖啡/ },
  { stage: 2, re: /了解(他的)?(工作|家庭|背景|狀況)|家庭狀況|工作狀況|背景|收集資料|認識他/ },
  { stage: 3, re: /需求|預算|退休|規劃|煩惱|擔心|問題|缺口|教育基金|現金流/ },
  { stage: 4, re: /建議(方向|他)|觀念|提醒他|分享(觀念|資訊)/ },
  { stage: 5, re: /方案|比較(商品|方案)|試算|規劃書|提案/ },
  { stage: 6, re: /建議書|簽約|簽單|成交|要保書|解說/ },
  { stage: 7, re: /見證|心得|回饋|滿意|感謝(我|他)/ },
  { stage: 8, re: /介紹(朋友|親友|同事|給我)|轉介|推薦(親友|朋友)/ },
];

export interface StageResult {
  primary: number | null;
  activities: number[];
  reason: string;
}

/**
 * 依關鍵字找出這次定聯涉及的階段（可多個），主要階段取「最後一個肯定命中的階段」，
 * 但不會超過「目前銷售階段 + 2」，避免單一關鍵字就大幅推進。
 */
export function classifyContactStage(text: string, currentStage?: number | null): StageResult {
  const hits: number[] = [];
  for (const r of STAGE_RULES) if (hasPositive(text, r.re)) hits.push(r.stage);
  if (!hits.length) return { primary: null, activities: [], reason: "沒有找到可判斷階段的內容" };
  let primary = Math.max(...hits);
  // 「建議書」只是要準備或下次再看 → 解決方案階段，不是遞解成交
  if (primary === 6 && /(準備|下次|下週|再看|還沒|尚未).{0,6}建議書|建議書.{0,4}(準備|再看)/.test(text) && !/簽約|成交|解說建議書/.test(text)) primary = 5;
  const cap = currentStage ? Math.min(8, currentStage + 2) : 8;
  const capped = primary > cap;
  if (capped) primary = cap;
  return {
    primary,
    activities: [...new Set(hits)].sort((a, b) => a - b),
    reason: capped ? `內容提到較後面的階段，但目前銷售階段為 ${currentStage}，先建議不超過階段 ${cap}` : "依口述關鍵字判斷",
  };
}

/** 是否明確成交（排除：尚未成交、沒有成交、準備簽約、還在考慮、不考慮） */
export function isExplicitDeal(text: string): boolean {
  if (/(沒有|沒|尚未|還沒|未)\s*(成交|簽約|簽|買)|準備簽約|要簽約|考慮|不買|不要了|再想想|下次再簽/.test(text)) return false;
  return /(已經|已|確定|今天|剛剛|終於)?\s*(成交|簽約了|簽了|簽好了|簽下|完成簽約|下單了|買了)/.test(text);
}

// ---------------- 六階段服務 ----------------

export const SERVICE_TYPES: [string, RegExp][] = [
  ["理賠協助", /理賠|住院|開刀|受傷|出險|申請給付|診斷書/],
  ["保單變更", /保單變更|變更(受益人|地址|繳費)|更改(受益人|帳戶)/],
  ["客訴處理", /客訴|抱怨|申訴|不滿/],
  ["售後服務", /售後|維修|保養|故障|壞了|退貨|換貨/],
  ["資料協助", /資料|文件|證明|申請/],
];

export interface ServiceResult {
  isService: boolean;
  type: string;
  priority: CasePriority;
  stage: number;
  reason: string;
}

export function classifyService(text: string, hasSchedule: boolean): ServiceResult {
  const t = SERVICE_TYPES.find(([, re]) => re.test(text));
  const isService = !!t || /服務|協助|幫(他|她)處理|處理(一下)?問題/.test(text);
  let priority: CasePriority = "P3";
  if (/緊急|比較急|很急|急件|馬上|盡快|今天就要|住院|開刀/.test(text) && !/不急|不用急/.test(text)) priority = "P1";
  else if (/重要|優先/.test(text)) priority = "P2";
  else if (/不急|不用急|有空再/.test(text)) priority = "P4";
  // 服務階段：有排時間 → 4 排定行程；說明了問題 → 2 問題收整；否則 1 邀約聯繫
  const stage = hasSchedule ? 4 : t ? 2 : 1;
  return {
    isService,
    type: t?.[0] ?? "其他服務",
    priority,
    stage,
    reason: `${t ? `提到「${text.match(t[1])?.[0]}」` : "一般服務"}；${priority === "P1" ? "口述表示緊急" : priority === "P4" ? "口述表示不急" : "未提到急迫程度"}`,
  };
}

// ---------------- ABCD 分級建議 ----------------

export interface GradeSignals {
  text: string;
  needCount: number;
  hasBudget: boolean;
  /** 14 天內有約訪 */
  appointmentSoon: boolean;
  /** 有進行中的銷售機會且已到方案以後的階段 */
  planDiscussion: boolean;
  lastEffectiveDays?: number | null;
}

export interface GradeSuggestion {
  grade: Grade | null;
  status: "pending" | "suggested";
  reason: string;
}

/**
 * 只看需求明確度、急迫性、互動意願、約訪與方案討論；**不看收入、資產或職業**。
 * 資料不足 → 待分級（不是 D 級）。
 */
export function suggestGrade(s: GradeSignals): GradeSuggestion {
  const t = s.text;
  const noNeed = /(沒有|沒)(什麼)?(需求|興趣)|不需要|不考慮|沒打算/.test(t);
  const notUrgent = /不急|以後再說|再看看|長期|慢慢來|目前不需要|暫時不/.test(t);
  const urgent = hasPositive(t, /近期|這個月|馬上|盡快|急|年底前|明確|決定|下個月就/);
  const willing = hasPositive(t, /有興趣|願意|積極|想(要|做|規劃|了解)|主動|很認真/);
  const decision = hasPositive(t, /(年底|月底|下個月|這個月|今年).{0,4}(決定|簽|規劃|處理)/);
  const needClear = s.needCount > 0 || hasPositive(t, /想(要|做|規劃|買)|需要/);
  const plan = s.planDiscussion || hasPositive(t, /方案|建議書|試算|比較/);

  if (noNeed && !needClear) return { grade: "D", status: "suggested", reason: "建議 D 級：口述表示目前沒有明確需求，以一般關係維護為主" };
  if (needClear && (s.appointmentSoon || plan || urgent || decision)) {
    const why = [s.needCount ? "已有明確需求" : "表達想要規劃", s.appointmentSoon ? "安排了近期約訪" : "", plan ? "正在討論方案" : "", urgent ? "需求較急迫" : "", decision ? "有明確決策時間" : ""].filter(Boolean);
    return { grade: "A", status: "suggested", reason: `建議 A 級：${why.join("，")}` };
  }
  if (needClear && notUrgent) return { grade: "C", status: "suggested", reason: "建議 C 級：有需求但目前不急，適合長期培養" };
  if (needClear || willing || s.hasBudget) return { grade: "B", status: "suggested", reason: "建議 B 級：有潛在需求或互動意願，但尚未確定行動時間" };
  if (notUrgent) return { grade: "C", status: "suggested", reason: "建議 C 級：目前無急迫需求，適合長期培養" };
  return { grade: null, status: "pending", reason: "資料不足，先標示「待分級」（不會直接判定為 D 級）" };
}
