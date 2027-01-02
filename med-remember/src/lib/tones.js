// 藥記得 App 內提醒音效：用瀏覽器內建 Web Audio 即時合成（原創音色，不需下載音檔、不需付費）。
// 注意：這是「App 開著或點開通知後」播放的音效，不是系統鬧鐘；手機靜音或 App 完全關閉時不會響。
const KEY = "mr-tone-v1";
export const TONES = [
  { id: "chime", name: "溫暖和弦", sub: "三個音由低到高，柔和不刺耳" },
  { id: "marimba", name: "木琴", sub: "清脆輕快的木質音色" },
  { id: "bell", name: "寺院鐘聲", sub: "低沉悠長，適合安靜的環境" },
  { id: "soft", name: "輕柔提示", sub: "兩聲輕響，最溫和" },
  { id: "clear", name: "清亮加強", sub: "音量較明顯，適合聽力較弱的長輩" },
  { id: "none", name: "不播放", sub: "只顯示通知，不播放 App 內音效" },
];
const DEFAULT = { id: "chime", volume: 0.8, repeat: 2 };

export function getTonePref() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v && TONES.some((t) => t.id === v.id)) return { ...DEFAULT, ...v };
  } catch { /* 無法讀取就用預設 */ }
  return { ...DEFAULT };
}
export function setTonePref(p) {
  const v = { ...getTonePref(), ...p };
  v.volume = Math.min(1, Math.max(0.1, Number(v.volume) || DEFAULT.volume));
  v.repeat = Math.min(5, Math.max(1, Math.round(Number(v.repeat) || 1)));
  localStorage.setItem(KEY, JSON.stringify(v));
  return v;
}

let ctx = null;
function audio() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  return ctx;
}
/** iPhone 需要使用者先點過畫面才能發聲：在第一次觸碰時呼叫 */
export function unlockAudio() {
  const c = audio();
  if (!c) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  // 播一個聽不到的短音，讓 iOS 真正解鎖
  const g = c.createGain();
  g.gain.value = 0.0001;
  const o = c.createOscillator();
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + 0.02);
}
export const audioReady = () => !!ctx && ctx.state === "running";

// 單一音符：type 波形、freq 頻率、t 開始秒、dur 長度、peak 音量、partials 泛音
function note(c, out, { type = "sine", freq, t, dur, peak = 0.5, attack = 0.01, partials = [[1, 1]] }) {
  for (const [mul, amp] of partials) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq * mul;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * amp), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

// 每種音色回傳一輪的長度（秒）
const PATTERNS = {
  chime: (c, out, t) => {
    [523.25, 659.25, 783.99].forEach((f, i) => note(c, out, { freq: f, t: t + i * 0.22, dur: 1.6, peak: 0.35, partials: [[1, 1], [2, 0.25], [3, 0.08]] }));
    return 1.9;
  },
  marimba: (c, out, t) => {
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => note(c, out, { type: "triangle", freq: f, t: t + i * 0.14, dur: 0.45, peak: 0.55, attack: 0.004, partials: [[1, 1], [4, 0.12]] }));
    return 1.1;
  },
  bell: (c, out, t) => {
    note(c, out, { freq: 196, t, dur: 3.2, peak: 0.55, attack: 0.006, partials: [[1, 1], [2.01, 0.55], [2.76, 0.35], [5.4, 0.15], [8.93, 0.06]] });
    return 2.6;
  },
  soft: (c, out, t) => {
    note(c, out, { freq: 880, t, dur: 0.7, peak: 0.28, attack: 0.03 });
    note(c, out, { freq: 659.25, t: t + 0.35, dur: 0.9, peak: 0.24, attack: 0.03 });
    return 1.4;
  },
  clear: (c, out, t) => {
    [0, 0.28, 0.56].forEach((d) => note(c, out, { type: "square", freq: 1046.5, t: t + d, dur: 0.18, peak: 0.22, attack: 0.004, partials: [[1, 1]] }));
    note(c, out, { type: "triangle", freq: 1318.5, t: t + 0.84, dur: 0.5, peak: 0.5, attack: 0.004 });
    return 1.6;
  },
};

/** 播放提醒音。回傳 true 表示已開始播放；false 表示瀏覽器擋下（需要使用者先點一下）或選了不播放 */
export async function playTone(pref = getTonePref()) {
  if (!pref || pref.id === "none" || !PATTERNS[pref.id]) return false;
  const c = audio();
  if (!c) return false;
  if (c.state === "suspended") await c.resume().catch(() => {});
  if (c.state !== "running") return false;
  const out = c.createGain();
  out.gain.value = Math.min(1, Math.max(0.1, pref.volume));
  out.connect(c.destination);
  let t = c.currentTime + 0.05;
  for (let i = 0; i < Math.min(5, Math.max(1, pref.repeat)); i++) t += PATTERNS[pref.id](c, out, t) + 0.5;
  return true;
}
