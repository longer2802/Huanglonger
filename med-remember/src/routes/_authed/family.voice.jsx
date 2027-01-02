import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import BigButton from "@/components/BigButton";
import VoiceRecorder from "@/components/VoiceRecorder";
import VoicePlay from "@/components/VoicePlay";
import Field, { inputCls } from "@/components/med/Field";
import { deleteRecording, listRecordings, saveRecording } from "@/lib/server-fns";
import { useFn } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/family/voice")({
  validateSearch: (s) => ({ as: typeof s.as === "string" ? s.as : undefined }),
  head: () => ({ meta: [{ title: "家人錄音｜藥記得" }] }),
  component: Voice,
});

function Voice() {
  const { as } = Route.useSearch();
  const q = useFn(listRecordings, ["voices"], { subjectId: as });
  const save = useServerFn(saveRecording), del = useServerFn(deleteRecording);
  const blank = { title: "吃藥提醒", language: "zh-TW", slot: "all", tts_text: "" };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await save({ data: { subjectId: as, title: f.title, language: f.language, slot: f.slot === "all" ? "all" : f.slot, audio_data: f.language === "tts" ? null : f.audio_data || null, tts_text: f.tts_text || null, duration_sec: f.duration_sec, mime: f.mime } });
      toast.success("已儲存，之後在用藥頁面會出現「播放家人語音」按鈕");
      setF(blank); q.refetch();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Page title="家人錄音中心" subtitle="錄一段話給家人，吃藥時可以按大按鈕播放" back>
      <Card className="mb-4 space-y-2">
        <Field label="標題"><input className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="語言"><select className={inputCls} value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}><option value="zh-TW">國語錄音</option><option value="nan-TW">台語錄音</option><option value="tts">AI 語音朗讀</option></select></Field>
          <Field label="播放時段" hint="輸入時間如 08:00，或全部時段"><input className={inputCls} value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })} placeholder="all" /></Field>
        </div>
        {f.language === "tts" ? (
          <Field label="朗讀文字" hint="使用手機內建語音朗讀，不需額外費用"><textarea rows={3} className={`${inputCls} py-2`} value={f.tts_text} onChange={(e) => setF({ ...f, tts_text: e.target.value })} placeholder="爸爸早安，吃完早餐記得看一下藥袋，吃完之後按綠色按鈕喔！" /></Field>
        ) : <VoiceRecorder value={f} onChange={(v) => setF({ ...f, ...v })} />}
        <BigButton icon={Save} tone="ok" disabled={busy || (f.language === "tts" ? !f.tts_text : !f.audio_data) || !/^(all|([01]\d|2[0-3]):[0-5]\d)$/.test(f.slot)} onClick={submit}>{busy ? "儲存中…" : "儲存語音"}</BigButton>
        <p className="text-sm text-muted-foreground">鎖定畫面時無法自動播放自訂錄音；家人打開用藥頁面後按下播放按鈕才會播放。</p>
      </Card>
      <div className="space-y-3">
        {q.data?.map((r) => (
          <Card key={r.id}>
            <VoicePlay rec={r} />
            <div className="mt-2 flex items-center justify-between text-base text-muted-foreground"><span>時段：{r.slot === "all" ? "全部" : r.slot}・{r.recorder_name}</span>
              <button type="button" className="flex items-center gap-1 font-bold text-danger-strong" onClick={async () => { if (confirm("刪除這段語音？")) { await del({ data: { id: r.id } }); q.refetch(); } }}><Trash2 className="h-5 w-5" />刪除</button>
            </div>
          </Card>
        ))}
      </div>
    </Page>
  );
}
