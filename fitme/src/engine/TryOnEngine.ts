/**
 * 試穿引擎介面。目前只有 Local2DTryOnEngine（本機 2D 疊圖，不呼叫任何外部服務）。
 * 未來的 AI 擬真、3D 分身、布料模擬都要實作同一個介面，且預設不得啟用付費功能。
 */
import type { GarmentAnchors, Landmarks, LayerTransform } from "../lib/types";

export interface PlaceInput {
  kind: "top" | "bottom";
  anchors: GarmentAnchors;
  landmarks: Landmarks;
  photoW: number;
  photoH: number;
}

export interface TryOnLayer {
  image: CanvasImageSource;
  anchors: GarmentAnchors;
  t: LayerTransform;
}

export interface TryOnEngine {
  readonly id: string;
  readonly label: string;
  /** 依人體定位點與商品定位點算出初始位置 */
  autoPlace(input: PlaceInput): LayerTransform;
  /** 把人物照片與各圖層畫到 canvas（下層先畫） */
  render(ctx: CanvasRenderingContext2D, photo: CanvasImageSource, layers: TryOnLayer[], opts?: { highlight?: number }): void;
}

const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export class Local2DTryOnEngine implements TryOnEngine {
  readonly id = "local-2d";
  readonly label = "本機 2D 穿搭視覺模擬";

  autoPlace({ kind, anchors, landmarks: L, photoW: W, photoH: H }: PlaceInput): LayerTransform {
    const px = (p: { x: number; y: number }) => ({ x: p.x * W, y: p.y * H });
    const sL = px(L.shoulderL), sR = px(L.shoulderR), hL = px(L.hipL), hR = px(L.hipR);
    const aL = px(L.ankleL), aR = px(L.ankleR);
    if (kind === "top") {
      const sw = Math.hypot(sR.x - sL.x, sR.y - sL.y);
      const c = mid(sL, sR);
      // 一般 T 恤衣身寬約為肩寬 1.1 倍
      const scale = (sw * 1.1) / Math.max(1, anchors.refWidth);
      return { cx: c.x, cy: c.y, scale, sx: 1, sy: 1, rot: Math.atan2(sR.y - sL.y, sR.x - sL.x), opacity: 1 };
    }
    const hip = mid(hL, hR);
    const ankle = mid(aL, aR);
    const sh = mid(sL, sR);
    // 褲頭在臀線上方：約為肩到臀距離的 18%
    const waistY = hip.y - (hip.y - sh.y) * 0.18;
    const legLen = Math.max(1, ankle.y - waistY + (ankle.y - waistY) * 0.03);
    const scale = legLen / Math.max(1, anchors.refHeight);
    return { cx: hip.x + (sh.x - hip.x) * 0.18, cy: waistY, scale, sx: 1, sy: 1, rot: Math.atan2(hR.y - hL.y, hR.x - hL.x), opacity: 1 };
  }

  render(ctx: CanvasRenderingContext2D, photo: CanvasImageSource, layers: TryOnLayer[], opts: { highlight?: number } = {}) {
    const { width, height } = ctx.canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(photo, 0, 0, width, height);
    layers.forEach((l, i) => {
      ctx.save();
      ctx.globalAlpha = l.t.opacity;
      ctx.translate(l.t.cx, l.t.cy);
      ctx.rotate(l.t.rot);
      ctx.scale(l.t.scale * l.t.sx, l.t.scale * l.t.sy);
      ctx.drawImage(l.image, -l.anchors.ax, -l.anchors.ay);
      if (opts.highlight === i) {
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#2F6B4F";
        ctx.lineWidth = 3 / (l.t.scale * Math.min(l.t.sx, l.t.sy));
        ctx.setLineDash([12 / l.t.scale, 8 / l.t.scale]);
        const w = (l.image as HTMLImageElement).width, h = (l.image as HTMLImageElement).height;
        ctx.strokeRect(-l.anchors.ax, -l.anchors.ay, w, h);
      }
      ctx.restore();
    });
  }
}

/** 把畫面座標換成圖層內部座標，用來判斷手指點到哪一層 */
export function toLayerSpace(l: TryOnLayer, x: number, y: number) {
  const dx = x - l.t.cx, dy = y - l.t.cy;
  const c = Math.cos(-l.t.rot), s = Math.sin(-l.t.rot);
  return { x: (dx * c - dy * s) / (l.t.scale * l.t.sx) + l.anchors.ax, y: (dx * s + dy * c) / (l.t.scale * l.t.sy) + l.anchors.ay };
}

export const defaultEngine: TryOnEngine = new Local2DTryOnEngine();
