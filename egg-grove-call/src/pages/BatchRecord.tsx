// 一次錄完一串號碼（例如「一號、二號…一百號」），依停頓自動切成每個號碼一段
import { useEffect, useRef, useState } from 'react'
import { Combine, Mic, Play, Save, Scissors, Square, Trash2, Upload } from 'lucide-react'
import { toast } from '../components/toastBus'
import { Confirm } from '../components/ui'
import { clearClipCache, decodeClip, playSequence, unlockAudio } from '../audio/engine'
import { encodeWav, normalize, splitBySilence, trimSilence, type Segment } from '../audio/pcm'
import { savePack, type VoicePack } from '../audio/packs'
import { OUT_RATE, Recorder, recordSupport, toMono } from '../audio/recorder'
import { pad3, showNo, toChinese } from '../lib/numerals'

interface Cut { audio: Float32Array; segs: Segment[] }

export function BatchRecord({ p, gain, onChanged }: { p: VoicePack; gain: number; onChanged: () => void }) {
  const sup = recordSupport()
  const [from, setFrom] = useState('1')
  const [to, setTo] = useState('100')
  const [rec, setRec] = useState<Recorder | null>(null)
  const [sec, setSec] = useState(0)
  const [busy, setBusy] = useState(false)
  const [cut, setCut] = useState<Cut | null>(null)
  const [ask, setAsk] = useState(false)
  const t0 = useRef(0)
  const a = Math.max(1, Math.min(999, Number(from) || 1))
  const b = Math.max(a, Math.min(999, Number(to) || a))
  const expected = b - a + 1

  useEffect(() => {
    if (!rec) return
    const id = setInterval(() => setSec(Math.floor((Date.now() - t0.current) / 1000)), 500)
    return () => clearInterval(id)
  }, [rec])

  const analyse = async (input: Blob | ArrayBuffer) => {
    setBusy(true)
    try {
      const audio = await toMono(input)
      const segs = splitBySilence(audio, OUT_RATE, expected)
      if (!segs.length) throw new Error('聽不到聲音，請靠近麥克風再錄一次')
      setCut({ audio, segs })
      if (segs.length !== expected) toast.err(`切出 ${segs.length} 段，預期 ${expected} 段，請在下方檢查並調整`)
      else toast.ok(`已切成 ${segs.length} 段，請試聽確認`)
    } catch (e) { toast.err((e as Error).message) } finally { setBusy(false) }
  }
  const start = async () => {
    await unlockAudio()
    const r = new Recorder()
    try { await r.start(); t0.current = Date.now(); setSec(0); setCut(null); setRec(r) } catch (e) { toast.err(`無法錄音：${(e as Error).message}`) }
  }
  const stop = async () => {
    if (!rec) return
    const r = rec
    setRec(null)
    try { await analyse(await r.stop()) } catch (e) { toast.err((e as Error).message) }
  }
  const clip = (s: Segment) => cut!.audio.subarray(s.start, s.end)
  const wavOf = (s: Segment) => encodeWav(normalize(trimSilence(clip(s), OUT_RATE), 0.89, gain), OUT_RATE)
  const play = async (i: number) => {
    await unlockAudio()
    const w = wavOf(cut!.segs[i])
    try { await playSequence([await decodeClip(`batch:${i}:${w.byteLength}:${Math.random()}`, w)]) } catch { toast.err('無法播放') }
  }
  const edit = (f: (s: Segment[]) => Segment[]) => setCut((c) => (c ? { ...c, segs: f([...c.segs]) } : c))
  const mergeNext = (i: number) => edit((s) => { s.splice(i, 2, { start: s[i].start, end: s[i + 1].end }); return s })
  const splitHalf = (i: number) => edit((s) => {
    // 從這段中間最安靜的地方切開
    const seg = s[i], x = cut!.audio, w = Math.floor(OUT_RATE * 0.02)
    let best = -1, min = Infinity
    for (let k = seg.start + (seg.end - seg.start) * 0.25; k < seg.start + (seg.end - seg.start) * 0.75; k += w) {
      let e = 0
      for (let j = Math.floor(k); j < Math.floor(k) + w; j++) e += x[j] * x[j]
      if (e < min) { min = e; best = Math.floor(k) }
    }
    if (best < 0) return s
    s.splice(i, 1, { start: seg.start, end: best + w }, { start: best, end: seg.end })
    return s
  })
  const drop = (i: number) => edit((s) => { s.splice(i, 1); return s })
  const save = async () => {
    if (!cut) return
    const n = Math.min(cut.segs.length, expected)
    const clips = { ...p.clips }
    for (let i = 0; i < n; i++) clips[`n${pad3(a + i)}`] = wavOf(cut.segs[i])
    await savePack({ ...p, clips }); clearClipCache(); onChanged()
    setCut(null)
    toast.ok(`已存入 ${showNo(a)}～${showNo(a + n - 1)} 號，共 ${n} 段`)
  }
  const existing = Array.from({ length: Math.min(cut?.segs.length ?? 0, expected) }, (_, i) => a + i).filter((n) => p.clips[`n${pad3(n)}`]).length

  return (
    <div className="mt-4 border-t border-line pt-3" data-testid="batch-record">
      <h4 className="font-black">一次錄一整串號碼（自動切開）</h4>
      <p className="mt-1 text-xs text-ink/60">按開始後依序念「{toChinese(a)}號、{toChinese(Math.min(b, a + 1))}號……{toChinese(b)}號」，<b>每個號碼之間停約 1 秒</b>。錄完會依停頓自動切開，每個號碼存成一段完整錄音。可以分批錄，例如先錄 1～50，再錄 51～100。</p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="block"><span className="label">從</span><input inputMode="numeric" className="field num mt-1 !w-20" value={from} disabled={!!rec} onChange={(e) => setFrom(e.target.value.replace(/\D/g, '').slice(0, 3))} aria-label="起始號碼" /></label>
        <label className="block"><span className="label">到</span><input inputMode="numeric" className="field num mt-1 !w-20" value={to} disabled={!!rec} onChange={(e) => setTo(e.target.value.replace(/\D/g, '').slice(0, 3))} aria-label="結束號碼" /></label>
        {rec
          ? <button className="btn bg-danger text-white" onClick={stop}><Square size={18} aria-hidden />停止並切開（{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}）</button>
          : <button className="btn btn-primary" disabled={!sup.ok || busy} onClick={start}><Mic size={18} aria-hidden />開始錄 {expected} 個號碼</button>}
        <label className="btn btn-ghost cursor-pointer"><Upload size={18} aria-hidden />上傳整段錄音
          <input type="file" accept="audio/*" className="hidden" data-testid="batch-upload" onChange={(e) => { const f = e.target.files?.[0]; if (f) void analyse(f); e.target.value = '' }} /></label>
      </div>
      {rec && <p className="mt-2 rounded-xl bg-mist p-2 text-sm font-bold text-forest">錄音中…念完 {toChinese(b)}號 後按「停止並切開」。</p>}
      {busy && <p className="mt-2 text-sm text-ink/60">分析中…</p>}

      {cut && (
        <div className="mt-3">
          <div className={`rounded-xl p-2 text-sm font-bold ${cut.segs.length === expected ? 'bg-mist text-forest' : 'bg-yolk/30 text-ink'}`} data-testid="batch-summary">
            切出 {cut.segs.length} 段／預期 {expected} 段{cut.segs.length === expected ? '，數量正確' : cut.segs.length > expected ? '：多出來的可能是雜音，請刪除或合併' : '：有號碼黏在一起，請用「切開」分開'}
          </div>
          <ol className="mt-2 max-h-96 space-y-1 overflow-y-auto" data-testid="batch-list">
            {cut.segs.map((s, i) => {
              const n = a + i
              return (
                <li key={`${s.start}-${s.end}`} className={`flex items-center gap-1.5 rounded-xl border p-1.5 ${i < expected ? 'border-line bg-white' : 'border-danger/40 bg-danger/5'}`}>
                  <span className="num w-12 font-black">{i < expected ? showNo(n) : '多餘'}</span>
                  <span className="min-w-0 flex-1 text-xs text-ink/60">{((s.end - s.start) / OUT_RATE).toFixed(2)} 秒</span>
                  <button className="btn btn-ghost !min-h-10 !px-2.5" onClick={() => play(i)} aria-label={`試聽第 ${i + 1} 段`}><Play size={16} /></button>
                  <button className="btn btn-ghost !min-h-10 !px-2.5" onClick={() => splitHalf(i)} aria-label={`切開第 ${i + 1} 段`} title="切開"><Scissors size={16} /></button>
                  <button className="btn btn-ghost !min-h-10 !px-2.5" disabled={i === cut.segs.length - 1} onClick={() => mergeNext(i)} aria-label={`第 ${i + 1} 段和下一段合併`} title="和下一段合併"><Combine size={16} /></button>
                  <button className="btn btn-ghost !min-h-10 !px-2.5" onClick={() => drop(i)} aria-label={`刪除第 ${i + 1} 段`}><Trash2 size={16} /></button>
                </li>
              )
            })}
          </ol>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => (existing ? setAsk(true) : void save())}><Save size={18} aria-hidden />存入 {showNo(a)}～{showNo(a + Math.min(cut.segs.length, expected) - 1)} 號</button>
            <button className="btn btn-ghost" onClick={() => setCut(null)}>放棄這次錄音</button>
          </div>
          <Confirm open={ask} title="覆蓋已錄好的號碼？" body={`其中 ${existing} 個號碼已經有錄音，存入後會換成這次的錄音。`} okLabel="覆蓋並存入" onClose={() => setAsk(false)} onOk={save} />
        </div>
      )}
    </div>
  )
}
