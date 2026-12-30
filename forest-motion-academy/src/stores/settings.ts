import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_RULES, type ScoreRules } from '../game-engine/scoring'
import type { PerformanceMode } from '../vision/config'
import type { GameModeId, Subject } from '../types/question'

export type CameraView = 'avatar' | 'skeleton' | 'mirror'

export interface LastSetup {
  players: number
  mode: GameModeId
  grades: number[]
  subject: Subject | 'mixed'
  unit: string | null
  difficulty: 1 | 2 | 3 | null
  count: number
  twoChoice: boolean
  tfVariant: 'arms' | 'squat'
  seated: boolean
  profileIds: (string | null)[]
  bankId: string | null
}

interface Settings {
  sound: boolean
  voice: boolean
  volume: number
  rate: number
  perf: PerformanceMode
  view: CameraView
  mirror: boolean
  facing: 'user' | 'environment'
  deviceId: string | null
  rules: ScoreRules
  answerSec: number
  explanationSec: number
  diagnostics: boolean
  last: LastSetup | null
  onboarded: boolean
  set: (p: Partial<Omit<Settings, 'set'>>) => void
}

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      sound: true,
      voice: true,
      volume: 0.8,
      rate: 1,
      perf: 'standard',
      view: 'avatar',
      mirror: true,
      facing: 'user',
      deviceId: null,
      rules: DEFAULT_RULES,
      answerSec: 15,
      explanationSec: 7,
      diagnostics: false,
      last: null,
      onboarded: false,
      set: (p) => set(p),
    }),
    { name: 'fma.settings', version: 1 },
  ),
)

export const DEFAULT_SETUP: LastSetup = {
  players: 1,
  mode: 'buzzer',
  grades: [2, 2],
  subject: 'mixed',
  unit: null,
  difficulty: null,
  count: 10,
  twoChoice: false,
  tfVariant: 'arms',
  seated: false,
  profileIds: [null, null],
  bankId: null,
}
