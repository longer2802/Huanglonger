// IntentParser + EntityExtractor：規則式（關鍵字、正規表達式、上下文），不使用大型語言模型。
// 一段口述可包含多個意圖；解析結果只是「草稿素材」，一律要使用者確認後才寫入。
import type { Grade } from "../lib/types";
import { today } from "../lib/dates";
import { CN_NUM, amountFrom, normalizeText, splitClauses } from "./normalize";
import { parseWhen, type ParsedWhen } from "./datetime";
import { hasPositive, isExplicitDeal } from "./classify";

export type Intent =
  | "CREATE_CUSTOMER"
  | "UPDATE_CUSTOMER"
  | "LOG_CONTACT"
  | "CHANGE_GRADE"
  | "CREATE_SERVICE"
  | "UPDATE_SERVICE"
  | "CREATE_APPOINTMENT"
  | "CANCEL_APPOINTMENT"
  | "CREATE_TASK"
  | "COMPLETE_TASK"
  | "RESCHEDULE_TASK"
  | "CREATE_OPPORTUNITY"
  | "UPDATE_OPPORTUNITY"
  | "RECORD_DEAL"
  | "RECORD_REFERRAL"
  | "SEARCH_CUSTOMER"
  | "RECOMMEND_PRODUCT"
  | "QUERY_TODAY_TASKS"
  | "UNKNOWN";

export const INTENT_LABEL: Record<Intent, string> = {
  CREATE_CUSTOMER: "新增客戶",
  UPDATE_CUSTOMER: "更新客戶資料",
  LOG_CONTACT: "新增定聯紀錄",
  CHANGE_GRADE: "調整客戶分級",
  CREATE_SERVICE: "新增服務案件",
  UPDATE_SERVICE: "更新服務進度",
  CREATE_APPOINTMENT: "建立行程",
  CANCEL_APPOINTMENT: "取消行程",
  CREATE_TASK: "建立待辦",
  COMPLETE_TASK: "完成任務",
  RESCHEDULE_TASK: "改期任務",
  CREATE_OPPORTUNITY: "建立銷售機會",
  UPDATE_OPPORTUNITY: "更新銷售階段",
  RECORD_DEAL: "記錄成交",
  RECORD_REFERRAL: "記錄轉介紹",
  SEARCH_CUSTOMER: "搜尋客戶",
  RECOMMEND_PRODUCT: "商品推薦",
  QUERY_TODAY_TASKS: "查詢工作",
  UNKNOWN: "無法辨識",
};

export type Command = "confirm" | "cancel" | "skip" | "stop" | "back" | "repeat";

export interface NameRef {
  /** 口述中出現的字串，例如「王先生」「王志明」「志明」 */
  raw: string;
  surname?: string;
  given?: string;
  title?: string;
}

export interface Budget {
  amount: number;
  period: "month" | "year" | "once";
}

export interface Correction {
  field: "budget" | "time" | "date" | "grade" | "needs" | "name" | "amount";
  value?: unknown;
  remove?: string;
  add?: string;
}

export interface Entities {
  age?: number;
  birthday?: string;
  occupation?: string;
  company?: string;
  family?: string;
  children?: string;
  source?: string;
  referrerName?: string;
  phone?: string;
  email?: string;
  line?: string;
  city?: string;
  budget?: Budget;
  needText?: string;
  concerns?: string;
  reaction?: string;
  contactResult?: "聯繫成功" | "未接電話" | "訊息未讀" | "已讀未回" | "客戶拒絕";
  channel?: string;
  grade?: Grade | "none";
  optOut?: boolean;
  dealAmount?: number;
  referralName?: string;
}

export interface ScheduleItem {
  kind: "appointment" | "task";
  title: string;
  when: ParsedWhen | null;
  clause: string;
  taskKind?: "follow" | "prepare" | "contact" | "service" | "other";
}

export interface ParseResult {
  text: string;
  intents: Intent[];
  command: Command | null;
  names: NameRef[];
  newCustomerName?: string;
  entities: Entities;
  schedule: ScheduleItem[];
  corrections: Correction[];
  /** 「不要建立行程」等 */
  drop: ("appointment" | "task" | "service" | "contact" | "grade")[];
  serviceText?: string;
  clauses: string[];
  /** 「今天下午的約訪取消」「明天的建議書改到後天」 */
  reschedule?: { what: string; from?: ParsedWhen | null; to?: ParsedWhen | null };
  cancelWhat?: { what: string; when?: ParsedWhen | null };
  query?: "today" | "service" | "overdueA" | "weekAppointments" | "contactToday" | "summary";
  searchText?: string;
}

// 常見姓氏（含複姓）
const SURNAMES =
  "歐陽|司馬|諸葛|上官|司徒|張簡|范姜|王|李|張|劉|陳|楊|黃|趙|吳|周|徐|孫|馬|朱|胡|郭|何|林|高|羅|鄭|梁|謝|宋|唐|許|韓|馮|鄧|曹|彭|曾|蕭|田|董|潘|袁|蔡|蔣|余|于|杜|葉|程|魏|蘇|呂|丁|任|沈|姚|盧|姜|崔|鍾|譚|陸|汪|范|金|石|廖|賈|夏|韋|付|方|白|鄒|孟|熊|秦|邱|江|尹|薛|閻|段|雷|侯|龍|史|陶|黎|賀|顧|毛|郝|龔|邵|萬|錢|嚴|覃|武|戴|莫|孔|向|湯|游|簡|詹|賴|洪|施|柯|翁|溫|藍|紀|涂|卓|官|童|連|莊|巫|古|甘|鄞|阮|顏|倪|殷|傅|岳|包|章|伍|易|凌|關|涂|康|朱|彭";
const TITLES = "先生|小姐|太太|女士|董事長|董|總經理|總|經理|老闆娘|老闆|老師|醫師|醫生|律師|會計師|主任|姐|哥|大哥|大姐|阿姨|伯伯|叔叔|媽媽|爸爸|校長|教授|協理|副總";
const NAME_STOP = "的，。、；！？\\s0-9說想是在要有和跟與他她們歲個位剛也都就已還很再幫給打見聊約談討來去會可能覺";
/** 名字後面接這些詞就截斷（例如「王志明天」→ 王志明） */
const AFTER_NAME = /^(今天|明天|後天|昨天|下週|下禮拜|下星期|上週|每個|每月|預算|年紀|先生|小姐|今年|明年|後來|下午|上午|晚上)/;
function cutGiven(text: string, start: number, given: string): string {
  let g = given;
  while (g.length > 1 && AFTER_NAME.test(text.slice(start + g.length - 1)) && !AFTER_NAME.test(text.slice(start + g.length))) g = g.slice(0, -1);
  if (AFTER_NAME.test(text.slice(start))) return "";
  return g;
}

const TITLE_RE = new RegExp(`(${SURNAMES})(${TITLES})`, "g");

/** 從文字擷取人名候選（稱謂與全名）。全名只在觸發詞之後擷取，降低誤判 */
export function extractNames(text: string): NameRef[] {
  const out: NameRef[] = [];
  for (const m of text.matchAll(TITLE_RE)) out.push({ raw: m[0], surname: m[1], title: m[2] });
  const trig = new RegExp(`(?:新增|建立|加入|客戶|叫做|叫|名字是|是|跟|和|與|打給|打電話給|拜訪|聯繫|找|幫|問|約|介紹了?|轉介|查|搜尋|^)\\s*(?:一[個位])?(?:新)?(?:客戶)?[，,：:\\s]*(${SURNAMES})((?:(?!${TITLES})[^${NAME_STOP}]){1,2})`, "g");
  for (const m of text.matchAll(trig)) {
    const gStart = (m.index ?? 0) + m[0].length - m[2].length;
    const given = cutGiven(text, gStart, m[2]);
    if (!given) continue;
    const raw = m[1] + given;
    if (!out.some((x) => x.raw === raw || (x.surname === m[1] && x.title))) out.push({ raw, surname: m[1], given });
  }
  return out;
}

const AMOUNT = `(\\d+(?:\\.\\d+)?|${CN_NUM}+)\\s*(萬|千)?\\s*(?:元|塊錢|塊)?`;

function findBudget(t: string): Budget | undefined {
  const re = new RegExp(`(?:預算|可以繳|能繳|打算繳|想繳|願意繳|每(?:個)?月(?:可以|能|大概|約)?(?:繳|存|放|投入))[^，。]{0,8}?${AMOUNT}`);
  const m = t.match(re);
  if (!m) {
    const m2 = t.match(new RegExp(`(每(?:個)?月|每年|一年|一個月|月繳|年繳)\\s*(?:大概|約|大約)?\\s*${AMOUNT}`));
    if (!m2 || !/預算|繳|存|投入|規劃/.test(t)) return;
    const amount = amountFrom(m2[2], m2[3]);
    if (!amount) return;
    return { amount, period: /年/.test(m2[1]) ? "year" : "month" };
  }
  const amount = amountFrom(m[1], m[2]);
  if (!amount) return;
  const around = t.slice(Math.max(0, (m.index ?? 0) - 6), (m.index ?? 0) + m[0].length);
  const period = /每(個)?月|一個月|月繳|月/.test(around) ? "month" : /每年|一年|年繳/.test(around) ? "year" : "once";
  return { amount, period };
}

const OCCUPATIONS = "工程師|老師|教師|醫師|醫生|護理師|護士|會計師|會計|律師|業務|業務員|公務員|老闆|企業主|董事長|設計師|主管|經理|店長|司機|自營商|家管|家庭主婦|退休人員|銀行員|軍人|警察|廚師|美髮師|藥師|工人|作業員|行政|秘書|研究員|教授|學生|保險業|房仲|仲介|農夫|漁夫";

/** 實體擷取：只擷取口述中「明確出現」的資訊，沒有就留空，不推測 */
export function extractEntities(t: string): Entities {
  const e: Entities = {};
  const age = t.match(new RegExp(`(\\d{1,3}|${CN_NUM}{1,4})\\s*歲`));
  if (age) {
    const n = amountFrom(age[1]);
    if (n && n > 0 && n < 120) e.age = n;
  }
  const bd = t.match(/生日(?:是|在)?\s*(\d{1,2}|[一二三四五六七八九十]+)\s*月\s*(\d{1,2}|[一二三四五六七八九十]+)\s*(?:號|日)/);
  if (bd) {
    const m = amountFrom(bd[1]);
    const d = amountFrom(bd[2]);
    if (m && d) e.birthday = `--${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const occ = t.match(new RegExp(`(${OCCUPATIONS})`));
  if (occ && !hasNeg(t, occ.index ?? 0)) e.occupation = occ[1] === "老闆" ? "企業主" : occ[1];
  if (/開(了)?(一)?(間|家)?(公司|工廠)|公司負責人|自己(的)?公司/.test(t) && !e.occupation) e.occupation = "企業主";
  const comp = t.match(/在\s*([^，。、\s]{2,12}?(?:公司|集團|銀行|醫院|學校|科技|企業))\s*(?:上班|工作|服務|任職)/);
  if (comp) e.company = comp[1];
  const mar = t.match(/(已婚|未婚|單身|離婚|剛結婚|新婚)/);
  if (mar) e.family = mar[1] === "剛結婚" ? "新婚" : mar[1];
  const kids = t.match(new RegExp(`(?:有)?\\s*(${CN_NUM}{1,2}|\\d)\\s*(?:個|位)\\s*(小孩|孩子|兒子|女兒|小朋友)`));
  if (kids && !hasNeg(t, kids.index ?? 0)) e.children = `${amountFrom(kids[1]) ?? kids[1]} 個${kids[2] === "小朋友" ? "小孩" : kids[2]}`;
  else if (/沒有(小孩|孩子)/.test(t)) e.children = "沒有小孩";
  const src = t.match(/(朋友|同事|客戶|親戚|家人|社團|網路|活動|講座|陌生開發|社群|臉書|LINE群組|老客戶|轉介)\s*(?:介紹|推薦|轉介|認識|來的)/);
  if (src) e.source = src[1] === "轉介" ? "轉介紹" : `${src[1]}介紹`.replace("陌生開發介紹", "陌生開發").replace("活動介紹", "活動認識").replace("講座介紹", "講座認識");
  else {
    const src2 = t.match(/(?:在|透過)\s*([^，。]{1,8}?)\s*認識/);
    if (src2) e.source = `${src2[1]}認識`;
  }
  const ref = t.match(new RegExp(`(${SURNAMES})([^${NAME_STOP}]{1,2}|${TITLES})\\s*(?:介紹|推薦|轉介)(?:的|來的|給我)?`));
  if (ref && !/介紹(了)?(他的|她的)?(朋友|同事)/.test(t.slice(ref.index ?? 0))) e.referrerName = ref[1] + ref[2];
  const phone = t.match(/(09\d{2})[-\s]?(\d{3})[-\s]?(\d{3})/);
  if (phone) e.phone = `${phone[1]}-${phone[2]}-${phone[3]}`;
  const email = t.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
  if (email) e.email = email[0];
  const city = t.match(/住(?:在)?\s*(台北|臺北|新北|桃園|台中|臺中|台南|臺南|高雄|基隆|新竹|苗栗|彰化|南投|雲林|嘉義|屏東|宜蘭|花蓮|台東|臺東|澎湖|金門|馬祖)/);
  if (city) e.city = city[1].replace("臺", "台");
  e.budget = findBudget(t);
  const need = splitClauses(t).find((c) => /想(要|做|規劃|買|了解|存)|需要|規劃|煩惱|擔心|希望/.test(c) && !/不需要|沒有需求|建議書|再看|再約|幫我看看|有哪些/.test(c));
  if (need) e.needText = need;
  const concern = t.match(/(覺得|嫌|擔心|怕|顧慮)([^，。]{2,24})/);
  if (concern) e.concerns = concern[0];
  const reaction = t.match(/(有興趣|沒興趣|很滿意|不太滿意|很認同|還在考慮|考慮看看|再想想)/);
  if (reaction) e.reaction = reaction[1];
  // 聯繫結果與方式
  if (/沒(有)?接|未接|不接|沒人接|關機|沒回(電|應)/.test(t)) e.contactResult = "未接電話";
  else if (/已讀(不回|未回)/.test(t)) e.contactResult = "已讀未回";
  else if (/(沒|未)讀|不讀/.test(t)) e.contactResult = "訊息未讀";
  else if (/拒絕|不要再(打|聯繫)|掛(我)?電話/.test(t)) e.contactResult = "客戶拒絕";
  if (/打(電話)?給|電話|來電|撥給/.test(t)) e.channel = "電話";
  else if (/LINE|賴|傳訊息|訊息/i.test(t)) e.channel = "LINE";
  else if (/視訊|線上會議/.test(t)) e.channel = "視訊";
  else if (/Email|email|寄信|信件/.test(t)) e.channel = "Email";
  else if (/見面|碰面|拜訪|面談|吃飯|喝咖啡|約談|聊/.test(t)) e.channel = "面談";
  const g = t.match(/(?:確認|改成|改為|放|列為|調整為|調成|升為|降為|設為|分級|等級)?\s*([ABCDabcd])\s*級/);
  if (g) e.grade = g[1].toUpperCase() as Grade;
  if (/(暫時)?不用分級|先不分級|不要分級|待分級/.test(t)) e.grade = "none";
  if (/不要再(打|聯繫|推銷|推)|拒絕(行銷|推銷|聯繫|接受推銷)|不想被(推銷|打擾)|不要(行銷|推銷)/.test(t)) e.optOut = true;
  const deal = t.match(new RegExp(`(?:成交|簽約|簽了|買了)[^，。]{0,8}?${AMOUNT}`));
  if (deal) e.dealAmount = amountFrom(deal[1], deal[2]) ?? undefined;
  const refm = t.match(new RegExp(`(?:介紹|轉介)(?:了)?(?:他的|她的)?(?:朋友|同事|家人|親戚|鄰居|同學)?[，,\\s]*(${SURNAMES})([^${NAME_STOP}]{1,2}|${TITLES})`));
  if (refm && /(介紹|轉介)/.test(t)) e.referralName = refm[1] + refm[2];
  return e;
}

function hasNeg(t: string, i: number) {
  return /(不是|沒有|不|沒)\s*$/.test(t.slice(Math.max(0, i - 4), i));
}

// ---------------- 指令與修正 ----------------

export function parseCommand(t: string): Command | null {
  const s = t.replace(/[，。！？\s]/g, "");
  if (/^(確認(建立|全部|儲存|全部儲存|送出|新增)?|好|好的|對|沒錯|是的|可以|OK|ok)$/.test(s) || /^確認(全部)?(儲存|建立)/.test(s)) return "confirm";
  if (/^(取消|這筆先取消|算了|不要了|全部取消|放棄)$/.test(s)) return "cancel";
  if (/^(跳過|不知道|下一題|不清楚|不確定|略過|沒有|不用)$/.test(s)) return "skip";
  if (/^(先這樣|就這樣|先這樣就好|完成|好了就這樣)$/.test(s)) return "stop";
  if (/^(修改上一個|回上一題|上一題|改上一個)$/.test(s)) return "back";
  if (/^(重新說一次|再說一次|再問一次|重來|重說)$/.test(s)) return "repeat";
  return null;
}

export function parseCorrections(t: string): { corrections: Correction[]; drop: ParseResult["drop"] } {
  const corrections: Correction[] = [];
  const drop: ParseResult["drop"] = [];
  const notIs = t.match(/不是\s*([^，。,]+?)\s*[，,]?\s*(?:而)?是\s*([^，。]+)/);
  if (notIs) {
    const a = notIs[1];
    const b = notIs[2];
    const amt = b.match(new RegExp(`^(?:每(?:個)?月)?\\s*${AMOUNT}$`));
    if (amt && new RegExp(`${CN_NUM}|\\d`).test(a)) {
      corrections.push({ field: "budget", value: amountFrom(amt[1], amt[2]) });
    } else {
      corrections.push({ field: "needs", remove: a, add: b });
    }
  }
  const bud = t.match(new RegExp(`(?:預算|金額)\\s*(?:改成|改為|調整成|調整為|變成|改)\\s*(?:每(?:個)?月)?\\s*${AMOUNT}`));
  if (bud) corrections.push({ field: "budget", value: amountFrom(bud[1], bud[2]) });
  const tm = t.match(/(?:時間|日期|行程|約訪)?\s*(?:改成|改到|改為|延到|挪到)\s*([^，。]+)/);
  if (tm && !bud && !/級/.test(tm[1])) {
    const w = parseWhen(tm[1]);
    if (w?.time && !/(天|週|禮拜|星期|月|號|日)/.test(tm[1])) corrections.push({ field: "time", value: w.time });
    else if (w) corrections.push({ field: "date", value: w });
  }
  const g = t.match(/(?:分級|等級)\s*(?:改成|改為|調整為|設為)?\s*([ABCDabcd])\s*級?/);
  if (g) corrections.push({ field: "grade", value: g[1].toUpperCase() });
  if (/不要(建立|安排|排)?(行程|約訪|預約)/.test(t)) drop.push("appointment");
  if (/不要(建立|新增)?(任務|待辦)/.test(t)) drop.push("task");
  if (/不要(建立|新增)?(服務|案件)/.test(t)) drop.push("service");
  if (/不要(建立|新增)?(定聯|聯繫)?紀錄/.test(t)) drop.push("contact");
  if (/不要(改|調整)?分級/.test(t)) drop.push("grade");
  return { corrections, drop };
}

// ---------------- 意圖 ----------------

const CONTACT_VERB = /(跟|和|與)[^，。]{0,8}(見面|見了|碰面|吃飯|聊|談|討論|通電話|講電話|開會)|打(了)?(電話)?給|撥給|拜訪|聯繫(了|過)?|聯絡(了|過)?|傳(了)?(訊息|LINE)給|LINE(了)?(他|她)|見了|面談|約談|回覆我|回我/;
const APPT_VERB = /見面|碰面|拜訪|約(他|她)?(見面|吃飯|喝咖啡|談|碰面)?|會面|面談|過去找|去找|約訪|開會|簽約/;
const TASK_VERB = /記得|提醒我|準備|整理|寄|送|列印|試算|追蹤|聯繫|聯絡|打給|打電話|回電|找時間|處理|安排|確認|再看|要給/;
const SERVICE_RE = /理賠|住院|保單變更|售後|維修|客訴|申訴|故障|退貨|換貨|協助(他|她)?(處理|了解|申請)|服務案件|資料協助|幫(他|她)(處理|申請|辦)/;
const DONE_RE = /(已經|已)?\s*(處理完成|處理好了?|處理完了?|辦好了?|弄好了?|搞定了?|完成了|結案)/;

export function parseUtterance(raw: string, now = today()): ParseResult {
  const text = normalizeText(raw);
  const clauses = splitClauses(text);
  const command = parseCommand(text);
  const { corrections, drop } = parseCorrections(text);
  const names = extractNames(text);
  const entities = extractEntities(text);
  const intents = new Set<Intent>();
  const schedule: ScheduleItem[] = [];
  const r: ParseResult = { text, intents: [], command, names, entities, schedule, corrections, drop, clauses };
  if (command && text.replace(/[，。！？\s]/g, "").length <= 10) return r;

  // 查詢
  if (/(有哪些|有什麼|有幾|哪幾|多少).{0,12}(客戶|服務|任務|約訪|工作|待辦|事)|整理(一下)?今天|今天的工作|今天要做|查詢|幫我看看/.test(text) && !/新增|建立/.test(text)) {
    intents.add("QUERY_TODAY_TASKS");
    r.query = /A\s*級.{0,6}逾期|逾期.{0,6}A\s*級/.test(text)
      ? "overdueA"
      : /A\s*級/.test(text)
        ? "overdueA"
        : /服務/.test(text)
          ? "service"
          : /(這禮拜|這週|本週).{0,8}約訪|約訪/.test(text)
            ? "weekAppointments"
            : /聯繫|聯絡/.test(text)
              ? "contactToday"
              : "summary";
    r.intents = [...intents];
    return r;
  }
  const search = text.match(/^(?:幫我)?(?:找|搜尋|查(?:一下)?|打開|開啟)\s*(?:客戶)?\s*([^，。]+)$/);
  if (search) {
    intents.add("SEARCH_CUSTOMER");
    r.searchText = search[1];
    r.intents = [...intents];
    return r;
  }
  if (/推薦|適合(什麼|哪些|哪個)|有什麼(商品|產品|方案)適合/.test(text)) intents.add("RECOMMEND_PRODUCT");

  // 新增客戶
  const create = text.match(new RegExp(`(?:新增|建立|加入|新建|登錄|建檔)\\s*(?:一[個位])?\\s*(?:新)?(?:的)?\\s*(?:客戶)?[，,：:\\s]*(?:叫|叫做|名字是|是)?\\s*(${SURNAMES})(${TITLES}|(?:(?!${TITLES})[^${NAME_STOP}]){1,2})`));
  if (create) {
    intents.add("CREATE_CUSTOMER");
    const isTitle = new RegExp(`^(${TITLES})$`).test(create[2]);
    const gStart = (create.index ?? 0) + create[0].length - create[2].length;
    r.newCustomerName = create[1] + (isTitle ? create[2] : cutGiven(text, gStart, create[2]) || create[2]);
  } else if (/新增(一[個位])?(新)?客戶|新客戶|認識(了)?一(個|位)|建檔/.test(text)) {
    intents.add("CREATE_CUSTOMER");
    const nm = names.find((n) => n.given || n.title);
    if (nm) r.newCustomerName = nm.raw;
  }

  // 每個子句：判斷是聯繫（過去／今天）、行程（未來＋見面）、還是待辦
  for (const c of clauses) {
    const w = parseWhen(c, now);
    const future = !!w && ((w.kind === "exact" && w.date! > now) || w.kind === "window");
    const pastOrToday = !w || (w.kind === "exact" && w.date! <= now);
    const isApptVerb = APPT_VERB.test(c) && !/建議書/.test(c.replace(/簽約/, ""));
    const doneHere = DONE_RE.test(c);
    if (/^(確認|先幫我放|幫我放|改成|改為|列為|放|調整為|設為|分級|等級)?\s*[ABCDabcd]\s*級/.test(c) || /不用分級|先不分級/.test(c)) continue;
    if (/(約訪|見面|行程|會議|拜訪)\s*(取消|不去了|改天)|取消.{0,4}(約訪|見面|行程|拜訪)/.test(c)) {
      intents.add("CANCEL_APPOINTMENT");
      r.cancelWhat = { what: c, when: w };
      continue;
    }
    if (/(改到|延到|延後到|挪到|改成)/.test(c) && /(建議書|任務|待辦|資料|報價|約訪|見面|行程)/.test(c)) {
      const [a, b] = c.split(/改到|延到|延後到|挪到|改成/);
      intents.add("RESCHEDULE_TASK");
      r.reschedule = { what: c, from: parseWhen(a, now), to: parseWhen(b, now) };
      continue;
    }
    if (SERVICE_RE.test(c) || (/理賠|服務|資料/.test(c) && doneHere)) {
      if (doneHere) intents.add("UPDATE_SERVICE");
      else {
        intents.add("CREATE_SERVICE");
        r.serviceText = r.serviceText ? `${r.serviceText}，${c}` : c;
        if (w && w.kind === "exact" && (w.time || w.date! > now)) {
          schedule.push({ kind: w.time ? "appointment" : "task", title: "", when: w, clause: c, taskKind: "service" });
        }
      }
      continue;
    }
    if (/聯繫完成|聯絡完成|已經聯繫|已經聯絡|已經打過|定聯完成/.test(c)) {
      intents.add("COMPLETE_TASK");
      intents.add("LOG_CONTACT");
      continue;
    }
    if (/(建議書|報價|資料|文件|任務|待辦).{0,6}(準備好|完成|做好|寄出|送出)|(準備好|完成|做好).{0,4}(建議書|報價)/.test(c) && !/再看/.test(c)) {
      intents.add("COMPLETE_TASK");
      continue;
    }
    if (pastOrToday && CONTACT_VERB.test(c) && !(future && isApptVerb)) {
      intents.add("LOG_CONTACT");
      continue;
    }
    if (future && isApptVerb && !(w!.kind === "window" && !w!.time)) {
      schedule.push({ kind: "appointment", title: "", when: w, clause: c });
      intents.add("CREATE_APPOINTMENT");
      continue;
    }
    if (w && w.time && isApptVerb) {
      schedule.push({ kind: "appointment", title: "", when: w, clause: c });
      intents.add("CREATE_APPOINTMENT");
      continue;
    }
    if (TASK_VERB.test(c) || (future && /再|要/.test(c))) {
      const prep = /準備|整理|寄|送|列印|試算|建議書|報價/.test(c);
      schedule.push({ kind: "task", title: "", when: w, clause: c, taskKind: prep ? "prepare" : /聯繫|聯絡|打給|打電話|回電|找時間|約/.test(c) ? "contact" : "follow" });
      intents.add("CREATE_TASK");
    }
  }

  // 只說「下週再約他」這類（區間＋約）→ 待安排的聯繫任務，不建立固定行程
  if (isExplicitDeal(text)) intents.add("RECORD_DEAL");
  if (entities.referralName) intents.add("RECORD_REFERRAL");
  if (entities.grade) intents.add("CHANGE_GRADE");
  const profile = entities.budget || entities.age || entities.occupation || entities.children || entities.family || entities.company || entities.city || entities.phone || entities.email || entities.optOut || entities.needText;
  if (profile && !intents.has("CREATE_CUSTOMER")) intents.add("UPDATE_CUSTOMER");
  if (/(建立|新增)(一個)?(銷售)?機會/.test(text)) intents.add("CREATE_OPPORTUNITY");
  if (corrections.length && !intents.size) intents.add("UPDATE_CUSTOMER");
  if (!intents.size && hasPositive(text, /見面|聊|討論|打給|電話/)) intents.add("LOG_CONTACT");
  // 「沒有成交，還在考慮」→ 只是一筆聯繫狀況，絕不記成交
  if (!intents.size && names.length && /(沒有|沒|尚未|還沒)\s*(成交|簽約|簽)|還在考慮|考慮看看|再想想|不考慮/.test(text)) intents.add("LOG_CONTACT");
  if (!intents.size) intents.add("UNKNOWN");
  r.intents = [...intents];
  return r;
}
