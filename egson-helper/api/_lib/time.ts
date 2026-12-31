/** 台灣時間（UTC+8，無日光節約）工具。所有「哪一天」都以台灣時間判斷。 */
const OFFSET = 8 * 3600e3;
export const localDate = (d: Date = new Date()) => new Date(d.getTime() + OFFSET).toISOString().slice(0, 10);
export const localHM = (d: Date) => new Date(d.getTime() + OFFSET).toISOString().slice(11, 16);
export const atLocal = (date: string, hm: string) => new Date(Date.parse(`${date}T${hm.length === 5 ? hm + ":00" : hm}+08:00`));
export const addDays = (date: string, n: number) => new Date(Date.parse(date + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().startsWith(s);
export const isHM = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const isMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const monthRange = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  const first = `${m}-01`;
  const next = mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, "0")}-01`;
  return { first, last: addDays(next, -1) };
};
/** 兩點距離（公尺） */
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371000, r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
