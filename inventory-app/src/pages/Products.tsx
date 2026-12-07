// 產品管理：食材／耗材、庫存、進貨單價、供應商、位置、警告量與叫貨設定。
import { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { isLow, matchProduct, money, qtyText, suggestQty } from "../lib/logic";
import { blankProduct, deleteProduct, saveProduct, useData } from "../lib/store";
import { CATEGORIES, type Category, type Product } from "../lib/types";
import { Empty, Field, Modal, ask, errToast, numOrNull, toast } from "../ui";

export default function Products({ q: params }: { q: URLSearchParams }) {
  const d = useData()!;
  const [cat, setCat] = useState<Category | "all">("all");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Product | null>(params.get("new") ? blankProduct() : null);
  const list = useMemo(
    () => d.products.filter((p) => (cat === "all" || p.category === cat) && matchProduct(p, q, d)).sort((a, b) => a.name.localeCompare(b.name, "zh-Hant")),
    [d, cat, q],
  );
  const sup = (id: string) => d.suppliers.find((s) => s.id === id)?.name;
  const loc = (id: string) => d.locations.find((s) => s.id === id)?.name;
  return (
    <div className="page">
      <div className="page-head">
        <h1>產品</h1>
        <button className="btn btn-primary" onClick={() => setEdit(blankProduct())}>
          <Plus size={18} /> 新增產品
        </button>
      </div>
      <div className="chips">
        {(["all", ...CATEGORIES] as const).map((c) => (
          <button key={c} className={`chip ${cat === c ? "on" : ""}`} onClick={() => setCat(c)}>
            {c === "all" ? `全部 ${d.products.length}` : `${c} ${d.products.filter((p) => p.category === c).length}`}
          </button>
        ))}
      </div>
      <div className="search">
        <Search size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋產品、廠商或位置" aria-label="搜尋產品" type="search" />
        {q && (
          <button className="icon-btn" onClick={() => setQ("")} aria-label="清除搜尋">
            <X size={16} />
          </button>
        )}
      </div>
      {!list.length ? (
        <Empty>{d.products.length ? "找不到符合的產品" : "還沒有產品，按右上角「新增產品」開始。"}</Empty>
      ) : (
        <ul className="items">
          {list.map((p) => (
            <li key={p.id} className="item tap" onClick={() => setEdit(p)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setEdit(p)}>
              <div className="item-main">
                <div className="item-name">
                  {p.name} <span className="tag">{p.category}</span>
                  {isLow(p) && <span className="tag tag-warn">低庫存</span>}
                </div>
                <div className="item-sub">{[sup(p.supplierId), loc(p.locationId)].filter(Boolean).join("・") || "未指定廠商與位置"}</div>
              </div>
              <div className="item-right">
                <b className={isLow(p) ? "low-txt" : ""}>
                  {qtyText(p.stock)} {p.unit}
                </b>
                <small className="muted">{money(p.price)}</small>
              </div>
            </li>
          ))}
        </ul>
      )}
      {edit && <ProductForm initial={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function ProductForm({ initial, onClose }: { initial: Product; onClose: () => void }) {
  const d = useData()!;
  const [p, setP] = useState(initial);
  const [num, setNum] = useState<Record<string, string>>(() =>
    Object.fromEntries((["stock", "price", "minStock", "parLevel", "packSize", "moq"] as const).map((k) => [k, initial[k] == null || (initial.id === "" && (k === "stock" || k === "price") && initial[k] === 0) ? "" : String(initial[k])])),
  );
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<Product>) => setP({ ...p, ...patch });
  const isNew = !initial.id;
  const nf = (k: keyof typeof num, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <input inputMode="decimal" value={num[k]} onChange={(e) => setNum({ ...num, [k]: e.target.value })} aria-label={label} />
    </Field>
  );
  const save = async () => {
    const vals: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(num)) {
      const n = numOrNull(v);
      if (v.trim() && n == null) return errToast(`「${v}」不是數字`);
      if (n != null && n < 0) return errToast("數字不能是負數");
      vals[k] = n;
    }
    const next: Product = { ...p, stock: vals.stock ?? 0, price: vals.price ?? 0, minStock: vals.minStock, parLevel: vals.parLevel, packSize: vals.packSize, moq: vals.moq };
    if (!isNew && next.stock !== initial.stock) {
      const ok = await ask({ title: "修改目前庫存", message: `庫存會從 ${qtyText(initial.stock)} 改成 ${qtyText(next.stock)}，並記錄一筆盤點調整（不計入進貨或銷貨）。`, ok: "確認修改" });
      if (!ok) return;
    }
    setSaving(true);
    try {
      await saveProduct(next);
      toast(isNew ? `已新增「${next.name.trim()}」` : "已儲存");
      onClose();
    } catch (e) {
      errToast(e);
    } finally {
      setSaving(false);
    }
  };
  const del = async () => {
    if (!(await ask({ title: `刪除「${initial.name}」`, message: "產品會被刪除；過去的進銷紀錄仍保留在分析表中。", ok: "刪除", danger: true }))) return;
    await deleteProduct(initial.id).then(() => (toast("已刪除"), onClose()), errToast);
  };
  const preview = { ...p, stock: numOrNull(num.stock) ?? 0, minStock: numOrNull(num.minStock), parLevel: numOrNull(num.parLevel), packSize: numOrNull(num.packSize), moq: numOrNull(num.moq) };
  return (
    <Modal
      title={isNew ? "新增產品" : "編輯產品"}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button className="btn btn-ghost-danger" onClick={del}>
              刪除
            </button>
          )}
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-primary" onClick={save} disabled={saving || !p.name.trim()}>
            儲存
          </button>
        </>
      }
    >
      <div className="seg" role="radiogroup" aria-label="分類">
        {CATEGORIES.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={p.category === c} className={p.category === c ? "on" : ""} onClick={() => set({ category: c })}>
            {c}
          </button>
        ))}
      </div>
      <div className="grid2">
        <Field label="產品名稱 *">
          <input value={p.name} onChange={(e) => set({ name: e.target.value })} aria-label="產品名稱" autoFocus={isNew} />
        </Field>
        <Field label="單位">
          <input value={p.unit} onChange={(e) => set({ unit: e.target.value })} placeholder="包、箱、公斤…" aria-label="單位" />
        </Field>
        {nf("stock", "目前庫存", isNew ? undefined : "修改會記錄為盤點調整")}
        {nf("price", "進貨單價（元）", isNew ? undefined : "修改會記錄價格變動")}
        <Field label="供應商">
          <select value={p.supplierId} onChange={(e) => set({ supplierId: e.target.value })} aria-label="供應商">
            <option value="">未指定</option>
            {d.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="庫存位置">
          <select value={p.locationId} onChange={(e) => set({ locationId: e.target.value })} aria-label="庫存位置">
            <option value="">未指定</option>
            {d.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {(!d.suppliers.length || !d.locations.length) && (
        <p className="muted small">
          {!d.suppliers.length && (
            <>
              還沒有供應商，可到 <a href="#/suppliers">供應商</a> 新增。
            </>
          )}
          {!d.locations.length && (
            <>
              還沒有庫存位置，可到 <a href="#/locations">庫存位置</a> 新增。
            </>
          )}
        </p>
      )}
      <h3 className="sub-h">數值設定</h3>
      <div className="grid2">
        {nf("minStock", "最低警告量", "庫存 ≤ 這個數字就提醒")}
        {nf("parLevel", "建議補到量", "叫貨時補到這個數字")}
        {nf("packSize", "叫貨包裝量", "一次叫貨的倍數，進貨 +/− 也照這個數")}
        {nf("moq", "最低起訂量")}
      </div>
      {suggestQty(preview) > 0 && (
        <p className="hint-box">
          目前建議叫貨：{qtyText(suggestQty(preview))} {p.unit}
        </p>
      )}
      <Field label="備註">
        <textarea value={p.note} onChange={(e) => set({ note: e.target.value })} rows={2} aria-label="備註" />
      </Field>
    </Modal>
  );
}
