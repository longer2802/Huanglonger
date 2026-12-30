// 行情來源實作。所有來源都是「未還原」價格。
import type { Bar, BarsResult, MarketDataProvider, StockInfo } from "./types";
import { monthsBetween, taipeiToday } from "./aggregate";
import { normalizeBars } from "./parse";
import { db } from "../store/db";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api(path: string, signal?: AbortSignal) {
  const r = await fetch(path, { signal });
  let j: any = null;
  try {
    j = await r.json();
  } catch {
    throw new Error("行情服務沒有回應（離線或伺服器錯誤）");
  }
  if (!r.ok) throw new Error(j?.error ?? `行情服務錯誤 ${r.status}`);
  return j;
}

/** 官方來源：TWSE／TPEx 每次只能取一個月，逐月請求並快取已結束的月份 */
export class OfficialProvider implements MarketDataProvider {
  key = "official";
  name = "臺灣證券交易所／證券櫃檯買賣中心";
  /** 每次請求間隔，避免對官方網站造成負擔 */
  gapMs = 400;
  onProgress?: (done: number, total: number) => void;

  async getDaily(stock: StockInfo, from: string, to: string, signal?: AbortSignal): Promise<BarsResult> {
    const src = stock.market === "TWSE" ? "twse" : "tpex";
    const months = monthsBetween(from, to);
    const nowMonth = taipeiToday().slice(0, 7);
    const all: Bar[] = [];
    const notes: string[] = [];
    let fetched = 0;
    for (let i = 0; i < months.length; i++) {
      if (signal?.aborted) throw new DOMException("aborted", "AbortError");
      const m = months[i].slice(0, 7);
      const key = `${src}|${stock.code}|${m}`;
      const c = await db.bars.get(key).catch(() => undefined);
      const fresh = c && (c.final || Date.now() - c.fetchedAt < 10 * 60000);
      if (fresh) {
        all.push(...c!.bars);
      } else {
        if (fetched > 0) await sleep(this.gapMs);
        try {
          const j = await api(`/api/bars?source=${src}&code=${stock.code}&month=${m}`, signal);
          fetched++;
          all.push(...j.bars);
          if (j.skipped?.length) notes.push(...j.skipped.map((s: any) => `${s.date} ${s.reason}`));
          await db.bars.put({ key, bars: j.bars, fetchedAt: Date.now(), final: m < nowMonth }).catch(() => {});
        } catch (e) {
          if ((e as Error).name === "AbortError") throw e;
          if (c) {
            all.push(...c.bars);
            notes.push(`${m} 更新失敗，使用先前下載的資料`);
          } else notes.push(`${m} 無法取得：${(e as Error).message}`);
        }
      }
      this.onProgress?.(i + 1, months.length);
    }
    const bars = normalizeBars(all).filter((b) => b.time >= from && b.time <= to);
    return { bars, source: stock.market === "TWSE" ? "臺灣證券交易所（TWSE）" : "證券櫃檯買賣中心（TPEx）", sourceKey: src, adjust: "raw", fetchedAt: Date.now(), notes };
  }
}

/** FinMind：一次取得長期歷史，免費額度有限 */
export class FinMindProvider implements MarketDataProvider {
  key = "finmind";
  name = "FinMind";
  async getDaily(stock: StockInfo, from: string, to: string, signal?: AbortSignal): Promise<BarsResult> {
    const key = `finmind|${stock.code}|${from}|${to}`;
    const c = await db.bars.get(key).catch(() => undefined);
    if (c && Date.now() - c.fetchedAt < 10 * 60000) return { bars: c.bars, source: "FinMind（免費資料）", sourceKey: "finmind", adjust: "raw", fetchedAt: c.fetchedAt, notes: [] };
    const j = await api(`/api/bars?source=finmind&code=${stock.code}&from=${from}&to=${to}`, signal);
    await db.bars.put({ key, bars: j.bars, fetchedAt: Date.now(), final: false }).catch(() => {});
    return { bars: j.bars, source: "FinMind（免費資料）", sourceKey: "finmind", adjust: "raw", fetchedAt: Date.now(), notes: (j.skipped ?? []).slice(0, 20).map((s: any) => `${s.date} ${s.reason}`) };
  }
}

export type SourcePref = "auto" | "official" | "finmind";

/**
 * 自動：期間 ≤ 16 個月（近1年＋指標暖機）用官方來源；更長先試 FinMind（一次請求），失敗再改用官方逐月。
 */
export async function loadDaily(stock: StockInfo, from: string, to: string, pref: SourcePref, signal?: AbortSignal, onProgress?: (d: number, t: number) => void): Promise<BarsResult> {
  const official = new OfficialProvider();
  official.onProgress = onProgress;
  if (pref === "official") return official.getDaily(stock, from, to, signal);
  if (pref === "finmind") return new FinMindProvider().getDaily(stock, from, to, signal);
  const months = monthsBetween(from, to).length;
  if (months <= 16) {
    const r = await official.getDaily(stock, from, to, signal);
    if (r.bars.length) return r;
  }
  try {
    const r = await new FinMindProvider().getDaily(stock, from, to, signal);
    if (r.bars.length) return r;
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
  }
  const r = await official.getDaily(stock, from, to, signal);
  if (months > 16) r.notes.unshift("FinMind 暫時無法使用，已改用官方來源逐月下載");
  return r;
}
