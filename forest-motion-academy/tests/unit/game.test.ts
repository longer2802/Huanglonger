import { describe, expect, it } from 'vitest'
import { GameSession } from '../../src/game-engine/GameSession'
import { DEFAULT_RULES } from '../../src/game-engine/scoring'
import type { GameConfig, PlayerInput } from '../../src/game-engine/types'
import type { Posture } from '../../src/gestures/GestureRecognizer'
import type { GameModeId, Question } from '../../src/types/question'

const q = (id: string, correct = '56', wrong = ['48', '54', '64']): Question => ({
  id, grade: 2, semester: null, subject: 'math', unit: '乘法', difficulty: 1, questionType: 'choice4', question: '8×7＝？',
  options: [correct, ...wrong], correctAnswer: correct, explanation: '8×7=56', knowledgePoint: '九九乘法', image: null, audio: null,
  lang: 'zh', supportedGameModes: ['buzzer', 'choice'], reviewStatus: 'self-checked', source: null, origin: 'builtin',
})
const tf = (id: string, ans: '對' | '錯'): Question => ({ ...q(id), questionType: 'truefalse', question: '一星期有七天', options: ['對', '錯'], correctAnswer: ans })

function cfg(mode: GameModeId, players = 1, qs: Question[][] = [[q('a'), q('b'), q('c')]], extra: Partial<GameConfig> = {}): GameConfig {
  return {
    mode, players: Array.from({ length: players }, (_, i) => ({ name: 'P' + i, color: '#f00', grade: 2 })),
    questions: qs, rules: DEFAULT_RULES, twoChoice: false, tfVariant: 'arms', answerTimeoutMs: 8000, buzzTimeoutMs: 6000, explanationMs: 3000, manual: false, seed: 1, ...extra,
  }
}
const inp = (posture: Posture = 'neutral', extra: Partial<PlayerInput['gesture']> = {}, reliable = true): PlayerInput => ({
  reliable, present: reliable,
  gesture: { posture, lean: 'center', raised: posture === 'left' || posture === 'right' || posture === 'both', down: posture === 'neutral', squat: false, leanDeg: 0, ...extra },
  tap: null,
})

/** 驅動遊戲：每 33ms 一影格，fn 回傳每位玩家輸入，直到 until 條件或時間到 */
function drive(g: GameSession, fn: (t: number, g: GameSession) => PlayerInput[], from: number, ms: number, until?: (g: GameSession) => boolean) {
  let t = from
  for (; t < from + ms; t += 33) {
    g.tick(t, fn(t, g))
    if (until?.(g)) break
  }
  return t
}
const postureFor = (g: GameSession, correct: boolean): Posture => {
  const map: Posture[] = ['left', 'right', 'both', 'out']
  const idx = correct ? g.current!.correctIndex : (g.current!.correctIndex + 1) % g.current!.options.length
  return map[idx]
}

describe('遊戲狀態機：舉手搶答王', () => {
  it('完整流程：朗讀 → 倒數 → 搶答 → 放下 → 比動作作答 → 解析 → 下一題', () => {
    const g = new GameSession(cfg('buzzer', 2))
    const seen: string[] = []
    g.on((e) => e.type === 'state' && seen.push(e.state))
    g.start(0)
    expect(g.state).toBe('READING')
    g.readDone()
    let t = drive(g, () => [inp(), inp()], 0, 4000, (g) => g.state === 'BUZZER_OPEN')
    // 玩家二舉手搶答
    t = drive(g, () => [inp(), inp('right')], t, 2000, (g) => g.state === 'PLAYER_LOCKED')
    expect(g.lockedPlayers).toEqual([1])
    // 放下手 → 作答
    t = drive(g, () => [inp(), inp()], t, 3000, (g) => g.state === 'ANSWERING')
    t = drive(g, (_, g) => [inp(), inp(postureFor(g, true))], t, 2000, (g) => g.state === 'CHECKING')
    expect(g.scores[1].score).toBe(100)
    drive(g, () => [inp(), inp()], t, 5000, (g) => g.index === 1)
    expect(seen).toEqual(expect.arrayContaining(['COUNTDOWN', 'BUZZER_OPEN', 'PLAYER_LOCKED', 'RESET_GESTURE', 'ANSWERING', 'CHECKING', 'EXPLANATION']))
  })

  it('搶答的舉手不會直接變成作答（必須先放下）', () => {
    const g = new GameSession(cfg('buzzer', 1))
    g.start(0)
    g.readDone()
    let t = drive(g, () => [inp()], 0, 4000, (g) => g.state === 'BUZZER_OPEN')
    // 一直舉著右手：搶到後仍舉著，不應被當成選 B
    t = drive(g, () => [inp('right')], t, 6000, (g) => g.state === 'CHECKING')
    expect(g.records.length).toBe(0)
    expect(['RESET_GESTURE', 'ANSWERING']).toContain(g.state)
  })

  it('答錯後其他玩家可以補答，補答正確得 50 分', () => {
    const g = new GameSession(cfg('buzzer', 2))
    g.start(0)
    g.readDone()
    let t = drive(g, () => [inp(), inp()], 0, 4000, (g) => g.state === 'BUZZER_OPEN')
    t = drive(g, () => [inp('left'), inp()], t, 2000, (g) => g.state === 'PLAYER_LOCKED')
    t = drive(g, () => [inp(), inp()], t, 3000, (g) => g.state === 'ANSWERING')
    t = drive(g, (_, g) => [inp(postureFor(g, false)), inp()], t, 2000, (g) => g.state === 'CHECKING')
    t = drive(g, () => [inp(), inp()], t, 3000, (g) => g.state === 'ANSWERING' && g.stealing)
    expect(g.answering).toEqual([1])
    drive(g, (_, g) => [inp(), inp(postureFor(g, true))], t, 2000, (g) => g.state === 'CHECKING')
    expect(g.scores[1].score).toBe(50)
    expect(g.scores[0].score).toBe(0)
    expect(g.records.find((r) => r.player === 0)?.outcome).toBe('wrong')
  })

  it('沒有人搶答：記為未作答，不進錯題本', () => {
    const g = new GameSession(cfg('buzzer', 2))
    g.start(0)
    g.readDone()
    drive(g, () => [inp(), inp()], 0, 12000, (g) => g.state === 'EXPLANATION')
    expect(g.records.map((r) => r.outcome)).toEqual(['noAnswer', 'noAnswer'])
  })

  it('連續答對 3 題得到連擊獎勵 50 分', () => {
    const g = new GameSession(cfg('choice', 1))
    g.start(0)
    let t = 0
    for (let i = 0; i < 3; i++) {
      g.readDone()
      t = drive(g, () => [inp()], t, 2000, (g) => g.state === 'ANSWERING')
      t = drive(g, (_, g) => [inp(postureFor(g, true))], t, 2000, (g) => g.state === 'CHECKING')
      t = drive(g, () => [inp()], t, 5000, (g) => g.state === 'READING' || g.state === 'FINISHED')
    }
    expect(g.scores[0].score).toBe(350)
    expect(g.state).toBe('FINISHED')
  })
})

describe('其他模式', () => {
  it('體感是非王：雙手舉高 = 對、雙手張開 = 錯', () => {
    const g = new GameSession(cfg('truefalse', 1, [[tf('x', '錯')]]))
    g.start(0)
    g.readDone()
    let t = drive(g, () => [inp()], 0, 2000, (g) => g.state === 'ANSWERING')
    expect(g.current!.options).toEqual(['對', '錯'])
    t = drive(g, () => [inp('out')], t, 2000, (g) => g.state === 'CHECKING')
    expect(g.records[0].correct).toBe(true)
  })
  it('是非王運動模式：蹲下 = 錯', () => {
    const g = new GameSession(cfg('truefalse', 1, [[tf('x', '錯')]], { tfVariant: 'squat' }))
    g.start(0)
    g.readDone()
    const t = drive(g, () => [inp()], 0, 2000, (g) => g.state === 'ANSWERING')
    drive(g, () => [inp('neutral', { squat: true })], t, 2000, (g) => g.state === 'CHECKING')
    expect(g.records[0].correct).toBe(true)
  })
  it('左右選邊站：只有兩個選項，身體傾斜作答，雙人各自作答', () => {
    const g = new GameSession(cfg('lean', 2))
    g.start(0)
    g.readDone()
    let t = drive(g, () => [inp(), inp()], 0, 2000, (g) => g.state === 'ANSWERING')
    expect(g.current!.options.length).toBe(2)
    const side = (c: boolean) => ((c ? g.current!.correctIndex : 1 - g.current!.correctIndex) === 0 ? 'left' : 'right')
    t = drive(g, () => [inp('neutral', { lean: side(true) }), inp('neutral', { lean: side(false) })], t, 2000, (g) => g.state === 'CHECKING')
    expect(g.scores.map((s) => s.score)).toEqual([100, 0])
  })
  it('空中拍答案：手掌停留在答案上確認', () => {
    const g = new GameSession(cfg('airtap', 1))
    g.start(0)
    g.readDone()
    let t = drive(g, () => [inp()], 0, 2000, (g) => g.state === 'ANSWERING')
    t = drive(g, (_, g) => [{ ...inp(), tap: g.current!.correctIndex }], t, 1500, (g) => g.state === 'CHECKING')
    expect(g.records[0].correct).toBe(true)
  })
  it('親子合作打怪：輪流作答、答對扣魔王血量、答錯魔王反擊', () => {
    const g = new GameSession(cfg('coop', 2, [[q('p1a'), q('p1b')], [q('p2a'), q('p2b')]]))
    const turns: number[] = []
    g.start(0)
    let t = 0
    for (let i = 0; i < 4; i++) {
      turns.push(g.current!.turn!)
      g.readDone()
      t = drive(g, () => [inp(), inp()], t, 2000, (g) => g.state === 'ANSWERING')
      const correct = i !== 1
      t = drive(g, (_, g) => { const a = [inp(), inp()]; a[g.current!.turn!] = inp(postureFor(g, correct)); return a }, t, 2000, (g) => g.state === 'CHECKING')
      t = drive(g, () => [inp(), inp()], t, 5000, (g) => g.state === 'READING' || g.state === 'FINISHED')
    }
    expect(turns).toEqual([0, 1, 0, 1])
    expect(g.boss.hp).toBe(1000 - 300)
    expect(g.boss.shields).toBe(4)
  })
})

describe('暫停與感應', () => {
  it('玩家離開畫面自動暫停，回來穩定 1 秒後自動繼續，時限不流失', () => {
    const g = new GameSession(cfg('choice', 1))
    g.start(0)
    g.readDone()
    let t = drive(g, () => [inp()], 0, 2000, (g) => g.state === 'ANSWERING')
    t = drive(g, () => [inp('neutral', {}, false)], t, 3000, (g) => g.state === 'PAUSED')
    expect(g.pauseReason).toBe('playerLeft')
    t = drive(g, () => [inp('neutral', {}, false)], t, 20000)
    expect(g.state).toBe('PAUSED')
    drive(g, () => [inp()], t, 3000, (g) => g.state !== 'PAUSED')
    expect(g.state).toBe('ANSWERING')
  })
  it('雙手交叉 2 秒召喚暫停；雙手舉高繼續', () => {
    const g = new GameSession(cfg('choice', 1))
    g.start(0)
    let t = drive(g, () => [inp('cross')], 0, 3000, (g) => g.state === 'PAUSED')
    expect(g.pauseReason).toBe('gesture')
    drive(g, () => [inp('both')], t, 3000, (g) => g.state !== 'PAUSED')
    expect(g.state).toBe('READING')
  })
  it('作答期間大多追蹤不到 → 感應失敗，不算錯題', () => {
    const g = new GameSession(cfg('coop', 2, [[q('a')], [q('b')]]))
    g.start(0)
    g.readDone()
    const t = drive(g, () => [inp(), inp()], 0, 2000, (g) => g.state === 'ANSWERING')
    // 輪到玩家一，但他一直「在場但不可靠」（例如重疊）
    drive(g, () => [{ ...inp('neutral', {}, false), present: true }, inp()], t, 10000, (g) => g.state === 'CHECKING')
    expect(g.records[0].outcome).toBe('sensorFail')
  })
  it('手動模式：觸控作答與搶答', () => {
    const g = new GameSession(cfg('buzzer', 2, undefined, { manual: true }))
    g.start(0)
    g.readDone()
    const t = drive(g, () => [inp(), inp()], 0, 4000, (g) => g.state === 'BUZZER_OPEN')
    g.manualBuzz(0, t)
    drive(g, () => [inp(), inp()], t, 3000, (g) => g.state === 'ANSWERING')
    g.manualAnswer(0, g.current!.correctIndex)
    expect(g.scores[0].score).toBe(100)
  })
})

describe('選項洗牌', () => {
  it('洗牌後 correctIndex 仍指向正解，選項不重複', () => {
    const g = new GameSession(cfg('choice', 1))
    for (let i = 0; i < 200; i++) {
      const p = g.prepare(q('z' + i), null)
      expect(p.options[p.correctIndex]).toBe('56')
      expect(new Set(p.options).size).toBe(p.options.length)
    }
  })
  it('二選一模式保留正解與一個干擾選項', () => {
    const g = new GameSession(cfg('choice', 1, undefined, { twoChoice: true }))
    const p = g.prepare(q('z'), null)
    expect(p.options.length).toBe(2)
    expect(p.options).toContain('56')
  })
})
