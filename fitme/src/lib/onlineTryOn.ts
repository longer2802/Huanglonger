/**
 * 線上 AI 生成穿搭：呼叫 FASHN VTON v1.5 官方在 Hugging Face 上的免費 Space（ZeroGPU）。
 * - 模型與 Space：Apache-2.0。用戶端 @gradio/client：ISC。
 * - 免費、有排隊與每日額度；額度用完就如實回報，不繞過限制。使用者可選填自己 Hugging Face 免費帳號的 token 增加額度。
 * - 狀態只來自 Space 回報的真實事件（連線、排隊位置、生成中、下載結果）；沒有步數，所以不顯示假的百分比。
 * - 上衣＋褲子：Space 一次只換一件，分兩階段（第二階段以第一階段結果為人物照）。
 */
import type { Category } from "./types";

export const SPACE_ID = "fashn-ai/fashn-vton-1.5";
export const SPACE_PAGE = "https://huggingface.co/spaces/fashn-ai/fashn-vton-1.5";
export const SPACE_HOST = "fashn-ai-fashn-vton-1-5.hf.space";
export const TOKEN_PAGE = "https://huggingface.co/settings/tokens";
/** Space 的預設是 50 步；30 步是 FASHN 官方範例的設定，排隊與額度消耗較少 */
export const DEFAULT_STEPS = 30;
export const GUIDANCE = 1.5;

const CATEGORY: Partial<Record<Category, "tops" | "bottoms">> = { tee: "tops", pants: "bottoms" };

export type PhotoType = "flat-lay" | "model";
export interface OnlineGarment { image: Blob; category: Category; photoType: PhotoType; label: string }
export interface OnlineStatus {
  phase: "connecting" | "queued" | "running" | "downloading";
  stage: number;
  stages: number;
  garment: string;
  position?: number;
  eta?: number;
}
export interface OnlineResult { result: Blob; stage1?: Blob; elapsed_s: number; steps: number; seed: number; stages: number }
export type OnlineErrorCode = "quota" | "queue_full" | "unavailable" | "offline" | "input" | "cancelled" | "error";

export class OnlineError extends Error {
  constructor(message: string, readonly code: OnlineErrorCode) {
    super(message);
  }
}

export function validToken(t: string): t is `hf_${string}` {
  return /^hf_[A-Za-z0-9]{20,}$/.test(t.trim());
}

/** Space 回傳的錯誤文字 → 給使用者看的訊息 */
export function classifyError(msg: string): OnlineError {
  const m = msg || "線上生成失敗";
  if (/quota|runs limit|exceeded/i.test(m)) return new OnlineError("Hugging Face 免費 GPU 額度已用完。請稍後（通常隔天）再試，或在「線上生成設定」填入你自己 Hugging Face 免費帳號的 token 取得更多免費額度。", "quota");
  if (/queue is full|queue full/i.test(m)) return new OnlineError("官方線上 Demo 排隊已滿，請稍後再試。", "queue_full");
  if (/sleep|paused|not running|building|runtime error|404|503|could not resolve|failed to fetch|network/i.test(m)) return new OnlineError(`官方線上 Demo 目前無法使用（${m}）。`, "unavailable");
  return new OnlineError(m, "error");
}

export interface GenerateOptions {
  person: Blob;
  garments: OnlineGarment[];
  seed: number;
  steps?: number;
  token?: string;
  onStatus: (s: OnlineStatus) => void;
  signal: { cancelled: boolean; cancel?: () => void };
}

export async function generateOnline(o: GenerateOptions): Promise<OnlineResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new OnlineError("目前沒有網路連線。", "offline");
  const gs = [...o.garments].sort((a, b) => (CATEGORY[a.category] === "tops" ? -1 : 1) - (CATEGORY[b.category] === "tops" ? -1 : 1));
  if (!gs.length || gs.length > 2 || gs.some((g) => !CATEGORY[g.category])) throw new OnlineError("請選擇一件上衣和／或一件褲子", "input");
  const steps = o.steps ?? DEFAULT_STEPS;
  const t0 = Date.now();
  const n = gs.length;
  o.onStatus({ phase: "connecting", stage: 1, stages: n, garment: gs[0].label });

  const { Client, handle_file } = await import("@gradio/client");
  const token = o.token && validToken(o.token) ? (o.token.trim() as `hf_${string}`) : undefined;
  let app: Awaited<ReturnType<typeof Client.connect>>;
  try {
    app = await Client.connect(SPACE_ID, { hf_token: token, events: ["data", "status"] });
  } catch (e) {
    throw classifyError((e as Error).message ?? String(e));
  }

  let person = o.person;
  let stage1: Blob | undefined;
  for (let i = 0; i < n; i++) {
    if (o.signal.cancelled) throw new OnlineError("已取消", "cancelled");
    const g = gs[i];
    const base = { stage: i + 1, stages: n, garment: g.label };
    o.onStatus({ ...base, phase: "queued" });
    const job = app.submit("/try_on", [handle_file(person), handle_file(g.image), CATEGORY[g.category], g.photoType, steps, GUIDANCE, o.seed, true]);
    o.signal.cancel = () => void job.cancel().catch(() => null);
    let url: string | undefined;
    for await (const m of job) {
      if (o.signal.cancelled) break;
      if (m.type === "status") {
        const st = m as unknown as { stage: string; position?: number; eta?: number; message?: unknown };
        if (st.stage === "error") throw classifyError(typeof st.message === "string" ? st.message : "線上生成失敗");
        if (st.stage === "pending" && st.position && st.position > 0) o.onStatus({ ...base, phase: "queued", position: st.position, eta: st.eta });
        else if (st.stage === "pending" || st.stage === "generating") o.onStatus({ ...base, phase: "running", eta: st.eta });
      } else if (m.type === "data") {
        const d = (m as unknown as { data: { url?: string }[] }).data;
        url = d?.[0]?.url;
        break;
      }
    }
    o.signal.cancel = undefined;
    if (o.signal.cancelled) throw new OnlineError("已取消", "cancelled");
    if (!url) throw new OnlineError("官方線上 Demo 沒有回傳結果圖片。", "error");
    o.onStatus({ ...base, phase: "downloading" });
    const r = await fetch(url, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
    if (!r.ok) throw new OnlineError(`下載結果失敗（HTTP ${r.status}）`, "error");
    person = await r.blob();
    if (i === 0 && n > 1) stage1 = person;
  }
  return { result: person, stage1, elapsed_s: Math.round((Date.now() - t0) / 100) / 10, steps, seed: o.seed, stages: n };
}
