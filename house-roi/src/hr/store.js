// 本機儲存（localStorage）。不上傳任何資料；可匯出 / 匯入 JSON 備份。
import { useSyncExternalStore } from "react";
import { blankProperty, DEFAULT_WEIGHTS, CALC_VERSION } from "./finance.js";

const KEY = "house-roi:v1";
export const STATUSES = ["觀察中", "已看房", "評估中", "議價中", "已購入", "裝修中", "出租中", "空租中", "待出售", "已出售"];
const empty = () => ({ properties: [], markets: [], settings: { theme: "light", pro: false, weights: { ...DEFAULT_WEIGHTS }, compare: [] }, currentId: null });

let state = empty();
let loaded = false;
const subs = new Set();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw); state = { ...empty(), ...s, settings: { ...empty().settings, ...(s.settings || {}) } }; }
  } catch { /* 損毀或無法讀取時使用空白資料 */ }
}
function save() {
  try { window.localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
function set(next) { state = next; const okSave = save(); subs.forEach((f) => f()); return okSave; }

export function useStore() {
  load();
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}
export const getState = () => { load(); return state; };

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const now = () => new Date().toISOString();

export function createProperty(data) {
  const p = { ...blankProperty(), ...(data || {}), id: uid(), createdAt: now(), updatedAt: now(), versions: [], actual: {} };
  set({ ...getState(), properties: [p, ...state.properties], currentId: p.id });
  return p.id;
}
export function updateProperty(id, patch) {
  set({ ...getState(), properties: state.properties.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now() } : p)) });
}
// 按「儲存」確認：清除草稿標記並記錄儲存時間
export function saveProperty(id) {
  const t = now();
  set({ ...getState(), properties: state.properties.map((p) => (p.id === id ? { ...p, draft: false, savedAt: t, updatedAt: t } : p)) });
}
export function deleteProperty(id) {
  const s = getState();
  set({ ...s, properties: s.properties.filter((p) => p.id !== id), currentId: s.currentId === id ? null : s.currentId, settings: { ...s.settings, compare: s.settings.compare.filter((x) => x !== id) } });
}
export function duplicateProperty(id) {
  const p = getState().properties.find((x) => x.id === id);
  if (!p) return null;
  const { id: _i, versions: _v, draft: _d, savedAt: _s, ...rest } = p;
  return createProperty({ ...rest, name: (p.name || "未命名物件") + "（複製）" });
}
export function setCurrent(id) { set({ ...getState(), currentId: id }); }
export function saveVersion(id, note) {
  const p = getState().properties.find((x) => x.id === id);
  if (!p) return;
  const { versions = [], actual: _a, id: _i, ...inputs } = p;
  updateProperty(id, { versions: [{ at: now(), note: note || "", calcVersion: CALC_VERSION, inputs }, ...versions].slice(0, 20) });
}
export function restoreVersion(id, idx) {
  const p = getState().properties.find((x) => x.id === id);
  const v = p?.versions?.[idx];
  if (!v) return;
  updateProperty(id, { ...v.inputs, versions: p.versions, actual: p.actual });
}
export function setSettings(patch) { set({ ...getState(), settings: { ...state.settings, ...patch } }); }
export function toggleCompare(id) {
  const c = getState().settings.compare;
  const next = c.includes(id) ? c.filter((x) => x !== id) : c.length >= 5 ? c : [...c, id];
  setSettings({ compare: next });
  return next.includes(id);
}
export function saveMarket(m) {
  const s = getState();
  const rec = { ...m, id: m.id || uid(), savedAt: now() };
  set({ ...s, markets: [rec, ...s.markets.filter((x) => x.id !== rec.id)].slice(0, 300) });
  return rec.id;
}
export function deleteMarket(id) { set({ ...getState(), markets: state.markets.filter((x) => x.id !== id) }); }

export function exportBackup() {
  return JSON.stringify({ app: "house-roi", version: 1, calcVersion: CALC_VERSION, exportedAt: now(), data: getState() }, null, 2);
}
export function importBackup(text) {
  let j;
  try { j = JSON.parse(text); } catch { return { ok: false, reason: "不是有效的 JSON 檔案" }; }
  if (!j || j.app !== "house-roi" || !j.data || !Array.isArray(j.data.properties)) return { ok: false, reason: "不是房產投資雷達的備份檔" };
  const s = getState();
  const ids = new Set(s.properties.map((p) => p.id));
  const add = j.data.properties.filter((p) => p && p.id && !ids.has(p.id));
  const mids = new Set(s.markets.map((m) => m.id));
  const madd = (j.data.markets || []).filter((m) => m && m.id && !mids.has(m.id));
  set({ ...s, properties: [...add, ...s.properties], markets: [...madd, ...s.markets] });
  return { ok: true, added: add.length, skipped: j.data.properties.length - add.length, markets: madd.length };
}
export function wipeAll() { set(empty()); }
