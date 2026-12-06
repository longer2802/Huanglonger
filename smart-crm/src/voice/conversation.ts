// VoiceConversationManager。
// - 新增客戶（mode = customer）：引導式逐題建檔，見 intake.ts（姓名同音字確認、不明確的數字再問一次）。
// - 其他模式：自由口述，整理成草稿後請使用者確認。
// 任何時候都可以說「取消」；確認後才會寫入資料。
import { addUtterance, emptyDraft, type Ctx, type Draft, type VoiceData } from "./draft";
import { FIELDS, INTAKE_INTRO, intakeRespond, startIntake, type IntakeState } from "./intake";
import { parseCommand, type Command } from "./intent";

export const MODE_INTRO: Record<NonNullable<Ctx["mode"]>, string> = {
  auto: "請說你想處理的事情，例如「今天跟王先生見面，聊退休規劃，下週三再約他」。",
  customer: `${INTAKE_INTRO}${FIELDS[0].q}`,
  contact: "請說是哪一位客戶，以及這次聯繫的結果。",
  service: "請說是哪一位客戶、需要什麼服務、急不急。",
  schedule: "請說要和誰、在什麼時間、做什麼。",
};

export interface Conversation {
  mode: NonNullable<Ctx["mode"]>;
  draft: Draft;
  /** 引導式建檔的進度（只有新增客戶模式） */
  intake?: IntakeState;
  /** 這一輪要說給使用者聽的話 */
  prompt: string;
  phase: "asking" | "review" | "cancelled";
}

export function startConversation(mode: Conversation["mode"] = "auto"): Conversation {
  return { mode, draft: emptyDraft(), intake: mode === "customer" ? startIntake() : undefined, prompt: MODE_INTRO[mode], phase: "asking" };
}

/** 處理使用者的一句話（語音或文字），回傳新的對話狀態 */
export function respond(c: Conversation, text: string, data: VoiceData, ctx: Ctx = {}): Conversation & { command: Command | null } {
  const command = parseCommand(text);
  if (c.intake) {
    const r = intakeRespond(c.intake, c.draft, text, data, ctx);
    return { ...c, intake: r.intake, draft: r.draft, prompt: r.prompt, phase: r.phase, command };
  }
  const cx: Ctx = { ...ctx, mode: c.mode };
  if (command === "cancel") return { ...c, phase: "cancelled", prompt: "已取消，沒有儲存任何資料。", command };
  if (command === "confirm" || command === "stop") {
    return { ...c, phase: "review", prompt: c.draft.actions.length ? "請確認以下整理結果，確認後才會儲存。" : "目前沒有要儲存的內容。", command };
  }
  if (command === "skip" || command === "repeat" || command === "back") return { ...c, prompt: c.prompt, command };
  const draft = addUtterance(c.draft, text, data, cx);
  const next: Conversation = { ...c, draft };
  if (draft.answer) return { ...next, phase: "review", prompt: draft.answer.speech, command: null };
  if (draft.question) return { ...next, prompt: draft.question, command: null };
  return { ...next, phase: "review", prompt: "我整理好了，請確認。也可以繼續補充，或說「預算改成一萬五」修改。", command: null };
}

