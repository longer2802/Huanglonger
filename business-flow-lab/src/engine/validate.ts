import { clockToSec } from "../lib/time";
import { checkLayout, isTable, stationItems } from "./layout";
import { eligibleStaff, routeFor } from "./simulate";
import { CHANNELS, CHANNEL_LABELS, type ProjectConfig } from "./types";

export interface ValidationResult {
  errors: string[];
  warnings: string[];
  /** 錯誤屬於哪一步，方便畫面引導：1 工作區、2 人員、3 參數 */
  step: 1 | 2 | 3 | null;
}

const isInt = (n: number) => Number.isFinite(n) && Math.floor(n) === n;

/** 參數檢查：有 errors 就不能開始模擬。 */
export function validateConfig(c: ProjectConfig): ValidationResult {
  const layoutErr: string[] = [];
  const staffErr: string[] = [];
  const paramErr: string[] = [];
  const warnings: string[] = [];

  // ① 工作區
  const L = c.layout;
  if (!(L.widthCm >= 100 && L.depthCm >= 100)) layoutErr.push("場地寬、深至少 100 公分。");
  if (c.stations.length < 1 || c.stations.length > 10) layoutErr.push("工作站數量必須是 1～10 站。");
  c.stations.forEach((s, j) => {
    if (!s.name.trim()) layoutErr.push(`第 ${j + 1} 站沒有名稱。`);
    if (!stationItems(L, s.id).length) layoutErr.push(`第 ${j + 1} 站「${s.name}」在工作區沒有機具：請放一台機具並指定給這站。`);
  });
  const lc = checkLayout(L);
  for (const x of lc.issues.filter((i) => i.kind === "overlap" || i.kind === "outside").slice(0, 3)) warnings.push(`工作區：${x.text}（人員會無法正常通行）。`);

  // ② 人員
  const ids = c.staff.map((p) => p.id.trim());
  if (!c.staff.length) staffErr.push("至少要有 1 位人員。");
  if (ids.some((id) => !id)) staffErr.push("每位人員都要有 ID。");
  const dup = ids.filter((id, i) => id && ids.indexOf(id) !== i);
  if (dup.length) staffErr.push(`人員 ID 重複：${Array.from(new Set(dup)).join("、")}。`);
  c.stations.forEach((s, j) => {
    const e = eligibleStaff(c, j);
    if (!e.home.length && !e.support.length) staffErr.push(`第 ${j + 1} 站「${s.name}」沒有可以作業的人員。`);
  });
  const b = c.body;
  if (!(b.shoulderCm >= 30 && b.shoulderCm <= 70)) staffErr.push("肩寬請設定在 30～70 公分。");
  if (!(b.depthCm >= 15 && b.depthCm <= 50)) staffErr.push("身體厚度請設定在 15～50 公分。");
  if (!(b.walkCmPerSec >= 30 && b.walkCmPerSec <= 200)) staffErr.push("行走速度請設定在每秒 0.3～2 公尺。");

  // ③ 參數
  const open = clockToSec(c.openTime);
  const close = clockToSec(c.closeTime);
  if (!Number.isFinite(open) || !Number.isFinite(close)) paramErr.push("營業時間格式不正確。");
  else if (close <= open) paramErr.push("營業結束時間必須晚於開始時間。");
  if (!(c.targetSec > 0)) paramErr.push("目標出單時間必須大於 0。");
  if (!isInt(c.seed)) paramErr.push("亂數種子必須是整數。");
  c.stations.forEach((s, j) => {
    const n = `第 ${j + 1} 站「${s.name}」`;
    if (!(s.stdSec > 0)) paramErr.push(`${n}作業時間必須大於 0 秒。`);
    if (c.timeVariation === "triangular" && !(s.minSec > 0 && s.minSec <= s.stdSec && s.stdSec <= s.maxSec)) paramErr.push(`${n}的秒數必須符合：最短 ≤ 標準 ≤ 最長。`);
    if (!(isInt(s.alertQueue) && s.alertQueue >= 1)) paramErr.push(`${n}積單警戒數量至少 1。`);
  });
  const mix = CHANNELS.reduce((n, ch) => n + (c.channelMix[ch] || 0), 0);
  if (CHANNELS.some((ch) => !(c.channelMix[ch] >= 0))) paramErr.push("內用、外帶、外送比例不可為負數。");
  else if (Math.abs(mix - 100) > 0.01) paramErr.push(`內用、外帶、外送比例合計要 100%（目前 ${mix}%）。`);
  for (const ch of CHANNELS) if (c.channelMix[ch] > 0 && !routeFor(c, ch).length) paramErr.push(`${CHANNEL_LABELS[ch]}訂單沒有經過任何工作站，請在進階設定勾選。`);
  if (c.channelMix.dineIn > 0 && !L.items.some(isTable)) warnings.push("工作區沒有桌位：內用訂單會在出餐檯交給客人，不會模擬送餐到桌。");

  if (c.menuEnabled) {
    const menu = c.menu ?? [];
    if (!menu.length) paramErr.push("已啟用品項大類，但還沒有任何品項。");
    menu.forEach((m, i) => {
      const n = `品項「${m.name || i + 1}」`;
      if (!m.name.trim()) paramErr.push(`第 ${i + 1} 個品項沒有名稱。`);
      if (!(m.chancePct >= 0 && m.chancePct <= 100)) paramErr.push(`${n}的出現機率請設 0～100%。`);
      if (!(isInt(m.maxQty) && m.maxQty >= 1 && m.maxQty <= 9)) paramErr.push(`${n}的最多份數請設 1～9。`);
      if (m.batchSize !== undefined && !(isInt(m.batchSize) && m.batchSize >= 1 && m.batchSize <= 50)) paramErr.push(`${n}的單批份數請設 1～50。`);
      if (Object.values(m.stationSec).some((x) => !(x >= 0))) paramErr.push(`${n}的製作秒數不可為負數。`);
      if (!c.stations.some((s) => (m.stationSec[s.id] || 0) > 0)) warnings.push(`${n}沒有在任何工作站製作，只會經過共同的站（接單、出餐…）。`);
    });
    if (menu.length && menu.every((m) => !(m.chancePct > 0))) paramErr.push("品項出現機率全部是 0，請至少一項大於 0。");
  }

  let total = 0;
  c.demand.forEach((d, i) => {
    const s = clockToSec(d.start);
    const e = clockToSec(d.end);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) paramErr.push(`第 ${i + 1} 個時段的時間不正確。`);
    else if (s < open || e > close) warnings.push(`第 ${i + 1} 個時段（${d.start}～${d.end}）超出營業時間，超出的訂單不會進來。`);
    if (!(isInt(d.orders) && d.orders >= 0)) paramErr.push(`第 ${i + 1} 個時段的單量必須是 0 以上的整數。`);
    else total += d.orders;
    if (d.preorders !== undefined && !(isInt(d.preorders) && d.preorders >= 0)) paramErr.push(`第 ${i + 1} 個時段的預訂單必須是 0 以上的整數。`);
    else total += d.preorders ?? 0;
  });
  if (c.arrivalMode === "burst") {
    const bt = clockToSec(c.burst.time);
    if (!Number.isFinite(bt) || bt < open || bt >= close) paramErr.push("爆單時間必須在營業時間內。");
    if (!(isInt(c.burst.count) && c.burst.count >= 1)) paramErr.push("爆單張數至少 1 張。");
  }
  (c.events ?? []).forEach((ev, i) => {
    const t = clockToSec(ev.time);
    const n = `第 ${i + 1} 個特殊狀況`;
    if (!Number.isFinite(t) || t < open || t >= close) paramErr.push(`${n}的時間必須在營業時間內。`);
    if (!(isInt(ev.count) && ev.count >= 1)) paramErr.push(`${n}至少要 1 單。`);
    if (!(ev.spreadMin >= 0 && ev.spreadMin <= 120)) paramErr.push(`${n}的持續時間請設 0～120 分鐘。`);
    total += ev.count || 0;
  });
  if (c.preorderLeadMin !== undefined && !(c.preorderLeadMin >= 0 && c.preorderLeadMin <= 180)) paramErr.push("前日預訂單：取餐前開始製作請設 0～180 分鐘。");
  if (c.onlineLeadMin !== undefined && !(c.onlineLeadMin >= 0 && c.onlineLeadMin <= 180)) paramErr.push("線上進單：取餐前開始製作請設 0～180 分鐘。");
  if (c.onlineTakeoutPct !== undefined && !(c.onlineTakeoutPct >= 0 && c.onlineTakeoutPct <= 100)) paramErr.push("外帶中線上點餐的比例請設 0～100%。");
  if (total === 0 && c.arrivalMode !== "burst") warnings.push("目前沒有任何訂單，模擬不會有東西跑。");

  const errors = [...layoutErr, ...staffErr, ...paramErr];
  return { errors, warnings, step: layoutErr.length ? 1 : staffErr.length ? 2 : paramErr.length ? 3 : null };
}
