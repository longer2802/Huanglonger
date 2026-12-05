/** 身形數據表單＋量測位置圖解＋穿搭偏好 */
import { Info } from "lucide-react";
import { useState } from "react";
import { bodyName } from "../lib/sizing";
import type { BodyKey, BodyPhoto, BodyProfile, Preference } from "../lib/types";
import { PREF_LABEL } from "../lib/types";
import { NumField, TextField } from "./ui";

const GROUPS: { title: string; keys: BodyKey[]; for?: string }[] = [
  { title: "基本資料", keys: ["height", "weight"] },
  { title: "上衣會用到", keys: ["shoulder", "chest", "upperBody", "arm"] },
  { title: "褲子會用到", keys: ["waist", "hip", "leg", "inseam", "thigh"] },
];

const HOW: Record<BodyKey, string> = {
  height: "赤腳靠牆站直，頭頂到地面",
  weight: "早上空腹量最準",
  shoulder: "背後左肩骨端點到右肩骨端點",
  chest: "胸部最高點水平繞一圈",
  waist: "肚臍上方最細處水平繞一圈",
  hip: "臀部最寬處水平繞一圈",
  upperBody: "肩頸交接點往下到臀部最寬處",
  leg: "腰側（褲頭位置）到腳踝",
  inseam: "胯下到腳踝內側",
  thigh: "大腿最粗處繞一圈",
  arm: "肩骨端點經手肘到手腕",
};

export function MeasureGuide({ active }: { active?: BodyKey }) {
  const hl = (k: BodyKey) => (active === k ? "#F59E0B" : "#2F6B4F");
  const w = (k: BodyKey) => (active === k ? 3 : 1.6);
  return (
    <svg viewBox="0 0 140 230" className="h-56 w-auto" role="img" aria-label="人體量測位置圖解">
      <g fill="#ECE6D6" stroke="#B9B1A0" strokeWidth="1">
        <circle cx="70" cy="20" r="13" />
        <path d="M48 40 q22 -8 44 0 l12 6 q4 2 5 8 l6 56 l-8 2 l-9 -48 l-2 38 l3 8 l-4 104 l-13 0 l-6 -88 l-4 0 l-6 88 l-13 0 l-4 -104 l3 -8 l-2 -38 l-9 48 l-8 -2 l6 -56 q1 -6 5 -8z" />
      </g>
      <g fill="none" strokeLinecap="round">
        <line x1="44" y1="45" x2="96" y2="45" stroke={hl("shoulder")} strokeWidth={w("shoulder")} />
        <ellipse cx="70" cy="62" rx="24" ry="4" stroke={hl("chest")} strokeWidth={w("chest")} />
        <ellipse cx="70" cy="86" rx="19" ry="3.5" stroke={hl("waist")} strokeWidth={w("waist")} />
        <ellipse cx="70" cy="106" rx="23" ry="4" stroke={hl("hip")} strokeWidth={w("hip")} />
        <ellipse cx="59" cy="128" rx="10" ry="3" stroke={hl("thigh")} strokeWidth={w("thigh")} />
        <line x1="118" y1="38" x2="118" y2="106" stroke={hl("upperBody")} strokeWidth={w("upperBody")} strokeDasharray="3 2" />
        <line x1="22" y1="90" x2="22" y2="212" stroke={hl("leg")} strokeWidth={w("leg")} strokeDasharray="3 2" />
        <line x1="70" y1="116" x2="70" y2="212" stroke={hl("inseam")} strokeWidth={w("inseam")} strokeDasharray="3 2" />
        <path d="M100 47 l9 60" stroke={hl("arm")} strokeWidth={w("arm")} strokeDasharray="3 2" />
      </g>
    </svg>
  );
}

/** 用照片估算的肩寬（公分）：肩膀定位點距離 ÷ 照片中身高 × 實際身高 */
export function estimateShoulder(photo: BodyPhoto | undefined, height?: number): number | undefined {
  if (!photo || !height || photo.bodyTop === undefined || photo.bodyBottom === undefined) return undefined;
  const bodyPx = (photo.bodyBottom - photo.bodyTop) * photo.height;
  const L = photo.landmarks;
  const sw = Math.hypot((L.shoulderR.x - L.shoulderL.x) * photo.width, (L.shoulderR.y - L.shoulderL.y) * photo.height);
  if (bodyPx < 50) return undefined;
  return Math.round((sw / bodyPx) * height);
}

export default function MeasureForm({ profile, photo, onChange }: { profile: BodyProfile; photo?: BodyPhoto; onChange: (p: BodyProfile) => void }) {
  const [active, setActive] = useState<BodyKey | undefined>();
  const setM = (k: BodyKey, v?: number) => onChange({ ...profile, m: { ...profile.m, [k]: v }, estimated: profile.estimated.filter((x) => x !== k) });
  const est = estimateShoulder(photo, profile.m.height);
  return (
    <div className="space-y-4">
      <TextField label="暱稱" value={profile.nickname} placeholder="例如：小綠" onChange={(nickname) => onChange({ ...profile, nickname })} />
      <div className="flex items-start gap-3 rounded-2xl bg-white p-3">
        <MeasureGuide active={active} />
        <div className="text-xs text-slate-500">
          <p className="mb-1 font-semibold text-forest-800">{active ? bodyName(active) : "怎麼量？"}</p>
          <p>{active ? HOW[active] : "點選下面的欄位，圖上會標出量測位置。用軟尺貼身量，不要拉太緊。"}</p>
          <p className="mt-2">身高、體重必填；其他依要試的衣服慢慢補，沒填的部位會顯示「資料不足」。</p>
        </div>
      </div>
      {GROUPS.map((g) => (
        <div key={g.title}>
          <h3 className="mb-2 text-sm font-bold text-forest-800">{g.title}</h3>
          <div className="grid grid-cols-2 gap-2">
            {g.keys.map((k) => (
              <NumField key={k} label={bodyName(k)} required={k === "height" || k === "weight"} estimated={profile.estimated.includes(k)} suffix={k === "weight" ? "kg" : "cm"} value={profile.m[k]} onFocus={() => setActive(k)} onChange={(v) => setM(k, v)} />
            ))}
          </div>
          {g.keys.includes("shoulder") && est && !profile.m.shoulder ? (
            <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                依照片與身高估算肩寬約 <b>{est} cm</b>（估算值，照片角度與姿勢會影響，請以實際量測為準）。
                <button className="ml-1 font-bold text-forest-700 underline" onClick={() => onChange({ ...profile, m: { ...profile.m, shoulder: est }, estimated: [...profile.estimated.filter((x) => x !== "shoulder"), "shoulder"] })}>
                  先採用估算值
                </button>
              </span>
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function PrefPicker({ value, onChange }: { value: Preference; onChange: (p: Preference) => void }) {
  const desc: Record<Preference, string> = { fit: "貼身俐落，胸圍多留 4～8 cm", regular: "活動自在，胸圍多留 8～12 cm", loose: "寬鬆有型，胸圍多留 12～20 cm" };
  return (
    <div role="radiogroup" aria-label="穿搭偏好" className="grid gap-2">
      {(Object.keys(PREF_LABEL) as Preference[]).map((p) => (
        <button key={p} role="radio" aria-checked={value === p} onClick={() => onChange(p)} className={`rounded-2xl border-2 p-4 text-left transition ${value === p ? "border-forest-600 bg-forest-50" : "border-cream-200 bg-white"}`}>
          <span className="block text-base font-bold text-forest-900">{PREF_LABEL[p]}</span>
          <span className="text-xs text-slate-500">{desc[p]}（一般休閒上衣的初始參考）</span>
        </button>
      ))}
    </div>
  );
}
