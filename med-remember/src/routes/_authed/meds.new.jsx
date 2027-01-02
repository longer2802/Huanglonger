import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { Camera, CheckCircle2, ImageUp, Keyboard, Loader2, Rocket, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import BigButton from "@/components/BigButton";
import MedForm from "@/components/med/MedForm";
import ScheduleEditor from "@/components/med/ScheduleEditor";
import PhotoZoom from "@/components/PhotoZoom";
import { activateSchedules, saveMedication, saveSchedule } from "@/lib/server-fns";
import { compressImage, ocrCanvas } from "@/lib/image";
import { parseBag, recognize } from "@/lib/ocr";
import { describeSchedule, validateSchedule } from "@/lib/schedule";
import { todayTaipei } from "@/lib/time";
import { useProfile } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/meds/new")({
  validateSearch: (s) => ({ as: typeof s.as === "string" ? s.as : undefined }),
  head: () => ({ meta: [{ title: "新增藥物｜藥記得" }] }),
  component: NewMed,
});

const blankSched = () => ({ pattern: "daily", times: [], weekdays: [], dates: [], start_date: todayTaipei(), end_date: null, long_term: false });
const endFrom = (start, days) => { if (!days) return null; const d = new Date(`${start}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days - 1); return d.toISOString().slice(0, 10); };

function NewMed() {
  const { as } = Route.useSearch();
  const { profile, save: saveProfile } = useProfile();
  const navigate = useNavigate();
  const saveMed = useServerFn(saveMedication), saveSch = useServerFn(saveSchedule), activate = useServerFn(activateSchedules);
  const [step, setStep] = useState("source");
  const [drafts, setDrafts] = useState([]);
  const [idx, setIdx] = useState(0);
  const [progress, setProgress] = useState("");
  const [saved, setSaved] = useState([]);
  const [busy, setBusy] = useState(false);
  const [dup, setDup] = useState(null);
  const cam = useRef(null), album = useRef(null), pill = useRef(null), pending = useRef(null);

  const startManual = () => { setDrafts([{ med: { dose_unit: "顆", meal_relation: "unknown" }, uncertain: [], sched: blankSched(), ok: false, source: "manual" }]); setIdx(0); setStep("review"); };
  const onFiles = async (files) => {
    if (!files?.length) return;
    if (!profile?.ocr_consent && !pending.consented) { setStep("consent"); pending.current = files; return; }
    setStep("ocr");
    const out = [];
    for (const [i, file] of [...files].slice(0, 8).entries()) {
      setProgress(`第 ${i + 1}/${Math.min(files.length, 8)} 張：壓縮照片…`);
      const photo = (await compressImage(file)).data;
      let parsed = { fields: {}, uncertain: ["name", "dose_amount", "frequency_text", "meal_relation", "days", "total_quantity", "hospital", "prescribed_date"] };
      let note = "";
      try {
        const c = await ocrCanvas(file);
        const r = await recognize(c, (p) => setProgress(`第 ${i + 1} 張：文字辨識 ${p}%`));
        parsed = parseBag(r.text);
        if (!parsed.fields.name) note = "看不清楚藥名，請手動輸入";
      } catch (e) { note = e.message || "辨識失敗，請手動輸入"; }
      const s = blankSched();
      if (parsed.fields.days) s.end_date = endFrom(parsed.fields.prescribed_date || s.start_date, parsed.fields.days);
      out.push({ med: { dose_unit: "顆", ...parsed.fields, source: "ocr" }, uncertain: parsed.uncertain, photo, sched: s, ok: false, note, source: "ocr" });
    }
    setDrafts(out);
    setIdx(0);
    setStep("review");
  };

  const cur = drafts[idx];
  const patch = (p) => setDrafts((ds) => ds.map((d, i) => (i === idx ? { ...d, ...p } : d)));
  const submit = async (force = false) => {
    if (!cur.med.name?.trim()) return toast.error("請輸入藥名");
    if (!cur.ok) return toast.error("請先勾選「我已確認與藥袋及醫囑一致」");
    if (!cur.med.prn) { const e = validateSchedule(cur.sched); if (e.length) return toast.error(e.join("；")); }
    setBusy(true);
    try {
      const med = { ...cur.med, uncertain_fields: cur.uncertain, source: cur.source };
      const r = await saveMed({ data: { subjectId: as, med, confirmed: true, bag_photo: cur.photo || null, pill_photo: cur.pillPhoto || null, force_duplicate: force } });
      if (r.duplicate) { setDup(r.duplicate); return; }
      setDup(null);
      let schedId = null;
      if (!cur.med.prn) schedId = (await saveSch({ data: { subjectId: as, medication_id: r.id, schedule: { ...cur.sched, pattern: cur.sched.pattern, dose_amount: cur.med.dose_amount ?? null } } })).id;
      setSaved((s) => [...s, { name: cur.med.name, schedId, desc: cur.med.prn ? "需要時才吃（不自動提醒）" : describeSchedule(cur.sched) }]);
      if (idx + 1 < drafts.length) { setIdx(idx + 1); window.scrollTo(0, 0); } else setStep("preview");
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const activateAll = async () => {
    setBusy(true);
    try {
      const ids = saved.map((s) => s.schedId).filter(Boolean);
      if (ids.length) { const r = await activate({ data: { subjectId: as, ids } }); toast.success(`已啟用 ${r.activated} 個提醒，建立 ${r.created} 個用藥事件`); }
      navigate({ to: as ? "/family" : "/home" });
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Page title="新增藥物" subtitle={as ? "正在幫家人新增（會留下操作紀錄）" : "拍藥袋或手動輸入，最後一定要由你確認"} back>
      <input ref={cam} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      <input ref={album} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      <input ref={pill} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => e.target.files[0] && patch({ pillPhoto: (await compressImage(e.target.files[0], 720)).data })} />

      {step === "source" && (
        <div className="space-y-3">
          <BigButton icon={Camera} onClick={() => cam.current.click()} sub="可以連續拍多張藥袋">拍攝藥袋</BigButton>
          <BigButton icon={ImageUp} tone="soft" onClick={() => album.current.click()} sub="可一次選多張">從相簿上傳</BigButton>
          <BigButton icon={Keyboard} tone="outline" onClick={startManual}>手動輸入</BigButton>
        </div>
      )}
      {step === "consent" && (
        <Card>
          <p className="flex items-center gap-2 text-xl font-bold"><ShieldCheck className="h-7 w-7 text-primary" />照片如何處理</p>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-lg">
            <li>文字辨識在<b>你的手機上</b>進行（開源 Tesseract），照片不會傳給 AI 公司。</li>
            <li>第一次使用需下載約 10MB 的中文辨識資料。</li>
            <li>藥袋照片會壓縮後存在你的<b>私人</b>資料中，只有你和你授權的家人看得到。</li>
            <li>辨識結果可能有錯，系統不會猜測看不清楚的欄位，請逐項核對。</li>
          </ul>
          <div className="mt-4 grid gap-3">
            <BigButton icon={CheckCircle2} onClick={async () => { await saveProfile({ ocr_consent: true }); pending.consented = true; onFiles(pending.current); }}>我了解，開始辨識</BigButton>
            <BigButton tone="outline" icon={Keyboard} onClick={startManual}>改用手動輸入</BigButton>
          </div>
        </Card>
      )}
      {step === "ocr" && <Card className="flex items-center gap-3 text-xl"><Loader2 className="h-8 w-8 animate-spin text-primary" />{progress || "準備中…"}</Card>}

      {step === "review" && cur && (
        <div className="space-y-4">
          {drafts.length > 1 && <p className="text-lg font-bold">第 {idx + 1} / {drafts.length} 筆</p>}
          {cur.photo && <Card><p className="mb-2 text-lg font-semibold">原始藥袋照片（點擊放大對照）</p><PhotoZoom src={cur.photo} alt="藥袋照片" /></Card>}
          {cur.note && <p className="rounded-2xl bg-warn-soft p-3 text-lg font-semibold text-warn-strong">{cur.note}</p>}
          {cur.source === "ocr" && <p className="text-base text-muted-foreground">橘色欄位是辨識不清楚的地方，請對照藥袋填寫；所有欄位都請再看一次。</p>}
          <Card><MedForm value={cur.med} uncertain={cur.uncertain} onChange={(med) => patch({ med })} /></Card>
          <Card>
            <p className="mb-2 text-lg font-semibold">藥品實拍照片（選填）</p>
            {cur.pillPhoto ? <PhotoZoom src={cur.pillPhoto} alt="藥品照片" /> : <BigButton icon={Camera} tone="soft" onClick={() => pill.current.click()}>拍一張藥品照片</BigButton>}
          </Card>
          {!cur.med.prn && <Card><h2 className="mb-2 text-xl font-bold">提醒排程</h2><ScheduleEditor value={cur.sched} onChange={(sched) => patch({ sched })} profile={profile} /></Card>}
          {dup && (
            <Card className="border-warn bg-warn-soft">
              <p className="text-lg font-bold text-warn-strong">已經有相同或相似名稱的藥物：</p>
              <ul className="my-2 list-disc pl-6 text-lg">{dup.map((d) => <li key={d.id}>{d.name} {d.strength} {d.hospital}</li>)}</ul>
              <p className="text-base">請核對是不是同一張處方。系統不會自動合併不同處方。</p>
              <div className="mt-3 grid grid-cols-2 gap-2"><BigButton tone="outline" onClick={() => setDup(null)}>回去修改</BigButton><BigButton tone="warn" onClick={() => submit(true)}>是不同處方，仍要新增</BigButton></div>
            </Card>
          )}
          <label className="flex min-h-[64px] items-center gap-3 rounded-2xl border-4 border-primary bg-secondary px-4 text-xl font-bold">
            <input type="checkbox" className="h-8 w-8" checked={cur.ok} onChange={(e) => patch({ ok: e.target.checked })} />
            我已確認與藥袋及醫囑一致
          </label>
          <BigButton icon={CheckCircle2} disabled={busy || !cur.ok} onClick={() => submit(false)}>{busy ? "儲存中…" : idx + 1 < drafts.length ? "儲存，下一筆" : "儲存並預覽提醒"}</BigButton>
        </div>
      )}

      {step === "preview" && (
        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 text-xl font-bold">即將建立的提醒</h2>
            <ul className="space-y-2">{saved.map((s, i) => <li key={i} className="rounded-2xl bg-secondary p-3 text-lg"><b>{s.name}</b><br />{s.desc}</li>)}</ul>
            <p className="mt-3 text-base text-muted-foreground">每次提醒預設 0、10、20 分鐘各通知一次，30 分鐘仍未確認會通知已授權的家人（可在設定調整）。</p>
          </Card>
          <BigButton icon={Rocket} tone="ok" disabled={busy} onClick={activateAll}>{busy ? "啟用中…" : "一鍵啟用所有已確認提醒"}</BigButton>
          <BigButton tone="outline" onClick={() => { setStep("source"); setDrafts([]); }}>再新增其他藥物</BigButton>
        </div>
      )}
    </Page>
  );
}
