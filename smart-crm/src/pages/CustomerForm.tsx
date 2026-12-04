import { useEffect, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { Avatar, CustomerSelect, ErrorBox, Field, Loading, MultiChoice, PageHeader, TagPicker, errToast, numOrNull, toast } from "../components/ui";
import { deleteFile, get, list, putFile, IMAGE_TYPES, MAX_FILE_BYTES } from "../lib/db";
import { go, useLive, useTags } from "../lib/hooks";
import { blankCustomer, getSettings, saveCustomer, type CustomerInput } from "../lib/store";
import { ageOn, today } from "../lib/dates";
import { computeNextContact, cycleLabel } from "../lib/contact";
import { compressImage } from "../lib/image";
import { LIFE_STAGES, type Currency, type Grade, type PricePeriod } from "../lib/types";
import { validateCustomer } from "../lib/validate";

const CURRENCIES: Currency[] = ["TWD", "USD", "JPY", "CNY", "EUR"];

export default function CustomerForm({ id }: { id?: string }) {
  const { data, error } = useLive(async () => ({
    settings: await getSettings(),
    customers: await list("customers"),
    existing: id ? await get("customers", id) : undefined,
  }), [id]);
  const tags = useTags();
  const [f, setF] = useState<CustomerInput | null>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<string[]>([]);

  useEffect(() => {
    if (data && !f) setF(data.existing ? { ...blankCustomer(), ...data.existing } : blankCustomer());
  }, [data, f]);
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  if (error) return <ErrorBox error={error} />;
  if (!data || !f) return <Loading />;
  if (id && !data.existing) return <ErrorBox error="找不到這位客戶（可能已刪除）" />;
  const { settings } = data;
  const set = <K extends keyof CustomerInput>(k: K, v: CustomerInput[K]) => setF({ ...f, [k]: v });
  const age = ageOn(f.birthday, today());
  const preview = computeNextContact({ ...f, createdAt: data.existing?.createdAt ?? new Date().toISOString() } as never, settings.gradeCycles);

  const pickPhoto = async (file?: File) => {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) return errToast("請選擇 JPG、PNG、WebP 或 GIF 圖片");
    if (file.size > MAX_FILE_BYTES) return errToast("圖片超過 10 MB");
    try {
      const blob = await compressImage(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      errToast(e);
    }
  };

  const submit = async () => {
    const v = validateCustomer(f);
    setErrs(v);
    if (v.length) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setBusy(true);
    try {
      let saved = await saveCustomer(f);
      if (photo) {
        const old = saved.photoId;
        const file = await putFile({ ownerType: "customer", ownerId: saved.id, name: "avatar.jpg", type: photo.blob.type || "image/jpeg", size: photo.blob.size, blob: photo.blob });
        saved = await saveCustomer({ ...saved, photoId: file.id });
        if (old) await deleteFile(old);
      }
      toast(id ? "已儲存" : `已新增客戶 ${saved.name}（${saved.code}）`);
      go(`#/customers/${saved.id}`);
    } catch (e) {
      errToast(e);
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async () => {
    if (photo) setPhoto(null);
    else if (f.photoId) {
      const old = f.photoId;
      set("photoId", "");
      if (id) {
        await saveCustomer({ ...f, photoId: "" });
        await deleteFile(old);
      }
    }
  };

  return (
    <>
      <PageHeader title={id ? `編輯 ${data.existing!.name}` : "新增客戶"} back={id ? `#/customers/${id}` : "#/customers"} sub={data.existing?.code} />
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
        <fieldset>
          <legend>基本資料</legend>
          <div className="row">
            {photo ? <img src={photo.url} alt="新照片預覽" className="avatar" style={{ width: 64, height: 64, objectFit: "cover" }} /> : <Avatar name={f.name || "?"} photoId={f.photoId} size={64} />}
            <label className="btn btn-sm">
              <Camera size={16} /> {f.photoId || photo ? "更換照片" : "加入照片"}
              <input type="file" accept="image/*" hidden onChange={(e) => pickPhoto(e.target.files?.[0])} />
            </label>
            {(f.photoId || photo) && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={removePhoto}>
                <Trash2 size={16} /> 移除
              </button>
            )}
          </div>
          <small className="hint">照片只存在這台裝置，不會自動同步到其他裝置。</small>
          <div className="form form-2">
            <Field label="姓名" required>
              <input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={50} autoFocus={!id} />
            </Field>
            <Field label="暱稱">
              <input value={f.nickname ?? ""} onChange={(e) => set("nickname", e.target.value)} />
            </Field>
            <Field label="性別">
              <select value={f.gender ?? ""} onChange={(e) => set("gender", e.target.value as CustomerInput["gender"])}>
                <option value="">未填</option>
                <option>男</option>
                <option>女</option>
                <option>其他</option>
              </select>
            </Field>
            <Field label="生日" hint={age != null ? `${age} 歲（自動計算）` : undefined}>
              <input type="date" value={f.birthday ?? ""} max={today()} onChange={(e) => set("birthday", e.target.value)} />
            </Field>
            <Field label="電話">
              <input type="tel" inputMode="tel" value={f.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
            </Field>
            <Field label="LINE">
              <input value={f.line ?? ""} onChange={(e) => set("line", e.target.value)} />
            </Field>
            <Field label="Email">
              <input type="email" inputMode="email" value={f.email ?? ""} onChange={(e) => set("email", e.target.value)} />
            </Field>
            <Field label="居住縣市">
              <input value={f.city ?? ""} onChange={(e) => set("city", e.target.value)} />
            </Field>
            <Field label="職業">
              <input value={f.occupation ?? ""} onChange={(e) => set("occupation", e.target.value)} />
            </Field>
            <Field label="公司名稱">
              <input value={f.company ?? ""} onChange={(e) => set("company", e.target.value)} />
            </Field>
            <Field label="家庭狀況">
              <input value={f.family ?? ""} onChange={(e) => set("family", e.target.value)} placeholder="例如：已婚、與父母同住" />
            </Field>
            <Field label="子女狀況">
              <input value={f.children ?? ""} onChange={(e) => set("children", e.target.value)} placeholder="例如：一子 5 歲" />
            </Field>
            <Field label="客戶來源">
              <input value={f.source ?? ""} onChange={(e) => set("source", e.target.value)} list="sources" />
              <datalist id="sources">
                {["朋友介紹", "舊客戶轉介", "社群", "講座活動", "陌生開發", "網路詢問"].map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </Field>
            <CustomerSelect customers={data.customers} value={f.referrerId ?? ""} onChange={(v) => set("referrerId", v)} label="介紹人" exclude={id ? [id] : []} />
          </div>
          <small className="hint">本系統不需要身分證字號、病歷、完整保單或銀行帳號，請勿填入這類資料。</small>
        </fieldset>

        <fieldset>
          <legend>分級與定聯</legend>
          <div className="form form-2">
            <Field label="客戶等級" required hint={`${f.grade} 級：${cycleLabel(settings.gradeCycles[f.grade])}聯繫一次`}>
              <select value={f.grade} onChange={(e) => set("grade", e.target.value as Grade)}>
                {(["A", "B", "C", "D"] as Grade[]).map((g) => (
                  <option key={g} value={g}>
                    {g} 級（{cycleLabel(settings.gradeCycles[g])}）
                  </option>
                ))}
              </select>
            </Field>
            <Field label="首次聯繫起算日" hint="沒有有效聯繫紀錄時，從這天開始計算；空白則用建立日期">
              <input type="date" value={f.firstContactBase ?? ""} onChange={(e) => set("firstContactBase", e.target.value)} />
            </Field>
          </div>
          <div className="notice">下次應聯繫日預估：<b>{preview}</b></div>
          <label className="check">
            <input type="checkbox" checked={f.marketingConsent} onChange={(e) => set("marketingConsent", e.target.checked)} />
            客戶同意接收行銷聯繫
          </label>
          <label className="check">
            <input type="checkbox" checked={f.doNotContact} onChange={(e) => set("doNotContact", e.target.checked)} />
            客戶拒絕聯繫（停止所有行銷任務；售後服務另外處理）
          </label>
          <label className="check">
            <input type="checkbox" checked={f.contactPaused} onChange={(e) => set("contactPaused", e.target.checked)} />
            暫停定聯
          </label>
          <div className="form form-2">
            <Field label="偏好聯繫方式">
              <select value={f.preferredChannel ?? ""} onChange={(e) => set("preferredChannel", e.target.value)}>
                <option value="">未指定</option>
                {["電話", "LINE", "面談", "Email", "視訊"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field label="適合聯繫時間">
              <input value={f.preferredTime ?? ""} onChange={(e) => set("preferredTime", e.target.value)} placeholder="例如：平日晚上 7 點後" />
            </Field>
          </div>
        </fieldset>

        <fieldset>
          <legend>需求與標籤（推薦引擎會用到）</legend>
          <TagPicker label="族群標籤" group="segment" tags={tags} value={f.segmentTagIds} onChange={(v) => set("segmentTagIds", v)} />
          <TagPicker
            label="需求標籤"
            group="need"
            tags={tags}
            value={f.needTagIds}
            onChange={(v) => setF({ ...f, needTagIds: v, primaryNeedTagIds: f.primaryNeedTagIds.filter((x) => v.includes(x)) })}
            highlight={f.primaryNeedTagIds}
            onToggleHighlight={(tid) => set("primaryNeedTagIds", f.primaryNeedTagIds.includes(tid) ? f.primaryNeedTagIds.filter((x) => x !== tid) : [...f.primaryNeedTagIds, tid])}
            hint="點 ☆ 設為「主要需求」（推薦權重 3 倍）"
          />
          <TagPicker label="興趣／資格條件" group="interest" groups={["interest", "custom"]} tags={tags} value={f.interestTagIds} onChange={(v) => set("interestTagIds", v)} hint="例如：已有駕照、吸菸者；商品可設定必要資格或排除條件" />
          <TagPicker label="使用情境" group="scenario" tags={tags} value={f.scenarioTagIds} onChange={(v) => set("scenarioTagIds", v)} />
          <div className="form form-2">
            <Field label="人生階段">
              <select value={f.lifeStage ?? ""} onChange={(e) => set("lifeStage", e.target.value)}>
                <option value="">未填</option>
                {LIFE_STAGES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="興趣嗜好（文字）">
              <input value={f.interests ?? ""} onChange={(e) => set("interests", e.target.value)} />
            </Field>
            <Field label="預算下限">
              <input inputMode="numeric" value={f.budgetMin ?? ""} onChange={(e) => set("budgetMin", numOrNull(e.target.value))} />
            </Field>
            <Field label="預算上限" hint="未填寫時，推薦引擎的預算分數為 0（待確認）">
              <input inputMode="numeric" value={f.budgetMax ?? ""} onChange={(e) => set("budgetMax", numOrNull(e.target.value))} />
            </Field>
            <Field label="預算週期">
              <select value={f.budgetPeriod ?? "once"} onChange={(e) => set("budgetPeriod", e.target.value as PricePeriod)}>
                <option value="once">一次性</option>
                <option value="month">每月</option>
                <option value="year">每年</option>
              </select>
            </Field>
            <Field label="幣別">
              <select value={f.budgetCurrency ?? "TWD"} onChange={(e) => set("budgetCurrency", e.target.value as Currency)}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
          </div>
          <MultiChoice label="客戶明確拒絕的商品類別（推薦時會排除）" options={settings.productCategories} value={f.rejectedCategories} onChange={(v) => set("rejectedCategories", v)} />
        </fieldset>

        <Field label="備註">
          <textarea value={f.note ?? ""} onChange={(e) => set("note", e.target.value)} maxLength={2000} />
        </Field>

        <div className="sticky-actions">
          <a className="btn" href={id ? `#/customers/${id}` : "#/customers"}>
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
