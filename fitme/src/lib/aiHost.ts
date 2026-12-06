/**
 * 本機 AI 主機（FitMe AI Backend，CatVTON）連線。
 * 只連使用者自己的電腦：同一台電腦（127.0.0.1）或同一個區域網路（LAN）。
 * 不會連到任何外部雲端服務；照片只送到使用者自己填寫／配對的主機。
 */
import { kvGet, kvSet } from "./db";

export interface HostConfig {
  /** 空字串＝與網頁同一個來源（AI 主機直接提供 FitMe 網頁） */
  url: string;
  token?: string;
}

export type ModelState = "not_loaded" | "loading" | "ready" | "error" | "no_device";
export interface Health { app: string; version: string; model: ModelState; paired: boolean; busy: boolean; automask?: boolean; engine?: string; maskless?: boolean }
export interface ModelStatus { engine?: string; maskless?: boolean; state: ModelState; error?: string | null; device?: string | null; profile?: { name: string; width: number; height: number; steps: number; dtype: string; note?: string } | null; automask: boolean; automask_error?: string | null; load_seconds?: number | null; cloth_types: string[] }
export interface SystemInfo { system: Record<string, unknown> & { torch?: { gpus?: { name: string; vram_gb: number }[]; cuda_available?: boolean; version?: string }; device?: string | null; profile_reason?: string }; model: ModelStatus; license: string; limits: { max_upload_mb: number; max_queue: number; result_ttl_hours: number } }
export type JobStatus = "queued" | "running" | "done" | "error" | "cancelled";
export interface Job { id: string; cloth_type: string; steps: number; guidance: number; seed: number; mask_source: string; status: JobStatus; stage: string; step: number; total: number; error?: string | null; error_code?: "oom" | "bad_input" | "internal" | null; timings: Record<string, number>; peak_vram_gb?: number | null; size?: [number, number] | null; elapsed_s: number; queue_position?: number; garments?: { type: string; photo: string }[]; stage_index?: number; engine?: string }

/** App 介面上的 AI 主機狀態（V3 規格的七種狀態） */
export type HostUiState = "unset" | "offline" | "unpaired" | "loading" | "ready" | "busy" | "done" | "oom" | "nodevice" | "error";
export const HOST_STATE_LABEL: Record<HostUiState, string> = {
  unset: "尚未連線",
  offline: "主機離線",
  unpaired: "尚未配對",
  loading: "模型載入中",
  ready: "可以使用",
  busy: "AI 運算中",
  done: "生成完成",
  oom: "GPU 記憶體不足",
  nodevice: "沒有可用 GPU",
  error: "模型錯誤",
};

export class HostError extends Error {
  constructor(msg: string, readonly status = 0) {
    super(msg);
  }
}

const KEY = "aiHost";
export const loadConfig = () => kvGet<HostConfig>(KEY).catch(() => undefined);
export const saveConfig = (c: HostConfig) => kvSet(KEY, c);

/** 把使用者輸入的位址整理成 http(s)://host:port */
export function normalizeUrl(raw: string): string {
  let u = raw.trim().replace(/\/+$/, "");
  if (!u) return "";
  if (!/^https?:\/\//i.test(u)) u = `http://${u}`;
  try {
    const x = new URL(u);
    if (!x.port) x.port = "8765";
    return x.origin;
  } catch {
    return u;
  }
}

export class AIHost {
  constructor(readonly cfg: HostConfig, private timeoutMs = 8000) {}

  private async req(path: string, init: RequestInit = {}, timeout = this.timeoutMs): Promise<Response> {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    const headers = new Headers(init.headers);
    if (this.cfg.token) headers.set("X-FitMe-Token", this.cfg.token);
    try {
      const r = await fetch(`${this.cfg.url}${path}`, { ...init, headers, signal: ctl.signal });
      if (!r.ok) {
        let msg = `${r.status}`;
        try {
          const j = await r.json();
          msg = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail ?? j);
        } catch {
          /* 不是 JSON */
        }
        throw new HostError(msg, r.status);
      }
      return r;
    } catch (e) {
      if (e instanceof HostError) throw e;
      throw new HostError((e as Error).name === "AbortError" ? "連線逾時" : "連不到 AI 主機", 0);
    } finally {
      clearTimeout(t);
    }
  }

  async health(): Promise<Health> {
    const h = (await (await this.req("/health", {}, 4000)).json()) as Health;
    if (h.app !== "fitme-ai") throw new HostError("這個位址不是 FitMe AI 主機");
    return h;
  }
  systemInfo = async () => (await (await this.req("/system-info")).json()) as SystemInfo;
  load = async () => (await (await this.req("/load", { method: "POST" })).json()) as ModelStatus;
  async pair(code: string): Promise<string> {
    const f = new FormData();
    f.set("code", code.trim());
    return ((await (await this.req("/pair", { method: "POST", body: f })).json()) as { token: string }).token;
  }
  async submit(p: { person: Blob; cloth: Blob; mask?: Blob; clothType: string; steps?: number; guidance?: number; seed: number; photoType?: string; cloth2?: Blob; cloth2Type?: string; photoType2?: string }): Promise<Job> {
    const f = new FormData();
    f.set("person", p.person, "person.jpg");
    f.set("cloth", p.cloth, "cloth.png");
    if (p.mask) f.set("mask", p.mask, "mask.png");
    f.set("cloth_type", p.clothType);
    f.set("steps", String(p.steps ?? 0));
    f.set("guidance", String(p.guidance ?? 0));
    if (p.photoType) f.set("photo_type", p.photoType);
    if (p.cloth2 && p.cloth2Type) {
      f.set("cloth2", p.cloth2, "cloth2.png");
      f.set("cloth2_type", p.cloth2Type);
      f.set("photo_type2", p.photoType2 ?? "flat-lay");
    }
    f.set("seed", String(p.seed));
    return (await (await this.req("/try-on", { method: "POST", body: f }, 60000)).json()) as Job;
  }
  job = async (id: string) => (await (await this.req(`/jobs/${id}`)).json()) as Job;
  result = async (id: string, kind: "result" | "person" | "mask" | "stage1" = "result") => (await this.req(`/results/${id}?kind=${kind}`, {}, 30000)).blob();
  cancel = async (id: string) => void (await this.req(`/jobs/${id}`, { method: "DELETE" }));
  clearAll = async () => void (await this.req("/jobs", { method: "DELETE" }));
  async autoMask(person: Blob, clothType: string): Promise<Blob> {
    const f = new FormData();
    f.set("person", person, "person.jpg");
    f.set("cloth_type", clothType);
    return (await this.req("/mask", { method: "POST", body: f }, 120000)).blob();
  }
}

/** 網頁是不是由 AI 主機本身提供（同源）→ 不用填位址 */
export async function detectSameOrigin(): Promise<boolean> {
  if (!/^https?:$/.test(location.protocol)) return false;
  try {
    await new AIHost({ url: "" }).health();
    return true;
  } catch {
    return false;
  }
}

export function uiState(h: Health | null, err: HostError | null, configured: boolean): HostUiState {
  if (!configured) return "unset";
  if (err) return err.status === 401 ? "unpaired" : "offline";
  if (!h) return "unset";
  if (!h.paired) return "unpaired";
  if (h.busy) return "busy";
  return ({ ready: "ready", loading: "loading", not_loaded: "loading", no_device: "nodevice", error: "error" } as const)[h.model];
}
