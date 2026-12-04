// PWA：註冊 Service Worker，讓 App 可以加入主畫面、離線開啟（資料本來就在本機）。
// 注意：這不是背景推播。瀏覽器關閉時不會自動提醒；iPhone 需 iOS 16.4+ 且「加入主畫面」後才可能支援 Web Push，
// 而 Web Push 需要推播伺服器，本版沒有使用。提醒以 App 內徽章與首頁清單為主。
export function registerSW() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  if (import.meta.env.DEV) return;
  addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((e) => console.warn("Service Worker 註冊失敗", e));
  });
}

/** App 圖示上的數字徽章（支援的瀏覽器才會顯示，主要是已安裝的 PWA） */
export function setAppBadge(n: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (n > 0) nav.setAppBadge?.(n)?.catch(() => {});
    else nav.clearAppBadge?.()?.catch(() => {});
  } catch {
    /* 不支援 */
  }
}
