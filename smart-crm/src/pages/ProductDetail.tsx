import { useMemo, useState } from "react";
import { Copy, Edit3, ExternalLink, Trash2 } from "lucide-react";
import { Empty, ErrorBox, Loading, PageHeader, Photo, Tabs, TagList, ask, errToast, money, toast } from "../components/ui";
import { go, useLive, useTagMap } from "../lib/hooks";
import { get, list, softDelete } from "../lib/db";
import { customersForProduct, DISCLAIMER } from "../lib/recommend";
import { saveProduct } from "../lib/store";
import { fmtDate } from "../lib/dates";
import { REGULATED_CATEGORIES } from "../lib/types";
import { RecCard } from "./RecCard";

type Tab = "info" | "analysis" | "fit";
const PERIOD = { once: "一次性", month: "每月", year: "每年" } as const;
const lines = (s?: string) => (s ?? "").split(/\n+/).map((x) => x.trim()).filter(Boolean);

export default function ProductDetail({ id }: { id: string }) {
  const { data, error } = useLive(async () => ({
    p: await get("products", id),
    customers: await list("customers"),
    tags: await list("tags"),
    recs: await list("recommendationResults"),
    opps: (await list("salesOpportunities")).filter((o) => o.productId === id),
  }), [id]);
  const tagMap = useTagMap();
  const [tab, setTab] = useState<Tab>("info");
  const [photo, setPhoto] = useState(0);
  const [onlyFit, setOnlyFit] = useState(true);
  const fit = useMemo(() => (data?.p ? customersForProduct(data.p, data.customers, data.tags) : []), [data]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  if (!data.p) return <ErrorBox error="找不到這個商品（可能已刪除）" />;
  const p = data.p;
  const dismissed = new Set(data.recs.filter((r) => r.productId === id && r.dismissed).map((r) => r.customerId));
  const fitRows = fit.filter((r) => !onlyFit || (!r.excluded && r.score >= 40 && !dismissed.has(r.customerId)));
  const pros = lines(p.pros);
  const cons = lines(p.cons);

  return (
    <>
      <PageHeader
        title={p.name}
        back="#/products"
        sub={`${p.code}・${p.category}${p.brand ? `・${p.brand}` : ""}`}
        actions={
          <>
            <a className="btn btn-sm" href={`#/products/${id}/edit`}>
              <Edit3 size={16} /> 編輯
            </a>
            <button
              className="btn btn-sm"
              onClick={async () => {
                try {
                  // eslint-disable-next-line @typescript-eslint/no-unused-vars
                  const { id: _id, code: _code, photoIds: _ph, ...rest } = p;
                  const c = await saveProduct({ ...rest, name: `${p.name}（複本）`, photoIds: [] });
                  toast("已複製商品（照片不會複製）");
                  go(`#/products/${c.id}/edit`);
                } catch (e) {
                  errToast(e);
                }
              }}
            >
              <Copy size={16} /> 複製
            </button>
            <button
              className="btn btn-sm btn-ghost"
              aria-label="刪除商品"
              onClick={async () => {
                if (await ask({ title: "刪除商品", message: data.opps.length ? `有 ${data.opps.length} 個銷售機會使用這個商品，刪除後機會仍保留。建議改為「停用」。` : `刪除「${p.name}」？`, danger: true, confirmText: "刪除" })) {
                  await softDelete("products", p.id);
                  toast("已刪除");
                  go("#/products");
                }
              }}
            >
              <Trash2 size={16} />
            </button>
          </>
        }
      />
      {p.status === "inactive" && <div className="notice notice-warn" style={{ marginBottom: 10 }}>此商品已停用，不會出現在推薦結果。</div>}
      {REGULATED_CATEGORIES.includes(p.category) && <div className="notice notice-warn" style={{ marginBottom: 10 }}>受監管商品：推薦與說明前，請由具資格的專業人員確認適合度。</div>}
      <Tabs
        tabs={[
          { id: "info", label: "商品資料" },
          { id: "analysis", label: "優缺點分析" },
          { id: "fit", label: "適合客戶", count: fit.filter((r) => !r.excluded && r.score >= 60).length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "info" && (
        <div className="grid grid-1 grid-2">
          <div className="card">
            {p.photoIds.length ? (
              <>
                <Photo id={p.photoIds[photo]} alt={`${p.name} 照片 ${photo + 1}`} className="hero-photo" />
                {p.photoIds.length > 1 && (
                  <div className="thumbs" style={{ marginTop: 8 }}>
                    {p.photoIds.map((pid, i) => (
                      <button key={pid} className="thumb" style={{ padding: 0, outline: i === photo ? "2px solid var(--primary-2)" : undefined }} onClick={() => setPhoto(i)} aria-label={`第 ${i + 1} 張`}>
                        <Photo id={pid} alt="" />
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="photo-ph" style={{ aspectRatio: "4/3", borderRadius: 12 }} aria-label="沒有照片" />
            )}
          </div>
          <div className="card">
            <dl className="kv">
              <dt>價格</dt>
              <dd>
                {p.price != null ? money(p.price, p.currency) : "—"}
                {p.priceMin != null || p.priceMax != null ? `（${money(p.priceMin, p.currency)} ~ ${money(p.priceMax, p.currency)}）` : ""}・{PERIOD[p.pricePeriod]}
              </dd>
              <dt>付款方式</dt>
              <dd>{p.paymentMethods || "—"}</dd>
              <dt>年齡限制</dt>
              <dd>{p.ageMin != null || p.ageMax != null ? `${p.ageMin ?? 0}–${p.ageMax ?? "不限"} 歲` : "無"}</dd>
              <dt>人生階段</dt>
              <dd>{p.lifeStages.join("、") || "—"}</dd>
              <dt>資料更新</dt>
              <dd>
                {fmtDate(p.dataUpdatedAt)}
                {p.dataSource && `（${p.dataSource}）`}
              </dd>
              {p.link && (
                <>
                  <dt>官方連結</dt>
                  <dd>
                    <a href={p.link} target="_blank" rel="noopener noreferrer" style={{ color: "var(--info)" }}>
                      開啟 <ExternalLink size={12} />
                    </a>
                  </dd>
                </>
              )}
            </dl>
            <div className="small muted" style={{ marginTop: 8 }}>適合族群</div>
            <TagList ids={p.segmentTagIds} tagMap={tagMap} max={20} />
            <div className="small muted" style={{ marginTop: 6 }}>可解決需求</div>
            <TagList ids={p.needTagIds} tagMap={tagMap} max={20} />
            {(p.excludeTagIds.length > 0 || p.requiredTagIds.length > 0 || p.notSuitableSegmentTagIds.length > 0) && (
              <>
                <div className="small muted" style={{ marginTop: 6 }}>排除／必要條件</div>
                <div className="small">
                  {p.notSuitableSegmentTagIds.length > 0 && <div>不適合：{p.notSuitableSegmentTagIds.map((x) => tagMap.get(x)?.name).join("、")}</div>}
                  {p.excludeTagIds.length > 0 && <div>排除：{p.excludeTagIds.map((x) => tagMap.get(x)?.name).join("、")}</div>}
                  {p.requiredTagIds.length > 0 && <div>必要資格：{p.requiredTagIds.map((x) => tagMap.get(x)?.name).join("、")}</div>}
                </div>
              </>
            )}
          </div>
          {[
            ["商品介紹", p.intro],
            ["商品特色", p.features],
            ["銷售重點", p.salesPoints],
            ["常見問題", p.faq],
            ["常見異議", p.objections],
            ["異議處理建議", p.objectionTips],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="card">
                <h3>{k}</h3>
                <p style={{ whiteSpace: "pre-line", margin: "6px 0 0" }}>{v}</p>
              </div>
            ))}
        </div>
      )}
      {tab === "analysis" && (
        <div className="table-wrap">
          <table>
            <tbody>
              {[
                ["優點", pros.map((x) => `✓ ${x}`).join("\n")],
                ["缺點", cons.map((x) => `✗ ${x}`).join("\n")],
                ["可解決的問題", p.solves],
                ["不能解決的問題", p.notSolves],
                ["適合使用情境", p.scenarios],
                ["限制條件", p.limits],
                ["風險提醒", p.risks],
              ].map(([k, v]) => (
                <tr key={k}>
                  <th style={{ width: 120 }}>{k}</th>
                  <td className="pre">{v || <span className="muted">未填寫</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {tab === "fit" && (
        <>
          <div className="notice" style={{ marginBottom: 8 }}>{DISCLAIMER}</div>
          <label className="check small">
            <input type="checkbox" checked={onlyFit} onChange={(e) => setOnlyFit(e.target.checked)} />
            只顯示 40 分以上、未排除、未標記暫不推薦的客戶
          </label>
          {fitRows.length === 0 ? (
            <Empty title="沒有符合的客戶" text="可補齊客戶的需求、族群、預算等資料，分數會自動重新計算" />
          ) : (
            <div className="list">
              {fitRows.map((r) => (
                <RecCard key={r.customerId} r={r} product={p} customer={data.customers.find((c) => c.id === r.customerId)!} tagMap={tagMap} mode="customer" dismissed={dismissed.has(r.customerId)} />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
