import { GESTURE_CONFIG } from '../vision/config'
import { measureBody, type Body } from '../vision/body'
import type { Pose } from '../vision/landmarks'
import { PoseSmoother } from '../vision/OneEuroFilter'

/**
 * 跨影格的玩家身分追蹤。
 * MediaPipe 每一影格回傳的人體順序不固定，不能用陣列索引當玩家 ID。
 * 這裡以「上一影格的位置」為主、「站位區」為輔做配對：
 * - 持續追蹤中的玩家，以身體中心距離配對（大人小孩身高不同不影響）。
 * - 剛開始或離開後重新進入的玩家，依站位區（雙人：左＝玩家一、右＝玩家二）重新認定。
 * - 兩人交換位置時身分不會跟著交換，而是兩人都「不在站位區」→ 暫停判定，請他們回到原位。
 * - 兩人重疊時暫停判定。不使用人臉辨識，也不保存任何身體特徵。
 */
export type TrackStatus = 'tracking' | 'lost' | 'outOfZone' | 'overlap' | 'lowConfidence'

export interface Zone {
  x0: number
  x1: number
}

export interface TrackedPlayer {
  id: number
  status: TrackStatus
  body: Body | null
  pose: Pose | null
  lastSeen: number
  /** 這一影格可否用於判定 */
  reliable: boolean
}

export function zonesFor(n: number): Zone[] {
  if (n <= 1) return [{ x0: 0, x1: 1 }]
  return Array.from({ length: n }, (_, i) => ({ x0: i / n, x1: (i + 1) / n }))
}

interface Cand {
  pose: Pose
  body: Body
}

export class PlayerTracker {
  players: TrackedPlayer[]
  private prev: ({ x: number; y: number; U: number } | null)[]
  private smoothers: PoseSmoother[]
  zones: Zone[]
  /** 站位區容許超出的寬度（畫面比例） */
  zoneMargin = 0.06

  constructor(public count: number) {
    this.zones = zonesFor(count)
    this.players = Array.from({ length: count }, (_, id) => ({ id, status: 'lost' as TrackStatus, body: null, pose: null, lastSeen: -Infinity, reliable: false }))
    this.prev = Array.from({ length: count }, () => null)
    this.smoothers = Array.from({ length: count }, () => new PoseSmoother(GESTURE_CONFIG.smoothing))
  }

  private inZone(i: number, cx: number) {
    if (this.count === 1) return cx > 0.05 && cx < 0.95
    const z = this.zones[i]
    return cx >= z.x0 - this.zoneMargin && cx <= z.x1 + this.zoneMargin
  }

  update(poses: Pose[], aspect: number, t: number): TrackedPlayer[] {
    const cfg = GESTURE_CONFIG.tracking
    const cands: Cand[] = poses.map((pose) => ({ pose, body: measureBody(pose, aspect) })).filter((c) => c.body.U > 0)
    const n = this.count
    // 成本矩陣：玩家 i 配對候選 j
    const recent = (i: number) => this.prev[i] && t - this.players[i].lastSeen < cfg.lostAfterMs
    const cost = (i: number, c: Cand) => {
      const b = c.body
      const p = this.prev[i]
      if (recent(i) && p) {
        const d = Math.hypot(b.shoulderC.x - p.x, b.shoulderC.y - p.y) / Math.max(p.U, b.U)
        // 一影格之間不可能移動超過 2.5 個肩寬
        if (d > 2.5) return Infinity
        // 體型（肩寬）差異：大人和小孩交錯走過時，用來分辨誰是誰（只用比例，不保存任何影像特徵）
        return d + Math.abs(Math.log(b.U / p.U)) * 4
      }
      // 重新認定：只接受站位區內的人
      if (!this.inZone(i, b.cx)) return Infinity
      const z = this.zones[i]
      return 3 + Math.abs(b.cx - (z.x0 + z.x1) / 2) * 4
    }
    // 玩家最多 4 位、候選最多 4 位：直接列舉所有排列，找總成本最小的配對（結果與處理順序無關）
    let best: number[] = Array(n).fill(-1)
    let bestCost = Infinity
    let bestCount = -1
    const used = new Array(cands.length).fill(false)
    const assign: number[] = Array(n).fill(-1)
    const search = (i: number, acc: number, cnt: number) => {
      if (i === n) {
        if (cnt > bestCount || (cnt === bestCount && acc < bestCost)) {
          bestCount = cnt
          bestCost = acc
          best = [...assign]
        }
        return
      }
      assign[i] = -1
      search(i + 1, acc, cnt)
      for (let j = 0; j < cands.length; j++) {
        if (used[j]) continue
        const c = cost(i, cands[j])
        if (!isFinite(c)) continue
        used[j] = true
        assign[i] = j
        search(i + 1, acc + c, cnt + 1)
        used[j] = false
        assign[i] = -1
      }
    }
    search(0, 0, 0)

    for (let i = 0; i < n; i++) {
      const pl = this.players[i]
      const j = best[i]
      if (j < 0) {
        pl.body = null
        pl.pose = null
        pl.reliable = false
        pl.status = 'lost'
        if (t - pl.lastSeen >= cfg.lostAfterMs) {
          this.prev[i] = null
          this.smoothers[i].reset()
        }
        continue
      }
      const pose = this.smoothers[i].apply(cands[j].pose, t)
      const body = measureBody(pose, aspect)
      pl.pose = pose
      pl.body = body
      pl.lastSeen = t
      this.prev[i] = { x: body.shoulderC.x, y: body.shoulderC.y, U: body.U }
      pl.status = !body.valid ? 'lowConfidence' : this.inZone(i, body.cx) ? 'tracking' : 'outOfZone'
    }
    // 重疊：兩位玩家身體中心太近
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        const A = this.players[a].body
        const B = this.players[b].body
        if (!A || !B) continue
        if (Math.abs(A.shoulderC.x - B.shoulderC.x) < cfg.overlapU * Math.min(A.U, B.U)) {
          this.players[a].status = 'overlap'
          this.players[b].status = 'overlap'
        }
      }
    for (const p of this.players) p.reliable = p.status === 'tracking'
    return this.players
  }
}
