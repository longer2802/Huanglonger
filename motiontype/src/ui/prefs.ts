import { create } from 'zustand'
import { getPref, setPref } from '../store/storage'

/** 模板收藏、最近使用（存在本機） */
export const usePrefs = create<{ favs: string[]; recent: string[]; loaded: boolean; load(): void; toggleFav(id: string): void; used(id: string): void }>((set, get) => ({
  favs: [],
  recent: [],
  loaded: false,
  load() {
    if (get().loaded) return
    set({ loaded: true })
    void Promise.all([getPref<string[]>('favs'), getPref<string[]>('recent')]).then(([f, r]) => set({ favs: f ?? [], recent: r ?? [] }))
  },
  toggleFav(id) {
    const favs = get().favs.includes(id) ? get().favs.filter((x) => x !== id) : [id, ...get().favs]
    set({ favs })
    void setPref('favs', favs)
  },
  used(id) {
    const recent = [id, ...get().recent.filter((x) => x !== id)].slice(0, 12)
    set({ recent })
    void setPref('recent', recent)
  },
}))
