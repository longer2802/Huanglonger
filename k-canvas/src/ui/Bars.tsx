// 第二排工具列、左側工具列、底部工具列
import { useState } from "react";
import { useApp, set, get, undo, redo, commit, toast, type ChartType, type Range } from "../store/app";
import { switchTf, openStock } from "../lib/load";
import { TOOLS, GROUP_NAMES, toolOf, type ToolDef } from "../draw/tools";
import { Btn } from "./kit";
import { I, TOOL_ICON } from "./icons";
import { uid } from "../store/db";
import { saveNow } from "../lib/persist";
import type { Drawing } from "../draw/types";

const panelBtn = (k: ReturnType<typeof get>["panel"]) => () => set({ panel: get().panel === k ? "" : k });

export function SecondBar() {
  const tf = useApp((s) => s.tf);
  const range = useApp((s) => s.range);
  const chartType = useApp((s) => s.chartType);
  const panel = useApp((s) => s.panel);
  const penOnly = useApp((s) => s.settings.penOnly);
  const replay = useApp((s) => s.replay);
  const stock = useApp((s) => s.stock);
  const customFrom = useApp((s) => s.customFrom);
  const customTo = useApp((s) => s.customTo);
  return (
    <div className="hscroll flex h-11 shrink-0 items-center gap-0.5 border-b border-[var(--line)] bg-[var(--bg)] px-2 [@media(pointer:coarse)]:h-[52px]">
      {(["D", "W", "M"] as const).map((k) => (
        <Btn key={k} label={k === "D" ? "日K" : k === "W" ? "週K" : "月K"} on={tf === k} onClick={() => switchTf(k)} data-testid={`tf-${k}`}>{k === "D" ? "日K" : k === "W" ? "週K" : "月K"}</Btn>
      ))}
      <span className="ksep" />
      <select className="kinput w-auto" value={range} aria-label="期間" title="期間" onChange={(e) => { const r = e.target.value as Range; set({ range: r }); if (stock && r !== "custom") openStock(stock, { range: r }); }}>
        {(["1M", "3M", "6M", "1Y", "3Y", "5Y", "custom"] as Range[]).map((r) => (
          <option key={r} value={r}>{({ "1M": "近1個月", "3M": "近3個月", "6M": "近半年", "1Y": "近1年", "3Y": "近3年", "5Y": "近5年", custom: "自訂日期" } as const)[r]}</option>
        ))}
      </select>
      {range === "custom" && (
        <>
          <input type="date" className="kinput w-auto" value={customFrom} onChange={(e) => set({ customFrom: e.target.value })} aria-label="開始日期" />
          <input type="date" className="kinput w-auto" value={customTo} onChange={(e) => set({ customTo: e.target.value })} aria-label="結束日期" />
          <Btn label="套用日期" onClick={() => stock && customFrom && openStock(stock, { range: "custom" })}>套用</Btn>
        </>
      )}
      <select className="kinput w-auto" value={chartType} aria-label="K線樣式" title="K線樣式" onChange={(e) => set({ chartType: e.target.value as ChartType, dirty: get().dirty + 1 })}>
        <option value="candle">標準K線</option>
        <option value="hollow">空心K線</option>
        <option value="ohlc">美國線</option>
        <option value="line">折線圖</option>
        <option value="ha">平均K線</option>
      </select>
      <span className="ksep" />
      <Btn label="技術指標" on={panel === "indicators"} icon={<I.Activity size={16} />} onClick={panelBtn("indicators")}>指標</Btn>
      <Btn label="型態工具" on={panel === "patterns"} icon={<I.Shapes size={16} />} onClick={panelBtn("patterns")}>型態</Btn>
      <Btn label="手繪模式" tip={penOnly ? "目前：只有觸控筆／滑鼠可以畫，手指負責平移縮放" : "目前：手指、觸控筆、滑鼠都可以畫"} on={penOnly} icon={<I.PenTool size={16} />} onClick={() => set({ settings: { ...get().settings, penOnly: !penOnly } })}>{penOnly ? "僅觸控筆" : "手指可畫"}</Btn>
      <Btn label="未來推演" on={panel === "sim"} icon={<I.Telescope size={16} />} onClick={panelBtn("sim")}>未來推演</Btn>
      <Btn label="歷史回放" on={!!replay?.on || panel === "review"} icon={<I.History size={16} />} onClick={panelBtn("review")}>回放／驗證</Btn>
      <Btn label="圖層" on={panel === "layers"} icon={<I.Layers size={16} />} onClick={panelBtn("layers")}>圖層</Btn>
      <Btn label="分析筆記" on={panel === "note"} icon={<I.NotebookPen size={16} />} onClick={panelBtn("note")}>筆記</Btn>
      <Btn label="我的分析圖庫" on={panel === "library"} icon={<I.Library size={16} />} onClick={panelBtn("library")}>圖庫</Btn>
      <Btn label="價格提醒" on={panel === "alerts"} icon={<I.Bell size={16} />} onClick={panelBtn("alerts")}>提醒</Btn>
      <Btn label="資料來源與匯入" on={panel === "data"} icon={<I.Database size={16} />} onClick={panelBtn("data")}>資料</Btn>
    </div>
  );
}

export function ToolRail() {
  const tool = useApp((s) => s.tool);
  const fav = useApp((s) => s.settings.favTools);
  const [open, setOpen] = useState<ToolDef["group"] | "">("");
  const [collapsed, setCollapsed] = useState(false);
  const pick = (k: string) => {
    set({ tool: k, pendingPattern: "" });
    setOpen("");
  };
  const toggleFav = (k: string) => {
    const s = get().settings;
    set({ settings: { ...s, favTools: s.favTools.includes(k) ? s.favTools.filter((x) => x !== k) : [...s.favTools, k] } });
  };
  const groups: ToolDef["group"][] = ["base", "trend", "adv", "measure", "future"];
  const gIcon: Record<string, any> = { base: I.Brush, trend: I.TrendingUp, adv: I.Spline, measure: I.Ruler, future: I.Telescope };
  if (collapsed)
    return (
      <div className="flex w-10 shrink-0 flex-col items-center border-r border-[var(--line)] bg-[var(--panel)] py-1">
        <Btn label="展開工具列" icon={<I.PanelLeftOpen size={17} />} onClick={() => setCollapsed(false)} />
      </div>
    );
  return (
    <nav className="relative flex w-12 shrink-0 flex-col items-center gap-0.5 border-r border-[var(--line)] bg-[var(--panel)] py-1" aria-label="繪圖工具">
      <div className="kscroll flex w-full flex-1 flex-col items-center gap-0.5 overflow-y-auto overflow-x-hidden">
        {fav.map((k) => {
          const t = toolOf(k);
          if (!t) return null;
          const Ic = TOOL_ICON[k] ?? I.Minus;
          return <Btn key={k} label={t.name} on={tool === k} icon={<Ic size={18} />} onClick={() => pick(k)} data-testid={`tool-${k}`} />;
        })}
        <div className="my-1 h-px w-8 bg-[var(--line)]" />
        {groups.map((g) => {
          const Ic = gIcon[g];
          const inG = TOOLS.some((t) => t.group === g && t.key === tool);
          return <Btn key={g} label={GROUP_NAMES[g]} on={open === g || inG} icon={<Ic size={18} />} onClick={() => setOpen(open === g ? "" : g)} data-testid={`group-${g}`} />;
        })}
      </div>
      <Btn label="收合工具列" icon={<I.PanelLeftClose size={17} />} onClick={() => setCollapsed(true)} />
      {open && (
        <div className="kcard kscroll absolute left-12 top-1 z-40 max-h-[calc(100%-8px)] w-60 overflow-y-auto p-1 shadow-2xl" role="menu">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-[12px] font-semibold">{GROUP_NAMES[open]}</span>
            <Btn label="關閉" icon={<I.X size={15} />} onClick={() => setOpen("")} />
          </div>
          {TOOLS.filter((t) => t.group === open).map((t) => {
            const Ic = TOOL_ICON[t.key] ?? I.Minus;
            return (
              <div key={t.key} className="flex items-center">
                <button className={`kbtn flex-1 justify-start ${tool === t.key ? "on" : ""}`} title={t.hint ?? t.name} onClick={() => pick(t.key)} data-testid={`tool-${t.key}`}>
                  <Ic size={17} />
                  <span>{t.name}</span>
                </button>
                <Btn label={fav.includes(t.key) ? "從常用移除" : "加入常用"} icon={<I.Star size={14} fill={fav.includes(t.key) ? "var(--sel)" : "none"} color={fav.includes(t.key) ? "var(--sel)" : "var(--sub)"} />} onClick={() => toggleFav(t.key)} />
              </div>
            );
          })}
        </div>
      )}
    </nav>
  );
}

const PALETTE = ["#38BDF8", "#EF5350", "#26A69A", "#FBBF24", "#A78BFA", "#F472B6", "#E8EDF5", "#0F172A"];

export function BottomBar() {
  const style = useApp((s) => s.style);
  const selected = useApp((s) => s.selected);
  const drawings = useApp((s) => s.drawings);
  const past = useApp((s) => s.past.length);
  const future = useApp((s) => s.future.length);
  const magnet = useApp((s) => s.settings.magnet);
  const guide = useApp((s) => s.guide);
  const tool = useApp((s) => s.tool);
  const sel = drawings.filter((d) => selected.includes(d.id));
  const applyStyle = (patch: Partial<typeof style>) => {
    set({ style: { ...get().style, ...patch } });
    if (sel.length) commit(get().drawings.map((d) => (selected.includes(d.id) ? { ...d, style: { ...d.style, ...patch } } : d)));
  };
  const patchSel = (f: (d: Drawing) => Drawing) => sel.length && commit(get().drawings.map((d) => (selected.includes(d.id) ? f(d) : d)));
  const del = () => {
    const keep = drawings.filter((d) => !selected.includes(d.id) || d.locked);
    if (keep.length === drawings.length) return toast("選取的物件已鎖定", "info");
    commit(keep);
    set({ selected: [] });
  };
  const copy = () => set({ clipboard: structuredClone(sel) });
  const paste = () => {
    const cb = get().clipboard;
    if (!cb.length) return;
    const m = (window as any).__kcMapper?.();
    const n = cb.map((d) => ({ ...structuredClone(d), id: uid(), locked: false, createdAt: Date.now(), pts: d.pts.map((a) => ({ ...a, o: a.o + 3 })) }));
    void m;
    commit([...get().drawings, ...n]);
    set({ selected: n.map((d) => d.id) });
  };
  const group = () => {
    if (sel.length < 2) return;
    const g = uid();
    patchSel((d) => ({ ...d, group: g }));
  };
  const showPoly = ["polyline", "polygon", "bull", "bear", "range"].includes(tool);
  return (
    <footer className="hscroll relative flex h-12 shrink-0 items-center gap-0.5 border-t border-[var(--line)] bg-[var(--panel)] px-2 [@media(pointer:coarse)]:h-[52px]">
      {guide && (
        <div className="pointer-events-none fixed bottom-14 left-1/2 z-30 -translate-x-1/2 rounded-full bg-[var(--brand)] px-3 py-1.5 text-[12px] font-medium text-[#0B1220] shadow-lg" data-testid="guide">{guide}</div>
      )}
      <Btn label="復原" tip="復原（Ctrl+Z）" icon={<I.Undo2 size={17} />} onClick={undo} disabled={!past} data-testid="undo" />
      <Btn label="重做" tip="重做（Ctrl+Shift+Z）" icon={<I.Redo2 size={17} />} onClick={redo} disabled={!future} data-testid="redo" />
      <span className="ksep" />
      {PALETTE.map((c) => (
        <button key={c} className="kbtn icon" title={`畫筆顏色 ${c}`} aria-label={`畫筆顏色 ${c}`} onClick={() => applyStyle({ color: c })}>
          <span className="block h-5 w-5 rounded-full" style={{ background: c, boxShadow: style.color === c ? "0 0 0 2px var(--panel), 0 0 0 4px var(--brand)" : "inset 0 0 0 1px var(--line)" }} />
        </button>
      ))}
      <input type="color" className="h-8 w-8 cursor-pointer rounded border-0 bg-transparent" value={style.color.length === 7 ? style.color : "#38bdf8"} onChange={(e) => applyStyle({ color: e.target.value })} title="自訂顏色" aria-label="自訂顏色" />
      <select className="kinput w-auto" value={style.width} onChange={(e) => applyStyle({ width: Number(e.target.value) })} aria-label="線條粗細" title="線條粗細">
        {[1, 1.5, 2, 3, 4, 6, 8].map((w) => <option key={w} value={w}>{w}px</option>)}
      </select>
      <select className="kinput w-auto" value={style.dash} onChange={(e) => applyStyle({ dash: e.target.value as any })} aria-label="線條樣式" title="線條樣式">
        <option value="solid">實線</option>
        <option value="dash">虛線</option>
        <option value="dot">點線</option>
      </select>
      <span className="ksep" />
      <Btn label="磁吸" tip={`磁吸：${magnet === "off" ? "關閉" : magnet === "weak" ? "弱（接近時吸附開高低收）" : "強（一律吸附開高低收）"}`} on={magnet !== "off"} icon={<I.Magnet size={17} />} onClick={() => set({ settings: { ...get().settings, magnet: magnet === "off" ? "weak" : magnet === "weak" ? "strong" : "off" } })} data-testid="magnet">
        <span className="text-[11px]">{magnet === "off" ? "關" : magnet === "weak" ? "弱" : "強"}</span>
      </Btn>
      <Btn label={sel.some((d) => d.locked) ? "解除鎖定" : "鎖定"} icon={sel.some((d) => d.locked) ? <I.LockOpen size={17} /> : <I.Lock size={17} />} disabled={!sel.length} onClick={() => patchSel((d) => ({ ...d, locked: !sel.some((x) => x.locked) }))} />
      <Btn label="隱藏選取物件" icon={<I.EyeOff size={17} />} disabled={!sel.length} onClick={() => { patchSel((d) => ({ ...d, hidden: true })); set({ selected: [] }); }} />
      <Btn label="顯示全部隱藏物件" icon={<I.Eye size={17} />} disabled={!drawings.some((d) => d.hidden)} onClick={() => commit(get().drawings.map((d) => ({ ...d, hidden: false })))} />
      <Btn label="複製" icon={<I.Copy size={17} />} disabled={!sel.length} onClick={copy} />
      <Btn label="貼上" icon={<I.ClipboardPaste size={17} />} onClick={paste} />
      <Btn label="群組" tip="把選取的物件設為一組（Shift＋點選可多選）" icon={<I.Group size={17} />} disabled={sel.length < 2} onClick={group} />
      <Btn label="刪除" icon={<I.Trash2 size={17} />} disabled={!sel.length} onClick={del} data-testid="delete" />
      <Btn label="物件設定" tip="修改選取物件的顏色、文字、延伸、型態參數（也可以雙擊物件）" icon={<I.SlidersHorizontal size={17} />} on={useApp.getState().panel === "props"} disabled={!sel.length} onClick={() => set({ panel: get().panel === "props" ? "" : "props" })} data-testid="props">設定</Btn>
      {showPoly && <Btn label="完成" icon={<I.Check size={17} />} onClick={() => (window as any).__kcFinishDraft?.()} className="on" data-testid="finish">完成</Btn>}
      <div className="ml-auto" />
      <Btn label="儲存" icon={<I.Save size={17} />} onClick={() => saveNow({ thumb: true }).then((ok) => ok && toast("已儲存到這台裝置", "ok"))} />
    </footer>
  );
}
