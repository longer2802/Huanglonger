/**
 * 碰撞偵測：依每位人員的走路紀錄算出任何時刻的位置，
 * 只要有人在走動，就每 0.25 秒檢查一次兩兩距離。
 * - 兩人中心距離 <（肩寬＋身體厚度）÷ 2：碰撞（就算側身也會撞到）
 * - < 肩寬 + 10 公分：擦身（正面走會碰到，需要側身或喊一聲讓路）
 * 同一對人員連續的接近合併成一次事件。
 */
import { pointAlong } from "./path";
import type { BodySpec, Collision, Pt, StaffMove } from "./types";

const STEP = 0.25;

/** 某位人員在時間 t 的位置與是否在走動。moves 需依開始時間排序。 */
export function positionAt(moves: StaffMove[], home: Pt, t: number): { p: Pt; moving: StaffMove | null } {
  let lo = 0;
  let hi = moves.length - 1;
  let k = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (moves[m].start <= t) {
      k = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  if (k < 0) return { p: home, moving: null };
  const mv = moves[k];
  if (t < mv.end) return { p: pointAlong(mv.path, (t - mv.start) / (mv.end - mv.start)), moving: mv };
  return { p: mv.path[mv.path.length - 1], moving: null };
}

export function detectCollisions(staffIds: string[], homes: Record<string, Pt>, moves: StaffMove[], body: BodySpec, endSec: number): Collision[] {
  const hit = (body.shoulderCm + body.depthCm) / 2;
  const near = body.shoulderCm + 10;
  const byStaff = new Map(staffIds.map((id) => [id, [] as StaffMove[]]));
  for (const m of moves) byStaff.get(m.staffId)?.push(m);
  for (const list of byStaff.values()) list.sort((a, b) => a.start - b.start);
  // 有人在走動的時間區段（合併）
  const spans = moves
    .filter((m) => m.start < endSec)
    .map((m) => [m.start, Math.min(m.end, endSec)] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
    else merged.push([...s]);
  }
  const open = new Map<string, Collision & { last: number }>();
  const out: Collision[] = [];
  const close = (key: string) => {
    const c = open.get(key);
    if (!c) return;
    open.delete(key);
    const { last: _last, ...rest } = c;
    void _last;
    out.push(rest);
  };
  for (const [a, b] of merged) {
    for (let t = a; t <= b; t += STEP) {
      const pos = staffIds.map((id) => positionAt(byStaff.get(id)!, homes[id], t));
      for (let i = 0; i < staffIds.length; i++) {
        for (let j = i + 1; j < staffIds.length; j++) {
          if (!pos[i].moving && !pos[j].moving) continue;
          const d = Math.hypot(pos[i].p.x - pos[j].p.x, pos[i].p.y - pos[j].p.y);
          const key = `${staffIds[i]}|${staffIds[j]}`;
          const prev = open.get(key);
          if (d < near) {
            const kind = d < hit ? "collision" : "nearMiss";
            const at = { x: (pos[i].p.x + pos[j].p.x) / 2, y: (pos[i].p.y + pos[j].p.y) / 2 };
            if (prev && t - prev.last <= 1) {
              prev.last = t;
              prev.durationSec = t - prev.t + STEP;
              if (d < prev.minDistCm) {
                prev.minDistCm = d;
                prev.at = at;
              }
              if (kind === "collision") prev.kind = "collision";
            } else {
              if (prev) close(key);
              open.set(key, { t, durationSec: STEP, at, staffIds: [staffIds[i], staffIds[j]], minDistCm: d, kind, last: t });
            }
          } else if (prev && t - prev.last > 1) close(key);
        }
      }
    }
  }
  for (const key of [...open.keys()]) close(key);
  return out.sort((x, y) => x.t - y.t);
}
