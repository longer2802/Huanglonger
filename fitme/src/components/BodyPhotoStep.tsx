/**
 * 全身照片：上傳／拍照 → 本機找人體輪廓 → 估算定位點 → 使用者拖曳校正。
 * 第一版沒有載入骨架辨識模型（MediaPipe 屬第二階段），定位點一律標示為「估算」並請使用者確認。
 */
import { Loader2, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { downscale, imgData, loadImage, toBlob, nextFrame } from "../lib/image";
import { alphaBox, backgroundMask, silhouetteLandmarks, templateLandmarks } from "../lib/mask";
import type { BodyPhoto, LandmarkKey, Landmarks } from "../lib/types";
import { PickImage, useBlobURL } from "./ui";

const POINTS: [LandmarkKey, string][] = [
  ["shoulderL", "肩"], ["shoulderR", "肩"], ["hipL", "髖"], ["hipR", "髖"], ["kneeL", "膝"], ["kneeR", "膝"], ["ankleL", "踝"], ["ankleR", "踝"],
];

export async function processBodyPhoto(file: Blob, onStage: (s: string) => void): Promise<BodyPhoto> {
  onStage("讀取並校正照片方向…");
  await nextFrame();
  const c = await loadImage(file, 1600);
  onStage("壓縮照片…");
  await nextFrame();
  const blob = await toBlob(c, "image/jpeg", 0.9);
  onStage("尋找人體輪廓（本機運算）…");
  await nextFrame();
  const small = downscale(c, 360);
  const alpha = backgroundMask(imgData(small), 38);
  const lm = silhouetteLandmarks(alpha, small.width, small.height);
  const box = lm ? alphaBox(alpha, small.width, small.height) : null;
  return {
    blob,
    width: c.width,
    height: c.height,
    landmarks: lm ?? templateLandmarks(undefined, 1, 1),
    landmarkSource: lm ? "silhouette" : "template",
    bodyTop: box ? box.y0 / small.height : undefined,
    bodyBottom: box ? (box.y1 + 1) / small.height : undefined,
  };
}

export function GuideOutline() {
  // 拍攝輪廓引導框：頭頂與腳底要在框內
  return (
    <svg viewBox="0 0 100 200" className="h-full w-full" aria-hidden>
      <path d="M50 8 a10 11 0 1 1 -0.1 0 M38 30 q12 6 24 0 l14 8 q3 2 4 8 l5 42 l-6 2 l-8 -38 l-1 34 l2 4 l-3 90 l-9 0 l-4 -78 l-1 0 l-4 78 l-9 0 l-3 -90 l2 -4 l-1 -34 l-8 38 l-6 -2 l5 -42 q1 -6 4 -8z" fill="none" stroke="#fff" strokeWidth="1.2" strokeDasharray="3 2" opacity=".9" />
      <line x1="0" y1="4" x2="100" y2="4" stroke="#fff" strokeWidth=".6" opacity=".7" />
      <line x1="0" y1="196" x2="100" y2="196" stroke="#fff" strokeWidth=".6" opacity=".7" />
    </svg>
  );
}

export function LandmarkEditor({ photo, onChange, guide }: { photo: BodyPhoto; onChange: (lm: Landmarks) => void; guide?: boolean }) {
  const url = useBlobURL(photo.blob);
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<LandmarkKey | null>(null);
  const [lm, setLm] = useState(photo.landmarks);
  const W = photo.width, H = photo.height;
  const r = Math.max(W, H) * 0.018;
  const move = (e: React.PointerEvent) => {
    if (!drag || !svg.current) return;
    const b = svg.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width));
    const y = Math.min(1, Math.max(0, (e.clientY - b.top) / b.height));
    setLm((p) => ({ ...p, [drag]: { x, y } }));
  };
  const up = () => {
    if (drag) onChange(lm);
    setDrag(null);
  };
  const P = (k: LandmarkKey) => ({ x: lm[k].x * W, y: lm[k].y * H });
  const line = (a: LandmarkKey, b: LandmarkKey) => <line x1={P(a).x} y1={P(a).y} x2={P(b).x} y2={P(b).y} stroke="#fff" strokeWidth={r / 3} opacity={0.85} />;
  return (
    <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-2xl bg-slate-900">
      {url ? <img src={url} alt="全身照片" className="block max-h-[62dvh] w-auto max-w-full select-none" draggable={false} /> : null}
      {guide ? (
        <div className="pointer-events-none absolute inset-0">
          <GuideOutline />
        </div>
      ) : null}
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full touch-none" aria-label="人體定位點（可拖曳校正）" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {line("shoulderL", "shoulderR")}
        {line("hipL", "hipR")}
        {line("shoulderL", "hipL")}
        {line("shoulderR", "hipR")}
        {line("hipL", "kneeL")}
        {line("kneeL", "ankleL")}
        {line("hipR", "kneeR")}
        {line("kneeR", "ankleR")}
        {POINTS.map(([k, label]) => (
          <g
            key={k}
            role="button"
            aria-label={`定位點 ${k}`}
            style={{ cursor: "grab" }}
            onPointerDown={(e) => {
              e.stopPropagation();
              svg.current?.setPointerCapture(e.pointerId);
              setDrag(k);
            }}
          >
            <circle cx={P(k).x} cy={P(k).y} r={r * 2.2} fill="transparent" />
            <circle cx={P(k).x} cy={P(k).y} r={r} fill={drag === k ? "#F59E0B" : "#2F6B4F"} stroke="#fff" strokeWidth={r / 3} />
            <text x={P(k).x} y={P(k).y - r * 1.5} textAnchor="middle" fontSize={r * 1.3} fontWeight={700} fill="#fff" stroke="#143024" strokeWidth={r / 6} paintOrder="stroke">
              {label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function BodyPhotoStep({ photo, onPhoto }: { photo?: BodyPhoto; onPhoto: (p: BodyPhoto) => void }) {
  const [stage, setStage] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  const [showLm, setShowLm] = useState(false);
  const url = useBlobURL(photo?.blob);
  const handle = async (f: File) => {
    setErr(null);
    try {
      const p = await processBodyPhoto(f, setStage);
      onPhoto(p);
      setKey((k) => k + 1);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setStage(null);
    }
  };
  return (
    <div className="space-y-3">
      {!photo ? (
        <>
          <div className="flex gap-3 rounded-2xl bg-white p-3">
            <div className="relative h-40 w-24 shrink-0 overflow-hidden rounded-xl bg-forest-700">
              <GuideOutline />
            </div>
            <ul className="space-y-1 text-[13px] leading-snug text-slate-600">
              <li>・正面站立，頭頂到腳底都入鏡</li>
              <li>・雙手稍微離開身體，雙腳自然站立</li>
              <li>・穿較合身的衣服，背景盡量單純</li>
              <li>・請人在 2～3 公尺外、腰部高度拍，避免廣角變形</li>
            </ul>
          </div>
          <PickImage onFile={handle} label="全身照片" />
        </>
      ) : (
        <>
          {showLm ? (
            <>
              <LandmarkEditor key={key} photo={photo} guide={false} onChange={(landmarks) => onPhoto({ ...photo, landmarks, landmarkSource: "manual" })} />
              <p className="text-xs text-slate-500">
                {photo.landmarkSource === "silhouette" ? "已依人體輪廓估算定位點" : photo.landmarkSource === "template" ? "找不到清楚的人體輪廓，先放在一般比例位置" : "已手動校正定位點"}
                ，請把綠點拖到<b>肩膀外側、髖部兩側、膝蓋、腳踝</b>。這些點只用在 2D 基礎模式。
              </p>
            </>
          ) : (
            <>
              <div className="flex justify-center rounded-2xl bg-cream-200 p-2">{url ? <img src={url} alt="我的全身照" className="max-h-[52dvh] w-auto rounded-xl" /> : null}</div>
              <p className="text-xs text-slate-500">AI 生成穿搭會直接參考這張照片，不需要調整任何定位點。</p>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <PickImage onFile={handle} label="重新選擇全身照片" compact />
            {!showLm ? <button className="btn-ghost text-xs" onClick={() => setShowLm(true)}>2D 基礎模式定位點（選用）</button> : null}
            {showLm ? <button className="btn-ghost" onClick={() => (onPhoto({ ...photo, landmarks: templateLandmarks(photo.bodyTop !== undefined ? { x0: 0.25, y0: photo.bodyTop, w: 0.5, h: (photo.bodyBottom ?? 1) - photo.bodyTop } : undefined, 1, 1), landmarkSource: "template" }), setKey((k) => k + 1))}>
              <RotateCcw className="h-4 w-4" /> 重設定位點
            </button> : null}
          </div>
        </>
      )}
      {stage ? (
        <p role="status" className="flex items-center gap-2 text-sm text-forest-700">
          <Loader2 className="h-4 w-4 animate-spin" /> {stage}
        </p>
      ) : null}
      {err ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p> : null}
    </div>
  );
}
