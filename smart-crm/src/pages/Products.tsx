import { useState } from "react";
import { GitCompare, Plus } from "lucide-react";
import { Empty, ErrorBox, Loading, PageHeader, Photo, SearchBox, money, toast } from "../components/ui";
import { go, useLive } from "../lib/hooks";
import { list } from "../lib/db";
import { getSettings } from "../lib/store";

const PERIOD = { once: "", month: "／月", year: "／年" } as const;

export default function Products() {
  const { data, error } = useLive(async () => ({ products: await list("products"), settings: await getSettings() }));
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [status, setStatus] = useState<"active" | "inactive" | "">("active");
  const [pick, setPick] = useState<string[] | null>(null);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const rows = data.products.filter(
    (p) => (!cat || p.category === cat) && (!status || p.status === status) && (!q || [p.name, p.brand, p.code, p.intro, p.features].some((x) => x?.includes(q))),
  );
  const toggle = (id: string) => {
    if (!pick) return;
    if (pick.includes(id)) setPick(pick.filter((x) => x !== id));
    else if (pick.length >= 4) toast("最多比較 4 個商品", "err");
    else setPick([...pick, id]);
  };
  return (
    <>
      <PageHeader
        title="商品資料庫"
        sub={`${rows.length} / ${data.products.length} 項`}
        actions={
          <>
            <button className="btn btn-sm" onClick={() => setPick(pick ? null : [])} aria-pressed={!!pick}>
              <GitCompare size={16} /> {pick ? "取消比較" : "比較"}
            </button>
            <a className="btn btn-sm btn-primary" href="#/products/new">
              <Plus size={16} /> 新增
            </a>
          </>
        }
      />
      {pick && (
        <div className="selbar">
          <b>選 2–4 個商品比較（已選 {pick.length}）</b>
          <button className="btn btn-sm" disabled={pick.length < 2} onClick={() => go(`#/products/compare?ids=${pick.join(",")}`)}>
            開始比較
          </button>
        </div>
      )}
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="搜尋商品名稱、品牌、特色" />
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="類別">
          <option value="">全部類別</option>
          {data.settings.productCategories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as "active")} aria-label="狀態">
          <option value="active">販售中</option>
          <option value="inactive">已停用</option>
          <option value="">全部</option>
        </select>
      </div>
      {rows.length === 0 ? (
        <div className="card">
          <Empty title={data.products.length ? "沒有符合條件的商品" : "還沒有商品"} text="可上傳商品照片，用本機文字辨識協助建檔" action={!data.products.length && <a className="btn btn-primary" href="#/products/new">新增商品</a>} />
        </div>
      ) : (
        <div className="pgrid">
          {rows.map((p) => (
            <div
              key={p.id}
              className="pcard"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && (pick ? toggle(p.id) : go(`#/products/${p.id}`))}
              onClick={() => (pick ? toggle(p.id) : go(`#/products/${p.id}`))}
              aria-pressed={pick ? pick.includes(p.id) : undefined}
            >
              <Photo id={p.photoIds[0]} alt={p.name} />
              {pick && (
                <span className="pick">
                  <input type="checkbox" checked={pick.includes(p.id)} readOnly aria-label={`選取 ${p.name}`} /> 比較
                </span>
              )}
              <div className="pbody">
                <b className="ellipsis">{p.name}</b>
                <span className="small muted ellipsis">
                  {p.category}
                  {p.brand && `・${p.brand}`}
                </span>
                <span className="small">
                  {p.price != null ? money(p.price, p.currency) : p.priceMin != null ? `${money(p.priceMin, p.currency)} 起` : "價格未填"}
                  {PERIOD[p.pricePeriod]}
                </span>
                {p.status === "inactive" && <span className="badge">已停用</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
