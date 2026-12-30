// 右側抽屜（二）：圖庫、回放與驗證、資料來源、設定
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp, set, get, toast } from "../store/app";
import { Btn, Section, fmtP, fmtD } from "./kit";
import { I } from "./icons";
import { db, kvGet, kvSet, type AnalysisDoc, type VersionDoc } from "../store/db";
import { loadDoc, openStock, reloadCurrent } from "../lib/load";
import { flushSave } from "../lib/persist";
import { duplicateDoc, exportBackup, importJsonFile, readFileText } from "../lib/io";
import { review, summarize, type ReviewResult } from "../lib/review";
import { loadDaily } from "../data/providers";
import { taipeiToday, addMonths, aggregate } from "../data/aggregate";
import { parseCsv } from "../data/csv";

// ───────────── 圖庫
type Sort = "updated" | "created" | "code" | "title";
export function LibraryPanel() {
  const [list, setList] = useState<AnalysisDoc[]>([]);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [bin, setBin] = useState(false);
  const [onlyFav, setOnlyFav] = useState(false);
  const [tag, setTag] = useState("");
  const docId = useApp((s) => s.docId);
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => db.analyses.toArray().then(setList).catch((e) => toast("讀取圖庫失敗：" + e.message, "error"));
  useEffect(() => { flushSave().then(refresh); }, []);
  const tags = useMemo(() => [...new Set(list.flatMap((d) => d.tags ?? []))], [list]);
  const shown = list
    .filter((d) => (bin ? !!d.deletedAt : !d.deletedAt))
    .filter((d) => !onlyFav || d.fav)
    .filter((d) => !tag || d.tags?.includes(tag))
    .filter((d) => !q || [d.code, d.name, d.title, d.note, d.pattern, ...(d.tags ?? [])].join(" ").toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (sort === "updated" ? b.updatedAt - a.updatedAt : sort === "created" ? b.createdAt - a.createdAt : sort === "code" ? a.code.localeCompare(b.code) : a.title.localeCompare(b.title, "zh-Hant")));
  const open = async (d: AnalysisDoc) => {
    await flushSave();
    const st = get();
    if (st.stock?.code === d.code && st.stock.market === d.market && st.tf === d.tf && st.bars.length) {
      loadDoc(d);
    } else {
      await openStock({ market: d.market, code: d.code, name: d.name }, { tf: d.tf, keepDoc: true });
      const fresh = await db.analyses.get(d.id);
      if (fresh) loadDoc(fresh);
    }
    set({ panel: "" });
  };
  const upd = async (id: string, p: Partial<AnalysisDoc>) => { await db.analyses.update(id, p); refresh(); };
  return (
    <div>
      <Section title={bin ? "資源回收筒" : "我的分析圖庫"} right={<Btn label={bin ? "返回圖庫" : "資源回收筒"} icon={bin ? <I.ChevronLeft size={15} /> : <I.Archive size={15} />} onClick={() => setBin(!bin)} />}>
        <input className="kinput mb-2" placeholder="搜尋代號、名稱、筆記、標籤…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="mb-2 flex flex-wrap items-center gap-1">
          <select className="kinput w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="排序">
            <option value="updated">最近修改</option>
            <option value="created">建立時間</option>
            <option value="code">股票代號</option>
            <option value="title">名稱</option>
          </select>
          {tags.length > 0 && (
            <select className="kinput w-auto" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="標籤">
              <option value="">全部標籤</option>
              {tags.map((t) => <option key={t}>{t}</option>)}
            </select>
          )}
          <Btn label="只看收藏" on={onlyFav} icon={<I.Star size={15} />} onClick={() => setOnlyFav(!onlyFav)} />
          <Btn label="縮圖" on={view === "grid"} icon={<I.LayoutGrid size={15} />} onClick={() => setView("grid")} />
          <Btn label="清單" on={view === "list"} icon={<I.List size={15} />} onClick={() => setView("list")} />
        </div>
        <div className={view === "grid" ? "grid grid-cols-2 gap-2" : "flex flex-col gap-1"} data-testid="library-list">
          {shown.map((d) => (
            <div key={d.id} className={`kcard overflow-hidden ${d.id === docId ? "ring-1 ring-[var(--brand)]" : ""}`}>
              {view === "grid" && (
                <button className="block w-full" onClick={() => !bin && open(d)} title="開啟">
                  {d.thumb ? <img src={d.thumb} alt="" className="aspect-[16/10] w-full object-cover" /> : <div className="aspect-[16/10] w-full bg-[var(--bg)]" />}
                </button>
              )}
              <div className="p-1.5">
                <button className="block w-full text-left" onClick={() => !bin && open(d)}>
                  <div className="truncate text-[12px] font-semibold">{d.title}</div>
                  <div className="truncate text-[11px] text-[var(--sub)]">{d.code} {d.name}・{d.tf === "D" ? "日" : d.tf === "W" ? "週" : "月"}K・{d.drawings.length} 個物件</div>
                  <div className="text-[10px] text-[var(--sub)]">{fmtD(d.updatedAt)}</div>
                </button>
                <div className="mt-1 flex flex-wrap">
                  {!bin ? (
                    <>
                      <Btn label={d.fav ? "取消收藏" : "收藏"} icon={<I.Star size={14} fill={d.fav ? "var(--sel)" : "none"} color={d.fav ? "var(--sel)" : "currentColor"} />} onClick={() => upd(d.id, { fav: !d.fav })} />
                      <Btn label="重新命名" icon={<I.Type size={14} />} onClick={() => { const t = prompt("新的名稱", d.title); if (t?.trim()) upd(d.id, { title: t.trim().slice(0, 200) }).then(() => d.id === get().docId && set({ title: t.trim() })); }} />
                      <Btn label="複製一份" icon={<I.Copy size={14} />} onClick={() => duplicateDoc(d.id).then(refresh)} />
                      <Btn label="移到資源回收筒" icon={<I.Trash2 size={14} />} onClick={() => upd(d.id, { deletedAt: Date.now() }).then(() => d.id === get().docId && set({ docId: null }))} />
                    </>
                  ) : (
                    <>
                      <Btn label="還原" icon={<I.ArchiveRestore size={14} />} onClick={() => upd(d.id, { deletedAt: undefined })}>還原</Btn>
                      <Btn label="永久刪除" icon={<I.Trash2 size={14} />} onClick={async () => { if (!confirm(`永久刪除「${d.title}」？（含版本紀錄，無法復原）`)) return; await db.versions.where("analysisId").equals(d.id).delete(); await db.analyses.delete(d.id); refresh(); }}>永久刪除</Btn>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        {!shown.length && <p className="text-[12px] text-[var(--sub)]">{bin ? "資源回收筒是空的。" : "還沒有分析圖。搜尋股票、在圖上畫線後會自動儲存。"}</p>}
      </Section>
      <Section title="備份與匯入">
        <p className="mb-2 text-[11px] text-[var(--sub)]">所有分析都只存在這台裝置的瀏覽器裡。清除瀏覽器資料、換裝置前請先下載完整備份。</p>
        <div className="flex flex-wrap gap-1">
          <Btn label="下載完整備份" icon={<I.Download size={15} />} onClick={exportBackup}>完整備份</Btn>
          <Btn label="匯入 JSON（單張或完整備份）" icon={<I.Upload size={15} />} onClick={() => file.current?.click()}>匯入 JSON</Btn>
        </div>
        <input ref={file} type="file" accept=".json,application/json" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try { toast(await importJsonFile(f), "ok"); refresh(); } catch (er) { toast("匯入失敗：" + (er as Error).message, "error"); }
        }} />
      </Section>
    </div>
  );
}

// ───────────── 回放與驗證
export function ReviewPanel() {
  const replay = useApp((s) => s.replay);
  const bars = useApp((s) => s.bars);
  const tf = useApp((s) => s.tf);
  const start = () => {
    if (bars.length < 30) return toast("K棒太少，無法回放", "info");
    set({ replay: { on: true, cut: Math.max(20, Math.floor(bars.length * 0.6)), playing: false, speed: 2 } });
  };
  return (
    <div>
      <Section title="歷史回放練習">
        {!replay?.on ? (
          <>
            <p className="mb-2 text-[11px] text-[var(--sub)]">把後面的K棒先藏起來，只看到某一天為止的行情，練習判斷後再逐根揭露。回放時指標只用已揭露的K棒計算；回放中的畫線不會自動存回分析圖。</p>
            <Btn label="開始回放" icon={<I.Play size={15} />} className="on" onClick={start} disabled={!bars.length} data-testid="replay-start">開始回放</Btn>
          </>
        ) : (
          <ReplayControls />
        )}
      </Section>
      <Stats tf={tf} />
    </div>
  );
}

function ReplayControls() {
  const r = useApp((s) => s.replay)!;
  const bars = useApp((s) => s.bars);
  const step = (n: number) => set({ replay: { ...r, cut: Math.max(5, Math.min(bars.length, r.cut + n)) } });
  return (
    <div>
      <div className="mb-2 text-[12px]">已揭露到：<b className="tabnum">{bars[r.cut - 1]?.time}</b>（{r.cut}／{bars.length} 根）</div>
      <input type="range" className="mb-2 w-full" min={5} max={bars.length} value={r.cut} onChange={(e) => set({ replay: { ...r, cut: Number(e.target.value), playing: false } })} aria-label="回放位置" />
      <div className="flex flex-wrap gap-1">
        <Btn label="上一根" icon={<I.ChevronLeft size={15} />} onClick={() => step(-1)} />
        <Btn label="下一根" onClick={() => step(1)} data-testid="replay-next">+1</Btn>
        <Btn label="前進 5 根" onClick={() => step(5)}>+5</Btn>
        <Btn label="前進 20 根" onClick={() => step(20)}>+20</Btn>
        <Btn label={r.playing ? "暫停" : "自動播放"} icon={r.playing ? <I.Pause size={15} /> : <I.Play size={15} />} on={r.playing} onClick={() => set({ replay: { ...r, playing: !r.playing } })} />
        <select className="kinput w-auto" value={r.speed} onChange={(e) => set({ replay: { ...r, speed: Number(e.target.value) } })} aria-label="播放速度">
          {[1, 2, 4, 8].map((s) => <option key={s} value={s}>每秒 {s} 根</option>)}
        </select>
        <Btn label="全部揭露" icon={<I.FastForward size={15} />} onClick={() => set({ replay: { ...r, cut: bars.length, playing: false } })}>全部揭露</Btn>
        <Btn label="重新開始" icon={<I.RotateCcw size={15} />} onClick={() => set({ replay: { ...r, cut: Math.max(20, Math.floor(bars.length * 0.6)), playing: false } })} />
        <Btn label="結束回放" icon={<I.X size={15} />} onClick={() => set({ replay: null })}>結束</Btn>
      </div>
    </div>
  );
}

/** 已提交判斷的驗證統計 */
function Stats({ tf }: { tf: string }) {
  const [rows, setRows] = useState<{ v: VersionDoc; r: ReviewResult }[] | null>(null);
  const [busy, setBusy] = useState("");
  const [by, setBy] = useState<"pattern" | "direction" | "code" | "tf">("pattern");
  const run = async () => {
    setBusy("讀取已提交的判斷…");
    const vs = (await db.versions.toArray()).filter((v) => v.committed);
    const out: { v: VersionDoc; r: ReviewResult }[] = [];
    const cache = new Map<string, Awaited<ReturnType<typeof loadDaily>>>();
    for (const [i, v] of vs.entries()) {
      const s = v.snapshot;
      setBusy(`驗證中 ${i + 1}/${vs.length}：${s.code}`);
      const key = s.market + s.code;
      try {
        if (!cache.has(key)) {
          const from = addMonths(s.cutoffDate || taipeiToday(), -1);
          cache.set(key, await loadDaily({ market: s.market, code: s.code, name: s.name }, from, taipeiToday(), get().settings.source));
        }
        const daily = cache.get(key)!.bars;
        const bars = s.tf === "D" ? daily : aggregate(daily, s.tf);
        out.push({ v, r: review({ cutoffDate: s.cutoffDate, cutoffPrice: s.cutoffPrice, direction: s.direction, horizon: s.horizon ?? 0, target: s.targetPrice, stop: s.stopPrice }, bars) });
      } catch (e) {
        out.push({ v, r: { outcome: "資料不足", reason: "行情載入失敗：" + (e as Error).message, target: "未設定", stopHit: false } });
      }
    }
    setRows(out);
    setBusy("");
  };
  const grp = (v: VersionDoc) => (by === "pattern" ? v.snapshot.pattern || "（未分類）" : by === "direction" ? ({ up: "看多", down: "看空", flat: "盤整", "": "未設定" } as const)[v.snapshot.direction] : by === "code" ? `${v.snapshot.code} ${v.snapshot.name}` : v.snapshot.tf + "K");
  const sum = rows ? summarize(rows.map((x) => ({ group: grp(x.v), r: x.r }))) : null;
  const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
  void tf;
  return (
    <Section title="判斷驗證統計">
      <p className="mb-2 text-[11px] text-[var(--sub)]">只統計「正式提交」的判斷。驗證只用分析截止日之後的K棒；尚未到期與資料不足不計入分母。方向符合率只代表方向對不對，<b>不是實際獲利率</b>。</p>
      <div className="mb-2 flex gap-1">
        <Btn label="計算統計" icon={<I.Calculator size={15} />} onClick={run} disabled={!!busy} data-testid="stats-run">計算統計</Btn>
        <select className="kinput w-auto" value={by} onChange={(e) => setBy(e.target.value as any)} aria-label="分組方式">
          <option value="pattern">依型態</option>
          <option value="direction">依方向</option>
          <option value="code">依股票</option>
          <option value="tf">依週期</option>
        </select>
      </div>
      {busy && <p className="text-[12px] text-[var(--sub)]">{busy}</p>}
      {sum && (
        <div className="text-[12px]">
          <table className="w-full tabnum">
            <thead className="text-[var(--sub)]"><tr><th className="text-left font-normal">分組</th><th className="font-normal">樣本</th><th className="font-normal">方向符合</th><th className="font-normal">目標達成</th></tr></thead>
            <tbody>
              {[sum.total, ...sum.groups].map((g) => (
                <tr key={g.key} className={g.key === "全部" ? "font-semibold" : ""}>
                  <td className="truncate py-0.5">{g.key}</td>
                  <td className="text-center">{g.n}</td>
                  <td className="text-center">{pct(g.ok, g.n)}{g.n ? `（${g.ok}/${g.n}）` : ""}</td>
                  <td className="text-center">{pct(g.targetOk, g.targetN)}{g.targetN ? `（${g.targetOk}/${g.targetN}）` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[11px] text-[var(--sub)]">尚未到期 {sum.pending} 筆、資料不足 {sum.insufficient} 筆（皆不計入分母）。同一根K棒同時碰到目標與失效價、無法判斷先後：{sum.ambiguous} 筆，標示為「順序不明」，不算達成。{sum.total.n < 30 ? "樣本少於 30 筆，統計參考價值有限。" : ""}</p>
          <div className="mt-2 space-y-1">
            {rows!.map(({ v, r }) => (
              <div key={v.id} className="kcard p-1.5 text-[11px]">
                <div className="flex justify-between"><b>{v.snapshot.code} {v.snapshot.name}</b><span>{r.outcome}</span></div>
                <div className="text-[var(--sub)]">{v.snapshot.cutoffDate}・{fmtP(v.snapshot.cutoffPrice)}・{({ up: "看多", down: "看空", flat: "盤整", "": "—" } as const)[v.snapshot.direction]}・{v.snapshot.horizon} 根・{v.snapshot.pattern || "未分類"}</div>
                <div>{r.reason}{r.target !== "未設定" ? `；目標：${r.target}` : ""}{r.stopHit ? "；先觸及失效價" : ""}{r.mfePct != null ? `；最大有利 ${r.mfePct.toFixed(1)}%／最大不利 ${r.maePct!.toFixed(1)}%` : ""}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}

// ───────────── 資料來源
export function DataPanel() {
  const meta = useApp((s) => s.meta);
  const source = useApp((s) => s.settings.source);
  const stock = useApp((s) => s.stock);
  const daily = useApp((s) => s.daily);
  const file = useRef<HTMLInputElement>(null);
  const [csvMsg, setCsvMsg] = useState("");
  return (
    <div>
      <Section title="目前行情資料">
        {meta ? (
          <div className="space-y-0.5 text-[12px]">
            <div>來源：<b>{meta.source}</b></div>
            <div>價格：<b>{meta.adjust === "raw" ? "未還原（未調整除權息）" : "還原價格"}</b></div>
            <div>更新時間：{fmtD(meta.fetchedAt)}</div>
            <div>日K筆數：{daily.length}（{daily[0]?.time} ～ {daily[daily.length - 1]?.time}）</div>
            {meta.notes.map((n, i) => <p key={i} className="text-[11px] text-[var(--sub)]">・{n}</p>)}
          </div>
        ) : <p className="text-[12px] text-[var(--sub)]">尚未載入行情。</p>}
        <div className="mt-2"><Btn label="重新下載行情" icon={<I.RotateCcw size={15} />} disabled={!stock} onClick={reloadCurrent}>重新下載</Btn></div>
      </Section>
      <Section title="資料來源設定">
        <select className="kinput mb-2" value={source} onChange={(e) => set({ settings: { ...get().settings, source: e.target.value as any } })} aria-label="資料來源">
          <option value="auto">自動（1 年內用證交所／櫃買中心，更長用 FinMind）</option>
          <option value="official">只用證交所／櫃買中心官方資料</option>
          <option value="finmind">只用 FinMind</option>
        </select>
        <ul className="list-disc space-y-1 pl-4 text-[11px] text-[var(--sub)]">
          <li>證交所（上市）、櫃買中心（上櫃）：官方每日收盤行情，每次只能查一個月，下載多年資料會比較慢；已結束的月份會快取在裝置上。</li>
          <li>FinMind：第三方開放資料，免費額度有每小時次數限制，可一次取得較長期間。</li>
          <li>以上資料都是<b>未還原價格</b>，除權息當天會出現價格跳空；本工具不會假裝已還原。</li>
          <li>行情都是收盤後的日資料，不是即時報價。</li>
        </ul>
      </Section>
      <Section title="匯入 CSV 行情">
        <p className="mb-2 text-[11px] text-[var(--sub)]">欄位：日期、開盤、最高、最低、收盤、成交量（股）。支援民國日期與千分位，檔案上限 5 MB。匯入的資料會標示為「CSV 匯入」，只用在目前的畫面。</p>
        <Btn label="選擇 CSV 檔案" icon={<I.Upload size={15} />} onClick={() => file.current?.click()}>匯入 CSV</Btn>
        <input ref={file} type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const r = parseCsv(await readFileText(f, 5 * 1024 * 1024));
            if (!r.bars.length) throw new Error(r.errors[0] ?? "沒有可用的資料列");
            const code = (prompt("這份 CSV 的股票代號（4～6 碼）", stock?.code ?? "") || "").trim().toUpperCase();
            if (!/^[0-9A-Z]{4,6}$/.test(code)) throw new Error("代號格式錯誤");
            const name = (prompt("股票名稱", stock?.code === code ? stock.name : code) || code).slice(0, 30);
            const st = { market: stock?.code === code ? stock.market : ("TWSE" as const), code, name: name + "（CSV）" };
            set({ stock: st, daily: r.bars, bars: aggregate(r.bars, get().tf), meta: { source: `CSV 匯入：${f.name.slice(0, 60)}`, sourceKey: "csv", adjust: "raw", fetchedAt: Date.now(), notes: ["資料來自使用者匯入的 CSV，未經驗證是否為真實行情；無法得知是否已還原，預設標示為未還原"] }, error: "", replay: null });
            const { newDoc } = await import("../lib/load");
            newDoc(st, get().tf);
            setCsvMsg(`已匯入 ${r.bars.length} 筆${r.errors.length ? `，略過 ${r.errors.length} 列` : ""}`);
          } catch (er) {
            setCsvMsg("匯入失敗：" + (er as Error).message);
          }
        }} />
        {csvMsg && <p className="mt-1 text-[12px]">{csvMsg}</p>}
      </Section>
    </div>
  );
}

// ───────────── 設定
export function SettingsPanel() {
  const s = useApp((x) => x.settings);
  const up = (p: Partial<typeof s>) => set({ settings: { ...s, ...p } });
  const [lastBk, setLastBk] = useState(0);
  useEffect(() => { kvGet<number>("lastBackup", 0).then(setLastBk); }, []);
  return (
    <div>
      <Section title="外觀">
        <div className="mb-2 flex gap-1">
          <Btn label="深色模式" on={s.theme === "dark"} onClick={() => up({ theme: "dark" })}>深色</Btn>
          <Btn label="白色模式" on={s.theme === "light"} onClick={() => up({ theme: "light" })}>白色</Btn>
        </div>
        <div className="flex gap-1">
          <Btn label="台股顏色：紅漲綠跌" on={s.colorMode === "tw"} onClick={() => up({ colorMode: "tw" })}>紅漲綠跌（台股）</Btn>
          <Btn label="美股顏色：綠漲紅跌" on={s.colorMode === "us"} onClick={() => up({ colorMode: "us" })}>綠漲紅跌（美股）</Btn>
        </div>
      </Section>
      <Section title="觸控筆與手指">
        <label className="mb-2 flex items-center gap-2 text-[13px]"><input type="checkbox" checked={s.penOnly} onChange={(e) => up({ penOnly: e.target.checked })} />只有觸控筆可以畫（手指用來平移、縮放）</label>
        <label className="mb-2 flex items-center gap-2 text-[13px]"><input type="checkbox" checked={s.fingerDraw} disabled={s.penOnly} onChange={(e) => up({ fingerDraw: e.target.checked })} />允許手指畫線（沒有觸控筆時使用）</label>
        <p className="text-[11px] text-[var(--sub)]">使用觸控筆後 1.2 秒內會忽略手掌碰觸。兩指縮放時不會留下筆跡。</p>
      </Section>
      <Section title="資料與備份">
        <p className="mb-2 text-[12px]">上次完整備份：{lastBk ? fmtD(lastBk) : "從未備份"}</p>
        <Btn label="下載完整備份" icon={<I.Download size={15} />} onClick={() => exportBackup().then(() => kvGet<number>("lastBackup", 0).then(setLastBk))}>下載完整備份</Btn>
        <p className="mt-2 text-[11px] text-[var(--sub)]">本工具不需註冊、不上傳任何分析資料、不蒐集持股。資料只存在這台裝置。雲端同步：開發中（目前沒有）。</p>
      </Section>
      <Section title="關於">
        <p className="text-[12px]">K-Canvas K線手繪板・AI 數位森林</p>
        <p className="text-[11px] text-[var(--sub)]">把你的投資想法，畫在每一張K線圖上。</p>
        <p className="mt-2 text-[11px] text-[var(--sub)]">圖表使用 TradingView Lightweight Charts™（Apache License 2.0）。Copyright © TradingView, Inc. https://www.tradingview.com/</p>
        <p className="mt-1 text-[11px] text-[var(--sub)]">本工具只用於個人技術分析記錄，不提供投資建議、不提供下單功能。型態目標價只是計算結果，不代表保證獲利。</p>
      </Section>
    </div>
  );
}

export async function backupReminder() {
  const last = await kvGet<number>("lastBackup", 0);
  const n = await db.analyses.count();
  const snoozed = await kvGet<number>("backupSnooze", 0);
  if (n >= 3 && Date.now() - last > 14 * 864e5 && Date.now() > snoozed) {
    toast(`你有 ${n} 張分析圖，${last ? "已超過 14 天" : "還沒有"}下載備份。可到「設定」下載完整備份。`, "info");
    await kvSet("backupSnooze", Date.now() + 3 * 864e5);
  }
}
