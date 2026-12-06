/**
 * TryOnProvider：試穿「產生者」介面。
 * - Local2DProvider：本機 2D 疊圖（穿搭視覺模擬，不是 AI 生成）
 * - LocalAIProvider（舊名 CatVTONLocalProvider）：使用者自己電腦上的 AI 主機。V3.1 預設 FASHN VTON v1.5（Apache-2.0，免遮罩）；CatVTON 為非商業舊引擎
 * - ExternalDemoProvider：只提供 FASHN VTON 官方 Hugging Face Space 連結；App 不會替使用者上傳任何照片
 */
import { AIHost, HostError, type Job } from "../lib/aiHost";
import type { Category } from "../lib/types";
import { defaultEngine, type TryOnEngine } from "./TryOnEngine";

export type ProviderId = "local-2d" | "catvton-local" | "external-demo";

export interface TryOnProvider {
  readonly id: ProviderId;
  readonly label: string;
  /** true＝會由 AI 模型產生新影像；false＝只是把商品圖疊上去 */
  readonly generative: boolean;
  /** true＝照片會離開這台裝置（送到使用者自己的 AI 主機也算，需事先告知） */
  readonly sendsPhotos: boolean;
}

export class Local2DProvider implements TryOnProvider {
  readonly id = "local-2d";
  readonly label = "快速試穿（2D 穿搭視覺模擬）";
  readonly generative = false;
  readonly sendsPhotos = false;
  constructor(readonly engine: TryOnEngine = defaultEngine) {}
}

/** App 類別 → 模型的服裝類型。只開放實際測試過的類別。 */
export const AI_CLOTH_TYPE: Partial<Record<Category, "upper" | "lower">> = { tee: "upper", pants: "lower" };
/** 已經用真實 AI 推論驗證過的類別（其餘標「尚未實機驗證」）。V3.1 FASHN：短袖上衣、長褲、上衣＋長褲混搭（CPU） */
export const AI_VERIFIED: Category[] = ["tee", "pants"];

export type PhotoType = "flat-lay" | "model";
export interface GarmentInput { image: Blob; category: Category; photoType: PhotoType }
export interface GenerateInput {
  person: Blob;
  /** 1～2 件：上衣、褲子。兩件時主機分兩階段生成（先上衣、再褲子），第二階段保留第一階段的上衣 */
  garments: GarmentInput[];
  seed: number;
  steps?: number;
}

/** 使用者自己電腦上的 AI 主機（V3.1 預設 FASHN VTON v1.5；也可用 CatVTON） */
export class LocalAIProvider implements TryOnProvider {
  readonly id = "catvton-local";
  readonly label = "AI 生成穿搭（自己電腦上的 AI 主機）";
  readonly generative = true;
  readonly sendsPhotos = true;
  constructor(readonly host: AIHost) {}

  submit(i: GenerateInput): Promise<Job> {
    const gs = [...i.garments].sort((a, b) => (AI_CLOTH_TYPE[a.category] === "upper" ? -1 : 1) - (AI_CLOTH_TYPE[b.category] === "upper" ? -1 : 1));
    if (!gs.length || gs.length > 2 || gs.some((g) => !AI_CLOTH_TYPE[g.category])) throw new Error("請選擇一件上衣和／或一件褲子");
    const [a, b] = gs;
    return this.host.submit({
      person: i.person, cloth: a.image, clothType: AI_CLOTH_TYPE[a.category]!, photoType: a.photoType, seed: i.seed, steps: i.steps,
      cloth2: b?.image, cloth2Type: b ? AI_CLOTH_TYPE[b.category] : undefined, photoType2: b?.photoType,
    });
  }

  /** 輪詢真實任務狀態；進度只來自後端回報的擴散步數 */
  async waitFor(id: string, onJob: (j: Job) => void, signal: { stop: boolean }, interval = 1000): Promise<Job> {
    let misses = 0;
    for (;;) {
      if (signal.stop) throw new Error("已停止追蹤");
      try {
        const j = await this.host.job(id);
        misses = 0;
        onJob(j);
        if (j.status === "done" || j.status === "error" || j.status === "cancelled") return j;
      } catch (e) {
        // 404＝任務已被取消／刪除（排隊中的任務取消後會直接移除）
        if (e instanceof HostError && e.status === 404) return { id, status: "cancelled" } as Job;
        if (++misses >= 5) throw e;
      }
      await new Promise((r) => setTimeout(r, interval));
    }
  }
}

/** V3.0 名稱（同一個主機用戶端） */
export const CatVTONLocalProvider = LocalAIProvider;

export class ExternalDemoProvider implements TryOnProvider {
  readonly id = "external-demo";
  readonly label = "FASHN VTON 官方線上 Demo（外部網站）";
  readonly generative = true;
  readonly sendsPhotos = true;
  /** 官方 Space；免費、有排隊與使用限制。FitMe 只開啟連結，由使用者自己在該網站上傳。 */
  static readonly URL = "https://huggingface.co/spaces/fashn-ai/fashn-vton-1.5";
}
