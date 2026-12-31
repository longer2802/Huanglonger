import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import type { Db } from '../../src/backend/types'

export async function env(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: 'demo-egg-grove',
    database: { host: '127.0.0.1', port: 9000, rules: readFileSync('database.rules.json', 'utf8') },
  })
}

type Compat = ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['database']>

/** 把測試用的 compat 資料庫包成 App 用的 Db 介面（同一份叫號程式碼直接跑在模擬器上） */
export function asDb(d: Compat): Db {
  return {
    kind: 'firebase',
    on(path, cb, opt) {
      const r = opt?.limitToLast ? d.ref(path).limitToLast(opt.limitToLast) : d.ref(path)
      const f = (s: { val(): unknown }) => cb(s.val() as never)
      r.on('value', f, () => cb(null))
      return () => r.off('value', f)
    },
    async get(path) { return (await d.ref(path).once('value')).val() },
    async set(path, v) { await d.ref(path).set(v) },
    async update(root, patch) { await d.ref(root).update(patch) },
    async remove(path) { await d.ref(path).remove() },
    async transaction(path, fn) {
      const r0 = d.ref(path)
      let f: (() => void) | null = null
      await new Promise<void>((ok) => { f = () => ok(); r0.on('value', f, () => ok()) })
      try {
        const r = await r0.transaction((cur: unknown) => fn(cur as never), undefined, false)
        return { committed: r.committed, value: r.snapshot.val() }
      } finally { r0.off('value', f!) }
    },
    now: () => Date.now(),
    onConnected(cb) { const r = d.ref('.info/connected'); const f = (s: { val(): unknown }) => cb(s.val() === true); r.on('value', f); return () => r.off('value', f) },
    onDisconnectUpdate(path, v) { void d.ref(path).onDisconnect().update(v) },
  }
}

export const google: Record<string, unknown> = { firebase: { sign_in_provider: 'google.com' } }
export const anon: Record<string, unknown> = { firebase: { sign_in_provider: 'anonymous' } }

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
export async function until(fn: () => boolean, ms = 15000) {
  const t = Date.now()
  while (!fn()) { if (Date.now() - t > ms) throw new Error('timeout'); await sleep(50) }
}
