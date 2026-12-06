/**
 * TryOnProvider：試穿「產生者」介面。
 * - Local2DProvider：本機 2D 疊圖（穿搭視覺模擬，不是 AI 生成）
 * - OnlineFashnProvider：使用者同意後，把照片送到 FASHN VTON v1.5 官方在 Hugging Face 的免費 Space 生成（有排隊與每日額度）
 */
import { generateOnline, SPACE_PAGE } from "../lib/onlineTryOn";
import type { Category } from "../lib/types";
import { defaultEngine, type TryOnEngine } from "./TryOnEngine";

export type ProviderId = "local-2d" | "fashn-online";

export interface TryOnProvider {
  readonly id: ProviderId;
  readonly label: string;
  /** true＝會由 AI 模型產生新影像；false＝只是把商品圖疊上去 */
  readonly generative: boolean;
  /** true＝照片會離開這台裝置（需事先取得同意） */
  readonly sendsPhotos: boolean;
}

export class Local2DProvider implements TryOnProvider {
  readonly id = "local-2d";
  readonly label = "基礎模式（2D 穿搭視覺模擬）";
  readonly generative = false;
  readonly sendsPhotos = false;
  constructor(readonly engine: TryOnEngine = defaultEngine) {}
}

/** App 類別 → 模型的服裝類型。只開放實際測試過的類別。 */
export const AI_CLOTH_TYPE: Partial<Record<Category, "upper" | "lower">> = { tee: "upper", pants: "lower" };
/** 已經用真實 AI 推論驗證過的類別（其餘標「尚未實機驗證」）。FASHN VTON v1.5：短袖上衣、長褲、上衣＋長褲混搭（docs/v3.1-test） */
export const AI_VERIFIED: Category[] = ["tee", "pants"];

export type { PhotoType } from "../lib/onlineTryOn";

/** 線上 AI 生成：FASHN VTON v1.5 官方 Hugging Face 免費 Space（見 src/lib/onlineTryOn.ts） */
export class OnlineFashnProvider implements TryOnProvider {
  readonly id = "fashn-online";
  readonly label = "AI 生成穿搭（FASHN VTON 官方免費線上 Demo）";
  readonly generative = true;
  readonly sendsPhotos = true;
  static readonly PAGE = SPACE_PAGE;
  readonly generate = generateOnline;
}
