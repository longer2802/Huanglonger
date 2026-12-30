import { useEffect, useState } from "react";
import { useApp, set, get, undo, redo, commit } from "../store/app";
import ChartView from "../chart/ChartView";
import TopBar from "./TopBar";
import { SecondBar, ToolRail, BottomBar } from "./Bars";
import { PropsPanel, LayersPanel, NotePanel, IndicatorsPanel, PatternsPanel, SimPanel, AlertsPanel } from "./panels";
import { LibraryPanel, ReviewPanel, DataPanel, SettingsPanel, backupReminder } from "./panels2";
import { Btn } from "./kit";
import { I } from "./icons";
import { startAutosave, saveNow } from "../lib/persist";
import { openStock } from "../lib/load";
import { kvGet, kvSet } from "../store/db";
import type { StockInfo } from "../data/types";
import { DEFAULT_SETTINGS } from "../store/app";
import { uid } from "../store/db";

const PANEL_TITLE: Record<string, string> = {
  props: "物件設定", layers: "圖層", note: "筆記與判斷", indicators: "技術指標", patterns: "技術型態", library: "我的分析圖庫",
  settings: "設定", review: "回放與驗證", alerts: "價格提醒", sim: "未來推演", data: "資料來源",
};

let booted = false;

export default function App() {
  const theme = useApp((s) => s.settings.theme);
  const colorMode = useApp((s) => s.settings.colorMode);
  const panel = useApp((s) => s.panel);
  const immersive = useApp((s) => s.immersive);
  const loading = useApp((s) => s.loading);
  const error = useApp((s) => s.error);
  const stock = useApp((s) => s.stock);
  const replay = useApp((s) => s.replay);
  const [ready, setReady] = useState(false);

  // 啟動：讀取設定、自動儲存、開啟上次的股票
  useEffect(() => {
    if (booted) return;
    booted = true;
    (async () => {
      const s = await kvGet("settings", DEFAULT_SETTINGS);
      set({ settings: { ...DEFAULT_SETTINGS, ...s } });
      setReady(true);
      startAutosave();
      useApp.subscribe((st, prev) => st.settings !== prev.settings && kvSet("settings", st.settings));
      const last = await kvGet<StockInfo | null>("lastStock", null);
      openStock(last ?? { market: "TWSE", code: "2330", name: "台積電" });
      setTimeout(backupReminder, 4000);
    })();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.color = colorMode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0B1220" : "#FFFFFF");
  }, [theme, colorMode]);

  // 回放自動播放
  useEffect(() => {
    if (!replay?.playing) return;
    const t = setInterval(() => {
      const r = get().replay;
      if (!r) return;
      if (r.cut >= get().bars.length) return set({ replay: { ...r, playing: false } });
      set({ replay: { ...r, cut: r.cut + 1 } });
    }, 1000 / replay.speed);
    return () => clearInterval(t);
  }, [replay?.playing, replay?.speed]);

  // 退出全螢幕時結束沉浸模式
  useEffect(() => {
    const h = () => !document.fullscreenElement && get().immersive && set({ immersive: false });
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  // 鍵盤快捷鍵
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input,textarea,select,[contenteditable]")) return;
      const mod = e.metaKey || e.ctrlKey;
      const st = get();
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); saveNow({ thumb: true }); }
      else if (mod && e.key.toLowerCase() === "c" && st.selected.length) set({ clipboard: structuredClone(st.drawings.filter((d) => st.selected.includes(d.id))) });
      else if (mod && e.key.toLowerCase() === "v" && st.clipboard.length) {
        const n = st.clipboard.map((d) => ({ ...structuredClone(d), id: uid(), locked: false, pts: d.pts.map((a) => ({ ...a, o: a.o + 3 })) }));
        commit([...st.drawings, ...n]);
        set({ selected: n.map((d) => d.id) });
      } else if ((e.key === "Delete" || e.key === "Backspace") && st.selected.length) {
        commit(st.drawings.filter((d) => !st.selected.includes(d.id) || d.locked));
        set({ selected: [] });
      } else if (e.key === "Escape" && st.immersive) set({ immersive: false });
      else if (!mod && e.key === "v") set({ tool: "select" });
      else if (!mod && e.key === "p") set({ tool: "pen" });
      else if (!mod && e.key === "e") set({ tool: "eraser" });
      else if (!mod && e.key === "l") set({ tool: "line" });
      else if (!mod && e.key === "h") set({ tool: "hline" });
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  if (!ready) return null;
  return (
    <div className="flex h-full flex-col" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      {!immersive && <TopBar />}
      {!immersive && <SecondBar />}
      <div className="flex min-h-0 flex-1">
        {!immersive && <ToolRail />}
        <main className="relative min-w-0 flex-1">
          <ChartView />
          {loading && <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full bg-[var(--panel)] px-3 py-1.5 text-[12px] shadow-lg ring-1 ring-[var(--line)]" data-testid="loading">{loading}</div>}
          {error && (
            <div className="absolute left-1/2 top-3 z-20 max-w-[90%] -translate-x-1/2 rounded-lg bg-[#7F1D1D] px-3 py-2 text-[12px] text-white shadow-lg" role="alert" data-testid="error">
              {error}
              {stock && <button className="ml-2 underline" onClick={() => openStock(stock)}>重試</button>}
              <button className="ml-2 underline" onClick={() => set({ panel: "data" })}>改用 CSV 匯入</button>
            </div>
          )}
          {replay?.on && (
            <div className="absolute left-2 top-2 z-20 rounded-md bg-[var(--sel)] px-2 py-1 text-[11px] font-semibold text-[#0B1220]">歷史回放中・畫線不會自動儲存</div>
          )}
          {immersive && (
            <div className="absolute right-2 top-2 z-30 flex gap-1 rounded-lg bg-[var(--panel)]/90 p-1 ring-1 ring-[var(--line)]">
              <Btn label="復原" icon={<I.Undo2 size={17} />} onClick={undo} />
              <Btn label="畫筆" on={useApp.getState().tool === "pen"} icon={<I.PenLine size={17} />} onClick={() => set({ tool: "pen" })} />
              <Btn label="選取" icon={<I.MousePointer2 size={17} />} onClick={() => set({ tool: "select" })} />
              <Btn label="橡皮擦" icon={<I.Eraser size={17} />} onClick={() => set({ tool: "eraser" })} />
              <Btn label="離開沉浸模式" icon={<I.Minimize size={17} />} onClick={() => { set({ immersive: false }); document.fullscreenElement && document.exitFullscreen().catch(() => {}); }} />
            </div>
          )}
        </main>
        {!immersive && panel && (
          <aside className="kscroll absolute inset-y-0 right-0 z-40 w-[min(360px,100vw)] overflow-y-auto border-l border-[var(--line)] bg-[var(--panel)] shadow-2xl md:static md:z-auto md:shadow-none" data-testid="drawer">
            <div className="sticky top-0 z-10 flex h-11 items-center justify-between border-b border-[var(--line)] bg-[var(--panel)] px-3">
              <h2 className="text-[14px] font-semibold">{PANEL_TITLE[panel]}</h2>
              <Btn label="關閉" icon={<I.X size={17} />} onClick={() => set({ panel: "" })} />
            </div>
            {panel === "props" && <PropsPanel />}
            {panel === "layers" && <LayersPanel />}
            {panel === "note" && <NotePanel />}
            {panel === "indicators" && <IndicatorsPanel />}
            {panel === "patterns" && <PatternsPanel />}
            {panel === "library" && <LibraryPanel />}
            {panel === "settings" && <SettingsPanel />}
            {panel === "review" && <ReviewPanel />}
            {panel === "alerts" && <AlertsPanel />}
            {panel === "sim" && <SimPanel />}
            {panel === "data" && <DataPanel />}
          </aside>
        )}
      </div>
      {!immersive && <BottomBar />}
      <Toast />
    </div>
  );
}

function Toast() {
  const t = useApp((s) => s.toast);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!t) return;
    setShow(true);
    const h = setTimeout(() => setShow(false), t.kind === "error" ? 9000 : 4000);
    return () => clearTimeout(h);
  }, [t?.at]);
  if (!t || !show) return null;
  const bg = t.kind === "error" ? "#B91C1C" : t.kind === "ok" ? "#047857" : "var(--panel)";
  return (
    <div className="fixed bottom-16 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-lg px-4 py-2 text-[13px] shadow-2xl ring-1 ring-[var(--line)]" style={{ background: bg, color: t.kind === "info" ? "var(--text)" : "#fff" }} role="status" data-testid="toast" onClick={() => setShow(false)}>
      {t.msg}
    </div>
  );
}
