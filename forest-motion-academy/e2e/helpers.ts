import type { Page } from '@playwright/test'
import { makePose, type PoseSpec } from '../tests/unit/poseFactory'

/** 測試專用：持續注入人工骨架（每 33ms 一幀）。不是攝影機辨識。 */
export async function setPoses(page: Page, specs: PoseSpec[]) {
  const poses = specs.map((s) => makePose(s))
  await page.evaluate((p) => {
    const w = window as unknown as { __cur: unknown; __iv?: number; __fmaVision: { inject: (p: unknown) => void } }
    w.__cur = p
    if (!w.__iv) w.__iv = window.setInterval(() => w.__fmaVision.inject(w.__cur), 33)
  }, poses)
}

export async function stopPoses(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __iv?: number }
    if (w.__iv) clearInterval(w.__iv)
    w.__iv = undefined
  })
}

export async function seed(page: Page, last: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  await page.addInitScript(
    ([l, e]) => {
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', '1')
      localStorage.setItem(
        'fma.settings',
        JSON.stringify({ state: { last: { players: 1, mode: 'choice', grades: [2, 2], subject: 'math', unit: null, difficulty: null, count: 5, twoChoice: false, tfVariant: 'arms', seated: false, profileIds: [null, null], bankId: null, ...l }, explanationSec: 5, answerSec: 10, voice: false, ...e }, version: 1 }),
      )
    },
    [last, extra] as const,
  )
}
