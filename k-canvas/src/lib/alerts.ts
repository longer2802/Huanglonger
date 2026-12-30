// 自訂價格條件：只在開啟 App、更新行情時檢查（沒有背景排程，App 關閉時不會推播）
import type { Bar, StockInfo } from "../data/types";
import { db, uid, type AlertDoc } from "../store/db";
import { toast } from "../store/app";
import type { Drawing } from "../draw/types";

export const ALERT_KINDS: Record<string, string> = {
  above: "突破（收盤價高於）",
  below: "跌破（收盤價低於）",
  near: "接近（收盤價距離 1% 以內）",
  enter: "進入區間",
  exit: "離開區間",
  volup: "成交量放大（大於 20 日均量 2 倍）",
};

export function priceOfDrawing(d: Drawing): { p1?: number; p2?: number } {
  if (!d.pts.length) return {};
  if (["szone", "rzone", "hchannel"].includes(d.kind) && d.pts.length >= 2) return { p1: Math.min(d.pts[0].p, d.pts[1].p), p2: Math.max(d.pts[0].p, d.pts[1].p) };
  if (d.kind === "pattern" && d.pts.length >= 3) return { p1: d.pts[1].p };
  return { p1: d.pts[d.pts.length - 1].p };
}

export async function addAlert(a: Omit<AlertDoc, "id" | "createdAt" | "active" | "triggered">) {
  const doc: AlertDoc = { ...a, id: uid(), createdAt: Date.now(), active: true, triggered: [] };
  await db.alerts.add(doc);
  return doc;
}

export function evalAlert(a: AlertDoc, bars: Bar[]): { date: string; msg: string }[] {
  const out: { date: string; msg: string }[] = [];
  const startDate = a.lastCheckedDate ?? new Date(a.createdAt).toISOString().slice(0, 10);
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i], prev = bars[i - 1];
    if (b.time <= startDate) continue;
    const p = a.price ?? 0, p2 = a.price2 ?? p;
    let hit = false;
    switch (a.kind) {
      case "above": hit = b.close > p && prev.close <= p; break;
      case "below": hit = b.close < p && prev.close >= p; break;
      case "near": hit = p > 0 && Math.abs(b.close - p) / p <= 0.01; break;
      case "enter": hit = b.close >= a.price! && b.close <= p2 && !(prev.close >= a.price! && prev.close <= p2); break;
      case "exit": hit = (b.close < a.price! || b.close > p2) && prev.close >= a.price! && prev.close <= p2; break;
      case "volup": {
        if (i < 20) break;
        let s = 0;
        for (let k = i - 20; k < i; k++) s += bars[k].volume;
        hit = b.volume > (s / 20) * 2;
        break;
      }
    }
    if (hit) out.push({ date: b.time, msg: `${a.code} ${a.name}：${b.time} 收盤 ${b.close}，${ALERT_KINDS[a.kind] ?? a.kind}${a.price != null ? ` ${a.price.toFixed(2)}` : ""}` });
  }
  return out;
}

export async function checkAlerts(stock: StockInfo, daily: Bar[]) {
  const list = (await db.alerts.where("code").equals(stock.code).toArray()).filter((a) => a.active && a.market === stock.market);
  const last = daily[daily.length - 1]?.time;
  for (const a of list) {
    const hits = evalAlert(a, daily);
    a.lastCheckedDate = last;
    if (hits.length) {
      a.triggered = [...(a.triggered ?? []), ...hits.map((h) => ({ ...h, at: Date.now() }))].slice(-50);
      toast(`提醒：${hits[hits.length - 1].msg}`, "info");
    }
    await db.alerts.put(a);
  }
}
