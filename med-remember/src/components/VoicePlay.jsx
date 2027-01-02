import { useEffect, useRef } from "react";
import { Volume2 } from "lucide-react";
import BigButton from "@/components/BigButton";

/** 家人語音：瀏覽器不允許自動播放，一律由使用者按下大按鈕播放 */
export default function VoicePlay({ rec, autoFocus }) {
  const audio = useRef(null);
  const btn = useRef(null);
  useEffect(() => { if (autoFocus) btn.current?.focus(); }, [autoFocus]);
  const play = () => {
    if (rec.audio_data) { audio.current?.play(); return; }
    const u = new SpeechSynthesisUtterance(rec.tts_text);
    u.lang = "zh-TW";
    u.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };
  return (
    <div ref={btn} tabIndex={-1}>
      <BigButton icon={Volume2} tone="warn" onClick={play} sub={`${rec.recorder_name || "家人"}・${rec.language === "nan-TW" ? "台語" : rec.language === "tts" ? "語音朗讀" : "國語"}`}>播放家人語音：{rec.title}</BigButton>
      {rec.audio_data && <audio ref={audio} src={rec.audio_data} preload="none" />}
    </div>
  );
}
