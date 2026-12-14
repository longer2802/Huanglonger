// VoiceConversationManager。
// - 新增客戶（mode = customer）：引導式逐題建檔，見 intake.ts（姓名同音字確認、不明確的數字再問一次）。
// - 其他模式：自由口述，整理成草稿後請使用者確認。
// 任何時候都可以說「取消」；確認後才會寫入資料。
import { addUtterance, confirmTarget, emptyDraft, nameCheckNeeded, rejectTarget, renameNewTarget, type Ctx, type Draft, type VoiceData } from "./draft";
import { applyNameHint } from "./homophones";

const YES = /^(對|對的|對啊|是|是的|沒錯|正確|是這位|是他|是她|就是他|就是她|姓名正確|名字正確|好|好的|嗯|OK|ok)$/;
const NO = /^(不是|不對|錯了|不是這位|不是他|不是她|都不是)$/;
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
  // 語音說出的客戶姓名一定要先確認（同音字容易聽錯），確認前不往下一步
  if (nameCheckNeeded(c.draft)) {
    const s = text.replace(/[，。！？、\s「」]/g, "");
    const t = c.draft.target;
    if (YES.test(s)) {
      const draft = confirmTarget(c.draft, data, cx);
      const who = t.kind === "existing" || t.kind === "new" ? t.name : "";
      if (draft.question) return { ...c, draft, prompt: `好，客戶是「${who}」。${draft.question}`, phase: "asking", command };
      return { ...c, draft, phase: "review", prompt: `好，客戶是「${who}」。請確認以下整理結果，確認後才會儲存。`, command };
    }
    if (NO.test(s)) {
      if (t.kind === "existing") {
        const draft = rejectTarget(c.draft, data, cx);
        return { ...c, draft, prompt: "好，請說正確的客戶全名。", phase: "asking", command };
      }
      return { ...c, prompt: "請說正確的字，例如「是陳不是程」「耳東陳」，或在畫面上點選正確的字。", phase: "asking", command };
    }
    if (t.kind === "new") {
      const fixed = applyNameHint(t.name, text);
      if (fixed && fixed !== t.name) {
        const draft = renameNewTarget(c.draft, fixed, data, cx);
        return { ...c, draft, prompt: `改成「${fixed}」了，這樣對嗎？`, phase: "asking", command };
      }
    }
    if (command === "confirm" || command === "stop") return { ...c, prompt: c.draft.question ?? "請先確認客戶姓名。", phase: "asking", command };
  }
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

