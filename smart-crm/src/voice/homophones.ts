// 姓名同音字：語音辨識常把「陳／程」「偉／瑋」「婷／庭」弄錯，這裡列出同音字讓使用者點選。
// 純離線查表（homophone-data.ts），不使用任何付費服務；只列候選，不替使用者決定。
import { NAME_TABLE, SURNAME_TABLE } from "./homophone-data";

interface Table {
  byPy: Map<string, string[]>;
  pyOf: Map<string, string[]>;
}

function load(src: string): Table {
  const byPy = new Map<string, string[]>();
  const pyOf = new Map<string, string[]>();
  for (const part of src.split(" ")) {
    const m = part.match(/^([a-zü]+[0-5])(.+)$/u);
    if (!m) continue;
    const chars = [...m[2]];
    byPy.set(m[1], chars);
    for (const c of chars) pyOf.set(c, [...(pyOf.get(c) ?? []), m[1]]);
  }
  return { byPy, pyOf };
}

const SUR = load(SURNAME_TABLE);
const NAM = load(NAME_TABLE);

/** 複姓（整組當作姓） */
export const COMPOUND_SURNAMES = ["歐陽", "司馬", "諸葛", "上官", "司徒", "張簡", "范姜", "端木", "皇甫", "公孫"];

const base = (p: string) => p.replace(/[0-5]$/, "");
/** 台灣口音常混淆：ㄓㄗ、ㄔㄘ、ㄕㄙ、ㄣㄥ、ㄋㄌ */
const fuzzy = (b: string) =>
  b
    .replace(/^zh/, "z")
    .replace(/^ch/, "c")
    .replace(/^sh/, "s")
    .replace(/eng$/, "en")
    .replace(/ing$/, "in")
    .replace(/^n(?!g)/, "l");

export function readingsOf(ch: string): string[] {
  return SUR.pyOf.get(ch) ?? NAM.pyOf.get(ch) ?? [];
}

/**
 * 列出同音字（不含自己）：先列同音同調，再列同音不同調，最後列台灣口音容易混淆的近音字。
 * pos = "surname" 用姓氏表，"given" 用名字常用字表。
 */
export function homophones(ch: string, pos: "surname" | "given", limit = 12): string[] {
  const t = pos === "surname" ? SUR : NAM;
  const pys = t.pyOf.get(ch) ?? (pos === "surname" ? NAM : SUR).pyOf.get(ch) ?? [];
  if (!pys.length) return [];
  const out: string[] = [];
  const add = (cs: string[]) => {
    for (const c of cs) if (c !== ch && !out.includes(c)) out.push(c);
  };
  for (const p of pys) add(t.byPy.get(p) ?? []);
  const bases = new Set(pys.map(base));
  for (const [p, cs] of t.byPy) if (bases.has(base(p))) add(cs);
  const fz = new Set([...bases].map(fuzzy));
  for (const [p, cs] of t.byPy) if (!bases.has(base(p)) && fz.has(fuzzy(base(p)))) add(cs);
  return out.slice(0, limit);
}

/** 兩個字是否同音或近音（用於「美麗的美」這種說法找出要換哪一個字） */
export function soundsAlike(a: string, b: string): boolean {
  if (a === b) return true;
  const pa = readingsOf(a).map(base);
  const pb = readingsOf(b).map(base);
  return pa.some((x) => pb.some((y) => x === y || fuzzy(x) === fuzzy(y)));
}

export function surnameLength(name: string): number {
  if (/^[A-Za-z]/.test(name)) return 0;
  return COMPOUND_SURNAMES.some((s) => name.startsWith(s)) && name.length >= 3 ? 2 : 1;
}

/** 拆字說法：「耳東陳」「弓長張」… */
const SPELL: Record<string, string> = {
  耳東陳: "陳", 禾呈程: "程", 弓長張: "張", 立早章: "章", 木子李: "李", 口天吳: "吳", 古月胡: "胡", 雙口呂: "呂", 草頭黃: "黃",
  三橫王: "王", 三劃王: "王", 言午許: "許", 人可何: "何", 雙木林: "林", 言身寸謝: "謝", 雙人徐: "徐", 草頭蕭: "蕭", 關耳鄭: "鄭",
  三點水汪: "汪", 三點水江: "江", 文武斌: "斌", 草字頭的黃: "黃", 走之的連: "連", 金字旁的鍾: "鍾", 金字旁的鐘: "鐘",
};

const POS: Record<string, number> = { 一: 0, "1": 0, 二: 1, "2": 1, 三: 2, "3": 2, 四: 3, "4": 3 };

/**
 * 依口語提示修正姓名，例如：
 * 「是陳不是程」「程改成陳」「耳東陳」「美麗的美」「第二個字是美麗的美」「姓是林」。
 * 回傳修正後的姓名；聽不出要改哪裡回傳 null。
 */
export function applyNameHint(name: string, raw: string): string | null {
  const t = raw.replace(/[，。！？、\s「」『』"']/g, "");
  const chars = [...name];
  const replaceAt = (i: number, c: string) => {
    if (i < 0 || i >= chars.length || !c) return null;
    const next = [...chars];
    next[i] = c;
    return next.join("");
  };
  // 指定位置：第二個字是（美麗的）美
  const pos = t.match(/第([一二三四1234])個字(?:是|改成|改為|應該是|要)?(?:.{0,6}的)?(.)$/u);
  if (pos) return replaceAt(POS[pos[1]], pos[2]);
  // 姓是林／姓氏是林
  const sur = t.match(/^姓(?:氏)?(?:是|改成|應該是)?(.{1,2})$/u);
  if (sur) {
    const sl = surnameLength(name) || 1;
    return sur[1] + chars.slice(sl).join("");
  }
  // 拆字
  for (const [k, v] of Object.entries(SPELL)) if (t.includes(k)) return chars.includes(v) ? name : replaceAt(chars.findIndex((c) => soundsAlike(c, v)), v);
  // 是X不是Y／不是Y是X／Y改成X
  let to: string | undefined;
  let from: string | undefined;
  const m1 = t.match(/^(?:是)?(.)(?:才對)?[，,]?不是(.)$/u);
  const m2 = t.match(/^不是(.)(?:而)?是(.)$/u);
  const m3 = t.match(/^(.)(?:改成|改為|換成)(.)$/u);
  if (m1) [to, from] = [m1[1], m1[2]];
  else if (m2) [from, to] = [m2[1], m2[2]];
  else if (m3) [from, to] = [m3[1], m3[2]];
  if (to && from) {
    const i = chars.indexOf(from);
    return i >= 0 ? replaceAt(i, to) : replaceAt(chars.findIndex((c) => soundsAlike(c, to!)), to);
  }
  // 美麗的美、偉大的偉
  const de = t.match(/^(?:是)?(.{1,6})的(.)(?:才對)?$/u);
  if (de && de[1].includes(de[2])) {
    const c = de[2];
    if (chars.includes(c)) return name;
    const cands = chars.map((x, i) => ({ x, i })).filter(({ x }) => soundsAlike(x, c));
    if (cands.length) return replaceAt(cands[cands.length > 1 ? cands.findIndex((v) => v.i > 0) : 0].i, c);
    return null;
  }
  return null;
}
