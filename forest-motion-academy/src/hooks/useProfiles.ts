import { useEffect, useState } from 'react'
import type { Profile } from '../storage/db'
import { listProfiles } from '../services/learningService'

export function useProfiles() {
  const [profiles, setProfiles] = useState<Profile[] | null>(null)
  const [current, setCurrent] = useState<string | null>(() => localStorage.getItem('fma.currentProfile'))
  const reload = () => void listProfiles().then(setProfiles)
  useEffect(reload, [])
  useEffect(() => {
    if (profiles && profiles.length && (!current || !profiles.some((p) => p.id === current))) setCurrent(profiles[0].id)
  }, [profiles, current])
  const choose = (id: string) => {
    localStorage.setItem('fma.currentProfile', id)
    setCurrent(id)
  }
  return { profiles, current, choose, reload }
}
