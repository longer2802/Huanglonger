// SpeechRecognitionAdapter／SpeechSynthesisAdapter：只用瀏覽器內建 Web Speech API（免費）。
// 注意：Chrome、Edge、Safari 的語音辨識可能把聲音送到瀏覽器廠商的伺服器辨識（不是本系統的伺服器），
// 所以第一次使用前要先取得使用者同意；本系統不保存原始錄音。

type SR = any;

export function recognitionCtor(): (new () => SR) | null {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function speechSupported() {
  return !!recognitionCtor();
}

export function ttsSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

export type RecError = "not-allowed" | "no-speech" | "network" | "unsupported" | "aborted" | "other";

export const REC_ERROR_TEXT: Record<RecError, string> = {
  "not-allowed": "沒有麥克風權限。請在瀏覽器設定允許麥克風，或直接用鍵盤輸入／貼上文字。",
  "no-speech": "沒有聽到聲音，請再按一次麥克風說話，或改用文字輸入。",
  network: "語音辨識需要網路（由瀏覽器提供）。目前無法連線，請改用鍵盤聽寫或文字輸入。",
  unsupported: "這個瀏覽器不支援語音辨識，請改用鍵盤上的麥克風聽寫，或直接輸入文字。",
  aborted: "已停止聆聽。",
  other: "語音辨識發生問題，請再試一次或改用文字輸入。",
};

export interface RecHandlers {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (e: RecError) => void;
  onEnd: () => void;
}

/** 一次一段：按一下開始，再按一下停止；不在背景持續錄音 */
export class Recognizer {
  private r: SR | null = null;
  private finalText = "";
  private ended = false;

  start(h: RecHandlers) {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      h.onError("unsupported");
      h.onEnd();
      return;
    }
    this.finalText = "";
    this.ended = false;
    const r: SR = new Ctor();
    r.lang = "zh-TW";
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (ev: any) => {
      let interim = "";
      let fin = "";
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) fin += res[0].transcript;
        else interim += res[0].transcript;
      }
      this.finalText = fin;
      h.onInterim(fin + interim);
    };
    r.onerror = (ev: any) => {
      const code = String(ev?.error ?? "other");
      const e: RecError = code === "not-allowed" || code === "service-not-allowed" ? "not-allowed" : code === "no-speech" ? "no-speech" : code === "network" ? "network" : code === "aborted" ? "aborted" : "other";
      h.onError(e);
    };
    r.onend = () => {
      if (this.ended) return;
      this.ended = true;
      const t = this.finalText.trim();
      if (t) h.onFinal(t);
      h.onEnd();
      this.r = null;
    };
    this.r = r;
    try {
      r.start();
    } catch {
      h.onError("other");
      h.onEnd();
    }
  }

  /** 停止並送出目前辨識到的文字 */
  stop() {
    try {
      this.r?.stop();
    } catch {
      /* 已停止 */
    }
  }

  /** 放棄這一段（不送出） */
  abort() {
    this.finalText = "";
    try {
      this.r?.abort();
    } catch {
      /* 已停止 */
    }
  }

  get active() {
    return !!this.r;
  }
}

/** 語音回覆（可關閉）。回傳 Promise，說完才繼續，避免辨識到自己的聲音 */
export function speak(text: string): Promise<void> {
  if (!ttsSupported() || !text) return Promise.resolve();
  return new Promise((resolve) => {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.slice(0, 220));
      u.lang = "zh-TW";
      const v = speechSynthesis.getVoices().find((x) => /zh[-_]TW/i.test(x.lang)) ?? speechSynthesis.getVoices().find((x) => /^zh/i.test(x.lang));
      if (v) u.voice = v;
      u.rate = 1.05;
      const done = () => resolve();
      u.onend = done;
      u.onerror = done;
      setTimeout(done, 15000);
      speechSynthesis.speak(u);
    } catch {
      resolve();
    }
  });
}

export function stopSpeaking() {
  try {
    if (ttsSupported()) speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}
