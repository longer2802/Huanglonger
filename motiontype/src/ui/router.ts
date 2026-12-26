import { useSyncExternalStore } from 'react'

export type Route = { name: 'home' } | { name: 'editor'; id: string } | { name: 'works' } | { name: 'present'; id: string }

function parse(): Route {
  const h = location.hash.replace(/^#\/?/, '')
  const [a, b] = h.split('/')
  if (a === 'editor' && b) return { name: 'editor', id: b }
  if (a === 'present' && b) return { name: 'present', id: b }
  if (a === 'works') return { name: 'works' }
  return { name: 'home' }
}
let current = parse()
const subs = new Set<() => void>()
if (typeof window !== 'undefined')
  window.addEventListener('hashchange', () => {
    current = parse()
    subs.forEach((f) => f())
  })

export function useRoute() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => current,
  )
}

export function go(path: string) {
  location.hash = path
}
