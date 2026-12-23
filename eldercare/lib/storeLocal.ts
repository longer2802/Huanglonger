// 本機預覽模式：沒有 Firebase 金鑰時使用，資料只存在這個瀏覽器（localStorage）
import { newInviteCode, normalizeCode } from './invite'
import type { AppUser, NewDoc, Store } from './store'
import { stampOf } from './store'
import type { ColName, ColTypes, Family } from './types'

const KEY = 'eldercare:local:v1'
const USER_KEY = 'eldercare:local:user'

interface DB {
  families: Record<string, Family>
  cols: Record<string, Record<string, Record<string, unknown>>> // fid → col → id → doc
}

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export function createLocalStore(): Store {
  const listeners = new Set<() => void>()
  const read = (): DB => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || '')
      if (v && v.families && v.cols) return v
    } catch {}
    return { families: {}, cols: {} }
  }
  const write = (db: DB) => {
    localStorage.setItem(KEY, JSON.stringify(db))
    queueMicrotask(() => listeners.forEach((l) => l()))
  }
  const sub = (fn: () => void) => {
    listeners.add(fn)
    queueMicrotask(fn)
    const onStorage = (e: StorageEvent) => e.key === KEY && fn()
    window.addEventListener('storage', onStorage) // 同一支手機開兩個分頁也會同步
    return () => {
      listeners.delete(fn)
      window.removeEventListener('storage', onStorage)
    }
  }
  const authCbs = new Set<(u: AppUser | null) => void>()
  const curUser = (): AppUser | null => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null')
    } catch {
      return null
    }
  }

  return {
    mode: 'local',
    onAuth(cb) {
      authCbs.add(cb)
      queueMicrotask(() => cb(curUser()))
      return () => authCbs.delete(cb)
    },
    async signIn() {
      const u: AppUser = { uid: 'local-' + rid(), name: '我（預覽）' }
      localStorage.setItem(USER_KEY, JSON.stringify(u))
      authCbs.forEach((cb) => cb(u))
    },
    async signOut() {
      localStorage.removeItem(USER_KEY)
      authCbs.forEach((cb) => cb(null))
    },
    watchMyFamilies(uid, cb) {
      return sub(() => cb(Object.values(read().families).filter((f) => f.memberUids.includes(uid))))
    },
    async createFamily(user, name, profile) {
      const db = read()
      const id = 'f_' + rid()
      db.families[id] = {
        id,
        name,
        inviteCode: newInviteCode(),
        memberUids: [user.uid],
        members: { [user.uid]: { name: user.name, photo: user.photo } },
        guests: [],
        profile,
        updatedBy: stampOf(user),
        updatedAt: Date.now(),
      }
      db.cols[id] = {}
      write(db)
      return id
    },
    async joinFamily(user, code) {
      const db = read()
      const f = Object.values(db.families).find((x) => x.inviteCode === normalizeCode(code))
      if (!f) throw new Error('找不到這個邀請碼，請確認 6 碼是否正確')
      if (!f.memberUids.includes(user.uid)) {
        f.memberUids.push(user.uid)
        f.members[user.uid] = { name: user.name, photo: user.photo }
        f.updatedBy = stampOf(user)
        f.updatedAt = Date.now()
        write(db)
      }
      return f.id
    },
    watchFamily(fid, cb) {
      return sub(() => cb(read().families[fid] ?? null))
    },
    async updateFamily(fid, user, patch) {
      const db = read()
      const f = db.families[fid]
      if (!f) throw new Error('找不到這個照護空間')
      Object.assign(f, patch, { updatedBy: stampOf(user), updatedAt: Date.now() })
      write(db)
    },
    watchCol<C extends ColName>(fid: string, col: C, cb: (items: ColTypes[C][]) => void) {
      return sub(() => cb(Object.values(read().cols[fid]?.[col] ?? {}) as unknown as ColTypes[C][]))
    },
    async saveDoc<C extends ColName>(fid: string, col: C, user: AppUser, data: NewDoc<C>, id?: string) {
      const db = read()
      const docId = id ?? rid()
      db.cols[fid] ??= {}
      db.cols[fid][col] ??= {}
      db.cols[fid][col][docId] = { ...data, id: docId, updatedBy: stampOf(user), updatedAt: Date.now() }
      write(db)
      return docId
    },
    async removeDoc(fid, col, id) {
      const db = read()
      delete db.cols[fid]?.[col]?.[id]
      write(db)
    },
  }
}
