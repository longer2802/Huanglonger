import { Music, Play, Plus, RefreshCw, Trash2, Upload, Volume2, VolumeX, Wand2 } from 'lucide-react'
import { useMemo, useRef } from 'react'
import { BGM_LABELS, KIT_ORDER, KITS, makeSound, ON_LABELS, resolveCue, SFX_INFO } from '../../audio/design'
import { audition } from '../../audio/render'
import { uid } from '../../engine/math'
import type { BgmId, CueOn, Project, SfxId, SoundCue, SoundKit, SoundTrack } from '../../engine/types'
import { useEditor } from '../../store/editor'
import { saveAsset } from '../../store/storage'
import { Button, cx, Field, Section, Slider, Toggle, toast } from '../kit'

const GROUPS = ['轉場', '撞擊', '輕巧', '亮點', '特效', '節奏'] as const
const SFX_BY_GROUP = GROUPS.map((g) => ({ g, ids: (Object.keys(SFX_INFO) as SfxId[]).filter((id) => SFX_INFO[id].group === g) }))

function layerLabel(p: Project, id?: string) {
  if (!id) return '固定時間'
  const l = p.layers.find((x) => x.id === id)
  if (!l) return '（圖層已刪除）'
  if (l.kind === 'text') return `「${l.text.replace(/\n/g, ' ').slice(0, 10)}」`
  return l.name
}

export function SoundPanel() {
  const project = useEditor((s) => s.project)!
  const update = useEditor((s) => s.update)
  const selected = useEditor((s) => s.selected)
  const fileRef = useRef<HTMLInputElement>(null)
  const s = project.sound

  const setSound = (fn: (s: SoundTrack) => SoundTrack, key?: string) => update((p) => (p.sound ? { ...p, sound: fn(p.sound) } : p), key)
  const setCue = (id: string, patch: Partial<SoundCue>, key?: string) => setSound((s) => ({ ...s, cues: s.cues.map((c) => (c.id === id ? { ...c, ...patch } : c)) }), key)

  const cueTimes = useMemo(() => new Map((s?.cues ?? []).map((c) => [c.id, resolveCue(c, project)])), [s, project])

  if (!s)
    return (
      <div className="space-y-3 px-4 pt-3 pb-6">
        <p className="text-[14px] leading-relaxed">這件作品還沒有音效。選一組氛圍，會依照每個字的動畫自動配上對應的聲音（重砸配重擊、逐字彈出配「啵」、打字機配打字聲…）。</p>
        <KitGrid value={null} onPick={(k) => update((p) => ({ ...p, sound: makeSound(p, k) }))} />
      </div>
    )

  const redesign = (kit: SoundKit, keepBgm = false) =>
    update((p) => ({ ...p, sound: { ...makeSound(p, kit, keepBgm && p.sound ? p.sound.bgm : KITS[kit].bgm), volume: p.sound?.volume ?? 0.9, bgmVolume: p.sound?.bgmVolume ?? 0.45, upload: p.sound?.upload } }))

  return (
    <div className="px-4 pt-1 pb-6">
      <Section title="音效開關">
        <Toggle label="播放與匯出音效" hint="關掉後影片沒有聲音（音效設定會保留）" checked={s.enabled} onChange={(v) => setSound((x) => ({ ...x, enabled: v }))} />
        <Slider label="總音量" value={Math.round(s.volume * 100)} min={0} max={100} onChange={(v) => setSound((x) => ({ ...x, volume: v / 100 }), 'vol')} unit="%" />
        <p className="text-[12px] leading-relaxed text-sub">按播放就能試聽；iPhone 請關掉側邊的靜音開關。所有聲音都在裝置上即時合成，沒有版權問題、不需網路。</p>
      </Section>

      <Section title="氛圍音效組" right={<span className="pr-1 text-[12px] text-brand">{KITS[s.kit].label}</span>}>
        <KitGrid value={s.kit} onPick={(k) => redesign(k)} />
        <Button variant="secondary" full onClick={() => redesign(s.kit, true)}>
          <Wand2 size={16} /> 依目前動畫重新自動配音效
        </Button>
        <p className="text-[12px] text-sub">換模板、改動畫或排版後按一下，會重新對齊；手動加的音效會被取代。</p>
      </Section>

      <Section title="背景配樂">
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="背景配樂">
          {(Object.keys(BGM_LABELS) as BgmId[]).map((b) => (
            <button key={b} type="button" role="radio" aria-checked={s.bgm === b} onClick={() => setSound((x) => ({ ...x, bgm: b }))} className={cx('min-h-10 rounded-lg border px-1.5 text-[12.5px] font-medium', s.bgm === b ? 'border-brand bg-brand/10 text-brand' : 'border-line bg-white')}>
              {BGM_LABELS[b]}
            </button>
          ))}
        </div>
        {s.bgm !== 'none' && (
          <>
            <Slider label="配樂音量" value={Math.round(s.bgmVolume * 100)} min={0} max={100} onChange={(v) => setSound((x) => ({ ...x, bgmVolume: v / 100 }), 'bgmvol')} unit="%" />
            <Slider label="節奏速度" value={s.bpm ?? 0} min={0} max={170} step={2} onChange={(v) => setSound((x) => ({ ...x, bpm: v < 50 ? undefined : v }), 'bpm')} format={(v) => (v < 50 ? '預設' : `${v} BPM`)} />
          </>
        )}
        <Field label="自己的音樂或音效" hint="支援 MP3、M4A、WAV；只存在這台裝置，請使用有授權的音樂">
          {s.upload ? (
            <div className="space-y-2 rounded-xl bg-black/[0.03] p-2.5">
              <div className="flex items-center gap-2 text-[13px]">
                <Music size={16} className="text-brand" />
                <span className="min-w-0 flex-1 truncate">{s.upload.name}</span>
                <button type="button" className="min-h-9 px-2 text-danger" aria-label="移除上傳的音樂" onClick={() => setSound((x) => ({ ...x, upload: undefined }))}>
                  <Trash2 size={16} />
                </button>
              </div>
              <Slider label="音量" value={Math.round(s.upload.gain * 100)} min={0} max={150} onChange={(v) => setSound((x) => ({ ...x, upload: x.upload && { ...x.upload, gain: v / 100 } }), 'upgain')} unit="%" />
              <Slider label="從音樂第幾秒開始" value={-s.upload.offset / 1000} min={0} max={120} step={0.5} onChange={(v) => setSound((x) => ({ ...x, upload: x.upload && { ...x.upload, offset: -v * 1000 } }), 'upoff')} unit="s" />
            </div>
          ) : (
            <Button variant="secondary" full onClick={() => fileRef.current?.click()}>
              <Upload size={16} /> 上傳音樂
            </Button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              if (f.size > 40_000_000) return toast('檔案太大（上限 40MB）', 'error')
              try {
                const id = 'aud-' + uid()
                const buf = await f.arrayBuffer()
                await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(buf.slice(0))
                await saveAsset(id, f)
                setSound((x) => ({ ...x, upload: { asset: id, name: f.name, gain: 0.8, offset: 0 } }))
                toast('已加入音樂', 'success')
              } catch {
                toast('這個瀏覽器無法讀取這個音訊格式，請改用 MP3 或 WAV', 'error')
              }
            }}
          />
        </Field>
      </Section>

      <Section title={`音效清單（${s.cues.length}）`}>
        {s.cues.length === 0 && <p className="text-[13px] text-sub">目前沒有音效。可以按上面的「自動配音效」，或自己加一個。</p>}
        <ul className="space-y-2">
          {s.cues.map((c) => {
            const ev = cueTimes.get(c.id) ?? []
            const t = ev[0]?.t
            return (
              <li key={c.id} className="space-y-2 rounded-xl border border-line p-2.5">
                <div className="flex items-center gap-1.5">
                  <button type="button" aria-label={`試聽${SFX_INFO[c.sfx].label}`} onClick={() => audition(c.sfx, c.gain, c.pitch ?? 0)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                    <Play size={16} />
                  </button>
                  <select aria-label="音效" value={c.sfx} onChange={(e) => setCue(c.id, { sfx: e.target.value as SfxId })} className="min-h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 text-[14px]">
                    {SFX_BY_GROUP.map(({ g, ids }) => (
                      <optgroup key={g} label={g}>
                        {ids.map((id) => (
                          <option key={id} value={id}>
                            {SFX_INFO[id].label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <button type="button" aria-label="刪除這個音效" onClick={() => setSound((x) => ({ ...x, cues: x.cues.filter((y) => y.id !== c.id) }))} className="flex h-10 w-10 shrink-0 items-center justify-center text-sub">
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
                  <select
                    aria-label="跟著哪個圖層"
                    value={c.layer ?? ''}
                    onChange={(e) => setCue(c.id, e.target.value ? { layer: e.target.value, on: c.on ?? 'enter', at: undefined } : { layer: undefined, on: undefined, at: Math.round(t ?? 0) })}
                    className="min-h-9 max-w-[52%] rounded-lg border border-line bg-white px-1.5"
                  >
                    <option value="">固定時間</option>
                    {project.layers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {layerLabel(project, l.id)}
                      </option>
                    ))}
                  </select>
                  {c.layer && (
                    <select aria-label="觸發時機" value={c.on ?? 'enter'} onChange={(e) => setCue(c.id, { on: e.target.value as CueOn })} className="min-h-9 rounded-lg border border-line bg-white px-1.5">
                      {(Object.keys(ON_LABELS) as CueOn[]).map((o) => (
                        <option key={o} value={o}>
                          {ON_LABELS[o]}
                        </option>
                      ))}
                    </select>
                  )}
                  <span className="ml-auto tabular-nums text-sub">{t === undefined ? '不會播放' : `${(t / 1000).toFixed(2)}s${ev.length > 1 ? ` ×${ev.length}` : ''}`}</span>
                </div>
                {c.layer ? (
                  <Slider label="提前／延後" value={c.offset ?? 0} min={-1000} max={1500} step={10} onChange={(v) => setCue(c.id, { offset: v }, 'off' + c.id)} format={(v) => `${v > 0 ? '+' : ''}${(v / 1000).toFixed(2)}s`} />
                ) : (
                  <Slider label="播放時間" value={c.at ?? 0} min={0} max={project.duration} step={10} onChange={(v) => setCue(c.id, { at: v }, 'at' + c.id)} format={(v) => `${(v / 1000).toFixed(2)}s`} />
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Slider label="音量" value={Math.round(c.gain * 100)} min={0} max={150} onChange={(v) => setCue(c.id, { gain: v / 100 }, 'g' + c.id)} unit="%" />
                  <Slider label="音高" value={c.pitch ?? 0} min={-12} max={12} onChange={(v) => setCue(c.id, { pitch: v }, 'p' + c.id)} format={(v) => (v === 0 ? '原音' : `${v > 0 ? '+' : ''}${v}`)} />
                </div>
              </li>
            )
          })}
        </ul>
        <Button
          variant="secondary"
          full
          onClick={() =>
            setSound((x) => ({
              ...x,
              cues: [...x.cues, selected && project.layers.some((l) => l.id === selected) ? { id: uid(), sfx: 'pop', gain: 1, layer: selected, on: 'enter', offset: 0 } : { id: uid(), sfx: 'pop', gain: 1, at: Math.round(useEditor.getState().time) }],
            }))
          }
        >
          <Plus size={16} /> 加一個音效{selected ? '（跟著選取的圖層）' : '（目前時間）'}
        </Button>
      </Section>

      <Section title="音效庫試聽" defaultOpen={false}>
        {SFX_BY_GROUP.map(({ g, ids }) => (
          <div key={g}>
            <div className="mb-1 text-[12px] font-semibold text-sub">{g}</div>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {ids.map((id) => (
                <button key={id} type="button" onClick={() => audition(id)} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-white px-3 text-[12.5px]">
                  <Volume2 size={13} /> {SFX_INFO[id].label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </Section>

      <div className="pt-3">
        <Button variant="ghost" full onClick={() => update((p) => ({ ...p, sound: undefined }))}>
          <VolumeX size={16} /> 移除全部音效
        </Button>
      </div>
    </div>
  )
}

function KitGrid({ value, onPick }: { value: SoundKit | null; onPick: (k: SoundKit) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="氛圍音效組">
      {KIT_ORDER.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onPick(k)} className={cx('min-h-16 rounded-xl border p-2.5 text-left', value === k ? 'border-brand bg-brand/[0.07]' : 'border-line bg-white')}>
          <span className="flex items-center gap-1 text-[14px] font-semibold">
            {value === k && <RefreshCw size={12} className="text-brand" />}
            {KITS[k].label}
          </span>
          <span className="mt-0.5 block text-[11.5px] leading-snug text-sub">{KITS[k].desc}</span>
        </button>
      ))}
    </div>
  )
}
