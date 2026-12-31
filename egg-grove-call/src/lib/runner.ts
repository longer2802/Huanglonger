// 看板的播報佇列執行器（不依賴畫面，測試可直接使用）
import type { Db } from '../backend/types'
import { leaseAlive, nextToPlay, sortEvents } from './queue'
import type { Service } from './service'
import { businessDate } from './time'
import type { CallEvent, CounterState, PrimaryLease } from './types'

export interface RunnerOptions {
  db: Db
  svc: Service
  deviceId: string
  uid: string
  /** 播報一筆（含提示音、語音、重複次數）；回傳是否成功 */
  announce: (ev: CallEvent) => Promise<{ ok: boolean; reason?: string | null }>
  /** 目前能不能發出聲音（音訊是否已解鎖） */
  canPlay: () => { ok: boolean; reason?: string }
  staleMs: () => number
  /** 是否願意成為主要播報裝置 */
  wantPrimary: () => boolean
  onChange?: (s: RunnerState) => void
  heartbeatMs?: number
}

export interface RunnerState {
  events: CallEvent[]
  counter: CounterState | null
  primary: PrimaryLease | null
  isPrimary: boolean
  playing: CallEvent | null
  date: string
}

export class QueueRunner {
  private events: CallEvent[] = []
  private counter: CounterState | null = null
  private primary: PrimaryLease | null = null
  private date = ''
  private offEvents: (() => void) | null = null
  private offs: (() => void)[] = []
  private timer: ReturnType<typeof setInterval> | null = null
  private hb: ReturnType<typeof setInterval> | null = null
  private working = false
  private again = false
  private playing: CallEvent | null = null
  private stopped = false
  private o: RunnerOptions
  constructor(o: RunnerOptions) { this.o = o }

  state(): RunnerState {
    const isPrimary = this.primary?.deviceId === this.o.deviceId && leaseAlive(this.primary, this.o.db.now())
    return { events: this.events, counter: this.counter, primary: this.primary, isPrimary, playing: this.playing, date: this.date }
  }
  private emit() { this.o.onChange?.(this.state()) }

  start() {
    const p = this.o.svc.paths
    this.offs.push(this.o.db.on<CounterState>(p.counter, (c) => { this.counter = c; this.kick() }))
    this.offs.push(this.o.db.on<PrimaryLease>(p.primary, (l) => { this.primary = l; this.emit(); this.kick() }))
    this.watchDate()
    this.timer = setInterval(() => { this.watchDate(); this.kick() }, 1000)
    this.hb = setInterval(() => void this.heartbeat(), this.o.heartbeatMs ?? 5000)
    void this.heartbeat()
  }

  stop() {
    this.stopped = true
    this.offs.forEach((f) => f())
    this.offEvents?.()
    if (this.timer) clearInterval(this.timer)
    if (this.hb) clearInterval(this.hb)
  }

  private watchDate() {
    const d = businessDate(this.o.db.now())
    if (d === this.date) return
    this.date = d
    this.offEvents?.()
    this.events = []
    this.offEvents = this.o.db.on<Record<string, CallEvent>>(this.o.svc.paths.events(d), (v) => { this.events = sortEvents(v); this.emit(); this.kick() }, { limitToLast: 300 })
  }

  async heartbeat() {
    if (this.stopped || !this.o.wantPrimary()) return
    const now = this.o.db.now()
    const mine = this.primary?.deviceId === this.o.deviceId
    if (mine || !leaseAlive(this.primary, now)) {
      try { await this.o.svc.claimPrimary(this.o.deviceId, this.o.uid) } catch { /* 權限不足或離線 */ }
    }
  }

  /** 事件變動時重新檢查；同一時間只處理一筆，避免語音重疊 */
  kick() {
    if (this.working) { this.again = true; return }
    this.working = true
    void this.tick().finally(() => {
      this.working = false
      if (this.again && !this.stopped) { this.again = false; this.kick() }
    })
  }

  private async tick() {
    const st = this.state()
    if (!st.isPrimary || this.stopped) return
    const now = this.o.db.now()
    const c = this.counter
    const r = nextToPlay(this.events, now, this.o.staleMs(), c?.resumedAt, !!c?.paused, this.o.deviceId)
    const svc = this.o.svc
    // 重新整理前播到一半的那筆：放回佇列（若已過期，下一輪會被標成過期，不會突然補播）
    for (const e of r.stuck) {
      await this.o.db.transaction<CallEvent>(svc.paths.event(this.date, e.eventId), (cur) =>
        cur && cur.status === 'playing' ? { ...cur, status: 'pending', retryCount: (cur.retryCount ?? 0) + 1 } : undefined)
    }
    if (r.stuck.length) { this.again = true; return }
    for (const e of r.expire) await svc.expire(this.date, e.eventId)
    for (const e of this.events) if (e.status === 'pending' && !e.receivedAt) void svc.markReceived(this.date, e.eventId).catch(() => {})
    const ev = r.play
    if (!ev) return
    if (!(await svc.startPlaying(this.date, ev.eventId, this.o.deviceId))) return
    this.playing = ev
    this.emit()
    const can = this.o.canPlay()
    let res: { ok: boolean; reason?: string | null }
    if (!can.ok) res = { ok: false, reason: can.reason ?? 'audio-locked' }
    else {
      try { res = await this.o.announce(ev) } catch (e) { res = { ok: false, reason: String((e as Error)?.message ?? e).slice(0, 80) } }
    }
    await svc.finish(this.date, ev.eventId, res.ok, res.reason ?? null, ev.retryCount ?? 0)
    this.playing = null
    this.emit()
    this.again = true
  }
}
