// 各頁面、各寬度截圖（本機預覽模式＋匿名虛構資料），用來比對改版前後
// 用法：BASE=http://localhost:3400 OUT=資料夾 node e2e/shots.cjs
// 可加 EMU=http://localhost:3410 另外截 Firebase 模式的登入頁（不需登入）
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3400'
const OUT = process.env.OUT || 'shots'
const EMU = process.env.EMU || ''
const fs = require('fs')
fs.mkdirSync(OUT, { recursive: true })

const day = (d) => new Date(Date.now() + d * 86400000 + 8 * 3600000).toISOString().slice(0, 10)
const ago = (min) => Date.now() - min * 60000
const ME = { uid: 'u1', name: '大哥' }
const S2 = { uid: 'u2', name: '二姊' }
const FID = 'f_demo'

/** 全部是虛構的測試資料 */
function seed() {
  const st = (who, min) => ({ updatedBy: who, updatedAt: ago(min) })
  const fam = {
    id: FID,
    name: process.env.MALE ? '阿公的照護空間' : '阿嬤的照護空間',
    inviteCode: 'ABC234',
    memberUids: ['u1', 'u2'],
    members: { u1: { name: '大哥' }, u2: { name: '二姊' } },
    guests: [{ id: 'g_1', name: '小弟' }],
    profile: { name: process.env.MALE ? '林大明' : '王美玉', title: process.env.MALE ? '阿公' : '阿嬤', birthYear: 1944, bloodType: 'O', chronic: '高血壓、第二型糖尿病', allergies: '盤尼西林', hospital: '示範醫院', doctor: '心臟內科 林醫師', notes: '最近血壓偏高，早上要量。\n上週在浴室滑倒，腰還在痛。' },
    ...st(S2, 45),
  }
  const cols = {
    visits: {
      v1: { id: 'v1', date: day(-12), hospital: '示範醫院', dept: '心臟內科', doctor: '林醫師', diagnosis: '高血壓控制不佳', orders: '血壓藥加量，少吃鹹', nextDate: day(5), companion: '二姊', ...st(S2, 60 * 30) },
    },
    meds: {
      m1: { id: 'm1', name: '降壓藥 A', purpose: '降血壓', dose: '1 顆', times: ['morning', 'evening'], notes: '飯後吃', stopped: false, ...st(S2, 90) },
      m2: { id: 'm2', name: '降糖藥 B', purpose: '控制血糖', dose: '半顆', times: ['morning'], notes: '', stopped: false, ...st(ME, 60 * 50) },
    },
    expenses: {
      x1: { id: 'x1', date: day(-3), item: '看護費', category: '看護', amount: 6000, payer: 'u2', split: ['u1', 'u2', 'g_1'], settled: {}, ...st(S2, 60 * 70) },
    },
    contacts: {
      c1: { id: 'c1', name: '示範醫院急診', role: '醫院急診', phone: '02-0000-1234', note: '', ...st(ME, 60 * 100) },
    },
    backups: {
      b1: { id: 'b1', kind: 'support', title: '小弟', detail: '平日下午可以請假接送', phone: '', ...st(ME, 60 * 120) },
      b2: { id: 'b2', kind: 'place', title: '健保卡', detail: '客廳電視櫃左邊抽屜', phone: '', ...st(ME, 60 * 120) },
    },
    events: {
      e1: { id: 'e1', date: day(1), time: '08:30', kind: 'help', title: '送阿嬤去復健', place: '阿嬤家 → 示範醫院', note: '', assignee: 'u1', helpType: '接送', ...st(S2, 20) },
      e2: { id: 'e2', date: day(3), time: '', kind: 'help', title: '', place: '', note: '晚上換班', assignee: '', helpType: '交接班', ...st(S2, 10) },
      e3: { id: 'e3', date: day(0), time: '15:00', kind: 'family', title: '小弟回家探望', place: '', note: '', assignee: 'g_1', helpType: '', ...st(ME, 60 * 5) },
    },
  }
  return { db: { families: { [FID]: fam }, cols: { [FID]: cols } } }
}

const WIDTHS = [320, 375, 390, 430, 768, 1024, 1440]

;(async () => {
  const browser = await chromium.launch()
  const errors = []
  const snap = async (page, name) => {
    await page.waitForTimeout(350)
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
  }
  const ctxFor = async (w, seeded) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, deviceScaleFactor: 1 })
    if (seeded) {
      const { db } = seed()
      await ctx.addInitScript(
        ([db, me, fid]) => {
          if (!localStorage.getItem('eldercare:local:v1')) {
            localStorage.setItem('eldercare:local:v1', JSON.stringify(db))
            localStorage.setItem('eldercare:local:user', JSON.stringify(me))
            localStorage.setItem('eldercare:last-family', fid)
          }
        },
        [db, ME, FID],
      )
    }
    return ctx
  }

  // 歡迎頁（本機預覽模式）
  for (const w of [390, 1440]) {
    const ctx = await ctxFor(w, false)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(BASE)
    await page.waitForTimeout(800)
    await snap(page, `welcome-local-${w}`)
    await ctx.close()
  }
  // 歡迎頁（Firebase 模式）
  if (EMU) {
    for (const w of [320, 390, 768, 1440]) {
      const ctx = await ctxFor(w, false)
      const page = await ctx.newPage()
      await page.goto(EMU)
      await page.waitForTimeout(1200)
      await snap(page, `welcome-${w}`)
      await ctx.close()
    }
  }

  // 登入後各頁
  for (const w of WIDTHS) {
    const ctx = await ctxFor(w, true)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(BASE)
    await page.waitForTimeout(1200)
    await snap(page, `home-${w}`)
    if (w === 390) {
      await page.addStyleTag({ content: 'nav[aria-label="主要功能"]{display:none!important}' })
      await page.getByLabel('長輩資訊').screenshot({ path: `${OUT}/card-${w}.png` })
      await page.reload()
      await page.waitForTimeout(1000)
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 0) errors.push(`${w}px 首頁橫向溢出 ${overflow}px`)
    if (w === 390 || w === 1440) {
      const nav = page.getByRole('navigation', { name: '主要功能' })
      const names = await nav.getByRole('button').allInnerTexts()
      for (const n of names) {
        const label = n.replace(/\d+/g, '').trim()
        if (!label || label === '總覽' || label === '首頁') continue
        await nav.getByRole('button', { name: label, exact: true }).click()
        await page.waitForTimeout(500)
        const open = await page.getByRole('dialog').count()
        await snap(page, `tab-${label}-${w}`)
        if (open) await page.keyboard.press('Escape')
      }
    }
    await ctx.close()
  }
  console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no page errors')
  await browser.close()
})()
