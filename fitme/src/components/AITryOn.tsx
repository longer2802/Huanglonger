/**
 * AI 擬真試穿（本機 CatVTON）。
 * 照片只送到使用者自己的 AI 主機；進度只顯示後端回報的真實擴散步數；
 * 沒有連上主機、沒有 GPU、模型沒載入時，按鈕不會假裝可以生成。
 */
import { AlertTriangle, Brush, Columns2, Cpu, Download, Eraser, ExternalLink, Heart, Loader2, RefreshCw, RotateCcw, Server, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AI_CLOTH_TYPE, AI_VERIFIED, CatVTONLocalProvider, ExternalDemoProvider } from "../engine/providers";
import { AIHost, detectSameOrigin, HOST_STATE_LABEL, HostError, loadConfig, normalizeUrl, saveConfig, uiState, type Health, type HostConfig, type HostUiState, type Job, type SystemInfo } from "../lib/aiHost";
import { kvGet, kvSet } from "../lib/db";
import { blobToCanvas, downscale, download, imgData, makeCanvas, toBlob } from "../lib/image";
import { backgroundMask } from "../lib/mask";
import type { BodyPhoto, Garment, Landmarks } from "../lib/types";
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

/* ---------- 人物照片前處理：置中裁成 3:4（與 CatVTON 輸入比例相同），遮罩與照片座標一致 ---------- */

interface Prepared { canvas: HTMLCanvasElement; blob: Blob; lm: Landmarks; sil: HTMLCanvasElement | null }
async function preparePerson(photo: BodyPhoto): Promise<Prepared> {
  const src = await blobToCanvas(photo.blob);
  const W = src.width, H = src.height;
  let cw = W, ch = H;
  if (W / H > 3 / 4) cw = Math.round((H * 3) / 4);
  else ch = Math.round((W * 4) / 3);
  const ox = (W - cw) / 2, oy = (H - ch) / 2;
  const k = Math.min(1, 1024 / ch);
  const c = makeCanvas(Math.round(cw * k), Math.round(ch * k));
  c.getContext("2d")!.drawImage(src, ox, oy, cw, ch, 0, 0, c.width, c.height);
  const lm = Object.fromEntries(Object.entries(photo.landmarks).map(([key, p]) => [key, { x: (p.x * W - ox) / cw, y: (p.y * H - oy) / ch }])) as Landmarks;
  return { canvas: c, blob: await toBlob(c, "image/jpeg", 0.92), lm, sil: silhouette(c) };
}

/** 人體輪廓（本機去背，背景單純時才可靠）。前景比例不合理就不用。稍微外擴，讓衣服邊緣有空間。 */
function silhouette(c: HTMLCanvasElement): HTMLCanvasElement | null {
  const small = downscale(c, 360);
  const w = small.width, h = small.height;
  const a = backgroundMask(imgData(small), 38);
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] > 127) n++;
  const cover = n / a.length;
  if (cover < 0.05 || cover > 0.7) return null;
  const r = 3;
  const out = makeCanvas(w, h);
  const ctx = out.getContext("2d")!;
  const d = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let on = false;
      for (let dy = -r; dy <= r && !on; dy++)
        for (let dx = -r; dx <= r && !on; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && a[yy * w + xx] > 127) on = true;
        }
      const i = (y * w + x) * 4;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
      d.data[i + 3] = on ? 255 : 0;
    }
  ctx.putImageData(d, 0, 0);
  return out;
}

/** 商品圖：用去背結果鋪在白底（CatVTON 官方範例是白底商品照） */
async function prepareCloth(g: Garment): Promise<Blob> {
  const src = await blobToCanvas(g.cutout);
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0);
  return toBlob(c, "image/jpeg", 0.92);
}

/** 依人體定位點畫出「要替換的區域」草稿（白色＝要換掉）。只是起點，使用者可以用筆刷修正。 */
export function draftMask(w: number, h: number, L: Landmarks, kind: "upper" | "lower", sil?: HTMLCanvasElement | null): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d")!;
  const P = (p: { x: number; y: number }) => ({ x: p.x * w, y: p.y * h });
  const sL = P(L.shoulderL), sR = P(L.shoulderR), hL = P(L.hipL), hR = P(L.hipR), aL = P(L.ankleL), aR = P(L.ankleR);
  const sw = Math.max(8, Math.hypot(sR.x - sL.x, sR.y - sL.y));
  const torso = Math.max(8, (hL.y + hR.y) / 2 - (sL.y + sR.y) / 2);
  const mx = (sL.x + sR.x) / 2;
  let pts: [number, number][];
  if (kind === "upper") {
    pts = [
      [sL.x - 0.12 * sw, sL.y - 0.1 * sw], [mx - 0.18 * sw, sL.y - 0.2 * sw], [mx + 0.18 * sw, sR.y - 0.2 * sw], [sR.x + 0.12 * sw, sR.y - 0.1 * sw],
      [sR.x + 0.3 * sw, sR.y + 0.3 * sw], [sR.x + 0.3 * sw, sR.y + 0.65 * sw], [hR.x + 0.15 * sw, hR.y + 0.05 * torso],
      [hL.x - 0.15 * sw, hL.y + 0.05 * torso], [sL.x - 0.3 * sw, sL.y + 0.65 * sw], [sL.x - 0.3 * sw, sL.y + 0.3 * sw],
    ];
  } else {
    const hw = Math.max(8, hR.x - hL.x);
    const waistY = (hL.y + hR.y) / 2 - torso * 0.2;
    pts = [[hL.x - 0.3 * hw, waistY], [hR.x + 0.3 * hw, waistY], [hR.x + 0.4 * hw, hR.y + 0.1 * torso], [aR.x + 0.45 * hw, aR.y + 0.01 * h], [aL.x - 0.45 * hw, aL.y + 0.01 * h], [hL.x - 0.4 * hw, hL.y + 0.1 * torso]];
  }
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  // 只保留落在人體輪廓上的部分，避免遮罩蓋到背景（蓋到背景時 AI 會在背景長出衣服）
  if (sil) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(sil, 0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
  }
  return c;
}

/** 遮罩（白色筆畫在透明底）→ 黑白 PNG */
async function maskToBlob(m: HTMLCanvasElement): Promise<Blob> {
  const c = makeCanvas(m.width, m.height);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(m, 0, 0);
  return toBlob(c, "image/png");
}
function maskCoverage(m: HTMLCanvasElement) {
  const d = m.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, m.width, m.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 16) if (d[i] > 127) n++;
  return n / (d.length / 16);
}

/* ---------- 遮罩編輯器 ---------- */

function MaskEditor({ person, mask, version, onEdit }: { person: HTMLCanvasElement; mask: HTMLCanvasElement; version: number; onEdit: () => void }) {
  const view = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<"add" | "erase">("add");
  const [size, setSize] = useState(0.06);
  const drawing = useRef<{ x: number; y: number } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const c = view.current;
    if (!c) return;
    c.width = person.width;
    c.height = person.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(person, 0, 0);
    const tint = makeCanvas(mask.width, mask.height);
    const t = tint.getContext("2d")!;
    t.drawImage(mask, 0, 0);
    t.globalCompositeOperation = "source-in";
    t.fillStyle = "rgba(220,38,38,0.5)";
    t.fillRect(0, 0, tint.width, tint.height);
    ctx.drawImage(tint, 0, 0);
  }, [person, mask, version, tick]);

  const pos = (e: React.PointerEvent) => {
    const b = view.current!.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * mask.width, y: ((e.clientY - b.top) / b.height) * mask.height };
  };
  const stroke = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const ctx = mask.getContext("2d")!;
    ctx.save();
    ctx.globalCompositeOperation = tool === "add" ? "source-over" : "destination-out";
    ctx.strokeStyle = "#fff";
    ctx.lineCap = "round";
    ctx.lineWidth = size * mask.width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x + 0.01, b.y);
    ctx.stroke();
    ctx.restore();
    setTick((n) => n + 1);
  };
  return (
    <div className="space-y-2">
      <div className="flex justify-center rounded-2xl bg-cream-200 p-2">
        <canvas
          ref={view}
          aria-label="服裝替換遮罩（紅色區域會被 AI 重新生成）"
          className="max-h-[48dvh] w-auto max-w-full touch-none rounded-xl"
          style={{ aspectRatio: `${person.width} / ${person.height}` }}
          onPointerDown={(e) => {
            view.current!.setPointerCapture(e.pointerId);
            const p = pos(e);
            drawing.current = p;
            stroke(p, p);
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const p = pos(e);
            stroke(drawing.current, p);
            drawing.current = p;
          }}
          onPointerUp={() => {
            if (drawing.current) onEdit();
            drawing.current = null;
          }}
          onPointerCancel={() => (drawing.current = null)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[180px] flex-1">
          <Seg label="遮罩工具" value={tool} onChange={setTool} options={[["add", "畫筆"], ["erase", "橡皮擦"]]} />
        </div>
        <label className="flex flex-1 items-center gap-2 text-xs text-slate-600">
          {tool === "add" ? <Brush className="h-4 w-4" /> : <Eraser className="h-4 w-4" />}
          <input type="range" aria-label="筆刷大小" min={0.015} max={0.15} step={0.005} value={size} onChange={(e) => setSize(+e.target.value)} className="h-8 min-w-0 flex-1" />
        </label>
      </div>
      <p className="text-[11px] text-slate-500">紅色＝AI 會重新生成的區域。請蓋住原本的衣服（上衣連同手臂袖子位置；褲子到腳踝），不要蓋到臉和手掌。</p>
    </div>
  );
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
            <p>自動遮罩：{m?.automask ? "可用（DensePose＋SCHP）" : `不可用，請手動畫遮罩${m?.automask_error ? `（${m.automask_error}）` : ""}`}</p>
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
  preferId?: string;
  ctl: HostCtl;
  onOpenHost: () => void;
  onImport: () => void;
  onFavorite: (g: Garment, preview: Blob) => void;
  toast: (m: string) => void;
}

type Phase = { k: "idle" } | { k: "sending" } | { k: "running"; job: Job } | { k: "done"; job: Job; result: Blob } | { k: "failed"; msg: string; code?: string | null };

export default function AITryOn({ photo, garments, preferId, ctl, onOpenHost, onImport, onFavorite, toast }: Props) {
  const usable = garments.filter((g) => AI_CLOTH_TYPE[g.category]);
  const [gid, setGid] = useState<string | undefined>(() => (usable.some((g) => g.id === preferId) ? preferId : usable[usable.length - 1]?.id));
  useEffect(() => {
    if (preferId && garments.some((x) => x.id === preferId && AI_CLOTH_TYPE[x.category])) setGid(preferId);
  }, [preferId, garments]);
  const g = usable.find((x) => x.id === gid);
  const kind = g ? AI_CLOTH_TYPE[g.category]! : "upper";
  const [prep, setPrep] = useState<Prepared | null>(null);
  const [mask, setMask] = useState<HTMLCanvasElement | null>(null);
  const [maskVer, setMaskVer] = useState(0);
  const [phase, setPhase] = useState<Phase>({ k: "idle" });
  const [seed, setSeed] = useState(42);
  const [split, setSplit] = useState(0.5);
  const [view, setView] = useState<"result" | "compare">("result");
  const poll = useRef({ stop: false });
  const provider = useMemo(() => (ctl.host ? new CatVTONLocalProvider(ctl.host) : null), [ctl.host]);
  const resultUrl = useBlobURL(phase.k === "done" ? phase.result : null);
  const personUrl = useBlobURL(prep?.blob);

  useEffect(() => {
    let live = true;
    preparePerson(photo).then((p) => live && setPrep(p), () => toast("照片讀取失敗"));
    return () => void (live = false);
  }, [photo, toast]);
  useEffect(() => {
    if (!prep) return;
    setMask(draftMask(prep.canvas.width, prep.canvas.height, prep.lm, kind, prep.sil));
    setMaskVer((v) => v + 1);
  }, [prep, kind]);
  useEffect(() => () => void (poll.current.stop = true), []);

  const autoMask = async () => {
    if (!ctl.host || !prep) return;
    try {
      const b = await ctl.host.autoMask(prep.blob, kind);
      const src = await blobToCanvas(b);
      const c = makeCanvas(prep.canvas.width, prep.canvas.height);
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(src, 0, 0, c.width, c.height);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < d.data.length; i += 4) {
        const on = d.data[i] > 127;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
        d.data[i + 3] = on ? 255 : 0;
      }
      ctx.putImageData(d, 0, 0);
      setMask(c);
      setMaskVer((v) => v + 1);
      toast("已套用自動遮罩，可再用筆刷修正");
    } catch (e) {
      toast(`自動遮罩失敗：${(e as Error).message}`);
    }
  };

  const consentKey = `aiConsent:${ctl.cfg?.url ?? ""}`;
  const generate = async (nextSeed = seed) => {
    if (!provider || !g || !prep || !mask) return;
    if (maskCoverage(mask) < 0.01) return toast("遮罩是空的，請先畫出要替換的衣服區域");
    if (!(await kvGet<boolean>(consentKey).catch(() => false))) {
      const where = ctl.cfg?.url ? ctl.cfg.url : "提供這個網頁的電腦";
      const ok = await askConfirm(`你的全身照片與商品圖會傳送到你自己的 AI 主機（${where}）做運算。主機只在記憶體與暫存資料夾處理，完成後刪除輸入檔，結果最多保留數小時，不會上傳到其他地方，也不會拿去訓練模型。要繼續嗎？`, "同意並生成");
      if (!ok) return;
      await kvSet(consentKey, true).catch(() => null);
    }
    poll.current.stop = true;
    poll.current = { stop: false };
    setSeed(nextSeed);
    setPhase({ k: "sending" });
    try {
      const [cloth, m] = await Promise.all([prepareCloth(g), maskToBlob(mask)]);
      const job = await provider.submit({ person: prep.blob, cloth, mask: m, category: g.category, seed: nextSeed });
      setPhase({ k: "running", job });
      const end = await provider.waitFor(job.id, (j) => setPhase((p) => (p.k === "running" && p.job.id === j.id ? { k: "running", job: j } : p)), poll.current);
      if (end.status === "done") setPhase({ k: "done", job: end, result: await ctl.host!.result(end.id) });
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

  const state: HostUiState = phase.k === "running" ? "busy" : phase.k === "done" ? "done" : phase.k === "failed" && phase.code === "oom" ? "oom" : ctl.state;
  const canGenerate = ctl.state === "ready" && !!g && !!mask && phase.k !== "running" && phase.k !== "sending";
  const external = async () => {
    const ok = await askConfirm("這會開啟 CatVTON 作者在 Hugging Face 上的官方線上 Demo（外部網站）。FitMe 不會替你上傳任何照片；如果你在那個網站上傳照片，照片會送到第三方伺服器，並受該網站的條款、免費排隊與使用限制約束。僅限個人非商業測試。要開啟嗎？", "開啟外部網站");
    if (ok) window.open(ExternalDemoProvider.URL, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-3">
      <div className="card flex items-center gap-2 p-3">
        <Sparkles className="h-5 w-5 text-forest-700" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">AI 擬真試穿</p>
          <p className="truncate text-[11px] text-slate-500">本機 CatVTON 開源模型・僅限個人非商業測試</p>
        </div>
        <HostChip state={state} />
        <button className="btn-ghost h-9 min-h-0 px-2 text-xs" onClick={onOpenHost}><Server className="h-4 w-4" /> 主機</button>
      </div>

      {ctl.state !== "ready" && phase.k === "idle" ? (
        <div className="rounded-2xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          {ctl.state === "unset" || ctl.state === "offline" ? "AI 擬真試穿需要在你自己有 NVIDIA 顯示卡的電腦上執行 FitMe AI 主機（免費、開源模型，不使用付費 API）。目前沒有連到主機，所以不能生成。" : ctl.state === "unpaired" ? "已找到 AI 主機，請到「主機」輸入配對碼。" : ctl.state === "loading" ? "AI 主機正在載入模型，第一次可能需要數分鐘。" : ctl.state === "nodevice" ? "AI 主機沒有找到可用的 GPU，無法生成。" : ctl.state === "busy" ? "AI 主機正在處理其他任務。" : "AI 主機的模型發生錯誤，請到「主機」查看。"}
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn-soft h-9 min-h-0 text-xs" onClick={onOpenHost}>設定 AI 主機</button>
            <button className="btn-ghost h-9 min-h-0 text-xs" onClick={external}><ExternalLink className="h-3.5 w-3.5" /> 官方線上 Demo（外部）</button>
          </div>
        </div>
      ) : null}

      <div>
        <p className="mb-1.5 text-xs text-slate-500">選擇要試穿的商品（AI 一次換一件）</p>
        {usable.length ? (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {usable.slice().sort((a, b) => b.createdAt - a.createdAt).map((x) => (
              <GThumb key={x.id} g={x} on={x.id === gid} onClick={() => (setGid(x.id), phase.k === "done" || phase.k === "failed" ? setPhase({ k: "idle" }) : null)} />
            ))}
          </div>
        ) : (
          <button className="btn-soft w-full" onClick={onImport}>匯入一件短袖上衣或長褲</button>
        )}
        {g && !AI_VERIFIED.includes(g.category) ? <p className="mt-1 text-[11px] text-amber-700">「{CATEGORY_LABEL[g.category]}」AI 試穿尚未以真實商品照完成實機驗證，結果可能不穩定。</p> : null}
      </div>

      {phase.k === "done" && resultUrl ? (
        <div className="space-y-2">
          <div className="relative mx-auto w-fit overflow-hidden rounded-3xl bg-cream-200">
            <img src={resultUrl} alt="AI 試穿結果" className="block max-h-[62dvh] w-auto" />
            {view === "compare" && personUrl ? <img src={personUrl} alt="原始照片" className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - split * 100}% 0 0)` }} /> : null}
            {view === "compare" ? <div className="pointer-events-none absolute inset-y-0 w-1 bg-white" style={{ left: `calc(${split * 100}% - 2px)` }} /> : null}
            <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-forest-800 shadow-sm">AI 生成・僅供參考</span>
            {view === "compare" ? <input type="range" min={0} max={1} step={0.01} value={split} onChange={(e) => setSplit(+e.target.value)} aria-label="前後比較滑桿" className="absolute inset-x-6 bottom-4" /> : null}
          </div>
          <Seg label="結果檢視" value={view} onChange={setView} options={[["result", "AI 結果"], ["compare", "前後比較"]]} />
          <p className="text-[11px] text-slate-500">
            {phase.job.size ? `${phase.job.size[0]}×${phase.job.size[1]}・` : ""}{phase.job.steps} 步・seed {phase.job.seed}・耗時 {phase.job.elapsed_s} 秒{phase.job.peak_vram_gb ? `・GPU 記憶體峰值 ${phase.job.peak_vram_gb} GB` : ""}
          </p>
          <div className="grid grid-cols-4 gap-2">
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => generate(Math.floor(Math.random() * 1e6))} disabled={!canGenerate}><RefreshCw className="h-5 w-5" />重新生成</button>
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => download(phase.result, `FitMe-AI-${new Date().toISOString().slice(0, 10)}.png`).then(() => toast("已下載 AI 試穿圖"), () => toast("沒有下載"))}><Download className="h-5 w-5" />下載</button>
            <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => g && onFavorite(g, phase.result)}><Heart className="h-5 w-5" />存到收藏</button>
            <button className="btn-danger flex-col gap-0.5 px-1 text-xs" onClick={removeResult}><Trash2 className="h-5 w-5" />刪除</button>
          </div>
          <button className="btn-ghost w-full" onClick={() => setPhase({ k: "idle" })}><RotateCcw className="h-4 w-4" /> 回到遮罩調整</button>
        </div>
      ) : phase.k === "running" || phase.k === "sending" ? (
        <div className="card space-y-3" aria-live="polite">
          <p className="flex items-center gap-2 text-sm font-bold"><Loader2 className="h-4 w-4 animate-spin" /> {phase.k === "sending" ? "傳送照片到 AI 主機…" : phase.job.status === "queued" ? `排隊中${phase.job.queue_position ? `（前面還有 ${phase.job.queue_position} 個）` : ""}` : phase.job.stage}</p>
          {phase.k === "running" && phase.job.total ? (
            <>
              <div className="h-2 overflow-hidden rounded-full bg-cream-200" role="progressbar" aria-label="生成進度" aria-valuemin={0} aria-valuemax={phase.job.total} aria-valuenow={phase.job.step}>
                <div className="h-full bg-forest-600 transition-all" style={{ width: `${(phase.job.step / phase.job.total) * 100}%` }} />
              </div>
              <p className="num text-xs text-slate-500">擴散步數 {phase.job.step} / {phase.job.total}・已經過 {phase.job.elapsed_s} 秒</p>
            </>
          ) : <p className="text-xs text-slate-500">{phase.k === "running" ? `已經過 ${phase.job.elapsed_s} 秒` : ""}</p>}
          {phase.k === "running" ? <button className="btn-ghost w-full" onClick={cancel}><X className="h-4 w-4" /> 取消生成</button> : null}
        </div>
      ) : (
        <>
          {phase.k === "failed" ? (
            <p role="alert" className="flex gap-2 rounded-2xl bg-red-50 p-3 text-xs text-red-800"><AlertTriangle className="h-4 w-4 shrink-0" />{phase.code === "oom" ? `GPU 記憶體不足：${phase.msg}` : phase.msg}</p>
          ) : null}
          {prep && mask && g ? (
            <div className="card space-y-2 p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold">替換區域（遮罩）</p>
                <div className="flex gap-1">
                  <button className="btn-ghost h-9 min-h-0 px-2 text-xs" onClick={() => (setMask(draftMask(prep.canvas.width, prep.canvas.height, prep.lm, kind, prep.sil)), setMaskVer((v) => v + 1))}><RotateCcw className="h-3.5 w-3.5" /> 重畫草稿</button>
                  {ctl.state === "ready" && ctl.health?.automask ? <button className="btn-ghost h-9 min-h-0 px-2 text-xs" onClick={autoMask}><Wand2 className="h-3.5 w-3.5" /> 自動遮罩</button> : null}
                </div>
              </div>
              <MaskEditor person={prep.canvas} mask={mask} version={maskVer} onEdit={() => setMaskVer((v) => v + 1)} />
            </div>
          ) : null}
          <button className="btn-primary w-full" disabled={!canGenerate} onClick={() => generate(seed)}><Sparkles className="h-4 w-4" /> 開始 AI 生成</button>
        </>
      )}

      <p className="flex items-start gap-1 text-[11px] leading-relaxed text-slate-400"><Columns2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />AI 生成影像只是穿搭視覺參考，可能出現細節、文字、手部錯誤；不會也不能用來判斷真實尺寸與合身度，尺寸請看「尺寸推薦」。CatVTON 授權為 CC BY-NC-SA 4.0，僅限個人非商業測試。</p>
    </div>
  );
}

function GThumb({ g, on, onClick }: { g: Garment; on: boolean; onClick: () => void }) {
  const url = useBlobURL(g.cutout);
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={`AI 試穿 ${g.name}`} className={`checker relative h-20 w-16 shrink-0 overflow-hidden rounded-xl border-2 ${on ? "border-forest-600" : "border-cream-200"}`}>
      {url ? <img src={url} alt="" className="h-full w-full object-contain p-1" /> : null}
      <span className="absolute inset-x-0 bottom-0 truncate bg-white/85 px-1 text-[9px] text-slate-600">{CATEGORY_LABEL[g.category]}</span>
    </button>
  );
}
