/** 首次建檔三步驟＋個人身形頁（含資料備份與刪除） */
import { ChevronLeft, ChevronRight, Download, ShieldCheck, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { download } from "../lib/image";
import type { BodyPhoto, BodyProfile } from "../lib/types";
import BodyPhotoStep from "./BodyPhotoStep";
import MeasureForm, { PrefPicker } from "./MeasureForm";
import { askConfirm } from "./ui";

export const emptyProfile = (): BodyProfile => ({ nickname: "", m: {}, estimated: [], preference: "regular", updatedAt: Date.now() });

export function Onboarding({ onDone }: { onDone: (p: BodyProfile, photo: BodyPhoto) => void }) {
  const [step, setStep] = useState(0);
  const [photo, setPhoto] = useState<BodyPhoto>();
  const [profile, setProfile] = useState(emptyProfile());
  const canNext = step === 0 ? !!photo : step === 1 ? !!profile.m.height && !!profile.m.weight : true;
  const titles = ["拍攝全身照片", "建立身形數據", "穿搭偏好"];
  return (
    <div className="mx-auto max-w-lg space-y-4 pb-28">
      <div className="flex gap-1.5" aria-label={`建檔步驟 ${step + 1} / 3`}>
        {titles.map((t, i) => <div key={t} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-forest-600" : "bg-cream-300"}`} />)}
      </div>
      <h2 className="text-xl font-black text-forest-900">步驟 {step + 1}｜{titles[step]}</h2>
      {step === 0 ? <BodyPhotoStep photo={photo} onPhoto={setPhoto} /> : step === 1 ? <MeasureForm profile={profile} photo={photo} onChange={setProfile} /> : <PrefPicker value={profile.preference} onChange={(preference) => setProfile({ ...profile, preference })} />}
      <p className="flex items-start gap-1.5 text-xs text-slate-500"><ShieldCheck className="h-4 w-4 shrink-0 text-forest-600" />照片與身形資料只存在這台裝置的瀏覽器，不會上傳到任何伺服器。</p>
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-cream-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-lg gap-2">
          {step > 0 ? <button className="btn-ghost" onClick={() => setStep(step - 1)}><ChevronLeft className="h-4 w-4" /> 上一步</button> : null}
          <button className="btn-primary flex-1" disabled={!canNext} onClick={() => (step < 2 ? setStep(step + 1) : onDone({ ...profile, updatedAt: Date.now() }, photo!))}>
            {step < 2 ? <>下一步 <ChevronRight className="h-4 w-4" /></> : "完成，進入試衣間"}
          </button>
        </div>
        {step === 1 && !canNext ? <p className="mx-auto mt-1 max-w-lg text-center text-[11px] text-slate-400">身高、體重為必填</p> : null}
      </div>
    </div>
  );
}

interface ProfileProps {
  profile: BodyProfile;
  photo?: BodyPhoto;
  onProfile: (p: BodyProfile) => void;
  onPhoto: (p: BodyPhoto) => void;
  onDeletePhoto: () => void;
  onExport: () => Promise<Blob>;
  onImport: (f: File) => void;
  onClearAll: () => void;
}

export function ProfilePage({ profile, photo, onProfile, onPhoto, onDeletePhoto, onExport, onImport, onClearAll }: ProfileProps) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <h2 className="font-bold text-forest-900">全身照片與定位點</h2>
        <BodyPhotoStep photo={photo} onPhoto={onPhoto} />
        {photo ? <button className="btn-danger w-full" onClick={async () => (await askConfirm("刪除全身照片？身形數據會保留。", "刪除", true)) && onDeletePhoto()}><Trash2 className="h-4 w-4" /> 刪除個人照片</button> : null}
      </section>
      <section className="card space-y-3">
        <h2 className="font-bold text-forest-900">身形數據</h2>
        <MeasureForm profile={profile} photo={photo} onChange={(p) => onProfile({ ...p, updatedAt: Date.now() })} />
      </section>
      <section className="card space-y-3">
        <h2 className="font-bold text-forest-900">穿搭偏好</h2>
        <PrefPicker value={profile.preference} onChange={(preference) => onProfile({ ...profile, preference, updatedAt: Date.now() })} />
      </section>
      <section className="card space-y-3">
        <h2 className="flex items-center gap-1.5 font-bold text-forest-900"><ShieldCheck className="h-5 w-5 text-forest-600" />資料與隱私</h2>
        <ul className="list-disc space-y-1 pl-5 text-xs text-slate-500">
          <li>所有照片、身形資料、衣櫃與收藏都只存在這台裝置的瀏覽器（IndexedDB），不會自動上傳，也沒有任何追蹤工具。</li>
          <li>清除瀏覽器資料、使用無痕模式或系統清理空間時，紀錄可能會遺失，請定期匯出備份。</li>
        </ul>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-ghost" disabled={busy} onClick={async () => {
            if (!(await askConfirm("備份檔會包含您的全身照片與身形資料，請妥善保存，不要傳給不信任的人。要繼續嗎？", "匯出"))) return;
            setBusy(true);
            try { await download(await onExport(), `FitMe-backup-${new Date().toISOString().slice(0, 10)}.json`); } catch { /* 使用者取消下載 */ } finally { setBusy(false); }
          }}><Download className="h-4 w-4" /> 匯出完整備份</button>
          <label className="btn-ghost cursor-pointer"><Upload className="h-4 w-4" /> 匯入備份
            <input type="file" accept="application/json,.json" className="sr-only" aria-label="匯入備份檔" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f && (await askConfirm("匯入會取代這台裝置上目前所有 FitMe 資料，要繼續嗎？", "匯入"))) onImport(f); }} />
          </label>
        </div>
        <button className="btn-danger w-full" onClick={async () => (await askConfirm("清除所有資料？照片、身形、衣櫃、收藏都會刪除且無法復原。", "全部清除", true)) && onClearAll()}><Trash2 className="h-4 w-4" /> 清除所有資料</button>
      </section>
    </div>
  );
}
