// 本機 Demo：資料存在 localStorage，用 BroadcastChannel 在「同一個瀏覽器」的分頁之間同步。
// 這不是跨裝置同步，畫面上會明確標示。
import type { AppUser, AuthApi, Backend, Db, TxResult } from './types'

const KEY = 'egc-local-db'
type Tree = Record<string, unknown>

const split = (p: string) => p.split('/').filter(Boolean)
function read(): Tree {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Tree } catch { return {} }
}
function getAt(t: unknown, path: string): unknown {
  let cur = t
  for (const k of split(path)) {
    if (cur === null || typeof cur !== 'object') return null
    cur = (cur as Tree)[k]
  }
  return cur === undefined ? null : cur
}
function prune(v: unknown): unknown {
  if (v === null || v === undefined) return null
  if (typeof v !== 'object' || Array.isArray(v)) return v
  const o: Tree = {}
  for (const [k, x] of Object.entries(v as Tree)) {
    const y = prune(x)
    if (y !== null) o[k] = y
  }
  return Object.keys(o).length ? o : null
}
function setAt(t: Tree, path: string, v: unknown): Tree {
  const ks = split(path)
  if (!ks.length) return (prune(v) as Tree) ?? {}
  const root: Tree = structuredClone(t)
  let cur = root
  for (const k of ks.slice(0, -1)) {
    if (cur[k] === null || typeof cur[k] !== 'object') cur[k] = {}
    cur = cur[k] as Tree
  }
  cur[ks.at(-1)!] = v === undefined ? null : structuredClone(v)
  return (prune(root) as Tree) ?? {}
}

export function localBackend(): Backend {
  let tree = read()
  const ch = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('egc-local') : null
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((f) => f())
  const refresh = () => { tree = read(); notify() }
  ch?.addEventListener('message', refresh)
  window.addEventListener('storage', (e) => { if (e.key === KEY) refresh() })
  const write = (t: Tree) => {
    tree = t
    localStorage.setItem(KEY, JSON.stringify(t))
    ch?.postMessage(1)
    // 自己的 listener 非同步觸發，與 Firebase 行為一致
    queueMicrotask(notify)
  }
  const locked = async <T,>(fn: () => T): Promise<T> => {
    const locks = (navigator as Navigator & { locks?: LockManager }).locks
    if (locks) return locks.request('egc-local-db', async () => fn()) as Promise<T>
    return fn()
  }

  const db: Db = {
    kind: 'local',
    on(path, cb, opt) {
      let last = '\u0000'
      const run = () => {
        let v = getAt(tree, path)
        if (opt?.limitToLast && v && typeof v === 'object') {
          const ks = Object.keys(v as Tree).sort().slice(-opt.limitToLast)
          v = Object.fromEntries(ks.map((k) => [k, (v as Tree)[k]]))
        }
        const s = JSON.stringify(v)
        if (s !== last) { last = s; cb(v as never) }
      }
      listeners.add(run)
      queueMicrotask(run)
      return () => { listeners.delete(run) }
    },
    async get(path) { tree = read(); return getAt(tree, path) as never },
    async set(path, v) { await locked(() => write(setAt(read(), path, v))) },
    async update(root, patch) {
      await locked(() => {
        let t = read()
        for (const [p, v] of Object.entries(patch)) t = setAt(t, `${root}/${p}`, v)
        write(t)
      })
    },
    async remove(path) { await locked(() => write(setAt(read(), path, null))) },
    async transaction<T>(path: string, fn: (cur: T | null) => T | undefined): Promise<TxResult<T>> {
      return locked(() => {
        const t = read()
        const cur = getAt(t, path) as T | null
        const next = fn(cur === null ? null : structuredClone(cur))
        if (next === undefined) return { committed: false, value: cur }
        write(setAt(t, path, next))
        return { committed: true, value: next }
      })
    },
    now: () => Date.now(),
    onConnected(cb) { queueMicrotask(() => cb(true)); return () => {} },
    onDisconnectUpdate() { /* 本機沒有伺服器，不支援斷線偵測 */ },
  }

  const user: AppUser = { uid: 'local-admin', name: '本機示範管理者', anonymous: false }
  let signedIn = localStorage.getItem('egc-local-signed-out') !== '1'
  const userCbs = new Set<(u: AppUser | null) => void>()
  const auth: AuthApi = {
    onUser(cb) { userCbs.add(cb); queueMicrotask(() => cb(signedIn ? user : null)); return () => { userCbs.delete(cb) } },
    current: () => (signedIn ? user : null),
    async signInGoogle() { signedIn = true; localStorage.removeItem('egc-local-signed-out'); userCbs.forEach((f) => f(user)) },
    async signInAnon() { return auth.signInGoogle() },
    async signOut() { signedIn = false; localStorage.setItem('egc-local-signed-out', '1'); userCbs.forEach((f) => f(null)) },
  }
  return { db, auth, mode: 'local', emulator: false }
}
