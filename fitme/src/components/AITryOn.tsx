/**
 * AI 生成穿搭（V3.2：線上生成）。
 * 使用者只要：選全身照 → 匯入上衣／褲子 → 按「AI 生成穿搭」。不需要調整衣服位置、大小、角度，也不需要畫遮罩：
 * 照片（經使用者同意後）送到 FASHN VTON v1.5 官方在 Hugging Face 的免費 Space，由 AI 重新生成穿好衣服的照片。
 * 狀態只顯示 Space 回報的真實事件；額度用完、排隊已滿、服務關閉時如實顯示失敗，不會用 2D 疊圖冒充。
 */
import { AlertTriangle, Cloud, Columns2, Download, ExternalLink, Heart, ImagePlus, KeyRound, Loader2, Maximize2, Minimize2, Plus, RefreshCw, Ruler, Save, Settings2, Sparkles, Trash2, UserRound, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AI_CLOTH_TYPE, AI_VERIFIED, OnlineFashnProvider, type PhotoType } from "../engine/providers";
import { kvGet, kvSet } from "../lib/db";
import { download } from "../lib/image";
import { DEFAULT_STEPS, OnlineError, SPACE_PAGE, TOKEN_PAGE, validToken, type OnlineErrorCode, type OnlineResult, type OnlineStatus } from "../lib/onlineTryOn";
import type { BodyPhoto, Garment } from "../lib/types";
import { CATEGORY_LABEL } from "../lib/types";
import { askConfirm, Seg, Sheet, useBlobURL } from "./ui";

/* ---------- 線上生成設定（同意、Hugging Face token） ---------- */

const CONSENT_KEY = "onlineConsent";
const TOKEN_KEY = "hfToken";

export function useOnlineSettings() {
  const [token, setTokenState] = useState("");
  const [consent, setConsentState] = useState(false);
  useEffect(() => {
    kvGet<string>(TOKEN_KEY).then((t) => setTokenState(t ?? ""), () => null);
    kvGet<boolean>(CONSENT_KEY).then((c) => setConsentState(!!c), () => null);
  }, []);
  const setToken = useCallback((t: string) => {
    setTokenState(t);
    void kvSet(TOKEN_KEY, t).catch(() => null);
  }, []);
  const setConsent = useCallback((c: boolean) => {
    setConsentState(c);
    void kvSet(CONSENT_KEY, c).catch(() => null);
  }, []);
  return { token, setToken, consent, setConsent };
}
export type OnlineSettings = ReturnType<typeof useOnlineSettings>;

export function OnlineChip({ s }: { s: OnlineSettings }) {
  const ok = validToken(s.token);
  return (
    <span role="status" aria-label={`線上生成：${ok ? "已設定 Hugging Face token" : "未登入（免費額度較少）"}`} className={`chip ${ok ? "bg-forest-100 text-forest-800" : "bg-slate-100 text-slate-600"}`}>
      <Cloud className="mr-1 h-3 w-3" />{ok ? "線上・已設定 token" : "線上・未登入"}
    </span>
  );
}

export function OnlineSheet({ s, onClose, toast }: { s: OnlineSettings; onClose: () => void; toast: (m: string) => void }) {
  const [draft, setDraft] = useState(s.token);
  const bad = draft.trim() !== "" && !validToken(draft);
  return (
    <Sheet title="線上生成設定" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <div className="card space-y-2 text-xs leading-relaxed text-slate-600">
          <p className="font-bold text-slate-800">怎麼運作</p>
          <p>按「AI 生成穿搭」時，你的全身照與商品照會上傳到 FASHN VTON v1.5（Apache-2.0 開源模型）官方在 <b>Hugging Face</b> 上的免費線上 Demo，由對方的免費 GPU 生成後回傳。FitMe 不收費、不使用付費 API。</p>
          <p>免費 GPU 有排隊與<b>每日額度</b>：沒登入時額度很少（可能只夠幾張），上衣＋褲子要生成兩次。額度用完就會顯示失敗，請隔天再試或填入下面的 token。</p>
          <p className="text-amber-800">照片會離開你的手機、送到第三方伺服器，受 Hugging Face 與該 Demo 的條款約束；FitMe 無法控制對方如何處理。請不要上傳不想給別人看到的照片。這是官方免費 Demo，不適合正式商業營運。</p>
          <a className="inline-flex items-center gap-1 text-forest-700 underline" href={SPACE_PAGE} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3.5 w-3.5" /> 官方 Demo 頁面</a>
        </div>

        <div className="card space-y-2">
          <p className="flex items-center gap-1 font-bold"><KeyRound className="h-4 w-4" /> Hugging Face token（選填）</p>
          <p className="text-xs text-slate-500">
            用你自己的 Hugging Face <b>免費帳號</b>建立一個「Read」權限的 token，可以取得比未登入更多的免費 GPU 額度。不需要信用卡。token 只存在這支手機，只會送給 Hugging Face。
            <a className="ml-1 text-forest-700 underline" href={TOKEN_PAGE} target="_blank" rel="noopener noreferrer">建立 token</a>
          </p>
          <input className="field font-mono text-xs" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="hf_xxxxxxxx" aria-label="Hugging Face token" autoComplete="off" spellCheck={false} />
          {bad ? <p className="text-xs text-red-600">格式不對：token 應該以 hf_ 開頭。</p> : null}
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={bad} onClick={() => (s.setToken(draft.trim()), toast(draft.trim() ? "已儲存 token" : "已清除 token"))}>儲存</button>
            <button className="btn-ghost" onClick={() => (setDraft(""), s.setToken(""), toast("已清除 token"))}>清除</button>
          </div>
        </div>

        <div className="card flex items-center justify-between gap-2 text-xs">
          <span>{s.consent ? "你已同意把照片送到官方線上 Demo 生成。" : "尚未同意上傳照片；第一次生成時會詢問。"}</span>
          {s.consent ? <button className="btn-ghost h-9 min-h-0 shrink-0 text-xs" onClick={() => (s.setConsent(false), toast("已撤回同意"))}>撤回同意</button> : null}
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
  online: OnlineSettings;
  onPick: (g: Garment) => void;
  onUnpick: (slot: "top" | "bottom") => void;
  onOpenSettings: () => void;
  onImport: (k: "top" | "bottom") => void;
  onPhoto: () => void;
  onSize: (g: Garment) => void;
  onSaveGarment: (g: Garment) => void;
  onFavorite: (gs: Garment[], preview: Blob) => void;
  onSaveLook: (look: { blob: Blob; garmentIds: string[]; engine: string }) => void;
  toast: (m: string) => void;
}

type Phase =
  | { k: "idle" }
  | { k: "running"; st: OnlineStatus; t0: number }
  | { k: "done"; run: OnlineResult; ids: string[] }
  | { k: "failed"; msg: string; code: OnlineErrorCode };
const ENGINE = "FASHN VTON v1.5（線上）";
const provider = new OnlineFashnProvider();

function statusText(st: OnlineStatus) {
  const pre = st.stages > 1 ? `第 ${st.stage}／${st.stages} 階段：${st.garment}・` : "";
  const eta = st.eta ? `（官方預估約 ${Math.round(st.eta)} 秒）` : "";
  if (st.phase === "connecting") return "連線到官方線上 Demo…";
  if (st.phase === "queued") return `${pre}排隊中${st.position ? `，前面還有 ${st.position} 位` : ""}${eta}`;
  if (st.phase === "running") return `${pre}雲端 GPU 生成中${eta}`;
  return `${pre}下載生成結果…`;
}

export default function AITryOn({ photo, garments, topId, bottomId, online, onPick, onUnpick, onOpenSettings, onImport, onPhoto, onSize, onSaveGarment, onFavorite, onSaveLook, toast }: Props) {
  const usable = garments.filter((g) => AI_CLOTH_TYPE[g.category]);
  const top = usable.find((g) => g.id === topId);
  const bottom = usable.find((g) => g.id === bottomId);
  const picked = [top, bottom].filter((g): g is Garment => !!g);
  const [phase, setPhase] = useState<Phase>({ k: "idle" });
  const [seed, setSeed] = useState(42);
  const [view, setView] = useState<"ai" | "compare" | "original">("ai");
  const [split, setSplit] = useState(0.5);
  const [full, setFull] = useState(false);
  const [now, setNow] = useState(Date.now());
  const sig = useRef<{ cancelled: boolean; cancel?: () => void }>({ cancelled: false });
  const photoUrl = useBlobURL(photo.blob);
  const resultUrl = useBlobURL(phase.k === "done" ? phase.run.result : null);
  useEffect(() => () => { sig.current.cancelled = true; sig.current.cancel?.(); }, []);
  useEffect(() => {
    if (phase.k !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase.k]);

  const outdated = phase.k === "done" && phase.ids.join() !== picked.map((g) => g.id).join();
  const running = phase.k === "running";
  const canGenerate = picked.length > 0 && !running;

  const generate = async (nextSeed = seed) => {
    if (!picked.length || running) return;
    if (!online.consent) {
      const ok = await askConfirm(
        "你的全身照片與商品照片會上傳到 FASHN VTON 官方在 Hugging Face 上的免費線上 Demo（第三方伺服器）生成，受 Hugging Face 與該 Demo 的條款約束，FitMe 無法控制對方如何處理。FitMe 不會把照片送到其他地方，也不會拿去訓練模型。免費 GPU 有排隊與每日額度。要繼續嗎？",
        "同意並生成",
      );
      if (!ok) return;
      online.setConsent(true);
    }
    sig.current.cancelled = true;
    sig.current.cancel?.();
    const s = { cancelled: false } as { cancelled: boolean; cancel?: () => void };
    sig.current = s;
    setSeed(nextSeed);
    setView("ai");
    const ids = picked.map((g) => g.id);
    const t0 = Date.now();
    setNow(t0);
    setPhase({ k: "running", t0, st: { phase: "connecting", stage: 1, stages: picked.length, garment: "" } });
    try {
      const run = await provider.generate({
        person: photo.blob,
        seed: nextSeed,
        steps: DEFAULT_STEPS,
        token: online.token,
        garments: picked.map((g) => ({ image: g.original, category: g.category, photoType: g.photoType ?? "flat-lay", label: layerName(g) })),
        onStatus: (st) => !s.cancelled && setPhase({ k: "running", t0, st }),
        signal: s,
      });
      if (!s.cancelled) setPhase({ k: "done", run, ids });
    } catch (e) {
      if (s.cancelled) return;
      const oe = e instanceof OnlineError ? e : new OnlineError((e as Error).message ?? String(e), "error");
      setPhase(oe.code === "cancelled" ? { k: "idle" } : { k: "failed", msg: oe.message, code: oe.code });
    }
  };
  const cancel = () => {
    if (!running) return;
    sig.current.cancelled = true;
    sig.current.cancel?.();
    setPhase({ k: "idle" });
    toast("已取消生成");
  };
  const removeResult = async () => {
    if (phase.k !== "done") return;
    if (!(await askConfirm("刪除這張 AI 生成結果？", "刪除", true))) return;
    setPhase({ k: "idle" });
  };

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
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-forest-800 shadow-sm">{showResult ? `AI 穿搭視覺模擬・${ENGINE}` : "原始照片"}</span>
          <button className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/85 text-forest-800 shadow-sm" aria-label={full ? "離開全螢幕" : "全螢幕預覽"} onClick={() => setFull(!full)}>
            {full ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
          {phase.k === "running" ? (
            <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-white/95 p-3 shadow" aria-live="polite">
              <p className="flex items-center gap-2 text-sm font-bold"><Loader2 className="h-4 w-4 shrink-0 animate-spin" /><span role="status" aria-label="生成狀態">{statusText(phase.st)}</span></p>
              <p className="num mt-1 text-xs text-slate-500">已經過 {Math.max(0, Math.round((now - phase.t0) / 1000))} 秒・狀態來自官方線上 Demo（沒有步數資訊，所以不顯示百分比）</p>
              <button className="btn-ghost mt-2 h-9 min-h-0 w-full text-xs" onClick={cancel}><X className="h-4 w-4" /> 取消生成</button>
            </div>
          ) : null}
          {phase.k === "failed" ? (
            <div role="alert" className="absolute inset-x-4 bottom-4 space-y-2 rounded-2xl bg-red-50/95 p-3 text-xs text-red-800 shadow">
              <p className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0" />生成失敗，沒有產生穿搭照片：{phase.msg}</p>
              <div className="flex gap-2">
                {phase.code === "quota" ? <button className="btn-soft h-9 min-h-0 text-xs" onClick={onOpenSettings}><KeyRound className="h-3.5 w-3.5" /> 設定 Hugging Face token</button> : null}
                <button className="btn-ghost h-9 min-h-0 text-xs" onClick={() => setPhase({ k: "idle" })}><X className="h-3.5 w-3.5" /> 關閉</button>
              </div>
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
      {!picked.length ? <p className="text-center text-xs text-slate-500">先匯入一件上衣或褲子，再按「AI 生成穿搭」。</p> : null}

      {/* 已選商品 */}
      <div className="card space-y-2 p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold">要試穿的商品</p>
          <span className="flex items-center gap-1.5"><OnlineChip s={online} /><button className="btn-ghost h-8 min-h-0 px-2 text-xs" onClick={onOpenSettings} aria-label="線上生成設定"><Settings2 className="h-3.5 w-3.5" /> 設定</button></span>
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
        {picked.length === 2 ? <p className="text-[11px] text-amber-700">上衣＋褲子會分兩階段生成：先換上衣，再以結果換褲子（保留第一階段的上衣）。會用掉兩次免費額度，人物或細節可能稍微失真，請比對原始照片。</p> : null}
        {picked.some((g) => !AI_VERIFIED.includes(g.category)) ? <p className="text-[11px] text-amber-700">部分類別尚未以真實商品照完成驗證，結果可能不穩定。</p> : null}
      </div>

      {phase.k === "done" ? (
        <div className="card space-y-2 p-3">
          {outdated ? <p className="text-[11px] text-amber-700">商品已經更換，這張是之前的生成結果。按「AI 生成穿搭」產生新的。</p> : null}
          <div className="flex gap-2">
            {[...usable.filter((g) => phase.ids.includes(g.id))].map((g) => <RefThumb key={g.id} g={g} />)}
            <p className="flex-1 text-[11px] leading-relaxed text-slate-500">
              {ENGINE}・{phase.run.steps} 步{phase.run.stages > 1 ? `×${phase.run.stages} 階段` : ""}・seed {phase.run.seed}・耗時 {phase.run.elapsed_s} 秒（含排隊）
            </p>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" disabled={!canGenerate} onClick={() => generate(Math.floor(Math.random() * 1e6))}><RefreshCw className="h-5 w-5" />重新生成</button>
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => (onSaveLook({ blob: phase.run.result, garmentIds: phase.ids, engine: ENGINE }), toast("已儲存穿搭"))}><Save className="h-5 w-5" />儲存穿搭</button>
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => download(phase.run.result, `FitMe-AI-${new Date().toISOString().slice(0, 10)}.${phase.run.result.type.includes("webp") ? "webp" : phase.run.result.type.includes("jpeg") ? "jpg" : "png"}`).then(() => toast("已下載 AI 穿搭圖"), () => toast("沒有下載"))}><Download className="h-5 w-5" />下載圖片</button>
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => onFavorite(usable.filter((g) => phase.ids.includes(g.id)), phase.run.result)}><Heart className="h-5 w-5" />商品收藏</button>
          </div>
          <button className="btn-ghost h-9 min-h-0 w-full text-xs" onClick={removeResult}><Trash2 className="h-4 w-4" /> 刪除這張結果</button>
        </div>
      ) : null}

      <p className="flex items-start gap-1 text-[11px] leading-relaxed text-slate-400"><Columns2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />AI 穿搭視覺模擬：由 AI 重新生成穿著效果，只用來看視覺感受，可能出現細節、文字或手部錯誤；不能用來判斷衣服實際是否合身，尺寸請看「尺寸推薦」（依量測資料與尺寸表計算）。</p>
      <p className="flex items-start gap-1 text-[11px] leading-relaxed text-slate-400"><Cloud className="mt-0.5 h-3.5 w-3.5 shrink-0" />使用 FASHN VTON v1.5（Apache-2.0）官方在 Hugging Face 的免費線上 Demo 生成：照片會上傳到第三方、要排隊、有每日免費額度；FitMe 不收費、不使用付費 API。</p>
    </div>
  );
}

function layerName(g: Garment) {
  return AI_CLOTH_TYPE[g.category] === "upper" ? "上衣" : "褲子";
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
