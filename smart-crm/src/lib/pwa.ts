// PWA：註冊 Service Worker，讓 App 可以加入主畫面、離線開啟（資料本來就在本機）。
// 注意：這不是背景推播。瀏覽器關閉時不會自動提醒；iPhone 需 iOS 16.4+ 且「加入主畫面」後才可能支援 Web Push，
// 而 Web Push 需要推播伺服器，本版沒有使用。提醒以 App 內徽章與首頁清單為主。
export function registerSW() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator))
    return;
  if (import.meta.env.DEV) return;
  const reg = () => {
    navigator.serviceWorker
      .register("./sw.js")
      .catch((e) => console.warn("Service Worker 註冊失敗", e));
    warmCache();
  };
  // 延遲載入時 load 事件可能早已觸發，直接註冊
  if (document.readyState === "complete") reg();
  else addEventListener("load", reg);
}

// 第一次開啟時，程式檔在 Service Worker 接手前就已下載，不會進快取；這裡補存一次，離線才能開啟。
// 快取名稱須與 public/sw.js 的 CACHE 相同。
function warmCache() {
  const run = async () => {
    const urls = performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .filter((u) => {
        const x = new URL(u);
        return x.origin === location.origin && x.pathname.includes("/assets/");
      });
    const c = await caches.open("smart-crm-v2");
    await c.addAll([...new Set(urls)]);
  };
  navigator.serviceWorker.ready.then(run).catch(() => {});
  // 接手（clients.claim）前後下載的檔案也補存
  navigator.serviceWorker.addEventListener("controllerchange", () =>
    run().catch(() => {}),
  );
}

/** App 圖示上的數字徽章（支援的瀏覽器才會顯示，主要是已安裝的 PWA） */
export function setAppBadge(n: number) {
  const nav = navigator as Navigator & {
    setAppBadge?: (n: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (n > 0) nav.setAppBadge?.(n)?.catch(() => {});
    else nav.clearAppBadge?.()?.catch(() => {});
  } catch {
    /* 不支援 */
  }
}
