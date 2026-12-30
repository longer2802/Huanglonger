// 技術指標計算（純函式）。資料不足或暖機期間回傳 null，不輸出錯誤數值。
import type { Bar } from "../data/types";

export type Series = (number | null)[];
const nil = (n: number): Series => new Array(n).fill(null);

export function sma(v: Series, n: number): Series {
  const out = nil(v.length);
  if (n <= 0) return out;
  let sum = 0, cnt = 0;
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    if (x == null) { sum = 0; cnt = 0; continue; }
    sum += x; cnt++;
    if (cnt > n) { sum -= v[i - n]!; cnt = n; }
    if (cnt === n) out[i] = sum / n;
  }
  return out;
}

export function ema(v: Series, n: number): Series {
  const out = nil(v.length);
  const k = 2 / (n + 1);
  let prev: number | null = null, seed: number[] = [];
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    if (x == null) continue;
    if (prev == null) {
      seed.push(x);
      if (seed.length === n) { prev = seed.reduce((a, b) => a + b, 0) / n; out[i] = prev; }
      continue;
    }
    prev = x * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function wma(v: Series, n: number): Series {
  const out = nil(v.length);
  const den = (n * (n + 1)) / 2;
  for (let i = n - 1; i < v.length; i++) {
    let s = 0, bad = false;
    for (let j = 0; j < n; j++) {
      const x = v[i - j];
      if (x == null) { bad = true; break; }
      s += x * (n - j);
    }
    if (!bad) out[i] = s / den;
  }
  return out;
}

/** Wilder 平滑（RSI、ATR、DMI 用） */
function rma(v: Series, n: number): Series {
  const out = nil(v.length);
  let prev: number | null = null, seed: number[] = [];
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    if (x == null) continue;
    if (prev == null) {
      seed.push(x);
      if (seed.length === n) { prev = seed.reduce((a, b) => a + b, 0) / n; out[i] = prev; }
      continue;
    }
    prev = (prev * (n - 1) + x) / n;
    out[i] = prev;
  }
  return out;
}

function stdev(v: Series, n: number): Series {
  const m = sma(v, n);
  return v.map((_, i) => {
    if (m[i] == null) return null;
    let s = 0;
    for (let j = 0; j < n; j++) s += (v[i - j]! - m[i]!) ** 2;
    return Math.sqrt(s / n); // 母體標準差（常見看盤軟體的布林通道算法）
  });
}

export const closes = (b: Bar[]): Series => b.map((x) => x.close);

export function boll(b: Bar[], n = 20, k = 2) {
  const c = closes(b);
  const mid = sma(c, n), sd = stdev(c, n);
  const up = mid.map((m, i) => (m == null ? null : m + k * sd[i]!));
  const dn = mid.map((m, i) => (m == null ? null : m - k * sd[i]!));
  const width = mid.map((m, i) => (m == null || m === 0 ? null : (up[i]! - dn[i]!) / m));
  const pctB = c.map((x, i) => (up[i] == null || up[i] === dn[i] ? null : (x! - dn[i]!) / (up[i]! - dn[i]!)));
  return { mid, up, dn, width, pctB };
}

/** 布林通道收斂／擴張：帶寬為近 lookback 期最低（squeeze）或連續放大 */
export function bollState(width: Series, lookback = 120): ("squeeze" | "expand" | null)[] {
  return width.map((w, i) => {
    if (w == null || i < 3) return null;
    let mn = Infinity, cnt = 0;
    for (let j = Math.max(0, i - lookback + 1); j <= i; j++) if (width[j] != null) { mn = Math.min(mn, width[j]!); cnt++; }
    if (cnt < 20) return null;
    if (w <= mn * 1.0001) return "squeeze";
    const a = width[i - 1], b2 = width[i - 2];
    if (a != null && b2 != null && w > a * 1.03 && a > b2 * 1.03) return "expand";
    return null;
  });
}

export function macd(b: Bar[], f = 12, s = 26, sig = 9) {
  const c = closes(b);
  const ef = ema(c, f), es = ema(c, s);
  const dif = ef.map((x, i) => (x == null || es[i] == null ? null : x - es[i]!));
  const dea = ema(dif, sig);
  const hist = dif.map((x, i) => (x == null || dea[i] == null ? null : (x - dea[i]!) * 2));
  return { dif, dea, hist };
}

/** 台灣常用 KD：RSV(n)，K=前K×(m1-1)/m1+RSV/m1，初值 50 */
export function kd(b: Bar[], n = 9, m1 = 3, m2 = 3) {
  const K = nil(b.length), D = nil(b.length), J = nil(b.length);
  let pk = 50, pd = 50;
  for (let i = 0; i < b.length; i++) {
    if (i < n - 1) continue;
    let hh = -Infinity, ll = Infinity;
    for (let j = i - n + 1; j <= i; j++) { hh = Math.max(hh, b[j].high); ll = Math.min(ll, b[j].low); }
    const rsv = hh === ll ? 50 : ((b[i].close - ll) / (hh - ll)) * 100;
    pk = (pk * (m1 - 1)) / m1 + rsv / m1;
    pd = (pd * (m2 - 1)) / m2 + pk / m2;
    K[i] = pk; D[i] = pd; J[i] = 3 * pk - 2 * pd;
  }
  return { K, D, J };
}

export function rsi(b: Bar[], n = 14): Series {
  const up: Series = [null], dn: Series = [null];
  for (let i = 1; i < b.length; i++) {
    const d = b[i].close - b[i - 1].close;
    up.push(Math.max(d, 0)); dn.push(Math.max(-d, 0));
  }
  const au = rma(up, n), ad = rma(dn, n);
  return au.map((u, i) => (u == null || ad[i] == null ? null : u + ad[i]! === 0 ? 50 : ad[i] === 0 ? 100 : 100 - 100 / (1 + u / ad[i]!)));
}

export function bias(b: Bar[], n = 6): Series {
  const m = sma(closes(b), n);
  return m.map((x, i) => (x == null || x === 0 ? null : ((b[i].close - x) / x) * 100));
}

export function trueRange(b: Bar[]): Series {
  return b.map((x, i) => (i === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - b[i - 1].close), Math.abs(x.low - b[i - 1].close))));
}
export const atr = (b: Bar[], n = 14) => rma(trueRange(b), n);

export function obv(b: Bar[]): Series {
  let s = 0;
  return b.map((x, i) => {
    if (i > 0) s += x.close > b[i - 1].close ? x.volume : x.close < b[i - 1].close ? -x.volume : 0;
    return s;
  });
}

export function cci(b: Bar[], n = 20): Series {
  const tp = b.map((x) => (x.high + x.low + x.close) / 3);
  const m = sma(tp, n);
  return tp.map((t, i) => {
    if (m[i] == null) return null;
    let md = 0;
    for (let j = 0; j < n; j++) md += Math.abs(tp[i - j] - m[i]!);
    md /= n;
    return md === 0 ? 0 : (t - m[i]!) / (0.015 * md);
  });
}

export function willr(b: Bar[], n = 14): Series {
  return b.map((x, i) => {
    if (i < n - 1) return null;
    let hh = -Infinity, ll = Infinity;
    for (let j = i - n + 1; j <= i; j++) { hh = Math.max(hh, b[j].high); ll = Math.min(ll, b[j].low); }
    return hh === ll ? null : ((hh - x.close) / (hh - ll)) * -100;
  });
}

export function roc(b: Bar[], n = 12): Series {
  return b.map((x, i) => (i < n || b[i - n].close === 0 ? null : ((x.close - b[i - n].close) / b[i - n].close) * 100));
}

export function mfi(b: Bar[], n = 14): Series {
  const tp = b.map((x) => (x.high + x.low + x.close) / 3);
  return b.map((_, i) => {
    if (i < n) return null;
    let pos = 0, neg = 0;
    for (let j = i - n + 1; j <= i; j++) {
      const f = tp[j] * b[j].volume;
      if (tp[j] > tp[j - 1]) pos += f; else if (tp[j] < tp[j - 1]) neg += f;
    }
    return pos + neg === 0 ? null : neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
  });
}

export function cmf(b: Bar[], n = 20): Series {
  return b.map((_, i) => {
    if (i < n - 1) return null;
    let mf = 0, vol = 0;
    for (let j = i - n + 1; j <= i; j++) {
      const x = b[j];
      const r = x.high - x.low;
      mf += r === 0 ? 0 : ((x.close - x.low - (x.high - x.close)) / r) * x.volume;
      vol += x.volume;
    }
    return vol === 0 ? null : mf / vol;
  });
}

export function dmi(b: Bar[], n = 14) {
  const pdm: Series = [null], mdm: Series = [null];
  for (let i = 1; i < b.length; i++) {
    const up = b[i].high - b[i - 1].high, dn = b[i - 1].low - b[i].low;
    pdm.push(up > dn && up > 0 ? up : 0);
    mdm.push(dn > up && dn > 0 ? dn : 0);
  }
  const tr = rma(trueRange(b).map((x, i) => (i === 0 ? null : x)), n);
  const sp = rma(pdm, n), sm = rma(mdm, n);
  const pdi = tr.map((t, i) => (t == null || t === 0 || sp[i] == null ? null : (sp[i]! / t) * 100));
  const mdi = tr.map((t, i) => (t == null || t === 0 || sm[i] == null ? null : (sm[i]! / t) * 100));
  const dx = pdi.map((p, i) => (p == null || mdi[i] == null || p + mdi[i]! === 0 ? null : (Math.abs(p - mdi[i]!) / (p + mdi[i]!)) * 100));
  const adx = rma(dx, n);
  return { pdi, mdi, adx };
}

export function stochRsi(b: Bar[], n = 14, k = 3, d = 3) {
  const r = rsi(b, n);
  const raw = r.map((x, i) => {
    if (x == null || i < n - 1) return null;
    let hh = -Infinity, ll = Infinity;
    for (let j = i - n + 1; j <= i; j++) { if (r[j] == null) return null; hh = Math.max(hh, r[j]!); ll = Math.min(ll, r[j]!); }
    return hh === ll ? null : ((x - ll) / (hh - ll)) * 100;
  });
  const K = sma(raw, k);
  return { K, D: sma(K, d) };
}

export function donchian(b: Bar[], n = 20) {
  const up = nil(b.length), dn = nil(b.length);
  for (let i = n - 1; i < b.length; i++) {
    let hh = -Infinity, ll = Infinity;
    for (let j = i - n + 1; j <= i; j++) { hh = Math.max(hh, b[j].high); ll = Math.min(ll, b[j].low); }
    up[i] = hh; dn[i] = ll;
  }
  return { up, dn, mid: up.map((u, i) => (u == null ? null : (u + dn[i]!) / 2)) };
}

export function keltner(b: Bar[], n = 20, mult = 2, atrN = 10) {
  const mid = ema(closes(b), n), a = atr(b, atrN);
  return { mid, up: mid.map((m, i) => (m == null || a[i] == null ? null : m + mult * a[i]!)), dn: mid.map((m, i) => (m == null || a[i] == null ? null : m - mult * a[i]!)) };
}

export function envelope(b: Bar[], n = 20, pct = 5) {
  const mid = sma(closes(b), n);
  return { mid, up: mid.map((m) => (m == null ? null : m * (1 + pct / 100))), dn: mid.map((m) => (m == null ? null : m * (1 - pct / 100))) };
}

/** 累積 VWAP（自錨點起算）。只有日K時以典型價格×成交量估算，不是盤中真實 VWAP */
export function anchoredVwap(b: Bar[], anchor = 0): Series {
  let pv = 0, vol = 0;
  return b.map((x, i) => {
    if (i < anchor) return null;
    pv += ((x.high + x.low + x.close) / 3) * x.volume;
    vol += x.volume;
    return vol === 0 ? null : pv / vol;
  });
}

export function psar(b: Bar[], step = 0.02, max = 0.2): Series {
  const out = nil(b.length);
  if (b.length < 2) return out;
  let up = b[1].close >= b[0].close, af = step, ep = up ? b[0].high : b[0].low, sar = up ? b[0].low : b[0].high;
  for (let i = 1; i < b.length; i++) {
    sar = sar + af * (ep - sar);
    if (up) {
      sar = Math.min(sar, b[i - 1].low, i > 1 ? b[i - 2].low : b[i - 1].low);
      if (b[i].low < sar) { up = false; sar = ep; ep = b[i].low; af = step; }
      else if (b[i].high > ep) { ep = b[i].high; af = Math.min(af + step, max); }
    } else {
      sar = Math.max(sar, b[i - 1].high, i > 1 ? b[i - 2].high : b[i - 1].high);
      if (b[i].high > sar) { up = true; sar = ep; ep = b[i].high; af = step; }
      else if (b[i].low < ep) { ep = b[i].low; af = Math.min(af + step, max); }
    }
    out[i] = sar;
  }
  return out;
}

export function supertrend(b: Bar[], n = 10, mult = 3) {
  const a = atr(b, n);
  const line = nil(b.length);
  const dir: (1 | -1 | null)[] = new Array(b.length).fill(null);
  let fu = 0, fl = 0, d: 1 | -1 = 1;
  for (let i = 0; i < b.length; i++) {
    if (a[i] == null) continue;
    const hl = (b[i].high + b[i].low) / 2;
    const bu = hl + mult * a[i]!, bl = hl - mult * a[i]!;
    const first = line[i - 1] == null;
    fu = first || bu < fu || b[i - 1].close > fu ? bu : fu;
    fl = first || bl > fl || b[i - 1].close < fl ? bl : fl;
    if (!first) d = d === 1 && b[i].close < fl ? -1 : d === -1 && b[i].close > fu ? 1 : d;
    line[i] = d === 1 ? fl : fu;
    dir[i] = d;
  }
  return { line, dir };
}

export function ichimoku(b: Bar[], t = 9, k = 26, s = 52) {
  const mid = (n: number) => donchian(b, n).mid;
  const tenkan = mid(t), kijun = mid(k), sb = mid(s);
  const spanA = tenkan.map((x, i) => (x == null || kijun[i] == null ? null : (x + kijun[i]!) / 2));
  return { tenkan, kijun, spanA, spanB: sb, shift: k }; // 先行帶需往右位移 k 期（繪圖時處理）
}

/** 經典樞軸點：以前一期 H/L/C 計算 */
export function pivots(b: Bar[]) {
  return b.map((x, i) => {
    if (i === 0) return null;
    const p = b[i - 1];
    const P = (p.high + p.low + p.close) / 3;
    return { P, R1: 2 * P - p.low, S1: 2 * P - p.high, R2: P + (p.high - p.low), S2: P - (p.high - p.low) };
  });
}

/** ZigZag：轉折幅度 ≥ pct% 才確認（最後一段尚未確認） */
export function zigzag(b: Bar[], pct = 5): { i: number; price: number }[] {
  if (b.length < 2) return [];
  const pts: { i: number; price: number }[] = [];
  let dir = 0, ext = 0, extI = 0;
  ext = b[0].close;
  for (let i = 1; i < b.length; i++) {
    const h = b[i].high, l = b[i].low;
    if (dir >= 0 && h > ext) { ext = h; extI = i; if (dir === 0) dir = 1; }
    if (dir <= 0 && l < ext) { ext = l; extI = i; if (dir === 0) dir = -1; }
    if (dir === 1 && l < ext * (1 - pct / 100)) { pts.push({ i: extI, price: ext }); dir = -1; ext = l; extI = i; }
    else if (dir === -1 && h > ext * (1 + pct / 100)) { pts.push({ i: extI, price: ext }); dir = 1; ext = h; extI = i; }
  }
  pts.push({ i: extI, price: ext });
  return pts;
}

/** 平均K（Heikin-Ashi） */
export function heikinAshi(b: Bar[]): Bar[] {
  const out: Bar[] = [];
  for (let i = 0; i < b.length; i++) {
    const x = b[i];
    const c = (x.open + x.high + x.low + x.close) / 4;
    const o = i === 0 ? (x.open + x.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({ time: x.time, open: o, close: c, high: Math.max(x.high, o, c), low: Math.min(x.low, o, c), volume: x.volume });
  }
  return out;
}
