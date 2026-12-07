// 下載檔案與「上次備份時間」（記在這台裝置的瀏覽器）。
import { today } from "./dates";

const KEY = "inv-last-backup";

export function download(filename: string, text: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  // 要先放進頁面再點，部分瀏覽器（含 iOS Safari）才會使用指定的檔名
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function lastBackup(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function markBackup() {
  try {
    localStorage.setItem(KEY, today());
  } catch {
    /* 無痕模式等情況存不了，不影響匯出 */
  }
}

/** 距離上次完整備份幾天；從未備份回傳 null */
export function daysSinceBackup(now = today()): number | null {
  const b = lastBackup();
  if (!b) return null;
  return Math.round((Date.parse(now) - Date.parse(b)) / 86400000);
}
