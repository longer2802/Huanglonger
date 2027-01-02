import { Plus, X } from "lucide-react";
import Field, { inputCls } from "@/components/med/Field";
import { PATTERNS, describeSchedule } from "@/lib/schedule";
import { isValidTime } from "@/lib/time";

/** 排程編輯：時間一律由使用者確認，不自動把「飯後」換成固定分鐘數 */
export default function ScheduleEditor({ value, onChange, profile }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const quick = [["起床", profile?.wake_time], ["早餐", profile?.breakfast_time], ["午餐", profile?.lunch_time], ["晚餐", profile?.dinner_time], ["睡前", profile?.sleep_time]].filter(([, t]) => isValidTime(t));
  const times = value.times || [];
  const addTime = (t) => isValidTime(t) && !times.includes(t) && set({ times: [...times, t].sort() });
  return (
    <div className="space-y-3">
      <Field label="吃藥頻率">
        <select className={inputCls} value={value.pattern} onChange={(e) => set({ pattern: e.target.value })}>
          {Object.entries(PATTERNS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      {value.pattern === "weekdays" && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="星期">
          {"日一二三四五六".split("").map((d, i) => {
            const on = (value.weekdays || []).includes(i);
            return <button key={d} type="button" aria-pressed={on} onClick={() => set({ weekdays: on ? value.weekdays.filter((x) => x !== i) : [...(value.weekdays || []), i].sort() })} className={`h-14 w-14 rounded-full border-2 text-lg font-bold ${on ? "border-primary bg-primary text-primary-foreground" : ""}`}>{d}</button>;
          })}
        </div>
      )}
      {value.pattern === "interval" && <Field label="每隔幾天吃一次"><input type="number" min="2" max="90" className={inputCls} value={value.interval_days ?? 2} onChange={(e) => set({ interval_days: Number(e.target.value) })} /></Field>}
      {value.pattern === "dates" && (
        <Field label="指定日期">
          <input type="date" className={inputCls} onChange={(e) => e.target.value && !(value.dates || []).includes(e.target.value) && set({ dates: [...(value.dates || []), e.target.value].sort() })} />
          <div className="mt-2 flex flex-wrap gap-2">{(value.dates || []).map((d) => <button key={d} type="button" className="flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-base" onClick={() => set({ dates: value.dates.filter((x) => x !== d) })}>{d}<X className="h-4 w-4" /></button>)}</div>
        </Field>
      )}
      {value.pattern !== "prn" && (
        <Field label="提醒時間（請依醫囑確認）" hint="飯前、飯後的實際時間請自行確認，系統不會自動換算">
          <div className="flex flex-wrap gap-2">
            {times.map((t) => <button key={t} type="button" onClick={() => set({ times: times.filter((x) => x !== t) })} className="flex min-h-[48px] items-center gap-1 rounded-full bg-primary px-4 text-lg font-bold text-primary-foreground" aria-label={`移除 ${t}`}>{t}<X className="h-5 w-5" /></button>)}
          </div>
          <div className="mt-2 flex gap-2">
            <input type="time" className={inputCls} id="add-time" />
            <button type="button" className="flex min-h-[52px] items-center gap-1 rounded-xl bg-secondary px-4 text-lg font-bold" onClick={() => { const el = document.getElementById("add-time"); addTime(el.value); el.value = ""; }}><Plus className="h-5 w-5" />加入</button>
          </div>
          {quick.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{quick.map(([l, t]) => <button key={l} type="button" className="rounded-full border-2 px-3 py-1 text-base" onClick={() => addTime(t)}>{l} {t}</button>)}</div>}
        </Field>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="開始日期"><input type="date" className={inputCls} value={value.start_date || ""} onChange={(e) => set({ start_date: e.target.value })} /></Field>
        <Field label="結束日期"><input type="date" className={inputCls} value={value.long_term ? "" : value.end_date || ""} disabled={value.long_term} onChange={(e) => set({ end_date: e.target.value })} /></Field>
      </div>
      <label className="flex min-h-[56px] items-center gap-3 rounded-2xl border-2 px-4 text-lg"><input type="checkbox" className="h-7 w-7" checked={!!value.long_term} onChange={(e) => set({ long_term: e.target.checked, end_date: e.target.checked ? null : value.end_date })} />長期用藥（沒有結束日期）</label>
      <p className="rounded-2xl bg-secondary p-3 text-lg"><b>預覽：</b>{describeSchedule(value) || "尚未設定"}</p>
    </div>
  );
}
