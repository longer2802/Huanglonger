import { useEffect, useRef, useState } from "react";
import { useApp, set, get, toast } from "../store/app";
import { loadStockList, searchStocks, POPULAR } from "../data/stocks";
import type { StockInfo } from "../data/types";
import { openStock } from "../lib/load";
import { kvGet, kvSet } from "../store/db";
import { saveNow } from "../lib/persist";
import { Btn, fmtP, fmtD } from "./kit";
import { I } from "./icons";
import { exportPng, exportPdf, exportJson } from "../lib/io";

export default function TopBar() {
  const stock = useApp((s) => s.stock);
  const bars = useApp((s) => s.bars);
  const replay = useApp((s) => s.replay);
  const meta = useApp((s) => s.meta);
  const saveState = useApp((s) => s.saveState);
  const saveError = useApp((s) => s.saveError);
  const theme = useApp((s) => s.settings.theme);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<StockInfo[]>(POPULAR);
  const [note, setNote] = useState("");
  const [recent, setRecent] = useState<StockInfo[]>([]);
  const [favs, setFavs] = useState<StockInfo[]>([]);
  const [exp, setExp] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadStockList().then((r) => { setList(r.list); setNote(r.note); });
    kvGet<StockInfo[]>("favs", []).then(setFavs);
  }, []);
  useEffect(() => {
    if (open) kvGet<StockInfo[]>("recent", []).then(setRecent);
  }, [open]);
  useEffect(() => {
    const h = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", h);
    return () => window.removeEventListener("pointerdown", h);
  }, []);

  const res = searchStocks(list, q);
  const raw = q.trim().toUpperCase();
  const pick = (s: StockInfo) => {
    setOpen(false);
    setQ("");
    openStock(s);
  };
  const vis = replay?.on ? bars.slice(0, replay.cut) : bars;
  const last = vis[vis.length - 1], prev = vis[vis.length - 2];
  const chg = last && prev ? last.close - prev.close : 0;
  const isFav = !!stock && favs.some((f) => f.code === stock.code);
  const toggleFav = async () => {
    if (!stock) return;
    const n = isFav ? favs.filter((f) => f.code !== stock.code) : [stock, ...favs];
    setFavs(n);
    await kvSet("favs", n);
  };
  const color = chg > 0 ? "var(--up)" : chg < 0 ? "var(--down)" : "var(--text)";

  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b border-[var(--line)] bg-[var(--panel)] px-2">
      <div className="mr-1 flex items-center gap-1.5" title="K-Canvas K線手繪板｜AI 數位森林">
        <img src="/icon.svg" alt="K-Canvas" className="h-7 w-7 shrink-0" />
        <div className="hidden leading-tight lg:block">
          <div className="text-[13px] font-bold tracking-wide">K-Canvas</div>
          <div className="text-[10px] text-[var(--sub)]">AI 數位森林</div>
        </div>
      </div>
      <div ref={box} className="relative w-24 shrink-0 sm:w-56">
        <I.Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--sub)]" />
        <input
          className="kinput pl-8"
          placeholder="搜尋 2330"
          value={q}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (res[0]) pick(res[0]);
              else if (/^[0-9A-Z]{4,6}$/.test(raw)) pick({ market: "TWSE", code: raw, name: raw });
            }
          }}
          aria-label="搜尋股票"
          data-testid="search"
        />
        {open && (
          <div className="kcard kscroll absolute left-0 top-10 z-50 max-h-[60vh] w-72 overflow-auto p-1 shadow-2xl">
            {note && <p className="px-2 py-1 text-[11px] text-[var(--sel)]">{note}</p>}
            {!q && favs.length > 0 && <Group title="收藏" items={favs} pick={pick} />}
            {!q && recent.length > 0 && <Group title="最近搜尋" items={recent} pick={pick} />}
            {!q && <Group title="常用" items={POPULAR} pick={pick} />}
            {q && res.length > 0 && <Group title="搜尋結果" items={res} pick={pick} />}
            {q && !res.length && /^[0-9A-Z]{4,6}$/.test(raw) && (
              <div className="p-1">
                <p className="px-2 py-1 text-[11px] text-[var(--sub)]">清單裡找不到，直接用代號查詢：</p>
                <button className="kbtn w-full justify-start" onClick={() => pick({ market: "TWSE", code: raw, name: raw })}>{raw}（上市）</button>
                <button className="kbtn w-full justify-start" onClick={() => pick({ market: "TPEX", code: raw, name: raw })}>{raw}（上櫃）</button>
              </div>
            )}
            {q && !res.length && !/^[0-9A-Z]{4,6}$/.test(raw) && <p className="p-2 text-[12px] text-[var(--sub)]">找不到符合的股票</p>}
          </div>
        )}
      </div>
      {stock && (
        <div className="ml-1 flex min-w-0 items-baseline gap-1.5 overflow-hidden sm:gap-2">
          <div className="max-w-[6em] truncate text-[14px] font-semibold sm:max-w-none" data-testid="stock-name">{stock.name}</div>
          <div className="hidden text-[12px] text-[var(--sub)] sm:block">{stock.code}・{stock.market === "TWSE" ? "上市" : "上櫃"}</div>
          {last && (
            <>
              <div className="tabnum text-[15px] font-bold" style={{ color }} data-testid="last-price">{fmtP(last.close)}</div>
              <div className="tabnum hidden text-[12px] sm:block" style={{ color }}>
                {chg >= 0 ? "+" : ""}{fmtP(chg)}（{prev ? ((chg / prev.close) * 100).toFixed(2) : "0.00"}%）
              </div>
              <div className="hidden text-[11px] text-[var(--sub)] md:block" title={meta ? `來源：${meta.source}｜更新：${fmtD(meta.fetchedAt)}｜${meta.adjust === "raw" ? "未還原價格" : "還原價格"}` : ""}>
                {last.time}{replay?.on ? "（回放中）" : ""}・{meta?.adjust === "raw" ? "未還原" : "還原"}
              </div>
            </>
          )}
          <Btn className="hidden sm:inline-flex" label={isFav ? "取消收藏" : "加入收藏"} icon={<I.Star size={16} fill={isFav ? "var(--sel)" : "none"} color={isFav ? "var(--sel)" : "currentColor"} />} onClick={toggleFav} />
        </div>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        <SaveBadge state={saveState} err={saveError} />
        <Btn className="hidden sm:inline-flex" label="儲存" tip="立即儲存（也會在編輯後約 1 秒自動儲存）" icon={<I.Save size={17} />} onClick={() => saveNow({ thumb: true }).then((ok) => ok && toast("已儲存到這台裝置", "ok"))} disabled={!stock} data-testid="save" />
        <div className="relative">
          <Btn label="匯出" icon={<I.Download size={17} />} onClick={() => setExp(!exp)} disabled={!stock} />
          {exp && (
            <div className="kcard absolute right-0 top-10 z-50 w-44 p-1 shadow-2xl" onClick={() => setExp(false)}>
              <button className="kbtn w-full justify-start" onClick={exportPng}><I.Image size={15} />匯出 PNG 圖片</button>
              <button className="kbtn w-full justify-start" onClick={exportPdf}><I.FileText size={15} />匯出 PDF</button>
              <button className="kbtn w-full justify-start" onClick={exportJson}><I.FileJson size={15} />匯出這張分析 JSON</button>
            </div>
          )}
        </div>
        <Btn className="hidden md:inline-flex" label={theme === "dark" ? "切換白色模式" : "切換深色模式"} icon={theme === "dark" ? <I.Sun size={17} /> : <I.Moon size={17} />} onClick={() => set({ settings: { ...get().settings, theme: theme === "dark" ? "light" : "dark" } })} />
        <Btn label="沉浸模式" tip="全螢幕／沉浸模式（隱藏工具列）" icon={<I.Maximize size={17} />} onClick={enterImmersive} />
        <Btn label="設定" icon={<I.Settings size={17} />} onClick={() => set({ panel: get().panel === "settings" ? "" : "settings" })} />
      </div>
    </header>
  );
}

function Group({ title, items, pick }: { title: string; items: StockInfo[]; pick: (s: StockInfo) => void }) {
  return (
    <div className="mb-1">
      <div className="px-2 pb-0.5 pt-1 text-[11px] text-[var(--sub)]">{title}</div>
      {items.map((s) => (
        <button key={s.market + s.code} className="kbtn w-full justify-start" onClick={() => pick(s)}>
          <span className="tabnum w-14 text-left text-[var(--brand)]">{s.code}</span>
          <span className="truncate">{s.name}</span>
          <span className="ml-auto text-[10px] text-[var(--sub)]">{s.market === "TWSE" ? "上市" : "上櫃"}{s.type === "etf" ? "・ETF" : ""}</span>
        </button>
      ))}
    </div>
  );
}

function SaveBadge({ state, err }: { state: string; err: string }) {
  const map: Record<string, [string, string]> = { idle: ["未儲存的變更", "var(--sub)"], saving: ["儲存中…", "var(--sub)"], saved: ["已儲存", "#22C55E"], error: ["儲存失敗", "#EF4444"] };
  const [t, c] = map[state] ?? map.idle;
  return <span className="mr-1 hidden text-[11px] sm:inline" style={{ color: c }} title={err || "資料儲存在這台裝置的瀏覽器（IndexedDB）"} data-testid="save-state">{t}</span>;
}

export function enterImmersive() {
  set({ immersive: true });
  const el = document.documentElement;
  if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); // 無法全螢幕時（例如 iPhone Safari）保留沉浸模式
}
