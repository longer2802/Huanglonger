import { CheckCircle2, Download, Music, Volume2, FileJson, Film, ImageIcon, Images, Loader2, RefreshCw, Share2, Subtitles, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CODEC_LABEL, detectCaps, type Caps } from '../../export/capabilities'
import { download, formatBytes, safeName, share } from '../../export/download'
import { Cancelled, type FrameSpec } from '../../export/frames'
import { projectJSON, toSRT, toVTT } from '../../export/text'
import { useEditor } from '../../store/editor'
import { encodeWav, hasSound, renderSoundtrack } from '../../audio/render'
import { ensureImages, images } from '../assets'
import { Button, cx, Field, Segmented, Slider, Toggle, toast } from '../kit'

type Format = 'wav' | 'png' | 'png-alpha' | 'gif' | 'mp4' | 'mp4-green' | 'webm-alpha' | 'zip' | 'json' | 'srt' | 'vtt'

interface Job {
  status: 'idle' | 'running' | 'done' | 'error'
  done: number
  total: number
  label: string
  blob?: Blob
  name?: string
  note?: string
  error?: string
  fallback?: Format
}

const FORMATS: { key: Format; label: string; desc: string; icon: ReactNode; video?: boolean }[] = [
  { key: 'mp4', label: 'MP4 影片', desc: '社群、剪輯最通用', icon: <Film size={18} />, video: true },
  { key: 'png', label: 'PNG 圖片', desc: '目前畫面', icon: <ImageIcon size={18} /> },
  { key: 'png-alpha', label: '透明 PNG', desc: '只留文字，可疊在影片上', icon: <ImageIcon size={18} /> },
  { key: 'gif', label: 'GIF 動圖', desc: 'LINE、網頁、簡報', icon: <Images size={18} />, video: true },
  { key: 'mp4-green', label: '綠幕 MP4', desc: '剪輯軟體去背', icon: <Film size={18} />, video: true },
  { key: 'webm-alpha', label: '透明 WebM', desc: '帶透明度的影片', icon: <Film size={18} />, video: true },
  { key: 'zip', label: 'PNG 序列 ZIP', desc: 'frame_0001.png…', icon: <Images size={18} />, video: true },
  { key: 'wav', label: '音效 WAV', desc: '只有聲音，拿去剪輯軟體配', icon: <Music size={18} /> },
  { key: 'json', label: '專案檔 JSON', desc: '備份、換裝置繼續編輯', icon: <FileJson size={18} /> },
]

export function ExportPanel() {
  const project = useEditor((s) => s.project)!
  const time = useEditor((s) => s.time)
  const [fmt, setFmt] = useState<Format>('mp4')
  const [res, setRes] = useState(1080)
  const [fps, setFps] = useState(30)
  const [dur, setDur] = useState(project.duration / 1000)
  const [tight, setTight] = useState(false)
  const [textOnly, setTextOnly] = useState(true)
  const [gifColors, setGifColors] = useState(128)
  const [gifRes, setGifRes] = useState(480)
  const [gifFps, setGifFps] = useState(15)
  const [zipAlpha, setZipAlpha] = useState(true)
  const [withAudio, setWithAudio] = useState(true)
  const soundOn = hasSound(project)
  const [caps, setCaps] = useState<Caps | null>(null)
  const [job, setJob] = useState<Job>({ status: 'idle', done: 0, total: 0, label: '' })
  const abort = useRef<AbortController | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    void detectCaps().then(setCaps)
  }, [])
  useEffect(() => setDur(project.duration / 1000), [project.duration])
  // 釋放預覽網址
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])
  useEffect(() => () => abort.current?.abort(), [])

  const hasSubs = !!project.subtitles?.cues.length
  const formats = useMemo(() => [...FORMATS, ...(hasSubs ? ([{ key: 'srt', label: 'SRT 字幕', desc: '字幕檔', icon: <Subtitles size={18} /> }, { key: 'vtt', label: 'VTT 字幕', desc: '網頁字幕檔', icon: <Subtitles size={18} /> }] as typeof FORMATS) : [])], [hasSubs])
  const info = formats.find((f) => f.key === fmt)!
  const shortSide = Math.min(project.width, project.height)
  const scaleFor = (r: number) => r / shortSide
  const outW = Math.round(project.width * scaleFor(fmt === 'gif' ? gifRes : res))
  const outH = Math.round(project.height * scaleFor(fmt === 'gif' ? gifRes : res))
  const frames = Math.round(dur * (fmt === 'gif' ? gifFps : fps))
  const estimate = (() => {
    const px = outW * outH
    switch (fmt) {
      case 'mp4':
      case 'mp4-green':
        return (px * fps * dur * 0.1) / 8
      case 'webm-alpha':
        return (px * fps * dur * 0.14) / 8
      case 'gif':
        return px * frames * 0.09 * (gifColors / 128)
      case 'zip':
        return px * frames * 0.25
      case 'png':
      case 'png-alpha':
        return px * 0.2
      default:
        return 4000
    }
  })()

  const videoWarn = (() => {
    if (!caps) return '正在檢查這台裝置能輸出的格式…'
    if (fmt === 'mp4' || fmt === 'mp4-green') {
      if (caps.webcodecs && caps.mp4) return null
      if (caps.webcodecs && caps.webm) return `這個瀏覽器無法編碼 MP4，將改輸出 WebM（${CODEC_LABEL[caps.webm]}）。`
      if (caps.recorder) return `這個瀏覽器不支援 WebCodecs，將以「即時錄製」備援：需要等 ${dur} 秒，請保持畫面開啟。`
      return '這個瀏覽器無法輸出影片，請改用 GIF 或 PNG 序列 ZIP。'
    }
    if (fmt === 'webm-alpha') {
      if (caps.alphaWebm) return '輸出後會自動檢查透明度；若瀏覽器無法保留透明，會建議改用 PNG 序列 ZIP。'
      return '這個瀏覽器無法輸出透明影片（iPhone Safari 也不支援播放透明 WebM）。建議改用「PNG 序列 ZIP」或「綠幕 MP4」。'
    }
    if (fmt === 'gif') return 'GIF 最多 256 色，漸層與陰影會有色階；檔案通常比 MP4 大很多，建議 3 秒內、480px。透明 GIF 只有全透明或不透明，邊緣會有鋸齒。'
    return null
  })()

  const run = async (override?: Format) => {
    const f = override ?? fmt
    if (override) setFmt(override)
    abort.current?.abort()
    const ac = new AbortController()
    abort.current = ac
    if (preview) URL.revokeObjectURL(preview)
    setPreview(null)
    const base = safeName(project.name)
    setJob({ status: 'running', done: 0, total: 1, label: '準備字型與素材…' })
    await ensureImages(project)
    const onProgress = (done: number, total: number) => setJob((j) => ({ ...j, done, total, label: `處理中 ${done} / ${total} 格` }))
    const spec: FrameSpec = { res, images, tight }
    const durationMs = Math.round(dur * 1000)
    try {
      let blob: Blob
      let name = base
      let note: string | undefined
      if (f === 'png') {
        const { exportPNG } = await import('../../export/png')
        blob = await exportPNG(project, time, spec)
        name += '.png'
      } else if (f === 'png-alpha') {
        const { exportPNG, hasAlpha } = await import('../../export/png')
        blob = await exportPNG(project, time, { ...spec, transparent: true, textOnly })
        name += '-透明.png'
        if (!(await hasAlpha(blob))) note = '注意：這張圖沒有透明區域（文字可能填滿了整個畫面）。'
      } else if (f === 'gif') {
        const { exportGIF } = await import('../../export/gif')
        blob = await exportGIF(project, { res: gifRes, tight, images, fps: gifFps, durationMs, colors: gifColors, loop: project.loop, transparent: project.background.type === 'transparent', textOnly: false }, onProgress, ac.signal)
        name += '.gif'
      } else if (f === 'zip') {
        const { exportPNGZip } = await import('../../export/zip')
        blob = await exportPNGZip(project, { ...spec, transparent: zipAlpha, textOnly: zipAlpha && textOnly, fps, durationMs }, onProgress, ac.signal)
        name += '-PNG序列.zip'
      } else if (f === 'wav') {
        const buf = await renderSoundtrack({ ...project, duration: durationMs }, 48000)
        if (!buf) throw new Error('這件作品還沒有音效。到「音效」分頁開啟或套用一組氛圍音效。')
        blob = encodeWav(buf)
        name += '-音效.wav'
        note = `${(buf.duration).toFixed(1)} 秒 · 48kHz 立體聲`
      } else if (f === 'json') {
        blob = projectJSON(project)
        name += '.motiontype.json'
      } else if (f === 'srt' || f === 'vtt') {
        const cues = project.subtitles!.cues
        blob = new Blob([f === 'srt' ? toSRT(cues) : toVTT(cues)], { type: 'text/plain;charset=utf-8' })
        name += '.' + f
      } else {
        const { exportVideo } = await import('../../export/video')
        const c = await detectCaps()
        const alpha = f === 'webm-alpha'
        let container: 'mp4' | 'webm' = alpha ? 'webm' : 'mp4'
        if (container === 'mp4' && c.webcodecs && !c.mp4 && c.webm) container = 'webm'
        const r = await exportVideo(project, { ...spec, fps, durationMs, container, alpha, withAudio: withAudio && !alpha, transparent: alpha, textOnly: alpha && textOnly, chroma: f === 'mp4-green' ? '#00B140' : undefined }, onProgress, ac.signal)
        blob = r.blob
        name += (f === 'mp4-green' ? '-綠幕' : alpha ? '-透明' : '') + '.' + (r.container === 'mp4' ? 'mp4' : 'webm')
        note = `${r.via === 'webcodecs' ? '逐格編碼' : '即時錄製（備援，秒數可能略有誤差）'} · ${CODEC_LABEL[r.codec] ?? r.codec} · ${r.frames} 格`
        if (r.audio) note += ' · 含音效'
        if (r.audioNote) note += ' · ' + r.audioNote
        if (alpha && !r.alphaVerified) {
          setJob({ status: 'error', done: 0, total: 0, label: '', error: '已輸出 WebM，但檢查後發現透明度沒有被保留（這個瀏覽器不支援）。為了避免給你黑底的「假透明」影片，建議改用 PNG 序列 ZIP。', fallback: 'zip' })
          return
        }
      }
      if (ac.signal.aborted) throw new Cancelled()
      setPreview(blob.type.startsWith('image/') || blob.type.startsWith('video/') || blob.type.startsWith('audio/') ? URL.createObjectURL(blob) : null)
      setJob({ status: 'done', done: 1, total: 1, label: '', blob, name, note })
    } catch (e) {
      if (e instanceof Cancelled || (e as Error)?.name === 'Cancelled') {
        setJob({ status: 'idle', done: 0, total: 0, label: '' })
        toast('已取消匯出')
        return
      }
      const msg = (e as Error)?.message || String(e)
      const oom = /memory|allocation|quota/i.test(msg)
      setJob({ status: 'error', done: 0, total: 0, label: '', error: oom ? '裝置記憶體不足。請降低解析度（720p 或 480p）、縮短秒數後再試。' : msg, fallback: info.video && f !== 'zip' && f !== 'gif' ? 'gif' : undefined })
    }
  }

  const running = job.status === 'running'
  return (
    <div className="space-y-4 px-4 pt-3 pb-6">
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="匯出格式">
        {formats.map((f) => (
          <button key={f.key} type="button" role="radio" aria-checked={fmt === f.key} disabled={running} onClick={() => setFmt(f.key)} className={cx('flex min-h-14 items-start gap-2 rounded-xl border p-2.5 text-left', fmt === f.key ? 'border-brand bg-brand/[0.07]' : 'border-line bg-white')}>
            <span className={cx('mt-0.5', fmt === f.key ? 'text-brand' : 'text-sub')}>{f.icon}</span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold">{f.label}</span>
              <span className="block truncate text-[11.5px] text-sub">{f.desc}</span>
            </span>
          </button>
        ))}
      </div>

      {fmt === 'wav' && (
        <div className="space-y-2 rounded-xl bg-black/[0.03] p-3">
          <Slider label="音效秒數" value={dur} min={1} max={30} step={0.5} onChange={setDur} unit="s" />
          <p className="text-[12.5px] text-sub">{soundOn ? `約 ${formatBytes(Math.round(dur * 192000))}，48kHz 立體聲` : '這件作品還沒有音效，先到「音效」分頁開啟。'}</p>
        </div>
      )}
      {fmt !== 'json' && fmt !== 'srt' && fmt !== 'vtt' && fmt !== 'wav' && (
        <div className="space-y-2 rounded-xl bg-black/[0.03] p-3">
          {fmt === 'gif' ? (
            <>
              <Field label="GIF 解析度（短邊）">
                <Segmented label="GIF 解析度" value={String(gifRes)} onChange={(v) => setGifRes(Number(v))} options={['320', '480', '720'].map((v) => ({ value: v, label: `${v}px` }))} />
              </Field>
              <Field label="每秒格數">
                <Segmented label="GIF 每秒格數" value={String(gifFps)} onChange={(v) => setGifFps(Number(v))} options={['10', '15', '20'].map((v) => ({ value: v, label: `${v} fps` }))} />
              </Field>
              <Field label="顏色數">
                <Segmented label="GIF 顏色數" value={String(gifColors)} onChange={(v) => setGifColors(Number(v))} options={['64', '128', '256'].map((v) => ({ value: v, label: `${v} 色` }))} />
              </Field>
            </>
          ) : (
            <Field label="解析度（短邊）">
              <Segmented label="解析度" value={String(res)} onChange={(v) => setRes(Number(v))} options={['480', '720', '1080'].map((v) => ({ value: v, label: `${v}p` }))} />
            </Field>
          )}
          {info.video && fmt !== 'gif' && (
            <Field label="每秒格數">
              <Segmented label="每秒格數" value={String(fps)} onChange={(v) => setFps(Number(v))} options={['15', '24', '30'].map((v) => ({ value: v, label: `${v} fps` }))} />
            </Field>
          )}
          {info.video && <Slider label="影片秒數" value={dur} min={1} max={30} step={0.5} onChange={setDur} unit="s" />}
          {(fmt === 'png-alpha' || fmt === 'webm-alpha' || (fmt === 'zip' && zipAlpha)) && <Toggle label="只保留文字" hint="去掉背景與裝飾，只輸出文字本體" checked={textOnly} onChange={setTextOnly} />}
          {fmt === 'zip' && <Toggle label="透明背景" checked={zipAlpha} onChange={setZipAlpha} />}
          {(fmt === 'mp4' || fmt === 'mp4-green') && soundOn && <Toggle label="包含音效" hint="把音效與配樂一起編進影片" checked={withAudio} onChange={setWithAudio} />}
          {(fmt === 'png' || fmt === 'png-alpha' || fmt === 'gif' || fmt === 'zip' || fmt === 'webm-alpha') && <Toggle label="緊密裁切" hint="只留文字範圍，做貼圖、字卡素材用" checked={tight} onChange={setTight} />}
          <div className="flex justify-between text-[12.5px] text-sub">
            <span>
              輸出 {tight ? '依文字範圍' : `${outW}×${outH}`}
              {info.video ? ` · ${frames} 格` : ''}
            </span>
            <span>預估約 {formatBytes(Math.round(estimate))}</span>
          </div>
        </div>
      )}

      {(fmt === 'gif' || fmt === 'zip' || fmt === 'webm-alpha') && soundOn && (
        <p className="flex gap-1.5 rounded-xl bg-black/[0.04] px-3 py-2 text-[12.5px] leading-relaxed text-sub">
          <Volume2 size={15} className="mt-0.5 shrink-0" />
          這個格式沒有聲音。需要音效的話，另外匯出「音效 WAV」，在剪映或 CapCut 對齊開頭即可。
        </p>
      )}
      {videoWarn && info.video && <p className="rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] leading-relaxed text-amber-900">{videoWarn}</p>}
      {(fmt === 'png' || fmt === 'png-alpha') && <p className="text-[12.5px] text-sub">會輸出目前停住的畫面（{(time / 1000).toFixed(1)} 秒），可以先拖動播放進度選畫面。</p>}

      {job.status === 'running' ? (
        <div className="space-y-2" role="status" aria-live="polite">
          <div className="flex items-center gap-2 text-[14px]">
            <Loader2 size={18} className="animate-spin text-brand" />
            {job.label}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-black/10">
            <div className="h-full bg-brand transition-[width]" style={{ width: `${Math.round((job.done / Math.max(1, job.total)) * 100)}%` }} />
          </div>
          <Button variant="secondary" full onClick={() => abort.current?.abort()}>
            <X size={16} /> 取消匯出
          </Button>
        </div>
      ) : (
        <Button full onClick={() => void run()} disabled={!caps && info.video}>
          <Download size={18} /> 產生 {info.label}
        </Button>
      )}

      {job.status === 'done' && job.blob && <Result job={job} preview={preview} onAgain={() => void run()} />}

      {job.status === 'error' && (
        <div className="space-y-2 rounded-xl border border-danger/30 bg-danger/5 p-3" role="alert">
          <p className="text-[14px] font-semibold text-danger">匯出失敗</p>
          <p className="text-[13px] leading-relaxed">{job.error}</p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => void run()}>
              <RefreshCw size={16} /> 再試一次
            </Button>
            {job.fallback && (
              <Button className="flex-1" onClick={() => void run(job.fallback)}>
                改用 {FORMATS.find((x) => x.key === job.fallback)?.label}
              </Button>
            )}
          </div>
        </div>
      )}
      <p className="text-[11.5px] leading-relaxed text-sub">所有匯出都在你的裝置上完成，不會上傳。預覽中的棋盤格與安全區不會出現在檔案裡。</p>
    </div>
  )
}

function Result({ job, preview, onAgain }: { job: Job; preview: string | null; onAgain: () => void }) {
  const [canShare, setCanShare] = useState(false)
  useEffect(() => {
    try {
      setCanShare(!!navigator.canShare?.({ files: [new File([job.blob!], job.name!, { type: job.blob!.type })] }))
    } catch {
      setCanShare(false)
    }
  }, [job])
  const isVideo = job.blob!.type.startsWith('video/')
  const isImg = job.blob!.type.startsWith('image/')
  const isAudio = job.blob!.type.startsWith('audio/')
  return (
    <div className="space-y-3 rounded-xl border border-brand/30 bg-brand/[0.05] p-3">
      <div className="flex items-center gap-2 text-[14px] font-semibold text-brand">
        <CheckCircle2 size={18} /> 完成：{job.name}
      </div>
      <div className="text-[12.5px] text-sub">
        {formatBytes(job.blob!.size)}
        {job.note ? ` · ${job.note}` : ''}
      </div>
      {preview && isAudio && <audio src={preview} controls className="w-full" />}
      {preview && !isAudio && (
        <div className="checker flex max-h-64 justify-center overflow-hidden rounded-lg">
          {isVideo ? <video src={preview} controls playsInline loop className="max-h-64" /> : isImg ? <img src={preview} alt="匯出結果預覽" className="max-h-64 object-contain" /> : null}
        </div>
      )}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => download(job.blob!, job.name!)}>
          <Download size={18} /> 下載
        </Button>
        {canShare && (
          <Button
            variant="secondary"
            className="flex-1"
            onClick={async () => {
              const r = await share(job.blob!, job.name!)
              if (r === 'unsupported') download(job.blob!, job.name!)
            }}
          >
            <Share2 size={18} /> 分享／存到相簿
          </Button>
        )}
      </div>
      <button type="button" className="min-h-10 w-full text-[13px] text-sub" onClick={onAgain}>
        重新產生
      </button>
      {isVideo && /iPhone|iPad/.test(navigator.userAgent) && <p className="text-[12px] text-sub">iPhone：點「分享／存到相簿」可直接存到照片 App。</p>}
    </div>
  )
}
