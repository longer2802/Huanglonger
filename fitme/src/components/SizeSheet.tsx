/**
 * 尺寸推薦：尺寸表（貼上文字／手動輸入；截圖 OCR 屬第三階段）→ 確認 → 計算 → 視覺化結果。
 */
import { ClipboardPaste, Minus, Plus, ScanText } from "lucide-react";
import { useMemo, useState } from "react";
import { parseChartText } from "../lib/chartText";
import { DISCLAIMER, kindFields, recommend, type FieldResult, type FitStatus } from "../lib/sizing";
import type { BodyProfile, ChartKey, Garment, MeasureType, Preference, SizeChart, Stretch, Cut } from "../lib/types";
import { CHART_LABEL, CUT_LABEL, MEASURE_LABEL, PREF_LABEL, STRETCH_LABEL, layerOf } from "../lib/types";
import { Seg, Sheet } from "./ui";

const COLOR: Record<FitStatus, string> = { green: "#3F9A5E", yellow: "#E0A526", red: "#D94A3D", grey: "#A8A29E" };
const BG: Record<FitStatus, string> = { green: "bg-green-50 text-green-800", yellow: "bg-amber-50 text-amber-800", red: "bg-red-50 text-red-700", grey: "bg-stone-100 text-stone-500" };

export function emptyChart(kind: "top" | "bottom"): SizeChart {
  return { unit: "cm", measureType: "garmentFlat", stretch: "none", cut: "regular", confirmed: false, columns: kindFields(kind), rows: ["S", "M", "L", "XL"].map((size) => ({ size, values: {} })) };
}

/** 人體示意圖，各部位依結果上色 */
export function FitFigure({ fields, kind }: { fields: FieldResult[]; kind: "top" | "bottom" }) {
  const c = (k: ChartKey) => COLOR[fields.find((f) => f.key === k)?.status ?? "grey"];
  return (
    <svg viewBox="0 0 120 220" className="h-52 w-auto shrink-0" role="img" aria-label="尺寸符合程度示意圖">
      <g fill="#F1EEE6" stroke="#CFC8B8">
        <circle cx="60" cy="18" r="12" />
        <path d="M40 36 q20 -7 40 0 l11 6 q4 2 5 8 l5 52 l-7 2 l-8 -45 l-2 36 l3 7 l-4 98 l-12 0 l-5 -84 l-4 0 l-5 84 l-12 0 l-4 -98 l3 -7 l-2 -36 l-8 45 l-7 -2 l5 -52 q1 -6 5 -8z" />
      </g>
      <g fill="none" strokeLinecap="round" strokeWidth="5" opacity=".9">
        {kind === "top" ? (
          <>
            <line x1="38" y1="40" x2="82" y2="40" stroke={c("shoulder")} />
            <line x1="38" y1="58" x2="82" y2="58" stroke={c("chest")} />
            <line x1="100" y1="36" x2="100" y2="100" stroke={c("length")} strokeWidth="3" />
          </>
        ) : (
          <>
            <line x1="42" y1="80" x2="78" y2="80" stroke={c("waist")} />
            <line x1="38" y1="98" x2="82" y2="98" stroke={c("hip")} />
            <line x1="40" y1="118" x2="58" y2="118" stroke={c("thigh")} />
            <line x1="22" y1="82" x2="22" y2="206" stroke={c("outseam")} strokeWidth="3" />
            <line x1="60" y1="110" x2="60" y2="206" stroke={c("inseam")} strokeWidth="3" />
          </>
        )}
      </g>
    </svg>
  );
}

export default function SizeSheet({ garment, profile, onClose, onSave }: { garment: Garment; profile: BodyProfile; onClose: () => void; onSave: (g: Garment) => void }) {
  const kind = layerOf(garment.category);
  const [chart, setChart] = useState<SizeChart>(garment.chart ?? emptyChart(kind));
  const [pref, setPref] = useState<Preference>(profile.preference);
  const [text, setText] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [pasteErr, setPasteErr] = useState<string | null>(null);
  const set = (p: Partial<SizeChart>) => setChart((c) => ({ ...c, ...p, confirmed: p.confirmed ?? false }));
  const fields = kindFields(kind);
  const result = useMemo(() => recommend(chart, profile, kind, pref), [chart, profile, kind, pref]);

  const applyText = () => {
    const p = parseChartText(text);
    if (!p) return setPasteErr("看不懂這段文字。請確認有尺寸（S、M、L…）與部位名稱（胸圍、腰圍…），或改用手動輸入。");
    setPasteErr(null);
    setNotes(p.notes);
    const columns = [...new Set([...fields.filter((k) => p.chart.columns.includes(k)), ...p.chart.columns.filter((k) => !fields.includes(k))])];
    set({ ...p.chart, columns: columns.length ? columns : fields });
  };
  const cell = (i: number, k: ChartKey, v: string) => set({ rows: chart.rows.map((r, j) => (j === i ? { ...r, values: { ...r.values, [k]: v } } : r)) });
  const save = (c = chart) => onSave({ ...garment, chart: c, recommended: result.status === "ok" ? result.best!.size : undefined });

  return (
    <Sheet title={`尺寸推薦｜${garment.name}`} onClose={() => (save(), onClose())}>
      <div className="space-y-4">
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-forest-800">1. 匯入賣家尺寸表</h3>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost" disabled title="第三階段：Tesseract.js 本機 OCR">
              <ScanText className="h-4 w-4" /> 截圖辨識（下一階段）
            </button>
            <button className="btn-soft" onClick={() => document.getElementById("chart-text")?.focus()}>
              <ClipboardPaste className="h-4 w-4" /> 貼上文字
            </button>
          </div>
          <textarea id="chart-text" aria-label="貼上尺寸表文字" className="field h-24 py-2 text-sm" placeholder={"例如：\n尺寸 肩寬 胸寬 衣長\nM 44 50 68\nL 46 53 71"} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn-ghost w-full" disabled={!text.trim()} onClick={applyText}>解析文字到下方表格</button>
          {pasteErr ? <p role="alert" className="text-xs text-red-600">{pasteErr}</p> : null}
          {notes.length ? <ul className="list-disc pl-5 text-xs text-amber-800">{notes.map((n) => <li key={n}>{n}</li>)}</ul> : null}
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-bold text-forest-800">2. 確認數據（可直接修改）</h3>
          <label className="block">
            <span className="label">尺寸表量法</span>
            <select className="field" aria-label="尺寸表量法" value={chart.measureType} onChange={(e) => set({ measureType: e.target.value as MeasureType })}>
              {(Object.keys(MEASURE_LABEL) as MeasureType[]).map((m) => <option key={m} value={m}>{MEASURE_LABEL[m]}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="label">單位</span>
              <select className="field" aria-label="單位" value={chart.unit} onChange={(e) => set({ unit: e.target.value as "cm" | "inch" })}>
                <option value="cm">公分</option>
                <option value="inch">英吋</option>
              </select>
            </label>
            <label className="block">
              <span className="label">布料彈性</span>
              <select className="field" aria-label="布料彈性" value={chart.stretch} onChange={(e) => set({ stretch: e.target.value as Stretch })}>
                {(Object.keys(STRETCH_LABEL) as Stretch[]).map((s) => <option key={s} value={s}>{STRETCH_LABEL[s]}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">商品版型</span>
              <select className="field" aria-label="商品版型" value={chart.cut} onChange={(e) => set({ cut: e.target.value as Cut })}>
                {(Object.keys(CUT_LABEL) as Cut[]).map((s) => <option key={s} value={s}>{CUT_LABEL[s]}</option>)}
              </select>
            </label>
          </div>
          <p className="text-[11px] text-slate-400">{chart.measureType === "garmentFlat" ? "平量：胸圍、腰圍、臀圍、大腿圍會乘以 2 換成完整圍度；肩寬與長度不乘。" : chart.measureType === "body" ? "人體適用尺寸：直接和您的身體量測比較，不加鬆量。" : "完整圍度：直接用表上的數字。"}</p>
          <div className="flex flex-wrap gap-1.5" aria-label="尺寸表欄位">
            {fields.map((k) => {
              const on = chart.columns.includes(k);
              return (
                <button key={k} aria-pressed={on} onClick={() => set({ columns: on ? chart.columns.filter((x) => x !== k) : [...chart.columns, k] })} className={`chip min-h-[32px] border px-2.5 ${on ? "border-forest-600 bg-forest-50 text-forest-800" : "border-slate-300 bg-white text-slate-400"}`}>
                  {on ? "✓ " : "＋"}{CHART_LABEL[k]}
                </button>
              );
            })}
          </div>
          <div className="overflow-x-auto rounded-xl border border-cream-200 bg-white">
            <table className="w-full text-sm" aria-label="尺寸表">
              <thead className="bg-cream-100 text-xs text-slate-500">
                <tr>
                  <th className="px-1 py-1.5">尺寸</th>
                  {chart.columns.map((k) => <th key={k} className="whitespace-nowrap px-1 py-1.5">{CHART_LABEL[k]}</th>)}
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {chart.rows.map((r, i) => (
                  <tr key={i} className="border-t border-cream-200">
                    <td className="p-1"><input className="h-9 w-14 rounded-lg border border-slate-200 px-1.5 text-center font-bold" aria-label={`第 ${i + 1} 列尺寸`} value={r.size} onChange={(e) => set({ rows: chart.rows.map((x, j) => (j === i ? { ...x, size: e.target.value } : x)) })} /></td>
                    {chart.columns.map((k) => (
                      <td key={k} className="p-1"><input className="num h-9 w-16 rounded-lg border border-slate-200 px-1.5 text-center" inputMode="decimal" aria-label={`${r.size || i + 1} ${CHART_LABEL[k]}`} value={r.values[k] ?? ""} onChange={(e) => cell(i, k, e.target.value)} /></td>
                    ))}
                    <td><button className="flex h-9 w-8 items-center justify-center text-slate-400" aria-label={`刪除 ${r.size}`} onClick={() => set({ rows: chart.rows.filter((_, j) => j !== i) })}><Minus className="h-4 w-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="btn-ghost w-full" onClick={() => set({ rows: [...chart.rows, { size: "", values: {} }] })}><Plus className="h-4 w-4" /> 新增尺寸</button>
          <label className="flex items-start gap-2 rounded-xl bg-white p-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-forest-600" checked={chart.confirmed} onChange={(e) => setChart({ ...chart, confirmed: e.target.checked })} />
            <span>我已確認表格數字、單位與量法（{MEASURE_LABEL[chart.measureType]}）都正確</span>
          </label>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-bold text-forest-800">3. 推薦結果</h3>
          <Seg label="這次的穿搭偏好" value={pref} onChange={setPref} options={(Object.keys(PREF_LABEL) as Preference[]).map((p) => [p, PREF_LABEL[p].replace(" Oversize", "")])} />
          <Result result={result} kind={kind} />
          <p className="rounded-xl bg-cream-200/60 p-3 text-[11px] leading-relaxed text-slate-500">{DISCLAIMER}</p>
        </section>
      </div>
    </Sheet>
  );
}

function Result({ result, kind }: { result: ReturnType<typeof recommend>; kind: "top" | "bottom" }) {
  const pct = Math.round(result.completeness * 100);
  return (
    <div className="space-y-3" aria-live="polite">
      <p className="text-xs text-slate-500">資料完整程度：<b className="num">{pct}%</b>（可比較 {result.compared.length} / {kindFields(kind).length} 個部位）</p>
      {result.status !== "ok" ? (
        <div role="alert" className={`rounded-2xl p-4 text-sm ${result.status === "noFit" ? "bg-red-50 text-red-800" : "bg-stone-100 text-stone-600"}`}>
          <b>{result.status === "noFit" ? "沒有合適尺寸" : "資料不足"}</b>
          <p className="mt-1">{result.message}</p>
        </div>
      ) : null}
      {result.best ? (
        <div className="card flex gap-3" aria-label="推薦尺寸卡片">
          <FitFigure fields={result.best.fields} kind={kind} />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500">推薦尺寸</p>
            <p className="text-4xl font-black text-forest-800" data-testid="best-size">{result.best.size}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {result.best.fields.map((f) => (
                <li key={f.key} className="flex items-center gap-1.5" title={f.detail}>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR[f.status] }} />
                  {CHART_LABEL[f.key]}：<b className={f.status === "grey" ? "text-stone-400" : ""}>{f.word}</b>
                </li>
              ))}
              <li className="pt-1 text-xs text-slate-500">整體版型：<b className="text-slate-700">{result.best.overall}</b></li>
            </ul>
          </div>
        </div>
      ) : null}
      {result.sizes.length ? (
        <div className="space-y-1.5">
          {result.sizes.map((s) => {
            const tag = s === result.best ? "推薦" : s === result.alternative ? "備選" : s.excluded ? "不建議" : "可考慮";
            return (
              <details key={s.size} className="rounded-xl border border-cream-200 bg-white px-3 py-2">
                <summary className="flex cursor-pointer items-center gap-2 text-sm">
                  <b className="w-10">{s.size}</b>
                  <span className={`chip ${tag === "推薦" ? "bg-forest-600 text-white" : tag === "備選" ? "bg-forest-100 text-forest-800" : tag === "不建議" ? "bg-red-100 text-red-700" : "bg-cream-200 text-slate-600"}`}>{tag}</span>
                  <span className="truncate text-xs text-slate-500">{s.excluded ? s.reasons[0] : s.overall}</span>
                </summary>
                <ul className="mt-2 space-y-1">
                  {s.fields.map((f) => (
                    <li key={f.key} className={`rounded-lg px-2 py-1 text-xs ${BG[f.status]}`}>
                      <b>{CHART_LABEL[f.key]}・{f.word}</b>　{f.detail}
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
          <p className="flex flex-wrap gap-3 pt-1 text-[11px] text-slate-500">
            {(["green", "yellow", "red", "grey"] as FitStatus[]).map((s) => (
              <span key={s} className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR[s] }} />{{ green: "符合設定", yellow: "可能偏鬆或偏緊", red: "尺寸不足／不符", grey: "資料不足" }[s]}</span>
            ))}
          </p>
        </div>
      ) : null}
    </div>
  );
}
