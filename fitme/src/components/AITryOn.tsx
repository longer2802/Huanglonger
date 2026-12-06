/**
 * AI 生成穿搭（V3.1）。
 * 使用者只要：選全身照 → 匯入上衣／褲子 → 按「AI 生成穿搭」。不需要調整衣服位置、大小、角度，也不需要畫遮罩：
 * 主機上的 FASHN VTON v1.5（Apache-2.0）直接參考人物照與商品照，重新生成穿好衣服的照片。
 * 照片只送到使用者自己的 AI 主機；進度只顯示主機回報的真實步數；沒有可用主機時不會假裝可以生成。
 */
import { AlertTriangle, Columns2, Cpu, Download, ExternalLink, Heart, ImagePlus, Loader2, Maximize2, Minimize2, Plus, RefreshCw, Ruler, Save, Server, Sparkles, Trash2, UserRound, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AI_CLOTH_TYPE, AI_VERIFIED, ExternalDemoProvider, LocalAIProvider, type PhotoType } from "../engine/providers";
import { AIHost, detectSameOrigin, HOST_STATE_LABEL, HostError, loadConfig, normalizeUrl, saveConfig, uiState, type Health, type HostConfig, type HostUiState, type Job, type SystemInfo } from "../lib/aiHost";
import { kvGet, kvSet } from "../lib/db";
import { download } from "../lib/image";
import type { BodyPhoto, Garment } from "../lib/types";
import { CATEGORY_LABEL } from "../lib/types";
import { askConfirm, Seg, Sheet, useBlobURL } from "./ui";
/* ---------- AI 主機連線狀態 ---------- */

export function useAIHost() {
  const [cfg, setCfgState] = useState<HostConfig | null | undefined>(undefined);
  const [health, setHealth] = useState<Health | null>(null);
  const [err, setErr] = useState<HostError | null>(null);
  useEffect(() => {
    (async () => {
      const saved = await loadConfig();
      if (saved) return setCfgState(saved);
      setCfgState((await detectSameOrigin()) ? { url: "" } : null);
    })();
  }, []);
  const host = useMemo(() => (cfg ? new AIHost(cfg) : null), [cfg]);
  const refresh = useCallback(async () => {
    if (!host) return;
    try {
      setHealth(await host.health());
      setErr(null);
    } catch (e) {
      setHealth(null);
      setErr(e instanceof HostError ? e : new HostError(String(e)));
    }
  }, [host]);
  useEffect(() => {
    if (!host) return;
    void refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [host, refresh]);
  const setCfg = (c: HostConfig) => {
    setCfgState(c);
    void saveConfig(c);
  };
  return { cfg, host, health, err, refresh, setCfg, state: uiState(health, err, !!cfg) };
}
export type HostCtl = ReturnType<typeof useAIHost>;

const STATE_STYLE: Record<HostUiState, string> = {
  unset: "bg-slate-100 text-slate-600",
  offline: "bg-red-50 text-red-700",
  unpaired: "bg-amber-100 text-amber-800",
  loading: "bg-amber-100 text-amber-800",
  ready: "bg-forest-100 text-forest-800",
  busy: "bg-sky-100 text-sky-800",
  done: "bg-forest-100 text-forest-800",
  oom: "bg-red-50 text-red-700",
  nodevice: "bg-red-50 text-red-700",
  error: "bg-red-50 text-red-700",
};
export function HostChip({ state }: { state: HostUiState }) {
  return <span role="status" aria-label={`AI 主機狀態：${HOST_STATE_LABEL[state]}`} className={`chip ${STATE_STYLE[state]}`}>{state === "loading" || state === "busy" ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}{HOST_STATE_LABEL[state]}</span>;
}

/* ---------- AI 主機設定 ---------- */

export function AIHostSheet({ ctl, onClose, toast }: { ctl: HostCtl; onClose: () => void; toast: (m: string) => void }) {
  const [url, setUrl] = useState(ctl.cfg?.url ?? "");
  const [code, setCode] = useState("");
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sameOrigin = ctl.cfg?.url === "";

  useEffect(() => {
    if (!ctl.host || ctl.state === "offline" || ctl.state === "unpaired" || ctl.state === "unset") return setInfo(null);
    ctl.host.systemInfo().then(setInfo, () => setInfo(null));
  }, [ctl.host, ctl.state]);

  const connect = async (raw: string) => {
    const u = raw === "" ? "" : normalizeUrl(raw);
    if (location.protocol === "https:" && u.startsWith("http:")) setMsg("提醒：這個網頁是 HTTPS，瀏覽器會擋住連到 http:// 主機的要求。請直接用手機開啟 AI 主機提供的 FitMe 網址（見說明），或替主機設定區網 HTTPS。");
    else setMsg(null);
    setBusy(true);
    try {
      const h = await new AIHost({ url: u }).health();
      ctl.setCfg({ url: u });
      setUrl(u);
      toast(h.paired ? "已連上 AI 主機" : "已找到 AI 主機，請輸入配對碼");
    } catch (e) {
      setMsg(`${(e as Error).message}。請確認主機已啟動（start 腳本）且手機與電腦在同一個 Wi-Fi。`);
    }
    setBusy(false);
  };
  const pair = async () => {
    if (!ctl.cfg) return;
    setBusy(true);
    try {
      const token = await new AIHost(ctl.cfg).pair(code);
      ctl.setCfg({ ...ctl.cfg, token });
      setCode("");
      toast("配對完成");
    } catch (e) {
      setMsg(`配對失敗：${(e as Error).message}`);
    }
    setBusy(false);
  };
  const gpus = info?.system.torch?.gpus ?? [];
  const m = info?.model;

  return (
    <Sheet title="AI 主機設定" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <div className="card space-y-2">
          <div className="flex items-center justify-between"><span className="font-bold">連線狀態</span><HostChip state={ctl.state} /></div>
          <p className="text-xs text-slate-500">{sameOrigin ? "這個網頁就是由 AI 主機提供（同一個來源），不用另外填位址。" : ctl.cfg ? `目前主機：${ctl.cfg.url}` : "還沒有設定 AI 主機。"}</p>
          {ctl.err && ctl.state === "offline" ? <p className="text-xs text-red-600">{ctl.err.message}</p> : null}
        </div>

        <div className="card space-y-2">
          <label className="block">
            <span className="label">AI 主機位址（區域網路）</span>
            <input className="field" value={url} placeholder="例如 192.168.1.20:8765" onChange={(e) => setUrl(e.target.value)} aria-label="AI 主機位址" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary flex-1" disabled={busy || !url.trim()} onClick={() => connect(url)}><Server className="h-4 w-4" /> 連線</button>
            <button className="btn-ghost" disabled={busy} onClick={() => connect("http://127.0.0.1:8765")}>這台電腦</button>
            <button className="btn-ghost" disabled={busy} onClick={() => connect("")}>同源偵測</button>
          </div>
          {ctl.state === "unpaired" ? (
            <div className="space-y-2 rounded-xl bg-amber-50 p-3">
              <p className="text-xs text-amber-900">從其他裝置（手機）連線需要配對。請輸入 AI 主機視窗上顯示的 6 位數配對碼。</p>
              <div className="flex gap-2">
                <input className="field num" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} aria-label="配對碼" placeholder="000000" />
                <button className="btn-primary" disabled={busy || code.length !== 6} onClick={pair}>配對</button>
              </div>
            </div>
          ) : null}
          {msg ? <p className="text-xs text-red-600" role="alert">{msg}</p> : null}
        </div>

        {info ? (
          <div className="card space-y-1.5 text-xs text-slate-600">
            <p className="flex items-center gap-1 font-bold text-slate-800"><Cpu className="h-4 w-4" /> 主機硬體與模型</p>
            <p>GPU：{gpus.length ? gpus.map((g) => `${g.name}（${g.vram_gb} GB）`).join("、") : "沒有偵測到 NVIDIA GPU"}</p>
            <p>運算裝置：{m?.device ?? "—"}・設定：{m?.profile ? `${m.profile.name}（${m.profile.width}×${m.profile.height}、${m.profile.steps} 步、${m.profile.dtype}）` : "—"}</p>
            {m?.profile?.note ? <p className="text-amber-700">{m.profile.note}</p> : null}
            <p>模型：{HOST_STATE_LABEL[uiState({ app: "fitme-ai", version: "", model: m!.state, paired: true, busy: false }, null, true)]}{m?.load_seconds ? `（載入 ${m.load_seconds} 秒）` : ""}</p>
            {m?.error ? <p className="text-red-600">{m.error}</p> : null}
            <p>模型：{m?.engine === "fashn-vton-1.5" ? "FASHN VTON v1.5（免遮罩）" : `CatVTON・自動遮罩${m?.automask ? "可用" : "不可用"}`}</p>
            <p>上傳上限 {info.limits.max_upload_mb} MB・排隊上限 {info.limits.max_queue}・結果 {info.limits.result_ttl_hours} 小時後自動刪除</p>
            <p className="text-amber-800">{info.license}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {m && (m.state === "not_loaded" || m.state === "error") ? <button className="btn-soft" onClick={() => ctl.host!.load().then(ctl.refresh)}>載入模型</button> : null}
              <button className="btn-ghost" onClick={async () => { if (await askConfirm("刪除 AI 主機上所有暫存的試穿照片與結果？", "全部刪除", true)) { await ctl.host!.clearAll().catch(() => null); toast("已清除主機暫存"); } }}><Trash2 className="h-4 w-4" /> 清除主機暫存</button>
            </div>
          </div>
        ) : null}

        <div className="rounded-2xl bg-white p-3 text-xs leading-relaxed text-slate-600">
          <p className="mb-1 font-bold text-slate-800">手機怎麼連到家裡電腦的 AI 主機？</p>
          <ol className="list-decimal space-y-1 pl-4">
            <li>在有 NVIDIA 顯示卡的電腦執行 <code>start</code> 腳本（Windows：<code>start.bat</code>；macOS／Linux：<code>./start.sh</code>）。</li>
            <li>手機與電腦連同一個 Wi-Fi，用手機瀏覽器開啟主機視窗顯示的網址（例如 <code>http://192.168.1.20:8765</code>）。FitMe 會由主機直接提供，自動連線。</li>
            <li>輸入主機視窗上的 6 位數配對碼。</li>
          </ol>
          <p className="mt-1">主機預設只在你的區域網路內，不會公開到網際網路。詳細步驟見 <code>AI_BACKEND_SETUP.md</code>。</p>
        </div>
      </div>
    </Sheet>
  );
}


/* ---------- 主畫面 ---------- */

interface Props {
  photo: BodyPhoto;
  garments: Garment[];
  topId?: string;
  bottomId?: string;
  ctl: HostCtl;
  onPick: (g: Garment) => void;
  onUnpick: (slot: "top" | "bottom") => void;
  onOpenHost: () => void;
  onImport: (k: "top" | "bottom") => void;
  onPhoto: () => void;
  onSize: (g: Garment) => void;
  onSaveGarment: (g: Garment) => void;
  onFavorite: (gs: Garment[], preview: Blob) => void;
  onSaveLook: (look: { blob: Blob; garmentIds: string[]; engine: string }) => void;
  toast: (m: string) => void;
}

type Phase = { k: "idle" } | { k: "sending" } | { k: "running"; job: Job } | { k: "done"; job: Job; result: Blob; ids: string[] } | { k: "failed"; msg: string; code?: string | null };
const ENGINE_LABEL: Record<string, string> = { "fashn-vton-1.5": "FASHN VTON v1.5", catvton: "CatVTON" };

export default function AITryOn({ photo, garments, topId, bottomId, ctl, onPick, onUnpick, onOpenHost, onImport, onPhoto, onSize, onSaveGarment, onFavorite, onSaveLook, toast }: Props) {
  const usable = garments.filter((g) => AI_CLOTH_TYPE[g.category]);
  const top = usable.find((g) => g.id === topId);
  const bottom = usable.find((g) => g.id === bottomId);
  const picked = [top, bottom].filter((g): g is Garment => !!g);
  const [phase, setPhase] = useState<Phase>({ k: "idle" });
  const [seed, setSeed] = useState(42);
  const [view, setView] = useState<"ai" | "compare" | "original">("ai");
  const [split, setSplit] = useState(0.5);
  const [full, setFull] = useState(false);
  const poll = useRef({ stop: false });
  const provider = useMemo(() => (ctl.host ? new LocalAIProvider(ctl.host) : null), [ctl.host]);
  const photoUrl = useBlobURL(photo.blob);
  const resultUrl = useBlobURL(phase.k === "done" ? phase.result : null);
  useEffect(() => () => void (poll.current.stop = true), []);

  const maskless = ctl.health?.maskless ?? true;
  const engine = ENGINE_LABEL[ctl.health?.engine ?? ""] ?? ctl.health?.engine ?? "AI";
  const outdated = phase.k === "done" && phase.ids.join() !== picked.map((g) => g.id).join();
  const running = phase.k === "running" || phase.k === "sending";
  const canGenerate = ctl.state === "ready" && picked.length > 0 && !running && (maskless || !!ctl.health?.automask);

  const consentKey = `aiConsent:${ctl.cfg?.url ?? ""}`;
  const generate = async (nextSeed = seed) => {
    if (!provider || !picked.length) return;
    if (!(await kvGet<boolean>(consentKey).catch(() => false))) {
      const where = ctl.cfg?.url ? ctl.cfg.url : "提供這個網頁的電腦";
      const ok = await askConfirm(`你的全身照片與商品照片會傳送到你自己的 AI 主機（${where}）做運算。主機生成完成後刪除輸入照片，結果最多保留數小時，不會上傳到其他地方，也不會拿去訓練模型。要繼續嗎？`, "同意並生成");
      if (!ok) return;
      await kvSet(consentKey, true).catch(() => null);
    }
    poll.current.stop = true;
    poll.current = { stop: false };
    setSeed(nextSeed);
    setPhase({ k: "sending" });
    setView("ai");
    const ids = picked.map((g) => g.id);
    try {
      const job = await provider.submit({ person: photo.blob, seed: nextSeed, garments: picked.map((g) => ({ image: g.original, category: g.category, photoType: g.photoType ?? "flat-lay" })) });
      setPhase({ k: "running", job });
      const end = await provider.waitFor(job.id, (j) => setPhase((p) => (p.k === "running" && p.job.id === j.id ? { k: "running", job: j } : p)), poll.current);
      if (end.status === "done") setPhase({ k: "done", job: end, result: await ctl.host!.result(end.id), ids });
      else if (end.status === "cancelled") setPhase({ k: "idle" });
      else setPhase({ k: "failed", msg: end.error ?? "生成失敗", code: end.error_code });
    } catch (e) {
      if (poll.current.stop) return;
      const he = e as HostError;
      setPhase({ k: "failed", msg: he.status === 503 ? `AI 主機還不能生成：${he.message}` : he.status === 429 ? "AI 主機排隊已滿，請稍後再試" : he.message });
    }
    void ctl.refresh();
  };
  const cancel = async () => {
    if (phase.k !== "running") return;
    await ctl.host?.cancel(phase.job.id).catch(() => null);
    toast("已要求取消，會在目前這一步結束後停止");
  };
  const removeResult = async () => {
    if (phase.k !== "done") return;
    if (!(await askConfirm("刪除這張 AI 生成結果（包含 AI 主機上的暫存）？", "刪除", true))) return;
    await ctl.host?.cancel(phase.job.id).catch(() => null);
    setPhase({ k: "idle" });
  };
  const external = async () => {
    const ok = await askConfirm("這會開啟 FASHN VTON 作者在 Hugging Face 上的官方免費線上 Demo（外部網站）。FitMe 不會替你上傳任何照片；如果你在那個網站上傳照片，照片會送到第三方伺服器，並受該網站的條款、免費排隊與使用限制約束。要開啟嗎？", "開啟外部網站");
    if (ok) window.open(ExternalDemoProvider.URL, "_blank", "noopener,noreferrer");
  };

  const state: HostUiState = running ? "busy" : phase.k === "done" ? "done" : phase.k === "failed" && phase.code === "oom" ? "oom" : ctl.state;
  const showResult = phase.k === "done" && resultUrl && view !== "original";

  return (
    <div className="space-y-3">
      {/* 大型預覽：原始全身照或 AI 結果 */}
      <div className={full ? "fixed inset-0 z-40 flex flex-col bg-black pt-safe" : ""}>
        <div className={`relative mx-auto flex items-center justify-center overflow-hidden ${full ? "flex-1 bg-black" : "h-[58dvh] min-h-[320px] rounded-3xl bg-cream-200"}`}>
          {photoUrl ? <img src={showResult ? resultUrl : photoUrl} alt={showResult ? "AI 生成穿搭照片" : "我的全身照"} className="block max-h-full max-w-full object-contain" /> : null}
          {showResult && view === "compare" && photoUrl ? (
            <>
              <img src={photoUrl} alt="原始全身照" className="pointer-events-none absolute left-1/2 top-1/2 max-h-full max-w-full -translate-x-1/2 -translate-y-1/2 object-contain" style={{ clipPath: `inset(0 ${100 - split * 100}% 0 0)` }} />
              <input type="range" min={0} max={1} step={0.01} value={split} onChange={(e) => setSplit(+e.target.value)} aria-label="前後比較滑桿" className="absolute inset-x-6 bottom-4" />
            </>
          ) : null}
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-forest-800 shadow-sm">{showResult ? `AI 穿搭視覺模擬・${engine}` : "原始照片"}</span>
          <button className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/85 text-forest-800 shadow-sm" aria-label={full ? "離開全螢幕" : "全螢幕預覽"} onClick={() => setFull(!full)}>
            {full ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
          {running ? (
            <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-white/95 p-3 shadow" aria-live="polite">
              <p className="flex items-center gap-2 text-sm font-bold"><Loader2 className="h-4 w-4 animate-spin" />{phase.k === "sending" ? "傳送照片到 AI 主機…" : phase.job.status === "queued" ? `排隊中${phase.job.queue_position ? `（前面還有 ${phase.job.queue_position} 個）` : ""}` : phase.job.stage}</p>
              {phase.k === "running" && phase.job.total ? (
                <>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-cream-200" role="progressbar" aria-label="生成進度" aria-valuemin={0} aria-valuemax={phase.job.total} aria-valuenow={phase.job.step}>
                    <div className="h-full bg-forest-600 transition-all" style={{ width: `${(phase.job.step / phase.job.total) * 100}%` }} />
                  </div>
                  <p className="num mt-1 text-xs text-slate-500">生成步數 {phase.job.step} / {phase.job.total}・已經過 {phase.job.elapsed_s} 秒</p>
                </>
              ) : null}
              {phase.k === "running" ? <button className="btn-ghost mt-2 h-9 min-h-0 w-full text-xs" onClick={cancel}><X className="h-4 w-4" /> 取消生成</button> : null}
            </div>
          ) : null}
        </div>
        {full && phase.k === "done" ? (
          <div className="pb-safe flex justify-center p-3">
            <Seg label="檢視" value={view} onChange={setView} options={[["ai", "AI 穿搭"], ["compare", "前後比較"], ["original", "原始照片"]]} />
          </div>
        ) : null}
      </div>

      {phase.k === "done" ? <Seg label="檢視" value={view} onChange={setView} options={[["ai", "AI 穿搭"], ["compare", "前後比較"], ["original", "原始照片"]]} /> : null}

      {/* 主要按鈕 */}
      <div className="grid grid-cols-4 gap-2">
        <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={onPhoto}><UserRound className="h-5 w-5" />我的全身照</button>
        <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => onImport("top")}><Plus className="h-5 w-5" />匯入上衣</button>
        <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => onImport("bottom")}><Plus className="h-5 w-5" />匯入褲子</button>
        <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => (picked[0] ? onSize(picked[0]) : toast("請先匯入商品"))}><Ruler className="h-5 w-5" />尺寸推薦</button>
      </div>
      <button className="btn-primary h-14 w-full text-base" disabled={!canGenerate} onClick={() => generate(phase.k === "done" ? Math.floor(Math.random() * 1e6) : seed)}>
        <Sparkles className="h-5 w-5" /> {phase.k === "done" && !outdated ? "重新生成穿搭" : "AI 生成穿搭"}
      </button>

      {/* 已選商品 */}
      <div className="card space-y-2 p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold">要試穿的商品</p>
          <span className="flex items-center gap-1.5"><HostChip state={state} /><button className="btn-ghost h-8 min-h-0 px-2 text-xs" onClick={onOpenHost}><Server className="h-3.5 w-3.5" /> 主機</button></span>
        </div>
        {(["top", "bottom"] as const).map((slot) => {
          const g = slot === "top" ? top : bottom;
          return g ? (
            <PickedRow key={slot} g={g} onRemove={() => onUnpick(slot)} onPhotoType={(photoType) => onSaveGarment({ ...g, photoType })} />
          ) : (
            <button key={slot} className="flex w-full items-center gap-2 rounded-xl border border-dashed border-cream-300 p-2 text-left text-xs text-slate-500" onClick={() => onImport(slot)}>
              <ImagePlus className="h-5 w-5" />{slot === "top" ? "還沒有上衣：匯入短袖上衣（選填）" : "還沒有褲子：匯入長褲（選填）"}
            </button>
          );
        })}
        {usable.length > picked.length ? (
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
            {usable.filter((g) => g.id !== topId && g.id !== bottomId).sort((a, b) => b.createdAt - a.createdAt).map((g) => <GThumb key={g.id} g={g} onClick={() => onPick(g)} />)}
          </div>
        ) : null}
        {picked.length === 2 ? <p className="text-[11px] text-amber-700">上衣＋褲子會分兩階段生成：先換上衣，再以結果換褲子（保留第一階段的上衣）。多一次生成，人物或細節可能稍微失真，請比對原始照片。</p> : null}
        {picked.some((g) => !AI_VERIFIED.includes(g.category)) ? <p className="text-[11px] text-amber-700">部分類別尚未以真實商品照完成實機驗證，結果可能不穩定。</p> : null}
      </div>

      {ctl.state !== "ready" && !running ? (
        <div className="rounded-2xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          {ctl.state === "unset" || ctl.state === "offline" ? "AI 生成穿搭要在你自己有 NVIDIA 顯示卡的電腦上執行 FitMe AI 主機（免費開源模型，不使用付費 API）。目前沒有連到主機，所以不能生成。" : ctl.state === "unpaired" ? "已找到 AI 主機，請到「主機」輸入配對碼。" : ctl.state === "loading" ? "AI 主機正在載入模型，第一次可能需要數分鐘。" : ctl.state === "nodevice" ? "AI 主機沒有找到可用的 GPU，無法生成。" : ctl.state === "busy" ? "AI 主機正在處理其他任務。" : "AI 主機的模型發生錯誤，請到「主機」查看。"}
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn-soft h-9 min-h-0 text-xs" onClick={onOpenHost}>設定 AI 主機</button>
            <button className="btn-ghost h-9 min-h-0 text-xs" onClick={external}><ExternalLink className="h-3.5 w-3.5" /> 官方免費線上 Demo（外部）</button>
          </div>
        </div>
      ) : null}
      {ctl.state === "ready" && !maskless && !ctl.health?.automask ? <p className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">目前主機使用的模型需要自動遮罩，但主機沒有安裝自動遮罩元件。請改用預設的 FASHN VTON 引擎（start 腳本不加 --engine）。</p> : null}

      {phase.k === "failed" ? <p role="alert" className="flex gap-2 rounded-2xl bg-red-50 p-3 text-xs text-red-800"><AlertTriangle className="h-4 w-4 shrink-0" />{phase.code === "oom" ? `GPU 記憶體不足：${phase.msg}` : `生成失敗，沒有產生穿搭照片：${phase.msg}`}</p> : null}

      {phase.k === "done" ? (
        <div className="card space-y-2 p-3">
          {outdated ? <p className="text-[11px] text-amber-700">商品已經更換，這張是之前的生成結果。按「AI 生成穿搭」產生新的。</p> : null}
          <div className="flex gap-2">
            {[...picked.filter((g) => phase.ids.includes(g.id))].map((g) => <RefThumb key={g.id} g={g} />)}
            <p className="flex-1 text-[11px] leading-relaxed text-slate-500">
              {engine}・{phase.job.size ? `${phase.job.size[0]}×${phase.job.size[1]}・` : ""}{phase.job.steps} 步{(phase.job.garments?.length ?? 1) > 1 ? `×${phase.job.garments!.length} 階段` : ""}・seed {phase.job.seed}・耗時 {phase.job.elapsed_s} 秒{phase.job.peak_vram_gb ? `・GPU 記憶體峰值 ${phase.job.peak_vram_gb} GB` : ""}
            </p>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" disabled={!canGenerate} onClick={() => generate(Math.floor(Math.random() * 1e6))}><RefreshCw className="h-5 w-5" />重新生成</button>
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => (onSaveLook({ blob: phase.result, garmentIds: phase.ids, engine }), toast("已儲存穿搭"))}><Save className="h-5 w-5" />儲存穿搭</button>
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => download(phase.result, `FitMe-AI-${new Date().toISOString().slice(0, 10)}.png`).then(() => toast("已下載 AI 穿搭圖"), () => toast("沒有下載"))}><Download className="h-5 w-5" />下載圖片</button>
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => onFavorite(usable.filter((g) => phase.ids.includes(g.id)), phase.result)}><Heart className="h-5 w-5" />商品收藏</button>
          </div>
          <button className="btn-ghost h-9 min-h-0 w-full text-xs" onClick={removeResult}><Trash2 className="h-4 w-4" /> 刪除這張結果</button>
        </div>
      ) : null}

      <p className="flex items-start gap-1 text-[11px] leading-relaxed text-slate-400"><Columns2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />AI 穿搭視覺模擬：由 AI 重新生成穿著效果，只用來看視覺感受，可能出現細節、文字或手部錯誤；不能用來判斷衣服實際是否合身，尺寸請看「尺寸推薦」（依量測資料與尺寸表計算）。</p>
      <p className="flex items-start gap-1 text-[11px] text-slate-400"><Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0" />{maskless ? "FASHN VTON v1.5（Apache-2.0）在你自己的電腦上運算，不需要調整衣服位置或畫遮罩。" : "CatVTON（CC BY-NC-SA 4.0，僅限個人非商業測試）。"}</p>
    </div>
  );
}

function PickedRow({ g, onRemove, onPhotoType }: { g: Garment; onRemove: () => void; onPhotoType: (p: PhotoType) => void }) {
  const url = useBlobURL(g.original);
  return (
    <div className="flex items-center gap-2" aria-label={`已選 ${g.name}`}>
      <div className="checker h-16 w-12 shrink-0 overflow-hidden rounded-lg">{url ? <img src={url} alt="" className="h-full w-full object-contain" /> : null}</div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-xs font-semibold">{CATEGORY_LABEL[g.category]}・{g.name}</p>
        <select className="field h-8 text-xs" aria-label={`${g.name} 商品照片類型`} value={g.photoType ?? "flat-lay"} onChange={(e) => onPhotoType(e.target.value as PhotoType)}>
          <option value="flat-lay">平拍／去背商品照</option>
          <option value="model">模特兒穿著照</option>
        </select>
      </div>
      <button className="btn-ghost h-9 min-h-0 px-2" aria-label={`不試穿 ${g.name}`} onClick={onRemove}><X className="h-4 w-4" /></button>
    </div>
  );
}

function RefThumb({ g }: { g: Garment }) {
  const url = useBlobURL(g.original);
  return <div className="checker h-20 w-14 shrink-0 overflow-hidden rounded-lg">{url ? <img src={url} alt={`商品參考 ${g.name}`} className="h-full w-full object-contain" /> : null}</div>;
}

function GThumb({ g, onClick }: { g: Garment; onClick: () => void }) {
  const url = useBlobURL(g.cutout);
  return (
    <button onClick={onClick} aria-label={`選擇 ${g.name}`} className="checker relative h-16 w-12 shrink-0 overflow-hidden rounded-lg border-2 border-cream-200">
      {url ? <img src={url} alt="" className="h-full w-full object-contain p-0.5" /> : null}
      <span className="absolute inset-x-0 bottom-0 truncate bg-white/85 px-0.5 text-[8px] text-slate-600">{CATEGORY_LABEL[g.category]}</span>
    </button>
  );
}
