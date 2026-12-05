// VoiceConversationManager：引導式對話（模式 B）。
// 一次只問一個主題；已經知道的不重複問；任何問題都可以「跳過／不知道／下一題／先這樣／修改上一個／重新說一次／確認建立／取消」。
import { addUtterance, collectFacts, emptyDraft, type Ctx, type Draft, type VoiceData } from "./draft";
import { parseCommand, type Command } from "./intent";

export interface Step {
  id: "identity" | "background" | "needs" | "urgency" | "next" | "who" | "what";
  question: string;
  filled: (d: Draft) => boolean;
}

const has = (d: Draft, ...k: string[]) => {
  const e = collectFacts(d.parses).entities as Record<string, unknown>;
  return k.some((x) => e[x] !== undefined && e[x] !== "");
};

export const CUSTOMER_STEPS: Step[] = [
  { id: "identity", question: "請告訴我客戶的姓名，以及你是怎麼認識他的？", filled: (d) => d.target.kind === "new" && has(d, "source", "referrerName") },
  { id: "background", question: "你目前知道這位客戶哪些背景資料？例如年齡、職業、家庭。", filled: (d) => has(d, "age", "birthday", "occupation", "company", "family", "children") },
  { id: "needs", question: "他目前有什麼需求，或是正在煩惱什麼事情？", filled: (d) => has(d, "needText", "budget", "concerns") || d.actions.some((a) => a.type === "createCustomer" && (a.data.needTagIds as string[]).length > 0) },
  { id: "urgency", question: "他近期有明確的需求或約訪安排嗎？", filled: (d) => collectFacts(d.parses).schedule.some((s) => s.kind === "appointment") || /近期|不急|這個月|馬上|以後再說|長期/.test(d.transcripts.join("")) },
  { id: "next", question: "下一次打算什麼時候聯繫他，或是有什麼事情需要準備？", filled: (d) => collectFacts(d.parses).schedule.length > 0 },
];

export const MODE_INTRO: Record<NonNullable<Ctx["mode"]>, string> = {
  auto: "請說你想處理的事情，例如「今天跟王先生見面，聊退休規劃，下週三再約他」。",
  customer: CUSTOMER_STEPS[0].question,
  contact: "請說是哪一位客戶，以及這次聯繫的結果。",
  service: "請說是哪一位客戶、需要什麼服務、急不急。",
  schedule: "請說要和誰、在什麼時間、做什麼。",
};

export interface Conversation {
  mode: NonNullable<Ctx["mode"]>;
  draft: Draft;
  /** 引導模式（新增客戶）目前問到第幾題；-1 表示不在引導中 */
  step: number;
  asked: number[];
  skipped: number[];
  /** 這一輪要說給使用者聽的話 */
  prompt: string;
  phase: "asking" | "review" | "cancelled";
}

export function startConversation(mode: Conversation["mode"] = "auto"): Conversation {
  const c: Conversation = { mode, draft: emptyDraft(), step: mode === "customer" ? 0 : -1, asked: mode === "customer" ? [0] : [], skipped: [], prompt: MODE_INTRO[mode], phase: "asking" };
  return c;
}

function nextOpen(c: Conversation): number {
  for (let i = 0; i < CUSTOMER_STEPS.length; i++) {
    if (c.skipped.includes(i) || c.asked.includes(i)) continue;
    if (!CUSTOMER_STEPS[i].filled(c.draft)) return i;
  }
  return -1;
}

/** 處理使用者的一句話（語音或文字），回傳新的對話狀態 */
export function respond(c: Conversation, text: string, data: VoiceData, ctx: Ctx = {}): Conversation & { command: Command | null } {
  const command = parseCommand(text);
  const guided = c.mode === "customer" && c.step >= 0;
  const cx: Ctx = { ...ctx, mode: c.mode, forceCreate: c.mode === "customer" };
  if (command === "cancel") return { ...c, phase: "cancelled", prompt: "已取消，沒有儲存任何資料。", command };
  if (command === "confirm" || command === "stop") {
    if (c.mode === "customer" && c.draft.target.kind !== "new") return { ...c, prompt: "最少需要客戶的姓名或稱呼才能建立，請告訴我客戶的姓名。", command };
    return { ...c, phase: "review", step: -1, prompt: c.draft.actions.length ? "請確認以下整理結果，確認後才會儲存。" : "目前沒有要儲存的內容。", command };
  }
  if (guided) {
    if (command === "repeat") return { ...c, prompt: CUSTOMER_STEPS[c.step].question, command };
    if (command === "back") {
      const prev = [...c.asked].reverse().find((i) => i < c.step) ?? 0;
      return { ...c, step: prev, asked: c.asked.filter((i) => i < prev).concat(prev), skipped: c.skipped.filter((i) => i < prev), prompt: `好，重新回答：${CUSTOMER_STEPS[prev].question}`, command };
    }
    if (command === "skip") {
      if (c.step === 0 && c.draft.target.kind !== "new") return { ...c, prompt: "客戶姓名不能跳過喔，可以只說稱呼，例如「王先生」。", command };
      const skipped = [...c.skipped, c.step];
      return advance({ ...c, skipped }, command);
    }
  }
  if (command === "skip" || command === "repeat" || command === "back") return { ...c, prompt: c.prompt, command };
  const draft = addUtterance(c.draft, text, data, cx);
  const next: Conversation = { ...c, draft };
  if (guided) return advance(next, null);
  if (draft.answer) return { ...next, phase: "review", prompt: draft.answer.speech, command: null };
  if (draft.question) return { ...next, prompt: draft.question, command: null };
  return { ...next, phase: "review", prompt: "我整理好了，請確認。也可以繼續補充，或說「預算改成一萬五」修改。", command: null };
}

function advance(c: Conversation, command: Command | null): Conversation & { command: Command | null } {
  if (c.step === 0 && c.draft.target.kind !== "new") return { ...c, prompt: "請先告訴我客戶的姓名或稱呼。", command };
  const n2 = nextOpen(c);
  if (n2 === -1) return { ...c, step: -1, phase: "review", prompt: "資料整理好了，請確認。說「確認建立」就會儲存。", command };
  return { ...c, step: n2, asked: [...c.asked, n2], prompt: CUSTOMER_STEPS[n2].question, command };
}
