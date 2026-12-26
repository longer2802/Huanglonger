import { Bot, Download, FileUp, Film, Loader2, Merge, Plus, Scissors, Trash2, Wand2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ANIMS } from '../../engine/anim'
import { uid } from '../../engine/math'
import { estimateCues, mergeWithNext, newTrack, smartSplit, splitCue, trackEnd } from '../../engine/subtitles'
import type { AnimType, Cue, SubtitleTrack } from '../../engine/types'
import { download, formatBytes, safeName } from '../../export/download'
import { Cancelled } from '../../export/frames'
import { parseSubtitles, toSRT, toVTT } from '../../export/text'
import { useEditor } from '../../store/editor'
import { loadAsset, saveAsset } from '../../store/storage'
import { ensureVideo, images } from '../assets'
import { Button, ColorInput, Field, Section, Segmented, Slider, Toggle, toast } from '../kit'

const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(1).padStart(4, '0')}`

export function SubtitlePanel() {
  const project = useEditor((s) => s.project)!
  const time = useEditor((s) => s.time)
  const { update, set } = useEditor()
  const track = project.subtitles
  const [draft, setDraft] = useState('')
  const [maxChars, setMaxChars] = useState(track?.maxChars ?? 14)
  const srt = useRef<HTMLInputElement>(null)
  const vid = useRef<HTMLInputElement>(null)
  const setTrack = (fn: (t: SubtitleTrack) => SubtitleTrack, key = 'subs') =>
    update((p) => {
      if (!p.subtitles) return p
      const next = fn(p.subtitles)
      const end = trackEnd(next)
      return { ...p, subtitles: next, duration: p.background.type === 'video' ? p.duration : Math.max(p.duration, Math.min(60000, end + 300)) }
    }, key)
  const setCues = (cues: Cue[], estimated?: boolean) => setTrack((t) => ({ ...t, cues, estimated: estimated ?? t.estimated }))

  const fromText = () => {
    const lines = smartSplit(draft, maxChars)
    if (!lines.length) return toast('請先輸入字幕文字')
    const cues = estimateCues(lines)
    update((p) => ({ ...p, subtitles: { ...(p.subtitles ?? newTrack([], 'manual', true)), cues, estimated: true, source: 'manual', maxChars }, duration: p.background.type === 'video' ? p.duration : Math.min(60000, Math.max(p.duration, trackEnd({ cues } as SubtitleTrack) + 300)) }))
    toast(`已產生 ${cues.length} 句字幕（時間為估算）`)
  }

  return (
    <div className="px-4 pt-3 pb-6">
      <p className="text-[12.5px] leading-relaxed text-sub">字幕可以手動輸入、匯入 SRT／VTT，或選用本機語音辨識。影片只在你的裝置上處理，不會上傳。</p>

      <Section title="1. 字幕來源" defaultOpen={!track?.cues.length}>
        <Field label="手動輸入（會依標點自動斷句）">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={4} placeholder="把口播稿貼在這裡，例如：大家好，今天要分享三個小技巧。" className="w-full rounded-xl border border-line px-3 py-2 text-[16px]" />
        </Field>
        <Slider label="每句字數" value={maxChars} min={6} max={30} onChange={setMaxChars} />
        <Button full onClick={fromText}>
          <Wand2 size={16} /> 智慧斷句並估算時間
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => srt.current?.click()}>
            <FileUp size={16} /> 匯入 SRT／VTT
          </Button>
          <Button variant="secondary" onClick={() => vid.current?.click()}>
            <Film size={16} /> 加入影片
          </Button>
        </div>
        <input
          ref={srt}
          type="file"
          accept=".srt,.vtt,text/vtt,application/x-subrip"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const cues = parseSubtitles(await f.text())
            if (!cues.length) return toast('讀不到字幕內容，請確認是 SRT 或 VTT 檔', 'error')
            const src = f.name.toLowerCase().endsWith('.vtt') ? 'vtt' : 'srt'
            update((p) => ({ ...p, subtitles: { ...(p.subtitles ?? newTrack([], src, false)), cues, estimated: false, source: src }, duration: p.background.type === 'video' ? p.duration : Math.min(60000, Math.max(p.duration, trackEnd({ cues } as SubtitleTrack) + 300)) }))
            toast(`已匯入 ${cues.length} 句字幕`, 'success')
          }}
        />
        <input
          ref={vid}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            if (f.size > 500 * 1024 * 1024) return toast('影片超過 500MB，手機可能記憶體不足，請先剪短或壓縮', 'error')
            try {
              const { videoInfo } = await import('../../export/burnin')
              const info = await videoInfo(f)
              if (!info.canDecode) toast('這個瀏覽器可能無法解碼此影片格式，建議使用 H.264 MP4', 'error')
              const id = 'vid-' + uid()
              await saveAsset(id, f)
              const k = 1080 / Math.min(info.width, info.height)
              const W = Math.round(info.width * k)
              const H = Math.round(info.height * k)
              update((p) => ({ ...p, width: W, height: H, sizePreset: 'custom', background: { type: 'video', asset: id }, duration: Math.round(info.duration * 1000), decor: p.decor.map((d) => ({ ...d, enabled: false })), subtitles: p.subtitles ?? newTrack([], 'manual', true) }))
              await ensureVideo({ ...project, background: { type: 'video', asset: id } })
              set({ time: 0 })
              toast(`已加入影片（${Math.round(info.duration)} 秒）`, 'success')
            } catch (err) {
              toast('無法讀取影片：' + ((err as Error).message || '格式不支援'), 'error')
            }
          }}
        />
        {project.background.type === 'video' && <AsrBox />}
      </Section>

      {track && track.cues.length > 0 && (
        <>
          {project.background.type === 'video' && <Waveform cues={track.cues} duration={project.duration} time={time} onSeek={(t) => set({ time: t, playing: false })} />}
          <Section title={`2. 編輯字幕（${track.cues.length} 句）`}>
            {track.estimated && <p className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-900">時間為「估算」：依字數平均分配，不是語音辨識結果。請播放對照後微調。</p>}
            {track.source === 'asr' && <p className="rounded-lg bg-sky-50 px-3 py-2 text-[12px] text-sky-900">語音辨識只提供「句子級」時間，不是逐字精準時間。</p>}
            <ul className="space-y-2">
              {track.cues.map((c, i) => {
                const active = time >= c.start && time < c.end
                return (
                  <li key={c.id} className={`rounded-xl border p-2 ${active ? 'border-brand bg-brand/[0.05]' : 'border-line'}`}>
                    <div className="flex items-center gap-1 text-[12px] text-sub">
                      <button type="button" className="min-h-9 rounded-md px-1.5 tabular-nums hover:bg-black/5" onClick={() => set({ time: c.start + 1, playing: false })} aria-label={`跳到第 ${i + 1} 句`}>
                        #{i + 1}
                      </button>
                      <TimeInput label="開始" value={c.start} onChange={(v) => setCues(track.cues.map((x) => (x.id === c.id ? { ...x, start: Math.min(v, x.end - 100) } : x)), false)} />
                      <span>→</span>
                      <TimeInput label="結束" value={c.end} onChange={(v) => setCues(track.cues.map((x) => (x.id === c.id ? { ...x, end: Math.max(v, x.start + 100) } : x)), false)} />
                      <span className="flex-1" />
                      <button type="button" title="從中間切成兩句" aria-label={`切開第 ${i + 1} 句`} className="flex h-9 w-9 items-center justify-center" onClick={() => setCues(splitCue(track.cues, c.id))}>
                        <Scissors size={15} />
                      </button>
                      <button type="button" title="與下一句合併" aria-label={`第 ${i + 1} 句與下一句合併`} disabled={i === track.cues.length - 1} className="flex h-9 w-9 items-center justify-center disabled:opacity-30" onClick={() => setCues(mergeWithNext(track.cues, c.id))}>
                        <Merge size={15} />
                      </button>
                      <button type="button" aria-label={`刪除第 ${i + 1} 句`} className="flex h-9 w-9 items-center justify-center" onClick={() => setCues(track.cues.filter((x) => x.id !== c.id))}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <input aria-label={`第 ${i + 1} 句字幕`} value={c.text} onChange={(e) => setCues(track.cues.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)))} className="mt-1 min-h-10 w-full rounded-lg border border-line px-2" />
                    <input
                      aria-label={`第 ${i + 1} 句關鍵字（用空格分開）`}
                      placeholder="關鍵字（用空格分開，會換色放大）"
                      value={(c.keywords ?? []).join(' ')}
                      onChange={(e) => setCues(track.cues.map((x) => (x.id === c.id ? { ...x, keywords: e.target.value.split(/\s+/).filter(Boolean) } : x)))}
                      className="mt-1 min-h-9 w-full rounded-lg border border-line px-2 text-[13px]"
                    />
                  </li>
                )
              })}
            </ul>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  const last = track.cues[track.cues.length - 1]
                  const start = Math.max(time, last ? last.end + 100 : 0)
                  setCues([...track.cues, { id: uid(), start, end: start + 1500, text: '新字幕' }].sort((a, b) => a.start - b.start))
                }}
              >
                <Plus size={16} /> 在目前時間加一句
              </Button>
              <Button variant="danger" onClick={() => update((p) => ({ ...p, subtitles: undefined }))}>
                <Trash2 size={16} /> 清除全部
              </Button>
            </div>
          </Section>

          <Section title="3. 字幕樣式" defaultOpen={false}>
            <Slider label="字級" value={track.style.size} min={30} max={200} onChange={(v) => setTrack((t) => ({ ...t, style: { ...t.style, size: v } }), 'sub-size')} />
            <ColorInput label="文字顏色" value={track.style.fill.type === 'solid' ? track.style.fill.color : '#FFFFFF'} onChange={(c) => setTrack((t) => ({ ...t, style: { ...t.style, fill: { type: 'solid', color: c } } }), 'sub-color')} />
            <ColorInput label="描邊顏色" value={track.style.strokes?.[0]?.color ?? '#000000'} onChange={(c) => setTrack((t) => ({ ...t, style: { ...t.style, strokes: [{ color: c, width: t.style.strokes?.[0]?.width ?? 8 }] } }), 'sub-stroke')} />
            <ColorInput label="關鍵字顏色" value={track.keywordColor} onChange={(c) => setTrack((t) => ({ ...t, keywordColor: c }), 'sub-kw')} />
            <Toggle label="底色條" checked={!!track.style.box} onChange={(v) => setTrack((t) => ({ ...t, style: { ...t.style, box: v ? { color: 'rgba(0,0,0,0.55)', padding: 22, radius: 14 } : undefined } }))} />
            <Slider label="垂直位置" value={track.y * 100} min={8} max={95} onChange={(v) => setTrack((t) => ({ ...t, y: v / 100 }), 'sub-y')} unit="%" />
            <p className="text-xs text-sub">打開播放列的「安全區」可確認字幕不會被 Reels／Shorts 的按鈕擋住。</p>
            <Field label="每句進場動畫">
              <select aria-label="字幕動畫" value={track.anim} onChange={(e) => setTrack((t) => ({ ...t, anim: e.target.value as AnimType }))} className="min-h-11 w-full rounded-xl border border-line bg-white px-3">
                {(['none', 'fadeIn', 'popChars', 'revealChars', 'rise', 'slideUp', 'zoom', 'typewriter', 'bounce'] as AnimType[]).map((t) => (
                  <option key={t} value={t}>
                    {ANIMS[t].label}
                  </option>
                ))}
              </select>
            </Field>
            <Segmented
              label="動畫單位"
              value={track.perChar ? 'char' : 'cue'}
              onChange={(v) => setTrack((t) => ({ ...t, perChar: v === 'char' }))}
              options={[
                { value: 'char', label: '逐字' },
                { value: 'cue', label: '整句' },
              ]}
            />
          </Section>

          <Section title="4. 下載字幕" defaultOpen={false}>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => download(new Blob([toSRT(track.cues)], { type: 'text/plain;charset=utf-8' }), safeName(project.name) + '.srt')}>
                <Download size={16} /> SRT
              </Button>
              <Button variant="secondary" onClick={() => download(new Blob([toVTT(track.cues)], { type: 'text/vtt;charset=utf-8' }), safeName(project.name) + '.vtt')}>
                <Download size={16} /> VTT
              </Button>
            </div>
            {project.background.type === 'video' && <BurnIn />}
          </Section>
        </>
      )}
    </div>
  )
}

function TimeInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const [txt, setTxt] = useState((value / 1000).toFixed(2))
  useEffect(() => setTxt((value / 1000).toFixed(2)), [value])
  return (
    <input
      aria-label={label + '（秒）'}
      inputMode="decimal"
      value={txt}
      onChange={(e) => setTxt(e.target.value)}
      onBlur={() => {
        const v = Number(txt)
        if (Number.isFinite(v) && v >= 0) onChange(Math.round(v * 1000))
        else setTxt((value / 1000).toFixed(2))
      }}
      className="h-9 w-[4.2rem] rounded-md border border-line px-1 text-center tabular-nums"
    />
  )
}

function Waveform({ cues, duration, time, onSeek }: { cues: Cue[]; duration: number; time: number; onSeek: (t: number) => void }) {
  const project = useEditor((s) => s.project)!
  const ref = useRef<HTMLCanvasElement>(null)
  const [peaks, setPeaks] = useState<Float32Array | null>(null)
  const [err, setErr] = useState('')
  const asset = project.background.type === 'video' ? project.background.asset : ''
  useEffect(() => {
    let alive = true
    setPeaks(null)
    void (async () => {
      try {
        const blob = await loadAsset(asset)
        if (!blob) return
        if (blob.size > 200 * 1024 * 1024) return setErr('影片太大，略過波形顯示')
        const { waveform } = await import('../../asr/whisper')
        const w = await waveform(blob, 800)
        if (alive) setPeaks(w.peaks)
      } catch {
        if (alive) setErr('這支影片沒有音軌或無法解碼音訊')
      }
    })()
    return () => {
      alive = false
    }
  }, [asset])
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const W = (c.width = c.clientWidth * 2)
    const H = (c.height = 120)
    const x = c.getContext('2d')!
    x.clearRect(0, 0, W, H)
    for (const q of cues) {
      x.fillStyle = 'rgba(23,107,85,0.18)'
      x.fillRect((q.start / duration) * W, 0, ((q.end - q.start) / duration) * W, H)
    }
    if (peaks) {
      x.fillStyle = '#68716E'
      const bw = W / peaks.length
      peaks.forEach((v, i) => {
        const h = Math.max(1, v * H * 0.9)
        x.fillRect(i * bw, (H - h) / 2, Math.max(1, bw - 0.5), h)
      })
    }
    x.fillStyle = '#E5262B'
    x.fillRect((time / duration) * W - 1, 0, 3, H)
  }, [peaks, cues, duration, time])
  return (
    <div className="pt-2">
      <canvas
        ref={ref}
        className="h-[60px] w-full cursor-pointer rounded-lg bg-black/[0.04]"
        aria-label="音訊波形與字幕時間軸，點一下跳到該時間"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          onSeek(((e.clientX - r.left) / r.width) * duration)
        }}
      />
      <div className="mt-1 flex justify-between text-[11px] text-sub">
        <span>{err || (peaks ? '綠色區塊是字幕' : '分析音訊中…')}</span>
        <span className="tabular-nums">
          {fmt(time)} / {fmt(duration)}
        </span>
      </div>
    </div>
  )
}

function AsrBox() {
  const project = useEditor((s) => s.project)!
  const { update } = useEditor()
  const [open, setOpen] = useState(false)
  const [model, setModel] = useState<string>('onnx-community/whisper-tiny')
  const [status, setStatus] = useState<{ text: string; pct?: number } | null>(null)
  const ac = useRef<AbortController | null>(null)
  const run = async () => {
    const { ASR_MODELS, asrSupport, transcribe } = await import('../../asr/whisper')
    if (!asrSupport().ok) return toast('這個瀏覽器不支援本機語音辨識，請改用手動輸入或匯入 SRT', 'error')
    const blob = project.background.type === 'video' ? await loadAsset(project.background.asset) : null
    if (!blob) return
    void ASR_MODELS
    ac.current = new AbortController()
    try {
      const cues = await transcribe(blob, model, (text, pct) => setStatus({ text, pct }), ac.current.signal)
      if (!cues.length) throw new Error('沒有辨識到語音')
      update((p) => ({ ...p, subtitles: { ...(p.subtitles ?? newTrack([], 'asr', false)), cues, estimated: false, source: 'asr' } }))
      toast(`辨識完成：${cues.length} 句。請檢查錯字與時間。`, 'success')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('語音辨識失敗：' + ((e as Error).message || '記憶體可能不足') + '。可改用手動輸入。', 'error')
    } finally {
      setStatus(null)
    }
  }
  if (!open)
    return (
      <Button variant="ghost" full onClick={() => setOpen(true)}>
        <Bot size={16} /> 選用：本機 AI 語音辨識
      </Button>
    )
  return (
    <div className="space-y-2 rounded-xl border border-line p-3">
      <p className="text-[12.5px] leading-relaxed text-sub">會從 Hugging Face 下載 Whisper 模型到你的瀏覽器，之後在本機辨識，不會上傳影片。第一次下載需要流量與時間；手機記憶體不足時可能失敗。</p>
      <Segmented
        label="模型大小"
        value={model}
        onChange={setModel}
        options={[
          { value: 'onnx-community/whisper-tiny', label: `輕量 ~40MB` },
          { value: 'onnx-community/whisper-base', label: `標準 ~80MB` },
        ]}
      />
      {status ? (
        <div className="space-y-2" role="status">
          <div className="flex items-center gap-2 text-[13px]">
            <Loader2 size={16} className="animate-spin" /> {status.text}
            {status.pct !== undefined && ` ${status.pct}%`}
          </div>
          <Button variant="secondary" full onClick={() => ac.current?.abort()}>
            <X size={16} /> 取消
          </Button>
        </div>
      ) : (
        <Button full onClick={() => void run()}>
          <Bot size={16} /> 下載模型並辨識
        </Button>
      )}
    </div>
  )
}

function BurnIn() {
  const project = useEditor((s) => s.project)!
  const [res, setRes] = useState(1080)
  const [st, setSt] = useState<{ pct: number } | null>(null)
  const [result, setResult] = useState<Blob | null>(null)
  const ac = useRef<AbortController | null>(null)
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-black/[0.03] p-3">
      <div className="text-[14px] font-semibold">把字幕燒進影片（含原音）</div>
      <Segmented label="燒錄解析度" value={String(res)} onChange={(v) => setRes(Number(v))} options={['720', '1080'].map((v) => ({ value: v, label: `${v}p` }))} />
      {st ? (
        <>
          <div className="h-2 overflow-hidden rounded-full bg-black/10">
            <div className="h-full bg-brand" style={{ width: `${st.pct}%` }} />
          </div>
          <Button variant="secondary" full onClick={() => ac.current?.abort()}>
            <X size={16} /> 取消（{st.pct}%）
          </Button>
        </>
      ) : (
        <Button
          full
          onClick={async () => {
            if (project.background.type !== 'video') return
            const blob = await loadAsset(project.background.asset)
            if (!blob) return
            ac.current = new AbortController()
            setSt({ pct: 0 })
            setResult(null)
            try {
              const { burnIn } = await import('../../export/burnin')
              const r = await burnIn(project, blob, { res, images }, (d, t) => setSt({ pct: Math.round((d / t) * 100) }), ac.current.signal)
              setResult(r.blob)
            } catch (e) {
              if (!(e instanceof Cancelled)) toast('燒錄失敗：' + ((e as Error).message || '請降低解析度再試'), 'error')
            } finally {
              setSt(null)
            }
          }}
        >
          <Film size={16} /> 產生字幕影片 MP4
        </Button>
      )}
      {result && (
        <Button full variant="accent" onClick={() => download(result, safeName(project.name) + '-字幕.mp4')}>
          <Download size={16} /> 下載（{formatBytes(result.size)}）
        </Button>
      )}
    </div>
  )
}
