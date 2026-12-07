// 進貨：搜尋產品／廠商／位置，用 + / − 填今天要進的數量，確認後加庫存。
import { useMemo, useState } from "react";
import { Search, Wand2, X } from "lucide-react";
import { isLow, matchProduct, money, orderWarnings, qtyText, round2, suggestQty } from "../lib/logic";
import { receive, undoBatch, useData } from "../lib/store";
import { Empty, Modal, Stepper, errToast, numOrNull, toast } from "../ui";

type Filter = "all" | "low" | "食材" | "耗材";

export default function Purchase({ q: params }: { q: URLSearchParams }) {
  const d = useData()!;
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>(params.get("low") ? "low" : "all");
  const [qty, setQty] = useState<Record<string, number>>(() => {
    if (!params.get("low")) return {};
    return Object.fromEntries(d.products.filter(isLow).map((p) => [p.id, suggestQty(p)]).filter(([, n]) => (n as number) > 0));
  });
  const [price, setPrice] = useState<Record<string, string>>({});
  const [review, setReview] = useState(false);
  const [saving, setSaving] = useState(false);

  const sup = (id: string) => d.suppliers.find((s) => s.id === id);
  const loc = (id: string) => d.locations.find((s) => s.id === id)?.name;
  const list = useMemo(
    () =>
      d.products
        .filter((p) => (filter === "low" ? isLow(p) : filter === "all" ? true : p.category === filter) && matchProduct(p, q, d))
        .sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || a.name.localeCompare(b.name, "zh-Hant")),
    [d, q, filter],
  );
  const unitPrice = (id: string) => {
    const p = d.products.find((x) => x.id === id)!;
    const v = numOrNull(price[id] ?? "");
    return v == null ? p.price : v;
  };
  const lines = Object.entries(qty)
    .filter(([id, n]) => n > 0 && d.products.some((p) => p.id === id))
    .map(([id, n]) => ({ productId: id, qty: n, price: unitPrice(id) }));
  const total = round2(lines.reduce((s, l) => s + l.qty * l.price, 0));

  const fillSuggested = () => {
    const next = { ...qty };
    let n = 0;
    for (const p of d.products.filter(isLow)) {
      const s = suggestQty(p);
      if (s > 0) {
        next[p.id] = s;
        n++;
      }
    }
    setQty(next);
    toast(n ? `已帶入 ${n} 項建議進貨量` : "沒有需要補貨的低庫存產品");
  };

  const submit = async () => {
    setSaving(true);
    try {
      const batch = await receive(lines);
      setQty({});
      setPrice({});
      setReview(false);
      toast(`已進貨 ${lines.length} 項，共 ${money(total)}`, { action: { label: "復原", run: () => undoBatch(batch).then(() => toast("已復原這次進貨"), errToast) } });
    } catch (e) {
      errToast(e);
    } finally {
      setSaving(false);
    }
  };

  // 依供應商分組檢查最低配送金額
  const groups = useMemo(() => {
    const m = new Map<string, typeof lines>();
    for (const l of lines) {
      const sid = d.products.find((p) => p.id === l.productId)!.supplierId;
      m.set(sid, [...(m.get(sid) ?? []), l]);
    }
    return [...m.entries()];
  }, [lines, d]);

  return (
    <div className="page has-bar">
      <h1>進貨</h1>
      <div className="search">
        <Search size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋產品、廠商或位置" aria-label="搜尋產品、廠商或位置" type="search" />
        {q && (
          <button className="icon-btn" onClick={() => setQ("")} aria-label="清除搜尋">
            <X size={16} />
          </button>
        )}
      </div>
      <div className="chips">
        {(["all", "low", "食材", "耗材"] as Filter[]).map((f) => (
          <button key={f} className={`chip ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)}>
            {f === "all" ? "全部" : f === "low" ? `低庫存 ${d.products.filter(isLow).length}` : f}
          </button>
        ))}
        <button className="chip chip-act" onClick={fillSuggested}>
          <Wand2 size={14} /> 帶入建議量
        </button>
      </div>
      {!d.products.length ? (
        <Empty>
          還沒有產品，請先到 <a href="#/products">產品</a> 新增。
        </Empty>
      ) : !list.length ? (
        <Empty>找不到符合的產品</Empty>
      ) : (
        <ul className="items">
          {list.map((p) => {
            const n = qty[p.id] ?? 0;
            const s = sup(p.supplierId);
            const warns = orderWarnings(p, n);
            const sug = suggestQty(p);
            return (
              <li key={p.id} className={`item ${n > 0 ? "picked" : ""}`}>
                <div className="item-main">
                  <div className="item-name">
                    {p.name}
                    {isLow(p) && <span className="tag tag-warn">低庫存</span>}
                  </div>
                  <div className="item-sub">
                    {[s?.name, loc(p.locationId)].filter(Boolean).join("・") || "未指定廠商"}
                  </div>
                  <div className="item-nums">
                    <span>
                      庫存 <b className={isLow(p) ? "low-txt" : ""}>{qtyText(p.stock)}</b> {p.unit}
                    </span>
                    <span>進價 {money(p.price)}</span>
                    {sug > 0 && !n && (
                      <button className="link small" onClick={() => setQty({ ...qty, [p.id]: sug })}>
                        建議 {qtyText(sug)}
                      </button>
                    )}
                  </div>
                  {n > 0 && (
                    <label className="price-edit">
                      本次單價
                      <input inputMode="decimal" value={price[p.id] ?? String(p.price)} onChange={(e) => setPrice({ ...price, [p.id]: e.target.value })} aria-label={`${p.name} 本次單價`} />
                      {unitPrice(p.id) !== p.price && <span className={unitPrice(p.id) > p.price ? "up-txt" : "down-txt"}>{unitPrice(p.id) > p.price ? "調漲" : "調降"}</span>}
                    </label>
                  )}
                  {warns.map((w) => (
                    <div key={w} className="warn small">
                      {w}
                    </div>
                  ))}
                </div>
                <Stepper label={p.name} value={n} step={p.packSize && p.packSize > 0 ? p.packSize : 1} onChange={(v) => setQty({ ...qty, [p.id]: v })} />
              </li>
            );
          })}
        </ul>
      )}
      {lines.length > 0 && (
        <div className="bar">
          <div>
            <b>{lines.length}</b> 項・{money(total)}
            <button className="link small" onClick={() => setQty({})}>
              清空
            </button>
          </div>
          <button className="btn btn-primary" onClick={() => setReview(true)}>
            確認進貨
          </button>
        </div>
      )}
      {review && (
        <Modal
          title="確認今天的進貨"
          onClose={() => setReview(false)}
          footer={
            <>
              <button className="btn" onClick={() => setReview(false)}>
                返回修改
              </button>
              <button className="btn btn-primary" onClick={submit} disabled={saving}>
                確認入庫
              </button>
            </>
          }
        >
          {groups.map(([sid, ls]) => {
            const s = sup(sid);
            const sub = round2(ls.reduce((a, l) => a + l.qty * l.price, 0));
            return (
              <div key={sid} className="review-group">
                <div className="review-head">
                  <b>{s?.name ?? "未指定廠商"}</b>
                  <span>{money(sub)}</span>
                </div>
                {s?.minOrder != null && sub < s.minOrder && <div className="warn small">未達最低配送金額 {money(s.minOrder)}（差 {money(s.minOrder - sub)}）</div>}
                {s?.deliveryTime && <div className="muted small">送貨時間：{s.deliveryTime}</div>}
                <ul className="rows">
                  {ls.map((l) => {
                    const p = d.products.find((x) => x.id === l.productId)!;
                    return (
                      <li key={l.productId}>
                        <span className="grow">{p.name}</span>
                        <span>
                          {qtyText(l.qty)} {p.unit} × {money(l.price)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          <div className="review-total">
            合計 <b>{money(total)}</b>
          </div>
        </Modal>
      )}
    </div>
  );
}
