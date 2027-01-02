import Field, { inputCls } from "@/components/med/Field";

const UNITS = ["顆", "錠", "粒", "膠囊", "包", "片", "ml", "滴", "匙", "支"];
/** 藥物資料表單：辨識結果只是草稿，使用者必須逐項核對 */
export default function MedForm({ value, onChange, uncertain = [] }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value });
  const f = (k) => uncertain.includes(k) && (value[k] == null || value[k] === "");
  return (
    <div className="space-y-2">
      <Field label="中文藥名（必填）" flag={f("name")}><input className={inputCls} value={value.name || ""} onChange={set("name")} placeholder="請照藥袋上的藥名輸入" /></Field>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="英文藥名" flag={f("english_name")}><input className={inputCls} value={value.english_name || ""} onChange={set("english_name")} /></Field>
        <Field label="藥品規格" flag={f("strength")}><input className={inputCls} value={value.strength || ""} onChange={set("strength")} placeholder="如 5mg" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="每次數量" flag={f("dose_amount")}><input type="number" inputMode="decimal" min="0" step="0.5" className={inputCls} value={value.dose_amount ?? ""} onChange={set("dose_amount")} /></Field>
        <Field label="劑量單位"><select className={inputCls} value={value.dose_unit || "顆"} onChange={set("dose_unit")}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></Field>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="每日服用頻率（照藥袋）" flag={f("frequency_text")}><input className={inputCls} value={value.frequency_text || ""} onChange={set("frequency_text")} placeholder="如 每日 3 次" /></Field>
        <Field label="飯前或飯後" flag={f("meal_relation")}>
          <select className={inputCls} value={value.meal_relation || "unknown"} onChange={set("meal_relation")}>
            <option value="unknown">請選擇</option><option value="before">飯前</option><option value="after">飯後</option><option value="with">隨餐</option><option value="bedtime">睡前</option><option value="any">不限</option>
          </select>
        </Field>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="醫療院所" flag={f("hospital")}><input className={inputCls} value={value.hospital || ""} onChange={set("hospital")} /></Field>
        <Field label="開立日期" flag={f("prescribed_date")}><input type="date" className={inputCls} value={value.prescribed_date || ""} onChange={set("prescribed_date")} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="用藥天數" flag={f("days")}><input type="number" inputMode="numeric" className={inputCls} value={value.days ?? ""} onChange={set("days")} /></Field>
        <Field label="藥品總數" flag={f("total_quantity")} hint="用來估算剩餘天數"><input type="number" inputMode="numeric" className={inputCls} value={value.total_quantity ?? ""} onChange={set("total_quantity")} /></Field>
      </div>
      <Field label="服用說明"><textarea rows={2} className={`${inputCls} py-2`} value={value.instructions || ""} onChange={set("instructions")} /></Field>
      <Field label="藥袋注意事項"><textarea rows={2} className={`${inputCls} py-2`} value={value.warnings || ""} onChange={set("warnings")} /></Field>
      <Field label="家人備註"><input className={inputCls} value={value.family_note || ""} onChange={set("family_note")} placeholder="如：白色小顆的那一包" /></Field>
      <label className="flex min-h-[56px] items-center gap-3 rounded-2xl border-2 px-4 text-lg">
        <input type="checkbox" className="h-7 w-7" checked={!!value.prn} onChange={(e) => onChange({ ...value, prn: e.target.checked })} />
        這是「需要時才吃」的藥（不自動提醒，只做紀錄）
      </label>
    </div>
  );
}
