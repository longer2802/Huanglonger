// 語音（或鍵盤聽寫）文字 → 菜單品項。只用本地規則，不呼叫任何 AI。
// 核心：「品項名稱 + 價格」= 一筆。價格優先取「尾端的數字」或「數字 + 元／塊／塊錢」。
// 品名開頭的數字（三杯雞、四季春、八寶冰、五穀飯）不會被當成價格。

export interface SpokenItem {
  name: string;
  /** null = 沒聽到價格 */
  price: number | null;
  /** 待確認原因；空陣列代表沒問題 */
  issues: string[];
}

const CN_DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const CN_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
const CN_NUM_CHARS = "零〇一二兩三四五六七八九十百千";

/** 中文數字轉阿拉伯數字：一百一十、一百一（=110）、九十五、十五、兩百、一一零（逐字唸） */
export function chineseToNumber(s: string): number | null {
  if (!s) return null;
  if (!/[十百千]/.test(s)) {
    // 逐字唸：「一一零」「九五」
    let out = "";
    for (const ch of s) {
      if (!(ch in CN_DIGIT)) return null;
      out += String(CN_DIGIT[ch]);
    }
    return Number(out);
  }
  let total = 0;
  let digit: number | null = null;
  let lastUnit = 0;
  let zero = false;
  for (const ch of s) {
    if (ch in CN_DIGIT) {
      digit = CN_DIGIT[ch];
      if (digit === 0) zero = true;
    } else if (ch in CN_UNIT) {
      const unit = CN_UNIT[ch];
      total += (digit ?? 1) * unit;
      digit = null;
      lastUnit = unit;
    } else return null;
  }
  // 口語省略：「一百一」= 110、「一千二」= 1200、「兩百五」= 250
  if (digit !== null) total += lastUnit >= 100 && digit !== 0 && !zero ? digit * (lastUnit / 10) : digit;
  return total;
}

function toHalf(s: string): string {
  return s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/　/g, " ");
}

// 句子之間常見的連接詞，當作分隔
const JOINERS = /(然後|還有|再來|接著|另外|以及|再一個|下一個|下一項)/g;
// 品名前後的贅字
const LEAD_FILLER = /^(那個|一個|一份|我要|就是|加上|那|要|點|有|是|的|和|跟|與|及)+/;
const TRAIL_FILLER = /(的|是|價格|價錢|售價|賣|要|共|一共|總共|大概)+$/;

const UNIT = "(?:塊錢|塊|元|圓|塊錢整|元整)";
// 價格：阿拉伯數字或中文數字，可接單位
const PRICE_RE = new RegExp(`(\\d{1,5}|[${CN_NUM_CHARS}]{1,8})\\s*(${UNIT})?`, "g");

function cleanName(s: string): string {
  return s
    .replace(/\s+/g, "")
    .replace(LEAD_FILLER, "")
    .replace(TRAIL_FILLER, "")
    .replace(/^[,，、。.;；!！?？]+|[,，、。.;；!！?？]+$/g, "")
    .trim();
}

interface Hit {
  start: number;
  end: number;
  value: number;
  unit: boolean;
  arabic: boolean;
  raw: string;
}

/** 在一段沒有標點的文字裡找出所有可能是價格的位置 */
function priceHits(seg: string): Hit[] {
  const hits: Hit[] = [];
  let m: RegExpExecArray | null;
  PRICE_RE.lastIndex = 0;
  while ((m = PRICE_RE.exec(seg))) {
    const raw = m[1];
    const arabic = /^\d+$/.test(raw);
    const value = arabic ? Number(raw) : chineseToNumber(raw);
    if (value === null) continue;
    hits.push({ start: m.index, end: m.index + m[0].length, value, unit: Boolean(m[2]), arabic, raw });
  }
  return hits;
}

/** 判斷一個數字是不是價格（而不是品名的一部分，例如三杯雞、四季春、八寶冰） */
function isPrice(seg: string, h: Hit, prevEnd: number): boolean {
  const before = cleanName(seg.slice(prevEnd, h.start));
  const after = seg.slice(h.end);
  const atEnd = after.trim() === "";
  // 前面沒有品名 → 這個數字是下一個品名的開頭（三杯雞飯、五穀飯）
  if (!before) return h.unit && atEnd ? true : false;
  if (h.unit) return true;
  if (atEnd) return true;
  // 句中、沒單位：阿拉伯數字視為價格（「雞腿飯110排骨飯95」）
  if (h.arabic) return true;
  // 句中的中文數字：有「十／百／千」、數值 ≥ 10，而且後面接著另一個品名，才當價格
  // （「雞腿飯一百一十排骨飯九十五」）；「大杯紅茶三十」在句尾，已在上面處理
  const nextName = cleanName(after.replace(new RegExp(`^[${CN_NUM_CHARS}]+`), ""));
  return /[十百千]/.test(h.raw) && h.value >= 10 && /^[㐀-鿿]{2,}/.test(nextName);
}

/** 把一段（已用標點切開的）文字拆成品項 */
function parseSegment(seg: string): SpokenItem[] {
  const out: SpokenItem[] = [];
  const hits = priceHits(seg);
  let cursor = 0;
  for (const h of hits) {
    if (h.start < cursor) continue;
    if (!isPrice(seg, h, cursor)) continue;
    const name = cleanName(seg.slice(cursor, h.start));
    const issues: string[] = [];
    if (!name) issues.push("沒有聽到品名");
    if (h.value <= 0) issues.push("價格是 0，請確認");
    else if (h.value > 2000) issues.push("價格偏高，請確認");
    if (!h.unit && !h.arabic && h.value < 10) issues.push("價格很低，請確認");
    out.push({ name, price: h.value, issues });
    cursor = h.end;
  }
  const rest = cleanName(seg.slice(cursor));
  if (rest && /[㐀-鿿A-Za-z]/.test(rest)) out.push({ name: rest, price: null, issues: ["沒有聽到價格"] });
  return out;
}

/** 解析一句或多句語音文字（只處理「已完成」的辨識結果，避免即時文字重複新增） */
export function parseSpokenMenu(text: string): SpokenItem[] {
  const normalized = toHalf(text)
    .replace(/(\d),(\d{3})/g, "$1$2")
    .replace(JOINERS, "，");
  const segments = normalized.split(/[,，、。;；\n!！?？]+|\s{2,}|\.(?!\d)/);
  const items: SpokenItem[] = [];
  for (const seg of segments) {
    const s = seg.trim();
    if (!s) continue;
    // 只有空白分開的「名稱 價格 名稱 價格」也能處理：先把空白拿掉再解析
    items.push(...parseSegment(s.replace(/\s+/g, "")));
  }
  return items;
}

export interface DraftItem extends SpokenItem {
  id: string;
}

/** 重複提醒：同名同價 → 重複；同名不同價 → 提醒（不覆蓋） */
export function duplicateNotes(items: DraftItem[]): Map<string, string> {
  const notes = new Map<string, string>();
  const byName = new Map<string, DraftItem[]>();
  for (const it of items) {
    const key = it.name.trim();
    if (!key) continue;
    byName.set(key, [...(byName.get(key) ?? []), it]);
  }
  for (const list of byName.values()) {
    if (list.length < 2) continue;
    const prices = new Set(list.map((i) => i.price));
    for (const it of list) notes.set(it.id, prices.size === 1 ? "重複的品項" : "同名但價格不同（例如不同杯型），請確認");
  }
  return notes;
}
