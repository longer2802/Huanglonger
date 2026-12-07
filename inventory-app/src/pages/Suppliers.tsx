// 供應商管理：電話、統編、送貨時間、最低配送金額、備註。
import { useState } from "react";
import { Phone, Plus } from "lucide-react";
import { money } from "../lib/logic";
import { blankSupplier, deleteSupplier, saveSupplier, useData } from "../lib/store";
import type { Supplier } from "../lib/types";
import { Empty, Field, Modal, ask, errToast, numOrNull, toast } from "../ui";

export default function Suppliers() {
  const d = useData()!;
  const [edit, setEdit] = useState<Supplier | null>(null);
  return (
    <div className="page">
      <div className="page-head">
        <h1>供應商</h1>
        <button className="btn btn-primary" onClick={() => setEdit(blankSupplier())}>
          <Plus size={18} /> 新增供應商
        </button>
      </div>
      {!d.suppliers.length ? (
        <Empty>還沒有供應商，按右上角「新增供應商」開始。</Empty>
      ) : (
        <ul className="items">
          {[...d.suppliers]
            .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"))
            .map((s) => (
              <li key={s.id} className="item tap" onClick={() => setEdit(s)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setEdit(s)}>
                <div className="item-main">
                  <div className="item-name">{s.name}</div>
                  <div className="item-sub">
                    {[s.deliveryTime && `送貨 ${s.deliveryTime}`, s.minOrder != null && `低消 ${money(s.minOrder)}`, `${d.products.filter((p) => p.supplierId === s.id).length} 項產品`].filter(Boolean).join("・")}
                  </div>
                </div>
                {s.phone && (
                  <a className="icon-btn call" href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} onClick={(e) => e.stopPropagation()} aria-label={`撥打 ${s.name}`}>
                    <Phone size={18} />
                  </a>
                )}
              </li>
            ))}
        </ul>
      )}
      {edit && <SupplierForm initial={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function SupplierForm({ initial, onClose }: { initial: Supplier; onClose: () => void }) {
  const d = useData()!;
  const [s, setS] = useState(initial);
  const [minOrder, setMinOrder] = useState(initial.minOrder == null ? "" : String(initial.minOrder));
  const set = (patch: Partial<Supplier>) => setS({ ...s, ...patch });
  const isNew = !initial.id;
  const save = async () => {
    const n = numOrNull(minOrder);
    if (minOrder.trim() && n == null) return errToast("最低配送金額要是數字");
    try {
      await saveSupplier({ ...s, minOrder: n });
      toast(isNew ? `已新增「${s.name.trim()}」` : "已儲存");
      onClose();
    } catch (e) {
      errToast(e);
    }
  };
  const del = async () => {
    const used = d.products.filter((p) => p.supplierId === initial.id).length;
    if (!(await ask({ title: `刪除「${initial.name}」`, message: used ? `有 ${used} 項產品使用這個供應商，刪除後這些產品會改成「未指定」。` : "確定要刪除嗎？", ok: "刪除", danger: true }))) return;
    await deleteSupplier(initial.id).then(() => (toast("已刪除"), onClose()), errToast);
  };
  return (
    <Modal
      title={isNew ? "新增供應商" : "編輯供應商"}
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
          <button className="btn btn-primary" onClick={save} disabled={!s.name.trim()}>
            儲存
          </button>
        </>
      }
    >
      <div className="grid2">
        <Field label="供應商名稱 *">
          <input value={s.name} onChange={(e) => set({ name: e.target.value })} aria-label="供應商名稱" autoFocus={isNew} />
        </Field>
        <Field label="電話">
          <input value={s.phone} onChange={(e) => set({ phone: e.target.value })} inputMode="tel" aria-label="電話" />
        </Field>
        <Field label="統編">
          <input value={s.taxId} onChange={(e) => set({ taxId: e.target.value })} inputMode="numeric" maxLength={8} aria-label="統編" />
        </Field>
        <Field label="送貨時間">
          <input value={s.deliveryTime} onChange={(e) => set({ deliveryTime: e.target.value })} placeholder="例如 週一、四 上午" aria-label="送貨時間" />
        </Field>
        <Field label="最低配送金額（元）" hint="進貨確認時會提醒未達金額">
          <input value={minOrder} onChange={(e) => setMinOrder(e.target.value)} inputMode="decimal" aria-label="最低配送金額" />
        </Field>
      </div>
      <Field label="備註">
        <textarea value={s.note} onChange={(e) => set({ note: e.target.value })} rows={2} aria-label="備註" />
      </Field>
    </Modal>
  );
}
