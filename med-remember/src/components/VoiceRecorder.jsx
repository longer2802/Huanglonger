import { useRef, useState } from "react";
import { Mic, RotateCcw, Square, Upload } from "lucide-react";
import { toast } from "sonner";
import BigButton from "@/components/BigButton";

const MAX_SEC = 45;
const toDataUrl = (blob) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = bad; r.readAsDataURL(blob); });

/** MediaRecorder 錄音：限 45 秒，可試聽、重錄或上傳檔案 */
export default function VoiceRecorder({ value, onChange }) {
  const [rec, setRec] = useState(null);
  const [sec, setSec] = useState(0);
  const file = useRef(null);
  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return toast.error("這個瀏覽器不支援錄音，請改用上傳音檔");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined);
      const chunks = [];
      const t0 = Date.now();
      const timer = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); setSec(s); if (s >= MAX_SEC) mr.stop(); }, 250);
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = async () => {
        clearInterval(timer);
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
        onChange({ audio_data: await toDataUrl(blob), mime: blob.type, duration_sec: Math.min(MAX_SEC, (Date.now() - t0) / 1000) });
        setRec(null);
      };
      mr.start(500);
      setRec(mr);
    } catch { toast.error("無法使用麥克風，請到設定允許麥克風權限"); }
  };
  const upload = async (f) => {
    if (!f) return;
    if (f.size > 500000) return toast.error("音檔太大，請小於 500KB（約 30 秒）");
    onChange({ audio_data: await toDataUrl(f), mime: f.type, duration_sec: 0 });
  };
  return (
    <div className="space-y-3">
      {rec ? <BigButton icon={Square} tone="danger" onClick={() => rec.stop()} sub={`已錄 ${sec} 秒（最多 ${MAX_SEC} 秒）`}>停止錄音</BigButton>
        : <BigButton icon={value?.audio_data ? RotateCcw : Mic} onClick={start}>{value?.audio_data ? "重新錄製" : "開始錄音"}</BigButton>}
      {value?.audio_data && !rec && <audio controls src={value.audio_data} className="w-full" aria-label="試聽錄音" />}
      <input ref={file} type="file" accept="audio/*" hidden onChange={(e) => upload(e.target.files[0])} />
      <BigButton icon={Upload} tone="outline" onClick={() => file.current.click()}>上傳語音檔案</BigButton>
    </div>
  );
}
