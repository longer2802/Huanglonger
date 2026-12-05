import { useEffect, useRef, useState } from "react";
import { Camera, ScanText, X } from "lucide-react";
import { ErrorBox, Field, Loading, MultiChoice, PageHeader, Photo, TagPicker, errToast, numOrNull, toast } from "../components/ui";
import { IMAGE_TYPES, MAX_FILE_BYTES, deleteFile, get, putFile } from "../lib/db";
import { go, useLive, useTags } from "../lib/hooks";
import { blankProduct, getSettings, saveProduct, type ProductInput } from "../lib/store";
import { compressImage } from "../lib/image";
import { LIFE_STAGES, REGULATED_CATEGORIES, type Currency, type PricePeriod } from "../lib/types";
import { validateProduct } from "../lib/validate";
import { today } from "../lib/dates";
import { ProductVoicePanel } from "../voice/ProductVoicePanel";

type Pending = { blob: Blob; url: string };
const TEXT_FIELDS: [keyof ProductInput, string][] = [
  ["name", "商品名稱"],
  ["intro", "商品介紹"],
  ["features", "商品特色"],
  ["pros", "優點"],
  ["cons", "缺點"],
  ["limits", "限制條件"],
  ["risks", "風險提醒"],
  ["faq", "常見問題"],
];

export default function ProductForm({ id }: { id?: string }) {
  const { data, error } = useLive(async () => ({ settings: await getSettings(), existing: id ? await get("products", id) : undefined }), [id]);
  const tags = useTags();
  const [f, setF] = useState<ProductInput | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<string[]>([]);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  useEffect(() => {
    if (data && !f) setF(data.existing ? { ...blankProduct(), ...data.existing } : blankProduct());
  }, [data, f]);
  useEffect(() => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  if (error) return <ErrorBox error={error} />;
  if (!data || !f) return <Loading />;
  if (id && !data.existing) return <ErrorBox error="找不到這個商品" />;
  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => setF({ ...f, [k]: v });
  const photoCount = f.photoIds.length + pending.length;

  const addPhotos = async (files: FileList | null) => {
    for (const file of [...(files ?? [])]) {
      if (photoCount >= 8) {
        errToast("每個商品最多 8 張照片");
        break;
      }
      if (!IMAGE_TYPES.includes(file.type)) {
        errToast(`「${file.name}」不是支援的圖片格式`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        errToast(`「${file.name}」超過 10 MB`);
        continue;
      }
      try {
        const blob = await compressImage(file);
        setPending((p) => [...p, { blob, url: URL.createObjectURL(blob) }]);
      } catch (e) {
        errToast(e);
      }
    }
  };

  const submit = async () => {
    const v = validateProduct(f);
    setErrs(v);
    if (v.length) return window.scrollTo({ top: 0, behavior: "smooth" });
    setBusy(true);
    try {
      let saved = await saveProduct({ ...f, dataUpdatedAt: f.dataUpdatedAt || today() });
      if (pending.length) {
        const ids = [...saved.photoIds];
        for (const p of pending) ids.push((await putFile({ ownerType: "product", ownerId: saved.id, name: "photo.jpg", type: p.blob.type || "image/jpeg", size: p.blob.size, blob: p.blob })).id);
        saved = await saveProduct({ ...saved, photoIds: ids });
      }
      for (const r of removed) await deleteFile(r);
      toast(id ? "已儲存" : `已新增商品 ${saved.name}`);
      go(`#/products/${saved.id}`);
    } catch (e) {
      errToast(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={id ? `編輯 ${data.existing!.name}` : "新增商品"} back={id ? `#/products/${id}` : "#/products"} />
      {errs.length > 0 && (
        <div className="errorbox" role="alert" style={{ marginBottom: 12 }}>
          {errs.join("；")}
        </div>
      )}
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <ProductVoicePanel form={f} tags={tags} categories={data.settings.productCategories} consent={!!data.settings.voiceCloudConsent} onApply={(p) => setF({ ...f, ...p })} />
        <fieldset>
          <legend>商品照片（最多 8 張）</legend>
          <div className="thumbs">
            {f.photoIds.map((pid) => (
              <div key={pid} className="thumb">
                <Photo id={pid} alt="商品照片" />
                <button
                  type="button"
                  aria-label="移除照片"
                  onClick={() => {
                    set("photoIds", f.photoIds.filter((x) => x !== pid));
                    setRemoved([...removed, pid]);
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            {pending.map((p) => (
              <div key={p.url} className="thumb">
                <img src={p.url} alt="新照片" />
                <button
                  type="button"
                  aria-label="移除照片"
                  onClick={() => {
                    URL.revokeObjectURL(p.url);
                    setPending(pending.filter((x) => x !== p));
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            {photoCount < 8 && (
              <label className="thumb" style={{ display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexDirection: "column", fontSize: 12 }}>
                <Camera size={22} />
                加入照片
                <input type="file" accept="image/*" multiple hidden onChange={(e) => (addPhotos(e.target.files), (e.target.value = ""))} />
              </label>
            )}
          </div>
          <small className="hint">照片會壓縮後存在這台裝置（IndexedDB），不會自動同步到其他裝置。</small>
          <OcrPanel
            sources={[...pending.map((p) => ({ key: p.url, blob: p.blob })), ...f.photoIds.map((pid) => ({ key: pid, fileId: pid }))]}
            onInsert={(field, text) => {
              const cur = (f[field] as string | undefined) ?? "";
              set(field, (field === "name" ? text.split("\n")[0].slice(0, 80) : cur ? `${cur}\n${text}` : text) as never);
              toast(`已填入「${TEXT_FIELDS.find((x) => x[0] === field)?.[1]}」，請再檢查內容`);
            }}
          />
        </fieldset>

        <fieldset>
          <legend>基本資料</legend>
          <div className="form form-2">
            <Field label="商品名稱" required>
              <input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} />
            </Field>
            <Field label="商品類別" required>
              <select value={f.category} onChange={(e) => set("category", e.target.value)}>
                {data.settings.productCategories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="品牌或供應商">
              <input value={f.brand ?? ""} onChange={(e) => set("brand", e.target.value)} />
            </Field>
            <Field label="狀態">
              <select value={f.status} onChange={(e) => set("status", e.target.value as ProductInput["status"])}>
                <option value="active">販售中</option>
                <option value="inactive">停用／停售（不會被推薦）</option>
              </select>
            </Field>
          </div>
          {REGULATED_CATEGORIES.includes(f.category) && <div className="notice notice-warn">「{f.category}」屬於受監管商品，推薦結果會提示需由具資格的專業人員確認。</div>}
          <Field label="商品介紹">
            <textarea value={f.intro ?? ""} onChange={(e) => set("intro", e.target.value)} />
          </Field>
          <Field label="商品特色">
            <textarea value={f.features ?? ""} onChange={(e) => set("features", e.target.value)} />
          </Field>
        </fieldset>

        <fieldset>
          <legend>價格</legend>
          <div className="form form-2">
            <Field label="價格">
              <input inputMode="decimal" value={f.price ?? ""} onChange={(e) => set("price", numOrNull(e.target.value))} />
            </Field>
            <Field label="計價週期" hint="推薦引擎會把月繳／年繳互相換算；一次性與定期付款不會直接比較">
              <select value={f.pricePeriod} onChange={(e) => set("pricePeriod", e.target.value as PricePeriod)}>
                <option value="once">一次性</option>
                <option value="month">每月</option>
                <option value="year">每年</option>
              </select>
            </Field>
            <Field label="最低價格（價格區間）">
              <input inputMode="decimal" value={f.priceMin ?? ""} onChange={(e) => set("priceMin", numOrNull(e.target.value))} />
            </Field>
            <Field label="最高價格">
              <input inputMode="decimal" value={f.priceMax ?? ""} onChange={(e) => set("priceMax", numOrNull(e.target.value))} />
            </Field>
            <Field label="幣別">
              <select value={f.currency} onChange={(e) => set("currency", e.target.value as Currency)}>
                {["TWD", "USD", "JPY", "CNY", "EUR"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="付款方式">
              <input value={f.paymentMethods ?? ""} onChange={(e) => set("paymentMethods", e.target.value)} />
            </Field>
          </div>
        </fieldset>

        <fieldset>
          <legend>適合對象（推薦引擎使用）</legend>
          <TagPicker label="適合族群" group="segment" tags={tags} value={f.segmentTagIds} onChange={(v) => set("segmentTagIds", v)} />
          <TagPicker label="不適合族群（硬性排除）" group="segment" tags={tags} value={f.notSuitableSegmentTagIds} onChange={(v) => set("notSuitableSegmentTagIds", v)} />
          <TagPicker label="可解決的需求" group="need" tags={tags} value={f.needTagIds} onChange={(v) => set("needTagIds", v)} />
          <TagPicker label="使用情境" group="scenario" tags={tags} value={f.scenarioTagIds} onChange={(v) => set("scenarioTagIds", v)} />
          <TagPicker label="必要資格（客戶缺少就排除）" group="custom" groups={["custom", "interest", "segment", "need"]} tags={tags} value={f.requiredTagIds} onChange={(v) => set("requiredTagIds", v)} />
          <TagPicker label="排除條件（客戶有就排除）" group="custom" groups={["custom", "interest", "segment", "need", "scenario"]} tags={tags} value={f.excludeTagIds} onChange={(v) => set("excludeTagIds", v)} />
          <MultiChoice label="適合人生階段" options={LIFE_STAGES} value={f.lifeStages} onChange={(v) => set("lifeStages", v)} />
          <div className="form form-2">
            <Field label="最低年齡">
              <input inputMode="numeric" value={f.ageMin ?? ""} onChange={(e) => set("ageMin", numOrNull(e.target.value))} />
            </Field>
            <Field label="最高年齡">
              <input inputMode="numeric" value={f.ageMax ?? ""} onChange={(e) => set("ageMax", numOrNull(e.target.value))} />
            </Field>
          </div>
        </fieldset>

        <fieldset>
          <legend>優缺點與銷售資料</legend>
          <div className="form form-2">
            <Field label="優點（每行一點）">
              <textarea value={f.pros ?? ""} onChange={(e) => set("pros", e.target.value)} />
            </Field>
            <Field label="缺點（每行一點）">
              <textarea value={f.cons ?? ""} onChange={(e) => set("cons", e.target.value)} />
            </Field>
            <Field label="可解決的問題">
              <textarea value={f.solves ?? ""} onChange={(e) => set("solves", e.target.value)} />
            </Field>
            <Field label="不能解決的問題">
              <textarea value={f.notSolves ?? ""} onChange={(e) => set("notSolves", e.target.value)} />
            </Field>
            <Field label="限制條件">
              <textarea value={f.limits ?? ""} onChange={(e) => set("limits", e.target.value)} />
            </Field>
            <Field label="風險提醒">
              <textarea value={f.risks ?? ""} onChange={(e) => set("risks", e.target.value)} />
            </Field>
            <Field label="適合使用情境（文字）">
              <textarea value={f.scenarios ?? ""} onChange={(e) => set("scenarios", e.target.value)} />
            </Field>
            <Field label="銷售重點">
              <textarea value={f.salesPoints ?? ""} onChange={(e) => set("salesPoints", e.target.value)} />
            </Field>
            <Field label="常見問題">
              <textarea value={f.faq ?? ""} onChange={(e) => set("faq", e.target.value)} />
            </Field>
            <Field label="常見異議">
              <textarea value={f.objections ?? ""} onChange={(e) => set("objections", e.target.value)} />
            </Field>
            <Field label="異議處理建議" className="span-2">
              <textarea value={f.objectionTips ?? ""} onChange={(e) => set("objectionTips", e.target.value)} />
            </Field>
            <Field label="官方連結">
              <input type="url" value={f.link ?? ""} onChange={(e) => set("link", e.target.value)} placeholder="https://" />
            </Field>
            <Field label="資料來源">
              <input value={f.dataSource ?? ""} onChange={(e) => set("dataSource", e.target.value)} />
            </Field>
            <Field label="資料更新日期">
              <input type="date" value={f.dataUpdatedAt ?? ""} onChange={(e) => set("dataUpdatedAt", e.target.value)} />
            </Field>
          </div>
        </fieldset>

        <div className="sticky-actions">
          <a className="btn" href={id ? `#/products/${id}` : "#/products"}>
            取消
          </a>
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "儲存中…" : "儲存"}
          </button>
        </div>
      </form>
    </>
  );
}

function OcrPanel({ sources, onInsert }: { sources: { key: string; blob?: Blob; fileId?: string }[]; onInsert: (field: keyof ProductInput, text: string) => void }) {
  const [src, setSrc] = useState<string>("");
  const [text, setText] = useState("");
  const [prog, setProg] = useState<string | null>(null);
  const [sel, setSel] = useState("");
  const taRef = useRef<HTMLTextAreaElement>(null);
  const run = async () => {
    const s = sources.find((x) => x.key === (src || sources[0]?.key));
    if (!s) return;
    setProg("載入辨識引擎…");
    try {
      let blob = s.blob;
      if (!blob && s.fileId) blob = (await (await import("../lib/db")).getFile(s.fileId))?.blob;
      if (!blob) throw new Error("找不到照片");
      const { recognize } = await import("../lib/ocr");
      const r = await recognize(blob, (p) => setProg(`${p.stage} ${Math.round(p.progress * 100)}%`));
      setText(r);
      if (!r.trim()) toast("沒有辨識到文字，可改為手動輸入或貼上", "info");
    } catch (e) {
      errToast(e);
    } finally {
      setProg(null);
    }
  };
  const pickSel = () => {
    const ta = taRef.current;
    if (!ta) return text;
    const s = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    return s.trim() || text;
  };
  return (
    <details className="fold card" style={{ marginTop: 6 }}>
      <summary>
        <ScanText size={16} style={{ verticalAlign: "-3px" }} /> 照片文字辨識（本機 OCR）
      </summary>
      <div className="form" style={{ marginTop: 10 }}>
        <div className="notice notice-warn">
          辨識在你的手機或電腦上執行，照片不會上傳。它只能「讀出文字」，不懂商品內容，也可能讀錯字；請檢查後再填入欄位。辨識不清時，可直接在下方貼上或手動輸入。
        </div>
        {sources.length > 0 ? (
          <div className="inline">
            <select value={src} onChange={(e) => setSrc(e.target.value)} aria-label="要辨識的照片">
              {sources.map((s, i) => (
                <option key={s.key} value={s.key}>
                  第 {i + 1} 張照片
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-sm btn-secondary" onClick={run} disabled={!!prog}>
              {prog ?? "辨識文字"}
            </button>
          </div>
        ) : (
          <p className="small muted">先加入商品照片，或直接在下方貼上文字。</p>
        )}
        <Field label="辨識結果／貼上文字（可修改；選取一段文字再按按鈕，只會填入選取的部分）">
          <textarea ref={taRef} value={text} onChange={(e) => setText(e.target.value)} onSelect={() => setSel(pickSel())} rows={6} />
        </Field>
        <div className="inline">
          {TEXT_FIELDS.map(([k, label]) => (
            <button key={k} type="button" className="btn btn-sm" disabled={!text.trim()} onClick={() => onInsert(k, (sel || text).trim())}>
              填入{label}
            </button>
          ))}
        </div>
      </div>
    </details>
  );
}
