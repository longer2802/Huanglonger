// 引導式語音建檔（新增客戶）：一題一題問完整基本資料。
// 原則：
// - 數字或資訊不明確（電話碼數不對、「三十幾歲」「兩三萬」、只說月日沒說年）就再問一次，不猜。
// - 電話、生日、LINE ID 這種容易聽錯的，一律唸回來請使用者確認。
// - 姓名先列出同音字讓使用者點選（見 homophones.ts），確認後才當作客戶姓名。
// - 隨時可以說「跳過」「修改上一個」「再說一次」「確認建立」「取消」。
import { addUtterance, collectFacts, setIntake, type Ctx, type Draft, type VoiceData } from "./draft";
import { applyNameHint, surnameLength } from "./homophones";
import { extractEntities, parseCommand } from "./intent";
import { cnToNumber, parseAmount } from "./normalize";

export type FieldId = "name" | "gender" | "phone" | "line" | "birth" | "job" | "city" | "family" | "source" | "needs" | "budget" | "next";

export interface FieldDef {
  id: FieldId;
  label: string;
  q: string;
  /** 自由描述的題目：同時交給語意解析，自動帶出標籤、介紹人、行程等 */
  feed: boolean;
}

export const FIELDS: FieldDef[] = [
  { id: "name", label: "姓名", q: "請說客戶的全名，例如「王小明」。不知道全名也可以說「王先生」。", feed: false },
  { id: "gender", label: "稱謂", q: "請問是先生還是小姐？", feed: false },
  { id: "phone", label: "電話", q: "請說手機號碼，一個數字一個數字慢慢唸。沒有可以說「跳過」。", feed: false },
  { id: "line", label: "LINE", q: "有 LINE 嗎？可以說 LINE ID，或說「跟電話一樣」；沒有就說「跳過」。", feed: false },
  { id: "birth", label: "生日或年齡", q: "請說生日或年齡，例如「民國75年3月5日」或「45歲」。", feed: false },
  { id: "job", label: "職業", q: "他的職業是什麼？在哪裡上班？", feed: true },
  { id: "city", label: "居住縣市", q: "他住在哪個縣市？", feed: true },
  { id: "family", label: "家庭狀況", q: "家庭狀況呢？例如已婚、有兩個小孩。", feed: true },
  { id: "source", label: "認識來源", q: "你是怎麼認識他的？例如朋友介紹、活動認識。", feed: true },
  { id: "needs", label: "需求", q: "他目前有什麼需求或煩惱？", feed: true },
  { id: "budget", label: "預算", q: "他大概的預算是多少？請說每月或每年多少錢，不確定可以說「跳過」。", feed: true },
  { id: "next", label: "下次聯繫", q: "下一次打算什麼時候聯繫他，或已經約好見面了嗎？", feed: true },
];

const fieldDef = (id: FieldId) => FIELDS.find((f) => f.id === id)!;

type Pending =
  | { kind: "confirm"; field: FieldId; values: Record<string, unknown>; question: string; say: string }
  | { kind: "fullName"; surname: string; title: string }
  | { kind: "birthYear"; month: number; day: number }
  | { kind: "period"; amount: number };

export interface IntakeState {
  /** 目前在問的題目；null 表示都問完了 */
  field: FieldId | null;
  /** 問過的順序（修改上一個用） */
  history: FieldId[];
  skipped: FieldId[];
  /** 逐題確認過的欄位 */
  values: Record<string, unknown>;
  /** 已確認的姓名 */
  name?: string;
  /** 姓名待確認（畫面顯示同音字讓使用者點選） */
  nameCheck?: { name: string };
  pending?: Pending;
  notes: string[];
}

export interface IntakeTurn {
  intake: IntakeState;
  draft: Draft;
  prompt: string;
  phase: "asking" | "review" | "cancelled";
}

export const INTAKE_INTRO = "我會一題一題問，隨時可以說「跳過」「修改上一個」或「確認建立」。";

export function startIntake(): IntakeState {
  return { field: "name", history: ["name"], skipped: [], values: {}, notes: [] };
}

// ---------------- 小工具 ----------------

const strip = (t: string) => t.replace(/[，。！？、,.!?；;：:\s「」"']/g, "");
const YES = /^(對|對的|對啊|對呀|是|是的|是啊|沒錯|正確|好|好的|OK|ok|Ok|嗯|恩|沒問題|可以|確認|對沒錯)$/;
const NO = /^(不對|不是|錯了|錯|不正確|有錯|不是這樣|不太對|錯的)$/;
const FINISH = /^(確認(建立|儲存|新增|送出)|先這樣(就好)?|就這樣|完成|好了就這樣|不用問了|結束|直接建立)/;
const SOFT_SKIP = /^(還)?(不知道|不確定|不清楚|沒想過|還沒(想|決定|問|問過)|再說|看情況|沒有特別的?|都可以|沒問)/;

function isYes(t: string) {
  return YES.test(strip(t));
}
function isNo(t: string) {
  return NO.test(strip(t));
}

const CN_DIGIT: Record<string, string> = { 零: "0", 〇: "0", 洞: "0", 一: "1", 壹: "1", 么: "1", 幺: "1", 二: "2", 兩: "2", 貳: "2", 三: "3", 參: "3", 四: "4", 肆: "4", 五: "5", 伍: "5", 六: "6", 陸: "6", 七: "7", 柒: "7", 拐: "7", 八: "8", 捌: "8", 九: "9", 玖: "9", 勾: "9" };

/** 把口語數字轉成數字串：「零九一二 三四五…」→ 0912345… */
export function spokenDigits(t: string): string {
  return [...t].map((c) => (/\d/.test(c) ? c : (CN_DIGIT[c] ?? ""))).join("");
}

const num = (s: string): number | null => (/^\d+$/.test(s) ? Number(s) : cnToNumber(s));

// ---------------- 各欄位解析 ----------------

export type PhoneResult = { ok: true; phone: string; fixed?: boolean } | { ok: false; reason: string };

export function parsePhone(raw: string): PhoneResult {
  const t = raw.replace(/[，。、\s-]/g, "");
  if (/[十百千萬]/.test(t.replace(/^[^零〇一二兩三四五六七八九\d]*/, "")) && !/^\+?\d/.test(t))
    return { ok: false, reason: "電話號碼請一個數字一個數字唸，例如「零九一二、三四五、六七八」，不要說成「九十」。" };
  let d = spokenDigits(t);
  if (/^886\d{9}$/.test(d)) d = "0" + d.slice(3);
  if (/^09\d{8}$/.test(d)) return { ok: true, phone: `${d.slice(0, 4)}-${d.slice(4, 7)}-${d.slice(7)}` };
  if (/^9\d{8}$/.test(d)) return { ok: true, phone: `0${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`, fixed: true };
  if (/^0[2-8]\d{7,8}$/.test(d)) return { ok: true, phone: `${d.slice(0, 2)}-${d.slice(2)}` };
  if (!d) return { ok: false, reason: "我沒有聽到號碼，請一個數字一個數字慢慢唸；沒有電話可以說「跳過」。" };
  return {
    ok: false,
    reason: `我聽到的是「${d}」，共 ${d.length} 碼，${d.startsWith("09") ? "手機應該是 10 碼" : "看起來不像完整的電話號碼"}。請再唸一次，一個數字一個數字慢慢說。`,
  };
}

export type BirthResult =
  | { kind: "date"; date: string; rocGuess: boolean }
  | { kind: "md"; month: number; day: number }
  | { kind: "year"; year: number; rocGuess: boolean }
  | { kind: "age"; age: number; approx: boolean }
  | { kind: "vague" }
  | null;

const NUM = "(\\d{1,4}|[零〇一二兩三四五六七八九十百]{1,4})";

function validDate(y: number, m: number, d: number) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function toYear(n: number, era: string | undefined, nowYear: number): { year: number; rocGuess: boolean } | null {
  let y: number;
  let rocGuess = false;
  if (era === "西元") y = n < 100 ? 1900 + n : n;
  else if (era === "民國") y = n + 1911;
  else if (n >= 1900) y = n;
  else if (n <= nowYear - 1911) {
    y = n + 1911;
    rocGuess = true;
  } else return null;
  return y >= 1900 && y <= nowYear ? { year: y, rocGuess } : null;
}

/** 生日或年齡；「三十幾歲」「兩三萬」這種不明確的回傳 vague，讓對話再問一次 */
export function parseBirth(raw: string, now: string): BirthResult {
  const nowYear = Number(now.slice(0, 4));
  const t = strip(raw).replace(/[零〇一二三四五六七八九]{4}(?=年)/gu, (s) => spokenDigits(s));
  const full = t.match(new RegExp(`(民國|西元)?${NUM}年(?:次)?${NUM}月${NUM}(?:日|號)?`));
  const slash = t.match(/(\d{2,4})[/.-](\d{1,2})[/.-](\d{1,2})/);
  const ymd = full ? { era: full[1], y: num(full[2]), m: num(full[3]), d: num(full[4]) } : slash ? { era: undefined, y: Number(slash[1]), m: Number(slash[2]), d: Number(slash[3]) } : null;
  if (ymd && ymd.y != null && ymd.m && ymd.d) {
    const y = toYear(ymd.y, ymd.era, nowYear);
    if (!y || !validDate(y.year, ymd.m, ymd.d)) return { kind: "vague" };
    return { kind: "date", date: `${y.year}-${String(ymd.m).padStart(2, "0")}-${String(ymd.d).padStart(2, "0")}`, rocGuess: y.rocGuess };
  }
  const md = t.match(new RegExp(`${NUM}月${NUM}(?:日|號)`));
  if (md) {
    const m = num(md[1]);
    const d = num(md[2]);
    if (!m || !d || !validDate(2000, m, d)) return { kind: "vague" };
    return { kind: "md", month: m, day: d };
  }
  if (/幾歲|多歲|來歲|出頭|十幾|\d+幾|[一二三四五六七八九]{2}十|中年|年輕|老人家/.test(t)) return { kind: "vague" };
  const yr = t.match(new RegExp(`(民國|西元)?${NUM}年(?:次|出生|生)`)) ?? t.match(/(民國|西元)(\d{2,4}|[零〇一二兩三四五六七八九十百]{2,4})/);
  if (yr) {
    const n = num(yr[2]);
    const y = n != null ? toYear(n, yr[1], nowYear) : null;
    return y ? { kind: "year", year: y.year, rocGuess: y.rocGuess } : { kind: "vague" };
  }
  const age = t.match(new RegExp(`${NUM}(?:歲|足歲)`)) ?? t.match(new RegExp(`今年${NUM}`));
  if (age) {
    const n = num(age[1]);
    if (!n || n <= 0 || n >= 120) return { kind: "vague" };
    return { kind: "age", age: n, approx: /大概|大約|左右|上下|差不多|約|快|將近/.test(t) };
  }
  const bare = t.match(new RegExp(`^(?:大概|大約|約|差不多|快|將近)?${NUM}(?:左右|上下)?$`));
  if (bare) {
    const n = num(bare[1]);
    if (n && n > 0 && n < 120) return { kind: "age", age: n, approx: !/^\d+$|^[零〇一二兩三四五六七八九十百]+$/.test(t) };
  }
  return null;
}

export type NameAnswer = { full: string } | { surname: string; title: string; gender?: "男" | "女" } | null;

const TITLES = "先生|小姐|太太|女士|大哥|大姐|阿姨|姐|哥|老師|醫師|經理|董|總|老闆娘|老闆";
const MALE = /先生|大哥|哥$/;
const FEMALE = /小姐|太太|女士|大姐|阿姨|姐$|老闆娘/;

/** 從回答中取出姓名：「他叫王小明」「王志明，朋友介紹的」「姓王叫小明」「王先生」 */
export function parseName(raw: string): NameAnswer {
  const latin = raw.trim().match(/^[A-Za-z][A-Za-z .'-]{1,40}$/);
  if (latin) return { full: latin[0].trim() };
  const t = strip(raw).replace(/^(?:好|嗯|喔|那個)?(?:我的|我有一?[個位]|有一?[個位]|這位|這個)?(?:新的?)?(?:客戶|朋友)?(?:他|她)?(?:的)?(?:名字|姓名|全名)?(?:叫做|名叫|叫|是)?/u, "");
  const sx = t.match(/^姓([一-鿿]{1,2}?)(?:名字)?(?:叫做|名叫|叫)([一-鿿]{1,2})/u);
  if (sx) return { full: sx[1] + sx[2] };
  const so = t.match(/^姓([一-鿿]{1,2})$/u);
  if (so) return { surname: so[1], title: "" };
  const tm = t.match(new RegExp(`^([\\u4e00-\\u9fff]{1,2}?)(${TITLES})(?:$|[^\\u4e00-\\u9fff]|朋友|同事|介紹|今年|他|她)`, "u"));
  if (tm && !/[一-鿿]{3}/u.test(tm[1])) return { surname: tm[1], title: tm[2], gender: MALE.test(tm[2]) ? "男" : FEMALE.test(tm[2]) ? "女" : undefined };
  const m = t.match(/^[一-鿿]{2,6}/u);
  if (!m) return null;
  let n = m[0].replace(/(朋友|同事|介紹|今年|先生|小姐|太太|女士|他|她|是|在|住|的|說|想|要|年|歲).*$/u, "");
  const sl = surnameLength(n) || 1;
  n = n.slice(0, sl + 2);
  return n.length >= 2 ? { full: n } : null;
}

const CITIES = ["台北", "新北", "桃園", "台中", "台南", "高雄", "基隆", "新竹", "苗栗", "彰化", "南投", "雲林", "嘉義", "屏東", "宜蘭", "花蓮", "台東", "澎湖", "金門", "連江", "馬祖"];

function cleanAnswer(t: string): string {
  return t
    .trim()
    .replace(/[。！？]+$/u, "")
    .replace(/^(?:嗯|喔|那個|就是)?(?:他|她)?(?:目前|現在)?(?:是|在|住在|住|做|當)?/u, "")
    .trim();
}

// ---------------- 對話 ----------------

function known(st: IntakeState, draft: Draft, f: FieldId): boolean {
  const a = draft.actions.find((x) => x.type === "createCustomer");
  const p = { ...((a?.data.profile as Record<string, unknown>) ?? {}), ...st.values };
  switch (f) {
    case "name":
      return !!st.name;
    case "gender":
      return !!p.gender;
    case "phone":
      return !!p.phone;
    case "line":
      return !!p.line;
    case "birth":
      return !!(p.birthday || p.ageKnown);
    case "job":
      return !!(p.occupation || p.company);
    case "city":
      return !!p.city;
    case "family":
      return !!(p.family || p.children);
    case "source":
      return !!(p.source || a?.data.referrerName);
    case "needs":
      return !!(p.needSummary || ((a?.data.needTagIds as string[]) ?? []).length);
    case "budget":
      return p.budgetMax != null;
    case "next":
      return collectFacts(draft.parses).schedule.length > 0;
  }
}

function sync(st: IntakeState, draft: Draft, data: VoiceData, ctx: Ctx): Draft {
  const profile = { ...st.values };
  if (st.notes.length) profile.note = st.notes.join("；");
  return setIntake(draft, { name: st.name, profile }, data, ctx);
}

export function nameCheckPrompt(name: string, data: VoiceData): string {
  const dup = data.customers.filter((c) => !c.deletedAt && c.name === name).length;
  return (
    `姓名是「${[...name].join(" ")}」嗎？如果有字不對，請點選下方的同音字，或說「是陳不是程」「美麗的美」；正確請說「對」。` +
    (dup ? `（名單中已經有 ${dup} 位同名客戶，確認後仍會新增一位新客戶。）` : "")
  );
}

function questionOf(st: IntakeState, data: VoiceData): string {
  if (st.nameCheck) return nameCheckPrompt(st.nameCheck.name, data);
  const p = st.pending;
  if (p?.kind === "confirm") return p.question;
  if (p?.kind === "fullName") return `知道${p.surname}${p.title}的全名嗎？請說全名；不知道就說「跳過」。`;
  if (p?.kind === "birthYear") return `生日是 ${p.month} 月 ${p.day} 日，請問是哪一年出生？例如「民國75年」或「1986年」；不知道就說「跳過」。`;
  if (p?.kind === "period") return `${p.amount.toLocaleString("zh-TW")} 元是每月、每年，還是一次的金額？`;
  return st.field ? fieldDef(st.field).q : "";
}

/** 前往下一個還沒有答案的題目；全部問完就進入確認 */
function advance(st: IntakeState, draft: Draft, say: string): { st: IntakeState; prompt: string; phase: IntakeTurn["phase"] } {
  const next = FIELDS.find((f) => f.id !== st.field && !st.history.includes(f.id) && !st.skipped.includes(f.id) && !known(st, draft, f.id));
  const lead = say ? say + " " : "";
  if (!next) {
    return { st: { ...st, field: null, pending: undefined }, prompt: `${lead}資料都問完了，請確認下方內容，說「確認建立」或按「確認儲存」就會儲存。`, phase: "review" };
  }
  const s2 = { ...st, field: next.id, history: [...st.history, next.id], pending: undefined };
  return { st: s2, prompt: lead + next.q, phase: "asking" };
}

function turn(st: IntakeState, draft: Draft, data: VoiceData, ctx: Ctx, prompt: string, phase: IntakeTurn["phase"] = "asking"): IntakeTurn {
  return { intake: st, draft: sync(st, draft, data, ctx), prompt, phase };
}

/** 接受一個欄位的值，前往下一題 */
function accept(st: IntakeState, draft: Draft, data: VoiceData, ctx: Ctx, values: Record<string, unknown>, say: string): IntakeTurn {
  const s1 = { ...st, values: { ...st.values, ...values }, pending: undefined };
  const d1 = sync(s1, draft, data, ctx);
  const a = advance(s1, d1, say);
  return turn(a.st, d1, data, ctx, a.prompt, a.phase);
}

function confirmFirst(st: IntakeState, draft: Draft, data: VoiceData, ctx: Ctx, field: FieldId, values: Record<string, unknown>, question: string, say = ""): IntakeTurn {
  const s1: IntakeState = { ...st, pending: { kind: "confirm", field, values, question, say } };
  return turn(s1, draft, data, ctx, question);
}

function reask(st: IntakeState, draft: Draft, data: VoiceData, ctx: Ctx, msg: string): IntakeTurn {
  return turn(st, draft, data, ctx, msg);
}

function skipField(st: IntakeState, draft: Draft, data: VoiceData, ctx: Ctx, say = "好，先跳過。"): IntakeTurn {
  const s1 = { ...st, skipped: st.field ? [...st.skipped, st.field] : st.skipped, pending: undefined };
  const a = advance(s1, draft, say);
  return turn(a.st, draft, data, ctx, a.prompt, a.phase);
}

function startNameCheck(st: IntakeState, draft: Draft, data: VoiceData, ctx: Ctx, name: string, extra: Record<string, unknown> = {}): IntakeTurn {
  const s1: IntakeState = { ...st, nameCheck: { name }, pending: undefined, values: { ...st.values, ...extra } };
  return turn(s1, draft, data, ctx, nameCheckPrompt(name, data));
}

/** 畫面上點選同音字 */
export function pickNameChar(st: IntakeState, index: number, ch: string): IntakeState {
  if (!st.nameCheck) return st;
  const chars = [...st.nameCheck.name];
  chars[index] = ch;
  return { ...st, nameCheck: { name: chars.join("") } };
}

/** 畫面上直接輸入姓名 */
export function typeName(st: IntakeState, name: string): IntakeState {
  const n = name.trim();
  return n ? { ...st, nameCheck: { name: n }, pending: undefined } : st;
}

function confirmName(st: IntakeState, draft: Draft, data: VoiceData, ctx: Ctx, finishing = false): IntakeTurn {
  const name = st.nameCheck!.name;
  const s1: IntakeState = { ...st, name, nameCheck: undefined };
  const d1 = sync(s1, draft, data, ctx);
  if (finishing) return turn({ ...s1, field: null }, d1, data, ctx, "請確認以下整理結果，確認後才會儲存。", "review");
  const a = advance({ ...s1, field: "name" }, d1, `好，姓名是「${name}」。`);
  return turn(a.st, d1, data, ctx, a.prompt, a.phase);
}

function back(st: IntakeState, draft: Draft, data: VoiceData, ctx: Ctx): IntakeTurn {
  const cur = st.field;
  const idx = cur ? st.history.lastIndexOf(cur) : st.history.length;
  const prev = st.history[Math.max(0, idx - 1)] ?? "name";
  const s1: IntakeState = { ...st, field: prev, history: st.history.slice(0, Math.max(1, idx)), skipped: st.skipped.filter((x) => x !== prev), pending: undefined, nameCheck: undefined };
  if (prev === "name") return startNameCheck({ ...s1, history: ["name"] }, draft, data, ctx, st.name ?? st.nameCheck?.name ?? "");
  return turn(s1, draft, data, ctx, `好，重新回答：${fieldDef(prev).q}`);
}

/** 處理一句回答（語音或文字） */
export function intakeRespond(st: IntakeState, draft: Draft, raw: string, data: VoiceData, ctx: Ctx): IntakeTurn {
  const text = raw.trim();
  const s = strip(text);
  const command = parseCommand(text);
  const cx: Ctx = { ...ctx, mode: "customer", forceCreate: true };

  if (command === "cancel") return { intake: st, draft, prompt: "已取消，沒有儲存任何資料。", phase: "cancelled" };

  // 確認建立／先這樣
  if (FINISH.test(s) || command === "stop") {
    if (st.pending?.kind === "confirm") st = { ...st, values: { ...st.values, ...st.pending.values }, pending: undefined };
    if (st.nameCheck) return confirmName(st, draft, data, cx, true);
    if (!st.name) return reask(st, draft, data, cx, "最少需要客戶的姓名或稱呼才能建立，請告訴我客戶的姓名。");
    return turn({ ...st, field: null, pending: undefined }, draft, data, cx, "請確認以下整理結果，確認後才會儲存。", "review");
  }

  // 問完之後的補充：當作自由口述再整理一次
  if (st.field === null && !st.nameCheck && !st.pending) {
    if (command === "back") return back(st, draft, data, cx);
    const d1 = addUtterance(draft, text, data, cx);
    return turn(st, d1, data, cx, "已補充，請確認下方內容。", "review");
  }

  if (command === "repeat") return reask(st, draft, data, cx, questionOf(st, data));
  if (command === "back" && !st.nameCheck) return back(st, draft, data, cx);

  // ---- 待確認（唸回來的電話、生日…）----
  const p = st.pending;
  if (p?.kind === "confirm") {
    if (isYes(text)) return accept(st, draft, data, cx, p.values, p.say);
    if (isNo(text)) return reask({ ...st, pending: undefined }, draft, data, cx, `好，請再說一次。${fieldDef(p.field).q}`);
    if (command === "skip") return skipField(st, draft, data, cx);
    // 其他內容：當作重新回答同一題
    st = { ...st, pending: undefined };
  }

  // ---- 姓名確認（同音字）----
  if (st.nameCheck) {
    const cur = st.nameCheck.name;
    if (isYes(text)) return confirmName(st, draft, data, cx);
    if (command === "back") return reask(st, draft, data, cx, "這是第一題喔。" + nameCheckPrompt(cur, data));
    if (isNo(text)) return reask(st, draft, data, cx, "請點選下方正確的字，或重新說一次全名。也可以說「是陳不是程」「美麗的美」。");
    const hinted = applyNameHint(cur, text);
    if (hinted && hinted !== cur) return startNameCheck(st, draft, data, cx, hinted);
    if (hinted === cur) return reask(st, draft, data, cx, `目前已經是「${cur}」了。` + nameCheckPrompt(cur, data));
    const n = parseName(text);
    if (n && "full" in n && n.full !== cur) return startNameCheck(st, draft, data, cx, n.full);
    return reask(st, draft, data, cx, "我沒聽懂要改哪個字，請點選下方的同音字，或重新說一次全名。");
  }

  const field = st.field!;
  if (command === "skip" || (field !== "name" && SOFT_SKIP.test(s))) {
    if (field === "name") {
      if (p?.kind === "fullName") return startNameCheck(st, draft, data, cx, p.surname + (p.title || "（全名待補）"));
      return reask(st, draft, data, cx, "客戶姓名不能跳過喔，可以只說稱呼，例如「王先生」。");
    }
    if (p?.kind === "birthYear") {
      const s1 = { ...st, notes: [...st.notes, `生日 ${p.month}/${p.day}（年份不詳）`] };
      return skipField(s1, draft, data, cx, `好，生日 ${p.month} 月 ${p.day} 日先記在備註。`);
    }
    return skipField(st, draft, data, cx);
  }
  if (isYes(text) && !p) return reask(st, draft, data, cx, `請回答：${questionOf(st, data)}（說「跳過」可以略過這題）`);

  // 自由描述題：交給語意解析，帶出標籤、介紹人、行程
  const def = fieldDef(field);
  let d1 = draft;
  if (def.feed || field === "name") d1 = addUtterance(draft, text, data, cx);
  const e = extractEntities(text);

  switch (field) {
    case "name": {
      if (p?.kind === "fullName") {
        const n = parseName(text);
        let full = n && "full" in n ? n.full : "";
        if (full && !full.startsWith(p.surname) && full.length <= 2) full = p.surname + full;
        if (!full && /^[一-鿿]{1,2}$/u.test(s)) full = p.surname + s;
        if (!full) return reask(st, draft, data, cx, `我沒聽清楚，請說${p.surname}${p.title}的全名；不知道就說「跳過」。`);
        return startNameCheck(st, d1, data, cx, full);
      }
      const n = parseName(text);
      if (!n) return reask(st, draft, data, cx, "我沒聽清楚姓名，請再說一次客戶的全名，例如「王小明」。");
      if ("full" in n) return startNameCheck(st, d1, data, cx, n.full);
      const extra = n.gender ? { gender: n.gender } : {};
      return turn({ ...st, values: { ...st.values, ...extra }, pending: { kind: "fullName", surname: n.surname, title: n.title } }, d1, data, cx, `知道${n.surname}${n.title}的全名嗎？請說全名；不知道就說「跳過」。`);
    }
    case "gender": {
      if (/男|先生|帥哥|哥/.test(s)) return accept(st, d1, data, cx, { gender: "男" }, "好，先生。");
      if (/女|小姐|太太|女士|姐|阿姨/.test(s)) return accept(st, d1, data, cx, { gender: "女" }, "好，小姐。");
      return reask(st, draft, data, cx, "請說「先生」或「小姐」；不想填可以說「跳過」。");
    }
    case "phone": {
      const r = parsePhone(text);
      if (!r.ok) return reask(st, draft, data, cx, r.reason);
      const q = r.fixed ? `我聽到的號碼少了開頭的 0，是「${r.phone}」嗎？` : `電話是「${r.phone}」，對嗎？`;
      return confirmFirst(st, d1, data, cx, "phone", { phone: r.phone }, q, `好，電話 ${r.phone}。`);
    }
    case "line": {
      if (/(跟|和|同)(電話|手機)|(電話|手機)(號碼)?(一樣|相同)|就是(電話|手機)/.test(s)) {
        const ph = (st.values.phone as string) ?? (draft.actions.find((a) => a.type === "createCustomer")?.data.profile as Record<string, unknown> | undefined)?.phone;
        return accept(st, d1, data, cx, { line: ph ? String(ph).replace(/-/g, "") : "同手機號碼" }, "好，LINE 同手機號碼。");
      }
      const id = text.match(/[A-Za-z0-9._@-]{3,}/);
      if (id) return confirmFirst(st, d1, data, cx, "line", { line: id[0] }, `LINE ID 是「${id[0]}」，對嗎？英文字母容易聽錯，也可以在下方文字框直接打字。`, `好，LINE ${id[0]}。`);
      if (/^(有|有啊|有的)$/.test(s)) return reask(st, draft, data, cx, "請說 LINE ID，或在下方文字框輸入；不知道就說「跳過」。");
      return reask(st, draft, data, cx, `我聽到「${text}」，不像 LINE ID。英文和數字用說的容易聽錯，建議在下方文字框直接輸入；不知道就說「跳過」。`);
    }
    case "birth": {
      const r = parseBirth(text, draft.now);
      if (p?.kind === "birthYear" && r && (r.kind === "year" || r.kind === "age")) {
        const y = r.kind === "year" ? r.year : Number(draft.now.slice(0, 4)) - r.age;
        if (!validDate(y, p.month, p.day)) return reask(st, draft, data, cx, "這個日期不存在，請再說一次出生年份。");
        const date = `${y}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
        return confirmFirst(st, d1, data, cx, "birth", { birthday: date, ageKnown: null }, `生日是 ${y} 年 ${p.month} 月 ${p.day} 日（民國 ${y - 1911} 年），對嗎？`, `好，生日 ${date}。`);
      }
      if (!r) return reask(st, draft, data, cx, "我沒聽清楚，請說生日（例如「民國75年3月5日」）或年齡（例如「45歲」）。");
      if (r.kind === "vague") return reask(st, draft, data, cx, "這個年紀或日期不太明確，大約是幾歲呢？請說一個數字，例如「三十五歲」，或說出生年月日。");
      if (r.kind === "date") {
        const [y, m, d] = r.date.split("-").map(Number);
        const q = `生日是 ${y} 年 ${m} 月 ${d} 日（民國 ${y - 1911} 年），對嗎？${r.rocGuess ? "我是用民國年換算的，如果是西元年請說「西元」。" : ""}`;
        return confirmFirst(st, d1, data, cx, "birth", { birthday: r.date, ageKnown: null }, q, `好，生日 ${r.date}。`);
      }
      if (r.kind === "md") return turn({ ...st, pending: { kind: "birthYear", month: r.month, day: r.day } }, d1, data, cx, questionOf({ ...st, pending: { kind: "birthYear", month: r.month, day: r.day } }, data));
      if (r.kind === "year") {
        const age = Number(draft.now.slice(0, 4)) - r.year;
        return confirmFirst(st, d1, data, cx, "birth", { ageKnown: age }, `${r.year} 年（民國 ${r.year - 1911} 年）出生，今年大約 ${age} 歲，對嗎？${r.rocGuess ? "如果是西元年請說「西元」。" : ""}`, `好，大約 ${age} 歲。`);
      }
      return accept(st, d1, data, cx, { ageKnown: r.age }, `好，${r.approx ? "大約 " : ""}${r.age} 歲。`);
    }
    case "job": {
      const v: Record<string, unknown> = {};
      if (e.occupation) v.occupation = e.occupation;
      const comp = e.company ?? text.match(/在\s*([^，。、\s]{2,12}?)\s*(?:上班|工作|服務|任職)/u)?.[1];
      if (comp) v.company = comp;
      if (!v.occupation) {
        const c = cleanAnswer(text.replace(/在\s*[^，。、\s]{2,12}?\s*(?:上班|工作|服務|任職)/u, "")).replace(/^[，、]|[，、]$/gu, "");
        if (c && c.length <= 20) v.occupation = c;
      }
      if (!Object.keys(v).length) return reask(st, draft, data, cx, "可以簡短說職業就好，例如「工程師」「在銀行上班」。");
      return accept(st, d1, data, cx, v, `好，${[v.occupation, v.company].filter(Boolean).join("，")}。`);
    }
    case "city": {
      const c = CITIES.find((x) => s.replace(/臺/g, "台").includes(x));
      if (c) return accept(st, d1, data, cx, { city: c === "馬祖" ? "連江" : c }, `好，${c}。`);
      const v = cleanAnswer(text);
      if (v && v.length <= 10) return accept(st, d1, data, cx, { city: v }, `好，${v}。`);
      return reask(st, draft, data, cx, "請說縣市就好，例如「台中」「新北」。");
    }
    case "family": {
      const v: Record<string, unknown> = {};
      if (e.family) v.family = e.family;
      if (e.children) v.children = e.children;
      if (!v.family && !v.children) {
        const c = cleanAnswer(text);
        if (!c) return reask(st, draft, data, cx, fieldDef("family").q);
        v.family = c;
      }
      return accept(st, d1, data, cx, v, `好，${[v.family, v.children].filter(Boolean).join("，")}。`);
    }
    case "source": {
      const v: Record<string, unknown> = {};
      if (e.source) v.source = e.source;
      else if (!e.referrerName) {
        const c = cleanAnswer(text);
        if (!c) return reask(st, draft, data, cx, fieldDef("source").q);
        v.source = c;
      }
      return accept(st, d1, data, cx, v, `好，${e.referrerName ? `${e.referrerName}介紹` : v.source}。`);
    }
    case "needs": {
      const c = cleanAnswer(text);
      if (c.length < 2) return reask(st, draft, data, cx, "可以多說一點嗎？例如「想規劃退休」「想幫小孩存教育金」。");
      return accept(st, d1, data, cx, { needSummary: c }, "好，記下了。");
    }
    case "budget": {
      if (p?.kind === "period") {
        const per = /月/.test(s) ? "month" : /年/.test(s) ? "year" : /一次|總共|單筆|躉繳|一筆|一次性/.test(s) ? "once" : null;
        if (!per) return reask(st, draft, data, cx, questionOf(st, data));
        return accept(st, d1, data, cx, { budgetMax: p.amount, budgetPeriod: per }, `好，預算${PER_LABEL[per]} ${p.amount.toLocaleString("zh-TW")} 元。`);
      }
      if (/幾(萬|千|百)|不一定|看情況/.test(s)) return reask(st, draft, data, cx, "預算還不確定也沒關係。如果有大概的數字，請說例如「每月一萬五」；不確定就說「跳過」。");
      const range = s.match(/([一二兩三四五六七八九])([一二兩三四五六七八九])(萬|千)/u) ?? s.match(new RegExp(`${NUM}(?:到|至|~)${NUM}(萬|千)`));
      if (range) return reask(st, draft, data, cx, `我聽到「${range[0]}」，是一個範圍。請說一個上限金額，例如「每月${range[2]}${range[3]}」。`);
      const amount = parseAmount(s);
      if (!amount) return reask(st, draft, data, cx, "我沒聽到金額，請說例如「每月一萬五」或「一年十萬」。");
      if (amount < 100 && !/萬|千|元|塊/.test(s)) return reask(st, draft, data, cx, `「${amount}」是 ${amount} 元還是 ${amount} 萬？請連單位一起說，例如「每月三萬」。`);
      const per = /每(個)?月|月繳|一個月|月/.test(s) ? "month" : /每年|一年|年繳|年/.test(s) ? "year" : /一次|總共|單筆|躉繳|一筆/.test(s) ? "once" : null;
      if (!per) {
        const s1: IntakeState = { ...st, pending: { kind: "period", amount } };
        return turn(s1, d1, data, cx, questionOf(s1, data));
      }
      return accept(st, d1, data, cx, { budgetMax: amount, budgetPeriod: per }, `好，預算${PER_LABEL[per]} ${amount.toLocaleString("zh-TW")} 元。`);
    }
    case "next": {
      const last = d1.parses[d1.parses.length - 1];
      if (!last?.schedule.length) return reask(st, draft, data, cx, "沒聽到明確的日期，請說例如「下週三下午兩點見面」或「月底再打給他」；還沒決定就說「跳過」。");
      return accept(st, d1, data, cx, {}, "好，確認後會一起建立行程或待辦。");
    }
  }
}

const PER_LABEL: Record<string, string> = { month: "每月", year: "每年", once: "一次" };

export function intakeProgress(st: IntakeState): { index: number; total: number; label: string } | null {
  if (!st.field) return null;
  return { index: FIELDS.findIndex((f) => f.id === st.field) + 1, total: FIELDS.length, label: fieldDef(st.field).label };
}
