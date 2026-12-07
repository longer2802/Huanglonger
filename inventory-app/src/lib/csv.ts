// Excel 表格（CSV）匯出與匯入。匯出加 BOM 讓 Excel 正確顯示中文；
// 匯入同時接受 UTF-8 與 Excel 另存的 Big5 編碼。
import { newId } from "./dates";
import { round2 } from "./logic";
import { CATEGORIES, type Category, type Data, type Location, type Product, type Supplier } from "./types";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: unknown[][]) => "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";

export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let f = "";
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(f);
      f = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(f);
      rows.push(row);
      row = [];
      f = "";
    } else f += c;
  }
  if (f !== "" || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

/** UTF-8 解不開時改用 Big5（Excel 在繁體中文 Windows 另存 CSV 的預設編碼） */
export function decodeBytes(buf: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("big5").decode(buf);
  }
}

export const PRODUCT_HEADERS = ["產品名稱", "分類", "單位", "目前庫存", "進貨單價", "供應商", "庫存位置", "最低警告量", "建議補到量", "叫貨包裝量", "最低起訂量", "備註"];
export const SUPPLIER_HEADERS = ["供應商名稱", "電話", "統編", "送貨時間", "最低配送金額", "備註"];

const TYPE = { in: "進貨", out: "銷貨", adjust: "盤點調整" } as const;

export function productsCsv(d: Data) {
  const sup = (id: string) => d.suppliers.find((s) => s.id === id)?.name ?? "";
  const loc = (id: string) => d.locations.find((l) => l.id === id)?.name ?? "";
  const list = [...d.products].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name, "zh-Hant"));
  return toCsv([PRODUCT_HEADERS, ...list.map((p) => [p.name, p.category, p.unit, p.stock, p.price, sup(p.supplierId), loc(p.locationId), p.minStock, p.parLevel, p.packSize, p.moq, p.note])]);
}

export function suppliersCsv(d: Data) {
  return toCsv([SUPPLIER_HEADERS, ...d.suppliers.map((s) => [s.name, s.phone, s.taxId, s.deliveryTime, s.minOrder, s.note])]);
}

export function movementsCsv(d: Data) {
  const rows = [...d.movements].sort((a, b) => a.at.localeCompare(b.at)).map((m) => {
    const p = d.products.find((x) => x.id === m.productId);
    return [m.date, TYPE[m.type], p?.name ?? "（已刪除）", p?.category ?? "", m.qty, p?.unit ?? "", m.unitPrice, round2(m.qty * m.unitPrice), d.locations.find((l) => l.id === m.locationId)?.name ?? "", m.note];
  });
  return toCsv([["日期", "類型", "產品", "分類", "數量", "單位", "單價", "金額", "位置", "備註"], ...rows]);
}

// ---------------- 匯入 ----------------

export interface ImportPlan {
  kind: "products" | "suppliers";
  added: number;
  updated: number;
  newSuppliers: Supplier[];
  newLocations: Location[];
  products: { next: Product; prev?: Product }[];
  suppliers: Supplier[];
}

const num = (v: string | undefined, label: string, row: number, opt = true): number | null => {
  const t = (v ?? "").replace(/[,$\s]/g, "");
  if (t === "") {
    if (opt) return null;
    return 0;
  }
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) throw new Error(`第 ${row} 列「${label}」不是有效的數字：${v}`);
  return n;
};

/** 依表頭判斷是產品表或供應商表，產生要寫入的內容（以名稱比對：同名更新、沒有就新增） */
export function planImport(text: string, d: Data, now: string): ImportPlan {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error("表格是空的，至少要有表頭和一列資料");
  const head = rows[0].map((h) => h.trim());
  const col = (name: string) => head.indexOf(name);
  const get = (r: string[], name: string) => {
    const i = col(name);
    return i < 0 ? undefined : (r[i] ?? "").trim();
  };
  const body = rows.slice(1);

  if (col("產品名稱") >= 0) {
    const plan: ImportPlan = { kind: "products", added: 0, updated: 0, newSuppliers: [], newLocations: [], products: [], suppliers: [] };
    const sups = [...d.suppliers];
    const locs = [...d.locations];
    let sort = Math.max(0, ...locs.map((l) => l.sort));
    const seen = new Set<string>();
    body.forEach((r, i) => {
      const row = i + 2;
      const name = get(r, "產品名稱") ?? "";
      if (!name) throw new Error(`第 ${row} 列沒有產品名稱`);
      if (seen.has(name)) throw new Error(`第 ${row} 列「${name}」在表格裡重複了`);
      seen.add(name);
      const prev = d.products.find((p) => p.name === name);
      const catRaw = get(r, "分類");
      const category = (catRaw || prev?.category || "食材") as Category;
      if (!CATEGORIES.includes(category)) throw new Error(`第 ${row} 列分類只能填「食材」或「耗材」：${catRaw}`);
      const supName = get(r, "供應商");
      let supplierId = prev?.supplierId ?? "";
      if (supName !== undefined) {
        supplierId = "";
        if (supName) {
          let s = sups.find((x) => x.name === supName);
          if (!s) {
            s = { id: newId("s"), name: supName, phone: "", taxId: "", deliveryTime: "", minOrder: null, note: "" };
            sups.push(s);
            plan.newSuppliers.push(s);
          }
          supplierId = s.id;
        }
      }
      const locName = get(r, "庫存位置");
      let locationId = prev?.locationId ?? "";
      if (locName !== undefined) {
        locationId = "";
        if (locName) {
          let l = locs.find((x) => x.name === locName);
          if (!l) {
            l = { id: newId("l"), name: locName, sort: ++sort };
            locs.push(l);
            plan.newLocations.push(l);
          }
          locationId = l.id;
        }
      }
      // 欄位不存在時保留原值；存在但空白時，選填數值清空、庫存與單價視為 0（新產品）或保留（舊產品）
      const keep = <K extends keyof Product>(k: K, label: string): Product[K] | null => {
        const v = get(r, label);
        if (v === undefined) return (prev?.[k] ?? null) as Product[K] | null;
        return num(v, label, row) as Product[K] | null;
      };
      const stock = get(r, "目前庫存") ? num(get(r, "目前庫存"), "目前庫存", row)! : (prev?.stock ?? 0);
      const price = get(r, "進貨單價") ? num(get(r, "進貨單價"), "進貨單價", row)! : (prev?.price ?? 0);
      const next: Product = {
        id: prev?.id ?? newId("p"),
        name,
        category,
        unit: get(r, "單位") ?? prev?.unit ?? "",
        stock,
        price,
        supplierId,
        locationId,
        note: get(r, "備註") ?? prev?.note ?? "",
        minStock: keep("minStock", "最低警告量") as number | null,
        parLevel: keep("parLevel", "建議補到量") as number | null,
        packSize: keep("packSize", "叫貨包裝量") as number | null,
        moq: keep("moq", "最低起訂量") as number | null,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      };
      plan.products.push({ next, prev });
      if (prev) plan.updated++;
      else plan.added++;
    });
    return plan;
  }

  if (col("供應商名稱") >= 0) {
    const plan: ImportPlan = { kind: "suppliers", added: 0, updated: 0, newSuppliers: [], newLocations: [], products: [], suppliers: [] };
    const seen = new Set<string>();
    body.forEach((r, i) => {
      const row = i + 2;
      const name = get(r, "供應商名稱") ?? "";
      if (!name) throw new Error(`第 ${row} 列沒有供應商名稱`);
      if (seen.has(name)) throw new Error(`第 ${row} 列「${name}」在表格裡重複了`);
      seen.add(name);
      const prev = d.suppliers.find((s) => s.name === name);
      let taxId = get(r, "統編") ?? prev?.taxId ?? "";
      // Excel 會把開頭的 0 吃掉（01234567 → 1234567），補回 8 位
      if (/^\d{1,7}$/.test(taxId)) taxId = taxId.padStart(8, "0");
      if (taxId && !/^\d{8}$/.test(taxId)) throw new Error(`第 ${row} 列統編應為 8 位數字：${taxId}`);
      const mo = get(r, "最低配送金額");
      plan.suppliers.push({
        id: prev?.id ?? newId("s"),
        name,
        phone: get(r, "電話") ?? prev?.phone ?? "",
        taxId,
        deliveryTime: get(r, "送貨時間") ?? prev?.deliveryTime ?? "",
        minOrder: mo === undefined ? (prev?.minOrder ?? null) : num(mo, "最低配送金額", row),
        note: get(r, "備註") ?? prev?.note ?? "",
      });
      if (prev) plan.updated++;
      else plan.added++;
    });
    return plan;
  }

  throw new Error("看不出是哪種表格：第一列要有「產品名稱」或「供應商名稱」欄位（請用匯出的表格當範本）");
}
