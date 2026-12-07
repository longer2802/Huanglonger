// 銷貨：選庫存位置（工作台、冰箱區…），點貨填今天的使用量，確認後扣庫存。
import { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { isLow, matchProduct, money, qtyText, round2 } from "../lib/logic";
import { consume, saveLocation, undoBatch, useData } from "../lib/store";
import { Empty, Modal, errToast, toast, Stepper } from "../ui";

const ALL = "__all";
const NONE = "__none";

export default function Sales() {
  const d = useData()!;
  const [loc, setLoc] = useState<string>(() => {
    try {
      return localStorage.getItem("inv-sales-loc") || ALL;
    } catch {
      return ALL;
    }
  });
  const [q, setQ] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [adding, setAdding] = useState(false);
  const [newLoc, setNewLoc] = useState("");
  const [saving, setSaving] = useState(false);
  const pick = (id: string) => {
    setLoc(id);
    try {
      localStorage.setItem("inv-sales-loc", id);
    } catch {
      /* 無痕模式等情況不能記住位置，不影響使用 */
    }
  };
  const curLoc = loc === ALL || loc === NONE || d.locations.some((l) => l.id === loc) ? loc : ALL;
  const list = useMemo(
    () =>
      d.products
        .filter((p) => (curLoc === ALL ? true : curLoc === NONE ? !p.locationId : p.locationId === curLoc) && matchProduct(p, q, d))
        .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant")),
    [d, curLoc, q],
  );
  const hasNone = d.products.some((p) => !p.locationId);
  const lines = Object.entries(qty)
    .filter(([id, n]) => n > 0 && d.products.some((p) => p.id === id))
    .map(([productId, n]) => ({ productId, qty: n }));
  const cost = round2(lines.reduce((s, l) => s + l.qty * (d.products.find((p) => p.id === l.productId)?.price ?? 0), 0));

  const submit = async () => {
    setSaving(true);
    try {
      const where = curLoc === ALL || curLoc === NONE ? "" : curLoc;
      const batch = await consume(lines, where);
      setQty({});
      const name = d.locations.find((l) => l.id === where)?.name;
      toast(`${name ? name + "：" : ""}已扣 ${lines.length} 項庫存`, { action: { label: "復原", run: () => undoBatch(batch).then(() => toast("已復原這次扣庫存"), errToast) } });
    } catch (e) {
      errToast(e);
    } finally {
      setSaving(false);
    }
  };

  const addLoc = async () => {
    try {
      const l = await saveLocation({ name: newLoc });
      setNewLoc("");
      setAdding(false);
      pick(l.id);
      toast(`已新增「${l.name}」`);
    } catch (e) {
      errToast(e);
    }
  };

  return (
    <div className="page has-bar">
      <h1>銷貨・點貨扣庫存</h1>
      <div className="chips loc-chips" role="tablist" aria-label="庫存位置">
        <button role="tab" aria-selected={curLoc === ALL} className={`chip ${curLoc === ALL ? "on" : ""}`} onClick={() => pick(ALL)}>
          全部
        </button>
        {d.locations.map((l) => (
          <button key={l.id} role="tab" aria-selected={curLoc === l.id} className={`chip ${curLoc === l.id ? "on" : ""}`} onClick={() => pick(l.id)}>
            {l.name}
          </button>
        ))}
        {hasNone && (
          <button role="tab" aria-selected={curLoc === NONE} className={`chip ${curLoc === NONE ? "on" : ""}`} onClick={() => pick(NONE)}>
            未指定位置
          </button>
        )}
        <button className="chip chip-act" onClick={() => setAdding(true)}>
          <Plus size={14} /> 新增區塊
        </button>
      </div>
      <div className="search">
        <Search size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋產品" aria-label="搜尋產品" type="search" />
        {q && (
          <button className="icon-btn" onClick={() => setQ("")} aria-label="清除搜尋">
            <X size={16} />
          </button>
        )}
      </div>
      {!list.length ? (
        <Empty>{d.products.length ? "這個位置沒有產品。可以在產品資料裡設定「庫存位置」。" : <>還沒有產品，請先到 <a href="#/products">產品</a> 新增。</>}</Empty>
      ) : (
        <ul className="items">
          {list.map((p) => {
            const n = qty[p.id] ?? 0;
            const left = round2(p.stock - n);
            return (
              <li key={p.id} className={`item ${n > 0 ? "picked" : ""}`}>
                <div className="item-main">
                  <div className="item-name">
                    {p.name}
                    {isLow(p) && <span className="tag tag-warn">低庫存</span>}
                  </div>
                  <div className="item-nums">
                    <span>
                      庫存 <b className={isLow(p) ? "low-txt" : ""}>{qtyText(p.stock)}</b> {p.unit}
                    </span>
                    {n > 0 && (
                      <span>
                        扣完剩 <b>{qtyText(left)}</b>
                      </span>
                    )}
                    {curLoc === ALL && p.locationId && <span className="muted">{d.locations.find((l) => l.id === p.locationId)?.name}</span>}
                  </div>
                  {p.stock <= 0 && <div className="muted small">庫存是 0，不能再扣；實際有貨請到產品裡盤點修正</div>}
                </div>
                <Stepper label={p.name} value={n} max={p.stock} onChange={(v) => setQty({ ...qty, [p.id]: v })} />
              </li>
            );
          })}
        </ul>
      )}
      {lines.length > 0 && (
        <div className="bar">
          <div>
            <b>{lines.length}</b> 項・成本 {money(cost)}
            <button className="link small" onClick={() => setQty({})}>
              清空
            </button>
          </div>
          <button className="btn btn-primary" onClick={submit} disabled={saving}>
            確認扣庫存
          </button>
        </div>
      )}
      {adding && (
        <Modal
          title="新增庫存區塊"
          onClose={() => setAdding(false)}
          footer={
            <>
              <button className="btn" onClick={() => setAdding(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={addLoc} disabled={!newLoc.trim()}>
                新增
              </button>
            </>
          }
        >
          <label className="field">
            <span>區塊名稱</span>
            <input value={newLoc} onChange={(e) => setNewLoc(e.target.value)} placeholder="例如 工作台、冰箱區、庫房" aria-label="區塊名稱" />
          </label>
        </Modal>
      )}
    </div>
  );
}
