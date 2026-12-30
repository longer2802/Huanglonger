// 右側抽屜：物件設定、圖層、筆記、指標、型態、未來推演、提醒、資料、設定
import { useEffect, useState } from "react";
import { useApp, set, get, commit, touch, toast } from "../store/app";
import { Btn, Section, Field, NumIn, fmtP, fmtD } from "./kit";
import { I, TOOL_ICON, PatternIcon } from "./icons";
import { toolOf } from "../draw/tools";
import { PATTERNS, patternOf, evaluatePattern, DEFAULT_PARAMS } from "../draw/patterns";
import type { Drawing, Style } from "../draw/types";
import { INDICATORS, defOf, newIndicator } from "../indicators/registry";
import { chartRef } from "../chart/ChartView";
import { SIM_SINGLE, SIM_COMBO, type SimC } from "../lib/sim";
import { db, uid, type AlertDoc, type VersionDoc } from "../store/db";
import { addAlert, ALERT_KINDS, priceOfDrawing } from "../lib/alerts";
import { commitJudgement, saveVersion } from "../lib/persist";
import { loadDoc } from "../lib/load";

// ───────────── 物件設定
export function PropsPanel() {
  const selected = useApp((s) => s.selected);
  const drawings = useApp((s) => s.drawings);
  const layers = useApp((s) => s.layers);
  const d = drawings.find((x) => x.id === selected[0]);
  if (!d) return <p className="p-4 text-[13px] text-[var(--sub)]">點選圖上的物件後，可以在這裡修改顏色、線條、文字與延伸方式。</p>;
  const t = toolOf(d.kind);
  const up = (f: (x: Drawing) => Drawing) => commit(get().drawings.map((x) => (x.id === d.id ? f(structuredClone(x)) : x)));
  const st = (p: Partial<Style>) => up((x) => ({ ...x, style: { ...x.style, ...p } }));
  const meta = (p: Record<string, any>) => up((x) => ({ ...x, meta: { ...(x.meta ?? {}), ...p } }));
  const pat = d.kind === "pattern" ? patternOf(d.meta?.pattern) : undefined;
  const m = chartRef.current?.mapper();
  const ev = d.kind === "pattern" && m ? evaluatePattern(d, m) : null;
  const prm = { ...DEFAULT_PARAMS, ...(d.meta?.params ?? {}) };
  return (
    <div>
      <Section title={pat ? pat.name : t?.name ?? d.kind} right={<span className="text-[11px] text-[var(--sub)]">{selected.length > 1 ? `已選取 ${selected.length} 個` : ""}</span>}>
        <Field label="物件名稱"><input className="kinput" value={d.name ?? ""} placeholder={pat?.name ?? t?.name} onChange={(e) => up((x) => ({ ...x, name: e.target.value }))} /></Field>
        {["text", "note", "pin", "plabel", "dlabel", "line", "trendup", "trenddn", "hline", "support", "resist", "vline", "szone", "rzone", "hchannel"].includes(d.kind) && (
          <Field label="文字標籤"><textarea className="kinput min-h-[64px]" value={d.text ?? ""} onChange={(e) => up((x) => ({ ...x, text: e.target.value }))} data-testid="text-input" /></Field>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Field label="顏色"><input type="color" className="h-9 w-full rounded" value={d.style.color.slice(0, 7)} onChange={(e) => st({ color: e.target.value })} /></Field>
          <Field label={`透明度 ${Math.round(d.style.opacity * 100)}%`}><input type="range" min={0.1} max={1} step={0.05} value={d.style.opacity} onChange={(e) => st({ opacity: Number(e.target.value) })} className="w-full" /></Field>
          <Field label="粗細"><select className="kinput" value={d.style.width} onChange={(e) => st({ width: Number(e.target.value) })}>{[1, 1.5, 2, 3, 4, 6, 8, 12, 16].map((w) => <option key={w} value={w}>{w}px</option>)}</select></Field>
          <Field label="線條"><select className="kinput" value={d.style.dash} onChange={(e) => st({ dash: e.target.value as any })}><option value="solid">實線</option><option value="dash">虛線</option><option value="dot">點線</option></select></Field>
          <Field label="背景填色"><input type="color" className="h-9 w-full rounded" value={(d.style.fill ?? "#38bdf8").slice(0, 7)} onChange={(e) => st({ fill: e.target.value, fillOpacity: d.style.fillOpacity ?? 0.12 })} /></Field>
          <Field label={`填色透明度 ${Math.round((d.style.fillOpacity ?? 0) * 100)}%`}><input type="range" min={0} max={0.8} step={0.02} value={d.style.fillOpacity ?? 0} onChange={(e) => st({ fillOpacity: Number(e.target.value) })} className="w-full" /></Field>
        </div>
        <div className="flex flex-wrap gap-1">
          <Btn label="向左延伸" on={!!d.style.extendL} onClick={() => st({ extendL: !d.style.extendL })}>左延伸</Btn>
          <Btn label="向右延伸" on={!!d.style.extendR} onClick={() => st({ extendR: !d.style.extendR })}>右延伸</Btn>
          <Btn label="顯示價格" on={!!d.style.showPrice} onClick={() => st({ showPrice: !d.style.showPrice })}>顯示價格</Btn>
          <Btn label="鎖定" on={!!d.locked} onClick={() => up((x) => ({ ...x, locked: !x.locked }))}>{d.locked ? "已鎖定" : "鎖定"}</Btn>
        </div>
        <Field label="圖層">
          <select className="kinput" value={d.layer} onChange={(e) => up((x) => ({ ...x, layer: e.target.value }))} disabled={d.layer === "notes"}>
            {layers.filter((l) => l.kind === "chart").map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </Field>
        {d.pts.length > 0 && d.pts.length <= 8 && (
          <details className="mt-1 text-[12px] text-[var(--sub)]">
            <summary className="cursor-pointer">座標（日期＋價格）</summary>
            {d.pts.map((a, i) => <div key={i} className="tabnum">#{i + 1} {a.d}{a.o ? ` ${a.o > 0 ? "+" : ""}${a.o.toFixed(2)} 根` : ""}・{fmtP(a.p)}</div>)}
          </details>
        )}
      </Section>
      {pat && (
        <Section title="型態判定">
          {ev ? (
            <div className="space-y-1 text-[12px]">
              <div className="flex items-center gap-2"><span className="klabel">狀態</span><b data-testid="pattern-status" style={{ color: ev.status === "符合確認條件" ? "#22C55E" : ev.status === "符合失效條件" ? "#EF4444" : "var(--sel)" }}>{ev.status}</b>{ev.statusDate && <span>{ev.statusDate}</span>}</div>
              <div>頸線：{fmtP(ev.neckAt(ev.neckIdx[1]))}・型態高度：{fmtP(ev.height)}</div>
              {ev.diffPct != null && <div>兩{pat.bull ? "底" : "頂"}價差：{fmtP(ev.diff)}（{ev.diffPct.toFixed(2)}%）</div>}
              <div>理論測量目標：<b>{fmtP(ev.target)}</b>（只是型態計算，<b>不代表保證</b>）</div>
              <div>失效價位：{fmtP(ev.invalid)}</div>
              <p className="text-[11px] text-[var(--sub)]">{ev.formula}</p>
              {ev.notes.map((n, i) => <p key={i} className="text-[11px] text-[var(--sub)]">・{n}</p>)}
            </div>
          ) : (
            <p className="text-[12px] text-[var(--sub)]">這個型態目前只提供引導描繪，<b>沒有自動判定</b>確認或失效（開發中）。</p>
          )}
          {ev && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Field label="突破幅度（%）"><NumIn value={prm.breakPct} step={0.5} min={0} onChange={(v) => meta({ params: { ...prm, breakPct: v ?? 0 } })} /></Field>
              <Field label="確認交易日數"><NumIn value={prm.confirmDays} step={1} min={1} onChange={(v) => meta({ params: { ...prm, confirmDays: Math.max(1, Math.round(v ?? 1)) } })} /></Field>
              <Field label="量能倍數（0＝不檢查）"><NumIn value={prm.volMult} step={0.1} min={0} onChange={(v) => meta({ params: { ...prm, volMult: v ?? 0 } })} /></Field>
              <Field label="型態高度算法">
                <select className="kinput" value={prm.heightMode} onChange={(e) => meta({ params: { ...prm, heightMode: e.target.value } })}>
                  <option value="extreme">頸線－最低（高）點</option>
                  <option value="avg">頸線－兩底（頂）平均</option>
                </select>
              </Field>
              <p className="col-span-2 text-[11px] text-[var(--sub)]">{pat.bull ? "確認＝收盤價突破頸線" : "確認＝收盤價跌破頸線"}（加上突破幅度、連續天數與量能條件）；失效＝收盤價{pat.bull ? "跌破型態最低點" : "突破型態最高點"}。</p>
            </div>
          )}
        </Section>
      )}
      {["bull", "bear", "range"].includes(d.kind) && (
        <Section title="劇本內容">
          <div className="grid grid-cols-2 gap-2">
            <Field label="預期價格"><NumIn value={d.meta?.expectPrice} onChange={(v) => meta({ expectPrice: v })} /></Field>
            <Field label="預期日期"><input type="date" className="kinput" value={d.meta?.expectDate ?? ""} onChange={(e) => meta({ expectDate: e.target.value })} /></Field>
            <Field label="觀察期限"><input type="date" className="kinput" value={d.meta?.deadline ?? ""} onChange={(e) => meta({ deadline: e.target.value })} /></Field>
          </div>
          <Field label="判斷理由"><textarea className="kinput min-h-[52px]" value={d.meta?.reason ?? ""} onChange={(e) => meta({ reason: e.target.value })} /></Field>
          <Field label="確認條件"><textarea className="kinput min-h-[40px]" value={d.meta?.confirm ?? ""} onChange={(e) => meta({ confirm: e.target.value })} /></Field>
          <Field label="失效條件"><textarea className="kinput min-h-[40px]" value={d.meta?.invalid ?? ""} onChange={(e) => meta({ invalid: e.target.value })} /></Field>
          <p className="text-[11px] text-[var(--sub)]">劇本會保留原樣。真實行情更新後，新的K棒會直接疊在劇本上方，方便比較。</p>
        </Section>
      )}
      {d.kind === "simbar" && (
        <Section title="模擬K棒（非真實行情）">
          <div className="grid grid-cols-2 gap-2">
            <Field label="開盤"><NumIn value={d.meta?.o} onChange={(v) => meta({ o: v })} /></Field>
            <Field label="收盤"><NumIn value={d.pts[0]?.p} onChange={(v) => v != null && up((x) => ({ ...x, pts: [{ ...x.pts[0], p: v }] }))} /></Field>
            <Field label="最高"><NumIn value={d.meta?.h} onChange={(v) => meta({ h: v })} /></Field>
            <Field label="最低"><NumIn value={d.meta?.l} onChange={(v) => meta({ l: v })} /></Field>
            <Field label="成交量（股）"><NumIn value={d.meta?.v} step={1000} onChange={(v) => meta({ v })} /></Field>
          </div>
        </Section>
      )}
      <AlertCreator d={d} />
      <div className="flex gap-1 p-3">
        <Btn label="刪除" icon={<I.Trash2 size={16} />} onClick={() => { if (d.locked) return toast("物件已鎖定", "info"); commit(get().drawings.filter((x) => x.id !== d.id)); set({ selected: [] }); }}>刪除</Btn>
        <Btn label="隱藏" icon={<I.EyeOff size={16} />} onClick={() => { up((x) => ({ ...x, hidden: true })); set({ selected: [] }); }}>隱藏</Btn>
      </div>
    </div>
  );
}

function AlertCreator({ d }: { d: Drawing }) {
  const stock = useApp((s) => s.stock);
  const docId = useApp((s) => s.docId);
  const ok = ["hline", "support", "resist", "line", "trendup", "trenddn", "ray", "xline", "szone", "rzone", "hchannel", "channel", "pattern", "neck", "plabel"].includes(d.kind);
  const pr = priceOfDrawing(d);
  const zone = pr.p2 != null;
  const [kind, setKind] = useState(zone ? "enter" : "above");
  if (!ok || !stock || pr.p1 == null) return null;
  return (
    <Section title="建立觀察條件">
      <select className="kinput mb-2" value={kind} onChange={(e) => setKind(e.target.value)}>
        {Object.entries(ALERT_KINDS).filter(([k]) => (zone ? ["enter", "exit", "volup"] : ["above", "below", "near", "volup"]).includes(k)).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
      </select>
      <p className="mb-2 text-[11px] text-[var(--sub)]">價格：{fmtP(pr.p1)}{zone ? ` ～ ${fmtP(pr.p2)}` : ""}{d.kind === "pattern" ? "（頸線）" : ""}。{d.kind !== "hline" && !zone && d.kind !== "pattern" ? "斜線以最後一個點的價格計算。" : ""}只會在開啟 App 或更新行情時檢查，App 關閉時<b>不會</b>推播。</p>
      <Btn label="建立提醒" icon={<I.Bell size={15} />} onClick={async () => { await addAlert({ analysisId: docId ?? "", drawingId: d.id, market: stock.market, code: stock.code, name: stock.name, kind, price: pr.p1, price2: pr.p2 }); toast("已建立提醒", "ok"); }}>建立提醒</Btn>
    </Section>
  );
}

// ───────────── 圖層
export function LayersPanel() {
  const layers = useApp((s) => s.layers);
  const drawings = useApp((s) => s.drawings);
  const selected = useApp((s) => s.selected);
  const upL = (id: string, p: Partial<(typeof layers)[0]>) => { set({ layers: get().layers.map((l) => (l.id === id ? { ...l, ...p } : l)) }); touch(); };
  return (
    <div>
      <Section title="圖層" right={<Btn label="新增圖層" icon={<I.Plus size={15} />} onClick={() => { set({ layers: [...get().layers, { id: uid(), name: `圖層 ${get().layers.length + 1}`, kind: "chart", visible: true, locked: false }] }); touch(); }} />}>
        {layers.map((l) => (
          <div key={l.id} className="mb-1 flex items-center gap-1">
            <Btn label={l.visible ? "隱藏圖層" : "顯示圖層"} icon={l.visible ? <I.Eye size={16} /> : <I.EyeOff size={16} />} onClick={() => upL(l.id, { visible: !l.visible })} />
            <Btn label={l.locked ? "解除鎖定" : "鎖定圖層"} icon={l.locked ? <I.Lock size={16} /> : <I.LockOpen size={16} />} onClick={() => upL(l.id, { locked: !l.locked })} />
            <input className="kinput flex-1" value={l.name} onChange={(e) => upL(l.id, { name: e.target.value })} />
            <span className="w-8 text-right text-[11px] text-[var(--sub)]">{drawings.filter((d) => d.layer === l.id).length}</span>
          </div>
        ))}
        <p className="mt-2 text-[11px] text-[var(--sub)]">「便利貼」圖層固定在畫面位置；其他圖層的物件綁定日期與價格。</p>
      </Section>
      <Section title={`物件（${drawings.length}）`}>
        <div className="kscroll max-h-[45vh] overflow-auto">
          {[...drawings].reverse().map((d) => {
            const Ic = TOOL_ICON[d.kind] ?? I.Shapes;
            return (
              <div key={d.id} className={`flex items-center gap-1 rounded ${selected.includes(d.id) ? "bg-[var(--hover)]" : ""}`}>
                <button className="kbtn flex-1 justify-start" onClick={() => set({ selected: [d.id], panel: "props" })}>
                  <Ic size={15} />
                  <span className="truncate">{d.name || (d.kind === "pattern" ? patternOf(d.meta?.pattern)?.name : toolOf(d.kind)?.name) || d.kind}</span>
                  {d.group && <I.Group size={12} className="text-[var(--sub)]" />}
                </button>
                <Btn label={d.hidden ? "顯示" : "隱藏"} icon={d.hidden ? <I.EyeOff size={14} /> : <I.Eye size={14} />} onClick={() => commit(get().drawings.map((x) => (x.id === d.id ? { ...x, hidden: !x.hidden } : x)))} />
                <Btn label="刪除" icon={<I.Trash2 size={14} />} onClick={() => !d.locked && commit(get().drawings.filter((x) => x.id !== d.id))} />
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

// ───────────── 筆記與判斷
export function NotePanel() {
  const s = useApp();
  const [versions, setVersions] = useState<VersionDoc[]>([]);
  const refresh = () => s.docId && db.versions.where("analysisId").equals(s.docId).reverse().sortBy("createdAt").then(setVersions);
  useEffect(() => { refresh(); }, [s.docId]);
  const upd = (p: Partial<typeof s>) => { set(p as any); touch(); };
  const H = [5, 10, 20, 60];
  return (
    <div>
      <Section title="分析筆記">
        <Field label="分析圖名稱"><input className="kinput" value={s.title} onChange={(e) => upd({ title: e.target.value })} data-testid="title-input" /></Field>
        <Field label="筆記"><textarea className="kinput min-h-[120px]" value={s.note} onChange={(e) => upd({ note: e.target.value })} placeholder="你的觀察、理由、要注意的事…" data-testid="note-input" /></Field>
        <Field label="型態分類">
          <select className="kinput" value={s.pattern} onChange={(e) => upd({ pattern: e.target.value })}>
            <option value="">（未分類）</option>
            {PATTERNS.map((p) => <option key={p.key} value={p.name}>{p.name}</option>)}
            <option value="趨勢">趨勢</option>
            <option value="突破">突破</option>
            <option value="其他">其他</option>
          </select>
        </Field>
        <Field label="標籤（以逗號分隔）"><input className="kinput" value={s.tags.join("，")} onChange={(e) => upd({ tags: e.target.value.split(/[,，]/).map((t) => t.trim()).filter(Boolean) })} /></Field>
      </Section>
      <Section title="判斷與驗證設定">
        <div className="mb-2 flex gap-1">
          {([["up", "看多"], ["down", "看空"], ["flat", "盤整"]] as const).map(([k, n]) => <Btn key={k} label={n} on={s.direction === k} onClick={() => upd({ direction: s.direction === k ? "" : k })}>{n}</Btn>)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="觀察價格"><NumIn value={s.watchPrice} onChange={(v) => upd({ watchPrice: v })} /></Field>
          <Field label="目標價格"><NumIn value={s.targetPrice} onChange={(v) => upd({ targetPrice: v })} /></Field>
          <Field label="失效價格"><NumIn value={s.stopPrice} onChange={(v) => upd({ stopPrice: v })} /></Field>
          <Field label="驗證期限（交易日）">
            <div className="flex gap-1">
              <select className="kinput" value={H.includes(s.horizon ?? 0) ? s.horizon : ""} onChange={(e) => upd({ horizon: e.target.value ? Number(e.target.value) : undefined })}>
                <option value="">自訂</option>
                {H.map((h) => <option key={h} value={h}>{h} 日</option>)}
              </select>
              <NumIn value={s.horizon} step={1} min={1} onChange={(v) => upd({ horizon: v ? Math.round(v) : undefined })} />
            </div>
          </Field>
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          <Btn label="正式提交判斷" icon={<I.Check size={15} />} className="on" disabled={!s.direction || !s.horizon} onClick={async () => { await commitJudgement(); refresh(); }} data-testid="commit">正式提交判斷</Btn>
          <Btn label="另存版本" icon={<I.History size={15} />} onClick={async () => { await saveVersion(`手動版本 ${new Date().toLocaleString("zh-TW", { hour12: false })}`); refresh(); }}>另存版本</Btn>
        </div>
        <p className="mt-1 text-[11px] text-[var(--sub)]">提交後會保存一份<b>不能修改</b>的原始版本，之後的修改都另存新版本。驗證只使用分析截止日之後的行情。</p>
      </Section>
      <Section title={`版本紀錄（${versions.length}）`}>
        {versions.map((v) => (
          <div key={v.id} className="mb-1 flex items-center gap-1 text-[12px]">
            {v.committed ? <I.Lock size={13} className="text-[var(--sel)]" /> : <I.History size={13} className="text-[var(--sub)]" />}
            <span className="flex-1 truncate">{v.label}</span>
            <span className="text-[11px] text-[var(--sub)]">{fmtD(v.createdAt)}</span>
            <Btn label="載入此版本" tip="把這個版本的內容載入成目前的編輯內容（版本本身不會被修改）" icon={<I.ArchiveRestore size={14} />} onClick={() => { const snap = structuredClone(v.snapshot); snap.id = s.docId ?? snap.id; loadDoc(snap); touch(); toast("已載入版本內容", "ok"); }} />
          </div>
        ))}
        {!versions.length && <p className="text-[12px] text-[var(--sub)]">還沒有版本。</p>}
      </Section>
    </div>
  );
}

// ───────────── 技術指標
export function IndicatorsPanel() {
  const list = useApp((s) => s.indicators);
  const upd = (id: string, f: (c: (typeof list)[0]) => (typeof list)[0]) => { set({ indicators: get().indicators.map((c) => (c.id === id ? f({ ...c }) : c)) }); touch(); };
  const [add, setAdd] = useState("");
  return (
    <div>
      <Section title="新增指標">
        <div className="flex gap-1">
          <select className="kinput" value={add} onChange={(e) => setAdd(e.target.value)} data-testid="ind-select">
            <option value="">選擇指標…</option>
            <optgroup label="主圖">{INDICATORS.filter((d) => d.pane === "main").map((d) => <option key={d.type} value={d.type}>{d.name}</option>)}</optgroup>
            <optgroup label="副圖">{INDICATORS.filter((d) => d.pane === "sub").map((d) => <option key={d.type} value={d.type}>{d.name}</option>)}</optgroup>
          </select>
          <Btn label="加入" icon={<I.Plus size={15} />} disabled={!add} onClick={() => { set({ indicators: [...get().indicators, newIndicator(add)] }); touch(); setAdd(""); }} data-testid="ind-add">加入</Btn>
        </div>
        <p className="mt-2 text-[11px] text-[var(--sub)]">所有指標都依載入的真實日K（或週K、月K）計算；資料不足的暖機期間不顯示數值。</p>
      </Section>
      {list.map((c) => {
        const def = defOf(c.type);
        if (!def) return null;
        return (
          <Section key={c.id} title={def.name} right={
            <div className="flex">
              <Btn label={c.visible ? "隱藏" : "顯示"} icon={c.visible ? <I.Eye size={15} /> : <I.EyeOff size={15} />} onClick={() => upd(c.id, (x) => ({ ...x, visible: !x.visible }))} />
              <Btn label="移除" icon={<I.Trash2 size={15} />} onClick={() => { set({ indicators: get().indicators.filter((x) => x.id !== c.id) }); touch(); }} />
            </div>
          }>
            <div className="grid grid-cols-3 gap-2">
              {def.params.map((p, i) => (
                <Field key={i} label={p.name}><NumIn value={c.params[i]} step={p.step ?? 1} min={p.min} max={p.max} onChange={(v) => upd(c.id, (x) => { const ps = [...x.params]; ps[i] = Math.min(p.max, Math.max(p.min, v ?? p.def)); return { ...x, params: ps }; })} /></Field>
              ))}
            </div>
            <div className="flex flex-wrap gap-1">
              {c.colors.map((col, i) => <input key={i} type="color" className="h-7 w-9 rounded" value={col.slice(0, 7)} title="線條顏色" onChange={(e) => upd(c.id, (x) => { const cs = [...x.colors]; cs[i] = e.target.value; return { ...x, colors: cs }; })} />)}
            </div>
            {def.note && <p className="mt-1 text-[11px] text-[var(--sel)]">{def.note}</p>}
          </Section>
        );
      })}
    </div>
  );
}

// ───────────── 技術型態
export function PatternsPanel() {
  const tool = useApp((s) => s.tool);
  const pp = useApp((s) => s.pendingPattern);
  return (
    <Section title="技術型態工具">
      <p className="mb-2 text-[11px] text-[var(--sub)]">選擇型態後依照下方提示點選轉折點。W底、M頭、頭肩、三重頂底會自動畫頸線、計算高度與理論目標，並依明確規則判斷狀態；其他型態只提供描繪。</p>
      <div className="grid grid-cols-3 gap-1.5">
        {PATTERNS.map((p) => (
          <button key={p.key} className={`kbtn h-auto flex-col py-2 ${tool === "pattern" && pp === p.key ? "on" : ""}`} title={p.guide.join(" → ")} onClick={() => set({ tool: "pattern", pendingPattern: p.key })} data-testid={`pattern-${p.key}`}>
            <span style={{ color: p.bull === true ? "var(--up)" : p.bull === false ? "var(--down)" : "var(--brand)" }}><PatternIcon pts={p.icon} /></span>
            <span className="text-[11px]">{p.name}</span>
            {p.evalKind !== "none" && <span className="text-[9px] text-[var(--sub)]">自動判定</span>}
          </button>
        ))}
      </div>
    </Section>
  );
}

// ───────────── 未來推演＋模擬K棒
export function SimPanel() {
  const hidden = useApp((s) => s.scenarioHidden);
  const drawings = useApp((s) => s.drawings);
  const fb = useApp((s) => s.settings.futureBars);
  const tool = useApp((s) => s.tool);
  const addSim = (cs: SimC[], label: string) => {
    const m = chartRef.current?.mapper();
    const st = get();
    if (!m || !st.bars.length) return;
    const ref = st.bars.slice(-20);
    const u = ref.reduce((a, b) => a + (b.high - b.low), 0) / ref.length / 2 || st.bars[st.bars.length - 1].close * 0.01;
    const sims = st.drawings.filter((d) => d.kind === "simbar");
    let startI = m.last + 1;
    let prev = st.bars[st.bars.length - 1].close;
    for (const d of sims) {
      const i = m.anchorIdx(d.pts[0]);
      if (i >= startI) { startI = Math.round(i) + 1; prev = d.pts[0].p; }
    }
    const vol = st.bars[st.bars.length - 1].volume;
    const g = uid();
    const add: Drawing[] = cs.map((c, k) => {
      const base = prev;
      const o = base + c.o * u, cl = base + c.c * u;
      prev = cl;
      return { id: uid(), kind: "simbar", layer: "sim", pts: [m.idxAnchor(startI + k, cl)], style: { color: "#94A3B8", width: 1, opacity: 1, dash: "dash" }, createdAt: Date.now(), group: cs.length > 1 ? g : undefined, meta: { o, h: base + c.h * u, l: base + c.l * u, v: vol, label: k === 0 ? `${label}（模擬）` : "" } };
    });
    commit([...st.drawings, ...add]);
  };
  return (
    <div>
      <Section title="未來走勢劇本">
        <div className="flex flex-wrap gap-1">
          {(["bull", "bear", "range"] as const).map((k) => {
            const Ic = TOOL_ICON[k];
            return <Btn key={k} label={toolOf(k)!.name} on={tool === k} icon={<Ic size={16} />} onClick={() => set({ tool: k })} data-testid={`tool-${k}`}>{toolOf(k)!.name}</Btn>;
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {(["bull", "bear", "range"] as const).map((k) => (
            <Btn key={k} label={`${hidden[k] ? "顯示" : "隱藏"}${toolOf(k)!.name}`} on={!hidden[k]} icon={hidden[k] ? <I.EyeOff size={14} /> : <I.Eye size={14} />} onClick={() => set({ scenarioHidden: { ...hidden, [k]: !hidden[k] } })}>{toolOf(k)!.name.slice(0, 2)}（{drawings.filter((d) => d.kind === k).length}）</Btn>
          ))}
        </div>
        <Field label={`右側未來空白區：${fb} 根`}><input type="range" min={5} max={150} value={fb} onChange={(e) => set({ settings: { ...get().settings, futureBars: Number(e.target.value) } })} className="w-full" /></Field>
        <p className="text-[11px] text-[var(--sub)]">劇本點位以「最後已知交易日＋第幾根交易日」儲存。行情更新後，原本的劇本保持不動，真實K棒會疊在上面讓你比較。點選劇本可填寫預期價格、日期、理由、確認與失效條件。</p>
      </Section>
      <Section title="模擬K棒（不會改動真實行情）">
        <p className="mb-2 text-[11px] text-[var(--sub)]">新增的K棒放在最新K棒右側的「模擬K棒」圖層，以虛線框標示。大小以最近 20 根的平均波幅換算。也可以用左側「模擬K棒」工具直接點選位置。</p>
        <div className="klabel mb-1">單根K棒</div>
        <div className="mb-2 flex flex-wrap gap-1">{SIM_SINGLE.map((s) => <Btn key={s.key} label={s.name} onClick={() => addSim([s.c], s.name)} data-testid={`sim-${s.key}`}>{s.name}</Btn>)}</div>
        <div className="klabel mb-1">組合範本</div>
        <div className="flex flex-wrap gap-1">{SIM_COMBO.map((s) => <Btn key={s.key} label={s.name} onClick={() => addSim(s.cs, s.name)}>{s.name}</Btn>)}</div>
        <div className="mt-2 flex gap-1">
          <Btn label="模擬K棒工具" on={tool === "simbar"} icon={<I.Plus size={15} />} onClick={() => set({ tool: "simbar" })}>點選放置</Btn>
          <Btn label="清除全部模擬K棒" icon={<I.Trash2 size={15} />} onClick={() => commit(get().drawings.filter((d) => d.kind !== "simbar"))}>清除模擬K棒</Btn>
        </div>
        <p className="mt-2 text-[11px] text-[var(--sub)]">獨立的空白K線畫布：<b>開發中</b>。</p>
      </Section>
    </div>
  );
}

// ───────────── 提醒
export function AlertsPanel() {
  const [list, setList] = useState<AlertDoc[]>([]);
  const refresh = () => db.alerts.toArray().then((l) => setList(l.sort((a, b) => b.createdAt - a.createdAt)));
  useEffect(() => { refresh(); }, []);
  return (
    <Section title="價格提醒">
      <p className="mb-2 text-[11px] text-[var(--sel)]">提醒只在「開啟 App、載入或更新該檔股票行情」時檢查並顯示在站內。目前沒有背景排程，App 關閉時不會推播通知。</p>
      <p className="mb-2 text-[11px] text-[var(--sub)]">建立方式：點選圖上的水平線、趨勢線、通道、支撐壓力區或型態，在物件設定中選「建立觀察條件」。</p>
      {list.map((a) => (
        <div key={a.id} className="kcard mb-2 p-2 text-[12px]">
          <div className="flex items-center gap-1">
            <b className="flex-1">{a.code} {a.name}</b>
            <Btn label={a.active ? "暫停" : "啟用"} icon={a.active ? <I.Bell size={14} /> : <I.Pause size={14} />} onClick={async () => { await db.alerts.update(a.id, { active: !a.active }); refresh(); }} />
            <Btn label="刪除" icon={<I.Trash2 size={14} />} onClick={async () => { await db.alerts.delete(a.id); refresh(); }} />
          </div>
          <div>{ALERT_KINDS[a.kind]} {fmtP(a.price)}{a.price2 != null && a.price2 !== a.price ? ` ～ ${fmtP(a.price2)}` : ""}</div>
          <div className="text-[11px] text-[var(--sub)]">最後檢查：{a.lastCheckedDate ?? "尚未檢查"}</div>
          {(a.triggered ?? []).slice(-5).reverse().map((t, i) => <div key={i} className="text-[11px] text-[var(--sel)]">・{t.msg}</div>)}
        </div>
      ))}
      {!list.length && <p className="text-[12px] text-[var(--sub)]">還沒有提醒。</p>}
    </Section>
  );
}
