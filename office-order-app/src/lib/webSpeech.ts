// 瀏覽器內建語音辨識（Web Speech API：SpeechRecognition／webkitSpeechRecognition），語言 zh-TW。
// 注意：多數瀏覽器會把聲音送到瀏覽器廠商（Apple、Google）的伺服器辨識，不一定在本機離線處理。
// 這裡只負責：開始／停止、回報「真實」狀態、只交出「已完成」的句子（不重複），不做任何 AI 解析。

/* eslint-disable @typescript-eslint/no-explicit-any */
type Ctor = new () => any;

export function speechCtor(): Ctor | null {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return (w.SpeechRecognition as Ctor) || (w.webkitSpeechRecognition as Ctor) || null;
}

export type DictationState = "idle" | "starting" | "listening" | "restarting" | "stopped" | "error";

export interface DictationHandlers {
  onState: (state: DictationState, message?: string) => void;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
}

const ERROR_TEXT: Record<string, string> = {
  "not-allowed": "沒有麥克風權限。請到瀏覽器設定允許使用麥克風，或改用下方輸入框搭配鍵盤上的麥克風聽寫。",
  "service-not-allowed": "這個瀏覽器不允許使用語音辨識（例如部分加到主畫面的 App 模式）。請改用下方輸入框搭配鍵盤上的麥克風聽寫。",
  "audio-capture": "找不到麥克風，請確認裝置有麥克風且沒有被其他 App 佔用。",
  network: "語音辨識需要網路連線，目前連不上。可以稍後重試，或改用下方輸入框。",
  "no-speech": "沒有聽到聲音，請靠近麥克風再試一次。",
  aborted: "語音辨識被中斷了。",
  "language-not-supported": "這個瀏覽器不支援中文（台灣）語音辨識，請改用下方輸入框。",
};

export class MenuDictation {
  private rec: any = null;
  private wanted = false;
  private restarts = 0;
  private lastFinal = "";
  private seen = new Set<number>();
  private fatal = false;

  constructor(private h: DictationHandlers) {}

  static supported(): boolean {
    return speechCtor() !== null;
  }

  start() {
    const C = speechCtor();
    if (!C) {
      this.h.onState("error", "這個瀏覽器不支援語音辨識，請改用下方輸入框搭配鍵盤上的麥克風聽寫。");
      return;
    }
    this.wanted = true;
    this.restarts = 0;
    this.fatal = false;
    this.open(C, "starting");
  }

  stop() {
    this.wanted = false;
    try {
      this.rec?.stop();
    } catch {
      /* 已經停了 */
    }
    this.h.onState("stopped");
  }

  private open(C: Ctor, state: DictationState) {
    const rec = new C();
    this.rec = rec;
    this.seen = new Set();
    this.lastFinal = "";
    rec.lang = "zh-TW";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onstart = () => this.h.onState("listening");
    rec.onresult = (e: any) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = String(r[0]?.transcript ?? "");
        if (r.isFinal) {
          if (this.seen.has(i)) continue;
          this.seen.add(i);
          // 部分 Android Chrome 會把前面已完成的句子連同新句子再送一次：只取新增的部分
          let fresh = text.trim();
          if (this.lastFinal && fresh.startsWith(this.lastFinal)) fresh = fresh.slice(this.lastFinal.length).trim();
          this.lastFinal = text.trim();
          if (fresh) this.h.onFinal(fresh);
        } else interim += text;
      }
      this.h.onInterim(interim);
    };
    rec.onerror = (e: any) => {
      const code = String(e?.error ?? "unknown");
      if (code === "no-speech" || code === "aborted") {
        // 不是致命錯誤：靜默太久，交給 onend 決定要不要接著聽
        if (code === "no-speech") this.h.onInterim("");
        return;
      }
      this.fatal = true;
      this.wanted = false;
      this.h.onState("error", ERROR_TEXT[code] ?? `語音辨識停止（${code}），可以重試或改用下方輸入框。`);
    };
    rec.onend = () => {
      this.h.onInterim("");
      if (this.fatal) return;
      // 瀏覽器自己停下來（例如安靜太久）：使用者沒按停止就試著接著聽，最多 3 次；不行就照實顯示已停止
      if (this.wanted && this.restarts < 3) {
        this.restarts++;
        this.h.onState("restarting");
        try {
          this.open(C, "restarting");
          return;
        } catch {
          /* 落到停止 */
        }
      }
      if (this.wanted) this.h.onState("stopped", "瀏覽器已停止聆聽，按「繼續說」可以接著輸入。");
      else this.h.onState("stopped");
      this.wanted = false;
    };
    this.h.onState(state);
    try {
      rec.start();
    } catch (err) {
      this.wanted = false;
      this.h.onState("error", `無法開始語音辨識：${(err as Error)?.message ?? err}。請再按一次，或改用下方輸入框。`);
    }
  }
}
