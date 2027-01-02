// 瀏覽器端：Service Worker 註冊、通知權限、推播訂閱與裝置狀態（只在使用者點擊後才要求權限）
export function env() {
  if (typeof window === "undefined") return { ready: false };
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
  const iosVer = ios ? Number((ua.match(/OS (\d+)_(\d+)/) || [])[1] || 0) + Number((ua.match(/OS \d+_(\d+)/) || [])[1] || 0) / 10 : null;
  return {
    ready: true, ios, android, standalone, iosVer,
    swSupported: "serviceWorker" in navigator,
    pushSupported: "PushManager" in window && "Notification" in window,
    permission: "Notification" in window ? Notification.permission : "unsupported",
    secure: window.isSecureContext,
    platform: ios ? "iOS" : android ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "其他",
    inIframe: window.self !== window.top,
  };
}

export async function registerSW() {
  if (!("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export async function swStatus() {
  if (!("serviceWorker" in navigator)) return { registered: false };
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = reg ? await reg.pushManager?.getSubscription() : null;
  return { registered: !!reg, active: !!reg?.active, scope: reg?.scope || null, endpoint: sub?.endpoint || null };
}

function b64ToBytes(b64) {
  const s = (b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

export function deviceLabel() {
  const e = env();
  return `${e.platform}${e.standalone ? "・主畫面 App" : "・瀏覽器"}`;
}

/** 必須在使用者點擊事件中呼叫 */
export async function enablePush(publicKey, register) {
  const e = env();
  if (!e.secure) throw new Error("需要 HTTPS 才能開啟推播");
  if (e.ios && !e.standalone) throw new Error("iPhone 需要先「加入主畫面」，再從主畫面開啟後才能開啟提醒");
  if (!e.swSupported || !e.pushSupported) throw new Error("這個瀏覽器不支援網頁推播，請改用 Safari（iOS 16.4 以上）或 Chrome");
  if (!publicKey) throw new Error("伺服器尚未設定推播金鑰");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error(perm === "denied" ? "通知權限已被拒絕，請到手機「設定 → 通知」重新開啟" : "尚未允許通知");
  const reg = (await navigator.serviceWorker.getRegistration("/")) || (await registerSW());
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const key = b64ToBytes(publicKey);
  if (sub) {
    const cur = sub.options?.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
    if (cur && cur.join() !== key.join()) { await sub.unsubscribe(); sub = null; }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const j = sub.toJSON();
  await register({ data: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device_label: deviceLabel(), platform: e.platform, standalone: e.standalone } });
  return j.endpoint;
}

export async function disablePush(unregister) {
  const reg = await navigator.serviceWorker?.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await unregister({ data: { endpoint: sub.endpoint } });
    await sub.unsubscribe();
  }
}
