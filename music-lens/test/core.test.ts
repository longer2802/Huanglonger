import { describe, expect, it } from 'vitest'
import { clockFromRecognition, newClock, nudge, pause, play, positionAt, seek } from '@/lib/sync'
import { decide, readConfig, release, reserve, remaining } from '@/lib/quota'
import { normalizeAudd } from '@/lib/recognition'
import { pickBest, scoreRecord, type LrcRecord } from '@/lib/match'
import { detectLang } from '@/lib/lang'
import { modelsFor } from '@/lib/models'

describe('同步引擎', () => {
  it('播放、暫停、跳轉', () => {
    let c = newClock(0, false, 0)
    c = play(c, 1000)
    expect(positionAt(c, 3500)).toBeCloseTo(2.5)
    c = pause(c, 3500)
    expect(positionAt(c, 9999)).toBeCloseTo(2.5)
    c = seek(c, 60, 10000)
    expect(positionAt(c, 20000)).toBe(60)
    c = play(c, 20000)
    expect(positionAt(c, 21000)).toBeCloseTo(61)
  })
  it('不超過歌曲長度、不小於 0', () => {
    const c = newClock(0, true, 0)
    expect(positionAt(c, 999_000, 200)).toBe(200)
    expect(positionAt(seek(c, -5, 0), 0)).toBe(0)
  })
  it('校正 +0.5 讓歌詞延後', () => {
    const c = nudge(newClock(10, false, 0), 0.5, 0)
    expect(positionAt(c, 0)).toBeCloseTo(9.5)
  })
  it('由辨識 timecode 建立時鐘並計入錄音與網路延遲', () => {
    // 錄音在 perf=1000 開始，辨識結果在 perf=11000 回來，timecode=57 秒 → 現在應在 67 秒
    const c = clockFromRecognition(57, 1000, 11000)
    expect(c.playing).toBe(true)
    expect(positionAt(c, 11000)).toBeCloseTo(67)
    expect(positionAt(c, 12000)).toBeCloseTo(68)
  })
})

describe('辨識額度管制', () => {
  const env = { ENABLE_MUSIC_RECOGNITION: 'true', AUDD_API_TOKEN: 'x', DAILY_RECOGNITION_LIMIT: '2', TOTAL_RECOGNITION_LIMIT: '3' }
  const st0 = { day: '2026-12-23', usedToday: 0, usedTotal: 0, inFlight: 0 }
  it('預設設定（.env.example）一律拒絕', () => {
    const cfg = readConfig({ ENABLE_MUSIC_RECOGNITION: 'false', AUDD_API_TOKEN: '', DAILY_RECOGNITION_LIMIT: '0', TOTAL_RECOGNITION_LIMIT: '0' })
    expect(decide(cfg, st0, '2026-12-23')).toMatchObject({ ok: false, code: 'disabled' })
    expect(decide(readConfig({}), st0, '2026-12-23')).toMatchObject({ ok: false, code: 'disabled' })
  })
  it('沒有金鑰就拒絕', () => {
    expect(decide(readConfig({ ...env, AUDD_API_TOKEN: ' ' }), st0, '2026-12-23')).toMatchObject({ ok: false, code: 'no_token' })
  })
  it('上限為 0 時拒絕', () => {
    expect(decide(readConfig({ ...env, TOTAL_RECOGNITION_LIMIT: '0' }), st0, '2026-12-23')).toMatchObject({ ok: false, code: 'total' })
    expect(decide(readConfig({ ...env, DAILY_RECOGNITION_LIMIT: '0' }), st0, '2026-12-23')).toMatchObject({ ok: false, code: 'daily' })
  })
  it('每日上限、總上限、隔日重置、失敗退回', () => {
    const cfg = readConfig(env)
    const d = '2026-12-23'
    let s = reserve(st0, d)
    s = release(s, false)
    s = reserve(s, d)
    s = release(s, false)
    expect(decide(cfg, s, d)).toMatchObject({ ok: false, code: 'daily' })
    expect(remaining(cfg, s, d)).toEqual({ today: 0, total: 1 })
    expect(decide(cfg, s, '2026-12-24')).toEqual({ ok: true })
    s = release(reserve(s, '2026-12-24'), true)
    expect(s.usedTotal).toBe(2)
    s = release(reserve(s, '2026-12-24'), false)
    expect(decide(cfg, s, '2026-12-25')).toMatchObject({ ok: false, code: 'total' })
  })
  it('同時處理中的請求太多時拒絕', () => {
    const cfg = readConfig({ ...env, DAILY_RECOGNITION_LIMIT: '9', TOTAL_RECOGNITION_LIMIT: '9' })
    const s = reserve(reserve(st0, '2026-12-23'), '2026-12-23')
    expect(decide(cfg, s, '2026-12-23')).toMatchObject({ ok: false, code: 'busy' })
  })
})

describe('AudD 回應轉換', () => {
  it('轉換成功結果（欄位格式依官方文件範例）', () => {
    const r = normalizeAudd({ status: 'success', result: { artist: 'A', title: 'T', album: 'Al', timecode: '02:32', song_link: 'https://lis.tn/x', apple_music: { durationInMillis: 170799 } } }, new Date('2026-12-23T00:00:00Z'))
    expect(r).toMatchObject({ title: 'T', artist: 'A', album: 'Al', timecodeSec: 152, durationSec: 171, source: 'AudD' })
  })
  it('沒有辨識到回傳 null，錯誤會丟出', () => {
    expect(normalizeAudd({ status: 'success', result: null })).toBeNull()
    expect(() => normalizeAudd({ status: 'error', error: { error_message: 'bad token' } })).toThrow(/bad token/)
  })
})

describe('歌詞版本比對', () => {
  const recs: LrcRecord[] = [
    { id: 1, trackName: 'Song (Live)', artistName: 'Band', duration: 250, syncedLyrics: '[00:01.00]x' },
    { id: 2, trackName: 'Song', artistName: 'Band', duration: 201, syncedLyrics: '[00:01.00]x' },
    { id: 3, trackName: 'Other', artistName: 'Someone', duration: 200 },
  ]
  it('依歌名、歌手、長度挑最接近的版本', () => {
    expect(pickBest(recs, { title: 'Song', artist: 'Band', duration: 200 })?.id).toBe(2)
  })
  it('分數太低回傳 null', () => {
    expect(pickBest(recs, { title: 'Totally different', artist: 'Nobody' })).toBeNull()
    expect(scoreRecord(recs[1], { title: 'Song' })).toBeGreaterThan(scoreRecord(recs[2], { title: 'Song' }))
  })
})

describe('語言判斷與模型選擇', () => {
  it('判斷英日韓中', () => {
    expect(detectLang(['I love you', 'all night long'])).toBe('en')
    expect(detectLang(['君の名前を呼んでいる'])).toBe('ja')
    expect(detectLang(['사랑해요 오늘 밤'])).toBe('ko')
    expect(detectLang(['我們一起走過的路'])).toBe('zh')
    expect(detectLang(['Mañana será otro día, corazón'])).toBe('other')
  })
  it('日韓文需要兩段模型', () => {
    expect(modelsFor('en')).toEqual(['Xenova/opus-mt-en-zh'])
    expect(modelsFor('ja')).toHaveLength(2)
    expect(modelsFor('zh')).toEqual([])
  })
})
