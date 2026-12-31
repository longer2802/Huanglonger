import liff from "@line/liff";

let token = "";
export const LIFF_ID = import.meta.env.VITE_LIFF_ID as string | undefined;

/** 啟動：在 LINE 裡用 LIFF 取得身分；開發測試時可用 ?dev=使用者ID */
export async function boot(): Promise<{ ok: true } | { ok: false; error: string }> {
  const dev = import.meta.env.DEV ? new URLSearchParams(location.search).get("dev") : null;
  if (dev) {
    token = `dev:${dev}:${dev}`;
    return { ok: true };
  }
  if (!LIFF_ID) return { ok: false, error: "系統尚未設定 LIFF ID。請通知老闆完成設定。" };
  try {
    await liff.init({ liffId: LIFF_ID });
    if (!liff.isLoggedIn()) {
      liff.login({ redirectUri: location.href });
      return new Promise(() => {}); // 轉到 LINE 登入
    }
    token = liff.getIDToken() ?? "";
    if (!token) return { ok: false, error: "取不到 LINE 身分，請關閉後從 LINE 選單重新開啟。" };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: "LINE 連線失敗：" + (e as Error).message };
  }
}

export class ApiError extends Error {
  constructor(message: string, public code = "") {
    super(message);
  }
}

export async function api<T = any>(action: string, input: Record<string, unknown> = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch("/api/app", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, input }),
    });
  } catch {
    throw new ApiError("網路連線失敗，請確認網路後再試一次", "network");
  }
  const j = await r.json().catch(() => ({ ok: false, error: "伺服器回應異常" }));
  if (!j.ok) throw new ApiError(j.error ?? "發生錯誤", j.code);
  return j.data as T;
}

export const inLine = () => {
  try {
    return liff.isInClient();
  } catch {
    return false;
  }
};
export const closeWindow = () => {
  try {
    if (liff.isInClient()) liff.closeWindow();
  } catch {
    /* 非 LINE 環境 */
  }
};

/** 取得目前位置（高精準度） */
export function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new ApiError("這支手機不支援定位"));
    navigator.geolocation.getCurrentPosition(resolve, (e) => {
      const msg =
        e.code === e.PERMISSION_DENIED
          ? "沒有定位權限。iPhone：設定 → 隱私權與安全性 → 定位服務 → LINE → 選「使用 App 期間」並開啟「精確位置」。Android：設定 → 應用程式 → LINE → 權限 → 位置 → 允許。"
          : e.code === e.TIMEOUT
            ? "定位逾時，請到窗邊或戶外再試一次"
            : "無法取得位置，請確認手機定位已開啟";
      reject(new ApiError(msg, "geo"));
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}
