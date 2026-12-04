import { ErrorBox, Loading, PageHeader, Photo, money } from "../components/ui";
import { useLive, useRoute, useTagMap } from "../lib/hooks";
import { get } from "../lib/db";
import type { Product } from "../lib/types";

const PERIOD = { once: "一次性", month: "每月", year: "每年" } as const;

export default function Compare() {
  const { query } = useRoute();
  const ids = (query.get("ids") ?? "").split(",").filter(Boolean).slice(0, 4);
  const { data, error } = useLive(async () => (await Promise.all(ids.map((id) => get("products", id)))).filter((p): p is Product => !!p), [ids.join(",")]);
  const tagMap = useTagMap();
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  if (data.length < 2) return <ErrorBox error="請從商品列表選擇 2–4 個商品比較" />;
  const tn = (xs: string[]) => xs.map((x) => tagMap.get(x)?.name).filter(Boolean).join("、") || "—";
  const rows: [string, (p: Product) => React.ReactNode][] = [
    ["照片", (p) => <Photo id={p.photoIds[0]} alt={p.name} className="hero-photo" />],
    ["類別", (p) => p.category],
    ["品牌", (p) => p.brand || "—"],
    ["價格", (p) => `${p.price != null ? money(p.price, p.currency) : p.priceMin != null ? money(p.priceMin, p.currency) + " 起" : "—"}（${PERIOD[p.pricePeriod]}）`],
    ["適合族群", (p) => tn(p.segmentTagIds)],
    ["可解決需求", (p) => tn(p.needTagIds)],
    ["人生階段", (p) => p.lifeStages.join("、") || "—"],
    ["年齡限制", (p) => (p.ageMin != null || p.ageMax != null ? `${p.ageMin ?? 0}–${p.ageMax ?? "不限"}` : "無")],
    ["優點", (p) => p.pros || "—"],
    ["缺點", (p) => p.cons || "—"],
    ["限制條件", (p) => p.limits || "—"],
    ["風險提醒", (p) => p.risks || "—"],
    ["銷售重點", (p) => p.salesPoints || "—"],
    ["狀態", (p) => (p.status === "active" ? "販售中" : "已停用")],
  ];
  return (
    <>
      <PageHeader title="商品比較" back="#/products" sub={`${data.length} 個商品`} actions={<button className="btn btn-sm no-print" onClick={() => print()}>列印</button>} />
      <div className="table-wrap compare">
        <table>
          <thead>
            <tr>
              <th />
              {data.map((p) => (
                <th key={p.id}>
                  <a href={`#/products/${p.id}`}>{p.name}</a>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, f]) => (
              <tr key={k}>
                <th>{k}</th>
                {data.map((p) => (
                  <td key={p.id} className="pre">
                    {f(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">比較表只整理你輸入的商品資料，不代表任何商品的好壞評價。</p>
    </>
  );
}
