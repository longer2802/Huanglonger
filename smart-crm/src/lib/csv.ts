// CSV 匯入／匯出。匯出時防範 CSV 公式注入（=、+、-、@ 開頭的值加上 '），
// 匯入時做欄位對應、格式驗證與重複檢查，絕不覆蓋既有客戶。
import { isDateStr } from "./dates";
import type { Customer, Grade, Tag } from "./types";
import { validateCustomer } from "./validate";

const DANGEROUS = /^[=+\-@\t\r]/;

export function safeCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (DANGEROUS.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function toCsv(rows: unknown[][]): string {
  // 加 BOM 讓 Excel 正確辨識 UTF-8 中文
  return "﻿" + rows.map((r) => r.map(safeCell).join(",")).join("\r\n");
}

export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export function download(name: string, content: string | Blob, type = "text/csv;charset=utf-8") {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------------- 客戶匯入 ----------------

export const IMPORT_FIELDS = [
  { key: "name", label: "姓名", required: true, aliases: ["姓名", "名字", "name", "客戶姓名"] },
  { key: "phone", label: "電話", aliases: ["電話", "手機", "phone", "mobile"] },
  { key: "email", label: "Email", aliases: ["email", "e-mail", "電子郵件", "信箱"] },
  { key: "line", label: "LINE", aliases: ["line", "line id"] },
  { key: "birthday", label: "生日", aliases: ["生日", "birthday", "出生日期"] },
  { key: "gender", label: "性別", aliases: ["性別", "gender"] },
  { key: "grade", label: "等級", aliases: ["等級", "grade", "客戶等級"] },
  { key: "city", label: "縣市", aliases: ["縣市", "城市", "地區", "city"] },
  { key: "occupation", label: "職業", aliases: ["職業", "occupation"] },
  { key: "company", label: "公司", aliases: ["公司", "company"] },
  { key: "source", label: "來源", aliases: ["來源", "客戶來源", "source"] },
  { key: "segments", label: "族群標籤", aliases: ["族群", "族群標籤", "客群"] },
  { key: "needs", label: "需求標籤", aliases: ["需求", "需求標籤"] },
  { key: "note", label: "備註", aliases: ["備註", "note", "notes"] },
] as const;

export type ImportKey = (typeof IMPORT_FIELDS)[number]["key"];
export type Mapping = Partial<Record<ImportKey, number>>;

export function guessMapping(header: string[]): Mapping {
  const m: Mapping = {};
  header.forEach((h, i) => {
    const n = h.trim().toLowerCase();
    for (const f of IMPORT_FIELDS) if (m[f.key] == null && (f.aliases as readonly string[]).some((a) => a.toLowerCase() === n)) m[f.key] = i;
  });
  return m;
}

export const normPhone = (p?: string) => (p ?? "").replace(/[^\d]/g, "").replace(/^886/, "0");
export const normEmail = (e?: string) => (e ?? "").trim().toLowerCase();

/** 把 1990/1/5、1990-1-5、19900105 轉成 1990-01-05 */
export function normDate(s: string): string {
  const t = s.trim();
  if (!t) return "";
  let m = t.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/);
  if (!m) m = t.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) return t;
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}

export interface ImportRow {
  line: number;
  data: Partial<Customer> & { name: string };
  segmentNames: string[];
  needNames: string[];
  errors: string[];
  duplicate?: string;
}

export function dupKey(c: Pick<Customer, "name" | "phone" | "email" | "birthday">): string[] {
  const k: string[] = [];
  const p = normPhone(c.phone);
  if (p.length >= 6) k.push("p:" + p);
  const e = normEmail(c.email);
  if (e) k.push("e:" + e);
  if (c.name && c.birthday) k.push("nb:" + c.name.trim() + "|" + c.birthday);
  return k;
}

export function buildImportPreview(rows: string[][], mapping: Mapping, existing: Customer[]): ImportRow[] {
  const known = new Map<string, string>();
  for (const c of existing) if (!c.deletedAt) for (const k of dupKey(c)) known.set(k, `既有客戶 ${c.name}（${c.code}）`);
  const out: ImportRow[] = [];
  rows.slice(1).forEach((r, i) => {
    const v = (k: ImportKey) => (mapping[k] != null ? (r[mapping[k]!] ?? "").trim() : "");
    const gradeRaw = v("grade").toUpperCase();
    const errors: string[] = [];
    let grade: Grade = "C";
    if (gradeRaw) {
      if (["A", "B", "C", "D"].includes(gradeRaw[0])) grade = gradeRaw[0] as Grade;
      else errors.push(`等級「${gradeRaw}」不正確（只能是 A/B/C/D）`);
    }
    const birthday = normDate(v("birthday"));
    if (birthday && !isDateStr(birthday)) errors.push(`生日「${v("birthday")}」無法辨識`);
    const g = v("gender");
    const data = {
      name: v("name"),
      phone: v("phone"),
      email: v("email"),
      line: v("line"),
      birthday: isDateStr(birthday) ? birthday : "",
      gender: (["男", "女", "其他"].includes(g) ? g : "") as Customer["gender"],
      grade,
      city: v("city"),
      occupation: v("occupation"),
      company: v("company"),
      source: v("source"),
      note: v("note"),
    };
    errors.push(...validateCustomer(data));
    const split = (s: string) => s.split(/[、,，;；|]/).map((x) => x.trim()).filter(Boolean);
    const row: ImportRow = { line: i + 2, data, segmentNames: split(v("segments")), needNames: split(v("needs")), errors };
    for (const k of dupKey(data)) {
      if (known.has(k)) {
        row.duplicate = known.get(k);
        break;
      }
    }
    if (!row.errors.length && !row.duplicate) for (const k of dupKey(data)) known.set(k, `檔案第 ${row.line} 列`);
    out.push(row);
  });
  return out;
}

export function tagIdsByName(names: string[], tags: Tag[], group: Tag["group"]): { ids: string[]; unknown: string[] } {
  const ids: string[] = [];
  const unknown: string[] = [];
  for (const n of names) {
    const t = tags.find((x) => x.group === group && x.name === n && x.active);
    if (t) ids.push(t.id);
    else unknown.push(n);
  }
  return { ids, unknown };
}
